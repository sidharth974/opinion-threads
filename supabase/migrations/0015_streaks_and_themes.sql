-- 0015_streaks_and_themes.sql
-- Streak status for members + daily streak notifications, and the four Catppuccin theme ids.

-- Theme ids (the column keeps its name; 'neon'..'mono' remain valid for older app versions).
alter table public.profiles drop constraint if exists profiles_accent_theme_check;
alter table public.profiles add constraint profiles_accent_theme_check check (accent_theme in
  ('neon', 'ocean', 'sunset', 'grape', 'mint', 'rose', 'mono', 'mocha', 'macchiato', 'frappe', 'latte'));
alter table public.profiles alter column accent_theme set default 'mocha';

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('new_prompt', 'reply', 'reaction', 'upvote', 'spotlight_won', 'spotlight_reminder', 'spotlight_post',
   'streak', 'system'));

-- My streak: current + longest run of active days (UTC), whether today is done, the last 7 days and the weekly score.
create function public.get_my_streak()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'utc')::date;
  v_streak int; v_longest int; v_days boolean[]; v_score int; v_active_today boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_streak := private.activity_streak(v_uid);

  with days as (
    select (created_at at time zone 'utc')::date as d from public.preference_votes where user_id = v_uid
    union
    select (created_at at time zone 'utc')::date from public.threads where author_id = v_uid
  ), grp as (select d, d - (row_number() over (order by d))::int as g from days)
  select coalesce(max(n), 0) into v_longest from (select count(*)::int as n from grp group by g) x;

  select coalesce(array_agg(exists (
           select 1 from public.preference_votes v where v.user_id = v_uid and (v.created_at at time zone 'utc')::date = d
           union all
           select 1 from public.threads t where t.author_id = v_uid and (t.created_at at time zone 'utc')::date = d
         ) order by d), '{}')
    into v_days
    from generate_series(v_today - 6, v_today, interval '1 day') as gs(d_ts), lateral (select d_ts::date as d) q;
  v_active_today := coalesce(v_days[7], false);

  select coalesce(sum(p), 0)::int into v_score from (
    select 1 as p from public.preference_votes where user_id = v_uid and created_at >= now() - interval '7 days'
    union all
    select case when parent_id is null then 3 else 2 end from public.threads
     where author_id = v_uid and deleted_at is null and created_at >= now() - interval '7 days') s;

  return jsonb_build_object('streak', v_streak, 'longest', v_longest, 'active_today', v_active_today,
                            'days', to_jsonb(v_days), 'week_score', v_score);
end $$;
revoke all on function public.get_my_streak() from public, anon;
grant execute on function public.get_my_streak() to authenticated;

-- Daily 16:00 UTC: nudge members whose streak is at risk, celebrate milestones. One of each per day.
create function private.streak_tick()
returns void language plpgsql security definer set search_path = '' as $$
declare
  r record; s int; v_today date := (now() at time zone 'utc')::date; v_active boolean;
begin
  for r in
    select distinct u.uid from (
      select user_id as uid from public.preference_votes where created_at >= now() - interval '3 days'
      union select author_id from public.threads where author_id is not null and created_at >= now() - interval '3 days') u
      join public.profiles p on p.id = u.uid and p.role = 'user' and not p.is_banned
  loop
    s := private.activity_streak(r.uid);
    if s < 2 then continue; end if;
    v_active := exists (select 1 from public.preference_votes where user_id = r.uid and (created_at at time zone 'utc')::date = v_today)
             or exists (select 1 from public.threads where author_id = r.uid and (created_at at time zone 'utc')::date = v_today);
    if exists (select 1 from public.notifications n where n.user_id = r.uid and n.kind = 'streak'
                and (n.created_at at time zone 'utc')::date = v_today) then continue; end if;
    if not v_active then
      perform private.notify(r.uid, 'streak', 'Keep your ' || s || '-day streak alive',
        'Vote or comment today before it resets.', jsonb_build_object('streak', s));
    elsif s in (3, 7, 14, 30, 60, 100) then
      perform private.notify(r.uid, 'streak', s || '-day streak!',
        case when s = 3 then 'You are now eligible for this week''s Spotlight draw.' else 'Keep it going.' end,
        jsonb_build_object('streak', s, 'milestone', true));
    end if;
  end loop;
end $$;

do $$
begin
  perform cron.schedule('streak-tick', '0 16 * * *', 'select private.streak_tick()');
exception when others then raise notice 'pg_cron schedule skipped: %', sqlerrm;
end $$;
