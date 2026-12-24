-- 0018_attendance_and_isolation.sql
-- 1) Registro de asistencias (check-in por pase QR dinámico cada 20s o manual).
-- 2) Refuerzo de aislamiento: un administrador de sede solo ve y gestiona
--    usuarios de su propia sede (sin exponer cuentas super_admin globales).

create table if not exists public.attendance_logs (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  scanned_by uuid references auth.users(id) on delete set null,
  method text not null default 'qr' check (method in ('qr', 'manual')),
  status text not null default 'granted' check (status in ('granted', 'warning')),
  membership_status text,
  checked_in_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists attendance_logs_gym_checked_idx
  on public.attendance_logs (gym_id, checked_in_at desc);

create index if not exists attendance_logs_student_checked_idx
  on public.attendance_logs (gym_id, student_id, checked_in_at desc);

grant select, insert on public.attendance_logs to authenticated;
grant all on public.attendance_logs to service_role;

alter table public.attendance_logs enable row level security;

drop policy if exists attendance_staff_select on public.attendance_logs;
create policy attendance_staff_select on public.attendance_logs
  for select to authenticated
  using (
    gym_id = public.current_gym_id()
    and (public.has_role('admin') or public.has_role('trainer'))
  );

drop policy if exists attendance_staff_insert on public.attendance_logs;
create policy attendance_staff_insert on public.attendance_logs
  for insert to authenticated
  with check (
    gym_id = public.current_gym_id()
    and (public.has_role('admin') or public.has_role('trainer'))
  );

drop policy if exists attendance_student_select_own on public.attendance_logs;
create policy attendance_student_select_own on public.attendance_logs
  for select to authenticated
  using (
    gym_id = public.current_gym_id()
    and public.has_role('student')
    and student_id = public.my_student_id()
  );

-- ---------------------------------------------------------------------------
-- Refuerzo de aislamiento en gym_members y profiles
-- ---------------------------------------------------------------------------
drop policy if exists gym_members_select on public.gym_members;
create policy gym_members_select on public.gym_members
  for select to authenticated
  using (
    gym_id = public.current_gym_id()
    and (
      user_id = auth.uid()
      or public.is_super_admin()
      or (public.has_role('admin') and role <> 'super_admin')
    )
  );

drop policy if exists gym_members_admin_write on public.gym_members;
create policy gym_members_admin_write on public.gym_members
  for all to authenticated
  using (
    gym_id = public.current_gym_id()
    and (
      public.is_super_admin()
      or (public.has_role('admin') and role <> 'super_admin')
    )
  )
  with check (
    gym_id = public.current_gym_id()
    and (
      public.is_super_admin()
      or (public.has_role('admin') and role <> 'super_admin')
    )
  );
