import { ArrowUp, ChevronRight, Flame, Lock } from 'lucide-react-native';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { useLocalized } from '@/lib/localize';
import { Text } from '@/components/ui/text';
import { useThreads } from '@/lib/api/threads';
import { compactNumber } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';
import type { FeedPrompt } from '@/types/db';

/** Read-only peek at a poll's discussion, with a small banner that opens the full thread (vote, reply, react). */
export function DiscussSheet({ prompt: rawPrompt, onClose, onJoin }: { prompt: FeedPrompt; onClose: () => void; onJoin: () => void }) {
  const { colors } = useTheme();
  const { profile } = useProfile();
  const prompt = useLocalized(rawPrompt);
  const threads = useThreads(prompt.id);
  const top = useMemo(
    () =>
      (threads.data ?? [])
        .filter((r) => r.parent_id === null && r.state === 'visible' && !r.is_hidden && (r.content ?? '').trim().length > 0)
        .sort((a, b) => b.upvotes_count - a.upvotes_count || +new Date(b.created_at) - +new Date(a.created_at))
        .slice(0, 30),
    [threads.data],
  );
  const visible = useMemo(() => (threads.data ?? []).filter((r) => r.state === 'visible' && !r.is_hidden), [threads.data]);
  const total = threads.data ? visible.length : prompt.comment_count;
  const people = useMemo(() => [...new Set(visible.map((r) => r.author_label ?? ''))].filter(Boolean), [visible]);
  const labelOf = (id: string | null) => prompt.poll_options.find((o) => o.id === id)?.label ?? null;

  const joinText = !prompt.is_open ? 'Voting is closed. See the full thread' : prompt.my_vote ? 'Add your take…' : 'Vote first, then add your take';
  const hook = people.length > 1 ? `${people.length} people are debating this right now` : people.length === 1 ? 'The debate has started. Make it two' : 'Nobody has weighed in yet. Start the debate';

  return (
    <Sheet visible onClose={onClose} title={`Discussion · ${compactNumber(total)} ${total === 1 ? 'comment' : 'comments'}`}>
      <View style={{ marginHorizontal: 10, marginBottom: 10, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Flame size={15} color={colors.accentInk} />
          <Text size={12.5} weight="semibold" color="accentInk" style={{ flex: 1 }}>
            {hook}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={joinText}
          onPress={onJoin}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 999, backgroundColor: colors.surface2, borderWidth: 1, borderColor: prompt.my_vote || !prompt.is_open ? colors.border : colors.accent }}>
          {profile ? <Avatar seed={profile.anon_handle} size={30} emoji={profile.avatar_emoji} color={profile.avatar_color} /> : null}
          <Text size={13.5} color="muted" style={{ flex: 1 }}>
            {joinText}
          </Text>
          {prompt.is_open && !prompt.my_vote ? <Lock size={15} color={colors.muted} /> : <ChevronRight size={17} color={colors.muted} />}
        </Pressable>
      </View>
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
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Avatar seed={r.author_label ?? 'member'} size={24} emoji={r.author_emoji} color={r.author_avatar_color} />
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
