-- 0012_reactions.sql
-- Emoji reactions on comments (one per member per comment), shown next to the existing upvote.
-- 'dislike' is the thumbs-down; upvotes stay in thread_upvotes and keep driving ranking/insights.
create table public.thread_reactions (
  thread_id  uuid not null references public.threads (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  reaction   text not null check (reaction in
               ('dislike', 'love', 'laugh', 'wow', 'sad', 'fire', 'party', 'idea', 'think', 'clap')),
  created_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
create index thread_reactions_thread_idx on public.thread_reactions (thread_id);
alter table public.thread_reactions enable row level security;  -- no policies: written only by react_thread()

-- Toggle: same reaction again removes it; a different one replaces it. Returns the new reaction (or null).
create function public.react_thread(p_thread_id uuid, p_reaction text)
returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_cur text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;
  if not exists (
    select 1 from public.threads t join public.prompts p on p.id = t.prompt_id
     where t.id = p_thread_id and t.deleted_at is null and not t.is_hidden
       and p.status in ('published', 'archived')) then
    raise exception 'thread_unavailable';
  end if;
  select reaction into v_cur from public.thread_reactions where thread_id = p_thread_id and user_id = v_uid;
  if p_reaction is null or p_reaction = '' or p_reaction = v_cur then
    delete from public.thread_reactions where thread_id = p_thread_id and user_id = v_uid;
    return null;
  end if;
  insert into public.thread_reactions (thread_id, user_id, reaction) values (p_thread_id, v_uid, p_reaction)
    on conflict (thread_id, user_id) do update set reaction = excluded.reaction, created_at = now();
  return p_reaction;
end $$;
revoke all on function public.react_thread(uuid, text) from public, anon;
grant execute on function public.react_thread(uuid, text) to authenticated;

-- Read models: reactions, the viewer's reaction and (non-anonymous authors only) their avatar.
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
from public.threads t
join public.prompts p on p.id = t.prompt_id
left join public.profiles pr on pr.id = t.author_id
where auth.uid() is not null
  and (p.status in ('published', 'archived') or private.is_owner());

create or replace view public.feed_prompts as
select
  p.id,
  p.title,
  p.body,
  p.category,
  p.poll_options,
  p.status,
  p.published_at,
  p.closes_at,
  (p.status = 'published' and (p.closes_at is null or p.closes_at > now())) as is_open,
  (select count(*) from public.preference_votes v where v.prompt_id = p.id)::int as vote_count,
  (select count(*) from public.threads t
    where t.prompt_id = p.id and not t.is_hidden and t.deleted_at is null)::int as comment_count,
  (select v.selected_option from public.preference_votes v
    where v.prompt_id = p.id and v.user_id = auth.uid()) as my_vote,
  coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', m.id, 'kind', m.kind, 'bucket', 'prompt-media', 'path', m.storage_path,
      'thumb_path', m.thumb_path, 'width', m.width, 'height', m.height,
      'duration_ms', m.duration_ms, 'blurhash', m.blurhash) order by m.position)
    from public.media m where m.prompt_id = p.id and m.status = 'ready'
  ), '[]'::jsonb) as media
  , exists (select 1 from public.profiles h where h.id = p.owner_id and h.role <> 'owner') as is_guest
from public.prompts p
where p.status in ('published', 'archived')
  and auth.uid() is not null;
