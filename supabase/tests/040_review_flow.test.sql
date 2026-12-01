-- Request / review workflow: approve, reject, needs_revision, double review,
-- stale data protection, binding approval, audit log.
begin;
select no_plan();
select tests.reset_data();

insert into public.families (id, name) values
  ('f0000000-0000-0000-0000-00000000000a', '甲家'),
  ('f0000000-0000-0000-0000-00000000000b', '乙家');

insert into public.members (id, name, student_year, family_id) values
  ('a0000000-0000-0000-0000-000000000001', '學長', 110, 'f0000000-0000-0000-0000-00000000000a'),
  ('a0000000-0000-0000-0000-000000000002', '本人', 111, 'f0000000-0000-0000-0000-00000000000a'),
  ('a0000000-0000-0000-0000-000000000003', '學弟', 112, 'f0000000-0000-0000-0000-00000000000a'),
  ('a0000000-0000-0000-0000-000000000005', '待認領', 113, 'f0000000-0000-0000-0000-00000000000a');

select tests.create_user('c0000000-0000-0000-0000-0000000000ad', 'admin@example.test');
select tests.make_super_admin('c0000000-0000-0000-0000-0000000000ad');
select tests.create_user('c0000000-0000-0000-0000-000000000002', 'me@example.test');
select tests.create_user('c0000000-0000-0000-0000-000000000009', 'new@example.test');

insert into public.member_account_bindings (member_id, user_id) values
  ('a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002');
insert into public.user_roles (user_id, role) values
  ('c0000000-0000-0000-0000-000000000002', 'verified_member');

-- ===================== Profile request: approve =====================
select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');
select public.submit_member_change_request(
  '{"name": "新名字", "introduction": "大家好", "show_introduction": true}', '更新資料'
);
select results_eq(
  $$select request_type, status::text, (current_data ->> 'version')::int
    from public.member_change_requests$$,
  $$values ('multiple'::text, 'pending'::text, 1)$$,
  'request is pending with a snapshot of the current version'
);
select throws_ok(
  $$select public.submit_member_change_request('{"name": "本人"}', '沒變')$$,
  'P0001', 'REQ_NO_CHANGES', 'a request without changes is rejected'
);

select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
select lives_ok(
  $$select public.admin_review_member_change_request(
      (select id from public.member_change_requests), 'approve', '已確認')$$,
  'admin approves the profile request'
);
select tests.clear_authentication();
select results_eq(
  $$select name, introduction, show_introduction from public.members
    where id = 'a0000000-0000-0000-0000-000000000002'$$,
  $$values ('新名字'::text, '大家好'::text, true)$$,
  'approval updates official data'
);
select results_eq(
  $$select status::text, reviewer_id, reviewer_note, reviewed_at is not null
    from public.member_change_requests$$,
  $$values ('approved'::text, 'c0000000-0000-0000-0000-0000000000ad'::uuid, '已確認'::text, true)$$,
  'approval records reviewer, note and time'
);
select ok(
  exists (select 1 from public.admin_logs
          where action = 'review_member_change_request:approve'
            and admin_id = 'c0000000-0000-0000-0000-0000000000ad'),
  'approval is written to admin_logs'
);
select ok(
  exists (select 1 from public.admin_logs
          where target_type = 'members' and action = 'update'
            and admin_id = 'c0000000-0000-0000-0000-0000000000ad'),
  'row-level change is audited with the admin id'
);

select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
select throws_ok(
  $$select public.admin_review_member_change_request(
      (select id from public.member_change_requests), 'approve', null)$$,
  'P0001', 'REQ_NOT_PENDING', 'an approved request cannot be executed twice'
);

-- ===================== Profile request: needs_revision then reject =====================
select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');
select public.submit_member_change_request('{"student_year": 112}', '級別登記錯誤');

select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
select throws_ok(
  $$select public.admin_review_member_change_request(
      (select id from public.member_change_requests where status = 'pending'), 'reject', '  ')$$,
  'P0001', 'REVIEW_NOTE_REQUIRED', 'rejecting requires a note'
);
select lives_ok(
  $$select public.admin_review_member_change_request(
      (select id from public.member_change_requests where status = 'pending'),
      'needs_revision', '請附上證明')$$,
  'admin returns the request for revision'
);

select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');
select is(
  (select reviewer_note from public.member_change_requests where status = 'needs_revision'),
  '請附上證明',
  'member can read the reviewer note'
);
select lives_ok(
  $$select public.revise_member_change_request(
      (select id from public.member_change_requests where status = 'needs_revision'),
      '{"student_year": 112}', '附上學生證影本，確認為 112 級')$$,
  'member revises and resubmits'
);
select is(
  (select count(*)::int from public.member_change_requests where status = 'pending'), 1,
  'revised request is pending again'
);

select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
select lives_ok(
  $$select public.admin_review_member_change_request(
      (select id from public.member_change_requests where status = 'pending'), 'reject', '查無資料')$$,
  'admin rejects the request'
);
select tests.clear_authentication();
select is(
  (select student_year from public.members where id = 'a0000000-0000-0000-0000-000000000002'),
  111::smallint,
  'rejection leaves official data untouched'
);

-- ===================== Stale data protection =====================
select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');
select public.submit_member_change_request('{"name": "第三個名字"}', '再改名');

-- Admin edits the member directly after the request was made.
select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
update public.members set introduction = '管理員更新'
where id = 'a0000000-0000-0000-0000-000000000002';

select throws_ok(
  $$select public.admin_review_member_change_request(
      (select id from public.member_change_requests where status = 'pending'), 'approve', null)$$,
  'P0001', 'REQ_STALE', 'approval is blocked when official data changed after submission'
);
select tests.clear_authentication();
select results_eq(
  $$select m.name, r.status::text from public.members m, public.member_change_requests r
    where m.id = 'a0000000-0000-0000-0000-000000000002' and r.reason = '再改名'$$,
  $$values ('新名字'::text, 'pending'::text)$$,
  'a failed approval changes nothing (atomic)'
);

-- ===================== Relationship requests =====================
select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');
select public.submit_relationship_change_request(
  'add', null, 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
  '學長是我的直屬'
);
select public.submit_relationship_change_request(
  'add', null, 'a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003',
  '學弟是我的直屬'
);

select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
select lives_ok(
  $$select public.admin_review_relationship_change_request(id, 'approve', null)
    from public.relationship_change_requests where status = 'pending'$$,
  'admin approves both add requests'
);
select tests.clear_authentication();
select is((select count(*)::int from public.relationships), 2, 'relationships were created');

-- Delete request
select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');
select public.submit_relationship_change_request(
  'delete',
  (select id from public.public_relationships
   where junior_id = 'a0000000-0000-0000-0000-000000000003'),
  null, null, '登記錯誤'
);
select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
select lives_ok(
  $$select public.admin_review_relationship_change_request(
      (select id from public.relationship_change_requests where status = 'pending'), 'approve', null)$$,
  'admin approves the delete request'
);
select tests.clear_authentication();
select is((select count(*)::int from public.relationships), 1, 'relationship was deleted');

-- Stale update request: relationship changes after the request was made
select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');
select public.submit_relationship_change_request(
  'update',
  (select id from public.public_relationships
   where junior_id = 'a0000000-0000-0000-0000-000000000002'),
  'a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', '方向寫反'
);
select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
update public.relationships set updated_at = now() + interval '1 second';
select throws_ok(
  $$select public.admin_review_relationship_change_request(
      (select id from public.relationship_change_requests where status = 'pending'), 'approve', null)$$,
  'P0001', 'REQ_STALE', 'relationship update is blocked when the relationship changed'
);

-- ===================== Binding requests =====================
select tests.authenticate_as('c0000000-0000-0000-0000-000000000009');
select public.submit_binding_request('a0000000-0000-0000-0000-000000000005', '我是 113 級待認領');
select ok(not public.is_verified_member(), 'claim alone does not verify the account');

select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
select lives_ok(
  $$select public.admin_review_binding_request(
      (select id from public.account_binding_requests), 'approve', null)$$,
  'admin approves the binding request'
);

select tests.authenticate_as('c0000000-0000-0000-0000-000000000009');
select ok(public.is_verified_member(), 'approved claim makes the account a verified member');
select is(public.current_member_id(), 'a0000000-0000-0000-0000-000000000005'::uuid,
  'account is bound to the claimed member');

select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
select lives_ok(
  $$select public.admin_unbind_account('a0000000-0000-0000-0000-000000000005')$$,
  'admin unbinds the account'
);
select tests.authenticate_as('c0000000-0000-0000-0000-000000000009');
select ok(not public.is_verified_member(), 'unbound account is no longer verified');

-- Admin binding is the only way to obtain a role; admin role is never granted by RPC.
select tests.clear_authentication();
select is(
  (select count(*)::int from public.user_roles where role = 'super_admin'), 1,
  'no RPC created additional super admins'
);

select * from finish();
rollback;
