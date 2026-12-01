-- Feedback form: sanitising, rate limiting and email notification.
begin;
select no_plan();
select tests.reset_data();

insert into public.families (id, name) values ('f0000000-0000-0000-0000-00000000000a', '甲家');
insert into public.members (id, name, student_year, family_id) values
  ('a0000000-0000-0000-0000-000000000001', '王小明', 112, 'f0000000-0000-0000-0000-00000000000a');

-- No email settings: feedback is saved, nothing is sent.
delete from vault.secrets where name in ('resend_api_key', 'feedback_notify_email', 'site_url');
select tests.authenticate_as_anon();
insert into public.feedback (sender_name, contact, message) values ('  ', '', '  第一則  ');
select tests.clear_authentication();

select results_eq(
  $$select sender_name, contact, message, status from public.feedback$$,
  $$values (null::text, null::text, '第一則'::text, 'new'::text)$$,
  'blank fields become null and the message is trimmed'
);
select is(
  (select count(*)::int from net.http_request_queue where url like 'https://api.resend.com/%'),
  0,
  'without settings no email is queued'
);

-- With settings: one email request is queued to the admin.
select vault.create_secret('re_test_key', 'resend_api_key');
select vault.create_secret('admin@tests.local', 'feedback_notify_email');
select vault.create_secret('https://example.test/NDHU-math-family/', 'site_url');

select tests.authenticate_as_anon();
insert into public.feedback (sender_name, member_id, message)
values ('學妹', 'a0000000-0000-0000-0000-000000000001', '王小明的家族寫錯了');
select tests.clear_authentication();

select is(
  (select count(*)::int from net.http_request_queue where url = 'https://api.resend.com/emails'),
  1,
  'an email request is queued'
);
select ok(
  (select convert_from(body, 'UTF8')::jsonb -> 'to' ->> 0 from net.http_request_queue
   where url = 'https://api.resend.com/emails') = 'admin@tests.local',
  'email goes to the configured admin address'
);
select ok(
  (select convert_from(body, 'UTF8')::jsonb ->> 'text' from net.http_request_queue
   where url = 'https://api.resend.com/emails') like '%王小明（112 級，甲家）%',
  'email names the related member'
);
select ok(
  (select convert_from(body, 'UTF8')::jsonb ->> 'text' from net.http_request_queue
   where url = 'https://api.resend.com/emails') like '%https://example.test/NDHU-math-family/admin/feedback%',
  'email links to the admin inbox'
);
select ok(
  (select headers ->> 'Authorization' from net.http_request_queue
   where url = 'https://api.resend.com/emails') = 'Bearer re_test_key',
  'the API key comes from Vault'
);

-- Flood protection.
insert into public.feedback (message)
select 'spam ' || g from generate_series(1, 28) g;
select tests.authenticate_as_anon();
select throws_ok(
  $$insert into public.feedback (message) values ('one too many')$$,
  'P0001', 'FEEDBACK_RATE_LIMIT', 'more than 30 messages in 10 minutes are rejected'
);

select * from finish();
rollback;
