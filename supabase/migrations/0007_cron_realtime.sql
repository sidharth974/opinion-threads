-- 0007_cron_realtime.sql
-- Interval publishing, push outbox, housekeeping and Realtime publication.

-- ---------------------------------------------------------------------------
-- Realtime: identity-free thread_events + prompts (RLS applies to prompts events)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.thread_events;
    exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.prompts;
    exception when duplicate_object then null; end;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Notify on first publish (covers cron, "publish now" and manual draft->published)
-- ---------------------------------------------------------------------------
create function private.prompts_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status in ('draft', 'scheduled')) then
    insert into public.notification_outbox (prompt_id) values (new.id);
  end if;
  return null;
end $$;

create trigger prompts_notify_ins_trg
  after insert on public.prompts
  for each row execute function private.prompts_notify();

create trigger prompts_notify_upd_trg
  after update on public.prompts
  for each row when (old.status is distinct from new.status)
  execute function private.prompts_notify();

-- ---------------------------------------------------------------------------
-- Publishing + dispatch
-- ---------------------------------------------------------------------------
create function private.publish_due_prompts()
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  with due as (
    select id from public.prompts
     where status = 'scheduled' and scheduled_at <= now()
     order by scheduled_at
     for update skip locked
  )
  update public.prompts p set status = 'published' from due where p.id = due.id;
  get diagnostics n = row_count;
  return n;
end $$;

-- Call an edge function through pg_net. Config (set once at deploy time, see docs/DEPLOY.md):
--   insert into private.config values ('functions_url','https://<ref>.supabase.co/functions/v1'),
--                                     ('functions_secret','<random string>');
create function private.invoke_function(p_name text, p_body jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  select value into v_url    from private.config where key = 'functions_url';
  select value into v_secret from private.config where key = 'functions_secret';
  if v_url is null or v_secret is null then
    raise notice 'functions_url / functions_secret not configured; skipping %', p_name;
    return;
  end if;
  if to_regnamespace('net') is null then
    raise notice 'pg_net not installed; skipping %', p_name;
    return;
  end if;
  execute format(
    'select net.http_post(url := %L, body := %L::jsonb, headers := %L::jsonb)',
    v_url || '/' || p_name,
    p_body::text,
    jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret)::text);
end $$;

create function private.tick()
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.publish_due_prompts();
  if exists (select 1 from public.notification_outbox where state = 'pending' and attempts < 5) then
    perform private.invoke_function('send-push');
  end if;
end $$;

create function private.hourly()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.thread_events where created_at < now() - interval '1 day';
  delete from public.notification_outbox where state <> 'pending' and created_at < now() - interval '30 days';
  perform private.invoke_function('media-cleanup');
end $$;

-- ---------------------------------------------------------------------------
-- Schedules (skipped where pg_cron is unavailable)
-- ---------------------------------------------------------------------------
do $$
begin
  begin create extension if not exists pg_cron;
  exception when others then raise notice 'pg_cron not available: %', sqlerrm; end;
  begin create extension if not exists pg_net;
  exception when others then raise notice 'pg_net not available: %', sqlerrm; end;

  if to_regnamespace('cron') is not null then
    perform cron.schedule('publish-due', '* * * * *', 'select private.tick()');
    perform cron.schedule('hourly-maintenance', '7 * * * *', 'select private.hourly()');
  end if;
end $$;
