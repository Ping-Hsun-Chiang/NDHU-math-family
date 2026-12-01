-- Super-admin RPCs: reviewing requests and managing account bindings.
--
-- Each function is one transaction: any raised error rolls back every change,
-- so official data and request status can never diverge.

create function private.write_admin_log(
  p_action text,
  p_target_type text,
  p_target_id uuid,
  p_old jsonb,
  p_new jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admin_logs (admin_id, action, target_type, target_id, old_data, new_data)
  values (auth.uid(), p_action, p_target_type, p_target_id, p_old, p_new);
$$;

create function private.validate_review_decision(p_decision text, p_note text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_decision not in ('approve', 'reject', 'needs_revision') then
    perform private.fail('REVIEW_INVALID_DECISION', '審核結果錯誤');
  end if;
  if p_decision in ('reject', 'needs_revision') and nullif(btrim(coalesce(p_note, '')), '') is null then
    perform private.fail('REVIEW_NOTE_REQUIRED', '拒絕或退回補件時必須填寫審核備註');
  end if;
  if char_length(p_note) > 1000 then
    perform private.fail('REQ_INVALID_VALUE', '審核備註不可超過 1000 字');
  end if;
end;
$$;

-- Creates the binding and grants verified_member (keeps an existing super_admin role).
create function private.bind_account(p_member_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.validate_binding_target(p_user_id, p_member_id);

  insert into public.member_account_bindings (member_id, user_id, verified_by)
  values (p_member_id, p_user_id, auth.uid());

  insert into public.user_roles (user_id, role)
  values (p_user_id, 'verified_member')
  on conflict (user_id) do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Binding requests
-- ---------------------------------------------------------------------------
create function public.admin_review_binding_request(
  p_request_id uuid,
  p_decision text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.account_binding_requests%rowtype;
begin
  perform private.assert_super_admin();
  perform private.validate_review_decision(p_decision, p_note);

  select * into req from public.account_binding_requests where id = p_request_id for update;
  if req.id is null then
    perform private.fail('REQ_NOT_FOUND', '找不到這筆申請');
  end if;
  if req.status <> 'pending' then
    perform private.fail('REQ_NOT_PENDING', '這筆申請已審核過，不可重複審核');
  end if;

  if p_decision = 'approve' then
    perform private.bind_account(req.member_id, req.requester_id);
  end if;

  update public.account_binding_requests
  set status = case p_decision
        when 'approve' then 'approved'
        when 'reject' then 'rejected'
        else 'needs_revision'
      end::public.request_status,
      reviewer_id = auth.uid(),
      reviewer_note = nullif(btrim(coalesce(p_note, '')), ''),
      reviewed_at = now()
  where id = req.id;

  perform private.write_admin_log(
    'review_binding_request:' || p_decision, 'account_binding_requests', req.id,
    to_jsonb(req), jsonb_build_object('decision', p_decision, 'note', p_note)
  );
end;
$$;

create function public.admin_bind_account(p_member_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_super_admin();
  perform private.bind_account(p_member_id, p_user_id);
  perform private.write_admin_log(
    'bind_account', 'members', p_member_id, null, jsonb_build_object('user_id', p_user_id)
  );
end;
$$;

create function public.admin_unbind_account(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  binding public.member_account_bindings%rowtype;
begin
  perform private.assert_super_admin();

  delete from public.member_account_bindings where member_id = p_member_id
  returning * into binding;
  if binding.id is null then
    perform private.fail('BINDING_NOT_FOUND', '此系友沒有綁定帳號');
  end if;

  delete from public.user_roles where user_id = binding.user_id and role = 'verified_member';

  perform private.write_admin_log(
    'unbind_account', 'members', p_member_id, to_jsonb(binding), null
  );
end;
$$;

-- Lists auth accounts for the binding screen (email is visible to the admin only).
create function public.admin_list_accounts()
returns table (
  user_id uuid,
  email text,
  email_confirmed_at timestamptz,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  role public.app_role,
  member_id uuid,
  member_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.assert_super_admin();
  return query
  select u.id, u.email::text, u.email_confirmed_at, u.created_at, u.last_sign_in_at,
         r.role, m.id, m.name
  from auth.users u
  left join public.user_roles r on r.user_id = u.id
  left join public.member_account_bindings b on b.user_id = u.id
  left join public.members m on m.id = b.member_id
  order by u.created_at desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profile change requests
-- ---------------------------------------------------------------------------
create function public.admin_review_member_change_request(
  p_request_id uuid,
  p_decision text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.member_change_requests%rowtype;
  m public.members%rowtype;
  changes jsonb;
begin
  perform private.assert_super_admin();
  perform private.validate_review_decision(p_decision, p_note);

  -- 1. Lock the request and make sure it is still pending (blocks double approval).
  select * into req from public.member_change_requests where id = p_request_id for update;
  if req.id is null then
    perform private.fail('REQ_NOT_FOUND', '找不到這筆申請');
  end if;
  if req.status <> 'pending' then
    perform private.fail('REQ_NOT_PENDING', '這筆申請已審核過，不可重複審核');
  end if;

  if p_decision = 'approve' then
    -- 2. The requester must still be bound to this member as a verified account.
    if not exists (
      select 1
      from public.member_account_bindings b
      join public.user_roles r on r.user_id = b.user_id
      where b.user_id = req.requester_id
        and b.member_id = req.member_id
        and r.role in ('verified_member', 'super_admin')
    ) then
      perform private.fail('REQ_BINDING_INVALID', '申請人已不再綁定此系友，無法核准');
    end if;

    -- 3. Lock the member and reject if someone changed it since the request was made.
    select * into m from public.members where id = req.member_id for update;
    if not m.is_active or m.deleted_at is not null then
      perform private.fail('MEMBER_INACTIVE', '此系友資料已停用或刪除');
    end if;
    if m.version <> (req.current_data ->> 'version')::integer then
      perform private.fail('REQ_STALE', '系友資料在申請後已被修改，請退回補件讓申請人重新確認');
    end if;

    -- 4. Re-validate the proposal against current rules (e.g. family still active).
    changes := private.normalize_member_changes(m, req.proposed_data);

    -- 5. Apply. Triggers enforce relationship consistency and write row-level audit logs.
    update public.members
    set name = case when changes ? 'name' then changes ->> 'name' else name end,
        student_year = case when changes ? 'student_year'
                            then (changes ->> 'student_year')::smallint else student_year end,
        family_id = case when changes ? 'family_id'
                         then (changes ->> 'family_id')::uuid else family_id end,
        photo_url = case when changes ? 'photo_url' then changes ->> 'photo_url' else photo_url end,
        introduction = case when changes ? 'introduction'
                            then changes ->> 'introduction' else introduction end,
        show_photo = case when changes ? 'show_photo'
                          then (changes ->> 'show_photo')::boolean else show_photo end,
        show_introduction = case when changes ? 'show_introduction'
                                 then (changes ->> 'show_introduction')::boolean
                                 else show_introduction end
    where id = m.id;
  end if;

  -- 6. Close the request.
  update public.member_change_requests
  set status = case p_decision
        when 'approve' then 'approved'
        when 'reject' then 'rejected'
        else 'needs_revision'
      end::public.request_status,
      reviewer_id = auth.uid(),
      reviewer_note = nullif(btrim(coalesce(p_note, '')), ''),
      reviewed_at = now()
  where id = req.id;

  -- 7. Summary log entry.
  perform private.write_admin_log(
    'review_member_change_request:' || p_decision, 'member_change_requests', req.id,
    req.current_data, jsonb_build_object('decision', p_decision, 'note', p_note, 'applied', changes)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Relationship change requests
-- ---------------------------------------------------------------------------
create function public.admin_review_relationship_change_request(
  p_request_id uuid,
  p_decision text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.relationship_change_requests%rowtype;
  rel public.relationships%rowtype;
  requester_member uuid;
  result_id uuid;
begin
  perform private.assert_super_admin();
  perform private.validate_review_decision(p_decision, p_note);

  select * into req from public.relationship_change_requests where id = p_request_id for update;
  if req.id is null then
    perform private.fail('REQ_NOT_FOUND', '找不到這筆申請');
  end if;
  if req.status <> 'pending' then
    perform private.fail('REQ_NOT_PENDING', '這筆申請已審核過，不可重複審核');
  end if;

  if p_decision = 'approve' then
    select b.member_id into requester_member
    from public.member_account_bindings b
    join public.user_roles r on r.user_id = b.user_id
    where b.user_id = req.requester_id and r.role in ('verified_member', 'super_admin');

    if requester_member is null
       or requester_member not in (req.senior_id, req.junior_id) then
      perform private.fail('REQ_BINDING_INVALID', '申請人已不再綁定相關系友，無法核准');
    end if;

    if req.request_type in ('update', 'delete') then
      select * into rel from public.relationships where id = req.relationship_id for update;
      if rel.id is null
         or rel.senior_id <> (req.current_data ->> 'senior_id')::uuid
         or rel.junior_id <> (req.current_data ->> 'junior_id')::uuid
         or rel.updated_at <> (req.current_data ->> 'updated_at')::timestamptz then
        perform private.fail('REQ_STALE', '直屬關係在申請後已被修改或刪除，請退回補件');
      end if;
      if requester_member not in (rel.senior_id, rel.junior_id) then
        perform private.fail('REQ_BINDING_INVALID', '申請人與原直屬關係無關，無法核准');
      end if;
    end if;

    begin
      if req.request_type = 'add' then
        insert into public.relationships (senior_id, junior_id)
        values (req.senior_id, req.junior_id)
        returning id into result_id;
      elsif req.request_type = 'update' then
        update public.relationships
        set senior_id = req.senior_id, junior_id = req.junior_id
        where id = rel.id
        returning id into result_id;
      else
        delete from public.relationships where id = rel.id;
        result_id := rel.id;
      end if;
    exception when unique_violation then
      perform private.fail('REL_DUPLICATE', '這筆直屬關係已經存在');
    end;
  end if;

  update public.relationship_change_requests
  set status = case p_decision
        when 'approve' then 'approved'
        when 'reject' then 'rejected'
        else 'needs_revision'
      end::public.request_status,
      reviewer_id = auth.uid(),
      reviewer_note = nullif(btrim(coalesce(p_note, '')), ''),
      reviewed_at = now()
  where id = req.id;

  perform private.write_admin_log(
    'review_relationship_change_request:' || p_decision, 'relationship_change_requests', req.id,
    req.current_data,
    jsonb_build_object(
      'decision', p_decision, 'note', p_note, 'request_type', req.request_type,
      'relationship_id', result_id, 'senior_id', req.senior_id, 'junior_id', req.junior_id
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on all functions in schema private from public;

revoke all on function public.admin_review_binding_request(uuid, text, text) from public, anon;
revoke all on function public.admin_bind_account(uuid, uuid) from public, anon;
revoke all on function public.admin_unbind_account(uuid) from public, anon;
revoke all on function public.admin_list_accounts() from public, anon;
revoke all on function public.admin_review_member_change_request(uuid, text, text) from public, anon;
revoke all on function public.admin_review_relationship_change_request(uuid, text, text)
  from public, anon;

grant execute on function public.admin_review_binding_request(uuid, text, text) to authenticated;
grant execute on function public.admin_bind_account(uuid, uuid) to authenticated;
grant execute on function public.admin_unbind_account(uuid) to authenticated;
grant execute on function public.admin_list_accounts() to authenticated;
grant execute on function public.admin_review_member_change_request(uuid, text, text)
  to authenticated;
grant execute on function public.admin_review_relationship_change_request(uuid, text, text)
  to authenticated;
