-- 0021_auth_context.sql
-- Contexto de autenticación en una sola RPC para reducir round-trips por request.
-- Mantiene la misma semántica que current_gym_id() + is_super_admin() + gym_members.

create or replace function public.auth_context()
returns table (gym_id uuid, role public.member_role)
language sql
stable
security definer
set search_path = ''
as $$
  with active_gym as (
    select uag.gym_id, gm.role
    from public.user_active_gym uag
    join public.gym_members gm
      on gm.gym_id = uag.gym_id
     and gm.user_id = uag.user_id
     and gm.status = 'active'
    where uag.user_id = auth.uid()
    limit 1
  )
  select
    ag.gym_id,
    case
      when exists (
        select 1
        from public.gym_members gm
        where gm.user_id = auth.uid()
          and gm.role = 'super_admin'
          and gm.status = 'active'
      ) then 'super_admin'::public.member_role
      else ag.role
    end as role
  from active_gym ag;
$$;

revoke all on function public.auth_context() from public;
grant execute on function public.auth_context() to authenticated;
