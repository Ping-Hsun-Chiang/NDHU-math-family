-- Member photos.
--
-- A single PRIVATE bucket. Objects are read through signed URLs, and the storage
-- RLS below only lets a visitor sign a URL for a photo that is the current photo
-- of an active member who chose to show it. Hiding a photo therefore takes effect
-- immediately for new URLs, without moving files between buckets.
--
-- Path layout: {uploader auth user id}/{random file name}

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('member-photos', 'member-photos', false, 2097152,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create function private.is_public_photo(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.members m
    join public.families f on f.id = m.family_id
    where m.photo_url = p_path
      and m.show_photo
      and m.is_active
      and m.deleted_at is null
      and f.is_active
  );
$$;

create function private.is_photo_in_use(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.members where photo_url = p_path);
$$;

revoke all on function private.is_public_photo(text) from public;
revoke all on function private.is_photo_in_use(text) from public;
grant execute on function private.is_public_photo(text) to anon, authenticated;
grant execute on function private.is_photo_in_use(text) to authenticated;

-- Anyone may read (sign) photos that are publicly shown.
create policy member_photos_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'member-photos' and private.is_public_photo(name));

-- Uploaders may read their own files (to preview a pending photo).
create policy member_photos_owner_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'member-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Verified members may upload into their own folder only.
create policy member_photos_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'member-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_verified_member())
  );

-- Uploaders may delete their own files that are not the current official photo.
create policy member_photos_owner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'member-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not private.is_photo_in_use(name)
  );

-- Super admin: full control of the bucket.
create policy member_photos_admin_all on storage.objects
  for all to authenticated
  using (bucket_id = 'member-photos' and (select public.is_super_admin()))
  with check (bucket_id = 'member-photos' and (select public.is_super_admin()));
