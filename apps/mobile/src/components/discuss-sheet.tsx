import { ArrowUp, ChevronRight, MessageCircle } from 'lucide-react-native';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useThreads } from '@/lib/api/threads';
import { compactNumber } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';
import type { FeedPrompt } from '@/types/db';

/** Read-only peek at a poll's discussion, with a small banner that opens the full thread (vote, reply, react). */
export function DiscussSheet({ prompt, onClose, onJoin }: { prompt: FeedPrompt; onClose: () => void; onJoin: () => void }) {
  const { colors } = useTheme();
  const threads = useThreads(prompt.id);
  const top = useMemo(
    () =>
      (threads.data ?? [])
        .filter((r) => r.parent_id === null && r.state === 'visible' && !r.is_hidden && (r.content ?? '').trim().length > 0)
        .sort((a, b) => b.upvotes_count - a.upvotes_count || +new Date(b.created_at) - +new Date(a.created_at))
        .slice(0, 30),
    [threads.data],
  );
  const labelOf = (id: string | null) => prompt.poll_options.find((o) => o.id === id)?.label ?? null;

  const bannerText = !prompt.is_open ? 'Voting is closed · open the full thread' : prompt.my_vote ? 'Join the conversation' : 'Vote to join the conversation';

  return (
    <Sheet visible onClose={onClose} title={`Discussion · ${compactNumber(prompt.comment_count)} comments`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={bannerText}
        onPress={onJoin}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 10, marginBottom: 8, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14, backgroundColor: withAlpha(colors.accent, 0.18) }}>
        <MessageCircle size={17} color={colors.accentInk} />
        <Text size={13} weight="semibold" color="accentInk" style={{ flex: 1 }}>
          {bannerText}
        </Text>
        <ChevronRight size={17} color={colors.accentInk} />
      </Pressable>
      {threads.isLoading ? (
        <View style={{ padding: 24 }}>
          <ActivityIndicator color={colors.accentInk} />
        </View>
      ) : top.length === 0 ? (
        <Text size={13} color="muted" style={{ textAlign: 'center', padding: 24 }}>
          No comments yet. Be the first to share your view.
        </Text>
      ) : (
        top.map((r) => (
          <View key={r.id} style={{ paddingHorizontal: 14, paddingVertical: 10, gap: 3, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text size={12} weight="semibold">
                {r.author_label ?? 'Member'}
              </Text>
              {labelOf(r.stance_option) ? (
                <Text size={10.5} color="muted">
                  · {labelOf(r.stance_option)}
                </Text>
              ) : null}
              <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <ArrowUp size={12} color={colors.muted} />
                <Text size={11} color="muted">
                  {compactNumber(r.upvotes_count)}
                </Text>
              </View>
            </View>
            <Text size={13} lineHeight={18} numberOfLines={4}>
              {r.content}
            </Text>
          </View>
        ))
      )}
    </Sheet>
  );
}
