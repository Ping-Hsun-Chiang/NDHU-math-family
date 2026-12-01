-- Row Level Security.
--
-- Principle: base tables are closed to anon. Public reads go through the
-- whitelisted views in the next migration. Writes to official data are allowed
-- only for the super admin; members write requests only through RPCs.

-- ---------------------------------------------------------------------------
-- Table privileges (defense in depth on top of RLS)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select, insert, update, delete on public.families to authenticated;
grant select, insert, delete on public.members to authenticated;
-- auth_user_id / version / timestamps are maintained by triggers only.
grant update (
  name, student_year, family_id, photo_url, introduction,
  show_photo, show_introduction, is_active, deleted_at
) on public.members to authenticated;
grant select, insert, update, delete on public.member_private_info to authenticated;
grant select, insert, update, delete on public.relationships to authenticated;

-- Read-only through the API; written exclusively by SECURITY DEFINER RPCs.
grant select on public.user_roles to authenticated;
grant select on public.member_account_bindings to authenticated;
grant select on public.account_binding_requests to authenticated;
grant select on public.member_change_requests to authenticated;
grant select on public.relationship_change_requests to authenticated;
grant select on public.admin_logs to authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.families enable row level security;
alter table public.members enable row level security;
alter table public.member_private_info enable row level security;
alter table public.relationships enable row level security;
alter table public.user_roles enable row level security;
alter table public.member_account_bindings enable row level security;
alter table public.account_binding_requests enable row level security;
alter table public.member_change_requests enable row level security;
alter table public.relationship_change_requests enable row level security;
alter table public.admin_logs enable row level security;

-- ---------------------------------------------------------------------------
-- Official data: super admin full access; a member may read their own row.
-- ---------------------------------------------------------------------------
create policy families_admin_all on public.families
  for all to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

create policy members_admin_all on public.members
  for all to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

create policy members_select_self on public.members
  for select to authenticated
  using (auth_user_id = (select auth.uid()));

create policy member_private_info_admin_all on public.member_private_info
  for all to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

create policy relationships_admin_all on public.relationships
  for all to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

-- ---------------------------------------------------------------------------
-- Roles and bindings: read own row or everything as admin. No direct writes.
-- ---------------------------------------------------------------------------
create policy user_roles_select on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_super_admin()));

create policy member_account_bindings_select on public.member_account_bindings
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_super_admin()));

-- ---------------------------------------------------------------------------
-- Requests: read own or everything as admin. No direct writes (RPC only).
-- ---------------------------------------------------------------------------
create policy account_binding_requests_select on public.account_binding_requests
  for select to authenticated
  using (requester_id = (select auth.uid()) or (select public.is_super_admin()));

create policy member_change_requests_select on public.member_change_requests
  for select to authenticated
  using (requester_id = (select auth.uid()) or (select public.is_super_admin()));

create policy relationship_change_requests_select on public.relationship_change_requests
  for select to authenticated
  using (requester_id = (select auth.uid()) or (select public.is_super_admin()));

-- ---------------------------------------------------------------------------
-- Audit log: admin read-only.
-- ---------------------------------------------------------------------------
create policy admin_logs_admin_select on public.admin_logs
  for select to authenticated
  using ((select public.is_super_admin()));
