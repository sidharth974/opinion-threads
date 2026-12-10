import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import type { AppNotification } from '@/types/db';

export function useNotifications() {
  const { session } = useAuth();
  return useQuery({
    queryKey: keys.notifications,
    enabled: !!session,
    refetchInterval: 30_000,
    queryFn: async (): Promise<AppNotification[]> => {
      const { data, error } = await supabase
        .from('my_notifications')
        .select('id,kind,title,body,data,read_at,created_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as AppNotification[];
    },
  });
}

export function useUnreadCount() {
  const { session } = useAuth();
  return useQuery({
    queryKey: keys.unread,
    enabled: !!session,
    refetchInterval: 45_000,
    queryFn: async () => {
      const { count, error } = await supabase.from('my_notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[] | null) => {
      const { error } = await supabase.rpc('mark_notifications_read', { p_ids: ids });
      if (error) throw error;
    },
    onMutate: async (ids) => {
      const now = new Date().toISOString();
      qc.setQueryData<AppNotification[]>(keys.notifications, (rows) =>
        rows?.map((n) => (!n.read_at && (ids === null || ids.includes(n.id)) ? { ...n, read_at: now } : n)),
      );
      qc.setQueryData<number>(keys.unread, (c) => (ids === null ? 0 : Math.max(0, (c ?? 0) - ids.length)));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: keys.notifications });
    },
  });
}
