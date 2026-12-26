-- 0032: steelman comments, appeals, followed topics, weak-source pausing, client error log.
alter table public.threads  add column if not exists is_steelman boolean not null default false;
alter table public.profiles add column if not exists followed_topics text[] not null default '{}' check (cardinality(followed_topics) <= 12);
grant update (followed_topics) on public.profiles to authenticated;

create or replace view public.thread_feed as
SELECT t.id,
    t.prompt_id,
    t.parent_id,
    t.depth,
        CASE
            WHEN t.deleted_at IS NOT NULL THEN 'deleted'::text
            WHEN t.is_hidden AND NOT private.is_owner() THEN 'removed'::text
            ELSE 'visible'::text
        END AS state,
    t.is_hidden,
        CASE
            WHEN t.deleted_at IS NULL AND (NOT t.is_hidden OR private.is_owner()) THEN t.content
            ELSE NULL::text
        END AS content,
    t.stance_option,
    t.upvotes_count,
    t.created_at,
    t.edited_at,
        CASE
            WHEN t.deleted_at IS NOT NULL OR t.is_hidden AND NOT private.is_owner() THEN NULL::text
            WHEN pr.id IS NULL THEN 'Deleted user'::text
            WHEN pr.is_anonymous THEN pr.anon_handle
            ELSE pr.display_name
        END AS author_label,
        CASE
            WHEN t.deleted_at IS NULL AND (NOT t.is_hidden OR private.is_owner()) AND pr.id IS NOT NULL AND NOT pr.is_anonymous THEN pr.avatar_url
            ELSE NULL::text
        END AS author_avatar,
    COALESCE(pr.role = 'owner'::user_role AND NOT pr.is_anonymous, false) AS author_is_owner,
    t.author_id IS NOT NULL AND t.author_id = auth.uid() AS is_mine,
    (EXISTS ( SELECT 1
           FROM thread_upvotes u
          WHERE u.thread_id = t.id AND u.user_id = auth.uid())) AS my_upvote,
        CASE
            WHEN private.is_owner() THEN t.author_id
            ELSE NULL::uuid
        END AS author_id,
        CASE
            WHEN t.deleted_at IS NULL AND (NOT t.is_hidden OR private.is_owner()) THEN COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'bucket', 'thread-media', 'path', m.storage_path, 'thumb_path', m.thumb_path, 'width', m.width, 'height', m.height, 'duration_ms', m.duration_ms, 'blurhash', m.blurhash, 'name', m.file_name, 'mime', m.mime, 'size', m.size_bytes) ORDER BY m."position") AS jsonb_agg
               FROM media m
              WHERE m.thread_id = t.id AND m.status = 'ready'::media_status), '[]'::jsonb)
            ELSE '[]'::jsonb
        END AS media,
    COALESCE(( SELECT jsonb_object_agg(r.reaction, r.n) AS jsonb_object_agg
           FROM ( SELECT thread_reactions.reaction,
                    count(*)::integer AS n
                   FROM thread_reactions
                  WHERE thread_reactions.thread_id = t.id
                  GROUP BY thread_reactions.reaction) r), '{}'::jsonb) AS reactions,
    ( SELECT tr.reaction
           FROM thread_reactions tr
          WHERE tr.thread_id = t.id AND tr.user_id = auth.uid()) AS my_reaction,
        CASE
            WHEN t.deleted_at IS NULL AND (NOT t.is_hidden OR private.is_owner()) AND pr.id IS NOT NULL AND NOT pr.is_anonymous THEN pr.avatar_emoji
            ELSE NULL::text
        END AS author_emoji,
        CASE
            WHEN t.deleted_at IS NULL AND (NOT t.is_hidden OR private.is_owner()) AND pr.id IS NOT NULL AND NOT pr.is_anonymous THEN pr.avatar_color
            ELSE NULL::text
        END AS author_avatar_color,
        CASE
            WHEN t.deleted_at IS NULL AND (NOT t.is_hidden OR private.is_owner()) THEN t.gif_url
            ELSE NULL::text
        END AS gif_url,
        CASE
            WHEN t.deleted_at IS NULL AND (NOT t.is_hidden OR private.is_owner()) THEN t.gif_width
            ELSE NULL::integer
        END AS gif_width,
        CASE
            WHEN t.deleted_at IS NULL AND (NOT t.is_hidden OR private.is_owner()) THEN t.gif_height
            ELSE NULL::integer
        END AS gif_height,
    t.is_steelman
   FROM threads t
     JOIN prompts p ON p.id = t.prompt_id
     LEFT JOIN profiles pr ON pr.id = t.author_id
  WHERE auth.uid() IS NOT NULL AND ((p.status = ANY (ARRAY['published'::prompt_status, 'archived'::prompt_status])) OR private.is_owner());

CREATE OR REPLACE FUNCTION private.threads_before_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid    uuid := auth.uid();
  p        public.prompts;
  par      public.threads;
  v_owner  boolean;
  v_vote   text;
begin
  if v_uid is not null then new.author_id := v_uid; end if;
  if new.author_id is null then raise exception 'author_required'; end if;
  if not private.is_active_user(new.author_id) then raise exception 'not_allowed'; end if;

  select (role = 'owner') into v_owner from public.profiles where id = new.author_id;
  if not private.cfg_bool('comments_enabled', true) and not coalesce(v_owner, false) then
    raise exception 'comments_disabled';
  end if;

  select * into p from public.prompts where id = new.prompt_id;
  if not found or p.status <> 'published' then raise exception 'prompt_unavailable'; end if;

  if new.parent_id is null then
    new.depth := 0;
  else
    select * into par from public.threads where id = new.parent_id;
    if not found or par.prompt_id <> new.prompt_id then raise exception 'invalid_parent'; end if;
    if par.is_hidden or par.deleted_at is not null then raise exception 'parent_unavailable'; end if;
    new.depth := par.depth + 1;
    if new.depth > 4 then raise exception 'max_depth'; end if;
  end if;

  select v.selected_option into v_vote
    from public.preference_votes v
   where v.prompt_id = new.prompt_id and v.user_id = new.author_id;
  if v_vote is null and private.cfg_bool('require_vote_to_comment', true) then
    raise exception 'vote_required';
  end if;
  if coalesce(new.is_steelman, false) then
    -- Steelman: argue the side you did NOT vote for.
    if v_vote is null or new.stance_option is null or new.stance_option = v_vote
       or not exists (select 1 from jsonb_array_elements(p.poll_options) o where o ->> 'id' = new.stance_option) then
      raise exception 'invalid_steelman';
    end if;
  else
    new.stance_option := v_vote;
  end if;

  new.is_hidden     := false;
  new.deleted_at    := null;
  new.upvotes_count := 0;
  new.edited_at     := null;
  new.created_at    := now();
  return new;
end $function$;

CREATE OR REPLACE FUNCTION private.auto_moderate_thread()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_words jsonb; v_hit text; v_owner uuid; v_norm text;
begin
  if new.content is null or new.is_hidden then return null; end if;
  select value into v_words from public.app_config where key = 'moderation_words';
  if v_words is null or jsonb_typeof(v_words) <> 'array' then return null; end if;
  v_norm := ' ' || regexp_replace(lower(new.content), '[^[:alnum:]]+', ' ', 'g') || ' ';
  select w into v_hit from jsonb_array_elements_text(v_words) w where position(' ' || lower(w) || ' ' in v_norm) > 0 limit 1;
  if v_hit is null then return null; end if;
  select id into v_owner from public.profiles where role = 'owner' limit 1;
  update public.threads set is_hidden = true where id = new.id;
  if v_owner is not null then
    insert into public.reports (reporter_id, thread_id, reason, details)
    values (v_owner, new.id, 'harassment', 'Auto-hidden: matched "' || v_hit || '". Restore it if this was a mistake.')
    on conflict do nothing;
    insert into public.moderation_actions (actor_id, action, target_thread_id, reason)
    values (null, 'auto_hide', new.id, 'matched ' || v_hit);
  end if;
  perform private.notify(new.author_id, 'system', 'Your comment was hidden',
    'It matched our abuse filter. If you think that is a mistake, open the thread and tap Appeal.',
    jsonb_build_object('prompt_id', new.prompt_id, 'thread_id', new.id));
  return null;
end $function$;

-- Steelman: a comment that argues the side the author did not vote for
create or replace function public.post_steelman(p_id uuid, p_prompt_id uuid, p_parent_id uuid, p_content text, p_stance text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid := coalesce(p_id, gen_random_uuid()); v_author uuid; v_found boolean; v_content text := btrim(coalesce(p_content, ''));
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;
  select author_id, true into v_author, v_found from public.threads where id = v_id;
  if v_found then
    if v_author = v_uid then return v_id; end if;
    raise exception 'conflict';
  end if;
  if char_length(v_content) < 10 then raise exception 'empty_comment'; end if;
  insert into public.threads (id, prompt_id, parent_id, author_id, content, stance_option, is_steelman)
  values (v_id, p_prompt_id, p_parent_id, v_uid, v_content, p_stance, true);
  return v_id;
end $$;
revoke all on function public.post_steelman(uuid, uuid, uuid, text, text) from public, anon;
grant execute on function public.post_steelman(uuid, uuid, uuid, text, text) to authenticated;

-- Appeals: the author of a hidden comment asks the owner to look again (shows up as an open report).
create or replace function public.appeal_thread(p_thread uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_owner uuid; t public.threads;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into t from public.threads where id = p_thread;
  if not found or t.author_id is distinct from v_uid then raise exception 'not_found'; end if;
  if not t.is_hidden then raise exception 'not_hidden'; end if;
  if exists (select 1 from public.reports where thread_id = p_thread and reporter_id = v_uid) then raise exception 'already_appealed'; end if;
  insert into public.reports (reporter_id, thread_id, reason, details)
  values (v_uid, p_thread, 'other', 'APPEAL: ' || left(coalesce(nullif(btrim(p_note), ''), 'Please review my comment.'), 400));
  select id into v_owner from public.profiles where role = 'owner' limit 1;
  perform private.notify(v_owner, 'system', 'Comment appeal', 'A member appealed a hidden comment. Open Users and moderation.', jsonb_build_object('prompt_id', t.prompt_id));
end $$;
revoke all on function public.appeal_thread(uuid, text) from public, anon;
grant execute on function public.appeal_thread(uuid, text) to authenticated;

-- Tell the author when the owner restores their comment (extends owner_set_thread_hidden)
create or replace function private.notify_restored()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.is_hidden and not new.is_hidden and new.author_id is not null then
    perform private.notify(new.author_id, 'system', 'Your comment is back', 'The owner reviewed it and restored it.', jsonb_build_object('prompt_id', new.prompt_id));
  end if;
  return null;
end $$;
drop trigger if exists threads_notify_restored on public.threads;
create trigger threads_notify_restored after update of is_hidden on public.threads for each row execute function private.notify_restored();

-- Weak sources: >= 6 polls in 21 days with an average under 2 votes -> paused, owner told.
create or replace function private.source_quality()
returns int language plpgsql security definer set search_path = '' as $$
declare r record; v_owner uuid; v_names text := ''; n int := 0;
begin
  select id into v_owner from public.profiles where role = 'owner' limit 1;
  for r in
    select s.id, s.name, count(p.id) polls, avg((select count(*) from public.preference_votes v where v.prompt_id = p.id)) votes
      from public.content_sources s
      join public.content_items i on i.source_id = s.id
      join public.content_drafts d on d.item_id = i.id and d.prompt_id is not null
      join public.prompts p on p.id = d.prompt_id and p.created_at > now() - interval '21 days'
     where s.enabled
     group by s.id, s.name
    having count(p.id) >= 6 and avg((select count(*) from public.preference_votes v where v.prompt_id = p.id)) < 2
  loop
    update public.content_sources set enabled = false where id = r.id;
    v_names := v_names || case when v_names = '' then '' else ', ' end || r.name;
    n := n + 1;
  end loop;
  if n > 0 then perform private.notify(v_owner, 'system', 'Paused weak sources', v_names || ' were paused for low engagement. Re-enable them in Auto content.', '{}'::jsonb); end if;
  return n;
end $$;
do $$ begin perform cron.schedule('source-quality', '40 6 * * 1', 'select private.source_quality()');
exception when others then raise notice 'pg_cron schedule skipped: %', sqlerrm; end $$;

-- Client error log (self-hosted crash reporting)
create table if not exists public.client_errors (
  id bigserial primary key,
  user_id uuid references public.profiles (id) on delete set null,
  message text not null, stack text, context text, app_version text, platform text,
  created_at timestamptz not null default now()
);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;
create index if not exists client_errors_created_idx on public.client_errors (created_at desc);

create or replace function public.report_client_error(p_message text, p_stack text, p_context text, p_version text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return; end if;
  if (select count(*) from public.client_errors where user_id = v_uid and created_at > now() - interval '1 hour') >= 20 then return; end if;
  insert into public.client_errors (user_id, message, stack, context, app_version, platform)
  values (v_uid, left(coalesce(p_message, '?'), 500), left(p_stack, 4000), left(p_context, 200), left(p_version, 20), left(p_platform, 20));
end $$;
revoke all on function public.report_client_error(text, text, text, text, text) from public, anon;
grant execute on function public.report_client_error(text, text, text, text, text) to authenticated;

create or replace function public.owner_list_client_errors(p_limit int default 50)
returns table (id bigint, message text, stack text, context text, app_version text, platform text, created_at timestamptz, user_label text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  return query select e.id, e.message, e.stack, e.context, e.app_version, e.platform, e.created_at, coalesce(p.display_name, p.anon_handle)
    from public.client_errors e left join public.profiles p on p.id = e.user_id
   order by e.created_at desc limit least(greatest(p_limit, 1), 200);
end $$;
revoke all on function public.owner_list_client_errors(int) from public, anon;
grant execute on function public.owner_list_client_errors(int) to authenticated;
