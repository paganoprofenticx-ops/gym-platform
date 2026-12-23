-- Verificación de infraestructura (solo lectura + SET LOCAL de rol de prueba).
-- Un único bloque DO para poder ejecutarse tanto en SQL Editor como con
-- `supabase db query --file supabase/verify_stage2.sql`.

do $$
declare
  v_tables text[] := array[
    'gyms', 'profiles', 'gym_members', 'user_active_gym', 'trainers', 'students',
    'membership_plans', 'memberships', 'payments', 'exercise_categories', 'exercises',
    'routines', 'routine_days', 'routine_exercises', 'workout_sessions', 'workout_exercises',
    'workout_sets', 'body_measurements', 'notifications', 'push_subscriptions',
    'sync_conflicts', 'audit_logs', 'webhook_events'
  ];
  v_funcs text[] := array[
    'set_updated_at', 'handle_new_auth_user', 'current_gym_id', 'has_role',
    'my_trainer_id', 'my_student_id', 'is_assigned_student', 'can_read_routine',
    'can_write_routine', 'can_mutate_workout_session', 'is_own_workout_session',
    'select_active_gym', 'refresh_membership_statuses', 'write_audit_log',
    'prevent_audit_mutation', 'prevent_payment_forgery',
    'prevent_student_self_escalation', 'prevent_notification_tampering',
    'prevent_last_admin_removal', 'notify_gym_user', 'archive_student_routines',
    'is_super_admin'
  ];
  t text;
  v_missing text[] := '{}';
  v_rls_off text[] := '{}';
  v_missing_funcs text[] := '{}';
  v_buckets text[] := '{}';
  v_policy_count bigint;
  v_count bigint;
begin
  foreach t in array v_tables loop
    if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = t) then
      v_missing := array_append(v_missing, t);
    elsif not exists (
      select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname = t and c.relrowsecurity
    ) then
      v_rls_off := array_append(v_rls_off, t);
    end if;
  end loop;

  if coalesce(array_length(v_missing, 1), 0) > 0 then
    raise exception 'Faltan tablas: %', array_to_string(v_missing, ', ');
  end if;
  if coalesce(array_length(v_rls_off, 1), 0) > 0 then
    raise exception 'RLS desactivado en: %', array_to_string(v_rls_off, ', ');
  end if;

  foreach t in array v_funcs loop
    if not exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = t
    ) then
      v_missing_funcs := array_append(v_missing_funcs, t);
    end if;
  end loop;
  if coalesce(array_length(v_missing_funcs, 1), 0) > 0 then
    raise exception 'Faltan funciones: %', array_to_string(v_missing_funcs, ', ');
  end if;

  foreach t in array array['avatars', 'exercise-media'] loop
    if not exists (
      select 1 from storage.buckets where id = t and public = false
    ) then
      v_buckets := array_append(v_buckets, t);
    end if;
  end loop;
  if coalesce(array_length(v_buckets, 1), 0) > 0 then
    raise exception 'Faltan buckets privados: %', array_to_string(v_buckets, ', ');
  end if;

  -- service_role (solo servidor) necesita CRUD sobre todas las tablas de negocio.
  select count(*) into v_count
  from information_schema.role_table_grants
  where grantee = 'service_role'
    and table_schema = 'public'
    and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')
    and table_name = any(v_tables);
  if v_count < coalesce(array_length(v_tables, 1), 0) * 4 then
    raise exception 'service_role no tiene todos los grants CRUD (%/% esperados)',
      v_count, coalesce(array_length(v_tables, 1), 0) * 4;
  end if;

  select count(*) into v_policy_count from pg_policies where schemaname = 'public';
  raise notice 'OK: 23 tablas con RLS, % funciones, % policies, 2 buckets privados, grants service_role OK',
    coalesce(array_length(v_funcs, 1), 0), v_policy_count;

  -- Un usuario authenticated sin gimnasio activo no debe ver filas de negocio.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{}', true);

  execute 'select count(*) from public.students' into v_count;
  if v_count <> 0 then
    raise exception 'Fallo de aislamiento: authenticated sin tenant leyó % alumnos', v_count;
  end if;

  execute 'select count(*) from public.payments' into v_count;
  if v_count <> 0 then
    raise exception 'Fallo de aislamiento: authenticated sin tenant leyó % pagos', v_count;
  end if;

  raise notice 'OK: authenticated sin gimnasio activo no ve alumnos ni pagos';
end $$;
