-- 0009_tighten_routine_exercises_rls.sql
-- Cierra un dondeo cross-tenant: la rama de admin en routine_exercises_write
-- validaba has_role('admin') sin comprobar que el día pertenezca al gimnasio activo.

drop policy if exists routine_exercises_write on public.routine_exercises;

create policy routine_exercises_write on public.routine_exercises for all to authenticated
  using (
    public.has_role('admin')
    and exists (
      select 1 from public.routine_days rd
      where rd.id = routine_exercises.routine_day_id
        and rd.gym_id = public.current_gym_id()
    )
    or exists (
      select 1 from public.routine_days rd
      where rd.id = routine_exercises.routine_day_id
        and public.can_write_routine(rd.routine_id)
    )
  )
  with check (
    public.has_role('admin')
    and exists (
      select 1 from public.routine_days rd
      where rd.id = routine_exercises.routine_day_id
        and rd.gym_id = public.current_gym_id()
    )
    or exists (
      select 1 from public.routine_days rd
      where rd.id = routine_exercises.routine_day_id
        and public.can_write_routine(rd.routine_id)
    )
  );
