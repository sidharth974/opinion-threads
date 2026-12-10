import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import type { FeedPrompt, LeaderRow, MediaItem, MyStats, Suggestion } from '@/types/db';

/* ------------------------------ suggestions ------------------------------ */

export function useSuggestions() {
  const { session } = useAuth();
  return useQuery({
    queryKey: keys.suggestions,
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('suggestions_view')
        .select('*')
        .order('votes_count', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(60);
      if (error) throw error;
      return (data ?? []) as Suggestion[];
    },
  });
}

export function useSuggest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { title: string; body: string; category: string; options: string[] }) => {
      const { error } = await supabase.rpc('suggest_prompt', { p_title: v.title, p_body: v.body, p_category: v.category, p_options: v.options });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.suggestions }),
  });
}

export function useToggleSuggestionVote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('toggle_suggestion_vote', { p_id: id });
      if (error) throw error;
    },
    // Optimistic: flip the vote and the count immediately.
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: keys.suggestions });
      const prev = qc.getQueryData<Suggestion[]>(keys.suggestions);
      qc.setQueryData<Suggestion[]>(keys.suggestions, (old) =>
        (old ?? []).map((s) => (s.id === id ? { ...s, my_vote: !s.my_vote, votes_count: s.votes_count + (s.my_vote ? -1 : 1) } : s)),
      );
      return { prev };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.suggestions, ctx.prev);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: keys.suggestions }),
  });
}

export function useWithdrawSuggestion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('withdraw_suggestion', { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.suggestions }),
  });
}

export function useReviewSuggestion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; approve: boolean }) => {
      const { error } = await supabase.rpc('owner_review_suggestion', { p_id: v.id, p_approve: v.approve });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.suggestions });
      void qc.invalidateQueries({ queryKey: keys.ownerPrompts });
    },
  });
}

/* ------------------------------- bookmarks ------------------------------- */

export function useBookmarkIds() {
  const { session } = useAuth();
  return useQuery({
    queryKey: keys.bookmarks,
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.from('my_bookmarks').select('prompt_id,created_at').order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => r.prompt_id as string);
    },
  });
}

export function useToggleBookmark() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (promptId: string) => {
      const { data, error } = await supabase.rpc('toggle_bookmark', { p_prompt: promptId });
      if (error) throw error;
      return data as boolean;
    },
    onMutate: async (promptId) => {
      await qc.cancelQueries({ queryKey: keys.bookmarks });
      const prev = qc.getQueryData<string[]>(keys.bookmarks);
      qc.setQueryData<string[]>(keys.bookmarks, (old) => ((old ?? []).includes(promptId) ? (old ?? []).filter((x) => x !== promptId) : [promptId, ...(old ?? [])]));
      return { prev };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.bookmarks, ctx.prev);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: keys.bookmarks });
      void qc.invalidateQueries({ queryKey: keys.activity('saved') });
    },
  });
}

/* ------------------------------ predictions ------------------------------ */

export function usePrediction(promptId: string) {
  const { session } = useAuth();
  return useQuery({
    queryKey: keys.prediction(promptId),
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.from('my_predictions').select('option_id').eq('prompt_id', promptId).maybeSingle();
      if (error) throw error;
      return (data?.option_id as string | undefined) ?? null;
    },
  });
}

export function useSubmitPrediction(promptId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (optionId: string) => {
      const { error } = await supabase.rpc('submit_prediction', { p_prompt: promptId, p_option: optionId });
      if (error) throw error;
      return optionId;
    },
    onSuccess: (optionId) => {
      qc.setQueryData(keys.prediction(promptId), optionId);
      void qc.invalidateQueries({ queryKey: keys.myStats });
    },
  });
}

/* ---------------------------- stats & leaderboard ---------------------------- */

export function useMyStats() {
  const { session } = useAuth();
  return useQuery({
    queryKey: keys.myStats,
    enabled: !!session,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_my_stats');
      if (error) throw error;
      return data as MyStats;
    },
  });
}

export function useLeaderboard(enabled = true) {
  const { session } = useAuth();
  return useQuery({
    queryKey: keys.leaderboard,
    enabled: !!session && enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('weekly_leaderboard');
      if (error) throw error;
      return (data ?? []) as LeaderRow[];
    },
  });
}

/* --------------------------- archive & my activity --------------------------- */

export function useArchive() {
  const { session } = useAuth();
  return useQuery({
    queryKey: keys.archive,
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('feed_prompts')
        .select('*')
        .eq('status', 'archived')
        .order('published_at', { ascending: false })
        .limit(40);
      if (error) throw error;
      return (data ?? []) as FeedPrompt[];
    },
  });
}

/** Prompts I voted on / saved, newest first. */
export function useActivityPrompts(kind: 'votes' | 'saved') {
  const { session } = useAuth();
  const ids = useBookmarkIds();
  return useQuery({
    queryKey: [...keys.activity(kind), kind === 'saved' ? ids.data : null],
    enabled: !!session && (kind === 'votes' || ids.isSuccess),
    queryFn: async () => {
      let q = supabase.from('feed_prompts').select('*').order('published_at', { ascending: false }).limit(60);
      q = kind === 'votes' ? q.not('my_vote', 'is', null) : q.in('id', ids.data!.length ? ids.data! : ['00000000-0000-0000-0000-000000000000']);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as FeedPrompt[];
    },
  });
}

export type MyComment = {
  id: string;
  prompt_id: string;
  content: string;
  created_at: string;
  upvotes_count: number;
  prompt_title: string;
  media: MediaItem[];
  gif_url: string | null;
  gif_width: number | null;
  gif_height: number | null;
};

export function useMyComments() {
  const { session } = useAuth();
  return useQuery({
    queryKey: keys.activity('comments'),
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('thread_feed')
        .select('id,prompt_id,content,created_at,upvotes_count,media,gif_url,gif_width,gif_height')
        .eq('is_mine', true)
        .eq('state', 'visible')
        .order('created_at', { ascending: false })
        .limit(60);
      if (error) throw error;
      const rows = (data ?? []) as Omit<MyComment, 'prompt_title'>[];
      const pids = [...new Set(rows.map((r) => r.prompt_id))];
      const titles = new Map<string, string>();
      if (pids.length) {
        const { data: ps } = await supabase.from('feed_prompts').select('id,title').in('id', pids);
        for (const p of ps ?? []) titles.set(p.id as string, p.title as string);
      }
      return rows.map((r) => ({ ...r, prompt_title: titles.get(r.prompt_id) ?? 'Prompt' })) as MyComment[];
    },
  });
}
