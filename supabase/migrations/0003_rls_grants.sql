-- 0003_rls_grants.sql
-- Deny by default. Every table has RLS enabled; clients get the minimum table privileges and do
-- all writes through SECURITY DEFINER RPCs (0005) so triggers + explicit checks are the only path.

grant usage on schema private to authenticated, service_role;
grant usage on schema public  to anon, authenticated, service_role;

alter table public.app_config          enable row level security;
alter table public.profiles            enable row level security;
alter table public.prompts             enable row level security;
alter table public.preference_votes    enable row level security;
alter table public.vote_events         enable row level security;
alter table public.threads             enable row level security;
alter table public.thread_upvotes      enable row level security;
alter table public.thread_events       enable row level security;
alter table public.media               enable row level security;
alter table public.push_tokens         enable row level security;
alter table public.notification_outbox enable row level security;
alter table public.reports             enable row level security;
alter table public.moderation_actions  enable row level security;
alter table public.prompt_summaries    enable row level security;

-- Start from zero for the API roles, then grant explicitly.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon;

-- app_config: everyone signed-in reads; owner edits values only.
grant select on public.app_config to authenticated;
grant update (value) on public.app_config to authenticated;
create policy app_config_read  on public.app_config for select to authenticated using (true);
create policy app_config_owner on public.app_config for update to authenticated
  using (private.is_owner()) with check (private.is_owner());

-- profiles: self (or owner) reads; self edits a short allow-list of columns.
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url, is_anonymous, onboarded, theme_pref, push_enabled)
  on public.profiles to authenticated;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_owner());
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- prompts: members read published/archived; owner has full control (drafts/scheduled deletable only).
grant select, insert, update, delete on public.prompts to authenticated;
create policy prompts_read on public.prompts for select to authenticated
  using (status in ('published', 'archived') or private.is_owner());
create policy prompts_owner_insert on public.prompts for insert to authenticated
  with check (private.is_owner());
create policy prompts_owner_update on public.prompts for update to authenticated
  using (private.is_owner()) with check (private.is_owner());
create policy prompts_owner_delete on public.prompts for delete to authenticated
  using (private.is_owner() and status in ('draft', 'scheduled'));

-- thread_events: identity-free change feed, readable by all members (Realtime source).
grant select on public.thread_events to authenticated;
create policy thread_events_read on public.thread_events for select to authenticated using (true);

-- prompt_summaries: owner only.
grant select on public.prompt_summaries to authenticated;
create policy prompt_summaries_owner on public.prompt_summaries for select to authenticated
  using (private.is_owner());

-- Everything else (votes, threads, upvotes, media, push_tokens, reports, moderation, outbox,
-- vote_events) intentionally has NO policies and NO grants for API roles: RPC-only.
