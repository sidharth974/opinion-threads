-- Owner-only drill-down lists behind the dashboard / insights stat tiles.
-- Kinds: votes_today | comments_today | active_today | votes_prompt | active_prompt
create or replace function public.owner_stat_list(
  p_kind text, p_prompt_id uuid default null, p_limit int default 100, p_offset int default 0)
returns table (
  row_id text, user_id uuid, display_name text, anon_handle text, email text,
  avatar_emoji text, avatar_color text, is_anonymous boolean,
  prompt_id uuid, prompt_title text, label text, detail text, at timestamptz, cnt int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_start timestamptz := date_trunc('day', now());
  v_lim int := least(greatest(p_limit, 1), 200);
  v_off int := greatest(p_offset, 0);
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;

  if p_kind = 'votes_today' then
    return query
      select e.id::text, e.user_id, p.display_name, p.anon_handle, p.email, p.avatar_emoji, p.avatar_color, p.is_anonymous,
             e.prompt_id, pr.title,
             coalesce((select o->>'label' from jsonb_array_elements(pr.poll_options) o where o->>'id' = e.to_option limit 1), e.to_option),
             case when e.from_option is null then null
                  else 'Changed from ' || coalesce((select o->>'label' from jsonb_array_elements(pr.poll_options) o where o->>'id' = e.from_option limit 1), e.from_option) end,
             e.created_at, null::int
        from public.vote_events e
        join public.profiles p on p.id = e.user_id
        join public.prompts pr on pr.id = e.prompt_id
       where e.created_at >= v_start
       order by e.created_at desc limit v_lim offset v_off;

  elsif p_kind = 'comments_today' then
    return query
      select t.id::text, t.author_id, p.display_name, p.anon_handle, p.email, p.avatar_emoji, p.avatar_color, p.is_anonymous,
             t.prompt_id, pr.title, left(t.content, 300), null::text, t.created_at, t.upvotes_count
        from public.threads t
        join public.profiles p on p.id = t.author_id
        join public.prompts pr on pr.id = t.prompt_id
       where t.created_at >= v_start and t.deleted_at is null
       order by t.created_at desc limit v_lim offset v_off;

  elsif p_kind = 'active_today' then
    return query
      select p.id::text, p.id, p.display_name, p.anon_handle, p.email, p.avatar_emoji, p.avatar_color, p.is_anonymous,
             null::uuid, null::text, null::text,
             (a.votes || ' vote' || case when a.votes = 1 then '' else 's' end || ' · ' ||
              a.comments || ' comment' || case when a.comments = 1 then '' else 's' end),
             a.last_at, (a.votes + a.comments)::int
        from (
          select u.uid,
                 (select count(*) from public.vote_events e where e.user_id = u.uid and e.created_at >= v_start)::int as votes,
                 (select count(*) from public.threads t where t.author_id = u.uid and t.created_at >= v_start and t.deleted_at is null)::int as comments,
                 greatest(
                   (select max(e.created_at) from public.vote_events e where e.user_id = u.uid and e.created_at >= v_start),
                   (select max(t.created_at) from public.threads t where t.author_id = u.uid and t.created_at >= v_start)) as last_at
            from (select e.user_id as uid from public.vote_events e where e.created_at >= v_start
                  union select t.author_id from public.threads t where t.created_at >= v_start and t.author_id is not null) u) a
        join public.profiles p on p.id = a.uid
       order by a.last_at desc limit v_lim offset v_off;

  elsif p_kind = 'votes_prompt' then
    return query
      select v.id::text, v.user_id, p.display_name, p.anon_handle, p.email, p.avatar_emoji, p.avatar_color, p.is_anonymous,
             v.prompt_id, pr.title,
             coalesce((select o->>'label' from jsonb_array_elements(pr.poll_options) o where o->>'id' = v.selected_option limit 1), v.selected_option),
             case when v.change_count > 0 then 'Changed ' || v.change_count || 'x' else null end,
             v.updated_at, null::int
        from public.preference_votes v
        join public.profiles p on p.id = v.user_id
        join public.prompts pr on pr.id = v.prompt_id
       where v.prompt_id = p_prompt_id
       order by v.updated_at desc limit v_lim offset v_off;

  elsif p_kind = 'active_prompt' then
    return query
      select p.id::text, p.id, p.display_name, p.anon_handle, p.email, p.avatar_emoji, p.avatar_color, p.is_anonymous,
             p_prompt_id, null::text, null::text,
             (a.votes || ' vote' || case when a.votes = 1 then '' else 's' end || ' · ' ||
              a.comments || ' comment' || case when a.comments = 1 then '' else 's' end),
             a.last_at, (a.votes + a.comments)::int
        from (
          select u.uid,
                 (select count(*) from public.preference_votes v where v.user_id = u.uid and v.prompt_id = p_prompt_id)::int as votes,
                 (select count(*) from public.threads t where t.author_id = u.uid and t.prompt_id = p_prompt_id and t.deleted_at is null)::int as comments,
                 greatest(
                   (select max(v.updated_at) from public.preference_votes v where v.user_id = u.uid and v.prompt_id = p_prompt_id),
                   (select max(t.created_at) from public.threads t where t.author_id = u.uid and t.prompt_id = p_prompt_id)) as last_at
            from (select v.user_id as uid from public.preference_votes v where v.prompt_id = p_prompt_id
                  union select t.author_id from public.threads t where t.prompt_id = p_prompt_id and t.author_id is not null) u) a
        join public.profiles p on p.id = a.uid
       order by a.last_at desc limit v_lim offset v_off;

  else
    raise exception 'unknown kind %', p_kind;
  end if;
end $$;

revoke all on function public.owner_stat_list(text, uuid, int, int) from public, anon;
grant execute on function public.owner_stat_list(text, uuid, int, int) to authenticated;
