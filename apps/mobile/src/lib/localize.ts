import { useMemo } from 'react';

import { localizePrompt } from '@/lib/localize-core';
import { useProfile } from '@/providers/profile-provider';
import type { FeedPrompt } from '@/types/db';

export { categoriesForInterests, FOR_YOU_PREFIX, localizePrompt } from '@/lib/localize-core';
export type { Lang } from '@/lib/localize-core';

export function useLocalized(p: FeedPrompt): FeedPrompt;
export function useLocalized(p: FeedPrompt | null | undefined): FeedPrompt | null | undefined;
export function useLocalized(p: FeedPrompt | null | undefined) {
  const { profile } = useProfile();
  const lang = profile?.language;
  return useMemo(() => (p ? localizePrompt(p, lang) : p), [p, lang]);
}

