-- 0008_routine_publish_helpers.sql
-- Helpers SECURITY DEFINER para publicar rutinas y notificar al alumno
-- sin exponer inserts directos de notificaciones a entrenadores.

create or replace function public.notify_gym_user(
  p_user_id uuid,
  p_type public.notification_type,
  p_title text,
  p_body text,
  p_payload jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym_id uuid := public.current_gym_id();
  v_notification_id uuid;
begin
  if v_gym_id is null then
    raise exception 'Sin gimnasio activo' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.gym_members gm
    where gm.gym_id = v_gym_id
      and gm.user_id = p_user_id
      and gm.status = 'active'
      and gm.role = 'student'
  ) then
    raise exception 'El destinatario no es un alumno activo del gimnasio' using errcode = '42501';
  end if;

  if not (
    public.has_role('admin')
    or (public.has_role('trainer') and public.is_assigned_student(
      (select s.id from public.students s
        where s.gym_id = v_gym_id and s.user_id = p_user_id limit 1)
    ))
  ) then
    raise exception 'No tenés permiso para notificar a este alumno' using errcode = '42501';
  end if;

  insert into public.notifications (gym_id, user_id, type, title, body, payload)
  values (v_gym_id, p_user_id, p_type, p_title, p_body, coalesce(p_payload, '{}'::jsonb))
  returning id into v_notification_id;

  return v_notification_id;
end;
$$;

create or replace function public.archive_student_routines(
  p_student_id uuid,
  p_exclude_routine_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym_id uuid := public.current_gym_id();
  v_updated integer;
begin
  if v_gym_id is null then
    raise exception 'Sin gimnasio activo' using errcode = '42501';
  end if;

  if not (
    public.has_role('admin')
    or (public.has_role('trainer') and public.is_assigned_student(p_student_id))
  ) then
    raise exception 'No tenés permiso sobre las rutinas de este alumno' using errcode = '42501';
  end if;

  update public.routines r
     set status = 'archived'
   where r.gym_id = v_gym_id
     and r.student_id = p_student_id
     and r.status = 'published'
     and r.id <> p_exclude_routine_id
     and (public.has_role('admin') or r.trainer_id = public.my_trainer_id());

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

revoke all on function public.notify_gym_user(uuid, public.notification_type, text, text, jsonb) from anon;
grant execute on function public.notify_gym_user(uuid, public.notification_type, text, text, jsonb) to authenticated;
revoke all on function public.archive_student_routines(uuid, uuid) from anon;
grant execute on function public.archive_student_routines(uuid, uuid) to authenticated;
