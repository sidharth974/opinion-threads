-- 0014_spotlight.sql
-- Guest owners ("Spotlight"): each week the most active eligible member earns one prompt of their own.
-- Rules (docs/PRODUCT.md): weekly score = votes*1 + comments*3 + replies*2 + upvotes received (max 5 per
-- comment); eligible = account >= 7 days, not banned, streak >= 3 days, no Spotlight in the last 28 days.
-- The winner has 72 hours to publish ONE prompt; if they don't, it passes to the next-ranked member
-- (max 3 attempts a week). No dashboard: they only get notifications and a simple "post" screen.
create table public.spotlights (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  week_start date not null,
  score      int not null,
  streak     int not null,
  status     text not null default 'active' check (status in ('active', 'used', 'expired')),
  expires_at timestamptz not null,
  prompt_id  uuid references public.prompts (id) on delete set null,
  reminded   boolean not null default false,
  created_at timestamptz not null default now(),
  unique (week_start, user_id)
);
create unique index spotlights_one_active on public.spotlights ((status)) where status = 'active';
create index spotlights_user_idx on public.spotlights (user_id, created_at desc);
alter table public.spotlights enable row level security;  -- no policies: read via my_spotlight, write via functions

create view public.my_spotlight as
select s.id, s.status, s.expires_at, s.score, s.streak
  from public.spotlights s
 where auth.uid() is not null and s.user_id = auth.uid() and s.status = 'active' and s.expires_at > now();
grant select on public.my_spotlight to authenticated;

-- Current activity streak: consecutive days (ending today or yesterday) with a vote or a comment.
create function private.activity_streak(p_user uuid)
returns int language sql stable security definer set search_path = '' as $$
  with days as (
    select distinct (created_at at time zone 'utc')::date as d from public.preference_votes where user_id = p_user
    union
    select distinct (created_at at time zone 'utc')::date from public.threads where author_id = p_user
  ), grp as (
    select d, d - (row_number() over (order by d))::int as g from days
  ), latest as (
    select g, count(*) as n, max(d) as last_day from grp group by g order by max(d) desc limit 1
  )
  select coalesce((select n::int from latest where last_day >= (now() at time zone 'utc')::date - 1), 0)
$$;

-- Weekly leaderboard for the trailing 7 days, restricted to eligible members.
create function private.spotlight_candidates()
returns table (user_id uuid, score int, streak int)
language sql stable security definer set search_path = '' as $$
  with since as (select now() - interval '7 days' as t),
  pts as (
    select v.user_id, 1 as p from public.preference_votes v, since where v.created_at >= since.t
    union all
    select t.author_id, case when t.parent_id is null then 3 else 2 end
      from public.threads t, since where t.author_id is not null and t.deleted_at is null and t.created_at >= since.t
    union all
    select c.author_id, least(c.n, 5)
      from (select t.author_id, count(*)::int as n
              from public.thread_upvotes u join public.threads t on t.id = u.thread_id, since
             where u.created_at >= since.t and t.author_id is not null and t.author_id <> u.user_id
             group by t.id, t.author_id) c
  ), scored as (select p.user_id, sum(p.p)::int as score from pts p group by p.user_id)
  select s.user_id, s.score, private.activity_streak(s.user_id)
    from scored s join public.profiles pr on pr.id = s.user_id
   where pr.role = 'user' and not pr.is_banned and pr.created_at <= now() - interval '7 days'
     and not exists (select 1 from public.spotlights sp where sp.user_id = s.user_id and sp.created_at > now() - interval '28 days')
     and private.activity_streak(s.user_id) >= 3
   order by s.score desc, 3 desc, random()
$$;

-- Hourly: expire stale Spotlights, remind, and draw when due.
create function private.spotlight_tick()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_week date := date_trunc('week', now() at time zone 'utc')::date;
  v_count int; v_last text; c record; w record;
begin
  update public.spotlights set status = 'expired' where status = 'active' and expires_at <= now();

  for w in select * from public.spotlights where status = 'active' and not reminded and expires_at <= now() + interval '24 hours' loop
    perform private.notify(w.user_id, 'spotlight_reminder', 'Your Spotlight ends soon',
      'Post your prompt before it passes to someone else.', jsonb_build_object('spotlight_id', w.id));
    update public.spotlights set reminded = true where id = w.id;
  end loop;

  if exists (select 1 from public.spotlights where status = 'active') then return; end if;
  select count(*), (array_agg(status order by created_at desc))[1] into v_count, v_last
    from public.spotlights where week_start = v_week;
  if v_count > 0 and not (v_last = 'expired' and v_count < 3) then return; end if;

  select * into c from private.spotlight_candidates()
   where user_id not in (select sp.user_id from public.spotlights sp where sp.week_start = v_week) limit 1;
  if not found then return; end if;

  insert into public.spotlights (user_id, week_start, score, streak, expires_at)
  values (c.user_id, v_week, c.score, c.streak, now() + interval '72 hours');
  perform private.notify(c.user_id, 'spotlight_won', 'You won the Spotlight',
    'You were this week''s most active member. Post one prompt in the next 72 hours.',
    jsonb_build_object('route', 'spotlight'));
end $$;

-- The winner publishes their one prompt. 2-4 options, closes after 48 h. Reuses the normal publish path
-- (so every member gets the "new prompt" notification); the real owner is told and can archive it.
create function public.spotlight_create_prompt(p_title text, p_body text, p_category text, p_options text[])
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); s public.spotlights; v_title text := btrim(coalesce(p_title, ''));
  v_opts jsonb; v_id uuid; v_owner uuid; i int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;
  select * into s from public.spotlights where user_id = v_uid and status = 'active' and expires_at > now() for update;
  if not found then raise exception 'no_spotlight'; end if;
  if char_length(v_title) not between 1 and 140 then raise exception 'invalid_title'; end if;
  if p_options is null or cardinality(p_options) not between 2 and 4 then raise exception 'invalid_options'; end if;
  v_opts := '[]'::jsonb;
  for i in 1 .. cardinality(p_options) loop
    if char_length(btrim(p_options[i])) not between 1 and 60 then raise exception 'invalid_options'; end if;
    v_opts := v_opts || jsonb_build_object('id', (array['a', 'b', 'c', 'd'])[i], 'label', btrim(p_options[i]));
  end loop;

  insert into public.prompts (owner_id, title, body, category, poll_options, status, closes_at)
  values (v_uid, v_title, nullif(btrim(coalesce(p_body, '')), ''), nullif(btrim(coalesce(p_category, '')), ''),
          v_opts, 'published', now() + interval '48 hours')
  returning id into v_id;

  update public.spotlights set status = 'used', prompt_id = v_id where id = s.id;
  select id into v_owner from public.profiles where role = 'owner' limit 1;
  perform private.notify(v_owner, 'spotlight_post', 'A guest published a prompt', left(v_title, 140),
    jsonb_build_object('prompt_id', v_id));
  return v_id;
end $$;
revoke all on function public.spotlight_create_prompt(text, text, text, text[]) from public, anon;
grant execute on function public.spotlight_create_prompt(text, text, text, text[]) to authenticated;

-- Deleting a guest's account must not be blocked by the prompt they wrote: hand it to the owner.
create or replace function public.anonymize_user(p_user uuid)
returns table (bucket text, path text, thumb_path text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if exists (select 1 from public.profiles where id = p_user and role = 'owner') then
    raise exception 'cannot_delete_owner';
  end if;
  update public.prompts set owner_id = (select id from public.profiles where role = 'owner' limit 1)
   where owner_id = p_user;
  return query
    select case m.context when 'thread' then 'thread-media' else 'prompt-media' end,
           m.storage_path, m.thumb_path
      from public.media m where m.uploader_id = p_user;
  update public.threads set deleted_at = now(), content = '[deleted]'
   where author_id = p_user and deleted_at is null;
  delete from public.media where uploader_id = p_user;
end $$;

do $$
begin
  perform cron.schedule('spotlight-tick', '5 * * * *', 'select private.spotlight_tick()');
exception when others then raise notice 'pg_cron schedule skipped: %', sqlerrm;
end $$;
