-- 0028_platform_billing.sql
-- Abono del gimnasio a la plataforma KINETIC: aviso de vencimiento, fecha de
-- pago y monto para los administradores, con historial de pagos confirmados.
-- El socio/alumno ya recibe su aviso de membresía; este registro cubre la
-- relación comercial gimnasio ↔ plataforma.

create table if not exists public.platform_subscriptions (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null unique references public.gyms(id) on delete cascade,
  plan_name text not null check (char_length(trim(plan_name)) between 1 and 80),
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'ARS' check (char_length(currency) = 3),
  billing_day integer not null default 5 check (billing_day between 1 and 28),
  period_start date not null,
  period_end date not null,
  status text not null default 'active' check (status in ('active', 'past_due', 'cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_subscriptions_period_valid check (period_end >= period_start)
);

comment on table public.platform_subscriptions is
  'Abono del gimnasio a la plataforma. period_end es la fecha de vencimiento del pago.';

create table if not exists public.platform_payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  subscription_id uuid references public.platform_subscriptions(id) on delete set null,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'ARS' check (char_length(currency) = 3),
  paid_at timestamptz not null default now(),
  period_start date not null,
  period_end date not null,
  method text not null default 'transfer'
    check (method in ('transfer', 'mercadopago', 'card', 'cash', 'other')),
  status text not null default 'confirmed'
    check (status in ('confirmed', 'pending', 'void', 'refunded')),
  external_reference text,
  notes text,
  recorded_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_payments_period_valid check (period_end >= period_start)
);

create index if not exists platform_payments_gym_paid_idx
  on public.platform_payments (gym_id, paid_at desc);

create unique index if not exists platform_payments_external_reference_key
  on public.platform_payments (gym_id, external_reference)
  where external_reference is not null and status = 'confirmed';

-- ---------------------------------------------------------------------------
-- Permisos y RLS: el admin del gimnasio sólo lee su propio abono e historial;
-- el super_admin (dueño de la plataforma) administra la facturación.
-- ---------------------------------------------------------------------------
revoke all on public.platform_subscriptions, public.platform_payments from anon, authenticated;
grant select on public.platform_subscriptions, public.platform_payments to authenticated;
grant all on public.platform_subscriptions, public.platform_payments to service_role;

alter table public.platform_subscriptions enable row level security;
alter table public.platform_payments enable row level security;

drop policy if exists platform_subscriptions_admin_select on public.platform_subscriptions;
create policy platform_subscriptions_admin_select on public.platform_subscriptions
  for select to authenticated
  using (gym_id = public.current_gym_id() and public.has_role('admin'));

drop policy if exists platform_subscriptions_super_admin_all on public.platform_subscriptions;
create policy platform_subscriptions_super_admin_all on public.platform_subscriptions
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists platform_payments_admin_select on public.platform_payments;
create policy platform_payments_admin_select on public.platform_payments
  for select to authenticated
  using (gym_id = public.current_gym_id() and public.has_role('admin'));

drop policy if exists platform_payments_super_admin_all on public.platform_payments;
create policy platform_payments_super_admin_all on public.platform_payments
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

create trigger set_updated_at_platform_subscriptions
  before update on public.platform_subscriptions
  for each row execute function public.set_updated_at();

create trigger set_updated_at_platform_payments
  before update on public.platform_payments
  for each row execute function public.set_updated_at();

create trigger audit_platform_subscriptions
  after insert or update or delete on public.platform_subscriptions
  for each row execute function public.write_audit_log();

create trigger audit_platform_payments
  after insert or update or delete on public.platform_payments
  for each row execute function public.write_audit_log();

-- ---------------------------------------------------------------------------
-- Confirma un pago del gimnasio a la plataforma y renueva la vigencia del abono
-- de forma atómica e idempotente (por external_reference).
-- ---------------------------------------------------------------------------
create or replace function public.apply_platform_payment(
  p_gym_id uuid,
  p_amount numeric,
  p_period_start date,
  p_period_end date,
  p_method text default 'transfer',
  p_notes text default null,
  p_external_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_service boolean := coalesce(auth.role(), '') = 'service_role';
  v_subscription public.platform_subscriptions%rowtype;
  v_existing_id uuid;
  v_payment_id uuid;
begin
  if not (v_is_service or public.is_super_admin()) then
    raise exception 'Solo la plataforma puede confirmar pagos de abono'
      using errcode = '42501';
  end if;

  if p_amount < 0 or p_period_end < p_period_start then
    raise exception 'Importe o período de abono inválido' using errcode = '23514';
  end if;

  if p_external_reference is not null then
    select id into v_existing_id
      from public.platform_payments
     where gym_id = p_gym_id
       and external_reference = p_external_reference
       and status = 'confirmed'
     limit 1;
    if found then
      return v_existing_id;
    end if;
  end if;

  select * into v_subscription
    from public.platform_subscriptions
   where gym_id = p_gym_id
     for update;

  if not found then
    raise exception 'El gimnasio no tiene un abono de plataforma configurado'
      using errcode = 'P0002';
  end if;

  insert into public.platform_payments (
    gym_id, subscription_id, amount, currency, paid_at,
    period_start, period_end, method, status, external_reference,
    notes, recorded_by
  ) values (
    p_gym_id, v_subscription.id, p_amount, v_subscription.currency, now(),
    p_period_start, p_period_end, p_method, 'confirmed', p_external_reference,
    nullif(trim(coalesce(p_notes, '')), ''), auth.uid()
  )
  returning id into v_payment_id;

  update public.platform_subscriptions
     set period_start = p_period_start,
         period_end = p_period_end,
         amount = p_amount,
         status = 'active',
         updated_at = now()
   where id = v_subscription.id;

  return v_payment_id;
end;
$$;

revoke all on function public.apply_platform_payment(uuid, numeric, date, date, text, text, text)
  from public, anon, authenticated;
grant execute on function public.apply_platform_payment(uuid, numeric, date, date, text, text, text)
  to authenticated, service_role;
