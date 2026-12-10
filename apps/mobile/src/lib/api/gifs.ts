import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

export type Gif = { id: string; preview: string; url: string; width: number; height: number };

/** Starting points for Indian meme / reaction GIFs. */
export const GIF_TOPICS = ['Indian reaction', 'Bollywood', 'Desi memes', 'Funny Hindi', 'Cricket', 'Hera Pheri', 'Shah Rukh Khan', 'Dance', 'Wow', 'Facepalm'];

type Img = { url: string; width: string; height: string };
type Hit = { id: string; images: { fixed_width: Img; fixed_width_small: Img } };

/** Query strings are dropped: the server only accepts plain media.giphy.com paths. */
const clean = (u: string) => u.split('?')[0];

export function useDebounced<T>(value: T, ms = 400): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useGifs(query: string, apiKey: string | undefined, enabled: boolean) {
  const q = query.trim() || 'indian reaction';
  return useQuery({
    queryKey: ['gifs', q],
    enabled: enabled && !!apiKey,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Gif[]> => {
      const url = `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(apiKey!)}&q=${encodeURIComponent(q)}&limit=30&rating=pg-13&lang=en&bundle=messaging_non_clips`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status === 429 ? 'GIF search is busy, try again in a moment' : 'Could not load GIFs');
      const json = (await res.json()) as { data: Hit[] };
      return (json.data ?? []).map((h) => ({
        id: h.id,
        preview: clean(h.images.fixed_width_small.url),
        url: clean(h.images.fixed_width.url),
        width: Number(h.images.fixed_width.width) || 200,
        height: Number(h.images.fixed_width.height) || 200,
      }));
    },
  });
}
