-- Data-integrity triggers. These run for every writer (admin UI, RPCs, CSV import, SQL),
-- so the rules cannot be bypassed by any client.
--
-- Error convention: `message` is a stable machine code the frontend maps to text,
-- `detail` is a human-readable Traditional Chinese explanation.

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
  return new;
end;
$$;

create trigger families_touch_updated_at before update on public.families
  for each row execute function private.touch_updated_at();
create trigger member_private_info_touch_updated_at before update on public.member_private_info
  for each row execute function private.touch_updated_at();
create trigger relationships_touch_updated_at before update on public.relationships
  for each row execute function private.touch_updated_at();
create trigger account_binding_requests_touch_updated_at before update on public.account_binding_requests
  for each row execute function private.touch_updated_at();
create trigger member_change_requests_touch_updated_at before update on public.member_change_requests
  for each row execute function private.touch_updated_at();
create trigger relationship_change_requests_touch_updated_at before update on public.relationship_change_requests
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- members: version, updated_at, and consistency with existing relationships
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
  -- Only profile data counts as a change for optimistic locking; the
  -- auth_user_id mirror maintained by the binding trigger does not.
  if (new.name, new.student_year, new.family_id, new.photo_url, new.introduction,
      new.show_photo, new.show_introduction, new.is_active, new.deleted_at)
     is distinct from
     (old.name, old.student_year, old.family_id, old.photo_url, old.introduction,
      old.show_photo, old.show_introduction, old.is_active, old.deleted_at) then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  new.updated_at := clock_timestamp();
  new.created_at := old.created_at;

  -- Changing family would turn every existing relationship into a cross-family one.
  if new.family_id is distinct from old.family_id then
    select count(*) into conflict_count
    from public.relationships r
    where r.senior_id = new.id or r.junior_id = new.id;

    if conflict_count > 0 then
      raise exception 'MEMBER_FAMILY_HAS_RELATIONSHIPS'
        using errcode = '23514',
              detail = format('此系友仍有 %s 筆直屬關係，請先移除這些關係再變更家族', conflict_count);
    end if;
  end if;

  -- Changing year must keep every senior strictly earlier than every junior.
  if new.student_year is distinct from old.student_year then
    if exists (
      select 1
      from public.relationships r
      join public.members s on s.id = r.senior_id
      where r.junior_id = new.id and s.student_year >= new.student_year
    ) or exists (
      select 1
      from public.relationships r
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
-- relationships: same family, active members, year order, no cycles
-- ---------------------------------------------------------------------------

-- True when adding senior -> junior would close a cycle (junior already reaches senior).
-- `ignore_id` excludes the row being updated.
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

-- Validates a proposed senior -> junior pair and raises a coded error when invalid.
-- Shared by the trigger, request submission and CSV import.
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

  if not senior.is_active or senior.deleted_at is not null
     or not junior.is_active or junior.deleted_at is not null then
    raise exception 'REL_MEMBER_INACTIVE' using errcode = '23514', detail = '只能為有效的系友建立直屬關係';
  end if;

  if senior.family_id <> junior.family_id then
    raise exception 'REL_CROSS_FAMILY' using errcode = '23514', detail = '不允許跨家族建立直屬關係';
  end if;

  if senior.student_year >= junior.student_year then
    raise exception 'REL_YEAR_ORDER'
      using errcode = '23514', detail = '直屬學長姐的級別必須早於學弟妹，同級不能互為直屬';
  end if;

  -- Serialize relationship writes within a family so two concurrent transactions
  -- cannot each pass the cycle check and together form a cycle.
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
    new.senior_id,
    new.junior_id,
    case when tg_op = 'UPDATE' then old.id end
  );
  return new;
end;
$$;

create trigger relationships_before_write before insert or update on public.relationships
  for each row execute function private.relationships_before_write();

-- ---------------------------------------------------------------------------
-- member_account_bindings -> members.auth_user_id mirror
-- ---------------------------------------------------------------------------
create function private.sync_member_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    update public.members set auth_user_id = null
    where id = old.member_id and auth_user_id = old.user_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    update public.members set auth_user_id = new.user_id where id = new.member_id;
  end if;
  return null;
end;
$$;

create trigger member_account_bindings_sync after insert or update or delete
  on public.member_account_bindings
  for each row execute function private.sync_member_auth_user();

-- ---------------------------------------------------------------------------
-- Audit: every write to official data by a signed-in user lands in admin_logs.
-- Bulk operations can set `app.skip_row_audit = on` locally and log one summary row.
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
  key_column text;
begin
  if coalesce(current_setting('app.skip_row_audit', true), '') = 'on' then
    return null;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    old_row := to_jsonb(old);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    new_row := to_jsonb(new);
  end if;

  key_column := case tg_table_name
    when 'member_private_info' then 'member_id'
    when 'user_roles' then 'user_id'
    else 'id'
  end;

  insert into public.admin_logs (admin_id, action, target_type, target_id, old_data, new_data)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    (coalesce(new_row, old_row) ->> key_column)::uuid,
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
create trigger member_private_info_audit after insert or update or delete on public.member_private_info
  for each row execute function private.audit_row_change();
create trigger relationships_audit after insert or update or delete on public.relationships
  for each row execute function private.audit_row_change();
create trigger member_account_bindings_audit after insert or update or delete on public.member_account_bindings
  for each row execute function private.audit_row_change();
create trigger user_roles_audit after insert or update or delete on public.user_roles
  for each row execute function private.audit_row_change();

-- Logs are append-only, even for the table owner acting through the API.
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
