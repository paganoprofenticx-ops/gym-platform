-- 0001_schema.sql
-- Modelo relacional multi-tenant. Toda tabla de negocio contiene gym_id.
-- Las FK compuestas (gym_id, entity_id) impiden referencias entre gimnasios
-- incluso si una política RLS estuviera mal configurada.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- ENUMs
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.member_role as enum ('admin', 'trainer', 'student');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.entity_status as enum ('active', 'inactive', 'suspended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.membership_status as enum ('active', 'expired', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_method as enum ('cash', 'transfer', 'mercadopago', 'card', 'other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_status as enum ('pending', 'confirmed', 'void', 'refunded');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.exercise_type as enum ('strength', 'cardio', 'mobility', 'bodyweight', 'functional');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.difficulty_level as enum ('beginner', 'intermediate', 'advanced');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.media_type as enum ('image', 'video');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.routine_split_type as enum (
    'by_days', 'by_muscle_groups', 'full_body', 'push_pull_legs', 'custom'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.routine_status as enum ('draft', 'published', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.execution_type as enum ('normal', 'superset', 'drop_set', 'timed', 'circuit');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.workout_status as enum ('in_progress', 'completed', 'abandoned');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.notification_type as enum (
    'routine_assigned', 'routine_updated', 'membership_expiring',
    'membership_expired', 'workout_reminder', 'gym_announcement'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.audit_action as enum (
    'insert', 'update', 'delete', 'publish', 'confirm_payment',
    'role_change', 'sync', 'settings_change', 'login', 'logout', 'invite'
  );
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Identidad y tenants
-- ---------------------------------------------------------------------------
create table public.gyms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (char_length(trim(name)) > 0),
  timezone text not null default 'America/Argentina/Buenos_Aires',
  currency char(3) not null default 'ARS',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Espejo de auth.users. NO contiene rol ni gimnasio.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.gym_members (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null,
  status public.entity_status not null default 'active',
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, user_id),
  unique (id, gym_id)
);

-- Gimnasio activo por usuario; escrito únicamente por select_active_gym().
create table public.user_active_gym (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  gym_id uuid not null,
  updated_at timestamptz not null default now(),
  foreign key (gym_id, user_id) references public.gym_members (gym_id, user_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Personas del gimnasio
-- ---------------------------------------------------------------------------
create table public.trainers (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  user_id uuid,
  first_name text not null check (char_length(trim(first_name)) > 0),
  last_name text not null check (char_length(trim(last_name)) > 0),
  dni text,
  phone text,
  email text,
  specialties text[] not null default '{}',
  bio text,
  status public.entity_status not null default 'active',
  avatar_path text,
  hired_at date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, gym_id),
  unique (gym_id, user_id),
  unique (gym_id, dni),
  foreign key (gym_id, user_id) references public.gym_members (gym_id, user_id) on delete set null (user_id)
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  user_id uuid,
  trainer_id uuid,
  first_name text not null check (char_length(trim(first_name)) > 0),
  last_name text not null check (char_length(trim(last_name)) > 0),
  dni text not null,
  birth_date date,
  phone text,
  email text,
  address text,
  joined_at date not null default current_date,
  status public.entity_status not null default 'active',
  notes text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, gym_id),
  unique (gym_id, user_id),
  unique (gym_id, dni),
  foreign key (gym_id, user_id) references public.gym_members (gym_id, user_id) on delete set null (user_id),
  foreign key (gym_id, trainer_id) references public.trainers (gym_id, id) on delete set null
);

-- ---------------------------------------------------------------------------
-- Membresías y pagos
-- ---------------------------------------------------------------------------
create table public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  description text,
  price numeric(12,2) not null check (price >= 0),
  currency char(3) not null default 'ARS',
  duration_days integer not null check (duration_days > 0),
  training_frequency integer check (training_frequency > 0),
  benefits text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, gym_id),
  unique (gym_id, name)
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  student_id uuid not null,
  plan_id uuid not null,
  start_date date not null,
  end_date date not null,
  status public.membership_status not null default 'active',
  auto_renew boolean not null default false,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  unique (id, gym_id),
  foreign key (gym_id, student_id) references public.students (gym_id, id) on delete cascade,
  foreign key (gym_id, plan_id) references public.membership_plans (gym_id, id) on delete restrict
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  student_id uuid not null,
  membership_id uuid,
  amount numeric(12,2) not null check (amount >= 0),
  currency char(3) not null default 'ARS',
  paid_at timestamptz not null default now(),
  method public.payment_method not null,
  period_start date,
  period_end date,
  status public.payment_status not null default 'pending',
  notes text,
  recorded_by uuid,
  provider text,
  external_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end is null or period_start is null or period_end >= period_start),
  -- Un pago confirmado debe tener origen verificable: alta manual por admin o webhook real.
  check (
    status <> 'confirmed'
    or recorded_by is not null
    or (provider is not null and external_reference is not null)
  ),
  foreign key (gym_id, student_id) references public.students (gym_id, id) on delete cascade,
  foreign key (gym_id, membership_id) references public.memberships (gym_id, id) on delete set null,
  foreign key (gym_id, recorded_by) references public.gym_members (gym_id, user_id) on delete set null
);

-- ---------------------------------------------------------------------------
-- Biblioteca de ejercicios
-- ---------------------------------------------------------------------------
create table public.exercise_categories (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid references public.gyms (id) on delete cascade, -- NULL = categoría base del sistema
  name text not null check (char_length(trim(name)) > 0),
  slug text not null,
  icon text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (gym_id, name),
  unique (gym_id, slug)
);

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  category_id uuid references public.exercise_categories (id) on delete set null,
  name text not null check (char_length(trim(name)) > 0),
  description text,
  primary_muscle text not null,
  secondary_muscles text[] not null default '{}',
  exercise_type public.exercise_type not null default 'strength',
  equipment text[] not null default '{}',
  media_path text,
  media_type public.media_type,
  technical_cues text,
  difficulty public.difficulty_level not null default 'beginner',
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (media_path is null or media_type is not null),
  unique (id, gym_id),
  foreign key (gym_id, created_by) references public.gym_members (gym_id, user_id) on delete set null
);

-- ---------------------------------------------------------------------------
-- Rutinas
-- ---------------------------------------------------------------------------
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  student_id uuid, -- NULL cuando es plantilla reutilizable
  trainer_id uuid not null,
  name text not null check (char_length(trim(name)) > 0),
  goal text,
  split_type public.routine_split_type not null default 'by_days',
  start_date date,
  end_date date,
  status public.routine_status not null default 'draft',
  is_template boolean not null default false,
  notes text,
  version integer not null default 1 check (version > 0),
  published_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date),
  check (not is_template or student_id is null),
  unique (id, gym_id),
  foreign key (gym_id, student_id) references public.students (gym_id, id) on delete cascade,
  foreign key (gym_id, trainer_id) references public.trainers (gym_id, id) on delete restrict,
  foreign key (gym_id, created_by) references public.gym_members (gym_id, user_id) on delete set null
);

create table public.routine_days (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  routine_id uuid not null,
  name text not null,
  day_order integer not null check (day_order > 0),
  weekday smallint check (weekday between 1 and 7), -- 1=lunes .. 7=domingo (ISO)
  muscle_focus text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (routine_id, day_order),
  unique (id, gym_id),
  foreign key (gym_id, routine_id) references public.routines (gym_id, id) on delete cascade
);

create table public.routine_exercises (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  routine_day_id uuid not null,
  exercise_id uuid not null,
  position integer not null check (position > 0),
  sets integer not null check (sets > 0),
  reps_target text, -- admite "10", "8-12", "30s"
  weight_target numeric(8,2) check (weight_target is null or weight_target >= 0),
  rest_seconds integer not null default 90 check (rest_seconds >= 0),
  execution_type public.execution_type not null default 'normal',
  superset_group uuid,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (routine_day_id, position),
  unique (id, gym_id),
  foreign key (gym_id, routine_day_id) references public.routine_days (gym_id, id) on delete cascade,
  foreign key (gym_id, exercise_id) references public.exercises (gym_id, id) on delete restrict
);

-- ---------------------------------------------------------------------------
-- Entrenamientos y mediciones
-- ---------------------------------------------------------------------------
create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  student_id uuid not null,
  routine_id uuid,
  routine_version integer,
  status public.workout_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  notes text,
  client_uuid uuid not null, -- idempotencia offline
  device_id text,
  version integer not null default 1 check (version > 0),
  base_version integer not null default 0 check (base_version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (finished_at is null or finished_at >= started_at),
  unique (gym_id, client_uuid),
  unique (id, gym_id),
  foreign key (gym_id, student_id) references public.students (gym_id, id) on delete cascade,
  foreign key (gym_id, routine_id) references public.routines (gym_id, id) on delete set null
);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  session_id uuid not null,
  routine_exercise_id uuid,
  exercise_id uuid not null,
  position integer not null check (position > 0),
  notes text,
  created_at timestamptz not null default now(),
  unique (session_id, position),
  unique (id, gym_id),
  foreign key (gym_id, session_id) references public.workout_sessions (gym_id, id) on delete cascade,
  foreign key (gym_id, routine_exercise_id) references public.routine_exercises (gym_id, id) on delete set null,
  foreign key (gym_id, exercise_id) references public.exercises (gym_id, id) on delete restrict
);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  workout_exercise_id uuid not null,
  set_number integer not null check (set_number > 0),
  reps_done integer check (reps_done is null or reps_done >= 0),
  weight numeric(8,2) check (weight is null or weight >= 0),
  rpe smallint check (rpe between 1 and 10),
  rest_seconds integer check (rest_seconds is null or rest_seconds >= 0),
  completed boolean not null default false,
  completed_at timestamptz,
  client_id uuid not null, -- UUID generado en el dispositivo: merge sin duplicados
  updated_at_client timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workout_exercise_id, client_id),
  unique (workout_exercise_id, set_number),
  foreign key (gym_id, workout_exercise_id) references public.workout_exercises (gym_id, id) on delete cascade
);

create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  student_id uuid not null,
  measured_at date not null default current_date,
  weight numeric(6,2) check (weight is null or weight > 0),
  height_cm numeric(6,2) check (height_cm is null or height_cm > 0),
  body_fat_pct numeric(5,2) check (body_fat_pct is null or body_fat_pct between 0 and 100),
  waist_cm numeric(6,2) check (waist_cm is null or waist_cm > 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (gym_id, student_id) references public.students (gym_id, id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Notificaciones, sincronización y auditoría
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  user_id uuid not null,
  type public.notification_type not null,
  title text not null,
  body text,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (gym_id, user_id) references public.gym_members (gym_id, user_id) on delete cascade
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  user_id uuid not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  foreign key (gym_id, user_id) references public.gym_members (gym_id, user_id) on delete cascade
);

create table public.sync_conflicts (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  session_id uuid not null,
  client_id uuid not null,
  server_snapshot jsonb not null,
  client_payload jsonb not null,
  resolved_at timestamptz,
  resolution text,
  created_at timestamptz not null default now(),
  foreign key (gym_id, session_id) references public.workout_sessions (gym_id, id) on delete cascade
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  actor_user_id uuid,
  action public.audit_action not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  ip inet,
  user_agent text,
  created_at timestamptz not null default now(),
  foreign key (gym_id, actor_user_id) references public.gym_members (gym_id, user_id) on delete set null
);

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now(),
  unique (provider, event_id)
);
