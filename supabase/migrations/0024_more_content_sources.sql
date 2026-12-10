-- More sources: independent Indian news (Hindi + English), comedy, family/kids, and Hindi Google News per category.
-- Idempotent (inserts only what is missing). YouTube channels use channel ids (no handle lookup needed).
insert into public.content_sources (kind, name, url, handle, channel_id, category)
select v.kind, v.name, v.url, v.handle, v.channel_id, v.category
from (values
  -- English independent / digital news
  ('rss', 'Newslaundry',            'https://www.newslaundry.com/feed',                null, null, 'News'),
  ('rss', 'The Wire',               'https://thewire.in/feed',                         null, null, 'News'),
  ('rss', 'Scroll.in',              'https://scroll.in/feed',                          null, null, 'News'),
  ('rss', 'The Quint',              'https://www.thequint.com/stories.rss',            null, null, 'News'),
  -- Hindi news
  ('rss', 'Newslaundry Hindi',      'https://hindi.newslaundry.com/feed',              null, null, 'News'),
  ('rss', 'The Wire Hindi',         'https://thewirehindi.com/feed',                   null, null, 'News'),
  ('rss', 'The Lallantop',          'https://www.thelallantop.com/rss',                null, null, 'News'),
  ('rss', 'NDTV Khabar',            'https://feeds.feedburner.com/ndtvkhabar-latest',  null, null, 'News'),
  -- Hindi Google News, one per category
  ('rss', 'Google News Hindi · Sports',        'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=hi&gl=IN&ceid=IN:hi',        null, null, 'Sports'),
  ('rss', 'Google News Hindi · Entertainment', 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=hi&gl=IN&ceid=IN:hi', null, null, 'Entertainment'),
  ('rss', 'Google News Hindi · Technology',    'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=hi&gl=IN&ceid=IN:hi',    null, null, 'Tech'),
  ('rss', 'Google News Hindi · Business',      'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=hi&gl=IN&ceid=IN:hi',      null, null, 'Money'),
  ('rss', 'Google News Hindi · Science',       'https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=hi&gl=IN&ceid=IN:hi',       null, null, 'Science'),
  ('rss', 'Google News Hindi · Health',        'https://news.google.com/rss/headlines/section/topic/HEALTH?hl=hi&gl=IN&ceid=IN:hi',        null, null, 'Lifestyle'),
  -- YouTube: independent news (clips up to 3 min)
  ('youtube_channel', 'The Lallantop (YouTube)', null, '@TheLallantop',   'UCx8Z14PpntdaxCt2hakbQLQ', 'News'),
  ('youtube_channel', 'Dhruv Rathee',            null, '@dhruvrathee',    'UCjNgqJ_FMLntYVzq7daw1TQ', 'News'),
  ('youtube_channel', 'Newslaundry (YouTube)',   null, '@newslaundry',    'UCustbySVJGb659WDpdkeATg', 'News'),
  ('youtube_channel', 'The Quint (YouTube)',     null, '@TheQuint',       'UCSaf-7p3J_N-02p7jHzm5tA', 'News'),
  ('youtube_channel', 'ThePrint',                null, '@ThePrintIndia',  'UCuyRsHZILrU7ZDIAbGASHdA', 'News'),
  ('youtube_channel', 'Mojo Story',              null, '@MojoStory',      'UCrdPiSPVW0rtRsI002BX8iw', 'News'),
  ('youtube_channel', 'The Deshbhakt',           null, '@TheDeshbhakt',   'UCmTM_hPCeckqN3cPWtYZZcg', 'News'),
  ('youtube_channel', 'Abhisar Sharma',          null, '@abhisarsharma',  'UCyjbaFoRqzAgVJahg_TJUow', 'News'),
  ('youtube_channel', 'Ravish Kumar',            null, '@ravishkumar.official', 'UCvhPOG7sJjxpvfW3F2PLfIg', 'News'),
  ('youtube_channel', 'Aaj Tak',                 null, '@AajTak',         'UCYPvAwZP8pZhSMW8qs7cVCw', 'News'),
  ('youtube_channel', 'NDTV India',              null, '@ndtvindia',      'UCZFMm1mMw0F81Z37aaEzTUA', 'News'),
  -- YouTube: comedy
  ('youtube_channel', 'CarryMinati',    null, '@CarryMinati',    'UC0IWRLai-BAwci_e9MylNGw', 'Comedy'),
  ('youtube_channel', 'Round2hell',     null, '@Round2hell',     'UCOjRVCxaNntzhUhwUF-xCFA', 'Comedy'),
  ('youtube_channel', 'Zakir Khan',     null, '@ZakirKhan',      'UCJlme3DJ-DYa4064lqkRSiQ', 'Comedy'),
  ('youtube_channel', 'The Viral Fever', null, '@TheViralFever', 'UCNyeSfUfffmJXwA2_tmNG9A', 'Comedy'),
  ('youtube_channel', 'Triggered Insaan', null, '@TriggeredInsaan', 'UCFwKgzKe-EdTz83r6wzhmOw', 'Comedy'),
  -- YouTube: family / kids (official channels only)
  ('youtube_channel', 'Chhota Bheem', null, '@ChhotaBheemOfficial', 'UCWES3AgwRTP2LK1u7EMBmpA', 'Entertainment'),
  ('youtube_channel', 'Pogo',         null, '@PogoChannel',         'UCYDHHENn7OrrHEan6bLoYpA', 'Entertainment')
) as v(kind, name, url, handle, channel_id, category)
where not exists (select 1 from public.content_sources s where s.kind = v.kind and s.name = v.name);

-- Fix the IPL channel id and switch off sources whose channel could not be resolved.
update public.content_sources set channel_id = 'UCCq1xDJMBRF61kiOgU90_kw', last_error = null, fail_count = 0 where name = 'IPL';
update public.content_sources set enabled = false where name in ('ESPNcricinfo', 'Netflix India');
