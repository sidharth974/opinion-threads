import { MessageSquare, MessagesSquare, Users } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { MediaView } from '@/components/media-view';
import { PollBars } from '@/components/poll-bars';
import { PromptCover } from '@/components/prompt-cover';
import { Avatar, Badge } from '@/components/ui/primitives';
import { Tag, Text } from '@/components/ui/text';
import { compactNumber, dayLabel, timeLabel } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';
import type { FeedPrompt } from '@/types/db';

/** Instagram-style post: full-width, edge-to-edge media, then the question and a simple tap-to-vote list. */
function PromptCardBase({
  prompt,
  onOpen,
  onVote,
  onDiscuss,
  voting,
  active,
}: {
  prompt: FeedPrompt;
  onOpen: (id: string) => void;
  onVote: (promptId: string, option: string) => void;
  /** Opens the read-only discussion card. */
  onDiscuss?: (id: string) => void;
  voting?: boolean;
  /** This post is the one on screen: its video plays (muted). */
  active?: boolean;
}) {
  const { colors } = useTheme();
  const { profile } = useProfile();
  const published = new Date(prompt.published_at);
  const cover = prompt.media[0];
  const myOption = prompt.poll_options.find((o) => o.id === prompt.my_vote);

  return (
    <View style={{ backgroundColor: colors.surface, paddingBottom: 14 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={prompt.title} onPress={() => onOpen(prompt.id)} style={{ paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <MessagesSquare size={19} strokeWidth={2} color="#101010" />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Text size={13.5} weight="semibold" numberOfLines={1}>
            {prompt.is_guest ? 'Guest host' : 'Opinion Threads'}
          </Text>
          {prompt.is_open ? (
            <Tag live>
              ● Live · {timeLabel(published)}
              {prompt.category ? ` · ${prompt.category}` : ''}
              {prompt.edited_at ? ' · Edited' : ''}
            </Tag>
          ) : (
            <Tag>
              {prompt.status === 'archived' ? `Archived · ${dayLabel(published)}` : dayLabel(published)}
              {prompt.category ? ` · ${prompt.category}` : ''}
              {prompt.edited_at ? ' · Edited' : ''}
            </Tag>
          )}
        </View>
      </Pressable>
      {prompt.is_open && cover ? <MediaView item={cover} bleed autoplay={active} muted /> : null}
      {prompt.is_open && !cover ? <PromptCover {...prompt} variant="card" active={active} onPressCover={() => onOpen(prompt.id)} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={prompt.title} onPress={() => onOpen(prompt.id)} style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <Text size={17} weight="semibold" lineHeight={22}>
          {prompt.title}
        </Text>
        {prompt.is_open && prompt.body ? (
          <Text size={13} color="muted" lineHeight={18} numberOfLines={2} style={{ marginTop: 4 }}>
            {prompt.body}
          </Text>
        ) : null}
      </Pressable>
      {prompt.is_open ? (
        <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
          <PollBars options={prompt.poll_options} myVote={prompt.my_vote} showResults={false} disabled={voting} onSelect={(id) => onVote(prompt.id, id)} />
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Users size={15} strokeWidth={1.8} color={colors.muted} />
          <Text size={12} color="muted">
            {compactNumber(prompt.vote_count)}
            {prompt.is_open ? ' votes' : ''}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Open discussion" onPress={() => (onDiscuss ?? onOpen)(prompt.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <MessageSquare size={15} strokeWidth={1.8} color={colors.muted} />
          <Text size={12} color="muted">
            {compactNumber(prompt.comment_count)} · Discuss
          </Text>
        </Pressable>
        {!prompt.is_open && myOption ? (
          <View style={{ marginLeft: 'auto' }}>
            <Badge label={`You voted · ${myOption.label}`} tone="pub" />
          </View>
        ) : null}
      </View>
      {prompt.is_open && profile ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add your take"
          onPress={() => (onDiscuss ?? onOpen)(prompt.id)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 12 }}>
          <Avatar seed={profile.anon_handle} size={26} emoji={profile.avatar_emoji} color={profile.avatar_color} />
          <Text size={13} color="muted">
            {prompt.my_vote ? 'Add your take…' : 'Vote, then add your take…'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export const PromptCard = memo(PromptCardBase);
