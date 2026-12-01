-- Change requests and the admin audit log.

create table public.member_change_requests (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  requester_id uuid not null references auth.users (id) on delete cascade,
  request_type text not null,
  -- Snapshot of the official data when the request was (re)submitted, incl. `version`.
  current_data jsonb not null,
  proposed_data jsonb not null,
  reason text not null,
  status public.request_status not null default 'pending',
  reviewer_id uuid references auth.users (id) on delete set null,
  reviewer_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint member_change_requests_type_valid check (
    request_type in (
      'name', 'student_year', 'family', 'photo', 'introduction', 'visibility', 'multiple'
    )
  ),
  constraint member_change_requests_reason_length check (
    char_length(btrim(reason)) between 1 and 1000
  ),
  constraint member_change_requests_note_length check (
    reviewer_note is null or char_length(reviewer_note) <= 1000
  ),
  constraint member_change_requests_data_objects check (
    jsonb_typeof(current_data) = 'object' and jsonb_typeof(proposed_data) = 'object'
  )
);

comment on table public.member_change_requests is '系友個人資料修改申請';

-- One open profile request per member keeps reviews conflict-free.
create unique index member_change_requests_one_open_idx
  on public.member_change_requests (member_id)
  where status in ('pending', 'needs_revision');
create index member_change_requests_status_idx
  on public.member_change_requests (status, created_at);
create index member_change_requests_requester_idx
  on public.member_change_requests (requester_id, created_at desc);

create table public.relationship_change_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade,
  request_type text not null,
  -- Historical reference; no FK so the request survives the relationship being deleted.
  relationship_id uuid,
  senior_id uuid not null references public.members (id) on delete cascade,
  junior_id uuid not null references public.members (id) on delete cascade,
  -- Snapshot of the existing relationship for update / delete (incl. updated_at).
  current_data jsonb,
  reason text not null,
  status public.request_status not null default 'pending',
  reviewer_id uuid references auth.users (id) on delete set null,
  reviewer_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint relationship_change_requests_type_valid check (
    request_type in ('add', 'update', 'delete')
  ),
  constraint relationship_change_requests_shape check (
    (request_type = 'add' and relationship_id is null)
    or (request_type in ('update', 'delete') and relationship_id is not null and current_data is not null)
  ),
  constraint relationship_change_requests_not_self check (senior_id <> junior_id),
  constraint relationship_change_requests_reason_length check (
    char_length(btrim(reason)) between 1 and 1000
  ),
  constraint relationship_change_requests_note_length check (
    reviewer_note is null or char_length(reviewer_note) <= 1000
  )
);

comment on table public.relationship_change_requests is '直屬關係新增 / 修改 / 刪除申請';

create index relationship_change_requests_status_idx
  on public.relationship_change_requests (status, created_at);
create index relationship_change_requests_requester_idx
  on public.relationship_change_requests (requester_id, created_at desc);

-- Append-only audit log. No FKs so history is never altered by deletes.
create table public.admin_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid,
  action text not null,
  target_type text not null,
  target_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

comment on table public.admin_logs is '管理員操作紀錄（只能新增）';

create index admin_logs_created_at_idx on public.admin_logs (created_at desc);
create index admin_logs_target_idx on public.admin_logs (target_type, target_id);
