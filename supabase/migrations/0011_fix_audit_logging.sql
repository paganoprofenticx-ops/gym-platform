-- 0011_fix_audit_logging.sql
-- `write_audit_log()` asumía que toda tabla auditada tenía columna `gym_id`,
-- pero `gyms` (usa `id`) y `profiles` (sin tenant propio) también tienen trigger.
-- Eso impedía insertar gimnasios y fallaba al actualizar perfiles.

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym_id uuid;
  v_action public.audit_action;
  v_entity_id text;
  v_headers jsonb;
  v_before jsonb := null;
  v_after jsonb := null;
  v_new jsonb := null;
  v_old jsonb := null;
begin
  -- No se puede auditar el DELETE de un gimnasio: la FK de audit_logs ya fue
  -- eliminada en cascada. Las operaciones de soporte con service_role tampoco
  -- generan ruido de auditoría (sí escriben eventos explícitos logSystemAudit).
  if (tg_table_name = 'gyms' and tg_op = 'DELETE')
     or current_user = 'service_role'
     or coalesce(auth.role(), '') = 'service_role' then
    return null;
  end if;

  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;

  v_action := case tg_op
    when 'INSERT' then 'insert'
    when 'DELETE' then 'delete'
    else 'update'
  end;

  if tg_table_name = 'gyms' then
    v_gym_id := coalesce((v_new ->> 'id')::uuid, (v_old ->> 'id')::uuid);
  elsif tg_table_name = 'profiles' then
    select gm.gym_id into v_gym_id
      from public.gym_members gm
     where gm.user_id = coalesce((v_new ->> 'id')::uuid, (v_old ->> 'id')::uuid)
     limit 1;
  else
    v_gym_id := coalesce((v_new ->> 'gym_id')::uuid, (v_old ->> 'gym_id')::uuid);
  end if;

  if v_gym_id is null then return null; end if;

  v_entity_id := coalesce(v_new ->> 'id', v_old ->> 'id');
  if v_old is not null then v_before := public.audit_payload(v_old); end if;
  if v_new is not null then v_after := public.audit_payload(v_new); end if;
  v_headers := nullif(current_setting('request.headers', true), '')::jsonb;

  insert into public.audit_logs (
    gym_id, actor_user_id, action, entity_type, entity_id,
    before_data, after_data, ip, user_agent
  ) values (
    v_gym_id,
    case
      when exists (
        select 1 from public.gym_members
        where gym_id = v_gym_id and user_id = auth.uid()
      ) then auth.uid()
      else null
    end,
    v_action,
    tg_table_name,
    v_entity_id,
    v_before,
    v_after,
    public.safe_inet(v_headers ->> 'x-forwarded-for'),
    v_headers ->> 'user-agent'
  );

  return null;
end;
$$;
