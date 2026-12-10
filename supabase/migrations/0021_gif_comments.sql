-- 0021_gif_comments.sql
-- Meme/GIF comments. The GIF itself is hosted by GIPHY; we store only a validated URL on the comment.
-- A comment may be GIF-only (empty text) or text + GIF.
alter table public.threads
  add column gif_url    text check (gif_url is null or (char_length(gif_url) <= 400 and gif_url ~ '^https://media[0-9]*\.giphy\.com/[A-Za-z0-9_./~%=+-]+$')),
  add column gif_width  int  check (gif_width  is null or gif_width  between 1 and 4000),
  add column gif_height int  check (gif_height is null or gif_height between 1 and 4000);

alter table public.threads drop constraint if exists threads_content_check;
alter table public.threads add constraint threads_content_check
  check (char_length(content) <= 2000 and (char_length(content) > 0 or gif_url is not null));

-- Same rules as post_thread (author, ban, idempotent retries); stance/vote rules come from the threads triggers.
create function public.post_thread_gif(
  p_id uuid, p_prompt_id uuid, p_parent_id uuid, p_content text, p_gif_url text, p_width int, p_height int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid := coalesce(p_id, gen_random_uuid());
  v_author uuid; v_found boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;
  select author_id, true into v_author, v_found from public.threads where id = v_id;
  if v_found then
    if v_author = v_uid then return v_id; end if;
    raise exception 'conflict';
  end if;
  if p_gif_url is null or p_gif_url !~ '^https://media[0-9]*\.giphy\.com/[A-Za-z0-9_./~%=+-]+$' then
    raise exception 'invalid_gif';
  end if;
  insert into public.threads (id, prompt_id, parent_id, author_id, content, gif_url, gif_width, gif_height)
  values (v_id, p_prompt_id, p_parent_id, v_uid, btrim(coalesce(p_content, '')), p_gif_url,
          least(greatest(coalesce(p_width, 200), 1), 4000), least(greatest(coalesce(p_height, 200), 1), 4000));
  return v_id;
end $$;
revoke all on function public.post_thread_gif(uuid, uuid, uuid, text, text, int, int) from public, anon;
grant execute on function public.post_thread_gif(uuid, uuid, uuid, text, text, int, int) to authenticated;

-- GIF API key delivered to the app (a client-side GIPHY key is public by design). Set it with:
--   update public.app_config set value = to_jsonb('YOUR_KEY'::text) where key = 'gif_api_key';
insert into public.app_config (key, value) values ('gif_api_key', '""') on conflict (key) do nothing;

-- Expose the GIF on the read model (appended columns only).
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
  , coalesce((select jsonb_object_agg(r.reaction, r.n)
              from (select reaction, count(*)::int as n from public.thread_reactions
                     where thread_id = t.id group by reaction) r), '{}'::jsonb) as reactions
  , (select tr.reaction from public.thread_reactions tr
      where tr.thread_id = t.id and tr.user_id = auth.uid()) as my_reaction
  , case when t.deleted_at is null and (not t.is_hidden or private.is_owner())
              and pr.id is not null and not pr.is_anonymous then pr.avatar_emoji end as author_emoji
  , case when t.deleted_at is null and (not t.is_hidden or private.is_owner())
              and pr.id is not null and not pr.is_anonymous then pr.avatar_color end as author_avatar_color
  , case when t.deleted_at is null and (not t.is_hidden or private.is_owner()) then t.gif_url end as gif_url
  , case when t.deleted_at is null and (not t.is_hidden or private.is_owner()) then t.gif_width end as gif_width
  , case when t.deleted_at is null and (not t.is_hidden or private.is_owner()) then t.gif_height end as gif_height
from public.threads t
join public.prompts p on p.id = t.prompt_id
left join public.profiles pr on pr.id = t.author_id
where auth.uid() is not null
  and (p.status in ('published', 'archived') or private.is_owner());
