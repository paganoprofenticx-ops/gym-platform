-- 0020_profile_self_service.sql
-- Permite que cada usuario autenticado mantenga sus propios datos personales.
-- - profiles: ya tenía profiles_update_own (0004); se mantiene.
-- - students: ya tenía students_own_update (0004); se mantiene.
-- - trainers: faltaba política para que el entrenador actualice su propia ficha.
-- - students: se habilita nombre y apellido en prevent_student_self_escalation
--   (los datos sensibles gym_id, user_id, trainer_id, dni, status, joined_at y
--   birth_date siguen bloqueados).

create or replace function public.prevent_student_self_escalation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.has_role('student')
     and not public.has_role('admin')
     and not public.has_role('trainer') then
    if new.gym_id is distinct from old.gym_id
       or new.user_id is distinct from old.user_id
       or new.trainer_id is distinct from old.trainer_id
       or new.dni is distinct from old.dni
       or new.status is distinct from old.status
       or new.joined_at is distinct from old.joined_at
       or new.birth_date is distinct from old.birth_date then
      raise exception 'Campo no editable por el alumno'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

alter table public.trainers enable row level security;

drop policy if exists trainers_own_update on public.trainers;
create policy trainers_own_update on public.trainers
  for update to authenticated
  using (
    gym_id = public.current_gym_id()
    and user_id = auth.uid()
  )
  with check (
    gym_id = public.current_gym_id()
    and user_id = auth.uid()
  );
