-- The whole data model: families, members, relationships, plus admins,
-- visitor feedback and an audit log.

-- The department has exactly 13 families. They are created here and can only
-- be renamed or described afterwards (no inserts or deletes through the API).
create table public.families (
  id uuid primary key default gen_random_uuid(),
  position smallint not null,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint families_position_unique unique (position),
  constraint families_position_range check (position between 1 and 13),
  constraint families_name_unique unique (name),
  constraint families_name_length check (char_length(btrim(name)) between 1 and 50),
  constraint families_description_length check (description is null or char_length(description) <= 2000)
);

comment on table public.families is '家族（固定 13 個，依 position 排序）';

-- Placeholder names; rename them in the admin area.
insert into public.families (position, name)
select n, '第 ' || n || ' 家' from generate_series(1, 13) as n;

create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- 民國年級別，例如 112 表示「112 級」
  student_year smallint not null,
  family_id uuid not null references public.families (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint members_name_length check (char_length(btrim(name)) between 1 and 50),
  constraint members_student_year_range check (student_year between 1 and 200)
);

comment on table public.members is '系友：姓名、系級、家族';
comment on column public.members.student_year is '民國年級別（例如 112 表示 112 級）';

create index members_family_year_idx on public.members (family_id, student_year);
create index members_name_trgm_idx on public.members using gin (name extensions.gin_trgm_ops);
create index members_created_at_idx on public.members (created_at desc);

-- Directed senior -> junior links; many-to-many.
create table public.relationships (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.members (id) on delete cascade,
  junior_id uuid not null references public.members (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint relationships_not_self check (senior_id <> junior_id),
  constraint relationships_pair_unique unique (senior_id, junior_id)
);

comment on table public.relationships is '直屬關係（senior → junior，多對多）';

create index relationships_junior_idx on public.relationships (junior_id);

-- Accounts allowed to edit data. Granted only by SQL in the Supabase dashboard.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.admins is '管理員帳號；只能在 Supabase SQL Editor 新增';

-- Corrections and messages sent by visitors from the public form.
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  sender_name text,
  contact text,
  member_id uuid references public.members (id) on delete set null,
  message text not null,
  status text not null default 'new',
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid references auth.users (id) on delete set null,
  constraint feedback_status_valid check (status in ('new', 'done')),
  constraint feedback_sender_length check (sender_name is null or char_length(sender_name) <= 50),
  constraint feedback_contact_length check (contact is null or char_length(contact) <= 200),
  constraint feedback_message_length check (char_length(btrim(message)) between 1 and 2000)
);

comment on table public.feedback is '訪客的資料更正與留言';

create index feedback_status_created_idx on public.feedback (status, created_at desc);

-- Append-only audit log of every data change made by an admin.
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
