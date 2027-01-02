-- 0027_exercise_media_gif.sql
-- Permite GIF como demostración de ejercicios (mismo límite de 20 MB).

update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']
where id = 'exercise-media';
