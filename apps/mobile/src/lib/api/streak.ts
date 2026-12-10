import { useQuery } from '@tanstack/react-query';

import { keys } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import type { MyStreak } from '@/types/db';

/** The member's activity streak (consecutive UTC days with a vote or comment). */
export function useMyStreak() {
  const { session } = useAuth();
  return useQuery({
    queryKey: keys.streak,
    enabled: !!session,
    staleTime: 15_000,
    refetchInterval: 60_000,
    queryFn: async (): Promise<MyStreak> => {
      const { data, error } = await supabase.rpc('get_my_streak');
      if (error) throw error;
      return data as MyStreak;
    },
  });
}
