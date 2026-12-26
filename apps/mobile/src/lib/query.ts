import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: true },
    mutations: { retry: 0 },
  },
});

// React Native has no window focus: treat the app coming to the foreground as focus so stale data (streak,
// notifications, feed) refreshes when you return to the app.
focusManager.setEventListener((handle) => {
  if (Platform.OS === 'web') return () => {};
  const sub = AppState.addEventListener('change', (state) => handle(state === 'active'));
  return () => sub.remove();
});

export const keys = {
  profile: (uid: string) => ['profile', uid] as const,
  config: ['app-config'] as const,
  feed: (category: string | null, sort = 'latest', q = '') => ['feed', category, sort, q] as const,
  feedAll: ['feed'] as const,
  categories: ['categories'] as const,
  prompt: (id: string) => ['prompt', id] as const,
  results: (id: string) => ['results', id] as const,
  threads: (promptId: string) => ['threads', promptId] as const,
  authorNames: (promptId: string) => ['author-names', promptId] as const,
  stats: ['owner', 'stats'] as const,
  scheduled: ['owner', 'prompts', 'scheduled'] as const,
  drafts: ['owner', 'prompts', 'drafts'] as const,
  live: ['owner', 'prompts', 'live'] as const,
  ownerPrompts: ['owner', 'prompts'] as const,
  insightsPrompts: ['owner', 'insights-prompts'] as const,
  insights: (id: string, incl: boolean) => ['owner', 'insights', id, incl] as const,
  timeseries: (id: string, incl: boolean) => ['owner', 'timeseries', id, incl] as const,
  topComments: (id: string) => ['owner', 'top-comments', id] as const,
  users: (q: string) => ['owner', 'users', q] as const,
  reports: ['owner', 'reports'] as const,
  notifications: ['notifications'] as const,
  unread: ['notifications', 'unread'] as const,
  spotlight: ['spotlight'] as const,
  streak: ['streak'] as const,
  suggestions: ['suggestions'] as const,
  bookmarks: ['bookmarks'] as const,
  prediction: (id: string) => ['prediction', id] as const,
  myStats: ['my-stats'] as const,
  leaderboard: ['leaderboard'] as const,
  archive: ['archive'] as const,
  activity: (kind: string) => ['activity', kind] as const,
  mediaUrl: (bucket: string, path: string) => ['media-url', bucket, path] as const,
};
