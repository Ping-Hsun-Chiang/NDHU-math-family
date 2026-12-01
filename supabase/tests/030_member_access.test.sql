-- Signed-in users: unverified accounts, verified members, isolation between members.
begin;
select no_plan();
select tests.reset_data();

insert into public.families (id, name) values
  ('f0000000-0000-0000-0000-00000000000a', '甲家');

insert into public.members (id, name, student_year, family_id) values
  ('a0000000-0000-0000-0000-000000000001', '學長', 110, 'f0000000-0000-0000-0000-00000000000a'),
  ('a0000000-0000-0000-0000-000000000002', '本人', 111, 'f0000000-0000-0000-0000-00000000000a'),
  ('a0000000-0000-0000-0000-000000000003', '學弟', 112, 'f0000000-0000-0000-0000-00000000000a'),
  ('a0000000-0000-0000-0000-000000000004', '他人', 112, 'f0000000-0000-0000-0000-00000000000a'),
  ('a0000000-0000-0000-0000-000000000005', '未綁定', 113, 'f0000000-0000-0000-0000-00000000000a');

insert into public.member_private_info (member_id, admin_note)
values ('a0000000-0000-0000-0000-000000000002', '內部備註');

insert into public.relationships (id, senior_id, junior_id) values
  ('e0000000-0000-0000-0000-000000000001',
   'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004');

-- Users: verified member (本人), other verified member (他人), unverified, unconfirmed email.
select tests.create_user('c0000000-0000-0000-0000-000000000002', 'me@example.test');
select tests.create_user('c0000000-0000-0000-0000-000000000004', 'other@example.test');
select tests.create_user('c0000000-0000-0000-0000-000000000009', 'new@example.test');
select tests.create_user('c0000000-0000-0000-0000-00000000000e', 'unconfirmed@example.test', false);

insert into public.member_account_bindings (member_id, user_id) values
  ('a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002'),
  ('a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004');
insert into public.user_roles (user_id, role) values
  ('c0000000-0000-0000-0000-000000000002', 'verified_member'),
  ('c0000000-0000-0000-0000-000000000004', 'verified_member');

-- Other member already has a request on record.
select tests.authenticate_as('c0000000-0000-0000-0000-000000000004');
select public.submit_member_change_request('{"introduction": "他人的介紹"}', '補上介紹');

-- ========================= Verified member =========================
select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');

select ok(public.is_verified_member(), 'bound member is a verified member');
select ok(not public.is_super_admin(), 'verified member is not super admin');
select is(public.current_member_id(), 'a0000000-0000-0000-0000-000000000002'::uuid,
  'current_member_id returns the bound member');
select is((public.get_my_account() -> 'member' ->> 'name'), '本人',
  'get_my_account returns own member data');

select results_eq(
  $$select id from public.members$$,
  $$values ('a0000000-0000-0000-0000-000000000002'::uuid)$$,
  'member can read only their own member row'
);
select is((select count(*)::int from public.member_private_info), 0,
  'member cannot read private info, even their own');
select is((select count(*)::int from public.admin_logs), 0, 'member cannot read admin logs');
select is((select count(*)::int from public.relationships), 0,
  'member cannot read the relationships base table');

-- Direct writes to official data are blocked.
update public.members set name = '竄改' where id = 'a0000000-0000-0000-0000-000000000002';
select tests.clear_authentication();
select is((select name from public.members where id = 'a0000000-0000-0000-0000-000000000002'),
  '本人', 'member cannot directly update their own member row');
select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');

select throws_ok(
  $$insert into public.relationships (senior_id, junior_id) values
    ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'member cannot insert relationships directly'
);
delete from public.relationships;
select tests.clear_authentication();
select is((select count(*)::int from public.relationships), 1,
  'member cannot delete relationships directly');
select tests.authenticate_as('c0000000-0000-0000-0000-000000000002');

select throws_ok(
  $$update public.members set auth_user_id = 'c0000000-0000-0000-0000-000000000002'$$,
  '42501', null, 'auth_user_id column is not writable by clients'
);

-- Roles cannot be self-assigned.
select throws_ok(
  $$insert into public.user_roles (user_id, role)
    values ('c0000000-0000-0000-0000-000000000002', 'super_admin')$$,
  '42501', null, 'member cannot grant themselves super_admin'
);
select throws_ok(
  $$update public.user_roles set role = 'super_admin'$$,
  '42501', null, 'member cannot upgrade their role'
);
select throws_ok(
  $$insert into public.member_account_bindings (member_id, user_id)
    values ('a0000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'member cannot create bindings'
);

-- Requests are written only through RPCs.
select throws_ok(
  $$insert into public.member_change_requests
    (member_id, requester_id, request_type, current_data, proposed_data, reason, status)
    values ('a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002',
            'name', '{}', '{}', 'x', 'approved')$$,
  '42501', null, 'member cannot insert requests directly'
);

select lives_ok(
  $$select public.submit_member_change_request('{"name": "新名字"}', '改名')$$,
  'member can submit a profile change for themselves'
);
select throws_ok(
  $$update public.member_change_requests set status = 'approved'$$,
  '42501', null, 'member cannot change request status'
);
select results_eq(
  $$select requester_id from public.member_change_requests$$,
  $$values ('c0000000-0000-0000-0000-000000000002'::uuid)$$,
  'member sees only their own requests'
);

select throws_ok(
  $$select public.submit_member_change_request('{"is_active": false}', 'x')$$,
  'P0001', 'REQ_FIELD_NOT_ALLOWED', 'non-whitelisted fields are rejected'
);
select throws_ok(
  $$select public.submit_member_change_request('{"introduction": "再一筆"}', 'x')$$,
  'P0001', 'REQ_ALREADY_OPEN', 'only one open profile request at a time'
);
select throws_ok(
  $$select public.submit_member_change_request(
      '{"photo_url": "c0000000-0000-0000-0000-000000000004/p.webp"}', 'x')$$,
  'P0001', 'REQ_PHOTO_NOT_OWNED', 'cannot use a photo uploaded by someone else'
);

-- Relationship requests must involve the requester.
select throws_ok(
  $$select public.submit_relationship_change_request('add', null,
      'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', '不是我')$$,
  'P0001', 'REQ_NOT_OWN_RELATIONSHIP', 'cannot request a relationship between two other people'
);
select throws_ok(
  $$select public.submit_relationship_change_request('delete',
      'e0000000-0000-0000-0000-000000000001', null, null, '不是我')$$,
  'P0001', 'REQ_NOT_OWN_RELATIONSHIP', 'cannot request deletion of someone else''s relationship'
);
select lives_ok(
  $$select public.submit_relationship_change_request('add', null,
      'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', '我的直屬學長')$$,
  'can request a new senior for themselves'
);
select throws_ok(
  $$select public.submit_relationship_change_request('add', null,
      'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', '年份錯')$$,
  '23514', 'REL_YEAR_ORDER', 'request validation enforces year order'
);
select throws_ok(
  $$select public.submit_relationship_change_request('add', null,
      'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', '重複')$$,
  'P0001', 'REQ_ALREADY_OPEN', 'duplicate open relationship request is rejected'
);

-- Admin RPCs are forbidden.
select throws_ok(
  $$select public.admin_review_member_change_request(
      (select id from public.member_change_requests limit 1), 'approve', null)$$,
  '42501', 'FORBIDDEN', 'member cannot approve requests'
);
select throws_ok(
  $$select * from public.admin_list_accounts()$$,
  '42501', 'FORBIDDEN', 'member cannot list accounts'
);

-- ========================= Unverified account =========================
select tests.authenticate_as('c0000000-0000-0000-0000-000000000009');

select ok(not public.is_verified_member(), 'signed-up user is not a verified member');
select is(public.get_my_account() -> 'member', 'null'::jsonb, 'unverified user has no member');
select is((select count(*)::int from public.members), 0, 'unverified user cannot read members');
select throws_ok(
  $$select public.submit_member_change_request('{"name": "x"}', 'x')$$,
  '42501', 'NOT_VERIFIED', 'unverified account cannot submit profile changes'
);
select throws_ok(
  $$select public.submit_relationship_change_request('add', null,
      'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000005', 'x')$$,
  '42501', 'NOT_VERIFIED', 'unverified account cannot submit relationship changes'
);
select throws_ok(
  $$select public.submit_binding_request('a0000000-0000-0000-0000-000000000002', '我是本人')$$,
  'P0001', 'MEMBER_ALREADY_BOUND', 'cannot claim an already bound member'
);
select lives_ok(
  $$select public.submit_binding_request('a0000000-0000-0000-0000-000000000005', '我是 113 級')$$,
  'can claim an unbound member'
);
select throws_ok(
  $$select public.submit_binding_request('a0000000-0000-0000-0000-000000000003', '再一個')$$,
  'P0001', 'REQ_ALREADY_OPEN', 'only one open claim per account'
);
select is((select count(*)::int from public.member_account_bindings), 0,
  'claiming does not create a binding by itself');

-- ========================= Unconfirmed email =========================
select tests.authenticate_as('c0000000-0000-0000-0000-00000000000e');
select throws_ok(
  $$select public.submit_binding_request('a0000000-0000-0000-0000-000000000003', 'x')$$,
  '42501', 'EMAIL_NOT_CONFIRMED', 'email must be confirmed before claiming'
);

select * from finish();
rollback;
