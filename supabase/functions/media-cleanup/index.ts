// Hourly (pg_cron -> private.hourly): removes orphaned / rejected uploads and their storage objects.
import { admin, cors, fail, isCron, json } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!isCron(req)) return fail(401, 'unauthorized');

  const db = admin();
  const dayAgo = new Date(Date.now() - 24 * 3600_000).toISOString();
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();

  const { data: orphans, error } = await db
    .from('media')
    .select('id, context, storage_path, thumb_path')
    .or(`and(prompt_id.is.null,thread_id.is.null,created_at.lt.${dayAgo}),and(status.eq.rejected,created_at.lt.${hourAgo})`)
    .limit(500);
  if (error) return fail(500, error.message);

  let removedFiles = 0;
  const ids: string[] = [];
  for (const m of orphans ?? []) {
    ids.push(m.id);
    // owner_create_prompts copies rows that share one object: only delete the file when no other row uses it.
    const { count } = await db.from('media').select('id', { count: 'exact', head: true }).eq('storage_path', m.storage_path).neq('id', m.id);
    if ((count ?? 0) > 0) continue;
    const bucket = m.context === 'thread' ? 'thread-media' : 'prompt-media';
    const paths = [m.storage_path, ...(m.thumb_path ? [m.thumb_path] : [])];
    const { error: rmErr } = await db.storage.from(bucket).remove(paths);
    if (!rmErr) removedFiles += paths.length;
  }
  if (ids.length) await db.from('media').delete().in('id', ids);
  return json({ rows: ids.length, files: removedFiles });
});
