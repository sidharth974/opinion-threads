import { useMemo } from 'react';

import { useProfile } from '@/providers/profile-provider';
import type { FeedPrompt } from '@/types/db';

export type Lang = 'en' | 'hi';

/** Swaps in the Hindi wording of a post when the member chose Hindi and the post has one. */
export function localizePrompt(p: FeedPrompt, lang: Lang | undefined): FeedPrompt {
  const hi = lang === 'hi' ? p.i18n?.hi : null;
  if (!hi) return p;
  return {
    ...p,
    title: hi.title || p.title,
    body: hi.body ?? p.body,
    article: hi.article ?? p.article,
    poll_options: p.poll_options.map((o, i) => ({ ...o, label: hi.options?.[i] || o.label })),
  };
}

export function useLocalized(p: FeedPrompt): FeedPrompt;
export function useLocalized(p: FeedPrompt | null | undefined): FeedPrompt | null | undefined;
export function useLocalized(p: FeedPrompt | null | undefined) {
  const { profile } = useProfile();
  const lang = profile?.language;
  return useMemo(() => (p ? localizePrompt(p, lang) : p), [p, lang]);
}
