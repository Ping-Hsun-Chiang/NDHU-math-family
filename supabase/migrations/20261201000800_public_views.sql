-- Public read model.
--
-- These views run with the owner's privileges (security_invoker = false), so they
-- can read the closed base tables, but they project ONLY whitelisted columns and
-- only active, non-deleted rows of active families. Optional fields (photo,
-- introduction) are nulled unless the member chose to show them.

create view public.public_families
with (security_invoker = false)
as
select
  f.id,
  f.name,
  f.description,
  count(m.id)::integer as member_count,
  count(distinct m.student_year)::integer as year_count,
  min(m.student_year) as year_min,
  max(m.student_year) as year_max
from public.families f
left join public.members m
  on m.family_id = f.id and m.is_active and m.deleted_at is null
where f.is_active
group by f.id;

comment on view public.public_families is '公開家族列表（含成員數與涵蓋級數）';

create view public.public_members
with (security_invoker = false)
as
select
  m.id,
  m.name,
  m.student_year,
  m.family_id,
  f.name as family_name,
  case when m.show_photo then m.photo_url end as photo_url,
  case when m.show_introduction then m.introduction end as introduction,
  m.created_at
from public.members m
join public.families f on f.id = m.family_id
where m.is_active
  and m.deleted_at is null
  and f.is_active;

comment on view public.public_members is '公開系友資料（只含允許公開的欄位）';

create view public.public_relationships
with (security_invoker = false)
as
select
  r.id,
  r.senior_id,
  r.junior_id,
  s.family_id
from public.relationships r
join public.public_members s on s.id = r.senior_id
join public.public_members j on j.id = r.junior_id;

comment on view public.public_relationships is '公開直屬關係（雙方皆為公開有效系友）';

create view public.public_stats
with (security_invoker = false)
as
select
  (select count(*) from public.public_families)::integer as family_count,
  (select count(*) from public.public_members)::integer as member_count,
  (select count(distinct student_year) from public.public_members)::integer as year_count,
  (select min(student_year) from public.public_members) as year_min,
  (select max(student_year) from public.public_members) as year_max,
  (select count(*) from public.public_relationships)::integer as relationship_count;

comment on view public.public_stats is '首頁統計數字';

revoke all on public.public_families, public.public_members,
  public.public_relationships, public.public_stats from public, anon, authenticated;
grant select on public.public_families, public.public_members,
  public.public_relationships, public.public_stats to anon, authenticated;
