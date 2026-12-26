import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { ArrowUp, Bell, Flame, Lightbulb, Megaphone, MessageCircle, Smile, Sparkles, type LucideIcon } from 'lucide-react-native';
import { useCallback, useMemo } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { AppBar, Screen } from '@/components/ui/layout';
import { EmptyState, ErrorState, Loading } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useMarkRead, useNotifications } from '@/lib/api/notifications';
import { errorMessage } from '@/lib/errors';
import { relativeTime } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';
import type { AppNotification, NotificationKind } from '@/types/db';

const ICONS: Record<NotificationKind, { icon: LucideIcon; tone: 'accent' | 'a' | 'b' | 'c' }> = {
  new_prompt: { icon: Megaphone, tone: 'accent' },
  reply: { icon: MessageCircle, tone: 'a' },
  reaction: { icon: Smile, tone: 'b' },
  upvote: { icon: ArrowUp, tone: 'c' },
  spotlight_won: { icon: Sparkles, tone: 'accent' },
  spotlight_reminder: { icon: Sparkles, tone: 'accent' },
  spotlight_post: { icon: Sparkles, tone: 'a' },
  streak: { icon: Flame, tone: 'b' },
  suggestion: { icon: Lightbulb, tone: 'accent' },
  system: { icon: Bell, tone: 'a' },
};

type Row = { type: 'header'; key: string; label: string } | { type: 'item'; key: string; n: AppNotification };

function dayBucket(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(now) - start(d)) / 86_400_000);
  return diff <= 0 ? 'Today' : diff === 1 ? 'Yesterday' : diff < 7 ? 'This week' : 'Earlier';
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const q = useNotifications();
  const mark = useMarkRead();

  // Fresh list every time the screen is opened.
  useFocusEffect(
    useCallback(() => {
      void q.refetch();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    let last = '';
    for (const n of q.data ?? []) {
      const b = dayBucket(n.created_at);
      if (b !== last) {
        out.push({ type: 'header', key: `h-${b}`, label: b });
        last = b;
      }
      out.push({ type: 'item', key: n.id, n });
    }
    return out;
  }, [q.data]);

  const unread = (q.data ?? []).filter((n) => !n.read_at).length;

  const open = (n: AppNotification) => {
    if (!n.read_at) mark.mutate([n.id]);
    if (n.data?.prompt_id) router.push({ pathname: '/prompt/[id]', params: { id: n.data.prompt_id } });
    else if (n.data?.route === 'feedback') router.push('/feedback-inbox' as Href);
    else if (n.data?.route === 'spotlight' || n.kind === 'spotlight_won' || n.kind === 'spotlight_reminder') router.push('/spotlight');
  };

  const tone = (t: 'accent' | 'a' | 'b' | 'c') => (t === 'accent' ? colors.accent : colors.stance[t === 'a' ? 1 : t === 'b' ? 2 : 3]);

  return (
    <Screen>
      <AppBar
        title="Notifications"
        back
        subtitle={unread > 0 ? `${unread} unread` : 'You’re all caught up'}
        right={
          unread > 0 ? (
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => mark.mutate(null)}>
              <Text size={12} color="accentInk" weight="semibold">
                Mark all read
              </Text>
            </Pressable>
          ) : undefined
        }
      />
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24, flexGrow: 1 }}
        refreshing={q.isRefetching}
        onRefresh={() => void q.refetch()}
        renderItem={({ item }) => {
          if (item.type === 'header') {
            return (
              <Text size={11} weight="semibold" color="muted" style={{ marginTop: 14, marginBottom: 6, letterSpacing: 0.6, textTransform: 'uppercase' }}>
                {item.label}
              </Text>
            );
          }
          const n = item.n;
          const meta = ICONS[n.kind] ?? ICONS.system;
          const Icon = meta.icon;
          const c = tone(meta.tone);
          const isNew = !n.read_at;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${n.title}. ${n.body ?? ''}`}
              onPress={() => open(n)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                gap: 12,
                padding: 12,
                marginBottom: 8,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: isNew ? withAlpha(colors.accent, 0.35) : 'transparent',
                backgroundColor: isNew ? withAlpha(colors.accent, 0.07) : colors.surface,
                opacity: pressed ? 0.85 : 1,
              })}>
              <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: withAlpha(c, 0.18), alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={18} strokeWidth={1.9} color={meta.tone === 'accent' ? colors.accentInk : c} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text size={13} weight={isNew ? 'semibold' : 'medium'}>
                  {n.title}
                </Text>
                {n.body ? (
                  <Text size={12} color="muted" numberOfLines={2} lineHeight={16.5}>
                    {n.body}
                  </Text>
                ) : null}
                <Text size={10.5} color="muted" style={{ marginTop: 2 }}>
                  {relativeTime(n.created_at)}
                </Text>
              </View>
              {isNew ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, marginTop: 6 }} /> : null}
            </Pressable>
          );
        }}
        ListEmptyComponent={
          q.isLoading ? (
            <Loading />
          ) : q.error ? (
            <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
          ) : (
            <EmptyState title="No notifications yet" message="Replies, reactions and new prompts will show up here." />
          )
        }
      />
    </Screen>
  );
}
