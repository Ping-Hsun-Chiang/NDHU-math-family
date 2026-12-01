-- Transactional CSV import and backup export.
begin;
select no_plan();
select tests.reset_data();

select tests.create_user('c0000000-0000-0000-0000-0000000000ad', 'admin@tests.local');
select tests.make_super_admin('c0000000-0000-0000-0000-0000000000ad');
select tests.create_user('c0000000-0000-0000-0000-000000000002', 'member@tests.local');

insert into public.families (id, name) values ('f0000000-0000-0000-0000-00000000000a', '甲家');
insert into public.members (id, name, student_year, family_id) values
  ('a0000000-0000-0000-0000-000000000001', '既有學長', 100, 'f0000000-0000-0000-0000-00000000000a');

-- Non-admins cannot import or export.
select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');
select throws_ok(
  $$select public.admin_import_batch('{}')$$, '42501', 'FORBIDDEN', 'member cannot import'
);
select throws_ok(
  $$select public.admin_export_backup()$$, '42501', 'FORBIDDEN', 'member cannot export'
);

select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');

-- Successful import: new family, members referenced by ref and by id, relationships.
select is(
  public.admin_import_batch($json${
    "families": [{"name": "乙家", "description": "匯入的家族"}],
    "members": [
      {"ref": "M1", "name": "新學弟", "student_year": "101", "family": "甲家"},
      {"ref": "M2", "name": "新學妹", "student_year": "102", "family": "甲家"},
      {"ref": "B1", "name": "乙家人", "student_year": "101", "family": "乙家"}
    ],
    "relationships": [
      {"senior": "a0000000-0000-0000-0000-000000000001", "junior": "M1"},
      {"senior": "M1", "junior": "M2"},
      {"senior": "a0000000-0000-0000-0000-000000000001", "junior": "M2"}
    ]
  }$json$::jsonb) ->> 'members_created',
  '3',
  'valid import creates members'
);

select tests.clear_authentication();
select is((select count(*)::int from public.families), 2, 'family was imported');
select is((select count(*)::int from public.relationships), 3, 'relationships were imported');
select is(
  (select count(*)::int from public.admin_logs where action = 'import_batch'), 1,
  'import writes one summary log'
);
select is(
  (select count(*)::int from public.admin_logs
   where target_type = 'members' and admin_id = 'c0000000-0000-0000-0000-0000000000ad'), 0,
  'import does not flood the log with row entries'
);

-- Failing import: a cross-family relationship in the last row rolls back everything.
select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
select throws_like(
  $$select public.admin_import_batch($json${
    "members": [{"ref": "X1", "name": "應該不存在", "student_year": "103", "family": "甲家"}],
    "relationships": [
      {"senior": "X1", "junior": "X1"},
      {"senior": "a0000000-0000-0000-0000-000000000001", "junior": "X1"}
    ]
  }$json$::jsonb)$$,
  'IMPORT_INVALID',
  'invalid relationship aborts the import'
);
select tests.clear_authentication();
select is(
  (select count(*)::int from public.members where name = '應該不存在'), 0,
  'failed import leaves no partial writes'
);

select tests.authenticate_as('c0000000-0000-0000-0000-0000000000ad');
select throws_like(
  $$select public.admin_import_batch($json${
    "members": [{"name": "迷路", "student_year": "103", "family": "不存在家"}]
  }$json$::jsonb)$$,
  'IMPORT_INVALID',
  'unknown family is rejected'
);
select throws_like(
  $$select public.admin_import_batch($json${
    "relationships": [{"senior": "a0000000-0000-0000-0000-0000000000ff", "junior": "a0000000-0000-0000-0000-000000000001"}]
  }$json$::jsonb)$$,
  'IMPORT_INVALID',
  'unknown member id is rejected'
);
select throws_like(
  $$select public.admin_import_batch($json${
    "members": [{"id": "a0000000-0000-0000-0000-0000000000ff", "name": "x", "student_year": "100", "family": "甲家"}]
  }$json$::jsonb)$$,
  'IMPORT_INVALID',
  'updating a non-existent member id is rejected'
);

-- Re-importing an existing relationship is skipped, not duplicated.
select is(
  public.admin_import_batch(jsonb_build_object(
    'relationships', jsonb_build_array(jsonb_build_object(
      'senior', 'a0000000-0000-0000-0000-000000000001',
      'junior', (select id from public.members where name = '新學弟')
    ))
  )) ->> 'relationships_skipped',
  '1',
  're-importing an existing relationship is skipped'
);

-- Export contains every table and round-trips the counts.
select is(
  jsonb_array_length(public.admin_export_backup() -> 'tables' -> 'members'), 4,
  'backup includes all members'
);
select is(
  jsonb_array_length(public.admin_export_backup() -> 'tables' -> 'relationships'), 3,
  'backup includes all relationships'
);
select ok(
  (public.admin_export_backup() -> 'tables') ?& array[
    'families', 'members', 'member_private_info', 'relationships', 'user_roles',
    'member_account_bindings', 'account_binding_requests', 'member_change_requests',
    'relationship_change_requests', 'admin_logs'
  ],
  'backup contains every application table'
);

select * from finish();
rollback;
