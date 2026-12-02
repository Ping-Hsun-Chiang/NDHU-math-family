-- Permission helper and data-integrity rules. Triggers apply to every writer
-- (admin UI, CSV import, SQL), so the rules cannot be bypassed.
--
-- Error convention: `message` is a stable code the frontend maps to text,
-- `detail` is a Traditional Chinese explanation.

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

comment on function public.is_admin() is '目前登入者是否為管理員';

create function private.assert_admin()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = '只有管理員可以執行此操作';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  new.created_at := old.created_at;
  return new;
end;
$$;

create trigger families_touch_updated_at before update on public.families
  for each row execute function private.touch_updated_at();

-- The 13 families are fixed: their numbers never change.
create function private.families_keep_position()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.position is distinct from old.position then
    raise exception 'FAMILY_FIXED' using errcode = '42501', detail = '家族編號固定為 1 到 13，不能修改';
  end if;
  return new;
end;
$$;

create trigger families_keep_position before update on public.families
  for each row execute function private.families_keep_position();

-- ---------------------------------------------------------------------------
-- members: keep existing relationships valid when family or 級 changes
-- ---------------------------------------------------------------------------
create function private.members_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  conflict_count integer;
begin
  new.updated_at := clock_timestamp();
  new.created_at := old.created_at;

  if new.family_id is distinct from old.family_id then
    select count(*) into conflict_count
    from public.relationships r
    where r.senior_id = new.id or r.junior_id = new.id;
    if conflict_count > 0 then
      raise exception 'MEMBER_FAMILY_HAS_RELATIONSHIPS'
        using errcode = '23514',
              detail = format('此系友仍有 %s 筆直屬關係，請先刪除這些關係再變更家族', conflict_count);
    end if;
  end if;

  if new.student_year is distinct from old.student_year then
    if exists (
      select 1 from public.relationships r
      join public.members s on s.id = r.senior_id
      where r.junior_id = new.id and s.student_year >= new.student_year
    ) or exists (
      select 1 from public.relationships r
      join public.members j on j.id = r.junior_id
      where r.senior_id = new.id and j.student_year <= new.student_year
    ) then
      raise exception 'MEMBER_YEAR_CONFLICT'
        using errcode = '23514',
              detail = '變更後的級別會使直屬學長姐不早於學弟妹，請先調整相關直屬關係';
    end if;
  end if;

  return new;
end;
$$;

create trigger members_before_update before update on public.members
  for each row execute function private.members_before_update();

-- ---------------------------------------------------------------------------
-- relationships: same family, 級 order, no cycles
-- ---------------------------------------------------------------------------

-- True when senior -> junior would close a cycle (junior already reaches senior).
create function private.relationship_creates_cycle(
  p_senior_id uuid,
  p_junior_id uuid,
  p_ignore_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with recursive descendants(id) as (
    select p_junior_id
    union
    select r.junior_id
    from public.relationships r
    join descendants d on r.senior_id = d.id
    where p_ignore_id is null or r.id <> p_ignore_id
  )
  select exists (select 1 from descendants where id = p_senior_id);
$$;

create function private.validate_relationship_pair(
  p_senior_id uuid,
  p_junior_id uuid,
  p_ignore_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  senior public.members%rowtype;
  junior public.members%rowtype;
begin
  if p_senior_id = p_junior_id then
    raise exception 'REL_SELF' using errcode = '23514', detail = '不能將自己設為自己的直屬';
  end if;

  select * into senior from public.members where id = p_senior_id;
  select * into junior from public.members where id = p_junior_id;
  if senior.id is null or junior.id is null then
    raise exception 'REL_MEMBER_NOT_FOUND' using errcode = '23503', detail = '直屬關係中的系友不存在';
  end if;
  if senior.family_id <> junior.family_id then
    raise exception 'REL_CROSS_FAMILY' using errcode = '23514', detail = '不允許跨家族建立直屬關係';
  end if;
  if senior.student_year >= junior.student_year then
    raise exception 'REL_YEAR_ORDER'
      using errcode = '23514', detail = '直屬學長姐的級別必須早於學弟妹，同級不能互為直屬';
  end if;

  -- Serialize writes per family so concurrent inserts cannot jointly form a cycle.
  perform pg_advisory_xact_lock(hashtextextended('relationships:' || senior.family_id::text, 0));

  if private.relationship_creates_cycle(p_senior_id, p_junior_id, p_ignore_id) then
    raise exception 'REL_CYCLE' using errcode = '23514', detail = '此直屬關係會形成循環';
  end if;
end;
$$;

create function private.relationships_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
  end if;
  perform private.validate_relationship_pair(
    new.senior_id, new.junior_id, case when tg_op = 'UPDATE' then old.id end
  );
  return new;
end;
$$;

create trigger relationships_before_write before insert or update on public.relationships
  for each row execute function private.relationships_before_write();

-- ---------------------------------------------------------------------------
-- feedback: anonymous inserts are always "new" and lightly rate-limited
-- ---------------------------------------------------------------------------
create function private.feedback_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Restoring a backup keeps rows exactly as exported.
  if coalesce(current_setting('app.restoring', true), '') = 'on' then
    return new;
  end if;

  -- Visitors cannot pre-mark their message as handled.
  new.status := 'new';
  new.handled_at := null;
  new.handled_by := null;
  new.created_at := now();
  new.sender_name := nullif(btrim(new.sender_name), '');
  new.contact := nullif(btrim(new.contact), '');
  new.message := btrim(new.message);

  -- Simple flood protection for a public form.
  if (select count(*) from public.feedback where created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'FEEDBACK_RATE_LIMIT'
      using errcode = 'P0001', detail = '目前留言太多，請稍後再試';
  end if;
  return new;
end;
$$;

create trigger feedback_before_insert before insert on public.feedback
  for each row execute function private.feedback_before_insert();

-- ---------------------------------------------------------------------------
-- Audit: every change to official data is logged. Bulk imports can set
-- `app.skip_row_audit = on` locally and write one summary row instead.
-- ---------------------------------------------------------------------------
create function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_row jsonb;
  new_row jsonb;
begin
  if coalesce(current_setting('app.skip_row_audit', true), '') = 'on' then
    return null;
  end if;
  if tg_op in ('UPDATE', 'DELETE') then old_row := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then new_row := to_jsonb(new); end if;

  insert into public.admin_logs (admin_id, action, target_type, target_id, old_data, new_data)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    (coalesce(new_row, old_row) ->> case tg_table_name when 'admins' then 'user_id' else 'id' end)::uuid,
    old_row,
    new_row
  );
  return null;
end;
$$;

create trigger families_audit after insert or update or delete on public.families
  for each row execute function private.audit_row_change();
create trigger members_audit after insert or update or delete on public.members
  for each row execute function private.audit_row_change();
create trigger relationships_audit after insert or update or delete on public.relationships
  for each row execute function private.audit_row_change();
create trigger admins_audit after insert or update or delete on public.admins
  for each row execute function private.audit_row_change();

create function private.reject_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'LOG_IMMUTABLE' using errcode = '42501', detail = '操作紀錄不可修改或刪除';
end;
$$;

create trigger admin_logs_immutable before update or delete on public.admin_logs
  for each row execute function private.reject_log_mutation();

revoke all on all functions in schema private from public;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function private.assert_admin() to authenticated;
