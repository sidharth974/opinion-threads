// Every minute (pg_cron -> private.tick): delivers "new prompt" notifications through Expo's push service.
import { admin, cors, fail, isCron, json } from '../_shared/http.ts';

const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
const MAX_ATTEMPTS = 5;

type Ticket = { status: 'ok' | 'error'; message?: string; details?: { error?: string } };

async function sendBatch(messages: Record<string, unknown>[]): Promise<Ticket[]> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const token = Deno.env.get('EXPO_ACCESS_TOKEN');
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(EXPO_URL, { method: 'POST', headers, body: JSON.stringify(messages) });
  if (!res.ok) throw new Error(`expo_push_${res.status}`);
  const body = await res.json();
  return body.data as Ticket[];
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!isCron(req)) return fail(401, 'unauthorized');

  const db = admin();
  const { data: jobs } = await db
    .from('notification_outbox')
    .select('id, prompt_id, attempts')
    .eq('state', 'pending')
    .lt('attempts', MAX_ATTEMPTS)
    .order('id')
    .limit(10);

  const summary = { jobs: 0, sent: 0, pruned: 0 };
  for (const job of jobs ?? []) {
    // Claim: only one concurrent invocation can bump attempts from the value it read.
    const { data: claimed } = await db
      .from('notification_outbox')
      .update({ attempts: job.attempts + 1 })
      .eq('id', job.id)
      .eq('state', 'pending')
      .eq('attempts', job.attempts)
      .select('id');
    if (!claimed?.length) continue;
    summary.jobs++;

    try {
      const { data: prompt } = await db.from('prompts').select('title, status').eq('id', job.prompt_id).maybeSingle();
      if (!prompt || prompt.status !== 'published') {
        await db.from('notification_outbox').update({ state: 'sent', sent_at: new Date().toISOString(), last_error: 'prompt_not_published' }).eq('id', job.id);
        continue;
      }

      for (let from = 0; ; from += 1000) {
        const { data: rows, error } = await db
          .from('push_tokens')
          .select('token, profiles!inner(push_enabled, is_banned, role)')
          .eq('profiles.push_enabled', true)
          .eq('profiles.is_banned', false)
          .eq('profiles.role', 'user')
          .order('token')
          .range(from, from + 999);
        if (error) throw error;
        if (!rows?.length) break;

        for (let i = 0; i < rows.length; i += 100) {
          const chunk = rows.slice(i, i + 100);
          const tickets = await sendBatch(
            chunk.map((r) => ({
              to: r.token,
              title: 'New prompt',
              body: String(prompt.title).slice(0, 140),
              data: { prompt_id: job.prompt_id },
              channelId: 'default',
              sound: null,
            })),
          );
          const dead: string[] = [];
          tickets.forEach((t, idx) => {
            if (t.status === 'ok') summary.sent++;
            else if (t.details?.error === 'DeviceNotRegistered') dead.push(chunk[idx].token);
          });
          if (dead.length) {
            await db.from('push_tokens').delete().in('token', dead);
            summary.pruned += dead.length;
          }
        }
        if (rows.length < 1000) break;
      }
      await db.from('notification_outbox').update({ state: 'sent', sent_at: new Date().toISOString(), last_error: null }).eq('id', job.id);
    } catch (e) {
      const exhausted = job.attempts + 1 >= MAX_ATTEMPTS;
      await db
        .from('notification_outbox')
        .update({ last_error: String((e as Error).message ?? e).slice(0, 300), ...(exhausted ? { state: 'failed' } : {}) })
        .eq('id', job.id);
    }
  }
  // Personal notifications (replies, reactions, Spotlight...). "New prompt" is delivered above via the outbox.
  const { data: pending } = await db
    .from('notifications')
    .select('id, user_id, title, body, data')
    .eq('pushed', false)
    .order('created_at')
    .limit(200);
  for (const n of pending ?? []) {
    const { data: claimed } = await db.from('notifications').update({ pushed: true }).eq('id', n.id).eq('pushed', false).select('id');
    if (!claimed?.length) continue;
    const { data: rows } = await db
      .from('push_tokens')
      .select('token, profiles!inner(push_enabled, is_banned)')
      .eq('user_id', n.user_id)
      .eq('profiles.push_enabled', true)
      .eq('profiles.is_banned', false);
    if (!rows?.length) continue;
    try {
      const tickets = await sendBatch(
        rows.map((r) => ({ to: r.token, title: n.title, body: n.body ?? undefined, data: n.data ?? {}, channelId: 'default', sound: null })),
      );
      const dead: string[] = [];
      tickets.forEach((t, idx) => {
        if (t.status === 'ok') summary.sent++;
        else if (t.details?.error === 'DeviceNotRegistered') dead.push(rows[idx].token);
      });
      if (dead.length) {
        await db.from('push_tokens').delete().in('token', dead);
        summary.pruned += dead.length;
      }
    } catch {
      // Best effort: the entry is still in the in-app inbox.
    }
  }
  return json(summary);
});
