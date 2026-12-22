-- 0007_routines_trainer_nullable.sql
-- Un administrador puede crear rutinas o plantillas sin entrenador asignado.
-- Las policies de entrenador exigen trainer_id = my_trainer_id(), por lo que
-- estas rutinas quedan visibles y editables solo para administradores.

alter table public.routines alter column trainer_id drop not null;
