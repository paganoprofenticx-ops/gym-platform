-- 0003_functions.sql
-- Helpers SECURITY DEFINER con search_path vacío: consultan memberships sin
-- recursión de RLS y sin permitir elevación de privilegios desde el cliente.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Se ejecuta al crear un usuario invitado por el administrador (signup cerrado).
-- `gym_id` y `role` del metadata solo los escribe el servidor con Service Role.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym_id uuid;
  v_role public.member_role;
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
  end if;

  return new;
end;
$$;

create or replace function public.current_gym_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select uag.gym_id
  from public.user_active_gym uag
  join public.gym_members gm
    on gm.gym_id = uag.gym_id
   and gm.user_id = uag.user_id
   and gm.status = 'active'
  where uag.user_id = auth.uid();
$$;

create or replace function public.has_role(p_role public.member_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.gym_members gm
    where gm.user_id = auth.uid()
      and gm.gym_id = public.current_gym_id()
      and gm.role = p_role
      and gm.status = 'active'
  );
$$;

create or replace function public.my_trainer_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id
  from public.trainers t
  where t.gym_id = public.current_gym_id()
    and t.user_id = auth.uid()
    and t.status = 'active'
  limit 1;
$$;

create or replace function public.my_student_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.students s
  where s.gym_id = public.current_gym_id()
    and s.user_id = auth.uid()
  limit 1;
$$;

-- Un entrenador solo opera sobre alumnos asignados directamente o mediante rutina.
create or replace function public.is_assigned_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('trainer')
    and exists (
      select 1
      from public.students s
      where s.id = p_student_id
        and s.gym_id = public.current_gym_id()
        and (
          s.trainer_id = public.my_trainer_id()
          or exists (
            select 1 from public.routines r
            where r.gym_id = s.gym_id
              and r.student_id = s.id
              and r.trainer_id = public.my_trainer_id()
          )
        )
    );
$$;

-- Único punto de cambio de gimnasio activo; valida pertenencia activa.
-- Visibilidad y escritura de rutinas y sus hijos, centralizadas para RLS.
create or replace function public.can_read_routine(p_routine_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.routines r
    where r.id = p_routine_id
      and r.gym_id = public.current_gym_id()
      and (
        public.has_role('admin')
        or (public.has_role('trainer') and r.trainer_id = public.my_trainer_id())
        or (public.has_role('student')
            and r.student_id = public.my_student_id()
            and r.status in ('published', 'archived'))
      )
  );
$$;

create or replace function public.can_write_routine(p_routine_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.routines r
    where r.id = p_routine_id
      and r.gym_id = public.current_gym_id()
      and (
        public.has_role('admin')
        or (public.has_role('trainer') and r.trainer_id = public.my_trainer_id())
      )
  );
$$;

create or replace function public.is_own_workout_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workout_sessions w
    where w.id = p_session_id
      and w.gym_id = public.current_gym_id()
      and (
        public.has_role('admin')
        or (public.has_role('student') and w.student_id = public.my_student_id())
        or (public.has_role('trainer') and public.is_assigned_student(w.student_id))
      )
  );
$$;

create or replace function public.can_mutate_workout_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workout_sessions w
    where w.id = p_session_id
      and w.gym_id = public.current_gym_id()
      and (
        public.has_role('admin')
        or (public.has_role('student') and w.student_id = public.my_student_id())
      )
  );
$$;

create or replace function public.select_active_gym(p_gym_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.gym_members
    where gym_id = p_gym_id
      and user_id = auth.uid()
      and status = 'active'
  ) then
    raise exception 'No pertenecés al gimnasio solicitado'
      using errcode = '42501';
  end if;

  insert into public.user_active_gym (user_id, gym_id, updated_at)
  values (auth.uid(), p_gym_id, now())
  on conflict (user_id) do update set gym_id = excluded.gym_id, updated_at = now();

  return p_gym_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Vencimientos y notificaciones internas (idempotentes)
-- ---------------------------------------------------------------------------
create or replace function public.refresh_membership_statuses()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  with newly_expired as (
    update public.memberships m
       set status = 'expired', updated_at = now()
     where m.status = 'active'
       and m.end_date < current_date
    returning m.id, m.gym_id, m.student_id
  )
  insert into public.notifications (gym_id, user_id, type, title, body, payload)
  select e.gym_id, s.user_id, 'membership_expired',
         'Membresía vencida',
         'Tu membresía venció. Comunicate con el gimnasio para renovarla.',
         jsonb_build_object('membership_id', e.id)
    from newly_expired e
    join public.students s on s.id = e.student_id and s.gym_id = e.gym_id
   where s.user_id is not null
     and not exists (
       select 1 from public.notifications n
       where n.user_id = s.user_id
         and n.type = 'membership_expired'
         and n.payload ->> 'membership_id' = e.id::text
     );

  insert into public.notifications (gym_id, user_id, type, title, body, payload)
  select m.gym_id, s.user_id, 'membership_expiring',
         'Tu membresía está por vencer',
         format('Vence el %s.', to_char(m.end_date, 'DD/MM/YYYY')),
         jsonb_build_object('membership_id', m.id, 'end_date', m.end_date)
    from public.memberships m
    join public.students s on s.id = m.student_id and s.gym_id = m.gym_id
   where m.status = 'active'
     and m.end_date between current_date and current_date + 3
     and s.user_id is not null
     and not exists (
       select 1 from public.notifications n
       where n.user_id = s.user_id
         and n.type = 'membership_expiring'
         and n.payload ->> 'membership_id' = m.id::text
         and n.payload ->> 'end_date' = m.end_date::text
     );
end;
$$;

-- ---------------------------------------------------------------------------
-- Auditoría y guards de integridad
-- ---------------------------------------------------------------------------
create or replace function public.audit_payload(p_data jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select p_data - 'notes' - 'settings' - 'bio' - 'technical_cues' - 'description' - 'payload';
$$;

create or replace function public.safe_inet(p_value text)
returns inet
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_first text;
begin
  if p_value is null then return null; end if;
  v_first := split_part(trim(split_part(p_value, ',', 1)), ':', 1);
  return v_first::inet;
exception when others then
  return null;
end;
$$;

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym_id uuid;
  v_action public.audit_action;
  v_entity_id text;
  v_headers jsonb;
  v_before jsonb := null;
  v_after jsonb := null;
  v_row jsonb;
begin
  if (tg_table_name = 'gyms' and tg_op = 'DELETE')
     or current_user = 'service_role'
     or coalesce(auth.role(), '') = 'service_role' then
    return null;
  end if;

  -- En triggers AFTER, NEW no existe en DELETE y OLD no existe en INSERT.
  -- Acceder a un registro no asignado lanza error en PL/pgSQL.
  if tg_op = 'INSERT' then
    v_gym_id := new.gym_id;
    v_action := 'insert';
    v_row := to_jsonb(new);
    v_after := public.audit_payload(v_row);
  elsif tg_op = 'DELETE' then
    v_gym_id := old.gym_id;
    v_action := 'delete';
    v_row := to_jsonb(old);
    v_before := public.audit_payload(v_row);
  else
    v_gym_id := coalesce(new.gym_id, old.gym_id);
    v_action := 'update';
    v_row := coalesce(to_jsonb(new), to_jsonb(old));
    v_before := public.audit_payload(to_jsonb(old));
    v_after := public.audit_payload(to_jsonb(new));
  end if;

  if v_gym_id is null then return null; end if;

  v_entity_id := coalesce(v_row ->> 'id', v_row ->> 'entity_id');
  v_headers := nullif(current_setting('request.headers', true), '')::jsonb;

  insert into public.audit_logs (
    gym_id, actor_user_id, action, entity_type, entity_id,
    before_data, after_data, ip, user_agent
  ) values (
    v_gym_id,
    case
      when exists (
        select 1 from public.gym_members
        where gym_id = v_gym_id and user_id = auth.uid()
      ) then auth.uid()
      else null
    end,
    v_action,
    tg_table_name,
    v_entity_id,
    v_before,
    v_after,
    public.safe_inet(v_headers ->> 'x-forwarded-for'),
    v_headers ->> 'user-agent'
  );

  return null;
end;
$$;

create or replace function public.prevent_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'service_role' or coalesce(auth.role(), '') = 'service_role' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  raise exception 'audit_logs es append-only' using errcode = '42501';
end;
$$;

-- Impide confirmar pagos manualmente si no es un admin del mismo gimnasio.
create or replace function public.prevent_payment_forgery()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'confirmed' and new.provider is null then
    if new.recorded_by is distinct from auth.uid()
       or not public.has_role('admin') then
      raise exception 'Solo un administrador puede confirmar un pago manual'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'confirmed'
       and (new.amount is distinct from old.amount or new.status is distinct from old.status)
       and not public.has_role('admin') then
      raise exception 'No podés modificar un pago confirmado'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

-- El alumno solo puede editar sus datos personales permitidos.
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
       or new.first_name is distinct from old.first_name
       or new.last_name is distinct from old.last_name
       or new.birth_date is distinct from old.birth_date then
      raise exception 'Campo no editable por el alumno'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.prevent_notification_tampering()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.has_role('student') then
    if new.user_id is distinct from old.user_id
       or new.gym_id is distinct from old.gym_id
       or new.type is distinct from old.type
       or new.title is distinct from old.title
       or new.body is distinct from old.body
       or new.payload is distinct from old.payload
       or (new.read_at is not null and old.read_at is not null
           and new.read_at is distinct from old.read_at) then
      raise exception 'Solo podés marcar tus notificaciones como leídas'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.prevent_last_admin_removal()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- service_role solo opera en servidor (soporte / borrado en cascada de gyms o auth.users).
  -- En cascadas de FK PostgreSQL puede cambiar `current_user`; `auth.role()` no.
  if current_user = 'service_role' or coalesce(auth.role(), '') = 'service_role' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.role = 'admin' and old.status = 'active' and (
      select count(*) from public.gym_members gm
      where gm.gym_id = old.gym_id and gm.role = 'admin' and gm.status = 'active'
    ) <= 1 then
      raise exception 'No se puede eliminar el último administrador del gimnasio'
        using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' then
    if old.role = 'admin' and old.status = 'active'
       and (new.role <> 'admin' or new.status <> 'active')
       and (
         select count(*) from public.gym_members gm
         where gm.gym_id = old.gym_id and gm.role = 'admin' and gm.status = 'active'
       ) <= 1 then
      raise exception 'No se puede desactivar el último administrador del gimnasio'
        using errcode = '42501';
    end if;
  end if;

  -- Un trigger BEFORE que devuelve NULL omite la operación; devolver OLD/NEW
  -- permite que los cambios autorizados se apliquen realmente.
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
