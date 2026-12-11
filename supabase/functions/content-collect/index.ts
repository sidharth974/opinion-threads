// Every 10 minutes (pg_cron): pulls topics from the enabled content_sources into content_items.
// Stores only headline, link, source name and (where licensed) a thumbnail. Never article text or photos.
import { admin, cors, fail, isCron, json } from '../_shared/http.ts';
import { findBlocked, isAllowedCover, isoSeconds, parseFeed, similarTitles, splitPublisher } from '../_shared/content.ts';

const UA = 'OpinionThreadsBot/1.0 (+https://sidharth974.github.io/opinion-threads/)';
const get = (url: string, headers: Record<string, string> = {}) =>
  fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(12_000) });

type Source = { id: string; kind: string; name: string; url: string | null; handle: string | null; channel_id: string | null; category: string | null; fetch_every_minutes: number; last_fetched_at: string | null; fail_count: number };
type Item = { external_id: string; title: string; url: string | null; summary: string | null; thumbnail_url: string | null; video_id: string | null; video_short?: boolean; credit: string | null; published_at: string | null };

const toIso = (s: string | null) => {
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};

async function fromRss(s: Source): Promise<Item[]> {
  if (!s.url) throw new Error('no_url');
  const res = await get(s.url);
  if (!res.ok) throw new Error(`http_${res.status}`);
  return parseFeed(await res.text(), 25).map((f) => {
    const sp = splitPublisher(f.title);
    return {
      external_id: f.id.slice(0, 300),
      title: sp.title,
      url: f.link.startsWith('https://') ? f.link : null,
      summary: f.summary && f.summary !== sp.title ? f.summary : null,
      thumbnail_url: null,
      video_id: null,
      credit: f.source ?? sp.publisher ?? s.name,
      published_at: toIso(f.published),
    };
  });
}

const WIKI_SKIP = /^(Main_Page|Special:|Wikipedia:|Portal:|File:|Category:|Help:|Talk:|User:|Template:)/;
async function fromWikipedia(): Promise<Item[]> {
  const d = new Date(Date.now() - 36 * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  const res = await get(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/${d.getUTCFullYear()}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())}`);
  if (!res.ok) throw new Error(`http_${res.status}`);
  const top = ((await res.json()).items?.[0]?.articles ?? []) as { article: string }[];
  const picks = top.filter((a) => !WIKI_SKIP.test(a.article)).slice(0, 12);
  const out: Item[] = [];
  for (const a of picks) {
    let extract: string | null = null;
    let thumb: string | null = null;
    try {
      const r = await get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(a.article)}`);
      if (r.ok) {
        const j = await r.json();
        extract = typeof j.extract === 'string' ? j.extract.slice(0, 300) : null;
        // Only freely licensed Commons images, never en.wikipedia "non-free" uploads.
        const src = j.thumbnail?.source as string | undefined;
        if (src && src.includes('/wikipedia/commons/')) thumb = src;
      }
    } catch { /* summary is optional */ }
    out.push({
      external_id: a.article,
      title: a.article.replace(/_/g, ' '),
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(a.article)}`,
      summary: extract,
      thumbnail_url: thumb,
      video_id: null,
      credit: thumb ? 'Wikipedia · image from Wikimedia Commons' : 'Wikipedia',
      published_at: null,
    });
  }
  return out;
}

async function fromHackerNews(): Promise<Item[]> {
  const ids = ((await (await get('https://hacker-news.firebaseio.com/v0/beststories.json')).json()) as number[]).slice(0, 12);
  const out: Item[] = [];
  for (const id of ids) {
    const j = await (await get(`https://hacker-news.firebaseio.com/v0/item/${id}.json`)).json();
    if (!j?.title || j.type !== 'story') continue;
    out.push({ external_id: String(id), title: j.title, url: `https://news.ycombinator.com/item?id=${id}`, summary: null, thumbnail_url: null, video_id: null, credit: 'Hacker News', published_at: j.time ? new Date(j.time * 1000).toISOString() : null });
  }
  return out;
}

/** A Short stays on /shorts/<id>; a normal video is redirected to /watch. */
async function isShort(id: string): Promise<boolean> {
  try {
    const res = await fetch(`https://www.youtube.com/shorts/${id}`, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(8_000), headers: { 'User-Agent': 'Mozilla/5.0' } });
    await res.body?.cancel();
    return res.url.includes('/shorts/');
  } catch {
    return false;
  }
}

async function fromYouTube(s: Source, db: ReturnType<typeof admin>): Promise<Item[]> {
  const key = Deno.env.get('YOUTUBE_API_KEY');
  if (!key) throw new Error('no_youtube_key');
  const yt = async (path: string) => {
    const res = await get(`https://www.googleapis.com/youtube/v3/${path}&key=${key}`);
    if (!res.ok) throw new Error(`yt_${res.status}`);
    return res.json();
  };
  let channelId = s.channel_id;
  if (!channelId) {
    if (!s.handle) throw new Error('no_handle');
    const j = await yt(`channels?part=id&forHandle=${encodeURIComponent(s.handle)}`);
    channelId = j.items?.[0]?.id ?? null;
    if (!channelId) throw new Error('channel_not_found');
    await db.from('content_sources').update({ channel_id: channelId }).eq('id', s.id);
  }
  const uploads = 'UU' + channelId.slice(2);
  const list = await yt(`playlistItems?part=contentDetails&playlistId=${uploads}&maxResults=15`);
  const ids = ((list.items ?? []) as { contentDetails: { videoId: string } }[]).map((i) => i.contentDetails.videoId);
  if (!ids.length) return [];
  const vids = await yt(`videos?part=snippet,contentDetails,status&id=${ids.join(',')}`);
  const out: Item[] = [];
  for (const v of (vids.items ?? []) as Record<string, any>[]) {
    // Short clips only (Shorts are up to 3 minutes), public, embeddable, not live.
    if (!v.status?.embeddable || v.status?.privacyStatus !== 'public') continue;
    if (v.snippet?.liveBroadcastContent && v.snippet.liveBroadcastContent !== 'none') continue;
    const secs = isoSeconds(v.contentDetails?.duration ?? '');
    if (secs === 0 || secs > 180) continue;
    const th = v.snippet?.thumbnails ?? {};
    const thumb = th.maxres?.url ?? th.standard?.url ?? th.high?.url ?? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;
    const short = await isShort(v.id);
    // Normal (landscape) videos play YouTube ads and an "Up next" screen in any embed and that cannot be turned off,
    // so by default only Shorts are collected. Set YT_SHORTS_ONLY=false to bring landscape clips back.
    if (!short && (Deno.env.get('YT_SHORTS_ONLY') ?? 'true') !== 'false') continue;
    out.push({
      external_id: v.id,
      title: String(v.snippet?.title ?? '').slice(0, 200),
      url: `https://www.youtube.com/watch?v=${v.id}`,
      summary: null,
      thumbnail_url: isAllowedCover(thumb) ? thumb : null,
      video_id: v.id,
      video_short: short,
      credit: v.snippet?.channelTitle ?? s.name,
      published_at: v.snippet?.publishedAt ?? null,
    });
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!isCron(req)) return fail(401, 'unauthorized');
  const db = admin();

  const { data: enabled } = await db.from('app_config').select('value').eq('key', 'content_enabled').maybeSingle();
  if (enabled && enabled.value === false) return json({ skipped: 'disabled' });
  const { data: bw } = await db.from('app_config').select('value').eq('key', 'content_blocked_words').maybeSingle();
  const blocked = (Array.isArray(bw?.value) ? bw!.value : []) as string[];

  const { data: sources } = await db.from('content_sources').select('*').eq('enabled', true);
  const now = Date.now();
  const due = ((sources ?? []) as Source[]).filter((s) => {
    const every = s.fetch_every_minutes * 60_000 * (s.fail_count >= 5 ? 6 : 1); // back off broken sources
    return !s.last_fetched_at || now - Date.parse(s.last_fetched_at) >= every - 20_000;
  });

  // Titles seen in the last 2 days, to skip near-duplicates across sources.
  const { data: recent } = await db.from('content_items').select('title').gte('fetched_at', new Date(now - 48 * 3600_000).toISOString()).limit(600);
  const seen = ((recent ?? []) as { title: string }[]).map((r) => r.title);

  const summary = { sources: due.length, added: 0, skipped: 0, errors: 0 };
  for (const s of due) {
    try {
      const items = s.kind === 'rss' ? await fromRss(s) : s.kind === 'wikipedia' ? await fromWikipedia() : s.kind === 'hackernews' ? await fromHackerNews() : s.kind === 'youtube_channel' ? await fromYouTube(s, db) : [];
      const rows: Record<string, unknown>[] = [];
      for (const it of items) {
        if (!it.title || seen.some((t) => similarTitles(t, it.title))) continue;
        seen.push(it.title);
        const hit = findBlocked(`${it.title} ${it.summary ?? ''}`, blocked);
        rows.push({
          source_id: s.id,
          external_id: it.external_id,
          title: it.title.slice(0, 300),
          url: it.url,
          summary: it.summary,
          category: s.category,
          thumbnail_url: it.thumbnail_url,
          video_id: it.video_id,
          video_short: it.video_short ?? false,
          credit: it.credit,
          published_at: it.published_at,
          status: hit ? 'skipped' : 'new',
        });
        if (hit) summary.skipped++;
      }
      if (rows.length) {
        const { data: ins } = await db.from('content_items').upsert(rows, { onConflict: 'source_id,external_id', ignoreDuplicates: true }).select('id');
        summary.added += ins?.length ?? 0;
      }
      await db.from('content_sources').update({ last_fetched_at: new Date().toISOString(), last_error: null, fail_count: 0 }).eq('id', s.id);
    } catch (e) {
      summary.errors++;
      const msg = e instanceof Error ? e.message : String(e);
      // A missing YouTube key is a setup state, not a failure.
      await db.from('content_sources').update({ last_fetched_at: new Date().toISOString(), last_error: msg.slice(0, 200), fail_count: msg === 'no_youtube_key' ? 0 : s.fail_count + 1 }).eq('id', s.id);
    }
  }
  return json(summary);
});
