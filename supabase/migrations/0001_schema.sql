-- 0001_schema.sql
-- Core tables, enums, indexes. Access control lives in 0003, behaviour in 0002/0005.

create schema if not exists private;

create type public.user_role     as enum ('owner', 'user');
create type public.prompt_status as enum ('draft', 'scheduled', 'published', 'archived');
create type public.media_kind    as enum ('image', 'video');
create type public.media_status  as enum ('pending', 'ready', 'rejected');

-- ---------------------------------------------------------------------------
-- private.config: secrets / deployment settings. Never exposed through the API.
-- ---------------------------------------------------------------------------
create table private.config (
  key   text primary key,
  value text not null
);

-- ---------------------------------------------------------------------------
-- app_config: runtime tunables, readable by signed-in users, editable by owner.
-- ---------------------------------------------------------------------------
create table public.app_config (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.app_config (key, value) values
  ('comments_enabled',            'true'),
  ('require_vote_to_comment',     'true'),
  ('allow_user_media',            'true'),
  ('allow_user_video',            'true'),
  ('max_images_per_comment',      '4'),
  ('max_videos_per_comment',      '1'),
  ('max_image_bytes',             '10485760'),
  ('max_video_bytes',             '52428800'),
  ('max_video_seconds',           '60'),
  ('vote_change_cooldown_seconds','5'),
  ('max_vote_changes',            '20');

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  email             text not null,
  display_name      text not null check (char_length(display_name) between 1 and 40),
  avatar_url        text,
  role              public.user_role not null default 'user',
  is_banned         boolean not null default false,
  banned_at         timestamptz,
  is_anonymous      boolean not null default true,
  anon_handle       text not null unique,
  handle_changed_at timestamptz,
  onboarded         boolean not null default false,
  theme_pref        text not null default 'system' check (theme_pref in ('system', 'dark', 'light')),
  push_enabled      boolean not null default true,
  created_at        timestamptz not null default now()
);
-- Exactly one owner account may exist.
create unique index profiles_single_owner on public.profiles ((role)) where role = 'owner';

-- ---------------------------------------------------------------------------
-- prompts
-- ---------------------------------------------------------------------------
create table public.prompts (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles (id),
  title        text not null check (char_length(title) between 1 and 140),
  body         text check (body is null or char_length(body) <= 2000),
  category     text check (category is null or char_length(category) <= 30),
  poll_options jsonb not null,
  status       public.prompt_status not null default 'draft',
  scheduled_at timestamptz,
  published_at timestamptz,
  closes_at    timestamptz,
  series_id    uuid,
  created_at   timestamptz not null default now(),
  constraint prompts_scheduled_has_time check (status <> 'scheduled' or scheduled_at is not null)
);

create index prompts_due_idx   on public.prompts (scheduled_at) where status = 'scheduled';
create index prompts_feed_idx  on public.prompts (published_at desc, id desc) where status in ('published', 'archived');
create index prompts_series_idx on public.prompts (series_id) where series_id is not null;

-- ---------------------------------------------------------------------------
-- votes (changeable) + immutable event log for opinion-shift analytics
-- ---------------------------------------------------------------------------
create table public.preference_votes (
  id              uuid primary key default gen_random_uuid(),
  prompt_id       uuid not null references public.prompts (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  selected_option text not null,
  change_count    int not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default clock_timestamp(),
  unique (prompt_id, user_id)
);
create index preference_votes_prompt_idx on public.preference_votes (prompt_id, selected_option);

create table public.vote_events (
  id          bigserial primary key,
  prompt_id   uuid not null references public.prompts (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  from_option text,
  to_option   text not null,
  created_at  timestamptz not null default clock_timestamp()
);
create index vote_events_prompt_idx on public.vote_events (prompt_id, created_at);

-- ---------------------------------------------------------------------------
-- threads
-- ---------------------------------------------------------------------------
create table public.threads (
  id            uuid primary key default gen_random_uuid(),
  prompt_id     uuid not null references public.prompts (id) on delete cascade,
  parent_id     uuid references public.threads (id) on delete cascade,
  author_id     uuid references public.profiles (id) on delete set null,
  content       text not null check (char_length(content) between 1 and 2000),
  stance_option text,
  depth         smallint not null default 0 check (depth between 0 and 4),
  is_hidden     boolean not null default false,
  deleted_at    timestamptz,
  upvotes_count int not null default 0 check (upvotes_count >= 0),
  created_at    timestamptz not null default now(),
  edited_at     timestamptz
);
create index threads_prompt_idx  on public.threads (prompt_id, created_at);
create index threads_parent_idx  on public.threads (parent_id);
create index threads_author_idx  on public.threads (author_id);

create table public.thread_upvotes (
  thread_id  uuid not null references public.threads (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
create index thread_upvotes_user_idx on public.thread_upvotes (user_id);

-- Identity-free change feed for Realtime (clients refetch the row from thread_feed).
create table public.thread_events (
  id         bigserial primary key,
  prompt_id  uuid not null,
  thread_id  uuid not null,
  kind       text not null check (kind in ('insert', 'update')),
  created_at timestamptz not null default now()
);
create index thread_events_created_idx on public.thread_events (created_at);

-- ---------------------------------------------------------------------------
-- media
-- ---------------------------------------------------------------------------
create table public.media (
  id          uuid primary key default gen_random_uuid(),
  uploader_id uuid not null references public.profiles (id) on delete cascade,
  context     text not null check (context in ('thread', 'prompt')),
  prompt_id   uuid references public.prompts (id) on delete cascade,
  thread_id   uuid references public.threads (id) on delete cascade,
  kind        public.media_kind not null,
  storage_path text not null,
  thumb_path  text,
  blurhash    text,
  mime        text not null,
  size_bytes  bigint not null check (size_bytes > 0),
  width       int,
  height      int,
  duration_ms int,
  position    smallint not null default 0,
  status      public.media_status not null default 'pending',
  created_at  timestamptz not null default now(),
  constraint media_single_parent check (num_nonnulls(prompt_id, thread_id) <= 1),
  constraint media_context_parent check (
    (context = 'thread' and prompt_id is null) or (context = 'prompt' and thread_id is null)
  )
);
create index media_thread_idx   on public.media (thread_id) where thread_id is not null;
create index media_prompt_idx   on public.media (prompt_id) where prompt_id is not null;
create index media_path_idx     on public.media (storage_path);
create index media_orphan_idx   on public.media (created_at) where prompt_id is null and thread_id is null;
create index media_uploader_idx on public.media (uploader_id, created_at);

-- ---------------------------------------------------------------------------
-- push + notifications
-- ---------------------------------------------------------------------------
create table public.push_tokens (
  token      text primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  platform   text,
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

create table public.notification_outbox (
  id         bigserial primary key,
  prompt_id  uuid not null references public.prompts (id) on delete cascade,
  state      text not null default 'pending' check (state in ('pending', 'sent', 'failed')),
  attempts   int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index notification_outbox_pending_idx on public.notification_outbox (id) where state = 'pending';

-- ---------------------------------------------------------------------------
-- moderation
-- ---------------------------------------------------------------------------
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  thread_id   uuid not null references public.threads (id) on delete cascade,
  reason      text not null check (reason in ('spam', 'harassment', 'nsfw', 'violence', 'other')),
  details     text check (details is null or char_length(details) <= 500),
  status      text not null default 'open' check (status in ('open', 'resolved')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  unique (reporter_id, thread_id)
);
create index reports_open_idx on public.reports (created_at desc) where status = 'open';

create table public.moderation_actions (
  id               bigserial primary key,
  actor_id         uuid references public.profiles (id) on delete set null,
  action           text not null,
  target_user_id   uuid references public.profiles (id) on delete set null,
  target_thread_id uuid references public.threads (id) on delete set null,
  reason           text,
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- AI discussion briefs (written by the summarize-stance edge function)
-- ---------------------------------------------------------------------------
create table public.prompt_summaries (
  prompt_id     uuid not null references public.prompts (id) on delete cascade,
  stance        text not null,
  summary       text not null,
  comment_count int not null default 0,
  generated_at  timestamptz not null default now(),
  primary key (prompt_id, stance)
);
