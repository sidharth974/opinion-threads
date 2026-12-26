-- Regression test for the auto-publisher (run against a database; everything is rolled back):
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pipeline.sql
-- Covers the 13 Dec stall: an over-long cover_credit (or non-allow-listed cover host) must not abort private.tick().
begin;
update public.app_config set value = '1000'::jsonb where key = 'content_daily_cap';
update public.app_config set value = '0'::jsonb    where key = 'content_min_gap_minutes';
update public.app_config set value = '0'::jsonb    where key = 'content_min_avg_votes';  -- no throttle
update public.content_drafts set status = 'rejected' where status = 'approved';
insert into public.content_drafts (title, body, category, poll_options, status, cover_url, cover_credit, article)
values ('Regression: long credit and bad host?', 'ctx', 'Tech', '[{"id":"a","label":"Yes"},{"id":"b","label":"No"}]', 'approved',
        'https://example.com/not-allowed.jpg', repeat('x', 400), repeat('Background. ', 30));
do $$
declare n int; p record;
begin
  perform private.tick();   -- must not raise
  select * into p from public.prompts where title = 'Regression: long credit and bad host?';
  if p.id is null then raise exception 'draft was not published'; end if;
  if p.cover_url is not null then raise exception 'bad cover host was kept'; end if;
  if char_length(coalesce(p.cover_credit, '')) > 120 then raise exception 'credit not truncated'; end if;
  if p.article is null then raise exception 'article not copied'; end if;
  raise notice 'pipeline regression test OK';
end $$;
rollback;
