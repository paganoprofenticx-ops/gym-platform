-- 0025_legal_compliance.sql
-- Cumplimiento legal (Ley 25.326 / 27.699, Ley 24.240, GDPR cuando aplica) e
-- ISO 9001:2015 (control de registros y trazabilidad de requisitos del cliente):
-- - legal_consents: prueba verificable de aceptación expresa de los documentos
--   legales versionados (incluye datos sensibles de salud/condición física).
-- - data_subject_requests: registro de solicitudes ARCO / portabilidad / revocación
--   con seguimiento de estado y plazo de respuesta (10 días hábiles AAIP).
-- No se almacena IP en los consentimientos (minimización de datos personales).
-- Las operaciones se registran además en `audit_logs` desde los Server Actions.

create table if not exists public.legal_consents (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  document_slug text not null check (char_length(document_slug) between 1 and 64),
  document_version text not null check (char_length(document_version) between 1 and 32),
  accepted_at timestamptz not null default now(),
  user_agent text check (char_length(user_agent) <= 256),
  unique (gym_id, user_id, document_slug, document_version)
);

create index if not exists legal_consents_user_gym_idx
  on public.legal_consents (user_id, gym_id, document_slug);

create table if not exists public.data_subject_requests (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  request_type text not null check (
    request_type in ('access', 'rectification', 'deletion', 'portability', 'objection', 'consent_revocation')
  ),
  details text not null default '' check (char_length(details) <= 2000),
  status text not null default 'pending' check (
    status in ('pending', 'in_progress', 'completed', 'rejected')
  ),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution_note text check (char_length(resolution_note) <= 2000)
);

create index if not exists data_subject_requests_gym_status_idx
  on public.data_subject_requests (gym_id, status, created_at desc);

create index if not exists data_subject_requests_user_idx
  on public.data_subject_requests (user_id, gym_id, created_at desc);

alter table public.legal_consents enable row level security;
alter table public.data_subject_requests enable row level security;

grant select, insert on public.legal_consents to authenticated;
grant select, insert, update on public.data_subject_requests to authenticated;

-- Cada usuario ve y registra únicamente sus propios consentimientos del gimnasio activo.
drop policy if exists legal_consents_select_own on public.legal_consents;
create policy legal_consents_select_own on public.legal_consents for select to authenticated
  using (user_id = auth.uid() and gym_id = public.current_gym_id());

drop policy if exists legal_consents_insert_own on public.legal_consents;
create policy legal_consents_insert_own on public.legal_consents for insert to authenticated
  with check (user_id = auth.uid() and gym_id = public.current_gym_id());

-- El admin puede auditar los consentimientos de su gimnasio (evidencia ISO 9001).
drop policy if exists legal_consents_admin_select on public.legal_consents;
create policy legal_consents_admin_select on public.legal_consents for select to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id());

drop policy if exists data_subject_requests_select_own_or_admin on public.data_subject_requests;
create policy data_subject_requests_select_own_or_admin on public.data_subject_requests
  for select to authenticated
  using (
    (user_id = auth.uid() and gym_id = public.current_gym_id())
    or (public.has_role('admin') and gym_id = public.current_gym_id())
  );

drop policy if exists data_subject_requests_insert_own on public.data_subject_requests;
create policy data_subject_requests_insert_own on public.data_subject_requests
  for insert to authenticated
  with check (user_id = auth.uid() and gym_id = public.current_gym_id());

drop policy if exists data_subject_requests_admin_update on public.data_subject_requests;
create policy data_subject_requests_admin_update on public.data_subject_requests
  for update to authenticated
  using (public.has_role('admin') and gym_id = public.current_gym_id())
  with check (public.has_role('admin') and gym_id = public.current_gym_id());
