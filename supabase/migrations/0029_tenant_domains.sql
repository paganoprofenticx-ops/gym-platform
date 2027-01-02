-- 0029_tenant_domains.sql
-- Cada sesión de Auth puede quedar limitada a un gimnasio distinto sin
-- compartir el gimnasio activo entre subdominios del mismo usuario.

alter table public.gyms
  add column is_active boolean not null default true;

create table public.user_active_gym_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, session_id)
);

create index user_active_gym_sessions_gym_idx
  on public.user_active_gym_sessions (gym_id, user_id);

alter table public.user_active_gym_sessions enable row level security;
revoke all on public.user_active_gym_sessions from anon, authenticated;
grant all on public.user_active_gym_sessions to service_role;

create or replace function public.current_gym_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with session_binding as (
    select uas.gym_id
    from public.user_active_gym_sessions uas
    where uas.user_id = auth.uid()
      and uas.session_id::text = (auth.jwt() ->> 'session_id')
    limit 1
  )
  select case
    when exists (select 1 from session_binding) then (
      select sb.gym_id
      from session_binding sb
      join public.gym_members gm
        on gm.gym_id = sb.gym_id
       and gm.user_id = auth.uid()
       and gm.status = 'active'
      join public.gyms g
        on g.id = sb.gym_id
       and g.is_active
    )
    else (
      select uag.gym_id
      from public.user_active_gym uag
      join public.gym_members gm
        on gm.gym_id = uag.gym_id
       and gm.user_id = uag.user_id
       and gm.status = 'active'
      join public.gyms g
        on g.id = uag.gym_id
       and g.is_active
      where uag.user_id = auth.uid()
    )
  end;
$$;

create or replace function public.auth_context()
returns table (gym_id uuid, role public.member_role)
language sql
stable
security definer
set search_path = ''
as $$
  with selected_gym as (
    select public.current_gym_id() as gym_id
    where public.current_gym_id() is not null
    union all
    select uag.gym_id
    from public.user_active_gym uag
    join public.gym_members gm
      on gm.gym_id = uag.gym_id
     and gm.user_id = uag.user_id
     and gm.status = 'active'
    where uag.user_id = auth.uid()
      and exists (
        select 1
        from public.gym_members sa
        where sa.user_id = auth.uid()
          and sa.role = 'super_admin'
          and sa.status = 'active'
      )
      and public.current_gym_id() is null
    limit 1
  )
  select
    g.id as gym_id,
    case
      when exists (
        select 1
        from public.gym_members sa
        where sa.user_id = auth.uid()
          and sa.role = 'super_admin'
          and sa.status = 'active'
      ) then 'super_admin'::public.member_role
      else gm.role
    end as role
  from selected_gym selected
  join public.gyms g
    on g.id = selected.gym_id
  join public.gym_members gm
    on gm.gym_id = g.id
   and gm.user_id = auth.uid()
   and gm.status = 'active'
  where (g.is_active or exists (
    select 1
    from public.gym_members sa
    where sa.user_id = auth.uid()
      and sa.role = 'super_admin'
      and sa.status = 'active'
  ))
  limit 1;
$$;

revoke all on function public.auth_context() from public;
grant execute on function public.auth_context() to authenticated;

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

  if not exists (
    select 1 from public.gyms where id = p_gym_id and is_active
  ) then
    raise exception 'El gimnasio no existe o está desactivado' using errcode = '42501';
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
