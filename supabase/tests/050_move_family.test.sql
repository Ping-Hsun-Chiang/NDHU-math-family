-- Moving a member and everyone below them to another family.
begin;
select no_plan();
select tests.reset_data();

select tests.create_user('c0000000-0000-0000-0000-0000000000ad', 'admin@tests.local');
select tests.make_admin('c0000000-0000-0000-0000-0000000000ad');
select tests.create_user('c0000000-0000-0000-0000-000000000002', 'member@tests.local');

-- 甲家:  A(100) → B(101) → C(102)
--        A(100) → Z(101)
--        X(100) → C(102)        (C has two seniors)
insert into public.members (id, name, student_year, family_id) values
  ('a0000000-0000-0000-0000-00000000000a', 'A', 100, tests.family(1)),
  ('a0000000-0000-0000-0000-00000000000b', 'B', 101, tests.family(1)),
  ('a0000000-0000-0000-0000-00000000000c', 'C', 102, tests.family(1)),
  ('a0000000-0000-0000-0000-0000000000f0', 'X', 100, tests.family(1)),
  ('a0000000-0000-0000-0000-0000000000f1', 'Z', 101, tests.family(1));
insert into public.relationships (senior_id, junior_id) values
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000b'),
  ('a0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000c'),
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-0000000000f1'),
  ('a0000000-0000-0000-0000-0000000000f0', 'a0000000-0000-0000-0000-00000000000c');

select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');
select throws_ok(
  format('select public.admin_move_member_family(%L, %L, false)',
         'a0000000-0000-0000-0000-00000000000b', tests.family(2)),
  '42501', 'FORBIDDEN', 'non-admin cannot move members'
);

select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');

-- Dry run describes the move and writes nothing.
select is(
  (select jsonb_agg(e ->> 'name' order by e ->> 'name')
   from jsonb_array_elements(public.admin_move_member_family(
     'a0000000-0000-0000-0000-00000000000b', tests.family(2)) -> 'moved') e),
  '["B", "C"]'::jsonb,
  'dry run lists the member and everyone below them'
);
select is(
  (select jsonb_agg((e ->> 'senior_name') || '→' || (e ->> 'junior_name') order by e ->> 'senior_name')
   from jsonb_array_elements(public.admin_move_member_family(
     'a0000000-0000-0000-0000-00000000000b', tests.family(2)) -> 'removed') e),
  '["A→B", "X→C"]'::jsonb,
  'dry run lists links to seniors outside the moved group'
);
select is(
  (select count(*)::int from public.members where family_id = tests.family(2)),
  0,
  'dry run does not move anyone'
);

-- Real move.
select lives_ok(
  format('select public.admin_move_member_family(%L, %L, false)',
         'a0000000-0000-0000-0000-00000000000b', tests.family(2)),
  'admin moves B and everyone below B'
);
select results_eq(
  $$select name from public.members where family_id = tests.family(2) order by name$$,
  array['B', 'C'],
  'B and C are now in 乙家'
);
select results_eq(
  $$select name from public.members where family_id = tests.family(1) order by name$$,
  array['A', 'X', 'Z'],
  'everyone else stays in 甲家'
);
select results_eq(
  $$select s.name || '→' || j.name from public.relationships r
    join public.members s on s.id = r.senior_id join public.members j on j.id = r.junior_id
    order by 1$$,
  array['A→Z', 'B→C'],
  'links inside the group are kept, links across the new boundary are removed'
);
select ok(
  exists (select 1 from public.admin_logs where action = 'move_family'
          and target_id = 'a0000000-0000-0000-0000-00000000000b'),
  'the move is written to the admin log'
);

-- Moving to the family the member is already in changes nothing.
select lives_ok(
  format('select public.admin_move_member_family(%L, %L, false)',
         'a0000000-0000-0000-0000-00000000000b', tests.family(2)),
  'moving to the same family is a no-op'
);
select is(
  (select count(*)::int from public.relationships), 2, 'no-op move keeps every link'
);

select throws_ok(
  format('select public.admin_move_member_family(%L, %L, false)',
         'a0000000-0000-0000-0000-0000000000ff', tests.family(2)),
  'P0002', 'MEMBER_NOT_FOUND', 'unknown member is rejected'
);

select * from finish();
rollback;
