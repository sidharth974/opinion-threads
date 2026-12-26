import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { keys } from '@/lib/query';
import { supabase } from '@/lib/supabase';

export type FeedbackKind = 'idea' | 'bug' | 'praise' | 'other';

export function useSubmitFeedback() {
  return useMutation({
    mutationFn: async (v: { kind: FeedbackKind; message: string; rating: number | null }) => {
      const { error } = await supabase.rpc('submit_feedback', {
        p_kind: v.kind,
        p_message: v.message,
        p_rating: v.rating,
        p_version: Constants.expoConfig?.version ?? null,
        p_platform: Platform.OS,
      });
      if (error) throw error;
    },
  });
}

export type FeedbackRow = {
  id: number;
  kind: FeedbackKind;
  message: string;
  rating: number | null;
  app_version: string | null;
  platform: string | null;
  status: 'new' | 'read';
  created_at: string;
  user_label: string | null;
  user_email: string | null;
  emailed: boolean;
};

const inboxKey = ['owner', 'feedback'] as const;

export function useFeedbackInbox() {
  return useQuery({
    queryKey: inboxKey,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_list_feedback', { p_limit: 100 });
      if (error) throw error;
      return (data ?? []) as FeedbackRow[];
    },
  });
}

export function useMarkFeedbackRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.rpc('owner_mark_feedback_read', { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: inboxKey }),
  });
}

export function useSetFeedbackEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (enabled: boolean) => {
      const { error } = await supabase.rpc('owner_set_feedback_enabled', { p_enabled: enabled });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.config }),
  });
}
