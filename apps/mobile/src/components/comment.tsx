import { ArrowUp, Ellipsis, Reply } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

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
  onUpvote: (id: string) => void;
  onReply: (node: ThreadNode) => void;
  onMore: (node: ThreadNode) => void;
};

function CommentBase({ node, level, options, realName, canReply, onUpvote, onReply, onMore }: CommentProps) {
  const { colors } = useTheme();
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
      {visible ? <Avatar seed={label || '?'} size={small ? 26 : 30} /> : <View style={{ width: small ? 26 : 30 }} />}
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
          <Text size={12.5} color="text2" lineHeight={17.5} style={{ marginVertical: 3 }} selectable>
            {node.content}
            {node.edited_at ? (
              <Text size={10} color="muted">
                {'  (edited)'}
              </Text>
            ) : null}
          </Text>
        ) : (
          <Text size={12.5} color="muted" style={{ fontStyle: 'italic', marginVertical: 3 }}>
            {node.state === 'deleted' ? 'This comment was deleted.' : 'Removed by a moderator.'}
          </Text>
        )}

        {visible
          ? node.media.map((m) => <MediaView key={m.id} item={m} height={100} />)
          : null}

        {visible ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Upvote, ${node.upvotes_count}`}
              accessibilityState={{ selected: node.my_upvote }}
              hitSlop={8}
              disabled={node.is_mine}
              onPress={() => onUpvote(node.id)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <ArrowUp size={14} strokeWidth={1.8} color={node.my_upvote ? colors.accentInk : colors.muted} />
              <Text size={11} style={{ color: node.my_upvote ? colors.accentInk : colors.muted }} weight={node.my_upvote ? 'semibold' : 'regular'}>
                {node.upvotes_count}
              </Text>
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
