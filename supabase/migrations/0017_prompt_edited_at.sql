-- Marks live prompts whose wording was edited after publishing, so members can see "Edited".
alter table public.prompts add column edited_at timestamptz;

create function private.prompts_mark_edited()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status in ('published', 'archived') and old.published_at is not null
     and (new.title is distinct from old.title or new.body is distinct from old.body or new.category is distinct from old.category) then
    new.edited_at := now();
  end if;
  return new;
end $$;

create trigger prompts_mark_edited before update on public.prompts
  for each row execute function private.prompts_mark_edited();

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
  , p.edited_at
from public.prompts p
where p.status in ('published', 'archived')
  and auth.uid() is not null;
