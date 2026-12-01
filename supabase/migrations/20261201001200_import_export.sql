-- Transactional CSV import and full backup export (super admin only).

-- ---------------------------------------------------------------------------
-- Import
--
-- Payload (built by the admin UI from CSV files):
-- {
--   "families":      [{ "id"?, "name", "description"?, "is_active"? }],
--   "members":       [{ "id"?, "ref"?, "name", "student_year", "family", "is_active"? }],
--   "relationships": [{ "senior", "junior" }]   -- member id or a `ref` from members
-- }
--
-- Everything runs in one transaction: the first invalid row raises
-- IMPORT_INVALID (detail names the file, row and reason) and nothing is written.
-- Integrity triggers (same family, year order, cycles, duplicates) still apply.
-- ---------------------------------------------------------------------------
create function private.import_fail(p_where text, p_reason text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'IMPORT_INVALID' using errcode = 'P0001', detail = p_where || '：' || p_reason;
end;
$$;

create function private.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

create function public.admin_import_batch(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  item jsonb;
  row_no integer;
  v_family_id uuid;
  v_member_id uuid;
  v_senior_id uuid;
  v_junior_id uuid;
  refs jsonb := '{}'::jsonb;
  counts jsonb := jsonb_build_object(
    'families_created', 0, 'families_updated', 0,
    'members_created', 0, 'members_updated', 0,
    'relationships_created', 0, 'relationships_skipped', 0
  );
  err_message text;
  err_detail text;
  location text;
  inserted boolean;
begin
  perform private.assert_super_admin();
  if jsonb_typeof(p_payload) <> 'object' then
    perform private.import_fail('匯入資料', '格式錯誤');
  end if;

  -- One summary log entry instead of thousands of row-level ones.
  perform set_config('app.skip_row_audit', 'on', true);

  -- Families -----------------------------------------------------------------
  row_no := 1;
  for item in select * from jsonb_array_elements(coalesce(p_payload -> 'families', '[]')) loop
    row_no := row_no + 1;
    location := format('families.csv 第 %s 列', row_no);
    if nullif(btrim(item ->> 'name'), '') is null then
      perform private.import_fail(location, '缺少家族名稱');
    end if;
    begin
      if nullif(item ->> 'id', '') is not null then
        v_family_id := private.try_uuid(item ->> 'id');
        update public.families
        set name = btrim(item ->> 'name'),
            description = nullif(btrim(item ->> 'description'), ''),
            is_active = coalesce((item ->> 'is_active')::boolean, true)
        where id = v_family_id;
        if not found then
          perform private.import_fail(location, '找不到 id 為 ' || (item ->> 'id') || ' 的家族');
        end if;
        counts := jsonb_set(counts, '{families_updated}', to_jsonb((counts ->> 'families_updated')::int + 1));
      else
        insert into public.families (name, description, is_active)
        values (
          btrim(item ->> 'name'),
          nullif(btrim(item ->> 'description'), ''),
          coalesce((item ->> 'is_active')::boolean, true)
        )
        on conflict (name) do update
          set description = coalesce(excluded.description, public.families.description),
              is_active = excluded.is_active
        returning (xmax = 0) into inserted;
        counts := jsonb_set(
          counts,
          case when inserted then '{families_created}' else '{families_updated}' end::text[],
          to_jsonb((counts ->> case when inserted then 'families_created' else 'families_updated' end)::int + 1)
        );
      end if;
    exception
      when sqlstate 'P0001' then raise;
      when others then
        get stacked diagnostics err_message = message_text, err_detail = pg_exception_detail;
        perform private.import_fail(location, coalesce(nullif(err_detail, ''), err_message));
    end;
  end loop;

  -- Members ------------------------------------------------------------------
  row_no := 1;
  for item in select * from jsonb_array_elements(coalesce(p_payload -> 'members', '[]')) loop
    row_no := row_no + 1;
    location := format('members.csv 第 %s 列', row_no);
    if nullif(btrim(item ->> 'name'), '') is null then
      perform private.import_fail(location, '缺少姓名');
    end if;
    if (item ->> 'student_year') !~ '^\d{1,3}$' then
      perform private.import_fail(location, '級別必須是整數');
    end if;

    select f.id into v_family_id from public.families f
    where f.id = private.try_uuid(item ->> 'family') or f.name = btrim(item ->> 'family');
    if v_family_id is null then
      perform private.import_fail(location, '找不到家族「' || coalesce(item ->> 'family', '') || '」');
    end if;

    begin
      if nullif(item ->> 'id', '') is not null then
        v_member_id := private.try_uuid(item ->> 'id');
        update public.members
        set name = btrim(item ->> 'name'),
            student_year = (item ->> 'student_year')::smallint,
            family_id = v_family_id,
            is_active = coalesce((item ->> 'is_active')::boolean, true)
        where id = v_member_id;
        if not found then
          perform private.import_fail(location, '找不到 id 為 ' || (item ->> 'id') || ' 的系友');
        end if;
        counts := jsonb_set(counts, '{members_updated}', to_jsonb((counts ->> 'members_updated')::int + 1));
      else
        insert into public.members (name, student_year, family_id, is_active)
        values (
          btrim(item ->> 'name'),
          (item ->> 'student_year')::smallint,
          v_family_id,
          coalesce((item ->> 'is_active')::boolean, true)
        )
        returning id into v_member_id;
        counts := jsonb_set(counts, '{members_created}', to_jsonb((counts ->> 'members_created')::int + 1));
      end if;
    exception
      when sqlstate 'P0001' then raise;
      when others then
        get stacked diagnostics err_message = message_text, err_detail = pg_exception_detail;
        perform private.import_fail(location, coalesce(nullif(err_detail, ''), err_message));
    end;

    if nullif(btrim(item ->> 'ref'), '') is not null then
      if refs ? btrim(item ->> 'ref') then
        perform private.import_fail(location, '代號「' || btrim(item ->> 'ref') || '」重複');
      end if;
      refs := refs || jsonb_build_object(btrim(item ->> 'ref'), v_member_id);
    end if;
  end loop;

  -- Relationships --------------------------------------------------------------
  row_no := 1;
  for item in select * from jsonb_array_elements(coalesce(p_payload -> 'relationships', '[]')) loop
    row_no := row_no + 1;
    location := format('relationships.csv 第 %s 列', row_no);

    v_senior_id := coalesce(
      (refs ->> btrim(coalesce(item ->> 'senior', '')))::uuid,
      (select id from public.members where id = private.try_uuid(item ->> 'senior'))
    );
    v_junior_id := coalesce(
      (refs ->> btrim(coalesce(item ->> 'junior', '')))::uuid,
      (select id from public.members where id = private.try_uuid(item ->> 'junior'))
    );
    if v_senior_id is null then
      perform private.import_fail(location, '找不到學長姐「' || coalesce(item ->> 'senior', '') || '」');
    end if;
    if v_junior_id is null then
      perform private.import_fail(location, '找不到學弟妹「' || coalesce(item ->> 'junior', '') || '」');
    end if;

    begin
      insert into public.relationships (senior_id, junior_id)
      values (v_senior_id, v_junior_id)
      on conflict (senior_id, junior_id) do nothing;
      if found then
        counts := jsonb_set(counts, '{relationships_created}', to_jsonb((counts ->> 'relationships_created')::int + 1));
      else
        counts := jsonb_set(counts, '{relationships_skipped}', to_jsonb((counts ->> 'relationships_skipped')::int + 1));
      end if;
    exception
      when sqlstate 'P0001' then raise;
      when others then
        get stacked diagnostics err_message = message_text, err_detail = pg_exception_detail;
        perform private.import_fail(location, coalesce(nullif(err_detail, ''), err_message));
    end;
  end loop;

  perform set_config('app.skip_row_audit', 'off', true);
  perform private.write_admin_log('import_batch', 'import', null, null, counts);
  return counts;
end;
$$;

comment on function public.admin_import_batch(jsonb) is
  'CSV 交易式匯入：任何一列錯誤即整批回滾';

-- ---------------------------------------------------------------------------
-- Full backup: one consistent snapshot of every application table.
-- ---------------------------------------------------------------------------
create function public.admin_export_backup()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.assert_super_admin();
  return jsonb_build_object(
    'format', 'ndhu-math-family-backup',
    'version', 1,
    'exported_at', now(),
    'tables', jsonb_build_object(
      'families', (select coalesce(jsonb_agg(t order by t.name), '[]') from public.families t),
      'members', (select coalesce(jsonb_agg(t order by t.student_year, t.name), '[]') from public.members t),
      'member_private_info', (select coalesce(jsonb_agg(t), '[]') from public.member_private_info t),
      'relationships', (select coalesce(jsonb_agg(t order by t.created_at), '[]') from public.relationships t),
      'user_roles', (select coalesce(jsonb_agg(t), '[]') from public.user_roles t),
      'member_account_bindings', (select coalesce(jsonb_agg(t), '[]') from public.member_account_bindings t),
      'account_binding_requests', (select coalesce(jsonb_agg(t order by t.created_at), '[]') from public.account_binding_requests t),
      'member_change_requests', (select coalesce(jsonb_agg(t order by t.created_at), '[]') from public.member_change_requests t),
      'relationship_change_requests', (select coalesce(jsonb_agg(t order by t.created_at), '[]') from public.relationship_change_requests t),
      'admin_logs', (select coalesce(jsonb_agg(t order by t.created_at), '[]') from public.admin_logs t)
    )
  );
end;
$$;

comment on function public.admin_export_backup() is '完整資料備份（JSON）';

revoke all on all functions in schema private from public;
revoke all on function public.admin_import_batch(jsonb) from public, anon;
revoke all on function public.admin_export_backup() from public, anon;
grant execute on function public.admin_import_batch(jsonb) to authenticated;
grant execute on function public.admin_export_backup() to authenticated;
