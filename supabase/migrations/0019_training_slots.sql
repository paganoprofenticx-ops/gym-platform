-- 0019_training_slots.sql
-- Sistema de turnos de entrenamiento para gimnasios chicos:
--   * Horarios semanales reutilizables (plantillas por día, hora, duración y cupo)
--     con modalidad personalizada o grupo, entrenador y plan opcional.
--   * Reservas por fecha con control atómico de cupo y membresía activa.
--   * Aislamiento multi-tenant por gym_id y escritura de reservas únicamente
--     mediante funciones SECURITY DEFINER.

create table if not exists public.training_slots (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 80),
  modality text not null default 'group' check (modality in ('personalized', 'group')),
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  duration_minutes integer not null check (duration_minutes between 15 and 240),
  capacity integer not null check (capacity between 1 and 100),
  trainer_id uuid,
  plan_id uuid,
  location text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint training_slots_gym_id_unique unique (gym_id, id),
  constraint training_slots_trainer_fk
    foreign key (gym_id, trainer_id) references public.trainers (gym_id, id) on delete set null,
  constraint training_slots_plan_fk
    foreign key (gym_id, plan_id) references public.membership_plans (gym_id, id) on delete set null
);

-- Necesario para la FK compuesta (gym_id, slot_id) si la tabla ya existía.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'training_slots_gym_id_unique'
  ) then
    alter table public.training_slots
      add constraint training_slots_gym_id_unique unique (gym_id, id);
  end if;
end $$;

create table if not exists public.training_bookings (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  slot_id uuid not null,
  student_id uuid not null,
  booking_date date not null,
  status text not null default 'booked' check (status in ('booked', 'attended', 'cancelled')),
  booked_by uuid references auth.users(id) on delete set null,
  cancelled_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint training_bookings_slot_fk
    foreign key (gym_id, slot_id) references public.training_slots (gym_id, id) on delete cascade,
  constraint training_bookings_student_fk
    foreign key (gym_id, student_id) references public.students (gym_id, id) on delete cascade
);

-- Un alumno no puede tener dos reservas activas en el mismo turno y fecha.
create unique index if not exists training_bookings_active_unique
  on public.training_bookings (slot_id, booking_date, student_id)
  where status in ('booked', 'attended');

create index if not exists training_slots_gym_schedule_idx
  on public.training_slots (gym_id, is_active, weekday, start_time);

create index if not exists training_bookings_gym_date_idx
  on public.training_bookings (gym_id, booking_date, status);

create index if not exists training_bookings_student_date_idx
  on public.training_bookings (gym_id, student_id, booking_date desc);

drop trigger if exists set_updated_at_training_slots on public.training_slots;
create trigger set_updated_at_training_slots
  before update on public.training_slots
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_training_bookings on public.training_bookings;
create trigger set_updated_at_training_bookings
  before update on public.training_bookings
  for each row execute function public.set_updated_at();

drop trigger if exists audit_training_slots on public.training_slots;
create trigger audit_training_slots
  after insert or update or delete on public.training_slots
  for each row execute function public.write_audit_log();

drop trigger if exists audit_training_bookings on public.training_bookings;
create trigger audit_training_bookings
  after insert or update or delete on public.training_bookings
  for each row execute function public.write_audit_log();

-- Permisos: el cliente solo lee; las reservas se escriben mediante RPC con validación
-- de cupo, pertenencia y membresía. No se concede INSERT/UPDATE directo.
revoke all on public.training_slots, public.training_bookings from anon, authenticated;
grant select on public.training_slots to authenticated;
grant select, insert, update, delete on public.training_slots to authenticated;
grant select on public.training_bookings to authenticated;
grant all on public.training_slots, public.training_bookings to service_role;

alter table public.training_slots enable row level security;
alter table public.training_bookings enable row level security;

drop policy if exists training_slots_select on public.training_slots;
create policy training_slots_select on public.training_slots
  for select to authenticated
  using (
    gym_id = public.current_gym_id()
    and (
      is_active
      or public.has_role('admin')
      or public.has_role('trainer')
      or public.is_super_admin()
    )
  );

drop policy if exists training_slots_staff_write on public.training_slots;
create policy training_slots_staff_write on public.training_slots
  for all to authenticated
  using (
    gym_id = public.current_gym_id()
    and (public.has_role('admin') or public.has_role('trainer') or public.is_super_admin())
  )
  with check (
    gym_id = public.current_gym_id()
    and (public.has_role('admin') or public.has_role('trainer') or public.is_super_admin())
  );

drop policy if exists training_bookings_select_own on public.training_bookings;
create policy training_bookings_select_own on public.training_bookings
  for select to authenticated
  using (
    gym_id = public.current_gym_id()
    and (
      student_id = public.my_student_id()
      or public.has_role('admin')
      or public.has_role('trainer')
      or public.is_super_admin()
    )
  );

-- Reserva atómica: bloquea la fila del turno y serializa por (turno, fecha)
-- para que dos reservas simultáneas nunca excedan el cupo configurado.
create or replace function public.book_training_slot(
  p_slot_id uuid,
  p_booking_date date,
  p_student_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym_id uuid := public.current_gym_id();
  v_slot public.training_slots%rowtype;
  v_student_id uuid;
  v_student public.students%rowtype;
  v_tz text;
  v_today date;
  v_count integer;
  v_booking_id uuid;
begin
  if auth.uid() is null or v_gym_id is null then
    raise exception 'Iniciá sesión para reservar un turno' using errcode = '42501';
  end if;

  select * into v_slot
    from public.training_slots
   where id = p_slot_id
     and gym_id = v_gym_id
     for update;

  if not found then
    raise exception 'El turno no existe o pertenece a otro gimnasio' using errcode = 'P0002';
  end if;
  if not v_slot.is_active then
    raise exception 'Este turno no está disponible' using errcode = '23514';
  end if;

  if p_student_id is null then
    if not public.has_role('student') then
      raise exception 'Solo los alumnos pueden reservarse a sí mismos' using errcode = '42501';
    end if;
    v_student_id := public.my_student_id();
  else
    if not (public.has_role('admin') or public.has_role('trainer') or public.is_super_admin()) then
      raise exception 'No tenés permiso para reservar en nombre de otro alumno' using errcode = '42501';
    end if;
    v_student_id := p_student_id;
  end if;

  if v_student_id is null then
    raise exception 'No se encontró tu perfil de alumno en este gimnasio' using errcode = 'P0002';
  end if;

  select * into v_student
    from public.students
   where id = v_student_id
     and gym_id = v_gym_id;

  if not found or v_student.status <> 'active' then
    raise exception 'El alumno no está activo en este gimnasio' using errcode = '23514';
  end if;
  if public.has_role('trainer') and not public.has_role('admin') and not public.is_super_admin()
     and not public.is_assigned_student(v_student_id) then
    raise exception 'Ese alumno no está asignado a vos' using errcode = '42501';
  end if;

  v_tz := coalesce(
    (select gym.timezone from public.gyms gym where gym.id = v_gym_id),
    'America/Argentina/Buenos_Aires'
  );
  v_today := (now() at time zone v_tz)::date;

  if p_booking_date < v_today or p_booking_date > v_today + 60 then
    raise exception 'Podés reservar turnos desde hoy hasta los próximos 60 días' using errcode = '22007';
  end if;
  if extract(dow from p_booking_date)::int <> v_slot.weekday then
    raise exception 'La fecha no coincide con el día de este turno' using errcode = '23514';
  end if;

  if not exists (
    select 1 from public.memberships m
     where m.gym_id = v_gym_id
       and m.student_id = v_student_id
       and m.status = 'active'
       and m.end_date >= v_today
  ) then
    raise exception 'Necesitás una membresía activa para reservar un turno' using errcode = '23514';
  end if;

  if v_slot.plan_id is not null and not exists (
    select 1 from public.memberships m
     where m.gym_id = v_gym_id
       and m.student_id = v_student_id
       and m.plan_id = v_slot.plan_id
       and m.status = 'active'
       and m.end_date >= v_today
  ) then
    raise exception 'Este turno está reservado para alumnos de otro plan' using errcode = '23514';
  end if;

  -- Serializa reservas concurrentes sobre el mismo turno y fecha.
  perform pg_advisory_xact_lock(hashtext(v_slot.id::text || ':' || p_booking_date::text));

  if exists (
    select 1 from public.training_bookings b
     where b.gym_id = v_gym_id
       and b.slot_id = v_slot.id
       and b.booking_date = p_booking_date
       and b.student_id = v_student_id
       and b.status in ('booked', 'attended')
  ) then
    raise exception 'Ya tenés un turno reservado en este horario y fecha' using errcode = '23505';
  end if;

  select count(*) into v_count
    from public.training_bookings b
   where b.gym_id = v_gym_id
     and b.slot_id = v_slot.id
     and b.booking_date = p_booking_date
     and b.status in ('booked', 'attended');

  if v_count >= v_slot.capacity then
    raise exception 'El turno ya alcanzó su cupo máximo' using errcode = '23514';
  end if;

  insert into public.training_bookings (
    gym_id, slot_id, student_id, booking_date, status, booked_by
  ) values (
    v_gym_id, v_slot.id, v_student_id, p_booking_date, 'booked', auth.uid()
  )
  returning id into v_booking_id;

  return v_booking_id;
end;
$$;

-- Cancelación con control de propiedad y de horario de inicio.
create or replace function public.cancel_training_booking(p_booking_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym_id uuid := public.current_gym_id();
  v_booking public.training_bookings%rowtype;
  v_slot public.training_slots%rowtype;
  v_tz text;
  v_booking_id uuid;
begin
  if auth.uid() is null or v_gym_id is null then
    raise exception 'Iniciá sesión para cancelar un turno' using errcode = '42501';
  end if;

  select * into v_booking
    from public.training_bookings
   where id = p_booking_id
     and gym_id = v_gym_id
     for update;

  if not found then
    raise exception 'No se encontró la reserva' using errcode = 'P0002';
  end if;

  if public.has_role('student') and not public.has_role('admin')
     and not public.has_role('trainer') and not public.is_super_admin() then
    if v_booking.student_id is distinct from public.my_student_id() then
      raise exception 'No podés cancelar la reserva de otro alumno' using errcode = '42501';
    end if;
  elsif not (public.has_role('admin') or public.has_role('trainer') or public.is_super_admin()) then
    raise exception 'No tenés permiso para cancelar esta reserva' using errcode = '42501';
  elsif public.has_role('trainer') and not public.has_role('admin') and not public.is_super_admin()
        and not public.is_assigned_student(v_booking.student_id) then
    raise exception 'Ese alumno no está asignado a vos' using errcode = '42501';
  end if;

  if v_booking.status <> 'booked' then
    raise exception 'Esta reserva ya fue cancelada o marcada como asistida' using errcode = '23514';
  end if;

  select * into v_slot
    from public.training_slots
   where id = v_booking.slot_id
     and gym_id = v_gym_id;

  v_tz := coalesce(
    (select gym.timezone from public.gyms gym where gym.id = v_gym_id),
    'America/Argentina/Buenos_Aires'
  );

  if now() >= (v_booking.booking_date + v_slot.start_time) at time zone v_tz then
    raise exception 'No se puede cancelar un turno que ya comenzó' using errcode = '23514';
  end if;

  update public.training_bookings
     set status = 'cancelled',
         cancelled_at = now(),
         updated_at = now()
   where id = v_booking.id
  returning id into v_booking_id;

  return v_booking_id;
end;
$$;

-- El staff puede marcar asistencia a una reserva o revertirla a pendiente.
create or replace function public.set_training_booking_attendance(
  p_booking_id uuid,
  p_attended boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym_id uuid := public.current_gym_id();
  v_booking public.training_bookings%rowtype;
  v_target_status text := case when p_attended then 'attended' else 'booked' end;
begin
  if auth.uid() is null or v_gym_id is null
     or not (public.has_role('admin') or public.has_role('trainer') or public.is_super_admin()) then
    raise exception 'Solo el staff puede registrar asistencia a turnos' using errcode = '42501';
  end if;

  select * into v_booking
    from public.training_bookings
   where id = p_booking_id
     and gym_id = v_gym_id
     for update;

  if not found then
    raise exception 'No se encontró la reserva' using errcode = 'P0002';
  end if;
  if public.has_role('trainer') and not public.has_role('admin') and not public.is_super_admin()
     and not public.is_assigned_student(v_booking.student_id) then
    raise exception 'Ese alumno no está asignado a vos' using errcode = '42501';
  end if;
  if v_booking.status = 'cancelled' then
    raise exception 'No se puede marcar asistencia de una reserva cancelada' using errcode = '23514';
  end if;

  update public.training_bookings
     set status = v_target_status,
         updated_at = now()
   where id = v_booking.id;

  return v_booking.id;
end;
$$;

revoke all on function public.book_training_slot(uuid, date, uuid) from public, anon;
grant execute on function public.book_training_slot(uuid, date, uuid) to authenticated, service_role;

revoke all on function public.cancel_training_booking(uuid) from public, anon;
grant execute on function public.cancel_training_booking(uuid) to authenticated, service_role;

revoke all on function public.set_training_booking_attendance(uuid, boolean) from public, anon;
grant execute on function public.set_training_booking_attendance(uuid, boolean) to authenticated, service_role;

-- Disponibilidad agregada por turno y fecha: permite al alumno ver cuántos
-- lugares quedan sin exponer la identidad de otros alumnos.
create or replace function public.training_slots_availability(
  p_from_date date,
  p_to_date date
)
returns table (slot_id uuid, booking_date date, reserved integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.current_gym_id() is null then
    raise exception 'Iniciá sesión para consultar turnos' using errcode = '42501';
  end if;
  if p_to_date < p_from_date or (p_to_date - p_from_date) > 30 then
    raise exception 'Rango de fechas inválido' using errcode = '22007';
  end if;

  return query
    with dates as (
      select gs::date as booking_date
        from generate_series(p_from_date::timestamp, p_to_date::timestamp, interval '1 day') as gs
    )
    select s.id as slot_id,
           dates.booking_date,
           count(b.id)::integer as reserved
      from public.training_slots s
      cross join dates
      left join public.training_bookings b
        on b.gym_id = s.gym_id
       and b.slot_id = s.id
       and b.booking_date = dates.booking_date
       and b.status in ('booked', 'attended')
     where s.gym_id = public.current_gym_id()
       and s.is_active
       and extract(dow from dates.booking_date)::int = s.weekday
     group by s.id, dates.booking_date;
end;
$$;

revoke all on function public.training_slots_availability(date, date) from public, anon;
grant execute on function public.training_slots_availability(date, date) to authenticated, service_role;
