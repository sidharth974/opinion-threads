// Emails new in-app feedback to the app owner (Resend). Called by the DB (submit_feedback / 10-minute sweep).
// Secrets: RESEND_API_KEY (required to send), FEEDBACK_FROM (optional, default "Opinion Threads <onboarding@resend.dev>"),
// FEEDBACK_TO (optional; default = the owner's account email). Without a key the feedback stays in the app's Feedback inbox.
import { admin, cors, fail, isCron, json } from '../_shared/http.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!isCron(req)) return fail(401, 'unauthorized');
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return json({ skipped: 'no_resend_key' });
  const db = admin();

  let to = Deno.env.get('FEEDBACK_TO') ?? '';
  if (!to) {
    const { data } = await db.from('profiles').select('email').eq('role', 'owner').limit(1).maybeSingle();
    to = data?.email ?? '';
  }
  if (!to) return json({ skipped: 'no_owner_email' });

  const { data: rows } = await db.from('app_feedback').select('*').is('emailed_at', null).order('created_at').limit(20);
  const from = Deno.env.get('FEEDBACK_FROM') ?? 'Opinion Threads <onboarding@resend.dev>';
  let sent = 0;
  let lastError: string | null = null;
  for (const f of rows ?? []) {
    const { data: u } = f.user_id ? await db.from('profiles').select('display_name, anon_handle, email').eq('id', f.user_id).maybeSingle() : { data: null };
    const who = u ? `${u.display_name ?? u.anon_handle ?? 'Member'}${u.email ? ` <${u.email}>` : ''}` : 'Unknown member';
    const stars = f.rating ? '★'.repeat(f.rating) + '☆'.repeat(5 - f.rating) : 'no rating';
    const subject = `[Opinion Threads] ${f.kind} feedback${f.rating ? ` · ${f.rating}/5` : ''}`;
    const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:560px">
      <p style="margin:0 0 8px;color:#5B6275">${esc(f.kind)} · ${stars} · v${esc(f.app_version ?? '?')} · ${esc(f.platform ?? '?')}</p>
      <p style="white-space:pre-wrap;font-size:16px;line-height:1.5;margin:0 0 16px">${esc(f.message)}</p>
      <p style="margin:0;color:#5B6275;font-size:13px">From ${esc(who)} · ${new Date(f.created_at).toUTCString()}</p></div>`;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, html, ...(u?.email ? { reply_to: u.email } : {}) }),
    });
    if (res.ok) {
      await db.from('app_feedback').update({ emailed_at: new Date().toISOString() }).eq('id', f.id);
      sent++;
    } else {
      lastError = `resend_${res.status} ${(await res.text()).slice(0, 160)}`;
      break;
    }
  }
  return json({ sent, error: lastError });
});
