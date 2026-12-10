-- Supabase inserts the auth user first and sets email_confirmed_at in a follow-up update,
-- so handle_new_user() can see an unconfirmed email and create the owner as a plain user.
-- Re-evaluate ownership when the email becomes confirmed.
create function private.promote_owner_on_confirm()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_owner text;
begin
  select c.value into v_owner from private.config c where c.key = 'owner_email';
  if v_owner is not null
     and new.email is not null
     and lower(new.email) = lower(v_owner)
     and new.email_confirmed_at is not null
     and coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google' then
    update public.profiles set role = 'owner' where id = new.id and role <> 'owner';
  end if;
  return new;
end $$;

create trigger on_auth_user_confirmed
  after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.promote_owner_on_confirm();
