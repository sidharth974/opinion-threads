-- 0005_rpcs.sql
-- The write API. Every function is SECURITY DEFINER with an empty search_path and performs its own
-- authorization; triggers (0002) enforce invariants underneath. Execute is granted to
-- `authenticated` only (see bottom).

-- ---------------------------------------------------------------------------
-- Voting
-- ---------------------------------------------------------------------------
create function public.cast_vote(p_prompt_id uuid, p_option text)
returns public.preference_votes
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r     public.preference_votes;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  insert into public.preference_votes (prompt_id, user_id, selected_option)
  values (p_prompt_id, v_uid, p_option)
  on conflict (prompt_id, user_id) do update set selected_option = excluded.selected_option
  returning * into r;
  return r;
end $$;

create function public.get_prompt_results(p_prompt_id uuid)
returns table (option_id text, votes bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_uid    uuid := auth.uid();
  v_status public.prompt_status;
  v_owner  boolean := private.is_owner();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select status into v_status from public.prompts where id = p_prompt_id;
  if not found or (v_status not in ('published', 'archived') and not v_owner) then
    raise exception 'prompt_unavailable';
  end if;
  if not (v_status = 'archived' or v_owner or exists (
        select 1 from public.preference_votes v where v.prompt_id = p_prompt_id and v.user_id = v_uid)) then
    raise exception 'vote_required_to_view';
  end if;
  return query
    select o.opt ->> 'id',
           (select count(*) from public.preference_votes v
             where v.prompt_id = p_prompt_id and v.selected_option = o.opt ->> 'id')
      from public.prompts p,
           jsonb_array_elements(p.poll_options) with ordinality as o (opt, ord)
     where p.id = p_prompt_id
     order by o.ord;
end $$;

-- ---------------------------------------------------------------------------
-- Threads
-- ---------------------------------------------------------------------------
create function public.post_thread(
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
    select count(*), count(*) filter (where kind = 'image'), count(*) filter (where kind = 'video')
      into v_total, v_images, v_videos
      from public.media
     where id = any (v_media) and uploader_id = v_uid and context = 'thread'
       and status = 'ready' and thread_id is null;
    if v_total <> (select count(distinct x) from unnest(v_media) x) then raise exception 'invalid_media'; end if;
    if v_images > private.cfg_num('max_images_per_comment', 4)
       or v_videos > private.cfg_num('max_videos_per_comment', 1) then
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

create function public.edit_thread(p_id uuid, p_content text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_content text := btrim(coalesce(p_content, ''));
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;
  if char_length(v_content) = 0 then raise exception 'empty_comment'; end if;
  update public.threads
     set content = v_content
   where id = p_id and author_id = v_uid and deleted_at is null and not is_hidden;
  if not found then raise exception 'not_found'; end if;
end $$;

create function public.delete_thread(p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  update public.threads
     set deleted_at = now(), content = '[deleted]'
   where id = p_id and author_id = v_uid and deleted_at is null;
  if not found then raise exception 'not_found'; end if;
  -- Detach media; the media-cleanup job removes the files.
  update public.media set thread_id = null where thread_id = p_id;
end $$;

create function public.toggle_upvote(p_thread_id uuid)
returns table (upvoted boolean, upvotes_count int)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_uid  uuid := auth.uid();
  v_did  boolean;
  v_cnt  int;
  v_deleted int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  delete from public.thread_upvotes where thread_id = p_thread_id and user_id = v_uid;
  get diagnostics v_deleted = row_count;
  if v_deleted > 0 then
    v_did := false;
  else
    insert into public.thread_upvotes (thread_id, user_id) values (p_thread_id, v_uid)
      on conflict do nothing;
    v_did := true;
  end if;
  select t.upvotes_count into v_cnt from public.threads t where t.id = p_thread_id;
  return query select v_did, coalesce(v_cnt, 0);
end $$;

create function public.report_thread(p_thread_id uuid, p_reason text, p_details text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); t public.threads;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;
  select * into t from public.threads where id = p_thread_id;
  if not found then raise exception 'not_found'; end if;
  if t.author_id = v_uid then raise exception 'cannot_report_own'; end if;
  insert into public.reports (reporter_id, thread_id, reason, details)
  values (v_uid, p_thread_id, p_reason, nullif(btrim(coalesce(p_details, '')), ''))
  on conflict (reporter_id, thread_id) do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- Profile / device
-- ---------------------------------------------------------------------------
create function public.regenerate_anon_handle()
returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_handle text; v_last timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select handle_changed_at into v_last from public.profiles where id = v_uid;
  if v_last is not null and clock_timestamp() - v_last < interval '10 seconds' then
    raise exception 'handle_rate_limited';
  end if;
  perform set_config('private.guard_bypass', 'on', true);
  update public.profiles
     set anon_handle = private.generate_anon_handle(), handle_changed_at = clock_timestamp()
   where id = v_uid
  returning anon_handle into v_handle;
  perform set_config('private.guard_bypass', 'off', true);
  return v_handle;
end $$;

create function public.register_push_token(p_token text, p_platform text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_token !~ '^Expo(nent)?PushToken\[.+\]$' then raise exception 'invalid_token'; end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, v_uid, p_platform, now())
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;

create function public.unregister_push_token(p_token text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
end $$;

-- ---------------------------------------------------------------------------
-- Owner: prompts
-- ---------------------------------------------------------------------------
create function public.owner_create_prompts(
  p_title text,
  p_body text,
  p_category text,
  p_poll_options jsonb,
  p_status public.prompt_status,
  p_times timestamptz[] default null,
  p_closes_after_hours int default null,
  p_media_ids uuid[] default '{}')
returns setof public.prompts
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_times   timestamptz[];
  v_series  uuid;
  v_media   uuid[] := coalesce(p_media_ids, '{}');
  v_found   int;
  t         timestamptz;
  rec       public.prompts;
begin
  if v_uid is null or not private.is_owner() then raise exception 'forbidden'; end if;
  if p_status not in ('draft', 'scheduled', 'published') then raise exception 'invalid_status'; end if;
  if p_closes_after_hours is not null and p_closes_after_hours <= 0 then raise exception 'invalid_close'; end if;

  if p_status = 'scheduled' then
    v_times := coalesce(p_times, '{}');
    if cardinality(v_times) = 0 then raise exception 'times_required'; end if;
    if cardinality(v_times) > 60 then raise exception 'too_many_times'; end if;
  else
    v_times := array[null::timestamptz];
  end if;
  if cardinality(v_times) > 1 then v_series := gen_random_uuid(); end if;

  if cardinality(v_media) > 0 then
    if cardinality(v_media) > 5 then raise exception 'too_many_attachments'; end if;
    select count(*) into v_found from public.media
     where id = any (v_media) and uploader_id = v_uid and context = 'prompt'
       and status = 'ready' and prompt_id is null;
    if v_found <> (select count(distinct x) from unnest(v_media) x) then raise exception 'invalid_media'; end if;
  end if;

  foreach t in array v_times loop
    insert into public.prompts (owner_id, title, body, category, poll_options, status, scheduled_at, closes_at, series_id)
    values (
      v_uid, btrim(p_title), nullif(btrim(coalesce(p_body, '')), ''), nullif(btrim(coalesce(p_category, '')), ''),
      p_poll_options, p_status, t,
      case
        when p_closes_after_hours is null then null
        when p_status = 'scheduled' then t + make_interval(hours => p_closes_after_hours)
        when p_status = 'published' then now() + make_interval(hours => p_closes_after_hours)
        else null
      end,
      v_series)
    returning * into rec;

    if cardinality(v_media) > 0 then
      insert into public.media (uploader_id, context, prompt_id, kind, storage_path, thumb_path, blurhash,
                                mime, size_bytes, width, height, duration_ms, position, status)
      select m.uploader_id, 'prompt', rec.id, m.kind, m.storage_path, m.thumb_path, m.blurhash,
             m.mime, m.size_bytes, m.width, m.height, m.duration_ms, (x.ord - 1)::smallint, 'ready'
        from unnest(v_media) with ordinality as x (mid, ord)
        join public.media m on m.id = x.mid;
    end if;
    return next rec;
  end loop;

  if cardinality(v_media) > 0 then
    delete from public.media where id = any (v_media) and prompt_id is null;
  end if;
  return;
end $$;

create function public.set_prompt_media(p_prompt_id uuid, p_media_ids uuid[])
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_media uuid[] := coalesce(p_media_ids, '{}');
  v_found int;
begin
  if v_uid is null or not private.is_owner() then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.prompts where id = p_prompt_id) then raise exception 'not_found'; end if;
  if cardinality(v_media) > 5 then raise exception 'too_many_attachments'; end if;

  select count(*) into v_found from public.media
   where id = any (v_media) and uploader_id = v_uid and context = 'prompt' and status = 'ready'
     and (prompt_id is null or prompt_id = p_prompt_id);
  if v_found <> (select count(distinct x) from unnest(v_media) x) then raise exception 'invalid_media'; end if;

  update public.media set prompt_id = null, position = 0
   where prompt_id = p_prompt_id and not (id = any (v_media));
  update public.media m
     set prompt_id = p_prompt_id, position = (x.ord - 1)::smallint
    from unnest(v_media) with ordinality as x (mid, ord)
   where m.id = x.mid;
end $$;

-- ---------------------------------------------------------------------------
-- Owner: moderation
-- ---------------------------------------------------------------------------
create function public.owner_set_user_ban(p_user uuid, p_banned boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.is_owner() then raise exception 'forbidden'; end if;
  if p_user = v_uid then raise exception 'cannot_ban_self'; end if;
  if exists (select 1 from public.profiles where id = p_user and role = 'owner') then
    raise exception 'cannot_ban_owner';
  end if;
  update public.profiles set is_banned = p_banned where id = p_user;
  if not found then raise exception 'not_found'; end if;
  if p_banned then delete from public.push_tokens where user_id = p_user; end if;
  insert into public.moderation_actions (actor_id, action, target_user_id, reason)
  values (v_uid, case when p_banned then 'ban_user' else 'unban_user' end, p_user, p_reason);
end $$;

create function public.owner_set_thread_hidden(p_thread uuid, p_hidden boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.is_owner() then raise exception 'forbidden'; end if;
  update public.threads set is_hidden = p_hidden where id = p_thread;
  if not found then raise exception 'not_found'; end if;
  if p_hidden then
    update public.reports set status = 'resolved', resolved_at = now()
     where thread_id = p_thread and status = 'open';
  end if;
  insert into public.moderation_actions (actor_id, action, target_thread_id, reason)
  values (v_uid, case when p_hidden then 'hide_thread' else 'unhide_thread' end, p_thread, p_reason);
end $$;

create function public.owner_resolve_report(p_report uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  update public.reports set status = 'resolved', resolved_at = now() where id = p_report;
  if not found then raise exception 'not_found'; end if;
end $$;

create function public.owner_list_users(
  p_search text default null, p_limit int default 30, p_offset int default 0)
returns table (
  id uuid, email text, display_name text, avatar_url text, anon_handle text, is_anonymous boolean,
  is_banned boolean, role public.user_role, created_at timestamptz, comment_count int, vote_count int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_q text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  return query
    select p.id, p.email, p.display_name, p.avatar_url, p.anon_handle, p.is_anonymous, p.is_banned, p.role,
           p.created_at,
           (select count(*) from public.threads t where t.author_id = p.id and t.deleted_at is null)::int,
           (select count(*) from public.preference_votes v where v.user_id = p.id)::int
      from public.profiles p
     where v_q is null
        or p.email ilike '%' || v_q || '%'
        or p.display_name ilike '%' || v_q || '%'
        or p.anon_handle ilike '%' || v_q || '%'
     order by p.created_at desc
     limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

create function public.owner_list_reports(p_status text default 'open', p_limit int default 30)
returns table (
  id uuid, reason text, details text, status text, created_at timestamptz,
  thread_id uuid, thread_content text, thread_hidden boolean, stance_option text,
  author_id uuid, author_name text, author_handle text, author_is_anonymous boolean, author_banned boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  return query
    select r.id, r.reason, r.details, r.status, r.created_at,
           t.id, t.content, t.is_hidden, t.stance_option,
           t.author_id, p.display_name, p.anon_handle, p.is_anonymous, coalesce(p.is_banned, false)
      from public.reports r
      join public.threads t on t.id = r.thread_id
      left join public.profiles p on p.id = t.author_id
     where r.status = p_status
     order by r.created_at desc
     limit least(greatest(p_limit, 1), 100);
end $$;

-- ---------------------------------------------------------------------------
-- Owner: analytics
-- ---------------------------------------------------------------------------
create function public.owner_dashboard_stats()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_start timestamptz := date_trunc('day', now());
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'votes_today',     (select count(*) from public.vote_events e where e.created_at >= v_start),
    'comments_today',  (select count(*) from public.threads t where t.created_at >= v_start and t.deleted_at is null),
    'active_users_today', (select count(*) from (
        select user_id as u from public.vote_events where created_at >= v_start
        union
        select author_id from public.threads where created_at >= v_start and author_id is not null) x),
    'scheduled_count', (select count(*) from public.prompts where status = 'scheduled'),
    'published_count', (select count(*) from public.prompts where status = 'published'),
    'open_reports',    (select count(*) from public.reports where status = 'open'),
    'total_users',     (select count(*) from public.profiles));
end $$;

create function public.get_prompt_insights(p_prompt_id uuid, p_include_owner boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p        public.prompts;
  v_votes  int;
  v_com    int;
  v_active int;
  v_opts   jsonb;
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  select * into p from public.prompts where id = p_prompt_id;
  if not found then raise exception 'not_found'; end if;

  select count(*) into v_votes from public.preference_votes v
   where v.prompt_id = p.id
     and (p_include_owner or not exists (select 1 from public.profiles x where x.id = v.user_id and x.role = 'owner'));

  select count(*) into v_com from public.threads t
   where t.prompt_id = p.id and not t.is_hidden and t.deleted_at is null
     and (p_include_owner or not exists (select 1 from public.profiles x where x.id = t.author_id and x.role = 'owner'));

  select count(*) into v_active from (
      select v.user_id as u from public.preference_votes v where v.prompt_id = p.id
      union
      select t.author_id from public.threads t where t.prompt_id = p.id and t.author_id is not null) a
   where p_include_owner or not exists (select 1 from public.profiles x where x.id = a.u and x.role = 'owner');

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', o.opt ->> 'id',
      'label', o.opt ->> 'label',
      'votes', (select count(*) from public.preference_votes v
                 where v.prompt_id = p.id and v.selected_option = o.opt ->> 'id'
                   and (p_include_owner or not exists (select 1 from public.profiles x where x.id = v.user_id and x.role = 'owner'))),
      'comments', (select count(*) from public.threads t
                    where t.prompt_id = p.id and t.stance_option = o.opt ->> 'id'
                      and not t.is_hidden and t.deleted_at is null
                      and (p_include_owner or not exists (select 1 from public.profiles x where x.id = t.author_id and x.role = 'owner')))
    ) order by o.ord), '[]'::jsonb)
    into v_opts
    from jsonb_array_elements(p.poll_options) with ordinality as o (opt, ord);

  return jsonb_build_object(
    'prompt_id', p.id, 'title', p.title, 'status', p.status, 'published_at', p.published_at,
    'total_votes', v_votes, 'comment_count', v_com, 'active_users', v_active, 'options', v_opts);
end $$;

-- Net vote movement per bucket and option; the client accumulates it into a running total.
create function public.get_vote_timeseries(
  p_prompt_id uuid, p_bucket text default 'hour', p_include_owner boolean default true)
returns table (bucket timestamptz, option_id text, delta bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  if p_bucket not in ('hour', 'day') then raise exception 'invalid_bucket'; end if;
  return query
    with ev as (
      select e.created_at, e.to_option as opt, 1 as d
        from public.vote_events e
       where e.prompt_id = p_prompt_id
         and (p_include_owner or not exists (select 1 from public.profiles x where x.id = e.user_id and x.role = 'owner'))
      union all
      select e.created_at, e.from_option, -1
        from public.vote_events e
       where e.prompt_id = p_prompt_id and e.from_option is not null
         and (p_include_owner or not exists (select 1 from public.profiles x where x.id = e.user_id and x.role = 'owner'))
    )
    select date_trunc(p_bucket, ev.created_at), ev.opt, sum(ev.d)::bigint
      from ev
     group by 1, 2
     order by 1, 2;
end $$;

-- ---------------------------------------------------------------------------
-- Account deletion support (service role only; called by the delete-account edge function)
-- ---------------------------------------------------------------------------
create function public.anonymize_user(p_user uuid)
returns table (bucket text, path text, thumb_path text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if exists (select 1 from public.profiles where id = p_user and role = 'owner') then
    raise exception 'cannot_delete_owner';
  end if;
  return query
    select case m.context when 'thread' then 'thread-media' else 'prompt-media' end,
           m.storage_path, m.thumb_path
      from public.media m where m.uploader_id = p_user;
  update public.threads set deleted_at = now(), content = '[deleted]'
   where author_id = p_user and deleted_at is null;
  delete from public.media where uploader_id = p_user;
end $$;

-- ---------------------------------------------------------------------------
-- Privileges: nothing is callable by anon or PUBLIC. Members get everything except the service-only
-- function, which is for the service role alone.
-- ---------------------------------------------------------------------------
revoke all on all functions in schema public from public, anon, authenticated;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
  loop
    if f.proname = 'anonymize_user' then
      execute format('grant execute on function %s to service_role', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
