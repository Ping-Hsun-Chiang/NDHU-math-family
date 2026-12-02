-- Data model and relationship rules.
begin;
select no_plan();
select tests.reset_data();

insert into public.members (id, name, student_year, family_id) values
  ('a0000000-0000-0000-0000-000000000001', '甲一', 110, tests.family(1)),
  ('a0000000-0000-0000-0000-000000000002', '甲二', 111, tests.family(1)),
  ('a0000000-0000-0000-0000-000000000003', '甲三', 112, tests.family(1)),
  ('a0000000-0000-0000-0000-000000000004', '甲四', 112, tests.family(1)),
  ('a0000000-0000-0000-0000-000000000005', '甲五', 113, tests.family(1)),
  ('b0000000-0000-0000-0000-000000000001', '乙一', 111, tests.family(2));

-- Schema ----------------------------------------------------------------------
select tables_are('public', array[
  'families', 'members', 'relationships', 'admins', 'feedback', 'admin_logs'
], 'only the lightweight tables exist');

select columns_are('public', 'families', array[
  'id', 'position', 'name', 'description', 'created_at', 'updated_at'
], 'families store only number, name and description');

select columns_are('public', 'members', array[
  'id', 'name', 'student_year', 'family_id', 'created_at', 'updated_at'
], 'members store only name, 級 and family');

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0,
  'RLS is enabled on every table'
);

-- Allowed shapes ----------------------------------------------------------------
select lives_ok(
  $$insert into public.relationships (senior_id, junior_id) values
    ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002')$$,
  'single senior -> junior'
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
  'two seniors stay two separate edges'
);
select lives_ok(
  $$insert into public.members (name, student_year, family_id)
    values ('無直屬', 114, tests.family(1))$$,
  'a member without known relationships can be added'
);

-- Rejected shapes ------------------------------------------------------------------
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
  '23514', 'REL_YEAR_ORDER', 'a later 級 cannot be the senior'
);
select throws_ok(
  $$update public.relationships set senior_id = 'b0000000-0000-0000-0000-000000000001'
    where junior_id = 'a0000000-0000-0000-0000-000000000002'$$,
  '23514', 'REL_CROSS_FAMILY', 'updates are validated too'
);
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

-- Member updates ----------------------------------------------------------------------
select throws_ok(
  $$update public.members set family_id = tests.family(2)
    where id = 'a0000000-0000-0000-0000-000000000002'$$,
  '23514', 'MEMBER_FAMILY_HAS_RELATIONSHIPS', 'family change with relationships is rejected'
);
select throws_ok(
  $$update public.members set student_year = 112 where id = 'a0000000-0000-0000-0000-000000000002'$$,
  '23514', 'MEMBER_YEAR_CONFLICT', '級 change that breaks seniority is rejected'
);
select lives_ok(
  $$update public.members set family_id = tests.family(2)
    where id = 'a0000000-0000-0000-0000-000000000005'$$,
  'a member without relationships can change family'
);

-- Deleting a member removes their relationships ----------------------------------------
delete from public.members where id = 'a0000000-0000-0000-0000-000000000003';
select is(
  (select count(*)::int from public.relationships
   where junior_id = 'a0000000-0000-0000-0000-000000000003'),
  0,
  'deleting a member deletes their relationships'
);

-- Families are fixed at 13 -----------------------------------------------------------
select is((select count(*)::int from public.families), 13, 'there are exactly 13 families');
select results_eq(
  $$select array_agg(position order by position) from public.families$$,
  $$select array_agg(n::smallint order by n) from generate_series(1, 13) n$$,
  'families are numbered 1 to 13'
);
select throws_ok(
  $$update public.families set position = 14 where position = 13$$,
  '42501', 'FAMILY_FIXED', 'family numbers cannot change'
);
select lives_ok(
  $$update public.families set name = '新名字', description = '介紹' where position = 3$$,
  'families can be renamed and described'
);

-- Audit log ------------------------------------------------------------------------------
select ok(
  (select count(*) from public.admin_logs where target_type = 'relationships') > 0,
  'changes are recorded in admin_logs'
);
select throws_ok($$update public.admin_logs set action = 'x'$$, '42501', 'LOG_IMMUTABLE',
  'admin_logs cannot be updated');
select throws_ok($$delete from public.admin_logs$$, '42501', 'LOG_IMMUTABLE',
  'admin_logs cannot be deleted');

select * from finish();
rollback;
