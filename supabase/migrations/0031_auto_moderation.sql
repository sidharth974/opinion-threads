-- 0031: comments containing abusive words are hidden on arrival and queued for the owner (open report) to confirm or restore.
insert into public.app_config (key, value) values
  ('moderation_words', '["madarchod","behenchod","bhenchod","chutiya","bhosdike","bhosdi","gaandu","randi","harami","fuck","fucking","bitch","asshole","bastard","nigger","faggot","retard","kill yourself","kys"]'::jsonb)
on conflict (key) do nothing;

create or replace function private.auto_moderate_thread()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_words jsonb; v_hit text; v_owner uuid; v_norm text;
begin
  if new.content is null or new.is_hidden then return null; end if;
  select value into v_words from public.app_config where key = 'moderation_words';
  if v_words is null or jsonb_typeof(v_words) <> 'array' then return null; end if;
  v_norm := ' ' || regexp_replace(lower(new.content), '[^[:alnum:]]+', ' ', 'g') || ' ';
  select w into v_hit from jsonb_array_elements_text(v_words) w where position(' ' || lower(w) || ' ' in v_norm) > 0 limit 1;
  if v_hit is null then return null; end if;
  select id into v_owner from public.profiles where role = 'owner' limit 1;
  update public.threads set is_hidden = true where id = new.id;
  if v_owner is not null then
    insert into public.reports (reporter_id, thread_id, reason, details)
    values (v_owner, new.id, 'harassment', 'Auto-hidden: matched "' || v_hit || '". Restore it if this was a mistake.')
    on conflict do nothing;
    insert into public.moderation_actions (actor_id, action, target_thread_id, reason)
    values (null, 'auto_hide', new.id, 'matched ' || v_hit);
  end if;
  return null;
end $$;

drop trigger if exists threads_auto_moderate on public.threads;
create trigger threads_auto_moderate after insert on public.threads
  for each row execute function private.auto_moderate_thread();
