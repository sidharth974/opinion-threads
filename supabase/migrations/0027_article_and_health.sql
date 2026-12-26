-- 0027: blog-style background article on posts, owner health RPC + watchdog.
alter table public.prompts        add column if not exists article text check (article is null or char_length(article) <= 3000);
alter table public.content_drafts add column if not exists article text check (article is null or char_length(article) <= 3000);

create or replace view public.feed_prompts as
SELECT id, title, body, category, poll_options, status, published_at, closes_at,
    status = 'published'::prompt_status AND (closes_at IS NULL OR closes_at > now()) AS is_open,
    (( SELECT count(*) FROM preference_votes v WHERE v.prompt_id = p.id))::integer AS vote_count,
    (( SELECT count(*) FROM threads t WHERE t.prompt_id = p.id AND NOT t.is_hidden AND t.deleted_at IS NULL))::integer AS comment_count,
    ( SELECT v.selected_option FROM preference_votes v WHERE v.prompt_id = p.id AND v.user_id = auth.uid()) AS my_vote,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'bucket', 'prompt-media', 'path', m.storage_path, 'thumb_path', m.thumb_path, 'width', m.width, 'height', m.height, 'duration_ms', m.duration_ms, 'blurhash', m.blurhash) ORDER BY m."position") AS jsonb_agg
           FROM media m WHERE m.prompt_id = p.id AND m.status = 'ready'::media_status), '[]'::jsonb) AS media,
    (EXISTS ( SELECT 1 FROM profiles h WHERE h.id = p.owner_id AND h.role <> 'owner'::user_role)) AS is_guest,
    edited_at, cover_url, cover_credit, video_id, source_name, source_url, auto_kind, video_short, article
   FROM prompts p
  WHERE (status = ANY (ARRAY['published'::prompt_status, 'archived'::prompt_status])) AND auth.uid() IS NOT NULL;

CREATE OR REPLACE FUNCTION private.content_publish_due()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_enabled boolean := coalesce((select (value #>> '{}')::boolean from public.app_config where key = 'content_enabled'), true);
  v_cap     int     := coalesce((select (value #>> '{}')::int from public.app_config where key = 'content_daily_cap'), 10);
  v_gap     int     := coalesce((select (value #>> '{}')::int from public.app_config where key = 'content_min_gap_minutes'), 45);
  v_hours   int     := coalesce((select (value #>> '{}')::int from public.app_config where key = 'content_quick_hours'), 24);
  v_min_avg numeric := coalesce((select (value #>> '{}')::numeric from public.app_config where key = 'content_min_avg_votes'), 15);
  v_day     timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  v_owner   uuid;
  v_today   int;
  v_last    timestamptz;
  v_avg     numeric;
  v_n       int;
  v_has_daily boolean;
  v_kind    text;
  v_pid     uuid;
  d         public.content_drafts;
  s         public.content_stock;
begin
  if not v_enabled then return 0; end if;
  select id into v_owner from public.profiles where role = 'owner' limit 1;
  if v_owner is null then return 0; end if;

  select count(*), max(created_at) into v_today, v_last from public.prompts where auto_kind is not null and created_at >= v_day;
  select max(created_at) into v_last from public.prompts where auto_kind is not null;

  -- Throttle: if the last auto polls that had time to collect votes averaged too few, publish fewer.
  select count(*), avg(c) into v_n, v_avg from (
    select (select count(*) from public.preference_votes v where v.prompt_id = p.id) as c
      from public.prompts p
     where p.auto_kind is not null and p.published_at < now() - interval '6 hours'
     order by p.published_at desc limit 10) x;
  if v_n >= 3 and v_avg < v_min_avg then v_cap := least(v_cap, 4); end if;

  if v_today >= v_cap then return 0; end if;
  if v_last is not null and v_last > now() - make_interval(mins => v_gap) then return 0; end if;

  select * into d from public.content_drafts
   where status = 'approved' and publish_after <= now()
   order by created_at limit 1 for update skip locked;

  if d.id is null then
    -- Nothing drafted: if the feed has had no auto poll for a day, fall back to the approved stock list.
    if v_last is not null and v_last > now() - interval '24 hours' then return 0; end if;
    select * into s from public.content_stock where used_at is null order by random() limit 1 for update skip locked;
    if s.id is null then return 0; end if;
    insert into public.content_drafts (title, body, category, poll_options, origin, status)
    values (s.title, s.body, s.category, s.poll_options, 'stock', 'approved') returning * into d;
    update public.content_stock set used_at = now() where id = s.id;
  end if;

  select exists (select 1 from public.prompts where auto_kind = 'daily' and created_at >= v_day) into v_has_daily;
  v_kind := case when v_has_daily then 'quick' else 'daily' end;

  insert into public.prompts (owner_id, title, body, category, poll_options, status, scheduled_at, closes_at,
                              cover_url, cover_credit, video_id, video_short, source_name, source_url, auto_kind, article)
  values (v_owner, d.title, d.body, d.category, d.poll_options, 'scheduled', now(),
          now() + make_interval(hours => case when v_kind = 'daily' then v_hours * 2 else v_hours end),
          case when d.cover_url ~ '^https://(i\.ytimg\.com|img\.youtube\.com|upload\.wikimedia\.org|images\.pexels\.com|images\.unsplash\.com)/' then d.cover_url end,
          left(d.cover_credit, 120), d.video_id, d.video_short, d.source_name, d.source_url, v_kind, d.article)
  returning id into v_pid;

  update public.content_drafts set status = 'published', prompt_id = v_pid where id = d.id;
  return 1;
end $function$;


-- owner writes/edits the background article of a prompt
create or replace function public.owner_set_article(p_prompt_id uuid, p_article text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  update public.prompts set article = nullif(btrim(coalesce(p_article, '')), ''), edited_at = coalesce(edited_at, now())
   where id = p_prompt_id;
end $$;
revoke all on function public.owner_set_article(uuid, text) from public, anon;
grant execute on function public.owner_set_article(uuid, text) to authenticated;

-- pipeline health for the owner app
create or replace function public.owner_content_health()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_last timestamptz;
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  select max(created_at) into v_last from public.prompts where auto_kind is not null;
  return jsonb_build_object(
    'last_auto_at', v_last,
    'hours_since_last', round(extract(epoch from (now() - v_last)) / 3600.0, 1),
    'tick_failures_1h', (select count(*) from cron.job_run_details d join cron.job j on j.jobid = d.jobid
                          where j.jobname = 'publish-due' and d.status = 'failed' and d.start_time > now() - interval '1 hour'),
    'last_tick_error', (select left(d.return_message, 200) from cron.job_run_details d join cron.job j on j.jobid = d.jobid
                          where j.jobname = 'publish-due' and d.status = 'failed' order by d.start_time desc limit 1),
    'drafts_ready', (select count(*) from public.content_drafts where status = 'approved'),
    'drafts_pending', (select count(*) from public.content_drafts where status = 'pending'),
    'items_new', (select count(*) from public.content_items where status = 'new'),
    'stock_left', (select count(*) from public.content_stock where used_at is null),
    'sources_failing', (select count(*) from public.content_sources where enabled and last_error is not null),
    'last_collect', (select max(last_fetched_at) from public.content_sources),
    'last_write_error', (select left(d.return_message, 200) from cron.job_run_details d join cron.job j on j.jobid = d.jobid
                          where j.jobname = 'content-write' and d.status = 'failed' order by d.start_time desc limit 1));
end $$;
revoke all on function public.owner_content_health() from public, anon;
grant execute on function public.owner_content_health() to authenticated;

-- watchdog: tell the owner (inbox + push) when nothing has posted for 12 h or the tick keeps failing
create or replace function private.content_watchdog()
returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_last timestamptz; v_fail int; v_msg text;
begin
  if not coalesce((select (value #>> '{}')::boolean from public.app_config where key = 'content_enabled'), true) then return; end if;
  select id into v_owner from public.profiles where role = 'owner' limit 1;
  if v_owner is null then return; end if;
  select max(created_at) into v_last from public.prompts where auto_kind is not null;
  select count(*) into v_fail from cron.job_run_details d join cron.job j on j.jobid = d.jobid
   where j.jobname = 'publish-due' and d.status = 'failed' and d.start_time > now() - interval '30 minutes';
  if v_fail >= 3 then v_msg := 'The publisher is failing every minute. Open Auto content for details.';
  elsif v_last is null or v_last < now() - interval '12 hours' then v_msg := 'No auto post for over 12 hours. Check Auto content.';
  end if;
  if v_msg is null then return; end if;
  -- at most one alert per 6 hours
  if exists (select 1 from public.notifications where user_id = v_owner and kind = 'system'
              and title = 'Auto content needs attention' and created_at > now() - interval '6 hours') then return; end if;
  perform private.notify(v_owner, 'system', 'Auto content needs attention', v_msg, '{}'::jsonb);
end $$;

do $$ begin
  perform cron.schedule('content-watchdog', '17 * * * *', 'select private.content_watchdog()');
exception when others then raise notice 'pg_cron schedule skipped: %', sqlerrm;
end $$;
