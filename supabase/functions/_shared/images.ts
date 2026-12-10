// Finds a free-licence photo for a poll that has no video thumbnail. Pexels (needs PEXELS_API_KEY) first, then
// Wikimedia Commons (no key). Only hosts allowed by prompts.cover_url are returned; credit text is always included.
import { isAllowedCover } from './content.ts';

export type Found = { url: string; credit: string };

const clean = (s: string) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);

async function pexels(q: string, key: string): Promise<Found | null> {
  const res = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=5&orientation=landscape`, {
    headers: { Authorization: key },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const j = await res.json();
  for (const p of (j.photos ?? []) as Record<string, any>[]) {
    const url = p.src?.large ?? p.src?.medium;
    if (isAllowedCover(url)) return { url, credit: `Photo: ${clean(String(p.photographer ?? 'Pexels'))} on Pexels` };
  }
  return null;
}

async function commons(q: string): Promise<Found | null> {
  const api =
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=8' +
    `&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&prop=imageinfo&iiprop=url|mime|extmetadata&iiurlwidth=800`;
  const res = await fetch(api, { headers: { 'User-Agent': 'OpinionThreadsBot/1.0' }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return null;
  const pages = Object.values((await res.json()).query?.pages ?? {}) as Record<string, any>[];
  for (const pg of pages) {
    const ii = pg.imageinfo?.[0];
    const url = typeof ii?.thumburl === 'string' ? ii.thumburl.replace('://thumb.wikimedia.org/', '://upload.wikimedia.org/').split('?')[0] : null;
    if (!ii || !/^image\/(jpeg|png)$/.test(ii.mime ?? '') || !isAllowedCover(url)) continue;
    const m = ii.extmetadata ?? {};
    const lic = clean(String(m.LicenseShortName?.value ?? ''));
    if (!/^(CC BY|CC0|Public domain|PD)/i.test(lic)) continue; // skip anything we can't credit freely
    const artist = clean(String(m.Artist?.value ?? 'Wikimedia Commons'));
    return { url, credit: `Photo: ${artist} (${lic}) via Wikimedia Commons` };
  }
  return null;
}

export async function findImage(query: string): Promise<Found | null> {
  const q = query.replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (q.length < 3) return null;
  try {
    const key = Deno.env.get('PEXELS_API_KEY');
    return (key ? await pexels(q, key) : null) ?? (await commons(q));
  } catch {
    return null;
  }
}
