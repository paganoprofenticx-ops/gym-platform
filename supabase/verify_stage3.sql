-- Verificación rápida de estado de datos (solo lectura).
select 'gyms' as tabla, count(*) as filas from public.gyms
union all select 'profiles', count(*) from public.profiles
union all select 'gym_members', count(*) from public.gym_members
union all select 'students', count(*) from public.students
union all select 'trainers', count(*) from public.trainers
union all select 'exercise_categories', count(*) from public.exercise_categories
union all select 'exercises', count(*) from public.exercises
union all select 'routines', count(*) from public.routines
union all select 'audit_logs', count(*) from public.audit_logs
union all select 'notifications', count(*) from public.notifications;
