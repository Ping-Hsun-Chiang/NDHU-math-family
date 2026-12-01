-- Test helpers shared by every test file. Runs first (alphabetical order) and
-- is committed (no BEGIN/ROLLBACK) so later files can use the `tests` schema.
-- Only ever loaded into local / CI databases by `supabase test db`.

create extension if not exists pgtap with schema extensions;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

-- Create a confirmed auth user and return its id.
create or replace function tests.create_user(
  p_id uuid,
  p_email text,
  p_confirmed boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid := p_id;
begin
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values (
    new_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    p_email, '', case when p_confirmed then now() end,
    '{"provider":"email","providers":["email"]}', '{}', now(), now()
  );
  return new_id;
end;
$$;

-- Make the given user the super admin (the documented manual SQL step).
create or replace function tests.make_super_admin(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.user_roles (user_id, role) values (p_user_id, 'super_admin')
  on conflict (user_id) do update set role = 'super_admin';
$$;

-- Act as an authenticated user for the rest of the transaction.
create or replace function tests.authenticate_as(p_user_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user_id, 'role', 'authenticated', 'aud', 'authenticated')::text,
    true
  );
end;
$$;

-- Act as an anonymous visitor.
create or replace function tests.authenticate_as_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end;
$$;

-- Back to the migration owner (bypasses RLS) for arranging fixtures.
create or replace function tests.clear_authentication()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- Start every test file from empty tables (inside its own transaction, so the
-- local demo seed is restored by ROLLBACK at the end of the file).
create or replace function tests.reset_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  truncate table
    public.admin_logs, public.relationship_change_requests, public.member_change_requests,
    public.account_binding_requests, public.member_account_bindings, public.user_roles,
    public.relationships, public.member_private_info, public.members, public.families;
  delete from auth.users;
end;
$$;

grant execute on all functions in schema tests to anon, authenticated;

select plan(1);
select has_schema('tests', 'test helper schema is installed');
select * from finish();
