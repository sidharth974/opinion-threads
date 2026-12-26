-- 0030: "results are in" notifications for voters when a poll closes, and a Sunday digest of the week's top debates.
alter table public.prompts add column if not exists results_notified boolean not null default false;
-- do not replay history on first run
update public.prompts set results_notified = true where status = 'archived';

create or replace function private.result_notifications()
returns int language plpgsql security definer set search_path = '' as $$
declare p record; v_top text; v_pct int; v_total int; v_lbl text; n int := 0;
begin
  for p in select id, title, poll_options from public.prompts where status = 'archived' and not results_notified loop
    select count(*) into v_total from public.preference_votes where prompt_id = p.id;
    if v_total >= 5 then
      select selected_option, round(c * 100.0 / v_total)::int into v_top, v_pct
        from (select selected_option, count(*) c from public.preference_votes where prompt_id = p.id group by 1 order by 2 desc limit 1) x;
      select o ->> 'label' into v_lbl from jsonb_array_elements(p.poll_options) o where o ->> 'id' = v_top;
      insert into public.notifications (user_id, kind, title, body, data)
      select v.user_id, 'system', 'Results are in',
             case when v.selected_option = v_top then 'Your side won: ' || coalesce(v_lbl, '') || ' (' || v_pct || '%). ' || left(p.title, 90)
                  else 'Most people picked ' || coalesce(v_lbl, '') || ' (' || v_pct || '%). ' || left(p.title, 90) end,
             jsonb_build_object('prompt_id', p.id)
        from public.preference_votes v join public.profiles u on u.id = v.user_id and not u.is_banned
       where v.prompt_id = p.id;
      n := n + 1;
    end if;
    update public.prompts set results_notified = true where id = p.id;
  end loop;
  return n;
end $$;

create or replace function private.weekly_digest()
returns int language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; v_body text; n int;
begin
  select array_agg(id order by votes desc), string_agg('• ' || left(title, 70), E'\n' order by votes desc)
    into v_ids, v_body
    from (select p.id, p.title, (select count(*) from public.preference_votes v where v.prompt_id = p.id) votes
            from public.prompts p where p.status in ('published', 'archived') and p.published_at > now() - interval '7 days'
            order by 3 desc limit 3) t;
  if v_ids is null then return 0; end if;
  insert into public.notifications (user_id, kind, title, body, data)
  select u.id, 'system', 'This week''s top debates', v_body, jsonb_build_object('prompt_id', v_ids[1])
    from public.profiles u where u.role = 'user' and not u.is_banned and u.push_enabled;
  get diagnostics n = row_count;
  return n;
end $$;

do $$ begin
  perform cron.schedule('result-notifications', '23 * * * *', 'select private.result_notifications()');
  perform cron.schedule('weekly-digest', '30 6 * * 0', 'select private.weekly_digest()');
exception when others then raise notice 'pg_cron schedule skipped: %', sqlerrm;
end $$;
