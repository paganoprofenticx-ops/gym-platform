-- 0015_memberships_payments.sql
-- Etapa 5: vínculo explícito plan↔pago, idempotencia de webhooks y activación
-- atómica de membresías a partir de pagos confirmados.

alter table public.payments add column if not exists plan_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'payments_gym_plan_fkey'
  ) then
    alter table public.payments
      add constraint payments_gym_plan_fkey
      foreign key (gym_id, plan_id) references public.membership_plans (gym_id, id)
      on delete set null;
  end if;
end $$;

create index if not exists payments_gym_plan_idx on public.payments (gym_id, plan_id);

-- Un reference externo de Mercado Pago solo puede corresponder a un pago.
create unique index if not exists payments_mp_external_reference_key
  on public.payments (external_reference)
  where provider = 'mercadopago' and external_reference is not null;

-- Confirma un pago y crea/renueva la membresía del alumno de forma atómica e
-- idempotente. Solo lo invoca un admin del gimnasio o el service_role
-- (webhook verificado de Mercado Pago). No existe confirmación simulada.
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

  -- Se reutiliza la membresía activa más reciente (renovación) o se crea una nueva.
  select * into v_membership
    from public.memberships
   where gym_id = v_payment.gym_id
     and student_id = v_payment.student_id
     and status = 'active'
     and end_date >= current_date
   order by end_date desc
   limit 1
   for update;

  if found then
    v_start := v_membership.end_date + 1;
    v_end := v_start + (v_plan.duration_days - 1);
    update public.memberships
       set end_date = v_end,
           updated_at = now()
     where id = v_membership.id
    returning id into v_membership_id;
  else
    -- Si el alumno tiene una membresía vencida previa del mismo plan, se
    -- renueva sobre esa fila para conservar el historial continuo.
    select * into v_membership
      from public.memberships
     where gym_id = v_payment.gym_id
       and student_id = v_payment.student_id
       and status = 'expired'
       and plan_id = v_plan.id
     order by end_date desc
     limit 1
     for update;

    if found then
      v_start := current_date;
      v_end := v_start + (v_plan.duration_days - 1);
      update public.memberships
         set start_date = v_start,
             end_date = v_end,
             status = 'active',
             cancelled_at = null,
             updated_at = now()
       where id = v_membership.id
      returning id into v_membership_id;
    else
      v_start := current_date;
      v_end := v_start + (v_plan.duration_days - 1);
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
         period_start = coalesce(period_start, v_start),
         period_end = coalesce(period_end, v_end),
         updated_at = now()
   where id = v_payment.id;

  return v_membership_id;
end;
$$;

revoke all on function public.apply_confirmed_payment(uuid) from public, anon, authenticated;
grant execute on function public.apply_confirmed_payment(uuid) to authenticated;
grant execute on function public.apply_confirmed_payment(uuid) to service_role;
