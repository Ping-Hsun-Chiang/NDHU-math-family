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

-- Make the given user an admin (the documented manual SQL step).
create or replace function tests.make_admin(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admins (user_id) values (p_user_id) on conflict do nothing;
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
    public.admin_logs, public.feedback, public.admins, public.relationships, public.members;
  -- The 13 families are fixed; tests name the first two 甲家 and 乙家.
  update public.families set name = '第 ' || position || ' 家', description = null;
  update public.families set name = '甲家' where position = 1;
  update public.families set name = '乙家' where position = 2;
  delete from auth.users;
end;
$$;

-- Id of fixed family number n (1-13).
create or replace function tests.family(n integer)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.families where position = n;
$$;

grant execute on all functions in schema tests to anon, authenticated;

select plan(1);
select has_schema('tests', 'test helper schema is installed');
select * from finish();
