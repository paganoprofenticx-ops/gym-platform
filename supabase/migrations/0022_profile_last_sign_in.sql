-- 0022_profile_last_sign_in.sql
-- Replica last_sign_in_at en public.profiles para evitar listUsers(perPage: 1000)
-- del Admin API en cada visita a /usuarios.

alter table public.profiles
  add column if not exists last_sign_in_at timestamptz;

create or replace function public.sync_profile_last_sign_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.last_sign_in_at is distinct from old.last_sign_in_at then
    update public.profiles
       set last_sign_in_at = new.last_sign_in_at
     where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_last_sign_in on auth.users;
create trigger on_auth_user_last_sign_in
  after update of last_sign_in_at on auth.users
  for each row
  execute function public.sync_profile_last_sign_in();

-- Backfill de cuentas existentes.
update public.profiles p
   set last_sign_in_at = u.last_sign_in_at
  from auth.users u
 where u.id = p.id
   and p.last_sign_in_at is distinct from u.last_sign_in_at;
