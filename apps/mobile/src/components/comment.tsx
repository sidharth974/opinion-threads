import { Image } from 'expo-image';
import { useTourTarget } from '@/providers/tour-provider';
import * as Haptics from 'expo-haptics';
import { Ellipsis, Reply, SmilePlus, ThumbsUp } from 'lucide-react-native';
import { memo, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';

import { AnimatedEmoji } from '@/components/animated-emoji';
import { reactionEmoji } from '@/lib/emoji';
import { MediaView } from '@/components/media-view';
import { Avatar } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { shortHandle } from '@/lib/format';
import type { ThreadNode } from '@/lib/threads';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';
import type { PollOption } from '@/types/db';

export const MAX_DEPTH = 4;

export type CommentProps = {
  node: ThreadNode;
  level: number;
  options: PollOption[];
  /** Owner-only real name for the author. */
  realName?: string;
  canReply: boolean;
  /** Marks this comment's react button as an app-tour target. */
  tourReact?: boolean;
  onUpvote: (id: string) => void;
  onReact: (id: string, reaction: string) => void;
  onPickReaction: (node: ThreadNode) => void;
  onReply: (node: ThreadNode) => void;
  onMore: (node: ThreadNode) => void;
  /** Author of a moderator-hidden comment asks for a second look. */
  onAppeal?: (node: ThreadNode) => void;
};

/** One reaction pill: animated emoji + count, with a small spring when tapped. */
function ReactionChip({ emoji, count, mine, onPress }: { emoji: string; count: number; mine: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const [scale] = useState(() => new Animated.Value(1));
  const press = () => {
    Haptics.selectionAsync().catch(() => {});
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.25, duration: 90, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: true }),
    ]).start();
    onPress();
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${emoji} ${count}`} accessibilityState={{ selected: mine }} hitSlop={4} onPress={press}>
      <Animated.View
        style={{
          transform: [{ scale }],
          flexDirection: 'row',
          alignItems: 'center',
          gap: 3,
          paddingVertical: 2,
          paddingLeft: 4,
          paddingRight: 8,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: mine ? colors.accentInk : 'transparent',
          backgroundColor: mine ? withAlpha(colors.accent, 0.14) : colors.surface2,
        }}>
        <AnimatedEmoji emoji={emoji} size={18} />
        <Text size={11} weight={mine ? 'semibold' : 'regular'} style={{ color: mine ? colors.accentInk : colors.muted }}>
          {count}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function CommentBase({ node, level, options, realName, canReply, onUpvote, onReact, onPickReaction, onReply, onMore, onAppeal, tourReact }: CommentProps) {
  const { colors } = useTheme();
  const reactRef = useTourTarget(tourReact ? 'react' : '__none');
  const idx = options.findIndex((o) => o.id === node.stance_option);
  const stanceColor = idx >= 0 ? colors.stance[idx % colors.stance.length] : colors.muted;
  const stanceLabel = idx >= 0 ? options[idx].label : null;
  const indent = Math.min(level, 3) * 20;
  const visible = node.state === 'visible';
  const label = node.author_label ?? '';
  const name = visible ? shortHandle(label) : '';
  const small = level > 0;

  return (
    <View
      style={[
        { flexDirection: 'row', gap: 9 },
        level > 0
          ? { marginLeft: indent, paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: colors.border }
          : null,
      ]}>
      {visible ? <Avatar seed={label || '?'} size={small ? 26 : 30} emoji={node.author_emoji} color={node.author_avatar_color} /> : <View style={{ width: small ? 26 : 30 }} />}
      <View style={{ flex: 1 }}>
        {visible ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text size={12} weight="semibold" numberOfLines={1} style={{ flexShrink: 1 }}>
              {name}
            </Text>
            {node.author_is_owner ? (
              <Text size={10} weight="medium" color="accentInk">
                Owner
              </Text>
            ) : null}
            {stanceLabel ? (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: withAlpha(stanceColor, 0.4),
                  borderRadius: 999,
                  paddingVertical: 2,
                  paddingHorizontal: 7,
                }}>
                <Text size={10} weight="medium" style={{ color: stanceColor }}>
                  {stanceLabel}
                </Text>
              </View>
            ) : null}
            {node.is_steelman ? (
              <Text size={10} weight="medium" color="accentInk">
                🧠 Steelman
              </Text>
            ) : null}
            {realName ? (
              <Text size={10} color="muted">
                {realName}
              </Text>
            ) : null}
            {node.is_hidden ? (
              <Text size={10} color="danger">
                Hidden
              </Text>
            ) : null}
          </View>
        ) : null}

        {visible ? (
          node.content || !node.gif_url ? (
          <Text size={12.5} color="text2" lineHeight={17.5} style={{ marginVertical: 3 }} selectable>
            {node.content}
            {node.edited_at ? (
              <Text size={10} color="muted">
                {'  (edited)'}
              </Text>
            ) : null}
          </Text>
          ) : null
        ) : (
          <Text size={12.5} color="muted" style={{ fontStyle: 'italic', marginVertical: 3 }}>
            {node.state === 'deleted' ? 'This comment was deleted.' : 'Removed by a moderator.'}
          </Text>
        )}
        {!visible && node.state === 'removed' && node.is_mine && onAppeal ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Appeal" onPress={() => onAppeal(node)} hitSlop={8} style={{ alignSelf: 'flex-start', paddingVertical: 2 }}>
            <Text size={12} weight="medium" color="accentInk">
              Think this is a mistake? Appeal
            </Text>
          </Pressable>
        ) : null}

        {visible
          ? node.media.map((m) => <MediaView key={m.id} item={m} />)
          : null}

        {visible && node.gif_url ? (
          <Image
            source={{ uri: node.gif_url }}
            accessibilityLabel="GIF"
            style={{ width: Math.min(240, node.gif_width ?? 240), aspectRatio: (node.gif_width ?? 1) / (node.gif_height ?? 1), borderRadius: 12, marginVertical: 4, backgroundColor: colors.surface2 }}
            contentFit="cover"
          />
        ) : null}

        {visible ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Upvote, ${node.upvotes_count}`}
              accessibilityState={{ selected: node.my_upvote }}
              hitSlop={8}
              onPress={() => onUpvote(node.id)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <ThumbsUp size={14} strokeWidth={1.8} color={node.my_upvote ? colors.accentInk : colors.muted} fill={node.my_upvote ? withAlpha(colors.accent, 0.25) : 'none'} />
              <Text size={11} style={{ color: node.my_upvote ? colors.accentInk : colors.muted }} weight={node.my_upvote ? 'semibold' : 'regular'}>
                {node.upvotes_count}
              </Text>
            </Pressable>
            {Object.entries(node.reactions ?? {}).map(([id, n]) => (
              <ReactionChip key={id} emoji={reactionEmoji(id)} count={n} mine={node.my_reaction === id} onPress={() => onReact(node.id, id)} />
            ))}
            <Pressable ref={reactRef} collapsable={false} accessibilityRole="button" accessibilityLabel="Add reaction" hitSlop={8} onPress={() => onPickReaction(node)}>
              <SmilePlus size={15} strokeWidth={1.8} color={colors.muted} />
            </Pressable>
            {canReply && node.depth < MAX_DEPTH ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reply"
                hitSlop={8}
                onPress={() => onReply(node)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Reply size={14} strokeWidth={1.8} color={colors.muted} />
                <Text size={11} color="muted">
                  Reply
                </Text>
              </Pressable>
            ) : null}
            <View style={{ flex: 1 }} />
            <Pressable accessibilityRole="button" accessibilityLabel="More options" hitSlop={10} onPress={() => onMore(node)}>
              <Ellipsis size={16} strokeWidth={1.8} color={colors.muted} />
            </Pressable>
          </View>
        ) : node.state !== 'deleted' ? (
          <View style={{ height: 4 }} />
        ) : null}
      </View>
    </View>
  );
}

export const Comment = memo(CommentBase);
