import { useQuery } from '@tanstack/react-query';

import { keys } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import type { MediaItem } from '@/types/db';

/** Public bucket -> stable URL. Private bucket -> short-lived signed URL, cached for most of its lifetime. */
export function useMediaUrl(bucket: MediaItem['bucket'], path: string | null | undefined) {
  const isPublic = bucket === 'prompt-media';
  const q = useQuery({
    queryKey: keys.mediaUrl(bucket, path ?? ''),
    enabled: !!path && !isPublic,
    staleTime: 50 * 60_000,
    gcTime: 55 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  if (!path) return null;
  if (isPublic) return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  return q.data ?? null;
}
