-- 0002_indexes.sql
-- Índices orientados a los accesos reales de dashboard, listados y alertas.

create index gym_members_user_idx on public.gym_members (user_id) where status = 'active';
create index user_active_gym_gym_idx on public.user_active_gym (gym_id);

create index trainers_gym_status_idx on public.trainers (gym_id, status);
create index students_gym_status_idx on public.students (gym_id, status);
create index students_gym_trainer_idx on public.students (gym_id, trainer_id) where trainer_id is not null;
create index students_gym_name_idx on public.students (gym_id, last_name, first_name);
create index students_gym_email_idx on public.students (gym_id, lower(email)) where email is not null;

create index plans_gym_active_idx on public.membership_plans (gym_id, is_active);

create index memberships_student_idx on public.memberships (gym_id, student_id, end_date desc);
create index memberships_expiring_idx on public.memberships (gym_id, end_date)
  where status = 'active';

create index payments_gym_paid_at_idx on public.payments (gym_id, paid_at desc);
create index payments_student_idx on public.payments (gym_id, student_id, paid_at desc);
create index payments_period_idx on public.payments (gym_id, period_start, period_end);

create index categories_visible_idx on public.exercise_categories (gym_id, sort_order);
create index exercises_gym_active_idx on public.exercises (gym_id, is_active, name);
create index exercises_category_idx on public.exercises (category_id) where category_id is not null;

create index routines_student_published_idx on public.routines (gym_id, student_id, published_at desc)
  where status = 'published';
create index routines_trainer_idx on public.routines (gym_id, trainer_id, updated_at desc);
create index routine_days_routine_idx on public.routine_days (routine_id, day_order);
create index routine_exercises_day_idx on public.routine_exercises (routine_day_id, position);

create index sessions_student_started_idx on public.workout_sessions (gym_id, student_id, started_at desc);
create index sessions_status_idx on public.workout_sessions (gym_id, status) where status = 'in_progress';
create index workout_exercises_session_idx on public.workout_exercises (session_id, position);
create index workout_sets_exercise_idx on public.workout_sets (workout_exercise_id, set_number);

create index measurements_student_date_idx on public.body_measurements (gym_id, student_id, measured_at desc);

create index notifications_inbox_idx on public.notifications (gym_id, user_id, created_at desc)
  where read_at is null;
create index sync_conflicts_open_idx on public.sync_conflicts (gym_id, session_id)
  where resolved_at is null;
create index audit_logs_gym_created_idx on public.audit_logs (gym_id, created_at desc);
