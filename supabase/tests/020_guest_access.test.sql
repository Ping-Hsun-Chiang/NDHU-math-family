-- Guest (anon) access: public views only, privacy of optional fields, no writes.
begin;
select no_plan();
select tests.reset_data();

insert into public.families (id, name, is_active) values
  ('f0000000-0000-0000-0000-00000000000a', '甲家', true),
  ('f0000000-0000-0000-0000-00000000000c', '停用家', false);

insert into public.members
  (id, name, student_year, family_id, photo_url, introduction, show_photo, show_introduction)
values
  ('a0000000-0000-0000-0000-000000000001', '公開照片', 110, 'f0000000-0000-0000-0000-00000000000a',
   'c0000000-0000-0000-0000-000000000001/p.webp', '我的介紹', true, true),
  ('a0000000-0000-0000-0000-000000000002', '隱藏照片', 111, 'f0000000-0000-0000-0000-00000000000a',
   'c0000000-0000-0000-0000-000000000002/p.webp', '秘密介紹', false, false),
  ('a0000000-0000-0000-0000-000000000003', '停用家成員', 111, 'f0000000-0000-0000-0000-00000000000c',
   null, null, false, false);

insert into public.member_private_info (member_id, student_number, contact_email)
values ('a0000000-0000-0000-0000-000000000001', '410000000', 'private@example.test');

insert into public.relationships (senior_id, junior_id)
values ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002');

select tests.authenticate_as_anon();

-- Reading -----------------------------------------------------------------------
select is(
  (select count(*)::int from public.public_members), 2,
  'guest can read public members (inactive family excluded)'
);
select is(
  (select count(*)::int from public.public_families), 1,
  'guest sees only active families'
);
select is(
  (select member_count from public.public_families where id = 'f0000000-0000-0000-0000-00000000000a'),
  2,
  'family member_count comes from real rows'
);
select is(
  (select count(*)::int from public.public_relationships), 1,
  'guest can read confirmed relationships'
);
select results_eq(
  $$select family_count, member_count, year_count, relationship_count from public.public_stats$$,
  $$values (1, 2, 2, 1)$$,
  'public_stats returns real counts'
);

select is(
  (select photo_url from public.public_members where id = 'a0000000-0000-0000-0000-000000000001'),
  'c0000000-0000-0000-0000-000000000001/p.webp',
  'photo is visible when the member chose to show it'
);
select is(
  (select photo_url from public.public_members where id = 'a0000000-0000-0000-0000-000000000002'),
  null,
  'photo is hidden when the member did not choose to show it'
);
select is(
  (select introduction from public.public_members where id = 'a0000000-0000-0000-0000-000000000002'),
  null,
  'introduction is hidden when not shown'
);

select columns_are('public', 'public_members', array[
  'id', 'name', 'student_year', 'family_id', 'family_name', 'photo_url', 'introduction', 'created_at'
], 'public_members exposes only whitelisted columns');

-- Base tables are closed -----------------------------------------------------------
select throws_ok($$select * from public.members$$, '42501', null, 'guest cannot read members table');
select throws_ok($$select * from public.member_private_info$$, '42501', null,
  'guest cannot read private info');
select throws_ok($$select * from public.relationships$$, '42501', null,
  'guest cannot read relationships table');
select throws_ok($$select * from public.user_roles$$, '42501', null, 'guest cannot read roles');
select throws_ok($$select * from public.member_change_requests$$, '42501', null,
  'guest cannot read requests');
select throws_ok($$select * from public.admin_logs$$, '42501', null, 'guest cannot read logs');

-- Writing ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.families (name) values ('駭客家')$$, '42501', null,
  'guest cannot insert families'
);
select throws_ok(
  $$update public.members set name = 'x'$$, '42501', null, 'guest cannot update members'
);
select throws_ok(
  $$delete from public.relationships$$, '42501', null, 'guest cannot delete relationships'
);
select throws_ok(
  $$insert into public.user_roles (user_id, role)
    values ('c0000000-0000-0000-0000-000000000001', 'super_admin')$$, '42501', null,
  'guest cannot grant roles'
);
select throws_ok(
  $$select public.submit_binding_request('a0000000-0000-0000-0000-000000000001', 'hi')$$,
  '42501', null, 'guest cannot call member RPCs'
);
select throws_ok(
  $$select public.admin_review_member_change_request(gen_random_uuid(), 'approve', null)$$,
  '42501', null, 'guest cannot call admin RPCs'
);
select is(public.is_super_admin(), false, 'guest is not super admin');

-- Storage: only shown photos are readable ---------------------------------------------
select tests.clear_authentication();
insert into storage.objects (bucket_id, name, owner_id) values
  ('member-photos', 'c0000000-0000-0000-0000-000000000001/p.webp', null),
  ('member-photos', 'c0000000-0000-0000-0000-000000000002/p.webp', null);
select tests.authenticate_as_anon();

select results_eq(
  $$select name from storage.objects where bucket_id = 'member-photos' order by name$$,
  $$values ('c0000000-0000-0000-0000-000000000001/p.webp'::text)$$,
  'guest can only access photos that are shown publicly'
);

select * from finish();
rollback;
