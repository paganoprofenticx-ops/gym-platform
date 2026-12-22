-- 0006_storage.sql
-- Buckets privados. Convención de rutas: {gym_id}/...
-- El primer segmento del objeto siempre debe coincidir con el gym activo.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('exercise-media', 'exercise-media', false, 20971520,
   array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'])
on conflict (id) do nothing;

create or replace function public.storage_gym_id(p_object_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_segment text;
begin
  v_segment := split_part(p_object_name, '/', 1);
  return v_segment::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

-- Avatares: {gym_id}/profiles/{user_id}/{archivo}
create policy avatars_select_same_gym on storage.objects for select to authenticated
  using (
    bucket_id = 'avatars'
    and public.storage_gym_id(name) = public.current_gym_id()
  );

create policy avatars_upload_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and public.storage_gym_id(name) = public.current_gym_id()
    and (split_part(name, '/', 2) = 'profiles' and split_part(name, '/', 3) = auth.uid()::text
         or public.has_role('admin'))
  );

create policy avatars_update_own on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and public.storage_gym_id(name) = public.current_gym_id()
    and (split_part(name, '/', 3) = auth.uid()::text or public.has_role('admin'))
  )
  with check (
    bucket_id = 'avatars'
    and public.storage_gym_id(name) = public.current_gym_id()
    and (split_part(name, '/', 3) = auth.uid()::text or public.has_role('admin'))
  );

create policy avatars_delete_own on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and public.storage_gym_id(name) = public.current_gym_id()
    and (split_part(name, '/', 3) = auth.uid()::text or public.has_role('admin'))
  );

-- Media de ejercicios: {gym_id}/exercises/{archivo} (solo admin administra)
create policy exercise_media_select_same_gym on storage.objects for select to authenticated
  using (
    bucket_id = 'exercise-media'
    and public.storage_gym_id(name) = public.current_gym_id()
  );

create policy exercise_media_admin_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'exercise-media'
    and public.storage_gym_id(name) = public.current_gym_id()
    and split_part(name, '/', 2) = 'exercises'
    and public.has_role('admin')
  );

create policy exercise_media_admin_update on storage.objects for update to authenticated
  using (
    bucket_id = 'exercise-media'
    and public.storage_gym_id(name) = public.current_gym_id()
    and public.has_role('admin')
  )
  with check (
    bucket_id = 'exercise-media'
    and public.storage_gym_id(name) = public.current_gym_id()
    and public.has_role('admin')
  );

create policy exercise_media_admin_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'exercise-media'
    and public.storage_gym_id(name) = public.current_gym_id()
    and public.has_role('admin')
  );
