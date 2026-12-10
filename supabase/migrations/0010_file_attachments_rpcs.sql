-- 0010_file_attachments_rpcs.sql
-- Uses the 'file' media kind added in 0009: slot creation, comment limits and the thread read model.

drop function public.create_media_slot(text, public.media_kind, text, bigint, int, int, int, text);

create function public.create_media_slot(
  p_context text,
  p_kind public.media_kind,
  p_mime text,
  p_size bigint,
  p_width int default null,
  p_height int default null,
  p_duration_ms int default null,
  p_blurhash text default null,
  p_file_name text default null)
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
  if p_kind = 'file' and p_context <> 'thread' then raise exception 'invalid_context'; end if;

  v_ext := case p_mime
    when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp'
    when 'video/mp4' then 'mp4' when 'video/quicktime' then 'mov'
    when 'application/pdf' then 'pdf' when 'application/zip' then 'zip'
    when 'application/msword' then 'doc' when 'application/vnd.ms-excel' then 'xls'
    when 'application/vnd.ms-powerpoint' then 'ppt'
    when 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' then 'docx'
    when 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' then 'xlsx'
    when 'application/vnd.openxmlformats-officedocument.presentationml.presentation' then 'pptx'
    when 'text/plain' then 'txt' when 'text/csv' then 'csv'
    when 'audio/mpeg' then 'mp3' when 'audio/mp4' then 'm4a' when 'audio/wav' then 'wav' end;
  if v_ext is null
     or (p_kind = 'image' and p_mime not like 'image/%')
     or (p_kind = 'video' and p_mime not like 'video/%')
     or (p_kind = 'file' and (p_mime like 'image/%' or p_mime like 'video/%')) then
    raise exception 'invalid_mime';
  end if;

  v_max := case p_kind when 'image' then private.cfg_num('max_image_bytes', 10485760)
                       when 'file' then private.cfg_num('max_file_bytes', 26214400)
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
                            mime, size_bytes, width, height, duration_ms, file_name)
  values (v_id, v_uid, p_context, p_kind, v_path, v_thumb, left(p_blurhash, 100),
          p_mime, p_size, p_width, p_height, p_duration_ms,
          case when p_kind = 'file'
               then left(regexp_replace(coalesce(nullif(btrim(p_file_name), ''), 'file.' || v_ext), '[/\\[:cntrl:]]', '_', 'g'), 120) end);

  return query select v_id, private.media_bucket(p_context), v_path, v_thumb;
end $$;

revoke all on function public.create_media_slot(text, public.media_kind, text, bigint, int, int, int, text, text)
  from public, anon;
grant execute on function public.create_media_slot(text, public.media_kind, text, bigint, int, int, int, text, text)
  to authenticated;

create or replace function public.post_thread(
  p_id uuid, p_prompt_id uuid, p_parent_id uuid, p_content text, p_media_ids uuid[] default '{}')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_id      uuid := coalesce(p_id, gen_random_uuid());
  v_content text := btrim(coalesce(p_content, ''));
  v_media   uuid[] := coalesce(p_media_ids, '{}');
  v_owner   boolean := private.is_owner();
  v_author  uuid;
  v_found   boolean;
  v_total   int;
  v_images  int;
  v_videos  int;
  v_files   int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;

  -- Idempotent retries (client generates the id).
  select author_id, true into v_author, v_found from public.threads where id = v_id;
  if v_found then
    if v_author = v_uid then return v_id; end if;
    raise exception 'conflict';
  end if;

  if char_length(v_content) = 0 then raise exception 'empty_comment'; end if;

  if cardinality(v_media) > 0 then
    if not v_owner and not private.cfg_bool('allow_user_media', true) then raise exception 'media_disabled'; end if;
    select count(*), count(*) filter (where kind = 'image'), count(*) filter (where kind = 'video'),
           count(*) filter (where kind = 'file')
      into v_total, v_images, v_videos, v_files
      from public.media
     where id = any (v_media) and uploader_id = v_uid and context = 'thread'
       and status = 'ready' and thread_id is null;
    if v_total <> (select count(distinct x) from unnest(v_media) x) then raise exception 'invalid_media'; end if;
    if v_images > private.cfg_num('max_images_per_comment', 4)
       or v_videos > private.cfg_num('max_videos_per_comment', 1)
       or v_files  > private.cfg_num('max_files_per_comment', 2) then
      raise exception 'too_many_attachments';
    end if;
    if v_videos > 0 and not v_owner and not private.cfg_bool('allow_user_video', true) then
      raise exception 'video_disabled';
    end if;
  end if;

  insert into public.threads (id, prompt_id, parent_id, author_id, content)
  values (v_id, p_prompt_id, p_parent_id, v_uid, v_content);

  if cardinality(v_media) > 0 then
    update public.media m
       set thread_id = v_id, position = (x.ord - 1)::smallint
      from unnest(v_media) with ordinality as x (mid, ord)
     where m.id = x.mid;
  end if;
  return v_id;
end $$;

create or replace view public.thread_feed as
select
  t.id,
  t.prompt_id,
  t.parent_id,
  t.depth,
  case
    when t.deleted_at is not null then 'deleted'
    when t.is_hidden and not private.is_owner() then 'removed'
    else 'visible'
  end as state,
  t.is_hidden,
  case when t.deleted_at is null and (not t.is_hidden or private.is_owner()) then t.content end as content,
  t.stance_option,
  t.upvotes_count,
  t.created_at,
  t.edited_at,
  case
    when t.deleted_at is not null or (t.is_hidden and not private.is_owner()) then null
    when pr.id is null then 'Deleted user'
    when pr.is_anonymous then pr.anon_handle
    else pr.display_name
  end as author_label,
  case
    when t.deleted_at is null and (not t.is_hidden or private.is_owner())
         and pr.id is not null and not pr.is_anonymous then pr.avatar_url
  end as author_avatar,
  coalesce(pr.role = 'owner' and not pr.is_anonymous, false) as author_is_owner,
  (t.author_id is not null and t.author_id = auth.uid()) as is_mine,
  exists (select 1 from public.thread_upvotes u
           where u.thread_id = t.id and u.user_id = auth.uid()) as my_upvote,
  case when private.is_owner() then t.author_id end as author_id,
  case
    when t.deleted_at is null and (not t.is_hidden or private.is_owner()) then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'kind', m.kind, 'bucket', 'thread-media', 'path', m.storage_path,
        'thumb_path', m.thumb_path, 'width', m.width, 'height', m.height,
        'duration_ms', m.duration_ms, 'blurhash', m.blurhash,
        'name', m.file_name, 'mime', m.mime, 'size', m.size_bytes) order by m.position)
      from public.media m where m.thread_id = t.id and m.status = 'ready'
    ), '[]'::jsonb)
    else '[]'::jsonb
  end as media
from public.threads t
join public.prompts p on p.id = t.prompt_id
left join public.profiles pr on pr.id = t.author_id
where auth.uid() is not null
  and (p.status in ('published', 'archived') or private.is_owner());
