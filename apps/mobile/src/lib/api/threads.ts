import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useEffect } from 'react';

import { keys } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import type { FeedPrompt, ReportReason, ThreadRow } from '@/types/db';

export function useThreads(promptId: string) {
  return useQuery({
    queryKey: keys.threads(promptId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('thread_feed')
        .select('*')
        .eq('prompt_id', promptId)
        .order('created_at', { ascending: true })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as ThreadRow[];
    },
  });
}

/** Owner only: real names for comment authors (RLS lets the owner read every profile). */
export function useAuthorNames(promptId: string, authorIds: string[], enabled: boolean) {
  const ids = [...new Set(authorIds)].sort();
  return useQuery({
    queryKey: [...keys.authorNames(promptId), ids.join(',')],
    enabled: enabled && ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id,display_name').in('id', ids);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((p) => [p.id as string, p.display_name as string]));
    },
  });
}

/** Live updates: identity-free `thread_events` tell us to refetch; prompt row changes refresh the header. */
export function useThreadRealtime(promptId: string) {
  const qc = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void qc.invalidateQueries({ queryKey: keys.threads(promptId) });
        void qc.invalidateQueries({ queryKey: keys.prompt(promptId) });
      }, 250);
    };
    const channel = supabase
      .channel(`thread:${promptId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'thread_events', filter: `prompt_id=eq.${promptId}` }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'prompts', filter: `id=eq.${promptId}` }, refresh)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [promptId, qc]);
}

/** Feed freshness: refetch when a prompt is published/changed. */
export function useFeedRealtime() {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel('feed')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'prompts' }, () => {
        void qc.invalidateQueries({ queryKey: keys.feedAll });
        void qc.invalidateQueries({ queryKey: keys.categories });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc]);
}

export function usePostThread(promptId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id?: string; parentId: string | null; content: string; mediaIds: string[]; gif?: { url: string; width: number; height: number } | null }) => {
      const id = v.id ?? Crypto.randomUUID();
      if (v.gif) {
        const { error } = await supabase.rpc('post_thread_gif', {
          p_id: id,
          p_prompt_id: promptId,
          p_parent_id: v.parentId,
          p_content: v.content,
          p_gif_url: v.gif.url,
          p_width: v.gif.width,
          p_height: v.gif.height,
        });
        if (error) throw error;
        return id;
      }
      const { error } = await supabase.rpc('post_thread', {
        p_id: id,
        p_prompt_id: promptId,
        p_parent_id: v.parentId,
        p_content: v.content,
        p_media_ids: v.mediaIds,
      });
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.threads(promptId) });
      void qc.invalidateQueries({ queryKey: keys.prompt(promptId) });
      void qc.invalidateQueries({ queryKey: keys.feedAll }); // the feed card's comment count
      void qc.invalidateQueries({ queryKey: keys.streak });
    },
  });
}

export function useToggleUpvote(promptId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (threadId: string) => {
      const { data, error } = await supabase.rpc('toggle_upvote', { p_thread_id: threadId });
      if (error) throw error;
      return (data as { upvoted: boolean; upvotes_count: number }[])[0];
    },
    onMutate: async (threadId) => {
      await qc.cancelQueries({ queryKey: keys.threads(promptId) });
      const prev = qc.getQueryData<ThreadRow[]>(keys.threads(promptId));
      qc.setQueryData<ThreadRow[]>(keys.threads(promptId), (rows) =>
        rows?.map((r) =>
          r.id === threadId
            ? { ...r, my_upvote: !r.my_upvote, upvotes_count: Math.max(0, r.upvotes_count + (r.my_upvote ? -1 : 1)) }
            : r,
        ),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.threads(promptId), ctx.prev);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: keys.threads(promptId) }),
  });
}

export function useReact(promptId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ threadId, reaction }: { threadId: string; reaction: string }) => {
      const { error } = await supabase.rpc('react_thread', { p_thread_id: threadId, p_reaction: reaction });
      if (error) throw error;
    },
    onMutate: async ({ threadId, reaction }) => {
      await qc.cancelQueries({ queryKey: keys.threads(promptId) });
      const prev = qc.getQueryData<ThreadRow[]>(keys.threads(promptId));
      qc.setQueryData<ThreadRow[]>(keys.threads(promptId), (rows) =>
        rows?.map((r) => {
          if (r.id !== threadId) return r;
          const counts = { ...(r.reactions ?? {}) };
          if (r.my_reaction) counts[r.my_reaction] = Math.max(0, (counts[r.my_reaction] ?? 1) - 1);
          const next = r.my_reaction === reaction ? null : reaction;
          if (next) counts[next] = (counts[next] ?? 0) + 1;
          for (const k of Object.keys(counts)) if (!counts[k]) delete counts[k];
          return { ...r, reactions: counts, my_reaction: next };
        }),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.threads(promptId), ctx.prev);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: keys.threads(promptId) }),
  });
}

export function useEditThread(promptId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, content }: { id: string; content: string }) => {
      const { error } = await supabase.rpc('edit_thread', { p_id: id, p_content: content });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.threads(promptId) }),
  });
}

export function useDeleteThread(promptId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('delete_thread', { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.threads(promptId) });
      void qc.invalidateQueries({ queryKey: keys.prompt(promptId) });
      void qc.invalidateQueries({ queryKey: keys.feedAll });
    },
  });
}

export function useReportThread() {
  return useMutation({
    mutationFn: async ({ id, reason, details }: { id: string; reason: ReportReason; details?: string }) => {
      const { error } = await supabase.rpc('report_thread', {
        p_thread_id: id,
        p_reason: reason,
        p_details: details ?? null,
      });
      if (error) throw error;
    },
  });
}

/** Owner-only: archive a live prompt (published -> archived). */
export function useArchivePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('prompts').update({ status: 'archived' }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.feedAll });
      void qc.invalidateQueries({ queryKey: keys.ownerPrompts });
      void qc.invalidateQueries({ queryKey: ['prompt'] });
    },
  });
}

export type { FeedPrompt };

export function usePostSteelman(promptId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { content: string; stance: string; parentId?: string | null }) => {
      const { error } = await supabase.rpc('post_steelman', {
        p_id: Crypto.randomUUID(),
        p_prompt_id: promptId,
        p_parent_id: v.parentId ?? null,
        p_content: v.content,
        p_stance: v.stance,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.threads(promptId) });
      void qc.invalidateQueries({ queryKey: keys.feedAll });
      void qc.invalidateQueries({ queryKey: keys.streak });
    },
  });
}

export function useAppealThread(promptId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { threadId: string; note?: string }) => {
      const { error } = await supabase.rpc('appeal_thread', { p_thread: v.threadId, p_note: v.note ?? null });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.threads(promptId) }),
  });
}
