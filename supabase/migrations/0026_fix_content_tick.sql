-- 0026: auto-posting stalled because a draft's cover_credit (Wikimedia attribution) exceeded the 120-char CHECK,
-- which aborted private.tick() every minute (no auto posts, no scheduled prompts, no pushes).
-- Fix: sanitise cover fields at publish time, and isolate the content step so it can never block the rest of tick().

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
                              cover_url, cover_credit, video_id, video_short, source_name, source_url, auto_kind)
  values (v_owner, d.title, d.body, d.category, d.poll_options, 'scheduled', now(),
          now() + make_interval(hours => case when v_kind = 'daily' then v_hours * 2 else v_hours end),
          case when d.cover_url ~ '^https://(i\.ytimg\.com|img\.youtube\.com|upload\.wikimedia\.org|images\.pexels\.com|images\.unsplash\.com)/' then d.cover_url end,
          left(d.cover_credit, 120), d.video_id, d.video_short, d.source_name, d.source_url, v_kind)
  returning id into v_pid;

  update public.content_drafts set status = 'published', prompt_id = v_pid where id = d.id;
  return 1;
end $function$;

create or replace function private.tick()
returns void language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform private.content_publish_due();
  exception when others then
    -- a poison draft must not block the queue: reject the next one and move on
    raise warning 'content_publish_due failed: %', sqlerrm;
    update public.content_drafts set status = 'rejected'
     where id = (select id from public.content_drafts where status = 'approved' and publish_after <= now()
                 order by created_at limit 1);
  end;
  perform private.publish_due_prompts();
  if exists (select 1 from public.notification_outbox where state = 'pending' and attempts < 5)
     or exists (select 1 from public.notifications
                 where pushed = false and kind <> 'new_prompt' and created_at > now() - interval '1 hour') then
    perform private.invoke_function('send-push');
  end if;
end $$;
