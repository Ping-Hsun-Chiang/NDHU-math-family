-- Roles, account bindings and binding (claim) requests.

create type public.app_role as enum ('super_admin', 'verified_member');
create type public.request_status as enum ('pending', 'approved', 'rejected', 'needs_revision');

-- The only source of truth for permissions. Never derived from user_metadata.
create table public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now()
);

comment on table public.user_roles is '帳號權限；只能由授權管理程序修改';

-- One auth user <-> one member.
create table public.member_account_bindings (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  verified_at timestamptz not null default now(),
  verified_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint member_account_bindings_member_unique unique (member_id),
  constraint member_account_bindings_user_unique unique (user_id)
);

comment on table public.member_account_bindings is '系友帳號與正式系友資料的一對一綁定';

-- A signed-in, not-yet-verified user claims to be a given member.
create table public.account_binding_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  message text not null,
  status public.request_status not null default 'pending',
  reviewer_id uuid references auth.users (id) on delete set null,
  reviewer_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint account_binding_requests_message_length check (
    char_length(btrim(message)) between 1 and 1000
  ),
  constraint account_binding_requests_note_length check (
    reviewer_note is null or char_length(reviewer_note) <= 1000
  )
);

comment on table public.account_binding_requests is '系友身分認領申請';

-- At most one open claim per user.
create unique index account_binding_requests_one_open_idx
  on public.account_binding_requests (requester_id)
  where status in ('pending', 'needs_revision');
create index account_binding_requests_status_idx
  on public.account_binding_requests (status, created_at);
