-- Personal notifications (reply, reaction, upvote, streak, spotlight) were only pushed when a new-prompt job happened to
-- be pending. Trigger send-push whenever a recent personal notification has not been pushed yet.
create or replace function private.tick()
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.publish_due_prompts();
  if exists (select 1 from public.notification_outbox where state = 'pending' and attempts < 5)
     or exists (select 1 from public.notifications
                 where pushed = false and kind <> 'new_prompt' and created_at > now() - interval '1 hour') then
    perform private.invoke_function('send-push');
  end if;
end $$;
