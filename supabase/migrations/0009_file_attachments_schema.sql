-- 0009_file_attachments_schema.sql
-- Documents, archives and audio can be attached to comments next to images and video.
-- (The enum value is added here and used by 0010: a new value cannot be used in the same transaction.)
alter type public.media_kind add value if not exists 'file';

alter table public.media add column if not exists file_name text;

insert into public.app_config (key, value) values
  ('max_file_bytes',         '26214400'),
  ('max_files_per_comment',  '2')
on conflict (key) do nothing;

-- Thread media bucket also accepts the allow-listed document/audio types.
do $$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  update storage.buckets
     set allowed_mime_types = array[
       'image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime',
       'application/pdf', 'application/zip',
       'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
       'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
       'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
       'application/vnd.openxmlformats-officedocument.presentationml.presentation',
       'text/plain', 'text/csv', 'audio/mpeg', 'audio/mp4', 'audio/wav']
   where id = 'thread-media';
end $$;
