import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';

import { keys } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import type { FeedPrompt } from '@/types/db';

const PAGE = 20;

export type FeedSort = 'latest' | 'trending' | 'heated';

export function useFeed(category: string | null, sort: FeedSort = 'latest', search = '') {
  const term = search.trim().replace(/[%,()*]/g, ' ').slice(0, 60);
  return useInfiniteQuery({
    queryKey: keys.feed(category, sort, term),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let q = supabase.from('feed_prompts').select('*');
      if (sort === 'trending') q = q.eq('is_open', true).order('vote_count', { ascending: false });
      if (sort === 'heated') q = q.eq('is_open', true).eq('is_heated', true).order('comment_count', { ascending: false });
      q = q.order('published_at', { ascending: false }).order('id', { ascending: false }).range(pageParam, pageParam + PAGE - 1);
      if (category?.startsWith('cats:')) q = q.in('category', category.slice(5).split(',').filter(Boolean));
      else if (category) q = q.eq('category', category);
      if (term) q = q.or(`title.ilike.%${term}%,body.ilike.%${term}%`);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as FeedPrompt[];
    },
    getNextPageParam: (last, all) => (last.length < PAGE ? undefined : all.length * PAGE),
  });
}

/** Open polls that carry a video, newest first, for the full-screen Watch pager. */
export function useWatchFeed() {
  return useQuery({
    queryKey: ['feed', 'watch'] as const,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('feed_prompts')
        .select('*')
        .eq('is_open', true)
        .not('video_id', 'is', null)
        .order('published_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data ?? []) as FeedPrompt[];
    },
  });
}

export function useCategories() {
  return useQuery({
    queryKey: keys.categories,
    staleTime: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('feed_prompts')
        .select('category')
        .not('category', 'is', null)
        .order('published_at', { ascending: false })
        .limit(300);
      if (error) throw error;
      const counts = new Map<string, number>();
      for (const r of data ?? []) counts.set(r.category as string, (counts.get(r.category as string) ?? 0) + 1);
      return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
    },
  });
}

export function usePrompt(id: string) {
  return useQuery({
    queryKey: keys.prompt(id),
    queryFn: async () => {
      const { data, error } = await supabase.from('feed_prompts').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      return (data as FeedPrompt | null) ?? null;
    },
  });
}

/** Results are only readable after voting (or when archived / for the owner). */
export function usePromptResults(promptId: string, enabled: boolean, open: boolean) {
  return useQuery({
    queryKey: keys.results(promptId),
    enabled,
    refetchInterval: open ? 15_000 : false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_prompt_results', { p_prompt_id: promptId });
      if (error) throw error;
      return (data ?? []) as { option_id: string; votes: number }[];
    },
  });
}

export function useCastVote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ promptId, option }: { promptId: string; option: string }) => {
      const { error } = await supabase.rpc('cast_vote', { p_prompt_id: promptId, p_option: option });
      if (error) throw error;
    },
    onMutate: async ({ promptId, option }) => {
      await qc.cancelQueries({ queryKey: keys.prompt(promptId) });
      const patch = (p: FeedPrompt): FeedPrompt =>
        p.id === promptId ? { ...p, my_vote: option, vote_count: p.my_vote ? p.vote_count : p.vote_count + 1 } : p;
      const prevPrompt = qc.getQueryData<FeedPrompt | null>(keys.prompt(promptId));
      if (prevPrompt) qc.setQueryData(keys.prompt(promptId), patch(prevPrompt));
      const snapshots = qc.getQueriesData<InfiniteData<FeedPrompt[]>>({ queryKey: keys.feedAll });
      for (const [key, data] of snapshots) {
        if (data) qc.setQueryData(key, { ...data, pages: data.pages.map((pg) => pg.map(patch)) });
      }
      return { prevPrompt, snapshots };
    },
    onError: (_e, { promptId }, ctx) => {
      if (!ctx) return;
      qc.setQueryData(keys.prompt(promptId), ctx.prevPrompt);
      for (const [key, data] of ctx.snapshots) qc.setQueryData(key, data);
    },
    onSettled: (_d, _e, { promptId }) => {
      void qc.invalidateQueries({ queryKey: keys.results(promptId) });
      void qc.invalidateQueries({ queryKey: keys.prompt(promptId) });
      void qc.invalidateQueries({ queryKey: keys.feedAll });
      void qc.invalidateQueries({ queryKey: keys.streak });
      // Comment stance mirrors the vote.
      void qc.invalidateQueries({ queryKey: keys.threads(promptId) });
    },
  });
}
