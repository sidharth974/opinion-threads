import { BookOpen, MessageSquare, Users } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { readMinutes } from '@/components/article-card';
import { Logo } from '@/components/logo';
import { MediaView } from '@/components/media-view';
import { PollBars } from '@/components/poll-bars';
import { PromptCover } from '@/components/prompt-cover';
import { Avatar, Badge } from '@/components/ui/primitives';
import { Tag, Text } from '@/components/ui/text';
import { compactNumber, dayLabel, timeLabel } from '@/lib/format';
import { useLocalized } from '@/lib/localize';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';
import type { FeedPrompt } from '@/types/db';

/** Instagram-style post: full-width, edge-to-edge media, then the question and a simple tap-to-vote list. */
function PromptCardBase({
  prompt: rawPrompt,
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
  const prompt = useLocalized(rawPrompt);
  const published = new Date(prompt.published_at);
  const cover = prompt.media[0];
  const hasMedia = prompt.is_open && (!!cover || !!prompt.cover_url || !!prompt.auto_kind);
  const statusLine = prompt.is_open
    ? `● Live · ${timeLabel(published)}${prompt.category ? ` · ${prompt.category}` : ''}${prompt.edited_at ? ' · Edited' : ''}`
    : `${prompt.status === 'archived' ? `Archived · ${dayLabel(published)}` : dayLabel(published)}${prompt.category ? ` · ${prompt.category}` : ''}${prompt.edited_at ? ' · Edited' : ''}`;
  const myOption = prompt.poll_options.find((o) => o.id === prompt.my_vote);

  return (
    <View style={{ backgroundColor: colors.surface, paddingBottom: 14 }}>
      {!hasMedia ? (
        <Pressable accessibilityRole="button" accessibilityLabel={prompt.title} onPress={() => onOpen(prompt.id)} style={{ paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Logo size={38} />
          <View style={{ flex: 1, gap: 1 }}>
            <Text size={13.5} weight="semibold" numberOfLines={1}>
              {prompt.is_guest ? 'Guest host' : 'Opinion Threads'}
            </Text>
            {prompt.is_open ? <Tag live>{statusLine}</Tag> : <Tag>{statusLine}</Tag>}
          </View>
        </Pressable>
      ) : (
        <View>
          {cover ? <MediaView item={cover} bleed autoplay={active} muted /> : <PromptCover {...prompt} variant="card" active={active} onPressCover={() => onOpen(prompt.id)} />}
          {/* Logo and live status, translucent over the picture (no name). */}
          <View pointerEvents="none" style={{ position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ opacity: 0.92 }}>
              <Logo size={32} />
            </View>
            <View style={{ paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.38)', justifyContent: 'center', flexShrink: 1 }}>
              <Text size={11} weight="semibold" numberOfLines={1} style={{ color: '#fff' }}>
                {statusLine}
              </Text>
            </View>
          </View>
        </View>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={prompt.title} onPress={() => onOpen(prompt.id)} style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <Text size={17} weight="semibold" lineHeight={22}>
          {prompt.title}
        </Text>
        {prompt.is_open && prompt.body ? (
          <Text size={13} color="muted" lineHeight={18} numberOfLines={2} style={{ marginTop: 4 }}>
            {prompt.body}
          </Text>
        ) : null}
        {prompt.is_open && prompt.is_heated ? (
          <Text size={12} weight="medium" style={{ marginTop: 6 }}>
            ⚡ Heated: opinions are split
          </Text>
        ) : null}
        {prompt.is_open && prompt.article ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 }}>
            <BookOpen size={14} strokeWidth={1.8} color={colors.accentInk} />
            <Text size={12} weight="medium" color="accentInk">
              Read the background · {readMinutes(prompt.article)} min
            </Text>
          </View>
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
