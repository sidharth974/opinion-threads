-- Automated content pipeline: collect topics (RSS, YouTube channels, Wikipedia, Hacker News) every 10 minutes,
-- have an AI draft neutral polls hourly, and publish them on a throttled schedule.
-- Clients never touch these tables; the edge functions use the service role and the owner uses RPCs below.

-- ---------------------------------------------------------------------------
-- prompt cover, credit and source (hotlinked from licensed/embeddable origins only)
-- ---------------------------------------------------------------------------
alter table public.prompts
  add column cover_url    text check (cover_url is null or cover_url ~ '^https://(i\.ytimg\.com|img\.youtube\.com|upload\.wikimedia\.org|images\.pexels\.com|images\.unsplash\.com)/'),
  add column cover_credit text check (cover_credit is null or char_length(cover_credit) <= 120),
  add column video_id     text check (video_id is null or video_id ~ '^[A-Za-z0-9_-]{11}$'),
  add column source_name  text check (source_name is null or char_length(source_name) <= 80),
  add column source_url   text check (source_url is null or source_url ~ '^https://'),
  add column auto_kind    text check (auto_kind in ('daily', 'quick'));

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
  , p.cover_url
  , p.cover_credit
  , p.video_id
  , p.source_name
  , p.source_url
  , p.auto_kind
from public.prompts p
where p.status in ('published', 'archived')
  and auth.uid() is not null;

-- Quick polls (up to ~10 a day) must not push-notify every member; only the day's main question does.
create or replace function private.prompts_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.auto_kind = 'quick' then return null; end if;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status in ('draft', 'scheduled')) then
    insert into public.notification_outbox (prompt_id) values (new.id);
    insert into public.notifications (user_id, kind, title, body, data, pushed)
    select p.id, 'new_prompt', 'New prompt', left(new.title, 140),
           jsonb_build_object('prompt_id', new.id), true
      from public.profiles p
     where p.role = 'user' and not p.is_banned;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- sources, collected items, drafts, stock
-- ---------------------------------------------------------------------------
create table public.content_sources (
  id                  uuid primary key default gen_random_uuid(),
  kind                text not null check (kind in ('rss', 'youtube_channel', 'wikipedia', 'hackernews')),
  name                text not null,
  url                 text,
  handle              text,           -- YouTube @handle; channel_id is resolved on first fetch
  channel_id          text,
  category            text,
  enabled             boolean not null default true,
  fetch_every_minutes int not null default 10 check (fetch_every_minutes >= 5),
  last_fetched_at     timestamptz,
  last_error          text,
  fail_count          int not null default 0,
  created_at          timestamptz not null default now()
);

create table public.content_items (
  id            uuid primary key default gen_random_uuid(),
  source_id     uuid not null references public.content_sources (id) on delete cascade,
  external_id   text not null,
  title         text not null,
  url           text,
  summary       text,
  category      text,
  thumbnail_url text,
  video_id      text,
  credit        text,
  published_at  timestamptz,
  fetched_at    timestamptz not null default now(),
  status        text not null default 'new' check (status in ('new', 'drafted', 'skipped')),
  unique (source_id, external_id)
);
create index content_items_new_idx on public.content_items (fetched_at desc) where status = 'new';

create table public.content_drafts (
  id            uuid primary key default gen_random_uuid(),
  item_id       uuid references public.content_items (id) on delete set null,
  title         text not null check (char_length(title) between 1 and 140),
  body          text check (body is null or char_length(body) <= 600),
  category      text,
  poll_options  jsonb not null,
  cover_url     text,
  cover_credit  text,
  video_id      text,
  source_name   text,
  source_url    text,
  origin        text not null default 'ai' check (origin in ('ai', 'stock')),
  status        text not null default 'approved' check (status in ('pending', 'approved', 'rejected', 'published')),
  prompt_id     uuid references public.prompts (id) on delete set null,
  publish_after timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
create index content_drafts_ready_idx on public.content_drafts (created_at) where status = 'approved';

create table public.content_stock (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  body         text,
  category     text,
  poll_options jsonb not null,
  used_at      timestamptz
);

alter table public.content_sources enable row level security;
alter table public.content_items   enable row level security;
alter table public.content_drafts  enable row level security;
alter table public.content_stock   enable row level security;
revoke all on public.content_sources, public.content_items, public.content_drafts, public.content_stock from anon, authenticated;

-- ---------------------------------------------------------------------------
-- settings (owner can change them from the app; readable like the rest of app_config)
-- ---------------------------------------------------------------------------
insert into public.app_config (key, value) values
  ('content_enabled',        'true'::jsonb),
  ('content_auto_publish',   'true'::jsonb),   -- false: drafts wait as 'pending' for owner approval
  ('content_daily_cap',      '10'::jsonb),     -- most auto polls per IST day
  ('content_min_gap_minutes','45'::jsonb),     -- spacing between auto polls
  ('content_quick_hours',    '24'::jsonb),     -- quick polls close after this long
  ('content_min_avg_votes',  '15'::jsonb),     -- below this average the daily cap drops to 4 (throttle)
  ('content_blocked_words',  '["election","vote bank","bjp","congress","modi","rahul gandhi","kejriwal","hindu","muslim","christian","sikh","caste","communis","terror","riot","lynch","murder","rape","suicide","killed","dead","dies","death","accident","crash","blast","shot","attack","war","army","kashmir","manipur","covid","cancer","abuse","scam"]'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- publisher: one auto poll at a time, spaced out, throttled by recent engagement
-- ---------------------------------------------------------------------------
create or replace function private.content_publish_due()
returns int language plpgsql security definer set search_path = '' as $$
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
                              cover_url, cover_credit, video_id, source_name, source_url, auto_kind)
  values (v_owner, d.title, d.body, d.category, d.poll_options, 'scheduled', now(),
          now() + make_interval(hours => case when v_kind = 'daily' then v_hours * 2 else v_hours end),
          d.cover_url, d.cover_credit, d.video_id, d.source_name, d.source_url, v_kind)
  returning id into v_pid;

  update public.content_drafts set status = 'published', prompt_id = v_pid where id = d.id;
  return 1;
end $$;

-- tick (every minute): auto content first, then due prompts and pushes (extends the 0018 body)
create or replace function private.tick()
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.content_publish_due();
  perform private.publish_due_prompts();
  if exists (select 1 from public.notification_outbox where state = 'pending' and attempts < 5)
     or exists (select 1 from public.notifications
                 where pushed = false and kind <> 'new_prompt' and created_at > now() - interval '1 hour') then
    perform private.invoke_function('send-push');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- schedules
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('content-collect', '*/10 * * * *', $c$select private.invoke_function('content-collect')$c$);
    perform cron.schedule('content-write',   '12 * * * *',   $c$select private.invoke_function('content-write')$c$);
  end if;
end $$;

-- housekeeping: old collected items and finished drafts
create or replace function private.content_cleanup()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.content_items where fetched_at < now() - interval '14 days';
  delete from public.content_drafts where status in ('rejected', 'published') and created_at < now() - interval '30 days';
end $$;
create or replace function private.hourly()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.thread_events where created_at < now() - interval '1 day';
  delete from public.notification_outbox where state <> 'pending' and created_at < now() - interval '30 days';
  perform private.content_cleanup();
  perform private.invoke_function('media-cleanup');
end $$;

-- ---------------------------------------------------------------------------
-- owner RPCs
-- ---------------------------------------------------------------------------
create or replace function public.owner_content_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_day timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'enabled',        coalesce((select (value #>> '{}')::boolean from public.app_config where key = 'content_enabled'), true),
    'auto_publish',   coalesce((select (value #>> '{}')::boolean from public.app_config where key = 'content_auto_publish'), true),
    'daily_cap',      coalesce((select (value #>> '{}')::int from public.app_config where key = 'content_daily_cap'), 10),
    'published_today',(select count(*) from public.prompts where auto_kind is not null and created_at >= v_day),
    'queued',         (select count(*) from public.content_drafts where status in ('approved', 'pending')),
    'new_items',      (select count(*) from public.content_items where status = 'new'),
    'stock_left',     (select count(*) from public.content_stock where used_at is null),
    'sources_on',     (select count(*) from public.content_sources where enabled),
    'last_collect',   (select max(last_fetched_at) from public.content_sources));
end $$;

create or replace function public.owner_list_content_drafts(p_status text default 'approved', p_limit int default 30)
returns setof public.content_drafts
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  return query select * from public.content_drafts
   where status = p_status order by created_at desc limit least(greatest(p_limit, 1), 100);
end $$;

create or replace function public.owner_review_draft(p_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  if p_action = 'reject' then
    update public.content_drafts set status = 'rejected' where id = p_id and status in ('approved', 'pending');
  elsif p_action = 'approve' then
    update public.content_drafts set status = 'approved' where id = p_id and status = 'pending';
  else
    raise exception 'invalid_action';
  end if;
end $$;

create or replace function public.owner_set_content_setting(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  if p_key not in ('content_enabled', 'content_auto_publish', 'content_daily_cap', 'content_min_gap_minutes',
                   'content_quick_hours', 'content_min_avg_votes', 'content_blocked_words') then
    raise exception 'unknown_setting';
  end if;
  update public.app_config set value = p_value where key = p_key;
end $$;

create or replace function public.owner_list_content_sources()
returns table (id uuid, kind text, name text, handle text, category text, enabled boolean, last_fetched_at timestamptz, last_error text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  return query select s.id, s.kind, s.name, s.handle, s.category, s.enabled, s.last_fetched_at, s.last_error
                 from public.content_sources s order by s.kind, s.category, s.name;
end $$;

create or replace function public.owner_set_content_source(p_id uuid, p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  update public.content_sources set enabled = p_enabled where id = p_id;
end $$;

create or replace function public.owner_add_content_source(p_kind text, p_name text, p_url text, p_handle text, p_category text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  insert into public.content_sources (kind, name, url, handle, category)
  values (p_kind, btrim(p_name), nullif(btrim(p_url), ''), nullif(btrim(p_handle), ''), nullif(btrim(p_category), ''))
  returning id into v;
  return v;
end $$;

revoke all on function public.owner_content_overview(), public.owner_list_content_drafts(text, int), public.owner_review_draft(uuid, text),
  public.owner_set_content_setting(text, jsonb), public.owner_list_content_sources(), public.owner_set_content_source(uuid, boolean),
  public.owner_add_content_source(text, text, text, text, text) from public, anon;
grant execute on function public.owner_content_overview(), public.owner_list_content_drafts(text, int), public.owner_review_draft(uuid, text),
  public.owner_set_content_setting(text, jsonb), public.owner_list_content_sources(), public.owner_set_content_source(uuid, boolean),
  public.owner_add_content_source(text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- starter sources (edit from the owner screen or the table; YouTube ones need YOUTUBE_API_KEY)
-- ---------------------------------------------------------------------------
insert into public.content_sources (kind, name, url, handle, category) values
  ('rss', 'Google News · Sports',        'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=en-IN&gl=IN&ceid=IN:en', null, 'Sports'),
  ('rss', 'Google News · Entertainment', 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=en-IN&gl=IN&ceid=IN:en', null, 'Entertainment'),
  ('rss', 'Google News · Technology',    'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-IN&gl=IN&ceid=IN:en', null, 'Tech'),
  ('rss', 'Google News · Business',      'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-IN&gl=IN&ceid=IN:en', null, 'Money'),
  ('rss', 'Google News · Science',       'https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=en-IN&gl=IN&ceid=IN:en', null, 'Science'),
  ('rss', 'Google News · Health',        'https://news.google.com/rss/headlines/section/topic/HEALTH?hl=en-IN&gl=IN&ceid=IN:en', null, 'Lifestyle'),
  ('rss', 'The Hindu · Sport',           'https://www.thehindu.com/sport/feeder/default.rss', null, 'Sports'),
  ('rss', 'The Hindu · Entertainment',   'https://www.thehindu.com/entertainment/feeder/default.rss', null, 'Entertainment'),
  ('rss', 'The Hindu · Technology',      'https://www.thehindu.com/sci-tech/technology/feeder/default.rss', null, 'Tech'),
  ('rss', 'The Hindu · Business',        'https://www.thehindu.com/business/feeder/default.rss', null, 'Money'),
  ('rss', 'NDTV Sports',                 'https://feeds.feedburner.com/ndtvsports-latest', null, 'Sports'),
  ('wikipedia', 'Wikipedia · most read', null, null, null),
  ('hackernews', 'Hacker News',          null, null, 'Tech'),
  ('youtube_channel', 'IPL',             null, '@IPL', 'Sports'),
  ('youtube_channel', 'ICC',             null, '@icc', 'Sports'),
  ('youtube_channel', 'ESPNcricinfo',    null, '@espncricinfo', 'Sports'),
  ('youtube_channel', 'Netflix India',   null, '@NetflixIndia', 'Entertainment'),
  ('youtube_channel', 'Prime Video India', null, '@primevideoin', 'Entertainment'),
  ('youtube_channel', 'Beebom',          null, '@Beebom', 'Tech'),
  ('youtube_channel', 'Technical Guruji', null, '@TechnicalGuruji', 'Tech'),
  ('youtube_channel', 'BB Ki Vines',     null, '@BBKiVines', 'Comedy'),
  ('youtube_channel', 'Amit Bhadana',    null, '@AmitBhadana', 'Comedy'),
  ('youtube_channel', 'Ankur Warikoo',   null, '@warikoo', 'Money'),
  ('youtube_channel', 'Pranjal Kamra',   null, '@PranjalKamra', 'Money');

-- ---------------------------------------------------------------------------
-- stock fallback questions (neutral, evergreen, non-political). Remove or add rows any time.
-- ---------------------------------------------------------------------------
insert into public.content_stock (title, body, category, poll_options) values
  ('Is a 4-day work week the future?', 'Some companies already test it. Fewer days, same pay.', 'Money', '[{"id":"a","label":"Yes, switch now"},{"id":"b","label":"No, 5 days works"},{"id":"c","label":"Depends on the job"}]'),
  ('Biryani or pizza for a party?', 'You are ordering for 10 friends.', 'Food', '[{"id":"a","label":"Biryani"},{"id":"b","label":"Pizza"}]'),
  ('Is IPL better than international cricket?', 'Pick the one you would never miss.', 'Sports', '[{"id":"a","label":"IPL"},{"id":"b","label":"International"},{"id":"c","label":"Both equal"}]'),
  ('Should college attendance be compulsory?', 'Many colleges still require 75 percent.', 'College', '[{"id":"a","label":"Yes"},{"id":"b","label":"No"},{"id":"c","label":"Only for practicals"}]'),
  ('Best way to start your day?', 'Be honest.', 'Lifestyle', '[{"id":"a","label":"Chai"},{"id":"b","label":"Coffee"},{"id":"c","label":"Neither, straight to work"}]'),
  ('OTT or movie theatre?', 'Where do you prefer to watch a new release?', 'Entertainment', '[{"id":"a","label":"Theatre"},{"id":"b","label":"OTT at home"}]'),
  ('Is it okay to leave a job without another offer?', 'Burnout versus security.', 'Money', '[{"id":"a","label":"Yes, health first"},{"id":"b","label":"No, get an offer first"}]'),
  ('Which is the better phone choice for most people?', 'Think value for money.', 'Tech', '[{"id":"a","label":"Android"},{"id":"b","label":"iPhone"}]'),
  ('Would you rather save or invest your first salary?', 'Think about the first three months.', 'Money', '[{"id":"a","label":"Save it"},{"id":"b","label":"Invest it"},{"id":"c","label":"Spend some, save some"}]'),
  ('Is a Bollywood remake ever better than the original?', 'Be fair to both.', 'Entertainment', '[{"id":"a","label":"Yes, sometimes"},{"id":"b","label":"Never"}]'),
  ('Early bird or night owl?', 'When are you most productive?', 'Lifestyle', '[{"id":"a","label":"Early bird"},{"id":"b","label":"Night owl"}]'),
  ('Should schools teach money management?', 'Budgeting, saving and investing basics.', 'College', '[{"id":"a","label":"Yes, from class 8"},{"id":"b","label":"Not in school"}]'),
  ('Best cricket format?', 'Pick your favourite.', 'Sports', '[{"id":"a","label":"Test"},{"id":"b","label":"ODI"},{"id":"c","label":"T20"}]'),
  ('Is working from home better than the office?', 'For you personally.', 'Money', '[{"id":"a","label":"Home"},{"id":"b","label":"Office"},{"id":"c","label":"Hybrid"}]'),
  ('Dosa or paratha for breakfast?', 'Pick one for life.', 'Food', '[{"id":"a","label":"Dosa"},{"id":"b","label":"Paratha"}]'),
  ('Do you trust online reviews before buying?', 'Phones, shoes, restaurants, everything.', 'Tech', '[{"id":"a","label":"Always"},{"id":"b","label":"Sometimes"},{"id":"c","label":"Not really"}]'),
  ('Is gaming a real career?', 'Streaming, esports, game design.', 'Entertainment', '[{"id":"a","label":"Yes"},{"id":"b","label":"Only for a few"},{"id":"c","label":"No"}]'),
  ('Is it rude to leave a group chat without saying anything?', 'Be honest about what you do.', 'Lifestyle', '[{"id":"a","label":"Rude"},{"id":"b","label":"Totally fine"}]'),
  ('Which matters more in a first job?', 'Pick the one you would choose.', 'Money', '[{"id":"a","label":"Salary"},{"id":"b","label":"Learning"},{"id":"c","label":"Work-life balance"}]'),
  ('Should kids get smartphones before 14?', 'Parents, siblings, students, all welcome.', 'Tech', '[{"id":"a","label":"Yes"},{"id":"b","label":"No"},{"id":"c","label":"Basic phone only"}]'),
  ('Chai with biscuits or chai with samosa?', 'Rainy evening choice.', 'Food', '[{"id":"a","label":"Biscuits"},{"id":"b","label":"Samosa"}]'),
  ('Do sequels ruin great films?', 'Think of your favourite franchise.', 'Entertainment', '[{"id":"a","label":"Often"},{"id":"b","label":"Rarely"}]'),
  ('Best way to study for exams?', 'What really works for you?', 'College', '[{"id":"a","label":"Last-minute push"},{"id":"b","label":"Steady daily study"},{"id":"c","label":"Group study"}]'),
  ('Is cricket too dominant in Indian sports?', 'Do other sports get a fair chance?', 'Sports', '[{"id":"a","label":"Yes"},{"id":"b","label":"No"},{"id":"c","label":"It is changing"}]'),
  ('Should you tell friends your salary?', 'Openness or privacy?', 'Money', '[{"id":"a","label":"Yes"},{"id":"b","label":"No"}]'),
  ('Is a long drive better than a flight?', 'Distance under 800 km.', 'Lifestyle', '[{"id":"a","label":"Drive"},{"id":"b","label":"Fly"}]'),
  ('Are podcasts better than reels for learning?', 'Where do you actually learn something?', 'Tech', '[{"id":"a","label":"Podcasts"},{"id":"b","label":"Reels"},{"id":"c","label":"Neither"}]'),
  ('Rainy day plan: movie marathon or long walk?', 'Pick one.', 'Lifestyle', '[{"id":"a","label":"Movie marathon"},{"id":"b","label":"Long walk"}]'),
  ('Is school friendship the strongest kind?', 'Or do later friends matter more?', 'Lifestyle', '[{"id":"a","label":"School friends"},{"id":"b","label":"College or work friends"}]'),
  ('Do you finish a series or drop it halfway?', 'Honestly.', 'Entertainment', '[{"id":"a","label":"Always finish"},{"id":"b","label":"Drop if bored"}]');
