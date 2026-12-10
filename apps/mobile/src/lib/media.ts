import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { useCallback, useEffect, useRef, useState } from 'react';

import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { AppConfig, MediaKind } from '@/types/db';

export type Attachment = {
  key: string;
  kind: MediaKind;
  localUri: string;
  thumbUri: string | null;
  status: 'uploading' | 'ready' | 'error';
  progress: number; // 0..1
  mediaId?: string;
  error?: string;
  durationMs?: number | null;
};

type Limits = Pick<AppConfig, 'max_image_bytes' | 'max_video_bytes' | 'max_video_seconds'>;

const MAX_IMAGE_EDGE = 1600;

/**
 * Re-encodes to JPEG at a bounded size. Besides saving bandwidth this strips EXIF (GPS, device),
 * which matters because comments are anonymous by default.
 */
async function prepareImage(asset: ImagePicker.ImagePickerAsset) {
  const resize = asset.width >= asset.height ? { width: Math.min(asset.width, MAX_IMAGE_EDGE) } : { height: Math.min(asset.height, MAX_IMAGE_EDGE) };
  const out = await ImageManipulator.manipulateAsync(asset.uri, [{ resize }], {
    compress: 0.82,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return { uri: out.uri, width: out.width, height: out.height, mime: 'image/jpeg' as const };
}

function videoMime(asset: ImagePicker.ImagePickerAsset): 'video/mp4' | 'video/quicktime' {
  const m = (asset.mimeType ?? '').toLowerCase();
  if (m === 'video/quicktime' || /\.mov$/i.test(asset.fileName ?? asset.uri)) return 'video/quicktime';
  return 'video/mp4';
}

async function readBlob(uri: string): Promise<Blob> {
  const res = await fetch(uri);
  return res.blob();
}

/** PUT-style upload with progress via XHR (supabase-js does not expose upload progress). */
async function uploadObject(bucket: string, path: string, blob: Blob, contentType: string, onProgress?: (f: number) => void) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('not_authenticated');
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}/storage/v1/object/${bucket}/${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    if (anon) xhr.setRequestHeader('apikey', anon);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.setRequestHeader('cache-control', 'max-age=31536000');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload_failed_${xhr.status}`)));
    xhr.onerror = () => reject(new Error('Network request failed'));
    xhr.ontimeout = () => reject(new Error('Network request failed'));
    xhr.timeout = 5 * 60_000;
    xhr.send(blob);
  });
}

async function uploadOne(
  context: 'thread' | 'prompt',
  asset: ImagePicker.ImagePickerAsset,
  limits: Limits,
  onProgress: (f: number) => void,
): Promise<{ mediaId: string; thumbUri: string | null; durationMs: number | null }> {
  const isVideo = asset.type === 'video';
  let uri = asset.uri;
  let mime: string;
  let width: number | undefined = asset.width;
  let height: number | undefined = asset.height;
  let durationMs: number | null = null;

  if (isVideo) {
    durationMs = Math.round(asset.duration ?? 0);
    if (!durationMs) throw new Error('video_too_long');
    if (durationMs > limits.max_video_seconds * 1000) throw new Error('video_too_long');
    mime = videoMime(asset);
  } else {
    const p = await prepareImage(asset);
    uri = p.uri;
    width = p.width;
    height = p.height;
    mime = p.mime;
  }

  const blob = await readBlob(uri);
  const max = isVideo ? limits.max_video_bytes : limits.max_image_bytes;
  if (blob.size > max) throw new Error('file_too_large');

  const { data: slot, error } = await supabase
    .rpc('create_media_slot', {
      p_context: context,
      p_kind: isVideo ? 'video' : 'image',
      p_mime: mime,
      p_size: blob.size,
      p_width: width ?? null,
      p_height: height ?? null,
      p_duration_ms: durationMs,
    })
    .single();
  if (error) throw error;
  const s = slot as { id: string; bucket: string; path: string; thumb_path: string | null };

  let thumbUri: string | null = null;
  if (isVideo && s.thumb_path) {
    const t = await VideoThumbnails.getThumbnailAsync(uri, { time: Math.min(1000, Math.floor((durationMs ?? 1000) / 2)), quality: 0.7 });
    thumbUri = t.uri;
    await uploadObject(s.bucket, s.thumb_path, await readBlob(t.uri), 'image/jpeg');
  }
  await uploadObject(s.bucket, s.path, blob, mime, onProgress);

  const { error: finErr } = await supabase.functions.invoke('media-finalize', { body: { media_id: s.id } });
  if (finErr) {
    const ctx = (finErr as { context?: Response }).context;
    const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? 'invalid_media');
  }
  return { mediaId: s.id, thumbUri: thumbUri ?? (isVideo ? null : uri), durationMs };
}

export type PickMode = 'image' | 'video';

/**
 * Attachment tray state: picks, uploads immediately (so progress can show in the tray) and exposes the
 * finished media ids to hand to post_thread / owner_create_prompts.
 */
export function useAttachments(context: 'thread' | 'prompt', limits: Limits) {
  const [items, setItems] = useState<Attachment[]>([]);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const patch = useCallback((key: string, p: Partial<Attachment>) => {
    if (!mounted.current) return;
    setItems((cur) => cur.map((a) => (a.key === key ? { ...a, ...p } : a)));
  }, []);

  const add = useCallback(
    async (mode: PickMode, remaining: number): Promise<string | null> => {
      if (remaining <= 0) return 'too_many_attachments';
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: mode === 'image' ? ['images'] : ['videos'],
        allowsMultipleSelection: mode === 'image' && remaining > 1,
        selectionLimit: mode === 'image' ? remaining : 1,
        quality: 1,
        videoMaxDuration: limits.max_video_seconds,
        exif: false,
      });
      if (res.canceled) return null;
      let firstError: string | null = null;
      for (const asset of res.assets.slice(0, remaining)) {
        const key = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const local = asset.uri;
        setItems((cur) => [...cur, { key, kind: asset.type === 'video' ? 'video' : 'image', localUri: local, thumbUri: asset.type === 'video' ? null : local, status: 'uploading', progress: 0 }]);
        uploadOne(context, asset, limits, (f) => patch(key, { progress: f }))
          .then((r) => patch(key, { status: 'ready', progress: 1, mediaId: r.mediaId, thumbUri: r.thumbUri, durationMs: r.durationMs }))
          .catch((e) => {
            firstError ??= errorMessage(e);
            patch(key, { status: 'error', error: errorMessage(e) });
          });
      }
      return firstError;
    },
    [context, limits, patch],
  );

  const remove = useCallback((key: string) => setItems((cur) => cur.filter((a) => a.key !== key)), []);
  const reset = useCallback(() => setItems([]), []);

  return {
    items,
    add,
    remove,
    reset,
    uploading: items.some((a) => a.status === 'uploading'),
    hasError: items.some((a) => a.status === 'error'),
    mediaIds: items.filter((a) => a.status === 'ready' && a.mediaId).map((a) => a.mediaId as string),
    imageCount: items.filter((a) => a.kind === 'image' && a.status !== 'error').length,
    videoCount: items.filter((a) => a.kind === 'video' && a.status !== 'error').length,
  };
}
