// Hourly (pg_cron): turns the best new topics into neutral two-sided polls with an AI model, then queues them.
// Provider is a setting: AI_PROVIDER = gemini (default) | anthropic | openai (any OpenAI-compatible API, e.g. xAI Grok).
import { admin, cors, fail, isCron, json } from '../_shared/http.ts';
import { findImage } from '../_shared/images.ts';
import { buildUserPrompt, isAllowedCover, SYSTEM_PROMPT, validateDraft } from '../_shared/content.ts';

const MAX_AI_CALLS = 8;
const MAX_DRAFTS_PER_RUN = 6;

async function ask(userText: string): Promise<string> {
  const provider = (Deno.env.get('AI_PROVIDER') ?? 'gemini').toLowerCase();
  const key = Deno.env.get('AI_API_KEY');
  if (!key) throw new Error('no_ai_key');
  const signal = AbortSignal.timeout(30_000);

  if (provider === 'gemini') {
    const primary = Deno.env.get('AI_MODEL') ?? 'gemini-flash-lite-latest';
    const fallback = Deno.env.get('AI_FALLBACK_MODEL') ?? 'gemini-flash-latest';
    // Google returns 429/503 under load: retry once, then fall back to a lighter model.
    let res: Response | null = null;
    let model = primary;
    let lastErr = '';
    // Slow, overloaded (429/503) or timed out: retry once, then fall back to the fast lite model.
    for (const [m, wait, ms] of [[primary, 0, 20_000], [primary, 1500, 20_000], [fallback, 0, 25_000]] as const) {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      model = m;
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
          method: 'POST',
          signal: AbortSignal.timeout(ms),
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [{ role: 'user', parts: [{ text: userText }] }],
            generationConfig: { temperature: 0.7, maxOutputTokens: 3500, responseMimeType: 'application/json' },
          }),
        });
      } catch (e) {
        res = null;
        lastErr = e instanceof Error ? e.message : String(e);
        continue;
      }
      if (res.ok || (res.status !== 429 && res.status !== 503)) break;
    }
    if (!res) throw new Error(`ai_unreachable ${model} ${lastErr}`.slice(0, 160));
    if (!res.ok) throw new Error(`ai_http_${res.status} ${model} ${(await res.text()).slice(0, 160).replace(/\s+/g, ' ')}`);
    const j = await res.json();
    return String(j.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
  }

  if (provider === 'anthropic') {
    const model = Deno.env.get('AI_MODEL') ?? 'claude-haiku-5-5';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 3000, system: SYSTEM_PROMPT, messages: [{ role: 'user', content: userText }] }),
    });
    if (!res.ok) throw new Error(`ai_http_${res.status}`);
    const j = await res.json();
    return String(j.content?.[0]?.text ?? '');
  }

  // OpenAI-compatible (xAI Grok by default)
  const base = Deno.env.get('AI_BASE_URL') ?? 'https://api.x.ai/v1';
  const model = Deno.env.get('AI_MODEL') ?? 'grok-4.3';
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, temperature: 0.7, max_tokens: 3000, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: userText }] }),
  });
  if (!res.ok) throw new Error(`ai_http_${res.status}`);
  const j = await res.json();
  return String(j.choices?.[0]?.message?.content ?? '');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!isCron(req)) return fail(401, 'unauthorized');
  const db = admin();

  const cfg = async (key: string) => (await db.from('app_config').select('value').eq('key', key).maybeSingle()).data?.value;
  if ((await cfg('content_enabled')) === false) return json({ skipped: 'disabled' });
  const autoPublish = (await cfg('content_auto_publish')) !== false;
  const cap = Number((await cfg('content_daily_cap')) ?? 10);
  const bw = await cfg('content_blocked_words');
  const blocked = (Array.isArray(bw) ? bw : []) as string[];

  // How many drafts do we need? Enough to cover the rest of today's cap plus a small buffer.
  const dayStart = new Date(Date.now() + 5.5 * 3600_000);
  dayStart.setUTCHours(0, 0, 0, 0);
  const dayStartUtc = new Date(dayStart.getTime() - 5.5 * 3600_000).toISOString();
  const { count: publishedToday } = await db.from('prompts').select('id', { count: 'exact', head: true }).not('auto_kind', 'is', null).gte('created_at', dayStartUtc);
  const { count: queued } = await db.from('content_drafts').select('id', { count: 'exact', head: true }).in('status', ['approved', 'pending']);
  const need = Math.min(MAX_DRAFTS_PER_RUN, Math.max(0, cap - (publishedToday ?? 0) + 2 - (queued ?? 0)));
  if (need === 0) return json({ skipped: 'queue_full' });

  // Candidates: new items from the last 2 days, one per category in turn so one story can't take over.
  const { data: items } = await db.from('content_items').select('*').eq('status', 'new').gte('fetched_at', new Date(Date.now() - 48 * 3600_000).toISOString()).order('fetched_at', { ascending: false }).limit(120);
  const byCat = new Map<string, Record<string, any>[]>();
  for (const it of items ?? []) {
    const k = String(it.category ?? 'Other');
    byCat.set(k, [...(byCat.get(k) ?? []), it]);
  }
  for (const [k, list] of byCat) byCat.set(k, [...list.filter((x) => x.video_id), ...list.filter((x) => !x.video_id)]); // media first
  const order: Record<string, any>[] = [];
  for (let i = 0; order.length < (items?.length ?? 0); i++) {
    let any = false;
    for (const list of byCat.values()) if (list[i]) { order.push(list[i]); any = true; }
    if (!any) break;
  }

  const summary = { drafted: 0, skipped: 0, calls: 0, error: null as string | null };
  for (const it of order) {
    if (summary.drafted >= need || summary.calls >= MAX_AI_CALLS) break;
    summary.calls++;
    let reply: string;
    try {
      reply = await ask(buildUserPrompt({ title: it.title, summary: it.summary, category: it.category, credit: it.credit }));
    } catch (e) {
      summary.error = e instanceof Error ? e.message : String(e);
      break; // no key / provider down: stop this run, the stock list covers the gap
    }
    const d = validateDraft(reply, blocked, it.category);
    if (typeof d === 'string') {
      summary.skipped++;
      await db.from('content_items').update({ status: 'skipped' }).eq('id', it.id);
      continue;
    }
    let cover: string | null = isAllowedCover(it.thumbnail_url) ? it.thumbnail_url : null;
    let coverCredit: string | null = cover ? (it.video_id ? `Video: ${it.credit ?? 'YouTube'} on YouTube` : String(it.credit ?? 'Wikimedia Commons')) : null;
    if (!cover) {
      // No video thumbnail: attach a free-licence photo matching the AI's generic image hint.
      let hint = '';
      try { hint = String(JSON.parse(reply.match(/\{[\s\S]*\}/)?.[0] ?? '{}').image_query ?? ''); } catch { /* no hint */ }
      const img = hint ? await findImage(hint) : null;
      if (img) { cover = img.url; coverCredit = img.credit; }
    }
    await db.from('content_drafts').insert({
      item_id: it.id,
      title: d.title,
      body: d.body,
      article: d.article,
      i18n: d.i18n,
      category: d.category,
      poll_options: d.poll_options,
      cover_url: cover,
      cover_credit: coverCredit ? coverCredit.slice(0, 120) : null,
      video_id: it.video_id ?? null,
      video_short: it.video_short ?? false,
      source_name: it.credit ?? null,
      source_url: typeof it.url === 'string' && it.url.startsWith('https://') ? it.url : null,
      origin: 'ai',
      status: autoPublish ? 'approved' : 'pending',
    });
    await db.from('content_items').update({ status: 'drafted' }).eq('id', it.id);
    summary.drafted++;
  }
  return json(summary);
});
