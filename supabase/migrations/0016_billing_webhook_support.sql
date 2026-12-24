-- 0016_billing_webhook_support.sql
-- Soporte de trazabilidad del pago externo y permiso del service_role para
-- confirmar pagos verificados por webhook (sin habilitar la falsificación manual).

alter table public.payments add column if not exists provider_payment_id text;

create unique index if not exists payments_provider_payment_id_key
  on public.payments (provider_payment_id)
  where provider_payment_id is not null;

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

  if tg_op = 'UPDATE'
     and coalesce(auth.role(), '') <> 'service_role' then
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
