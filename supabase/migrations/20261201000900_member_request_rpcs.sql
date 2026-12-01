-- Member-facing RPCs: account status, binding (claim) requests, profile change
-- requests and relationship change requests.
--
-- Members never write request tables directly (RLS grants SELECT only). These
-- functions set requester / status / snapshots server-side, so clients cannot
-- forge reviewer fields or statuses.

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create function private.fail(p_code text, p_detail text, p_errcode text default 'P0001')
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%', p_code using errcode = p_errcode, detail = p_detail;
end;
$$;

create function private.require_signed_in()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    perform private.fail('NOT_AUTHENTICATED', '請先登入', '42501');
  end if;
  return uid;
end;
$$;

create function private.require_verified_member()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid;
begin
  perform private.require_signed_in();
  if not public.is_verified_member() then
    perform private.fail('NOT_VERIFIED', '帳號尚未通過系友身分驗證', '42501');
  end if;
  me := public.current_member_id();
  return me;
end;
$$;

create function private.member_snapshot(p_member public.members)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'name', p_member.name,
    'student_year', p_member.student_year,
    'family_id', p_member.family_id,
    'photo_url', p_member.photo_url,
    'introduction', p_member.introduction,
    'show_photo', p_member.show_photo,
    'show_introduction', p_member.show_introduction,
    'version', p_member.version
  );
$$;

-- Validates a proposal against the member's current data and returns only the
-- keys whose values actually change. Raises on unknown keys or invalid values.
create function private.normalize_member_changes(p_member public.members, p_proposed jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  allowed constant text[] := array[
    'name', 'student_year', 'family_id', 'photo_url', 'introduction',
    'show_photo', 'show_introduction'
  ];
  key text;
  value jsonb;
  changes jsonb := '{}'::jsonb;
  text_value text;
  int_value integer;
begin
  if p_proposed is null or jsonb_typeof(p_proposed) <> 'object' then
    perform private.fail('REQ_INVALID_PAYLOAD', '申請內容格式錯誤');
  end if;

  for key, value in select * from jsonb_each(p_proposed) loop
    if not key = any (allowed) then
      perform private.fail('REQ_FIELD_NOT_ALLOWED', format('不允許申請修改欄位：%s', key));
    end if;

    case key
      when 'name' then
        if jsonb_typeof(value) <> 'string' then
          perform private.fail('REQ_INVALID_VALUE', '姓名格式錯誤');
        end if;
        text_value := btrim(value #>> '{}');
        if char_length(text_value) not between 1 and 50 then
          perform private.fail('REQ_INVALID_VALUE', '姓名長度需為 1 到 50 字');
        end if;
        if text_value is distinct from p_member.name then
          changes := changes || jsonb_build_object('name', text_value);
        end if;

      when 'student_year' then
        if jsonb_typeof(value) <> 'number' then
          perform private.fail('REQ_INVALID_VALUE', '級別格式錯誤');
        end if;
        int_value := (value #>> '{}')::numeric::integer;
        if (value #>> '{}')::numeric <> int_value or int_value not between 1 and 200 then
          perform private.fail('REQ_INVALID_VALUE', '級別需為 1 到 200 的整數');
        end if;
        if int_value is distinct from p_member.student_year then
          changes := changes || jsonb_build_object('student_year', int_value);
        end if;

      when 'family_id' then
        if jsonb_typeof(value) <> 'string' then
          perform private.fail('REQ_INVALID_VALUE', '家族格式錯誤');
        end if;
        begin
          text_value := (value #>> '{}')::uuid::text;
        exception when invalid_text_representation then
          perform private.fail('REQ_INVALID_VALUE', '家族格式錯誤');
        end;
        if not exists (
          select 1 from public.families where id = text_value::uuid and is_active
        ) then
          perform private.fail('FAMILY_NOT_FOUND', '指定的家族不存在或已停用');
        end if;
        if text_value::uuid is distinct from p_member.family_id then
          changes := changes || jsonb_build_object('family_id', text_value);
        end if;

      when 'photo_url' then
        if jsonb_typeof(value) = 'null' then
          text_value := null;
        elsif jsonb_typeof(value) = 'string' then
          text_value := value #>> '{}';
          if char_length(text_value) > 300 or text_value !~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]+$' then
            perform private.fail('REQ_INVALID_VALUE', '照片路徑格式錯誤');
          end if;
        else
          perform private.fail('REQ_INVALID_VALUE', '照片路徑格式錯誤');
        end if;
        if text_value is distinct from p_member.photo_url then
          changes := changes || jsonb_build_object('photo_url', text_value);
        end if;

      when 'introduction' then
        if jsonb_typeof(value) = 'null' then
          text_value := null;
        elsif jsonb_typeof(value) = 'string' then
          text_value := nullif(btrim(value #>> '{}'), '');
          if char_length(text_value) > 2000 then
            perform private.fail('REQ_INVALID_VALUE', '個人介紹不可超過 2000 字');
          end if;
        else
          perform private.fail('REQ_INVALID_VALUE', '個人介紹格式錯誤');
        end if;
        if text_value is distinct from p_member.introduction then
          changes := changes || jsonb_build_object('introduction', text_value);
        end if;

      when 'show_photo', 'show_introduction' then
        if jsonb_typeof(value) <> 'boolean' then
          perform private.fail('REQ_INVALID_VALUE', '公開設定格式錯誤');
        end if;
        if (key = 'show_photo' and (value)::boolean is distinct from p_member.show_photo)
           or (key = 'show_introduction'
               and (value)::boolean is distinct from p_member.show_introduction) then
          changes := changes || jsonb_build_object(key, value);
        end if;
    end case;
  end loop;

  return changes;
end;
$$;

create function private.member_request_type(p_changes jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when (select bool_and(k in ('show_photo', 'show_introduction'))
          from jsonb_object_keys(p_changes) k) then 'visibility'
    when (select count(*) from jsonb_object_keys(p_changes)) > 1 then 'multiple'
    when p_changes ? 'name' then 'name'
    when p_changes ? 'student_year' then 'student_year'
    when p_changes ? 'family_id' then 'family'
    when p_changes ? 'photo_url' then 'photo'
    when p_changes ? 'introduction' then 'introduction'
    else 'multiple'
  end;
$$;

-- A new photo must be one the requester uploaded into their own folder.
create function private.assert_own_uploaded_photo(p_changes jsonb, p_user_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  path text := p_changes ->> 'photo_url';
begin
  if not (p_changes ? 'photo_url') or path is null then
    return;
  end if;
  if split_part(path, '/', 1) <> p_user_id::text then
    perform private.fail('REQ_PHOTO_NOT_OWNED', '只能使用自己上傳的照片');
  end if;
  if not exists (
    select 1 from storage.objects where bucket_id = 'member-photos' and name = path
  ) then
    perform private.fail('REQ_PHOTO_NOT_FOUND', '找不到上傳的照片，請重新上傳');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Account status
-- ---------------------------------------------------------------------------
create function public.get_my_account()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  result jsonb;
begin
  if uid is null then
    return null;
  end if;

  select jsonb_build_object(
    'user_id', u.id,
    'email', u.email,
    'email_confirmed', u.email_confirmed_at is not null,
    'role', r.role,
    'is_super_admin', coalesce(r.role = 'super_admin', false),
    'is_verified_member', public.is_verified_member(),
    'member', (
      select jsonb_build_object(
        'id', m.id,
        'name', m.name,
        'student_year', m.student_year,
        'family_id', m.family_id,
        'family_name', f.name,
        'photo_url', m.photo_url,
        'introduction', m.introduction,
        'show_photo', m.show_photo,
        'show_introduction', m.show_introduction,
        'version', m.version
      )
      from public.member_account_bindings b
      join public.members m on m.id = b.member_id
      join public.families f on f.id = m.family_id
      where b.user_id = u.id
    )
  )
  into result
  from auth.users u
  left join public.user_roles r on r.user_id = u.id
  where u.id = uid;

  return result;
end;
$$;

comment on function public.get_my_account() is '目前登入者的帳號狀態與綁定系友資料';

-- ---------------------------------------------------------------------------
-- Binding (claim) requests
-- ---------------------------------------------------------------------------
create function private.validate_binding_target(p_user_id uuid, p_member_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.member_account_bindings where user_id = p_user_id) then
    perform private.fail('ACCOUNT_ALREADY_BOUND', '此帳號已綁定系友資料');
  end if;
  if not exists (
    select 1 from public.members
    where id = p_member_id and is_active and deleted_at is null
  ) then
    perform private.fail('MEMBER_NOT_FOUND', '找不到指定的系友');
  end if;
  if exists (select 1 from public.member_account_bindings where member_id = p_member_id) then
    perform private.fail('MEMBER_ALREADY_BOUND', '此系友已綁定其他帳號，如有疑問請聯絡管理員');
  end if;
end;
$$;

create function public.submit_binding_request(p_member_id uuid, p_message text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  new_id uuid;
begin
  if not exists (
    select 1 from auth.users where id = uid and email_confirmed_at is not null
  ) then
    perform private.fail('EMAIL_NOT_CONFIRMED', '請先完成電子郵件驗證', '42501');
  end if;

  perform private.validate_binding_target(uid, p_member_id);

  begin
    insert into public.account_binding_requests (requester_id, member_id, message)
    values (uid, p_member_id, btrim(coalesce(p_message, '')))
    returning id into new_id;
  exception
    when unique_violation then
      perform private.fail('REQ_ALREADY_OPEN', '你已有一筆審核中的認領申請');
    when check_violation then
      perform private.fail('REQ_INVALID_VALUE', '說明需為 1 到 1000 字');
  end;

  return new_id;
end;
$$;

create function public.revise_binding_request(
  p_request_id uuid,
  p_member_id uuid,
  p_message text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  req public.account_binding_requests%rowtype;
begin
  select * into req from public.account_binding_requests
  where id = p_request_id and requester_id = uid
  for update;

  if req.id is null then
    perform private.fail('REQ_NOT_FOUND', '找不到這筆申請');
  end if;
  if req.status <> 'needs_revision' then
    perform private.fail('REQ_NOT_REVISABLE', '只有「退回補件」的申請可以修改');
  end if;

  perform private.validate_binding_target(uid, p_member_id);

  begin
    update public.account_binding_requests
    set member_id = p_member_id,
        message = btrim(coalesce(p_message, '')),
        status = 'pending'
    where id = req.id;
  exception when check_violation then
    perform private.fail('REQ_INVALID_VALUE', '說明需為 1 到 1000 字');
  end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profile change requests
-- ---------------------------------------------------------------------------
create function public.submit_member_change_request(p_proposed jsonb, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_verified_member();
  m public.members%rowtype;
  changes jsonb;
  new_id uuid;
begin
  select * into m from public.members where id = me;
  changes := private.normalize_member_changes(m, p_proposed);

  if changes = '{}'::jsonb then
    perform private.fail('REQ_NO_CHANGES', '申請內容與目前資料相同');
  end if;
  perform private.assert_own_uploaded_photo(changes, auth.uid());

  begin
    insert into public.member_change_requests (
      member_id, requester_id, request_type, current_data, proposed_data, reason
    )
    values (
      me, auth.uid(), private.member_request_type(changes),
      private.member_snapshot(m), changes, btrim(coalesce(p_reason, ''))
    )
    returning id into new_id;
  exception
    when unique_violation then
      perform private.fail('REQ_ALREADY_OPEN', '已有一筆尚未完成的個人資料申請');
    when check_violation then
      perform private.fail('REQ_INVALID_VALUE', '申請原因需為 1 到 1000 字');
  end;

  return new_id;
end;
$$;

create function public.revise_member_change_request(
  p_request_id uuid,
  p_proposed jsonb,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_verified_member();
  req public.member_change_requests%rowtype;
  m public.members%rowtype;
  changes jsonb;
begin
  select * into req from public.member_change_requests
  where id = p_request_id and requester_id = auth.uid()
  for update;

  if req.id is null then
    perform private.fail('REQ_NOT_FOUND', '找不到這筆申請');
  end if;
  if req.status <> 'needs_revision' then
    perform private.fail('REQ_NOT_REVISABLE', '只有「退回補件」的申請可以修改');
  end if;
  if req.member_id <> me then
    perform private.fail('REQ_BINDING_INVALID', '帳號綁定已變更，無法修改此申請');
  end if;

  select * into m from public.members where id = me;
  changes := private.normalize_member_changes(m, p_proposed);
  if changes = '{}'::jsonb then
    perform private.fail('REQ_NO_CHANGES', '申請內容與目前資料相同');
  end if;
  perform private.assert_own_uploaded_photo(changes, auth.uid());

  begin
    update public.member_change_requests
    set request_type = private.member_request_type(changes),
        current_data = private.member_snapshot(m),
        proposed_data = changes,
        reason = btrim(coalesce(p_reason, '')),
        status = 'pending'
    where id = req.id;
  exception when check_violation then
    perform private.fail('REQ_INVALID_VALUE', '申請原因需為 1 到 1000 字');
  end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Relationship change requests (only relationships that involve the requester)
-- ---------------------------------------------------------------------------
create function private.prepare_relationship_request(
  p_me uuid,
  p_request_type text,
  p_relationship_id uuid,
  p_senior_id uuid,
  p_junior_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  rel public.relationships%rowtype;
  senior uuid := p_senior_id;
  junior uuid := p_junior_id;
  snapshot jsonb;
begin
  if p_request_type not in ('add', 'update', 'delete') then
    perform private.fail('REQ_INVALID_VALUE', '申請類型錯誤');
  end if;

  if p_request_type in ('update', 'delete') then
    select * into rel from public.relationships where id = p_relationship_id;
    if rel.id is null then
      perform private.fail('REL_NOT_FOUND', '找不到這筆直屬關係');
    end if;
    if p_me not in (rel.senior_id, rel.junior_id) then
      perform private.fail('REQ_NOT_OWN_RELATIONSHIP', '只能申請與自己有關的直屬關係');
    end if;
    snapshot := jsonb_build_object(
      'senior_id', rel.senior_id,
      'junior_id', rel.junior_id,
      'updated_at', rel.updated_at
    );
  elsif p_relationship_id is not null then
    perform private.fail('REQ_INVALID_VALUE', '新增申請不可指定既有關係');
  end if;

  if p_request_type = 'delete' then
    senior := rel.senior_id;
    junior := rel.junior_id;
  else
    if senior is null or junior is null then
      perform private.fail('REQ_INVALID_VALUE', '請選擇直屬學長姐與學弟妹');
    end if;
    if p_me not in (senior, junior) then
      perform private.fail('REQ_NOT_OWN_RELATIONSHIP', '只能申請與自己有關的直屬關係');
    end if;
    if p_request_type = 'update' and senior = rel.senior_id and junior = rel.junior_id then
      perform private.fail('REQ_NO_CHANGES', '申請內容與目前資料相同');
    end if;
    if exists (
      select 1 from public.relationships
      where senior_id = senior and junior_id = junior
        and (p_relationship_id is null or id <> p_relationship_id)
    ) then
      perform private.fail('REL_DUPLICATE', '這筆直屬關係已經存在');
    end if;
    perform private.validate_relationship_pair(senior, junior, p_relationship_id);
  end if;

  return jsonb_build_object(
    'senior_id', senior,
    'junior_id', junior,
    'current_data', snapshot
  );
end;
$$;

create function public.submit_relationship_change_request(
  p_request_type text,
  p_relationship_id uuid,
  p_senior_id uuid,
  p_junior_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_verified_member();
  prepared jsonb;
  new_id uuid;
begin
  prepared := private.prepare_relationship_request(
    me, p_request_type, p_relationship_id, p_senior_id, p_junior_id
  );

  if exists (
    select 1 from public.relationship_change_requests
    where requester_id = auth.uid()
      and status in ('pending', 'needs_revision')
      and (
        (p_relationship_id is not null and relationship_id = p_relationship_id)
        or (senior_id = (prepared ->> 'senior_id')::uuid
            and junior_id = (prepared ->> 'junior_id')::uuid)
      )
  ) then
    perform private.fail('REQ_ALREADY_OPEN', '已有一筆相同的直屬關係申請尚未完成');
  end if;

  begin
    insert into public.relationship_change_requests (
      requester_id, request_type, relationship_id, senior_id, junior_id, current_data, reason
    )
    values (
      auth.uid(),
      p_request_type,
      p_relationship_id,
      (prepared ->> 'senior_id')::uuid,
      (prepared ->> 'junior_id')::uuid,
      prepared -> 'current_data',
      btrim(coalesce(p_reason, ''))
    )
    returning id into new_id;
  exception when check_violation then
    perform private.fail('REQ_INVALID_VALUE', '申請原因需為 1 到 1000 字');
  end;

  return new_id;
end;
$$;

create function public.revise_relationship_change_request(
  p_request_id uuid,
  p_senior_id uuid,
  p_junior_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_verified_member();
  req public.relationship_change_requests%rowtype;
  prepared jsonb;
begin
  select * into req from public.relationship_change_requests
  where id = p_request_id and requester_id = auth.uid()
  for update;

  if req.id is null then
    perform private.fail('REQ_NOT_FOUND', '找不到這筆申請');
  end if;
  if req.status <> 'needs_revision' then
    perform private.fail('REQ_NOT_REVISABLE', '只有「退回補件」的申請可以修改');
  end if;

  prepared := private.prepare_relationship_request(
    me, req.request_type, req.relationship_id, p_senior_id, p_junior_id
  );

  begin
    update public.relationship_change_requests
    set senior_id = (prepared ->> 'senior_id')::uuid,
        junior_id = (prepared ->> 'junior_id')::uuid,
        current_data = prepared -> 'current_data',
        reason = btrim(coalesce(p_reason, '')),
        status = 'pending'
    where id = req.id;
  exception when check_violation then
    perform private.fail('REQ_INVALID_VALUE', '申請原因需為 1 到 1000 字');
  end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on all functions in schema private from public;

revoke all on function public.get_my_account() from public, anon;
revoke all on function public.submit_binding_request(uuid, text) from public, anon;
revoke all on function public.revise_binding_request(uuid, uuid, text) from public, anon;
revoke all on function public.submit_member_change_request(jsonb, text) from public, anon;
revoke all on function public.revise_member_change_request(uuid, jsonb, text) from public, anon;
revoke all on function public.submit_relationship_change_request(text, uuid, uuid, uuid, text)
  from public, anon;
revoke all on function public.revise_relationship_change_request(uuid, uuid, uuid, text)
  from public, anon;

grant execute on function public.get_my_account() to authenticated;
grant execute on function public.submit_binding_request(uuid, text) to authenticated;
grant execute on function public.revise_binding_request(uuid, uuid, text) to authenticated;
grant execute on function public.submit_member_change_request(jsonb, text) to authenticated;
grant execute on function public.revise_member_change_request(uuid, jsonb, text) to authenticated;
grant execute on function public.submit_relationship_change_request(text, uuid, uuid, uuid, text)
  to authenticated;
grant execute on function public.revise_relationship_change_request(uuid, uuid, uuid, text)
  to authenticated;
