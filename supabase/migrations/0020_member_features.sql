-- 0020_member_features.sql
-- Member-facing features: prompt suggestions (community queue), "changed my mind" reaction, predictions,
-- bookmarks, member stats/badges, opt-in weekly leaderboard. All writes go through RPCs; reads through views.

-- ---------------------------------------------------------------------------
-- "Changed my mind" is a reaction
-- ---------------------------------------------------------------------------
alter table public.thread_reactions drop constraint if exists thread_reactions_reaction_check;
alter table public.thread_reactions add constraint thread_reactions_reaction_check check (reaction in
  ('dislike', 'love', 'laugh', 'wow', 'sad', 'fire', 'party', 'idea', 'think', 'clap', 'mind'));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('new_prompt', 'reply', 'reaction', 'upvote', 'spotlight_won', 'spotlight_reminder', 'spotlight_post',
   'streak', 'suggestion', 'system'));

alter table public.profiles add column show_on_leaderboard boolean not null default false;
grant update (show_on_leaderboard) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Prompt suggestions
-- ---------------------------------------------------------------------------
create table public.prompt_suggestions (
  id            uuid primary key default gen_random_uuid(),
  author_id     uuid not null references public.profiles (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 140),
  body          text check (body is null or char_length(body) <= 500),
  category      text check (category is null or char_length(category) <= 30),
  poll_options  jsonb not null,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  votes_count   int not null default 0 check (votes_count >= 0),
  prompt_id     uuid references public.prompts (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index prompt_suggestions_status_idx on public.prompt_suggestions (status, votes_count desc, created_at desc);
create table public.suggestion_votes (
  suggestion_id uuid not null references public.prompt_suggestions (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (suggestion_id, user_id)
);
alter table public.prompt_suggestions enable row level security;
alter table public.suggestion_votes enable row level security;

-- Members see pending suggestions (to vote) and their own; the owner sees everything plus the author.
create view public.suggestions_view as
select s.id, s.title, s.body, s.category, s.poll_options, s.status, s.votes_count, s.created_at, s.prompt_id,
       (s.author_id = auth.uid()) as is_mine,
       exists (select 1 from public.suggestion_votes v where v.suggestion_id = s.id and v.user_id = auth.uid()) as my_vote,
       case when private.is_owner() then s.author_id end as author_id,
       case when private.is_owner() then (select pr.display_name from public.profiles pr where pr.id = s.author_id) end as author_name
  from public.prompt_suggestions s
 where auth.uid() is not null
   and (s.status = 'pending' or s.author_id = auth.uid() or private.is_owner());
grant select on public.suggestions_view to authenticated;

create function public.suggest_prompt(p_title text, p_body text, p_category text, p_options text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_opts jsonb; v_id uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;
  if (select count(*) from public.prompt_suggestions where author_id = v_uid and created_at > now() - interval '1 day') >= 3 then
    raise exception 'suggestion_limit';
  end if;
  if (select count(*) from public.prompt_suggestions where author_id = v_uid and status = 'pending') >= 5 then
    raise exception 'too_many_pending';
  end if;
  select jsonb_agg(jsonb_build_object('id', 'o' || x.ord, 'label', btrim(x.label)) order by x.ord)
    into v_opts from unnest(p_options) with ordinality as x (label, ord) where btrim(x.label) <> '';
  if v_opts is null or not private.valid_poll_options(v_opts) then raise exception 'invalid_options'; end if;
  insert into public.prompt_suggestions (author_id, title, body, category, poll_options)
  values (v_uid, btrim(p_title), nullif(btrim(coalesce(p_body, '')), ''), nullif(btrim(coalesce(p_category, '')), ''), v_opts)
  returning id into v_id;
  return v_id;
end $$;

create function public.toggle_suggestion_vote(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_on boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;
  if not exists (select 1 from public.prompt_suggestions where id = p_id and status = 'pending') then
    raise exception 'suggestion_unavailable';
  end if;
  if exists (select 1 from public.suggestion_votes where suggestion_id = p_id and user_id = v_uid) then
    delete from public.suggestion_votes where suggestion_id = p_id and user_id = v_uid;
    v_on := false;
  else
    insert into public.suggestion_votes (suggestion_id, user_id) values (p_id, v_uid);
    v_on := true;
  end if;
  update public.prompt_suggestions set votes_count = (select count(*) from public.suggestion_votes where suggestion_id = p_id) where id = p_id;
  return v_on;
end $$;

create function public.withdraw_suggestion(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.prompt_suggestions where id = p_id and author_id = auth.uid() and status = 'pending';
end $$;

-- Owner: approve (creates a DRAFT prompt to edit and schedule) or reject; the author is notified either way.
create function public.owner_review_suggestion(p_id uuid, p_approve boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.prompt_suggestions; v_prompt uuid;
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  select * into s from public.prompt_suggestions where id = p_id and status = 'pending' for update;
  if not found then raise exception 'suggestion_unavailable'; end if;
  if p_approve then
    insert into public.prompts (owner_id, title, body, category, poll_options, status)
    values (auth.uid(), s.title, s.body, s.category, s.poll_options, 'draft') returning id into v_prompt;
    update public.prompt_suggestions set status = 'approved', prompt_id = v_prompt where id = p_id;
    perform private.notify(s.author_id, 'suggestion', 'Your prompt idea was picked', left(s.title, 140),
      jsonb_build_object('suggestion_id', p_id));
  else
    update public.prompt_suggestions set status = 'rejected' where id = p_id;
    perform private.notify(s.author_id, 'suggestion', 'Your prompt idea wasn''t picked this time', left(s.title, 140),
      jsonb_build_object('suggestion_id', p_id));
  end if;
  return v_prompt;
end $$;

-- ---------------------------------------------------------------------------
-- Bookmarks
-- ---------------------------------------------------------------------------
create table public.prompt_bookmarks (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  prompt_id  uuid not null references public.prompts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, prompt_id)
);
alter table public.prompt_bookmarks enable row level security;
create view public.my_bookmarks as
  select b.prompt_id, b.created_at from public.prompt_bookmarks b where b.user_id = auth.uid();
grant select on public.my_bookmarks to authenticated;

create function public.toggle_bookmark(p_prompt uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.prompt_bookmarks where user_id = v_uid and prompt_id = p_prompt) then
    delete from public.prompt_bookmarks where user_id = v_uid and prompt_id = p_prompt;
    return false;
  end if;
  if not exists (select 1 from public.prompts where id = p_prompt and status in ('published', 'archived')) then
    raise exception 'prompt_unavailable';
  end if;
  insert into public.prompt_bookmarks (user_id, prompt_id) values (v_uid, p_prompt);
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- Predictions: guess the winning option BEFORE voting
-- ---------------------------------------------------------------------------
create table public.predictions (
  prompt_id  uuid not null references public.prompts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  option_id  text not null,
  created_at timestamptz not null default now(),
  primary key (prompt_id, user_id)
);
alter table public.predictions enable row level security;
create view public.my_predictions as
  select p.prompt_id, p.option_id from public.predictions p where p.user_id = auth.uid();
grant select on public.my_predictions to authenticated;

create function public.submit_prediction(p_prompt uuid, p_option text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;
  if not exists (select 1 from public.prompts p
                  where p.id = p_prompt and p.status = 'published' and (p.closes_at is null or p.closes_at > now())
                    and exists (select 1 from jsonb_array_elements(p.poll_options) o where o ->> 'id' = p_option)) then
    raise exception 'prompt_unavailable';
  end if;
  if exists (select 1 from public.preference_votes where prompt_id = p_prompt and user_id = v_uid) then
    raise exception 'already_voted';
  end if;
  insert into public.predictions (prompt_id, user_id, option_id) values (p_prompt, v_uid, p_option)
    on conflict (prompt_id, user_id) do update set option_id = excluded.option_id, created_at = now();
end $$;

-- ---------------------------------------------------------------------------
-- Stats (badges + level are derived on the client from these numbers)
-- ---------------------------------------------------------------------------
create function public.get_my_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_votes int; v_comments int; v_minds int; v_likes int; v_popular int; v_pred int; v_hit int; v_streak int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select count(*) into v_votes from public.preference_votes where user_id = v_uid;
  select count(*) into v_comments from public.threads where author_id = v_uid and deleted_at is null;
  select count(*) into v_minds from public.thread_reactions r join public.threads t on t.id = r.thread_id
    where t.author_id = v_uid and r.reaction = 'mind' and r.user_id <> v_uid;
  select count(*) into v_likes from public.thread_upvotes u join public.threads t on t.id = u.thread_id
    where t.author_id = v_uid and u.user_id <> v_uid;
  select count(*) into v_popular from public.threads where author_id = v_uid and deleted_at is null and upvotes_count >= 5;
  with closed as (
    select pr.prompt_id, pr.option_id, p.id,
           (select v.selected_option from public.preference_votes v where v.prompt_id = p.id
             group by v.selected_option order by count(*) desc limit 1) as winner,
           (select count(*) from public.preference_votes v where v.prompt_id = p.id and v.selected_option = pr.option_id) as mine_n,
           (select max(c) from (select count(*) c from public.preference_votes v where v.prompt_id = p.id group by v.selected_option) z) as top_n
      from public.predictions pr join public.prompts p on p.id = pr.prompt_id
     where pr.user_id = v_uid and (p.status = 'archived' or (p.closes_at is not null and p.closes_at < now()))
  )
  select count(*), count(*) filter (where mine_n = top_n and top_n > 0) into v_pred, v_hit from closed;
  v_streak := private.activity_streak(v_uid);
  return jsonb_build_object('votes', v_votes, 'comments', v_comments, 'minds_changed', v_minds,
    'likes_received', v_likes, 'popular_comments', v_popular, 'predictions', v_pred, 'predictions_correct', v_hit,
    'streak', v_streak);
end $$;

-- ---------------------------------------------------------------------------
-- Weekly leaderboard (trailing 7 days). Opt-in: only members who switch it on are listed; you always see your own rank.
-- ---------------------------------------------------------------------------
create function private.weekly_scores()
returns table (user_id uuid, score int)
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
  )
  select p.user_id, sum(p.p)::int from pts p group by p.user_id
$$;

create function public.weekly_leaderboard()
returns table (rank int, name text, score int, is_me boolean, avatar_emoji text, avatar_color text, anon_handle text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return query
  with ranked as (
    select s.user_id, s.score, row_number() over (order by s.score desc, pr.created_at)::int as rk, pr.*
      from private.weekly_scores() s join public.profiles pr on pr.id = s.user_id
     where pr.role = 'user' and not pr.is_banned
  )
  select r.rk, case when r.is_anonymous then r.anon_handle else coalesce(r.display_name, r.anon_handle) end,
         r.score, (r.user_id = auth.uid()), r.avatar_emoji, r.avatar_color, r.anon_handle
    from ranked r
   where (r.show_on_leaderboard and r.rk <= 20) or r.user_id = auth.uid()
   order by r.rk;
end $$;

revoke all on function public.suggest_prompt(text, text, text, text[]) from public, anon;
revoke all on function public.toggle_suggestion_vote(uuid) from public, anon;
revoke all on function public.withdraw_suggestion(uuid) from public, anon;
revoke all on function public.owner_review_suggestion(uuid, boolean) from public, anon;
revoke all on function public.toggle_bookmark(uuid) from public, anon;
revoke all on function public.submit_prediction(uuid, text) from public, anon;
revoke all on function public.get_my_stats() from public, anon;
revoke all on function public.weekly_leaderboard() from public, anon;
grant execute on function public.suggest_prompt(text, text, text, text[]) to authenticated;
grant execute on function public.toggle_suggestion_vote(uuid) to authenticated;
grant execute on function public.withdraw_suggestion(uuid) to authenticated;
grant execute on function public.owner_review_suggestion(uuid, boolean) to authenticated;
grant execute on function public.toggle_bookmark(uuid) to authenticated;
grant execute on function public.submit_prediction(uuid, text) to authenticated;
grant execute on function public.get_my_stats() to authenticated;
grant execute on function public.weekly_leaderboard() to authenticated;
