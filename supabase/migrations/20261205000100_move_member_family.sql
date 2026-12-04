-- Move a member and everyone below them (juniors, their juniors, ...) to another
-- family in one transaction.
--
-- Direct relationships must stay inside one family, so links that would cross
-- the new boundary are removed: the moved group's links to seniors outside the
-- group (e.g. the member's own senior). Links inside the group are kept.
--
-- With p_dry_run = true nothing is written; the result describes what would
-- happen so the admin can confirm first.
--
-- Result: { "family": {id, name, position},
--           "moved":   [{id, name, student_year}],
--           "removed": [{senior_id, senior_name, junior_id, junior_name}] }

create function public.admin_move_member_family(
  p_member_id uuid,
  p_family_id uuid,
  p_dry_run boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_family uuid;
  v_family jsonb;
  v_moved jsonb;
  v_removed jsonb;
  v_internal jsonb;
  v_ids uuid[];
begin
  perform private.assert_admin();

  select family_id into v_old_family from public.members where id = p_member_id;
  if not found then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002', detail = '找不到這位系友';
  end if;

  select jsonb_build_object('id', f.id, 'name', f.name, 'position', f.position)
    into v_family
  from public.families f where f.id = p_family_id;
  if v_family is null then
    raise exception 'FAMILY_NOT_FOUND' using errcode = 'P0002', detail = '找不到這個家族';
  end if;

  -- Serialize with other relationship writes in both families (same locks as the cycle check).
  perform pg_advisory_xact_lock(hashtextextended('relationships:' || v_old_family::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('relationships:' || p_family_id::text, 0));

  with recursive down(id) as (
    select p_member_id
    union
    select r.junior_id from public.relationships r join down d on r.senior_id = d.id
  )
  select array_agg(id) into v_ids from down;

  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'student_year', m.student_year)
                            order by m.student_year, m.name), '[]')
    into v_moved
  from public.members m where m.id = any (v_ids);

  select coalesce(jsonb_agg(jsonb_build_object(
           'senior_id', s.id, 'senior_name', s.name, 'senior_year', s.student_year,
           'junior_id', j.id, 'junior_name', j.name, 'junior_year', j.student_year)
           order by j.student_year, j.name), '[]')
    into v_removed
  from public.relationships r
  join public.members s on s.id = r.senior_id
  join public.members j on j.id = r.junior_id
  where r.junior_id = any (v_ids)
    and not (r.senior_id = any (v_ids));

  if not p_dry_run and p_family_id is distinct from v_old_family then
    -- Remember the links inside the group, take every link of the group out,
    -- move the group, then put the inside links back (re-checked by triggers).
    select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'senior_id', r.senior_id, 'junior_id', r.junior_id, 'created_at', r.created_at)), '[]')
      into v_internal
    from public.relationships r
    where r.senior_id = any (v_ids) and r.junior_id = any (v_ids);

    perform set_config('app.skip_row_audit', 'on', true);
    delete from public.relationships r
    where r.senior_id = any (v_ids) or r.junior_id = any (v_ids);
    update public.members set family_id = p_family_id where id = any (v_ids);
    insert into public.relationships (id, senior_id, junior_id, created_at)
    select (e ->> 'id')::uuid, (e ->> 'senior_id')::uuid, (e ->> 'junior_id')::uuid, (e ->> 'created_at')::timestamptz
    from jsonb_array_elements(v_internal) e;
    perform set_config('app.skip_row_audit', 'off', true);

    perform private.write_admin_log(
      'move_family', 'members', p_member_id,
      jsonb_build_object('family_id', v_old_family),
      jsonb_build_object('family', v_family, 'moved', v_moved, 'removed', v_removed)
    );
  end if;

  return jsonb_build_object('family', v_family, 'moved', v_moved, 'removed', v_removed);
end;
$$;

comment on function public.admin_move_member_family(uuid, uuid, boolean) is
  '把系友與其所有下屬（學弟妹、學弟妹的學弟妹…）一起搬到另一個家族；與群組外學長姐的直屬會被移除';

revoke all on function public.admin_move_member_family(uuid, uuid, boolean) from public, anon;
grant execute on function public.admin_move_member_family(uuid, uuid, boolean) to authenticated;
