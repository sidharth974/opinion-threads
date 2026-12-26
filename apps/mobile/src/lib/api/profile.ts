import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import type { AppConfig, Profile } from '@/types/db';

export type ProfilePatch = Partial<
  Pick<
    Profile,
    | 'display_name'
    | 'is_anonymous'
    | 'theme_pref'
    | 'push_enabled'
    | 'onboarded'
    | 'gender'
    | 'age_range'
    | 'bio'
    | 'interests'
    | 'avatar_emoji'
    | 'avatar_color'
    | 'accent_theme'
    | 'show_on_leaderboard'
    | 'language'
    | 'followed_topics'
  >
>;

export function useUpdateProfile() {
  const qc = useQueryClient();
  const { session } = useAuth();
  const uid = session?.user.id ?? 'none';
  return useMutation({
    mutationFn: async (patch: ProfilePatch) => {
      const { error } = await supabase.from('profiles').update(patch).eq('id', uid);
      if (error) throw error;
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: keys.profile(uid) });
      const prev = qc.getQueryData<Profile>(keys.profile(uid));
      if (prev) qc.setQueryData<Profile>(keys.profile(uid), { ...prev, ...patch });
      return { prev };
    },
    onError: (_e, _p, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.profile(uid), ctx.prev);
    },
    onSettled: () => {
      // Anonymity changes how every comment is labelled.
      void qc.invalidateQueries({ queryKey: keys.profile(uid) });
      void qc.invalidateQueries({ queryKey: ['threads'] });
    },
  });
}

export function useRegenerateHandle() {
  const qc = useQueryClient();
  const { session } = useAuth();
  const uid = session?.user.id ?? 'none';
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('regenerate_anon_handle');
      if (error) throw error;
      return data as string;
    },
    onSuccess: (handle) => {
      qc.setQueryData<Profile>(keys.profile(uid), (p) => (p ? { ...p, anon_handle: handle } : p));
      void qc.invalidateQueries({ queryKey: ['threads'] });
    },
  });
}

const CONFIG_DEFAULTS: AppConfig = {
  feedback_enabled: true,
  comments_enabled: true,
  require_vote_to_comment: true,
  allow_user_media: true,
  allow_user_video: true,
  max_images_per_comment: 4,
  max_videos_per_comment: 1,
  max_image_bytes: 10_485_760,
  max_video_bytes: 52_428_800,
  max_video_seconds: 60,
  max_file_bytes: 26_214_400,
  max_files_per_comment: 2,
};

export function useAppConfig() {
  return useQuery({
    queryKey: keys.config,
    staleTime: 60_000,
    queryFn: async (): Promise<AppConfig> => {
      const { data, error } = await supabase.from('app_config').select('key,value');
      if (error) throw error;
      const out: Record<string, unknown> = { ...CONFIG_DEFAULTS };
      for (const r of data ?? []) out[r.key as string] = r.value;
      return out as AppConfig;
    },
    placeholderData: CONFIG_DEFAULTS,
  });
}
