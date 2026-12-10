import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import type { Spotlight } from '@/types/db';

/** The signed-in member's active Spotlight (the right to publish one prompt), if they won it. */
export function useMySpotlight() {
  const { session } = useAuth();
  return useQuery({
    queryKey: keys.spotlight,
    enabled: !!session,
    refetchInterval: 60_000,
    queryFn: async (): Promise<Spotlight | null> => {
      const { data, error } = await supabase.from('my_spotlight').select('id,status,expires_at,score,streak').maybeSingle();
      if (error) throw error;
      return (data as Spotlight | null) ?? null;
    },
  });
}

export function useCreateGuestPrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { title: string; body: string; category: string; options: string[] }): Promise<string> => {
      const { data, error } = await supabase.rpc('spotlight_create_prompt', {
        p_title: v.title,
        p_body: v.body || null,
        p_category: v.category || null,
        p_options: v.options,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.spotlight });
      void qc.invalidateQueries({ queryKey: keys.feedAll });
    },
  });
}
