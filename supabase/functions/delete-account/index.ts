// Self-service account deletion (App Store 5.1.1(v)): anonymises comments, removes uploads, deletes the auth user.
import { admin, cors, fail, json, requireUser } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail(405, 'method_not_allowed');

  const user = await requireUser(req);
  if (!user) return fail(401, 'not_authenticated');
  const db = admin();

  const { data: files, error } = await db.rpc('anonymize_user', { p_user: user.id });
  if (error) return fail(error.message.includes('cannot_delete_owner') ? 403 : 500, error.message.includes('cannot_delete_owner') ? 'The owner account cannot be deleted.' : 'delete_failed');

  const byBucket = new Map<string, string[]>();
  for (const f of (files ?? []) as { bucket: string; path: string; thumb_path: string | null }[]) {
    const list = byBucket.get(f.bucket) ?? [];
    list.push(f.path, ...(f.thumb_path ? [f.thumb_path] : []));
    byBucket.set(f.bucket, list);
  }
  for (const [bucket, paths] of byBucket) {
    for (let i = 0; i < paths.length; i += 100) await db.storage.from(bucket).remove(paths.slice(i, i + 100));
  }

  const { error: delErr } = await db.auth.admin.deleteUser(user.id);
  if (delErr) return fail(500, 'delete_failed');
  return json({ ok: true });
});
