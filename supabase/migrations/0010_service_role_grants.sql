-- 0010_service_role_grants.sql
-- Las migraciones ejecutadas como `postgres` no heredan los default privileges de
-- `supabase_admin` para service_role (solo Dxtm). Sin este grant, el cliente
-- Service Role usado en servidor (invitaciones y auditoría) falla con
-- "permission denied for table". service_role tiene BYPASSRLS y nunca se expone
-- al cliente; RLS sigue protegiendo a anon/authenticated.

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public for role postgres
  grant all on tables to service_role;
alter default privileges in schema public for role postgres
  grant all on sequences to service_role;
