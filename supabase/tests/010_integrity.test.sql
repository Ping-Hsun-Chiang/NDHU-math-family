-- Data integrity: schema, RLS enabled, relationship rules, soft delete, versioning.
begin;
select no_plan();
select tests.reset_data();

-- Fixtures ------------------------------------------------------------------
insert into public.families (id, name) values
  ('f0000000-0000-0000-0000-00000000000a', '甲家'),
  ('f0000000-0000-0000-0000-00000000000b', '乙家');

insert into public.members (id, name, student_year, family_id, is_active) values
  ('a0000000-0000-0000-0000-000000000001', '甲一', 110, 'f0000000-0000-0000-0000-00000000000a', true),
  ('a0000000-0000-0000-0000-000000000002', '甲二', 111, 'f0000000-0000-0000-0000-00000000000a', true),
  ('a0000000-0000-0000-0000-000000000003', '甲三', 112, 'f0000000-0000-0000-0000-00000000000a', true),
  ('a0000000-0000-0000-0000-000000000004', '甲四', 112, 'f0000000-0000-0000-0000-00000000000a', true),
  ('a0000000-0000-0000-0000-000000000005', '甲五', 113, 'f0000000-0000-0000-0000-00000000000a', true),
  ('a0000000-0000-0000-0000-000000000009', '甲停用', 112, 'f0000000-0000-0000-0000-00000000000a', false),
  ('b0000000-0000-0000-0000-000000000001', '乙一', 111, 'f0000000-0000-0000-0000-00000000000b', true);

-- Schema --------------------------------------------------------------------
select tables_are('public', array[
  'families', 'members', 'member_private_info', 'relationships', 'user_roles',
  'member_account_bindings', 'account_binding_requests', 'member_change_requests',
  'relationship_change_requests', 'admin_logs'
], 'public schema has exactly the expected tables');

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0,
  'RLS is enabled on every public table'
);

-- Relationships: allowed shapes ----------------------------------------------
select lives_ok(
  $$insert into public.relationships (senior_id, junior_id) values
    ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002')$$,
  'single senior -> junior relationship is allowed'
);

select lives_ok(
  $$insert into public.relationships (senior_id, junior_id) values
    ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003'),
    ('a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003')$$,
  'one junior may have multiple seniors'
);

select lives_ok(
  $$insert into public.relationships (senior_id, junior_id) values
    ('a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000004')$$,
  'one senior may have multiple juniors'
);

select is(
  (select count(*)::int from public.relationships
   where junior_id = 'a0000000-0000-0000-0000-000000000003'),
  2,
  'junior 甲三 has two distinct incoming edges (not merged)'
);

select lives_ok(
  $$insert into public.members (name, student_year, family_id)
    values ('無直屬', 114, 'f0000000-0000-0000-0000-00000000000a')$$,
  'a member without any known relationship can be added'
);

-- Relationships: rejected shapes ---------------------------------------------
select throws_ok(
  $$insert into public.relationships (senior_id, junior_id) values
    ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001')$$,
  '23514', 'REL_SELF', 'self relationship is rejected'
);

select throws_ok(
  $$insert into public.relationships (senior_id, junior_id) values
    ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002')$$,
  '23505', null, 'duplicate relationship is rejected'
);

select throws_ok(
  $$insert into public.relationships (senior_id, junior_id) values
    ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001')$$,
  '23514', 'REL_CROSS_FAMILY', 'cross-family relationship is rejected'
);

select throws_ok(
  $$insert into public.relationships (senior_id, junior_id) values
    ('a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004')$$,
  '23514', 'REL_YEAR_ORDER', 'same-year relationship is rejected'
);

select throws_ok(
  $$insert into public.relationships (senior_id, junior_id) values
    ('a0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001')$$,
  '23514', 'REL_YEAR_ORDER', 'a later year cannot be the senior'
);

select throws_ok(
  $$insert into public.relationships (senior_id, junior_id) values
    ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000009')$$,
  '23514', 'REL_MEMBER_INACTIVE', 'relationship with an inactive member is rejected'
);

select throws_ok(
  $$update public.relationships set senior_id = 'b0000000-0000-0000-0000-000000000001'
    where senior_id = 'a0000000-0000-0000-0000-000000000001'
      and junior_id = 'a0000000-0000-0000-0000-000000000002'$$,
  '23514', 'REL_CROSS_FAMILY', 'updates are validated too'
);

-- Cycle detection (defense in depth; year order already prevents cycles)
select ok(
  private.relationship_creates_cycle(
    'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001'),
  'cycle check detects 甲一 -> 甲二 -> 甲三 -> 甲一'
);
select ok(
  not private.relationship_creates_cycle(
    'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000005'),
  'cycle check allows a fresh edge'
);

-- Member updates --------------------------------------------------------------
select throws_ok(
  $$update public.members set family_id = 'f0000000-0000-0000-0000-00000000000b'
    where id = 'a0000000-0000-0000-0000-000000000002'$$,
  '23514', 'MEMBER_FAMILY_HAS_RELATIONSHIPS',
  'changing family while relationships exist is rejected'
);

select throws_ok(
  $$update public.members set student_year = 112
    where id = 'a0000000-0000-0000-0000-000000000002'$$,
  '23514', 'MEMBER_YEAR_CONFLICT',
  'changing year so that a senior is not earlier is rejected'
);

select lives_ok(
  $$update public.members set family_id = 'f0000000-0000-0000-0000-00000000000b'
    where id = 'a0000000-0000-0000-0000-000000000005'$$,
  'a member without relationships can change family'
);

select is(
  (select version from public.members where id = 'a0000000-0000-0000-0000-000000000005'),
  2,
  'version increments on update'
);

-- Soft delete hides the member and their edges from public views ---------------
update public.members set deleted_at = now() where id = 'a0000000-0000-0000-0000-000000000003';

select is(
  (select count(*)::int from public.public_members where id = 'a0000000-0000-0000-0000-000000000003'),
  0,
  'soft-deleted member is hidden from public_members'
);
select is(
  (select count(*)::int from public.public_relationships
   where junior_id = 'a0000000-0000-0000-0000-000000000003'),
  0,
  'relationships of a soft-deleted member are hidden'
);
select is(
  (select count(*)::int from public.relationships
   where junior_id = 'a0000000-0000-0000-0000-000000000003'),
  2,
  'soft delete keeps the underlying relationship rows'
);
select is(
  (select count(*)::int from public.public_members where id = 'a0000000-0000-0000-0000-000000000009'),
  0,
  'inactive member is hidden from public_members'
);

-- Binding mirror ----------------------------------------------------------------
select tests.create_user('c0000000-0000-0000-0000-000000000001', 'm1@example.test');
insert into public.member_account_bindings (member_id, user_id)
values ('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');

select is(
  (select auth_user_id from public.members where id = 'a0000000-0000-0000-0000-000000000001'),
  'c0000000-0000-0000-0000-000000000001'::uuid,
  'binding mirrors auth_user_id onto members'
);

select throws_ok(
  $$insert into public.member_account_bindings (member_id, user_id)
    values ('a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001')$$,
  '23505', null, 'one auth user can bind at most one member'
);

delete from public.member_account_bindings where member_id = 'a0000000-0000-0000-0000-000000000001';
select is(
  (select auth_user_id from public.members where id = 'a0000000-0000-0000-0000-000000000001'),
  null,
  'unbinding clears auth_user_id'
);

-- Audit log is append-only --------------------------------------------------------
select ok(
  (select count(*) from public.admin_logs where target_type = 'relationships') > 0,
  'row changes are recorded in admin_logs'
);
select throws_ok(
  $$update public.admin_logs set action = 'tampered'$$,
  '42501', 'LOG_IMMUTABLE', 'admin_logs cannot be updated'
);
select throws_ok(
  $$delete from public.admin_logs$$,
  '42501', 'LOG_IMMUTABLE', 'admin_logs cannot be deleted'
);

select * from finish();
rollback;
