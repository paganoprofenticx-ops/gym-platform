alter table public.gyms
  add column logo_path text,
  add constraint gyms_logo_path_check check (
    logo_path is null
    or logo_path ~ (
      '^' || id::text || '/logo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gym-logos',
  'gym-logos',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy gym_logos_admin_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'gym-logos'
    and split_part(name, '/', 2) ~ '^logo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and (
      (
        split_part(name, '/', 1) = public.current_gym_id()::text
        and public.has_role('admin')
      )
      or public.is_super_admin()
    )
  );

create policy gym_logos_admin_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'gym-logos'
    and split_part(name, '/', 2) ~ '^logo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and (
      (
        split_part(name, '/', 1) = public.current_gym_id()::text
        and public.has_role('admin')
      )
      or public.is_super_admin()
    )
  );
