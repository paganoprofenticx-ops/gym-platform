-- 0023_student_ficha_on_invite.sql
-- Toda invitación con rol `student` debe crear también su ficha en `students`,
-- porque membresías y pagos referencian `students.id` (no `gym_members.user_id`).
-- Sin esto, un alumno invitado no aparece en el desplegable «Alumno» de
-- «Registrar pago manual» ni de «Asignar membresía».

create or replace function public.student_name_from_full_name(p_full_name text)
returns table (first_name text, last_name text)
language sql
immutable
set search_path = ''
as $$
  with cleaned as (
    select trim(coalesce(p_full_name, '')) as full_name
  )
  select
    left(
      case when split_part(full_name, ' ', 1) = '' then 'Alumno' else split_part(full_name, ' ', 1) end,
      80
    ),
    left(
      case
        when position(' ' in full_name) > 0
             and nullif(trim(substring(full_name from position(' ' in full_name) + 1)), '') is not null
        then trim(substring(full_name from position(' ' in full_name) + 1))
        else 'Pendiente'
      end,
      80
    )
  from cleaned;
$$;

revoke all on function public.student_name_from_full_name(text) from public;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym_id uuid;
  v_role public.member_role;
  v_first_name text;
  v_last_name text;
begin
  insert into public.profiles (id, full_name, email, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do nothing;

  begin
    v_gym_id := nullif(new.raw_user_meta_data ->> 'gym_id', '')::uuid;
    v_role := nullif(new.raw_user_meta_data ->> 'role', '')::public.member_role;
  exception when invalid_text_representation then
    v_gym_id := null;
    v_role := null;
  end;

  if v_gym_id is not null and v_role is not null
     and exists (select 1 from public.gyms where id = v_gym_id) then
    insert into public.gym_members (gym_id, user_id, role)
    values (v_gym_id, new.id, v_role)
    on conflict (gym_id, user_id) do nothing;

    insert into public.user_active_gym (user_id, gym_id)
    values (new.id, v_gym_id)
    on conflict (user_id) do nothing;

    if v_role = 'student' then
      select s.first_name, s.last_name
        into v_first_name, v_last_name
        from public.student_name_from_full_name(new.raw_user_meta_data ->> 'full_name') s;

      insert into public.students (gym_id, user_id, first_name, last_name, dni, email, notes)
      values (
        v_gym_id,
        new.id,
        v_first_name,
        v_last_name,
        'PEND-' || substr(new.id::text, 1, 12),
        new.email,
        'Ficha creada automáticamente al invitar al alumno. Completar DNI y datos personales.'
      )
      on conflict (gym_id, user_id) do nothing;
    end if;
  end if;

  return new;
end;
$$;

-- Backfill para alumnos invitados antes de esta migración que aún no tienen ficha.
insert into public.students (gym_id, user_id, first_name, last_name, dni, email, notes)
select
  gm.gym_id,
  gm.user_id,
  s.first_name,
  s.last_name,
  'PEND-' || substr(gm.user_id::text, 1, 12),
  p.email,
  'Ficha creada automáticamente para un usuario invitado con rol Alumno. Completar DNI y datos personales.'
from public.gym_members gm
join public.profiles p on p.id = gm.user_id
cross join lateral public.student_name_from_full_name(p.full_name) s
where gm.role = 'student'
  and not exists (
    select 1
    from public.students st
    where st.gym_id = gm.gym_id
      and st.user_id = gm.user_id
  )
on conflict (gym_id, user_id) do nothing;
