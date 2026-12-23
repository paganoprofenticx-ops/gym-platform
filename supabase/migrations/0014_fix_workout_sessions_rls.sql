-- 0014_fix_workout_sessions_rls.sql
-- `sessions_read` invocaba is_own_workout_session(id), una función STABLE que
-- consulta la misma tabla workout_sessions. En un INSERT ... ON CONFLICT DO UPDATE
-- (upsert idempotente del alumno) PostgreSQL evalúa la política SELECT sobre la
-- fila candidata antes de que sea visible para la instantánea de la función,
-- produciendo 42501 ("new row violates row-level security policy").
-- La política usa ahora columnas de la propia fila, sin consultar la tabla.

drop policy if exists sessions_read on public.workout_sessions;
create policy sessions_read on public.workout_sessions for select to authenticated
  using (
    gym_id = public.current_gym_id()
    and (
      public.has_role('admin')
      or (public.has_role('student') and student_id = public.my_student_id())
      or (public.has_role('trainer') and public.is_assigned_student(student_id))
    )
  );
