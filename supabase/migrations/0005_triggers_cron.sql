-- 0005_triggers_cron.sql

-- updated_at automático
do $$
declare
  t text;
begin
  foreach t in array array[
    'gyms', 'profiles', 'gym_members', 'user_active_gym', 'trainers', 'students',
    'membership_plans', 'memberships', 'payments', 'exercises', 'routines',
    'routine_days', 'routine_exercises', 'workout_sessions', 'workout_sets',
    'body_measurements'
  ] loop
    execute format(
      'create trigger set_updated_at_%I before update on public.%I
       for each row execute function public.set_updated_at()', t, t
    );
  end loop;
end $$;

-- Sincronización de identidad Auth -> profiles / gym_members
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Auditoría append-only de operaciones sensibles
do $$
declare
  t text;
begin
  foreach t in array array[
    'gyms', 'profiles', 'gym_members', 'trainers', 'students',
    'membership_plans', 'memberships', 'payments', 'routines'
  ] loop
    execute format(
      'create trigger audit_%I after insert or update or delete on public.%I
       for each row execute function public.write_audit_log()', t, t
    );
  end loop;
end $$;

create trigger prevent_audit_mutation
  before update or delete on public.audit_logs
  for each row execute function public.prevent_audit_mutation();

create trigger prevent_payment_forgery
  before insert or update on public.payments
  for each row execute function public.prevent_payment_forgery();

create trigger prevent_student_self_escalation
  before update on public.students
  for each row execute function public.prevent_student_self_escalation();

create trigger prevent_notification_tampering
  before update on public.notifications
  for each row execute function public.prevent_notification_tampering();

create trigger prevent_last_admin_removal
  before update or delete on public.gym_members
  for each row execute function public.prevent_last_admin_removal();

-- Actualización diaria de vencimientos y notificaciones internas.
-- pg_cron puede exponer job/schedule en "cron" o "extensions" según el entorno,
-- por eso se detecta la tabla job con to_regclass() en lugar de asumir un esquema.
-- Si pg_cron no está habilitado, activarlo en Dashboard > Extensions o invocar:
--   select public.refresh_membership_statuses();
do $$
declare
  v_schema text;
  v_cron_schema text := null;
  v_exists boolean;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      create extension pg_cron;
    exception when others then
      raise notice 'pg_cron no disponible; habilitar en Dashboard > Extensions o usar Edge Function programada';
      return;
    end;
  end if;

  foreach v_schema in array array['cron', 'extensions', 'public', 'pg_catalog'] loop
    execute format('select to_regclass(%L) is not null', v_schema || '.job') into v_exists;
    if v_exists then
      execute format('select to_regprocedure(%L) is not null',
                     v_schema || '.schedule(text,text,text)') into v_exists;
      if v_exists then
        v_cron_schema := v_schema;
        exit;
      end if;
    end if;
  end loop;

  if v_cron_schema is null then
    raise notice 'No se encontró pg_cron.job/schedule; programar refresh_membership_statuses() por Dashboard o Edge Function';
    return;
  end if;

  execute format(
    'select exists (select 1 from %I.job where jobname = %L)',
    v_cron_schema, 'refresh-membership-statuses'
  ) into v_exists;

  if not v_exists then
    begin
      execute format(
        'select %I.schedule(%L, %L, %L)',
        v_cron_schema,
        'refresh-membership-statuses',
        '15 0 * * *',
        'select public.refresh_membership_statuses();'
      );
    exception when others then
      raise notice 'No se pudo programar pg_cron (%); ejecutar select public.refresh_membership_statuses() por Edge Function', sqlerrm;
    end;
  end if;
end $$;
