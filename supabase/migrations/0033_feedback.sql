-- 0033: in-app feedback. Members send it from Profile; the owner gets an inbox entry + push, and an email
-- once the feedback-mail function has a RESEND_API_KEY. The owner can switch the form off (app_config.feedback_enabled).
insert into public.app_config (key, value) values ('feedback_enabled', 'true'::jsonb) on conflict (key) do nothing;

create table if not exists public.app_feedback (
  id          bigserial primary key,
  user_id     uuid references public.profiles (id) on delete set null,
  kind        text not null default 'other' check (kind in ('idea', 'bug', 'praise', 'other')),
  message     text not null check (char_length(message) between 5 and 2000),
  rating      smallint check (rating between 1 and 5),
  app_version text,
  platform    text,
  status      text not null default 'new' check (status in ('new', 'read')),
  emailed_at  timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.app_feedback enable row level security;
revoke all on public.app_feedback from anon, authenticated;
create index if not exists app_feedback_unmailed_idx on public.app_feedback (created_at) where emailed_at is null;

create or replace function public.submit_feedback(p_kind text, p_message text, p_rating int, p_version text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_owner uuid; v_msg text := btrim(coalesce(p_message, ''));
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_active_user(v_uid) then raise exception 'not_allowed'; end if;
  if not coalesce((select (value #>> '{}')::boolean from public.app_config where key = 'feedback_enabled'), true) then raise exception 'feedback_disabled'; end if;
  if char_length(v_msg) < 5 then raise exception 'too_short'; end if;
  if (select count(*) from public.app_feedback where user_id = v_uid and created_at > now() - interval '24 hours') >= 5 then raise exception 'too_many'; end if;
  insert into public.app_feedback (user_id, kind, message, rating, app_version, platform)
  values (v_uid, case when p_kind in ('idea', 'bug', 'praise') then p_kind else 'other' end, left(v_msg, 2000),
          case when p_rating between 1 and 5 then p_rating::smallint end, left(p_version, 20), left(p_platform, 20));
  select id into v_owner from public.profiles where role = 'owner' limit 1;
  if v_owner is not null and v_owner <> v_uid then
    perform private.notify(v_owner, 'system', 'New feedback', left(v_msg, 120), jsonb_build_object('route', 'feedback'));
  end if;
  begin perform private.invoke_function('feedback-mail'); exception when others then null; end;
end $$;
revoke all on function public.submit_feedback(text, text, int, text, text) from public, anon;
grant execute on function public.submit_feedback(text, text, int, text, text) to authenticated;

create or replace function public.owner_list_feedback(p_limit int default 60)
returns table (id bigint, kind text, message text, rating smallint, app_version text, platform text, status text, created_at timestamptz,
               user_label text, user_email text, emailed boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  return query select f.id, f.kind, f.message, f.rating, f.app_version, f.platform, f.status, f.created_at,
                      coalesce(p.display_name, p.anon_handle), p.email, f.emailed_at is not null
                 from public.app_feedback f left join public.profiles p on p.id = f.user_id
                order by f.created_at desc limit least(greatest(p_limit, 1), 200);
end $$;
revoke all on function public.owner_list_feedback(int) from public, anon;
grant execute on function public.owner_list_feedback(int) to authenticated;

create or replace function public.owner_mark_feedback_read(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  update public.app_feedback set status = 'read' where id = p_id;
end $$;
revoke all on function public.owner_mark_feedback_read(bigint) from public, anon;
grant execute on function public.owner_mark_feedback_read(bigint) to authenticated;

create or replace function public.owner_set_feedback_enabled(p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'forbidden'; end if;
  update public.app_config set value = to_jsonb(p_enabled) where key = 'feedback_enabled';
end $$;
revoke all on function public.owner_set_feedback_enabled(boolean) from public, anon;
grant execute on function public.owner_set_feedback_enabled(boolean) to authenticated;

-- retry sweep: mail anything that has not gone out yet
create or replace function private.feedback_mail_sweep()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.app_feedback where emailed_at is null and created_at > now() - interval '7 days') then
    perform private.invoke_function('feedback-mail');
  end if;
end $$;
do $$ begin perform cron.schedule('feedback-mail', '*/10 * * * *', 'select private.feedback_mail_sweep()');
exception when others then raise notice 'pg_cron schedule skipped: %', sqlerrm; end $$;
