-- 0013_notifications.sql
-- In-app notification inbox (the "Notifications" screen) + the events that fill it.
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in
               ('new_prompt', 'reply', 'reaction', 'upvote', 'spotlight_won', 'spotlight_reminder',
                'spotlight_post', 'system')),
  title      text not null,
  body       text,
  data       jsonb not null default '{}'::jsonb,
  read_at    timestamptz,
  pushed     boolean not null default false,  -- true once a push was sent (new_prompt pushes go via notification_outbox)
  created_at timestamptz not null default now()
);
create index notifications_user_idx   on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_push_idx   on public.notifications (created_at) where not pushed;
alter table public.notifications enable row level security;  -- no policies: read via my_notifications, write via triggers/RPCs

create view public.my_notifications as
select n.id, n.kind, n.title, n.body, n.data, n.read_at, n.created_at
  from public.notifications n
 where auth.uid() is not null and n.user_id = auth.uid();
grant select on public.my_notifications to authenticated;

create function public.mark_notifications_read(p_ids uuid[] default null)
returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

create function private.notify(p_user uuid, p_kind text, p_title text, p_body text, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, kind, title, body, data) values (p_user, p_kind, p_title, p_body, coalesce(p_data, '{}'));
end $$;

-- New prompt -> inbox entry for every member (replaces the 0007 function body; trigger unchanged).
create or replace function private.prompts_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status in ('draft', 'scheduled')) then
    insert into public.notification_outbox (prompt_id) values (new.id);
    -- In-app inbox entry for every active member (the push above is delivered separately).
    insert into public.notifications (user_id, kind, title, body, data, pushed)
    select p.id, 'new_prompt', 'New prompt', left(new.title, 140),
           jsonb_build_object('prompt_id', new.id), true
      from public.profiles p
     where p.role = 'user' and not p.is_banned;
  end if;
  return null;
end $$;

-- Someone replied to your comment. The replier's identity is never included.
create function private.notify_reply()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_parent_author uuid;
begin
  if new.parent_id is null then return null; end if;
  select author_id into v_parent_author from public.threads where id = new.parent_id;
  if v_parent_author is not null and v_parent_author is distinct from new.author_id then
    perform private.notify(v_parent_author, 'reply', 'New reply to your comment', left(new.content, 140),
      jsonb_build_object('prompt_id', new.prompt_id, 'thread_id', new.id));
  end if;
  return null;
end $$;
create trigger threads_notify_reply_trg after insert on public.threads
  for each row execute function private.notify_reply();

-- Milestones keep the inbox useful instead of one entry per tap.
create function private.notify_upvote()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_author uuid; v_prompt uuid; v_n int;
begin
  select author_id, prompt_id into v_author, v_prompt from public.threads where id = new.thread_id;
  select count(*) into v_n from public.thread_upvotes where thread_id = new.thread_id;
  if v_author is not null and v_author <> new.user_id and v_n in (1, 5, 10, 25, 50, 100) then
    perform private.notify(v_author, 'upvote',
      case when v_n = 1 then 'Your comment got its first upvote' else 'Your comment has ' || v_n || ' upvotes' end,
      null, jsonb_build_object('prompt_id', v_prompt, 'thread_id', new.thread_id));
  end if;
  return null;
end $$;
create trigger thread_upvotes_notify_trg after insert on public.thread_upvotes
  for each row execute function private.notify_upvote();

create function private.notify_reaction()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_author uuid; v_prompt uuid; v_n int;
begin
  select author_id, prompt_id into v_author, v_prompt from public.threads where id = new.thread_id;
  select count(*) into v_n from public.thread_reactions where thread_id = new.thread_id;
  if v_author is not null and v_author <> new.user_id and v_n in (1, 5, 10, 25, 50) then
    perform private.notify(v_author, 'reaction',
      case when v_n = 1 then 'Someone reacted to your comment' else v_n || ' reactions on your comment' end,
      null, jsonb_build_object('prompt_id', v_prompt, 'thread_id', new.thread_id, 'reaction', new.reaction));
  end if;
  return null;
end $$;
create trigger thread_reactions_notify_trg after insert on public.thread_reactions
  for each row execute function private.notify_reaction();

-- Housekeeping: keep 90 days of notifications (the rest of the 0007 body is unchanged).
create or replace function private.hourly()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.thread_events where created_at < now() - interval '1 day';
  delete from public.notification_outbox where state <> 'pending' and created_at < now() - interval '30 days';
  delete from public.notifications where created_at < now() - interval '90 days';
  perform private.invoke_function('media-cleanup');
end $$;
