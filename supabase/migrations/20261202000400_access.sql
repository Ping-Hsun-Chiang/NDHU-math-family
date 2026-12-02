-- Access control.
--
-- Visitors (anon) read only the whitelisted public views and may submit
-- feedback. Only admins can read or change the base tables.

revoke all on all tables in schema public from anon, authenticated;

-- Families are fixed: admins may only rename them or edit the description.
grant select on public.families to authenticated;
grant update (name, description) on public.families to authenticated;
grant select, insert, update, delete on public.members to authenticated;
grant select, insert, update, delete on public.relationships to authenticated;
grant select, update, delete on public.feedback to authenticated;
grant select on public.admin_logs to authenticated;
grant select on public.admins to authenticated;

-- The public form: insert only the visitor-facing columns, never read back.
grant insert (sender_name, contact, member_id, message) on public.feedback to anon, authenticated;

alter table public.families enable row level security;
alter table public.members enable row level security;
alter table public.relationships enable row level security;
alter table public.admins enable row level security;
alter table public.feedback enable row level security;
alter table public.admin_logs enable row level security;

create policy families_admin_select on public.families for select to authenticated
  using ((select public.is_admin()));
create policy families_admin_update on public.families for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy members_admin_all on public.members for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy relationships_admin_all on public.relationships for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy admins_select_self on public.admins for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy feedback_public_insert on public.feedback for insert to anon, authenticated
  with check (true);
create policy feedback_admin_select on public.feedback for select to authenticated
  using ((select public.is_admin()));
create policy feedback_admin_update on public.feedback for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy feedback_admin_delete on public.feedback for delete to authenticated
  using ((select public.is_admin()));

create policy admin_logs_admin_select on public.admin_logs for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Public read model (owner rights, whitelisted columns)
-- ---------------------------------------------------------------------------
create view public.public_families with (security_invoker = false) as
select
  f.id,
  f.position,
  f.name,
  f.description,
  count(m.id)::integer as member_count,
  count(distinct m.student_year)::integer as year_count,
  min(m.student_year) as year_min,
  max(m.student_year) as year_max
from public.families f
left join public.members m on m.family_id = f.id
group by f.id;

create view public.public_members with (security_invoker = false) as
select m.id, m.name, m.student_year, m.family_id, f.name as family_name, m.created_at
from public.members m
join public.families f on f.id = m.family_id;

create view public.public_relationships with (security_invoker = false) as
select r.id, r.senior_id, r.junior_id, s.family_id
from public.relationships r
join public.public_members s on s.id = r.senior_id
join public.public_members j on j.id = r.junior_id;

create view public.public_stats with (security_invoker = false) as
select
  (select count(*) from public.public_families)::integer as family_count,
  (select count(*) from public.public_members)::integer as member_count,
  (select count(distinct student_year) from public.public_members)::integer as year_count,
  (select min(student_year) from public.public_members) as year_min,
  (select max(student_year) from public.public_members) as year_max,
  (select count(*) from public.public_relationships)::integer as relationship_count;

comment on view public.public_families is '公開家族列表';
comment on view public.public_members is '公開系友（姓名、級別、家族）';
comment on view public.public_relationships is '公開直屬關係';
comment on view public.public_stats is '首頁統計';

revoke all on public.public_families, public.public_members, public.public_relationships,
  public.public_stats from public, anon, authenticated;
grant select on public.public_families, public.public_members, public.public_relationships,
  public.public_stats to anon, authenticated;
