-- 0004_rls.sql
-- Aislamiento por gimnasio + permisos por rol.
-- Anon no tiene acceso a ninguna tabla de negocio.

revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to authenticated;
-- El cliente Service Role (solo servidor) necesita CRUD explícito cuando las
-- migraciones se aplican con el rol `postgres`, que no hereda los default
-- privileges de `supabase_admin` para `service_role`.
grant all on all tables in schema public to service_role;

grant select, insert, update, delete on public.gyms to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.gym_members to authenticated;
grant select on public.user_active_gym to authenticated;
grant select, insert, update, delete on public.trainers to authenticated;
grant select, insert, update, delete on public.students to authenticated;
grant select, insert, update, delete on public.membership_plans to authenticated;
grant select, insert, update, delete on public.memberships to authenticated;
grant select, insert, update, delete on public.payments to authenticated;
grant select, insert, update, delete on public.exercise_categories to authenticated;
grant select, insert, update, delete on public.exercises to authenticated;
grant select, insert, update, delete on public.routines to authenticated;
grant select, insert, update, delete on public.routine_days to authenticated;
grant select, insert, update, delete on public.routine_exercises to authenticated;
grant select, insert, update, delete on public.workout_sessions to authenticated;
grant select, insert, update, delete on public.workout_exercises to authenticated;
grant select, insert, update, delete on public.workout_sets to authenticated;
grant select, insert, update, delete on public.body_measurements to authenticated;
grant select, insert, update, delete on public.notifications to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, update on public.sync_conflicts to authenticated;
grant select on public.audit_logs to authenticated;

-- ---------------------------------------------------------------------------
-- gyms / profiles / membresías de rol
-- ---------------------------------------------------------------------------
alter table public.gyms enable row level security;
create policy gyms_select_member on public.gyms for select to authenticated
  using (id = public.current_gym_id());
create policy gyms_admin_write on public.gyms for all to authenticated
  using (public.has_role('admin') and id = public.current_gym_id())
  with check (public.has_role('admin') and id = public.current_gym_id());

alter table public.profiles enable row level security;
create policy profiles_select_same_gym on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.gym_members gm
      where gm.user_id = profiles.id and gm.gym_id = public.current_gym_id()
    )
  );
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

alter table public.gym_members enable row level security;
create policy gym_members_select on public.gym_members for select to authenticated
  using (
    gym_id = public.current_gym_id()
    and (public.has_role('admin') or user_id = auth.uid())
  );
create policy gym_members_admin_write on public.gym_members for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());

alter table public.user_active_gym enable row level security;
create policy user_active_gym_select_own on public.user_active_gym for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Personas
-- ---------------------------------------------------------------------------
alter table public.trainers enable row level security;
create policy trainers_select on public.trainers for select to authenticated
  using (gym_id = public.current_gym_id());
create policy trainers_admin_write on public.trainers for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());

alter table public.students enable row level security;
create policy students_admin_all on public.students for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());
create policy students_trainer_select on public.students for select to authenticated
  using (
    public.has_role('trainer')
    and gym_id = public.current_gym_id()
    and (trainer_id = public.my_trainer_id() or public.is_assigned_student(id))
  );
create policy students_own_select on public.students for select to authenticated
  using (public.has_role('student') and user_id = auth.uid()
         and gym_id = public.current_gym_id());
create policy students_own_update on public.students for update to authenticated
  using (public.has_role('student') and user_id = auth.uid()
         and gym_id = public.current_gym_id())
  with check (public.has_role('student') and user_id = auth.uid()
              and gym_id = public.current_gym_id());

-- ---------------------------------------------------------------------------
-- Membresías y pagos
-- ---------------------------------------------------------------------------
alter table public.membership_plans enable row level security;
create policy plans_select on public.membership_plans for select to authenticated
  using (gym_id = public.current_gym_id());
create policy plans_admin_write on public.membership_plans for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());

alter table public.memberships enable row level security;
create policy memberships_admin_all on public.memberships for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());
create policy memberships_student_select on public.memberships for select to authenticated
  using (public.has_role('student')
         and gym_id = public.current_gym_id()
         and student_id = public.my_student_id());

alter table public.payments enable row level security;
create policy payments_admin_all on public.payments for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());
create policy payments_student_select on public.payments for select to authenticated
  using (public.has_role('student')
         and gym_id = public.current_gym_id()
         and student_id = public.my_student_id()
         and status = 'confirmed');

-- ---------------------------------------------------------------------------
-- Biblioteca de ejercicios
-- ---------------------------------------------------------------------------
alter table public.exercise_categories enable row level security;
create policy categories_select on public.exercise_categories for select to authenticated
  using (gym_id is null or gym_id = public.current_gym_id());
create policy categories_admin_write on public.exercise_categories for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());

alter table public.exercises enable row level security;
create policy exercises_select on public.exercises for select to authenticated
  using (gym_id = public.current_gym_id());
create policy exercises_admin_write on public.exercises for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());

-- ---------------------------------------------------------------------------
-- Rutinas
-- ---------------------------------------------------------------------------
alter table public.routines enable row level security;
create policy routines_admin_all on public.routines for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());
create policy routines_trainer_select on public.routines for select to authenticated
  using (public.has_role('trainer') and gym_id = public.current_gym_id()
         and trainer_id = public.my_trainer_id());
create policy routines_trainer_insert on public.routines for insert to authenticated
  with check (
    public.has_role('trainer') and gym_id = public.current_gym_id()
    and trainer_id = public.my_trainer_id()
    and (student_id is null or public.is_assigned_student(student_id))
  );
create policy routines_trainer_update on public.routines for update to authenticated
  using (
    public.has_role('trainer') and gym_id = public.current_gym_id()
    and trainer_id = public.my_trainer_id()
  )
  with check (
    public.has_role('trainer') and gym_id = public.current_gym_id()
    and trainer_id = public.my_trainer_id()
    and (student_id is null or public.is_assigned_student(student_id))
  );
create policy routines_trainer_delete on public.routines for delete to authenticated
  using (
    public.has_role('trainer') and gym_id = public.current_gym_id()
    and trainer_id = public.my_trainer_id()
  );
create policy routines_student_select on public.routines for select to authenticated
  using (public.has_role('student') and gym_id = public.current_gym_id()
         and student_id = public.my_student_id()
         and status in ('published', 'archived'));

alter table public.routine_days enable row level security;
create policy routine_days_read on public.routine_days for select to authenticated
  using (public.can_read_routine(routine_id));
create policy routine_days_write on public.routine_days for all to authenticated
  using (public.can_write_routine(routine_id))
  with check (public.can_write_routine(routine_id));

alter table public.routine_exercises enable row level security;
create policy routine_exercises_read on public.routine_exercises for select to authenticated
  using (
    exists (
      select 1 from public.routine_days rd
      where rd.id = routine_exercises.routine_day_id
        and public.can_read_routine(rd.routine_id)
    )
  );
create policy routine_exercises_write on public.routine_exercises for all to authenticated
  using (
    public.has_role('admin')
    or exists (
      select 1 from public.routine_days rd
      where rd.id = routine_exercises.routine_day_id
        and public.can_write_routine(rd.routine_id)
    )
  )
  with check (
    public.has_role('admin')
    or exists (
      select 1 from public.routine_days rd
      where rd.id = routine_exercises.routine_day_id
        and public.can_write_routine(rd.routine_id)
    )
  );

-- ---------------------------------------------------------------------------
-- Entrenamientos y mediciones
-- ---------------------------------------------------------------------------
alter table public.workout_sessions enable row level security;
create policy sessions_admin_all on public.workout_sessions for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());
create policy sessions_read on public.workout_sessions for select to authenticated
  using (public.is_own_workout_session(id));
create policy sessions_student_insert on public.workout_sessions for insert to authenticated
  with check (
    public.has_role('student') and gym_id = public.current_gym_id()
    and student_id = public.my_student_id()
  );
create policy sessions_student_update on public.workout_sessions for update to authenticated
  using (public.has_role('student') and gym_id = public.current_gym_id()
         and student_id = public.my_student_id())
  with check (public.has_role('student') and gym_id = public.current_gym_id()
              and student_id = public.my_student_id());

alter table public.workout_exercises enable row level security;
create policy workout_exercises_read on public.workout_exercises for select to authenticated
  using (public.is_own_workout_session(session_id));
create policy workout_exercises_write on public.workout_exercises for all to authenticated
  using (public.can_mutate_workout_session(session_id))
  with check (public.can_mutate_workout_session(session_id));

alter table public.workout_sets enable row level security;
create policy workout_sets_read on public.workout_sets for select to authenticated
  using (
    exists (
      select 1 from public.workout_exercises we
      where we.id = workout_sets.workout_exercise_id
        and public.is_own_workout_session(we.session_id)
    )
  );
create policy workout_sets_write on public.workout_sets for all to authenticated
  using (
    exists (
      select 1 from public.workout_exercises we
      where we.id = workout_sets.workout_exercise_id
        and public.can_mutate_workout_session(we.session_id)
    )
  )
  with check (
    exists (
      select 1 from public.workout_exercises we
      where we.id = workout_sets.workout_exercise_id
        and public.can_mutate_workout_session(we.session_id)
    )
  );

alter table public.body_measurements enable row level security;
create policy measurements_admin_all on public.body_measurements for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());
create policy measurements_trainer_read on public.body_measurements for select to authenticated
  using (public.has_role('trainer') and gym_id = public.current_gym_id()
         and public.is_assigned_student(student_id));
create policy measurements_student_all on public.body_measurements for all to authenticated
  using (public.has_role('student') and gym_id = public.current_gym_id()
         and student_id = public.my_student_id())
  with check (public.has_role('student') and gym_id = public.current_gym_id()
              and student_id = public.my_student_id());

-- ---------------------------------------------------------------------------
-- Notificaciones, push, sync y auditoría
-- ---------------------------------------------------------------------------
alter table public.notifications enable row level security;
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = auth.uid() and gym_id = public.current_gym_id());
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = auth.uid() and gym_id = public.current_gym_id())
  with check (user_id = auth.uid() and gym_id = public.current_gym_id());
create policy notifications_admin_all on public.notifications for all to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());

alter table public.push_subscriptions enable row level security;
create policy push_own_all on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid() and gym_id = public.current_gym_id())
  with check (user_id = auth.uid() and gym_id = public.current_gym_id());
create policy push_admin_select on public.push_subscriptions for select to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id());

alter table public.sync_conflicts enable row level security;
create policy sync_conflicts_admin_select on public.sync_conflicts for select to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id());
create policy sync_conflicts_admin_update on public.sync_conflicts for update to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());

alter table public.audit_logs enable row level security;
create policy audit_logs_admin_select on public.audit_logs for select to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id());

alter table public.webhook_events enable row level security;
-- Sin políticas para authenticated: solo Service Role (Edge Functions).
