-- 0006_media_storage.sql
-- Media slots, storage buckets and storage policies.
--
-- Upload protocol: create_media_slot() -> upload bytes to the returned path -> call the
-- `media-finalize` edge function (verifies size + magic bytes, flips status to 'ready') -> attach via
-- post_thread / owner_create_prompts / set_prompt_media. Object paths never contain a user id, so
-- URLs do not reveal who posted an anonymous comment.

create function private.media_bucket(p_context text)
returns text language sql immutable as $$
  select case p_context when 'thread' then 'thread-media' else 'prompt-media' end
$$;

-- Can the caller upload an object at (bucket, name)? Only to a slot they own that is still pending.
create function private.can_upload_media(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_active_user() and exists (
    select 1 from public.media m
     where (m.storage_path = p_name or m.thumb_path = p_name)
       and m.uploader_id = auth.uid()
       and m.status = 'pending'
       and private.media_bucket(m.context) = p_bucket)
$$;

-- Can the caller read the object? Owner: always. Uploader: own files. Members: ready media attached to
-- a visible (not hidden/deleted) thread or a published prompt.
create function private.can_read_media(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    private.is_owner()
    or exists (
      select 1 from public.media m
       where (m.storage_path = p_name or m.thumb_path = p_name)
         and private.media_bucket(m.context) = p_bucket
         and (
           m.uploader_id = auth.uid()
           or (m.status = 'ready' and m.thread_id is not null and exists (
                 select 1 from public.threads t join public.prompts p on p.id = t.prompt_id
                  where t.id = m.thread_id and not t.is_hidden and t.deleted_at is null
                    and p.status in ('published', 'archived')))
           or (m.status = 'ready' and m.prompt_id is not null and exists (
                 select 1 from public.prompts p
                  where p.id = m.prompt_id and p.status in ('published', 'archived')))
         )))
$$;

grant execute on function private.media_bucket(text) to authenticated, service_role;
grant execute on function private.can_upload_media(text, text) to authenticated, service_role;
grant execute on function private.can_read_media(text, text) to authenticated, service_role;

create function public.create_media_slot(
  p_context text,
  p_kind public.media_kind,
  p_mime text,
  p_size bigint,
  p_width int default null,
  p_height int default null,
  p_duration_ms int default null,
  p_blurhash text default null)
returns table (id uuid, bucket text, path text, thumb_path text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_uid     uuid := auth.uid();
  v_owner   boolean := private.is_owner();
  v_id      uuid := gen_random_uuid();
  v_ext     text;
  v_max     numeric;
  v_path    text;
  v_thumb   text;
  v_pending int;
  v_recent  int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;
  if p_context not in ('thread', 'prompt') then raise exception 'invalid_context'; end if;
  if p_context = 'prompt' and not v_owner then raise exception 'forbidden'; end if;
  if p_context = 'thread' and not v_owner then
    if not private.cfg_bool('allow_user_media', true) then raise exception 'media_disabled'; end if;
    if p_kind = 'video' and not private.cfg_bool('allow_user_video', true) then raise exception 'video_disabled'; end if;
  end if;

  v_ext := case p_mime
    when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp'
    when 'video/mp4' then 'mp4' when 'video/quicktime' then 'mov' end;
  if v_ext is null
     or (p_kind = 'image' and p_mime not like 'image/%')
     or (p_kind = 'video' and p_mime not like 'video/%') then
    raise exception 'invalid_mime';
  end if;

  v_max := case p_kind when 'image' then private.cfg_num('max_image_bytes', 10485760)
                       else private.cfg_num('max_video_bytes', 52428800) end;
  if p_size is null or p_size <= 0 or p_size > v_max then raise exception 'file_too_large'; end if;

  if p_kind = 'video' and (p_duration_ms is null or p_duration_ms <= 0
       or p_duration_ms > private.cfg_num('max_video_seconds', 60) * 1000) then
    raise exception 'video_too_long';
  end if;

  select count(*) filter (where status = 'pending' and created_at > now() - interval '1 hour'),
         count(*) filter (where created_at > now() - interval '1 hour')
    into v_pending, v_recent
    from public.media where uploader_id = v_uid;
  if v_pending >= 10 then raise exception 'too_many_pending'; end if;
  if v_recent >= 60 then raise exception 'rate_limited'; end if;

  v_path  := p_context || '/' || v_id::text || '.' || v_ext;
  v_thumb := case when p_kind = 'video' then p_context || '/' || v_id::text || '_thumb.jpg' end;

  insert into public.media (id, uploader_id, context, kind, storage_path, thumb_path, blurhash,
                            mime, size_bytes, width, height, duration_ms)
  values (v_id, v_uid, p_context, p_kind, v_path, v_thumb, left(p_blurhash, 100),
          p_mime, p_size, p_width, p_height, p_duration_ms);

  return query select v_id, private.media_bucket(p_context), v_path, v_thumb;
end $$;

revoke all on function public.create_media_slot(text, public.media_kind, text, bigint, int, int, int, text)
  from public, anon;
grant execute on function public.create_media_slot(text, public.media_kind, text, bigint, int, int, int, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Buckets + storage policies (skipped when the storage schema is absent, e.g. plain Postgres in CI)
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'storage schema not found; skipping bucket/policy setup';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values
    ('prompt-media', 'prompt-media', true,  52428800,
      array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']),
    ('thread-media', 'thread-media', false, 52428800,
      array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'])
  on conflict (id) do update
    set public = excluded.public,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  execute $p$
    create policy media_upload on storage.objects for insert to authenticated
    with check (bucket_id in ('thread-media', 'prompt-media') and private.can_upload_media(bucket_id, name))
  $p$;
  execute $p$
    create policy media_read on storage.objects for select to authenticated
    using (bucket_id in ('thread-media', 'prompt-media') and private.can_read_media(bucket_id, name))
  $p$;
end $$;
