-- Access control: visitors, signed-in non-admins, and the admin.
begin;
select no_plan();
select tests.reset_data();

insert into public.members (id, name, student_year, family_id) values
  ('a0000000-0000-0000-0000-000000000001', '學長', 110, tests.family(1)),
  ('a0000000-0000-0000-0000-000000000002', '學弟', 111, tests.family(1));
insert into public.relationships (senior_id, junior_id) values
  ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002');

select tests.create_user('c0000000-0000-0000-0000-0000000000ad', 'admin@tests.local');
select tests.make_admin('c0000000-0000-0000-0000-0000000000ad');
select tests.create_user('c0000000-0000-0000-0000-000000000009', 'someone@tests.local');

-- ===================== Visitor =====================
select tests.authenticate_as_anon();

select results_eq(
  $$select family_count, member_count, year_count, relationship_count from public.public_stats$$,
  $$values (13, 2, 2, 1)$$,
  'visitor reads real statistics'
);
select columns_are('public', 'public_members', array[
  'id', 'name', 'student_year', 'family_id', 'family_name', 'created_at'
], 'public_members exposes only name, 級 and family');
select is((select count(*)::int from public.public_relationships), 1, 'visitor reads relationships');

select throws_ok($$select * from public.members$$, '42501', null, 'visitor cannot read base tables');
select throws_ok($$select * from public.feedback$$, '42501', null, 'visitor cannot read feedback');
select throws_ok($$select * from public.admin_logs$$, '42501', null, 'visitor cannot read logs');
select throws_ok($$insert into public.families (name) values ('x')$$, '42501', null,
  'visitor cannot add families');
select throws_ok($$delete from public.relationships$$, '42501', null,
  'visitor cannot delete relationships');
select throws_ok(
  $$insert into public.admins (user_id) values ('c0000000-0000-0000-0000-000000000009')$$,
  '42501', null, 'visitor cannot create admins'
);
select throws_ok($$select public.admin_export_backup()$$, '42501', null,
  'visitor cannot export');

select lives_ok(
  $$insert into public.feedback (sender_name, contact, member_id, message)
    values ('路人', 'a@b.test', 'a0000000-0000-0000-0000-000000000002', '學弟的級別應該是 112')$$,
  'visitor can submit feedback'
);
select throws_ok(
  $$insert into public.feedback (message, status) values ('x', 'done')$$,
  '42501', null, 'visitor cannot set feedback status'
);

-- ===================== Signed in, not an admin =====================
select tests.authenticate_as('c0000000-0000-0000-0000-000000000009');

select ok(not public.is_admin(), 'ordinary account is not an admin');
select is((select count(*)::int from public.members), 0, 'non-admin sees no base rows');
select is((select count(*)::int from public.feedback), 0, 'non-admin cannot read feedback');
select throws_ok(
  $$insert into public.members (name, student_year, family_id)
    values ('x', 110, tests.family(1))$$,
  '42501', null, 'non-admin cannot add members'
);
update public.members set name = '竄改';
select tests.clear_authentication();
select is((select count(*)::int from public.members where name = '竄改'), 0,
  'non-admin updates affect nothing');
select tests.authenticate_as('c0000000-0000-0000-0000-000000000009');
select throws_ok(
  $$insert into public.admins (user_id) values ('c0000000-0000-0000-0000-000000000009')$$,
  '42501', null, 'non-admin cannot make itself admin'
);
select throws_ok($$select public.admin_export_backup()$$, '42501', 'FORBIDDEN',
  'non-admin cannot export');

-- ===================== Admin =====================
select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');

select ok(public.is_admin(), 'admin is recognised');
select lives_ok(
  $$insert into public.members (name, student_year, family_id)
    values ('新系友', 112, tests.family(1))$$,
  'admin can add members'
);
select lives_ok(
  $$update public.members set name = '學長改名' where id = 'a0000000-0000-0000-0000-000000000001'$$,
  'admin can edit members'
);
select throws_ok($$insert into public.families (position, name) values (14, '新家')$$, '42501', null,
  'even the admin cannot add a 14th family');
select throws_ok($$delete from public.families where position = 13$$, '42501', null,
  'even the admin cannot delete a family');
select lives_ok($$update public.families set name = '數論家' where position = 1$$,
  'admin can rename a family');
select is((select count(*)::int from public.feedback), 1, 'admin reads feedback');
select lives_ok(
  $$update public.feedback set status = 'done', handled_at = now(), handled_by = auth.uid()$$,
  'admin can mark feedback as handled'
);
select ok(
  exists (select 1 from public.admin_logs
          where admin_id = 'c0000000-0000-0000-0000-0000000000ad' and target_type = 'members'),
  'admin changes are logged with the admin id'
);

select * from finish();
rollback;
