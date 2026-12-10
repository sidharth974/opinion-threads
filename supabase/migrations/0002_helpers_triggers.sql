-- 0002_helpers_triggers.sql
-- Helper functions and the triggers that enforce every data invariant server-side.
-- Clients are never trusted: stance, authorship, depth, counters and limits are all set here.

-- ---------------------------------------------------------------------------
-- Config + identity helpers (private schema: not reachable through the REST API)
-- ---------------------------------------------------------------------------
create function private.cfg(p_key text, p_default jsonb default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select c.value from public.app_config c where c.key = p_key), p_default)
$$;

create function private.cfg_bool(p_key text, p_default boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select (private.cfg(p_key, to_jsonb(p_default)))::boolean
$$;

create function private.cfg_num(p_key text, p_default numeric)
returns numeric language sql stable security definer set search_path = '' as $$
  select (private.cfg(p_key, to_jsonb(p_default)))::numeric
$$;

create function private.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner')
$$;

create function private.is_active_user(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_user and not p.is_banned)
$$;

-- Poll options: 2..6 objects shaped {id: slug, label: 1..60 chars}, ids unique.
create function private.valid_poll_options(p jsonb)
returns boolean language plpgsql immutable as $$
declare
  o   jsonb;
  ids text[] := '{}';
  oid text;
begin
  if p is null or jsonb_typeof(p) <> 'array' then return false; end if;
  if jsonb_array_length(p) not between 2 and 6 then return false; end if;
  for o in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(o) <> 'object' then return false; end if;
    if jsonb_typeof(o -> 'id') <> 'string' or jsonb_typeof(o -> 'label') <> 'string' then return false; end if;
    oid := o ->> 'id';
    if oid !~ '^[a-z0-9_-]{1,24}$' then return false; end if;
    if char_length(btrim(o ->> 'label')) not between 1 and 60 then return false; end if;
    if oid = any (ids) then return false; end if;
    ids := ids || oid;
  end loop;
  return true;
end $$;

alter table public.prompts
  add constraint prompts_valid_options check (private.valid_poll_options(poll_options));

-- ---------------------------------------------------------------------------
-- Anonymous handle generator ("Quiet Falcon 4821")
-- ---------------------------------------------------------------------------
create function private.generate_anon_handle()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  adjectives text[] := array['Quiet','Amber','Calm','Bright','Clever','Gentle','Bold','Swift','Lucky','Mellow',
    'Noble','Brave','Witty','Sunny','Cosmic','Silver','Golden','Misty','Rapid','Humble',
    'Vivid','Lively','Cobalt','Crimson','Ivory','Jade','Onyx','Rustic','Stellar','Velvet'];
  nouns text[] := array['Falcon','Otter','Heron','Lynx','Panda','Fox','Wolf','Owl','Tiger','Koala',
    'Dolphin','Raven','Badger','Gecko','Moose','Robin','Bison','Crane','Eagle','Finch',
    'Hare','Ibis','Jaguar','Lark','Marten','Newt','Osprey','Puffin','Quail','Stork'];
  candidate text;
  tries int := 0;
begin
  loop
    candidate := adjectives[1 + floor(random() * array_length(adjectives, 1))::int] || ' ' ||
                 nouns[1 + floor(random() * array_length(nouns, 1))::int] || ' ' ||
                 (1000 + floor(random() * 9000)::int)::text;
    tries := tries + 1;
    if tries > 20 then
      candidate := candidate || (100 + floor(random() * 900)::int)::text;
    end if;
    exit when not exists (select 1 from public.profiles where anon_handle = candidate);
  end loop;
  return candidate;
end $$;

-- ---------------------------------------------------------------------------
-- Owner designation. Run once from the SQL editor:
--   select private.set_owner_email('you@gmail.com');
-- ---------------------------------------------------------------------------
create function private.set_owner_email(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare e text := lower(btrim(p_email));
begin
  if e is null or e = '' then raise exception 'email_required'; end if;
  insert into private.config (key, value) values ('owner_email', e)
    on conflict (key) do update set value = excluded.value;
  update public.profiles set role = 'user'  where role = 'owner' and lower(email) <> e;
  update public.profiles set role = 'owner' where lower(email) = e;
end $$;

-- ---------------------------------------------------------------------------
-- New auth user -> profile
-- ---------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name  text;
  v_owner text;
  v_role  public.user_role := 'user';
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Member');
  v_name := left(v_name, 40);

  select c.value into v_owner from private.config c where c.key = 'owner_email';
  -- Owner must sign in with a verified Google identity using the configured address.
  if v_owner is not null
     and new.email is not null
     and lower(new.email) = lower(v_owner)
     and new.email_confirmed_at is not null
     and coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google' then
    v_role := 'owner';
  end if;

  insert into public.profiles (id, email, display_name, avatar_url, role, anon_handle)
  values (
    new.id,
    coalesce(new.email, ''),
    v_name,
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'),
    v_role,
    private.generate_anon_handle());
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Keep profile email in sync (e.g. Apple relay -> real address is not supported, but Google changes are).
create function private.sync_profile_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function private.sync_profile_email();

-- Profile protection: role/ban/handle columns are never client-writable (column grants in 0003),
-- this trigger is defence in depth + maintains banned_at.
create function private.profiles_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null
     and not private.is_owner()
     and coalesce(current_setting('private.guard_bypass', true), 'off') <> 'on' then
    if new.role is distinct from old.role
       or new.is_banned is distinct from old.is_banned
       or new.anon_handle is distinct from old.anon_handle
       or new.email is distinct from old.email then
      raise exception 'forbidden_column';
    end if;
  end if;
  if new.is_banned and not old.is_banned then new.banned_at := now(); end if;
  if not new.is_banned then new.banned_at := null; end if;
  return new;
end $$;

create trigger profiles_guard_trg
  before update on public.profiles
  for each row execute function private.profiles_guard();

-- ---------------------------------------------------------------------------
-- app_config guard: values keep their JSON type and numbers stay non-negative.
-- ---------------------------------------------------------------------------
create function private.app_config_guard()
returns trigger language plpgsql as $$
begin
  new.key := old.key;
  if jsonb_typeof(new.value) is distinct from jsonb_typeof(old.value) then
    raise exception 'config_type_mismatch';
  end if;
  if jsonb_typeof(new.value) = 'number' and (new.value)::numeric < 0 then
    raise exception 'config_negative';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger app_config_guard_trg
  before update on public.app_config
  for each row execute function private.app_config_guard();

-- ---------------------------------------------------------------------------
-- prompts: lifecycle state machine
-- ---------------------------------------------------------------------------
create function private.prompts_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.owner_id := auth.uid(); end if;
    if new.status = 'archived' then raise exception 'invalid_transition'; end if;
    new.published_at := case when new.status = 'published' then now() else null end;
    return new;
  end if;

  -- UPDATE
  new.owner_id   := old.owner_id;
  new.created_at := old.created_at;
  new.series_id  := old.series_id;

  if old.status in ('published', 'archived') and new.poll_options is distinct from old.poll_options then
    raise exception 'options_locked';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'draft'     and new.status in ('scheduled', 'published')) or
      (old.status = 'scheduled' and new.status in ('draft', 'published')) or
      (old.status = 'published' and new.status = 'archived') or
      (old.status = 'archived'  and new.status = 'published')
    ) then
      raise exception 'invalid_transition: % -> %', old.status, new.status;
    end if;
  end if;

  new.published_at := coalesce(old.published_at, case when new.status = 'published' then now() end);
  return new;
end $$;

create trigger prompts_guard_trg
  before insert or update on public.prompts
  for each row execute function private.prompts_guard();

-- ---------------------------------------------------------------------------
-- votes
-- ---------------------------------------------------------------------------
create function private.votes_before()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p        public.prompts;
  cooldown numeric;
  maxch    numeric;
begin
  select * into p from public.prompts where id = new.prompt_id;
  if not found or p.status <> 'published' or (p.closes_at is not null and p.closes_at <= now()) then
    raise exception 'voting_closed';
  end if;
  if not exists (select 1 from jsonb_array_elements(p.poll_options) o where o ->> 'id' = new.selected_option) then
    raise exception 'invalid_option';
  end if;
  if not private.is_active_user(new.user_id) then
    raise exception 'not_allowed';
  end if;

  if tg_op = 'INSERT' then
    new.change_count := 0;
    new.created_at   := now();
    new.updated_at   := clock_timestamp();
    return new;
  end if;

  new.prompt_id  := old.prompt_id;
  new.user_id    := old.user_id;
  new.created_at := old.created_at;
  if new.selected_option = old.selected_option then
    return old; -- re-selecting the same option is a no-op
  end if;

  cooldown := private.cfg_num('vote_change_cooldown_seconds', 5);
  if clock_timestamp() - old.updated_at < make_interval(secs => cooldown::double precision) then
    raise exception 'vote_rate_limited';
  end if;
  maxch := private.cfg_num('max_vote_changes', 20);
  if old.change_count + 1 > maxch then
    raise exception 'vote_change_limit';
  end if;
  new.change_count := old.change_count + 1;
  new.updated_at   := clock_timestamp();
  return new;
end $$;

create trigger votes_before_trg
  before insert or update on public.preference_votes
  for each row execute function private.votes_before();

create function private.votes_after()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.vote_events (prompt_id, user_id, from_option, to_option)
  values (new.prompt_id, new.user_id,
          case when tg_op = 'UPDATE' then old.selected_option end,
          new.selected_option);
  -- Comment stance always mirrors the author's current vote.
  update public.threads
     set stance_option = new.selected_option
   where prompt_id = new.prompt_id
     and author_id = new.user_id
     and stance_option is distinct from new.selected_option;
  return null;
end $$;

create trigger votes_after_ins_trg
  after insert on public.preference_votes
  for each row execute function private.votes_after();

create trigger votes_after_upd_trg
  after update on public.preference_votes
  for each row when (old.selected_option is distinct from new.selected_option)
  execute function private.votes_after();

-- ---------------------------------------------------------------------------
-- threads
-- ---------------------------------------------------------------------------
create function private.threads_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  p        public.prompts;
  par      public.threads;
  v_owner  boolean;
begin
  if v_uid is not null then new.author_id := v_uid; end if;
  if new.author_id is null then raise exception 'author_required'; end if;
  if not private.is_active_user(new.author_id) then raise exception 'not_allowed'; end if;

  select (role = 'owner') into v_owner from public.profiles where id = new.author_id;
  if not private.cfg_bool('comments_enabled', true) and not coalesce(v_owner, false) then
    raise exception 'comments_disabled';
  end if;

  select * into p from public.prompts where id = new.prompt_id;
  if not found or p.status <> 'published' then raise exception 'prompt_unavailable'; end if;

  if new.parent_id is null then
    new.depth := 0;
  else
    select * into par from public.threads where id = new.parent_id;
    if not found or par.prompt_id <> new.prompt_id then raise exception 'invalid_parent'; end if;
    if par.is_hidden or par.deleted_at is not null then raise exception 'parent_unavailable'; end if;
    new.depth := par.depth + 1;
    if new.depth > 4 then raise exception 'max_depth'; end if;
  end if;

  select v.selected_option into new.stance_option
    from public.preference_votes v
   where v.prompt_id = new.prompt_id and v.user_id = new.author_id;
  if new.stance_option is null and private.cfg_bool('require_vote_to_comment', true) then
    raise exception 'vote_required';
  end if;

  new.is_hidden     := false;
  new.deleted_at    := null;
  new.upvotes_count := 0;
  new.edited_at     := null;
  new.created_at    := now();
  return new;
end $$;

create trigger threads_before_insert_trg
  before insert on public.threads
  for each row execute function private.threads_before_insert();

create function private.threads_before_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.prompt_id  := old.prompt_id;
  new.parent_id  := old.parent_id;
  new.author_id  := old.author_id;
  new.depth      := old.depth;
  new.created_at := old.created_at;

  if new.content is distinct from old.content then
    if auth.uid() is not null and old.author_id is distinct from auth.uid() then
      raise exception 'not_author';
    end if;
    if old.deleted_at is not null and new.deleted_at is null then raise exception 'thread_deleted'; end if;
    if new.deleted_at is null then new.edited_at := now(); end if;
  end if;

  if new.is_hidden is distinct from old.is_hidden
     and auth.uid() is not null and not private.is_owner() then
    raise exception 'not_owner';
  end if;
  return new;
end $$;

create trigger threads_before_update_trg
  before update on public.threads
  for each row execute function private.threads_before_update();

create function private.threads_emit_event()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.thread_events (prompt_id, thread_id, kind)
  values (new.prompt_id, new.id, case when tg_op = 'INSERT' then 'insert' else 'update' end);
  return null;
end $$;

create trigger threads_event_ins_trg
  after insert on public.threads
  for each row execute function private.threads_emit_event();

create trigger threads_event_upd_trg
  after update on public.threads
  for each row when (old.* is distinct from new.*)
  execute function private.threads_emit_event();

-- ---------------------------------------------------------------------------
-- upvotes
-- ---------------------------------------------------------------------------
create function private.upvotes_before()
returns trigger language plpgsql security definer set search_path = '' as $$
declare t public.threads;
begin
  select * into t from public.threads where id = new.thread_id;
  if not found or t.is_hidden or t.deleted_at is not null then raise exception 'thread_unavailable'; end if;
  if t.author_id = new.user_id then raise exception 'cannot_upvote_own'; end if;
  if not private.is_active_user(new.user_id) then raise exception 'not_allowed'; end if;
  return new;
end $$;

create trigger upvotes_before_trg
  before insert on public.thread_upvotes
  for each row execute function private.upvotes_before();

create function private.upvotes_after()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.threads set upvotes_count = upvotes_count + 1 where id = new.thread_id;
  else
    update public.threads set upvotes_count = greatest(upvotes_count - 1, 0) where id = old.thread_id;
  end if;
  return null;
end $$;

create trigger upvotes_after_ins_trg
  after insert on public.thread_upvotes
  for each row execute function private.upvotes_after();

create trigger upvotes_after_del_trg
  after delete on public.thread_upvotes
  for each row execute function private.upvotes_after();
