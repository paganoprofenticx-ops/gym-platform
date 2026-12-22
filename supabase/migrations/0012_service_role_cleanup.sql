-- 0012_service_role_cleanup.sql
-- `prevent_last_admin_removal` bloqueaba también el borrado en cascada desde
-- `gyms` o `auth.users` (operaciones de soporte/teardown con Service Role).
-- El guard sigue activo para cualquier sesión autenticada; `service_role` solo
-- existe en el servidor y tiene BYPASSRLS por diseño.

create or replace function public.prevent_last_admin_removal()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- En cascadas de FK PostgreSQL puede cambiar `current_user`; el claim JWT
  -- `auth.role()` permanece estable durante toda la transacción de PostgREST.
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

  -- Un trigger BEFORE que devuelve NULL omite la operación; hay que devolver
  -- OLD/NEW para que el UPDATE/DELETE autorizado se aplique realmente.
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- El borrado en cascada de un gimnasio por service_role también elimina sus
-- audit_logs (retención de tenant); ninguna sesión de usuario puede mutarlos.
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
