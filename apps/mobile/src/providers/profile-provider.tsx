import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { keys } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import { isThemePref, useTheme } from '@/theme/theme-provider';
import { isAccentId } from '@/theme/tokens';
import type { Profile } from '@/types/db';

type Ctx = {
  profile: Profile | null;
  loading: boolean;
  error: Error | null;
  refetch: () => void;
  isOwner: boolean;
  /** Owner previewing the member experience. Always false for non-owners. */
  viewAsUser: boolean;
  setViewAsUser: (v: boolean) => void;
};

const ProfileCtx = createContext<Ctx>({
  profile: null,
  loading: true,
  error: null,
  refetch: () => {},
  isOwner: false,
  viewAsUser: false,
  setViewAsUser: () => {},
});

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const { setPref, setAccent } = useTheme();
  const [preview, setPreview] = useState<{ uid: string | null; on: boolean }>({ uid: null, on: false });

  const q = useQuery({
    queryKey: keys.profile(uid ?? 'none'),
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', uid!).single();
      if (error) throw error;
      return data as Profile;
    },
  });

  // Server is the source of truth for the theme preference once signed in.
  const themePref = q.data?.theme_pref;
  useEffect(() => {
    if (isThemePref(themePref)) setPref(themePref);
  }, [themePref, setPref]);

  const accentPref = q.data?.accent_theme;
  useEffect(() => {
    if (isAccentId(accentPref)) setAccent(accentPref);
  }, [accentPref, setAccent]);

  const value = useMemo<Ctx>(() => {
    const isOwner = q.data?.role === 'owner';
    return {
      profile: q.data ?? null,
      loading: !!uid && q.isLoading,
      error: (q.error as Error | null) ?? null,
      refetch: () => void q.refetch(),
      isOwner,
      viewAsUser: isOwner && preview.on && preview.uid === uid,
      setViewAsUser: (on: boolean) => setPreview({ uid, on }),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data, q.isLoading, q.error, uid, preview]);

  return <ProfileCtx.Provider value={value}>{children}</ProfileCtx.Provider>;
}

export const useProfile = () => useContext(ProfileCtx);
