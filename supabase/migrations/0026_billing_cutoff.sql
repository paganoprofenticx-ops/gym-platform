-- 0026_billing_cutoff.sql
-- Corte mensual configurable por gimnasio (día 5 por defecto) y vigencia
-- hasta el día de corte inclusive. El alta después del corte se prorratea en
-- el formulario de cobro; la vigencia en BD siempre es autoritativa.

alter table public.gyms
  add column if not exists billing_cutoff_day integer not null default 5
  check (billing_cutoff_day between 1 and 28);

comment on column public.gyms.billing_cutoff_day is
  'Día del mes (1..28) en que vence y se renueva la cuota mensual de cada alumno.';

-- Día de corte del mes siguiente al de p_from. Se acota a 1..28 para que
-- exista también en febrero.
create or replace function public.next_cutoff_date(p_from date, p_cutoff_day integer default 5)
returns date
language sql
immutable
set search_path = ''
as $$
  select (date_trunc('month', p_from) + interval '1 month')::date
         + (least(28, greatest(1, p_cutoff_day)) - 1);
$$;

revoke all on function public.next_cutoff_date(date, integer) from public, anon, authenticated;
grant execute on function public.next_cutoff_date(date, integer) to authenticated, service_role;

-- Reemplaza apply_confirmed_payment (0017) para usar el corte mensual del
-- gimnasio en planes de 28–31 días y la duración completa en el resto.
create or replace function public.apply_confirmed_payment(p_payment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_service boolean := coalesce(auth.role(), '') = 'service_role';
  v_payment public.payments%rowtype;
  v_plan public.membership_plans%rowtype;
  v_membership public.memberships%rowtype;
  v_gym public.gyms%rowtype;
  v_cutoff_day integer := 5;
  v_monthly boolean;
  v_today date;
  v_start date;
  v_end date;
  v_membership_id uuid;
begin
  if not (v_is_service or public.has_role('admin')) then
    raise exception 'Solo un administrador puede confirmar pagos'
      using errcode = '42501';
  end if;

  select * into v_payment
    from public.payments
   where id = p_payment_id
     for update;

  if not found then
    raise exception 'No se encontró el pago' using errcode = 'P0002';
  end if;

  if v_payment.status not in ('pending', 'confirmed') then
    raise exception 'No se puede confirmar un pago anulado o reembolsado'
      using errcode = '23514';
  end if;

  if not v_is_service and v_payment.gym_id <> public.current_gym_id() then
    raise exception 'El pago pertenece a otro gimnasio' using errcode = '42501';
  end if;

  -- Idempotencia: un pago ya confirmado con membresía vinculada no se reaplica.
  if v_payment.status = 'confirmed' and v_payment.membership_id is not null then
    return v_payment.membership_id;
  end if;

  select * into v_plan
    from public.membership_plans
   where id = coalesce(v_payment.plan_id, (
       select m.plan_id
         from public.memberships m
        where m.id = v_payment.membership_id
          and m.gym_id = v_payment.gym_id
        limit 1
     ))
     and gym_id = v_payment.gym_id;

  if not found then
    raise exception 'El pago no tiene un plan válido del gimnasio'
      using errcode = '23503';
  end if;

  select * into v_gym
    from public.gyms
   where id = v_payment.gym_id;

  v_cutoff_day := coalesce(v_gym.billing_cutoff_day, 5);
  v_monthly := v_plan.duration_days between 28 and 31;
  -- Fecha local del gimnasio (no UTC) para que "hoy" coincida con el panel.
  v_today := (current_timestamp at time zone coalesce(nullif(v_gym.timezone, ''), 'America/Argentina/Buenos_Aires'))::date;

  -- Renovación sobre la membresía activa más reciente.
  select * into v_membership
    from public.memberships
   where gym_id = v_payment.gym_id
     and student_id = v_payment.student_id
     and status = 'active'
     and end_date >= v_today
   order by end_date desc
   limit 1
   for update;

  if found then
    v_start := v_membership.end_date + 1;
    v_end := case when v_monthly
      then public.next_cutoff_date(v_membership.end_date, v_cutoff_day)
      else v_start + (v_plan.duration_days - 1)
    end;
    update public.memberships
       set end_date = v_end,
           updated_at = now()
     where id = v_membership.id
    returning id into v_membership_id;
  else
    -- Si existe una membresía vencida previa del mismo plan, se reactiva esa
    -- fila para conservar el historial continuo.
    select * into v_membership
      from public.memberships
     where gym_id = v_payment.gym_id
       and student_id = v_payment.student_id
       and status = 'expired'
       and plan_id = v_plan.id
     order by end_date desc
     limit 1
     for update;

    v_start := v_today;
    v_end := case when v_monthly
      then public.next_cutoff_date(v_start, v_cutoff_day)
      else v_start + (v_plan.duration_days - 1)
    end;

    if found then
      update public.memberships
         set start_date = v_start,
             end_date = v_end,
             status = 'active',
             cancelled_at = null,
             updated_at = now()
       where id = v_membership.id
      returning id into v_membership_id;
    else
      insert into public.memberships (
        gym_id, student_id, plan_id, start_date, end_date, status, auto_renew
      ) values (
        v_payment.gym_id, v_payment.student_id, v_plan.id, v_start, v_end, 'active', false
      )
      returning id into v_membership_id;
    end if;
  end if;

  update public.payments
     set status = 'confirmed',
         membership_id = v_membership_id,
         period_start = v_start,
         period_end = v_end,
         updated_at = now()
   where id = v_payment.id;

  return v_membership_id;
end;
$$;

revoke all on function public.apply_confirmed_payment(uuid) from public, anon, authenticated;
grant execute on function public.apply_confirmed_payment(uuid) to authenticated, service_role;
