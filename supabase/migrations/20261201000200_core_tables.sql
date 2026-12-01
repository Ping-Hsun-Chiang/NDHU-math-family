-- Core genealogy tables: families, members, member_private_info, relationships.

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint families_name_unique unique (name),
  constraint families_name_length check (char_length(btrim(name)) between 1 and 50),
  constraint families_description_length check (description is null or char_length(description) <= 2000)
);

comment on table public.families is '家族';

create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- 民國年級別，例如 112 表示「112 級」
  student_year smallint not null,
  family_id uuid not null references public.families (id) on delete restrict,
  -- Mirrors member_account_bindings.user_id; maintained by trigger, never written by clients.
  auth_user_id uuid unique references auth.users (id) on delete set null,
  -- Object path inside the private `member-photos` storage bucket.
  photo_url text,
  introduction text,
  show_photo boolean not null default false,
  show_introduction boolean not null default false,
  is_active boolean not null default true,
  -- Optimistic-lock counter, incremented on every update.
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint members_name_length check (char_length(btrim(name)) between 1 and 50),
  constraint members_student_year_range check (student_year between 1 and 200),
  constraint members_introduction_length check (
    introduction is null or char_length(introduction) <= 2000
  ),
  constraint members_photo_url_length check (photo_url is null or char_length(photo_url) <= 300)
);

comment on table public.members is '正式系友資料';
comment on column public.members.student_year is '民國年級別（例如 112 表示 112 級）';
comment on column public.members.photo_url is 'member-photos bucket 內的物件路徑';

create index members_family_year_idx on public.members (family_id, student_year)
  where deleted_at is null;
create index members_name_trgm_idx on public.members using gin (name extensions.gin_trgm_ops);
create index members_created_at_idx on public.members (created_at desc);

-- Internal data, readable by the super admin only. Never part of any public view.
create table public.member_private_info (
  member_id uuid primary key references public.members (id) on delete cascade,
  student_number text,
  contact_email text,
  admin_note text,
  updated_at timestamptz not null default now(),
  constraint member_private_info_lengths check (
    coalesce(char_length(student_number), 0) <= 30
    and coalesce(char_length(contact_email), 0) <= 320
    and coalesce(char_length(admin_note), 0) <= 2000
  )
);

comment on table public.member_private_info is '內部管理資料，僅最高管理員可讀寫';

create table public.relationships (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.members (id) on delete cascade,
  junior_id uuid not null references public.members (id) on delete cascade,
  status text not null default 'confirmed',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint relationships_not_self check (senior_id <> junior_id),
  constraint relationships_pair_unique unique (senior_id, junior_id),
  constraint relationships_status_valid check (status = 'confirmed')
);

comment on table public.relationships is '正式直屬關係（senior → junior，多對多）';

create index relationships_junior_idx on public.relationships (junior_id);
