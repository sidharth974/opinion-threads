-- 0004_views.sql
-- Read models. These views run with their owner's rights (default) so they can join profiles,
-- and therefore encode visibility rules in their WHERE clauses. Anonymity is enforced here:
-- non-owners never receive author_id, and anonymous authors resolve to their handle.

create view public.feed_prompts as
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
from public.prompts p
where p.status in ('published', 'archived')
  and auth.uid() is not null;

create view public.thread_feed as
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
        'duration_ms', m.duration_ms, 'blurhash', m.blurhash) order by m.position)
      from public.media m where m.thread_id = t.id and m.status = 'ready'
    ), '[]'::jsonb)
    else '[]'::jsonb
  end as media
from public.threads t
join public.prompts p on p.id = t.prompt_id
left join public.profiles pr on pr.id = t.author_id
where auth.uid() is not null
  and (p.status in ('published', 'archived') or private.is_owner());

-- Owner-only overview of every prompt (includes owner activity; use get_prompt_insights for a toggle).
create view public.prompt_insights_view as
select
  p.id as prompt_id,
  p.title,
  p.status,
  p.published_at,
  (select count(*) from public.preference_votes v where v.prompt_id = p.id)::int as total_votes,
  (select count(*) from public.threads t
    where t.prompt_id = p.id and not t.is_hidden and t.deleted_at is null)::int as comment_count,
  (select count(*) from (
      select v.user_id as u from public.preference_votes v where v.prompt_id = p.id
      union
      select t.author_id from public.threads t where t.prompt_id = p.id and t.author_id is not null
   ) x)::int as active_users,
  (select coalesce(jsonb_object_agg(o ->> 'id', jsonb_build_object(
      'votes', (select count(*) from public.preference_votes v
                 where v.prompt_id = p.id and v.selected_option = o ->> 'id'),
      'comments', (select count(*) from public.threads t
                    where t.prompt_id = p.id and t.stance_option = o ->> 'id'
                      and not t.is_hidden and t.deleted_at is null))), '{}'::jsonb)
     from jsonb_array_elements(p.poll_options) o) as stance_breakdown
from public.prompts p
where private.is_owner();

revoke all on public.feed_prompts, public.thread_feed, public.prompt_insights_view from public, anon;
grant select on public.feed_prompts, public.thread_feed, public.prompt_insights_view to authenticated;
