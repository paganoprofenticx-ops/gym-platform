-- 0019_training_slots.sql
-- Sistema de turnos semanales recurrentes con cupo limitado (personalizado y grupal).

create table if not exists public.training_slots (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 100),
  modality text not null default 'group' check (modality in ('personalized', 'group')),
  weekday integer not null check (weekday between 1 and 7),
  start_time time not null,
  duration_minutes integer not null default 60 check (duration_minutes between 15 and 240),
  capacity integer not null default 6 check (capacity between 1 and 100),
  trainer_id uuid references public.trainers(id) on delete set null,
  plan_id uuid references public.membership_plans(id) on delete set null,
  location text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists training_slots_gym_weekday_idx
  on public.training_slots (gym_id, weekday, start_time);

create table if not exists public.training_bookings (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  slot_id uuid not null references public.training_slots(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  booking_date date not null,
  status text not null default 'booked' check (status in ('booked', 'attended', 'cancelled')),
  booked_by uuid references auth.users(id) on delete set null,
  cancelled_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint training_bookings_slot_student_date_uidx unique (slot_id, student_id, booking_date)
);

create index if not exists training_bookings_gym_date_idx
  on public.training_bookings (gym_id, booking_date, status);

create index if not exists training_bookings_student_date_idx
  on public.training_bookings (gym_id, student_id, booking_date);

grant select, insert, update, delete on public.training_slots to authenticated;
grant select, insert, update, delete on public.training_bookings to authenticated;
grant all on public.training_slots to service_role;
grant all on public.training_bookings to service_role;

alter table public.training_slots enable row level security;
alter table public.training_bookings enable row level security;

drop policy if exists training_slots_select on public.training_slots;
create policy training_slots_select on public.training_slots
  for select to authenticated
  using (gym_id = public.current_gym_id());

drop policy if exists training_slots_staff_write on public.training_slots;
create policy training_slots_staff_write on public.training_slots
  for all to authenticated
  using (
    gym_id = public.current_gym_id()
    and (public.has_role('admin') or public.has_role('trainer'))
  )
  with check (
    gym_id = public.current_gym_id()
    and (public.has_role('admin') or public.has_role('trainer'))
  );

drop policy if exists training_bookings_staff_all on public.training_bookings;
create policy training_bookings_staff_all on public.training_bookings
  for all to authenticated
  using (
    gym_id = public.current_gym_id()
    and (public.has_role('admin') or public.has_role('trainer'))
  )
  with check (
    gym_id = public.current_gym_id()
    and (public.has_role('admin') or public.has_role('trainer'))
  );

drop policy if exists training_bookings_student_select on public.training_bookings;
create policy training_bookings_student_select on public.training_bookings
  for select to authenticated
  using (
    gym_id = public.current_gym_id()
    and public.has_role('student')
    and student_id = public.my_student_id()
  );

-- RPC atómico para reservar un turno en una fecha específica respetando cupos.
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
  v_is_staff boolean := public.has_role('admin') or public.has_role('trainer');
  v_student_id uuid := coalesce(case when v_is_staff then p_student_id else null end, public.my_student_id());
  v_slot record;
  v_booked_count integer;
  v_booking_id uuid;
begin
  if v_gym_id is null or v_student_id is null then
    raise exception 'La cuenta no está vinculada a un alumno activo' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.students s where s.id = v_student_id and s.gym_id = v_gym_id
  ) then
    raise exception 'El alumno no pertenece a esta sede' using errcode = '42501';
  end if;

  select id, gym_id, weekday, start_time, capacity, is_active
    into v_slot
    from public.training_slots
   where id = p_slot_id
     and gym_id = v_gym_id
   for update;

  if not found or not v_slot.is_active then
    raise exception 'El turno no está disponible' using errcode = 'P0002';
  end if;

  if extract(isodow from p_booking_date)::int <> v_slot.weekday then
    raise exception 'La fecha elegida no corresponde al día del turno' using errcode = '22023';
  end if;

  if (p_booking_date::timestamp + v_slot.start_time) < (now() at time zone 'America/Argentina/Buenos_Aires') then
    raise exception 'Este horario ya pasó' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.training_bookings
     where slot_id = p_slot_id
       and student_id = v_student_id
       and booking_date = p_booking_date
       and status in ('booked', 'attended')
  ) then
    raise exception 'Ya tenés una reserva activa en este turno' using errcode = '23505';
  end if;

  select count(*) into v_booked_count
    from public.training_bookings
   where slot_id = p_slot_id
     and booking_date = p_booking_date
     and status in ('booked', 'attended');

  if v_booked_count >= v_slot.capacity then
    raise exception 'El turno alcanzó el cupo máximo' using errcode = '23514';
  end if;

  insert into public.training_bookings (
    gym_id, slot_id, student_id, booking_date, status, booked_by, cancelled_at
  )
  values (
    v_gym_id, p_slot_id, v_student_id, p_booking_date, 'booked', auth.uid(), null
  )
  on conflict (slot_id, student_id, booking_date)
  do update set
    status = 'booked',
    booked_by = auth.uid(),
    cancelled_at = null,
    updated_at = now()
  returning id into v_booking_id;

  return v_booking_id;
end;
$$;

create or replace function public.cancel_training_booking(p_booking_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym_id uuid := public.current_gym_id();
  v_is_staff boolean := public.has_role('admin') or public.has_role('trainer');
  v_student_id uuid := public.my_student_id();
begin
  if v_gym_id is null then
    raise exception 'Sin gimnasio activo' using errcode = '42501';
  end if;

  update public.training_bookings
     set status = 'cancelled',
         cancelled_at = now(),
         updated_at = now()
   where id = p_booking_id
     and gym_id = v_gym_id
     and status = 'booked'
     and (v_is_staff or student_id = v_student_id);

  return p_booking_id;
end;
$$;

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
begin
  if v_gym_id is null or not (public.has_role('admin') or public.has_role('trainer')) then
    raise exception 'No tenés permiso para marcar asistencia' using errcode = '42501';
  end if;

  update public.training_bookings
     set status = case when p_attended then 'attended' else 'booked' end,
         updated_at = now()
   where id = p_booking_id
     and gym_id = v_gym_id
     and status in ('booked', 'attended');

  return p_booking_id;
end;
$$;

create or replace function public.training_slots_availability(
  p_from_date date,
  p_to_date date
)
returns table (slot_id uuid, booking_date date, reserved integer)
language sql
stable
security definer
set search_path = ''
as $$
  select tb.slot_id, tb.booking_date, count(*)::int as reserved
    from public.training_bookings tb
   where tb.gym_id = public.current_gym_id()
     and tb.booking_date between p_from_date and p_to_date
     and tb.status in ('booked', 'attended')
   group by tb.slot_id, tb.booking_date;
$$;

grant execute on function public.book_training_slot(uuid, date, uuid) to authenticated;
grant execute on function public.cancel_training_booking(uuid) to authenticated;
grant execute on function public.set_training_booking_attendance(uuid, boolean) to authenticated;
grant execute on function public.training_slots_availability(date, date) to authenticated;
