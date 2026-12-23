-- 0013_super_admin.sql
-- Rol de plataforma `super_admin`: hereda todos los permisos de `admin` dentro
-- del gimnasio activo y además puede administrar gimnasios, auditar cualquier
-- tenant y alternar su gimnasio activo sin pertenecer previamente a él.
-- Los permisos de negocio siguen limitados por `gym_id = current_gym_id()`.

do $$ begin
  alter type public.member_role add value if not exists 'super_admin';
exception when duplicate_object then null; end $$;

-- Indica si el usuario tiene una membresía activa como super_admin en CUALQUIER gimnasio.
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.gym_members gm
    where gm.user_id = auth.uid()
      and gm.role = 'super_admin'
      and gm.status = 'active'
  );
$$;

-- Un super_admin también satisface has_role('admin') en su gimnasio activo.
create or replace function public.has_role(p_role public.member_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.gym_members gm
    where gm.user_id = auth.uid()
      and gm.gym_id = public.current_gym_id()
      and gm.role = p_role
      and gm.status = 'active'
  ) or (p_role = 'admin' and public.is_super_admin());
$$;

-- Un super_admin puede activar cualquier gimnasio; se le crea/activa una
-- membresía admin local para preservar la FK compuesta de user_active_gym.
create or replace function public.select_active_gym(p_gym_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_super boolean := public.is_super_admin();
begin
  if not v_super and not exists (
    select 1 from public.gym_members
    where gym_id = p_gym_id
      and user_id = auth.uid()
      and status = 'active'
  ) then
    raise exception 'No pertenecés al gimnasio solicitado' using errcode = '42501';
  end if;

  if not exists (select 1 from public.gyms where id = p_gym_id) then
    raise exception 'El gimnasio solicitado no existe' using errcode = '42501';
  end if;

  if v_super then
    insert into public.gym_members (gym_id, user_id, role, status)
    values (p_gym_id, auth.uid(), 'admin', 'active')
    on conflict (gym_id, user_id) do nothing;

    update public.gym_members
       set status = 'active'
     where gym_id = p_gym_id
       and user_id = auth.uid()
       and status <> 'active';
  end if;

  insert into public.user_active_gym (user_id, gym_id, updated_at)
  values (auth.uid(), p_gym_id, now())
  on conflict (user_id) do update set gym_id = excluded.gym_id, updated_at = now();

  return p_gym_id;
end;
$$;

-- El guard de último administrador también cubre a los super_admin.
create or replace function public.prevent_last_admin_removal()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'service_role' or coalesce(auth.role(), '') = 'service_role' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.role in ('admin', 'super_admin') and old.status = 'active' and (
      select count(*) from public.gym_members gm
      where gm.gym_id = old.gym_id and gm.role in ('admin', 'super_admin') and gm.status = 'active'
    ) <= 1 then
      raise exception 'No se puede eliminar el último administrador del gimnasio'
        using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' then
    if old.role in ('admin', 'super_admin') and old.status = 'active'
       and (new.role not in ('admin', 'super_admin') or new.status <> 'active')
       and (
         select count(*) from public.gym_members gm
         where gm.gym_id = old.gym_id and gm.role in ('admin', 'super_admin') and gm.status = 'active'
       ) <= 1 then
      raise exception 'No se puede desactivar el último administrador del gimnasio'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Políticas de plataforma (solo super_admin)
-- ---------------------------------------------------------------------------
drop policy if exists gyms_super_admin_all on public.gyms;
create policy gyms_super_admin_all on public.gyms for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists gym_members_super_admin_all on public.gym_members;
create policy gym_members_super_admin_all on public.gym_members for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists profiles_super_admin_select on public.profiles;
create policy profiles_super_admin_select on public.profiles for select to authenticated
  using (public.is_super_admin());

drop policy if exists audit_logs_super_admin_select on public.audit_logs;
create policy audit_logs_super_admin_select on public.audit_logs for select to authenticated
  using (public.is_super_admin());
