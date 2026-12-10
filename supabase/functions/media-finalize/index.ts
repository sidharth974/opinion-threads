// Verifies an uploaded object (size + magic bytes) and flips media.status to 'ready' or 'rejected'.
// Called by the app right after the upload, with the user's JWT.
import { admin, cors, fail, json, requireUser } from '../_shared/http.ts';

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.slice(from, to));

function matchesMime(head: Uint8Array, mime: string): boolean {
  switch (mime) {
    case 'image/jpeg':
      return startsWith(head, [0xff, 0xd8, 0xff]);
    case 'image/png':
      return startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/webp':
      return ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 12) === 'WEBP';
    case 'video/mp4':
    case 'video/quicktime':
      return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(ascii(head, 4, 8));
    // Documents and archives. OOXML files (docx/xlsx/pptx) are zip containers.
    case 'application/pdf':
      return ascii(head, 0, 4) === '%PDF';
    case 'application/zip':
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
    case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
      return startsWith(head, [0x50, 0x4b, 0x03, 0x04]) || startsWith(head, [0x50, 0x4b, 0x05, 0x06]);
    // Legacy Office (OLE compound file).
    case 'application/msword':
    case 'application/vnd.ms-excel':
    case 'application/vnd.ms-powerpoint':
      return startsWith(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    // Plain text: no control bytes (rejects binaries renamed to .txt/.csv, and executables).
    case 'text/plain':
    case 'text/csv':
      return head.length > 0 && head.every((v) => v === 9 || v === 10 || v === 13 || v >= 32);
    case 'audio/mpeg':
      return ascii(head, 0, 3) === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
    case 'audio/mp4':
      return ascii(head, 4, 8) === 'ftyp';
    case 'audio/wav':
      return ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 12) === 'WAVE';
    default:
      return false;
  }
}

async function probe(db: ReturnType<typeof admin>, bucket: string, path: string) {
  const { data, error } = await db.storage.from(bucket).createSignedUrl(path, 60);
  if (error || !data) return null;
  const res = await fetch(data.signedUrl, { headers: { Range: 'bytes=0-31' } });
  if (!res.ok && res.status !== 206) return null;
  const head = new Uint8Array(await res.arrayBuffer());
  const total = Number((res.headers.get('content-range') ?? '').split('/')[1] ?? res.headers.get('content-length'));
  return { head, total: Number.isFinite(total) ? total : -1 };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail(405, 'method_not_allowed');

  const user = await requireUser(req);
  if (!user) return fail(401, 'not_authenticated');
  const body = await req.json().catch(() => null);
  const mediaId = body?.media_id;
  if (typeof mediaId !== 'string') return fail(400, 'media_id_required');

  const db = admin();
  const { data: m } = await db.from('media').select('*').eq('id', mediaId).maybeSingle();
  if (!m || m.uploader_id !== user.id) return fail(404, 'not_found');
  if (m.status === 'ready') return json({ ok: true });
  if (m.status !== 'pending') return fail(409, 'invalid_media');

  const bucket = m.context === 'thread' ? 'thread-media' : 'prompt-media';
  const reject = async (reason: string) => {
    await db.from('media').update({ status: 'rejected' }).eq('id', m.id);
    await db.storage.from(bucket).remove([m.storage_path, ...(m.thumb_path ? [m.thumb_path] : [])]);
    return fail(422, reason);
  };

  const main = await probe(db, bucket, m.storage_path);
  if (!main) return reject('upload_missing');
  if (main.total !== Number(m.size_bytes)) return reject('size_mismatch');
  if (!matchesMime(main.head, m.mime)) return reject('invalid_media');

  let thumbPath: string | null = m.thumb_path;
  if (thumbPath) {
    const t = await probe(db, bucket, thumbPath);
    if (!t || !matchesMime(t.head, 'image/jpeg') || t.total > 2_000_000) {
      await db.storage.from(bucket).remove([thumbPath]);
      thumbPath = null; // thumbnails are optional; the video itself is valid
    }
  }

  const { error } = await db.from('media').update({ status: 'ready', thumb_path: thumbPath }).eq('id', m.id).eq('status', 'pending');
  if (error) return fail(500, 'finalize_failed');
  return json({ ok: true });
});
