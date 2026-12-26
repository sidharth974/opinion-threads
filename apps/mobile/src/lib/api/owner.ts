import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import type {
  DashboardStats,
  OwnerPrompt,
  OwnerReport,
  OwnerUser,
  PollOption,
  PromptInsights,
  PromptStatus,
  VoteDelta,
} from '@/types/db';

export function useDashboardStats() {
  return useQuery({
    queryKey: keys.stats,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_dashboard_stats');
      if (error) throw error;
      return data as DashboardStats;
    },
  });
}

function useOwnerPrompts(key: readonly unknown[], status: PromptStatus, order: 'scheduled_at' | 'created_at' | 'published_at', asc: boolean, limit = 10) {
  return useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('prompts')
        .select('*')
        .eq('status', status)
        .order(order, { ascending: asc })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as OwnerPrompt[];
    },
  });
}

export const useScheduledPrompts = () => useOwnerPrompts(keys.scheduled, 'scheduled', 'scheduled_at', true, 5);
export const useDraftPrompts = () => useOwnerPrompts(keys.drafts, 'draft', 'created_at', false, 40);
export const useLivePrompts = () => useOwnerPrompts(keys.live, 'published', 'published_at', false, 5);

export function useOwnerPrompt(id: string | undefined) {
  return useQuery({
    queryKey: ['owner', 'prompt', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('prompts').select('*').eq('id', id!).single();
      if (error) throw error;
      return data as OwnerPrompt;
    },
  });
}

/** Prompts the owner can pick in Insights (published + archived, newest first). */
export function useInsightsPrompts() {
  return useQuery({
    queryKey: keys.insightsPrompts,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('prompts')
        .select('id,title,status,published_at')
        .in('status', ['published', 'archived'])
        .order('published_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as Pick<OwnerPrompt, 'id' | 'title' | 'status' | 'published_at'>[];
    },
  });
}

export type CreatePromptInput = {
  title: string;
  body: string;
  category: string;
  options: PollOption[];
  status: 'draft' | 'scheduled' | 'published';
  times: Date[] | null;
  closesAfterHours: number | null;
  mediaIds: string[];
  article?: string;
};

export function useCreatePrompts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: CreatePromptInput) => {
      const { data, error } = await supabase.rpc('owner_create_prompts', {
        p_title: v.title,
        p_body: v.body || null,
        p_category: v.category || null,
        p_poll_options: v.options,
        p_status: v.status,
        p_times: v.times ? v.times.map((d) => d.toISOString()) : null,
        p_closes_after_hours: v.closesAfterHours,
        p_media_ids: v.mediaIds,
      });
      if (error) throw error;
      const rows = (data ?? []) as OwnerPrompt[];
      if (v.article?.trim()) {
        for (const r of rows) {
          const { error: aErr } = await supabase.rpc('owner_set_article', { p_prompt_id: r.id, p_article: v.article });
          if (aErr) throw aErr;
        }
      }
      return rows;
    },
    onSuccess: () => invalidatePrompts(qc),
  });
}

export type UpdatePromptInput = {
  id: string;
  title: string;
  body: string;
  category: string;
  options?: PollOption[];
  scheduledAt?: Date | null;
  closesAt?: Date | null;
  mediaIds?: string[];
  article?: string;
};

export function useUpdatePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: UpdatePromptInput) => {
      const patch: Record<string, unknown> = {
        title: v.title,
        body: v.body || null,
        category: v.category || null,
      };
      if (v.article !== undefined) patch.article = v.article.trim() || null;
      if (v.options) patch.poll_options = v.options;
      if (v.scheduledAt !== undefined) patch.scheduled_at = v.scheduledAt ? v.scheduledAt.toISOString() : null;
      if (v.closesAt !== undefined) patch.closes_at = v.closesAt ? v.closesAt.toISOString() : null;
      const { error } = await supabase.from('prompts').update(patch).eq('id', v.id);
      if (error) throw error;
      if (v.mediaIds) {
        const { error: mErr } = await supabase.rpc('set_prompt_media', { p_prompt_id: v.id, p_media_ids: v.mediaIds });
        if (mErr) throw mErr;
      }
    },
    onSuccess: () => invalidatePrompts(qc),
  });
}

export function usePromptTransition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: PromptStatus }) => {
      const { error } = await supabase.from('prompts').update({ status }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidatePrompts(qc),
  });
}

export function useDeletePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('prompts').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidatePrompts(qc),
  });
}

function invalidatePrompts(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: keys.ownerPrompts });
  void qc.invalidateQueries({ queryKey: keys.stats });
  void qc.invalidateQueries({ queryKey: keys.feedAll });
  void qc.invalidateQueries({ queryKey: keys.categories });
  void qc.invalidateQueries({ queryKey: keys.insightsPrompts });
}

export function useInsights(promptId: string | null, includeOwner: boolean) {
  return useQuery({
    queryKey: keys.insights(promptId ?? '', includeOwner),
    enabled: !!promptId,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_prompt_insights', {
        p_prompt_id: promptId,
        p_include_owner: includeOwner,
      });
      if (error) throw error;
      return data as PromptInsights;
    },
  });
}

export function useVoteTimeseries(promptId: string | null, includeOwner: boolean) {
  return useQuery({
    queryKey: keys.timeseries(promptId ?? '', includeOwner),
    enabled: !!promptId,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_vote_timeseries', {
        p_prompt_id: promptId,
        p_bucket: 'hour',
        p_include_owner: includeOwner,
      });
      if (error) throw error;
      return ((data ?? []) as { bucket: string; option_id: string; delta: number | string }[]).map(
        (r): VoteDelta => ({ bucket: r.bucket, option_id: r.option_id, delta: Number(r.delta) }),
      );
    },
  });
}

export type TopComment = { id: string; stance: string; content: string; upvotes: number };

/** "Discussion brief": the most-upvoted visible comments per stance (no external services involved). */
export function useTopComments(promptId: string | null, perStance = 2) {
  return useQuery({
    queryKey: keys.topComments(promptId ?? ''),
    enabled: !!promptId,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('thread_feed')
        .select('id,stance_option,content,upvotes_count')
        .eq('prompt_id', promptId!)
        .eq('state', 'visible')
        .eq('is_hidden', false)
        .not('stance_option', 'is', null)
        .order('upvotes_count', { ascending: false })
        .order('created_at', { ascending: true })
        .limit(300);
      if (error) throw error;
      const taken = new Map<string, number>();
      const out: TopComment[] = [];
      for (const r of data ?? []) {
        const stance = r.stance_option as string;
        const n = taken.get(stance) ?? 0;
        if (n >= perStance || !r.content) continue;
        taken.set(stance, n + 1);
        out.push({ id: r.id as string, stance, content: r.content as string, upvotes: r.upvotes_count as number });
      }
      return out;
    },
  });
}

const USERS_PAGE = 30;

export function useOwnerUsers(search: string) {
  const q = search.trim();
  return useInfiniteQuery({
    queryKey: keys.users(q),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc('owner_list_users', {
        p_search: q || null,
        p_limit: USERS_PAGE,
        p_offset: pageParam,
      });
      if (error) throw error;
      return (data ?? []) as OwnerUser[];
    },
    getNextPageParam: (last, all) => (last.length < USERS_PAGE ? undefined : all.length * USERS_PAGE),
  });
}

export function useOpenReports() {
  return useQuery({
    queryKey: keys.reports,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_list_reports', { p_status: 'open', p_limit: 30 });
      if (error) throw error;
      return (data ?? []) as OwnerReport[];
    },
  });
}

function invalidateModeration(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['owner', 'users'] });
  void qc.invalidateQueries({ queryKey: keys.reports });
  void qc.invalidateQueries({ queryKey: keys.stats });
  void qc.invalidateQueries({ queryKey: ['threads'] });
}

export function useSetUserBan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, banned, reason }: { userId: string; banned: boolean; reason?: string }) => {
      const { error } = await supabase.rpc('owner_set_user_ban', { p_user: userId, p_banned: banned, p_reason: reason ?? null });
      if (error) throw error;
    },
    onSuccess: () => invalidateModeration(qc),
  });
}

export function useSetThreadHidden() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ threadId, hidden, reason }: { threadId: string; hidden: boolean; reason?: string }) => {
      const { error } = await supabase.rpc('owner_set_thread_hidden', { p_thread: threadId, p_hidden: hidden, p_reason: reason ?? null });
      if (error) throw error;
    },
    onSuccess: () => invalidateModeration(qc),
  });
}

export function useResolveReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('owner_resolve_report', { p_report: id });
      if (error) throw error;
    },
    onSuccess: () => invalidateModeration(qc),
  });
}

export type StatKind = 'votes_today' | 'comments_today' | 'active_today' | 'votes_prompt' | 'active_prompt';
export type StatRow = {
  row_id: string;
  user_id: string | null;
  display_name: string;
  anon_handle: string;
  email: string;
  avatar_emoji: string | null;
  avatar_color: string | null;
  is_anonymous: boolean;
  prompt_id: string | null;
  prompt_title: string | null;
  label: string | null;
  detail: string | null;
  at: string | null;
  cnt: number | null;
};

/** Owner-only drill-down list behind a stat tile (real identities). */
export function useOwnerStatList(kind: StatKind | undefined, promptId?: string) {
  return useQuery({
    queryKey: ['owner', 'stat-list', kind, promptId ?? null],
    enabled: !!kind,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_stat_list', { p_kind: kind, p_prompt_id: promptId ?? null, p_limit: 200, p_offset: 0 });
      if (error) throw error;
      return (data ?? []) as StatRow[];
    },
  });
}

export const useAllScheduledPrompts = () => useOwnerPrompts(['owner', 'scheduled-all'], 'scheduled', 'scheduled_at', true, 100);

/* ------------------------------ automated content ------------------------------ */

export type ContentOverview = {
  enabled: boolean;
  auto_publish: boolean;
  daily_cap: number;
  published_today: number;
  queued: number;
  new_items: number;
  stock_left: number;
  sources_on: number;
  last_collect: string | null;
};
export type ContentDraft = {
  id: string;
  title: string;
  body: string | null;
  category: string | null;
  poll_options: PollOption[];
  cover_url: string | null;
  video_id: string | null;
  source_name: string | null;
  origin: 'ai' | 'stock';
  status: string;
  created_at: string;
};
export type ContentSource = { id: string; kind: string; name: string; handle: string | null; category: string | null; enabled: boolean; last_fetched_at: string | null; last_error: string | null };

export type ContentHealth = {
  last_auto_at: string | null;
  hours_since_last: number | null;
  tick_failures_1h: number;
  last_tick_error: string | null;
  drafts_ready: number;
  drafts_pending: number;
  items_new: number;
  stock_left: number;
  sources_failing: number;
  last_collect: string | null;
  last_write_error: string | null;
};

export function useContentHealth() {
  return useQuery({
    queryKey: ['owner', 'content', 'health'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_content_health');
      if (error) throw error;
      return data as ContentHealth;
    },
  });
}

export function useContentOverview() {
  return useQuery({
    queryKey: ['owner', 'content', 'overview'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_content_overview');
      if (error) throw error;
      return data as ContentOverview;
    },
  });
}

export function useContentDrafts() {
  return useQuery({
    queryKey: ['owner', 'content', 'drafts'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_list_content_drafts', { p_status: 'approved', p_limit: 30 });
      if (error) throw error;
      return (data ?? []) as ContentDraft[];
    },
  });
}

export function useContentSources() {
  return useQuery({
    queryKey: ['owner', 'content', 'sources'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_list_content_sources');
      if (error) throw error;
      return (data ?? []) as ContentSource[];
    },
  });
}

export function useContentActions() {
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: ['owner', 'content'] });
  const setting = useMutation({
    mutationFn: async (v: { key: string; value: unknown }) => {
      const { error } = await supabase.rpc('owner_set_content_setting', { p_key: v.key, p_value: v.value });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const reject = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('owner_review_draft', { p_id: id, p_action: 'reject' });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const source = useMutation({
    mutationFn: async (v: { id: string; enabled: boolean }) => {
      const { error } = await supabase.rpc('owner_set_content_source', { p_id: v.id, p_enabled: v.enabled });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  return { setting, reject, source };
}

export type ClientError = { id: number; message: string; stack: string | null; context: string | null; app_version: string | null; platform: string | null; created_at: string; user_label: string | null };
export function useClientErrors() {
  return useQuery({
    queryKey: ['owner', 'client-errors'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_list_client_errors', { p_limit: 80 });
      if (error) throw error;
      return (data ?? []) as ClientError[];
    },
  });
}
