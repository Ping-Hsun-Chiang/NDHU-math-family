-- Permission helpers. All read the trusted tables (user_roles, member_account_bindings);
-- none trusts JWT custom claims or user_metadata.
--
-- SECURITY DEFINER lets RLS policies call them without granting table access;
-- `search_path = ''` prevents search-path hijacking.

create function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role = 'super_admin'
  );
$$;

comment on function public.is_super_admin() is '目前登入者是否為最高管理員';

-- The member bound to the current user (null when not bound or member inactive / deleted).
create function public.current_member_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select b.member_id
  from public.member_account_bindings b
  join public.members m on m.id = b.member_id
  where b.user_id = (select auth.uid())
    and m.is_active
    and m.deleted_at is null;
$$;

comment on function public.current_member_id() is '目前登入者綁定的有效系友 ID';

-- Verified member = has a verified role (or is super admin) AND an active binding.
create function public.is_verified_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    where r.user_id = (select auth.uid())
      and r.role in ('verified_member', 'super_admin')
  )
  and public.current_member_id() is not null;
$$;

comment on function public.is_verified_member() is '目前登入者是否為已驗證並綁定的系友';

-- Internal: raise unless the caller is the super admin. Used as the first line of admin RPCs.
create function private.assert_super_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'FORBIDDEN'
      using errcode = '42501', detail = '只有最高管理員可以執行此操作';
  end if;
end;
$$;

revoke all on function public.is_super_admin() from public;
revoke all on function public.current_member_id() from public;
revoke all on function public.is_verified_member() from public;
revoke all on function private.assert_super_admin() from public;

grant execute on function public.is_super_admin() to anon, authenticated;
grant execute on function public.current_member_id() to anon, authenticated;
grant execute on function public.is_verified_member() to anon, authenticated;
grant execute on function private.assert_super_admin() to authenticated;
