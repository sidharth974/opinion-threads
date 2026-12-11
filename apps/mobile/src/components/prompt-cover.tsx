import { Image } from 'expo-image';
import { ExternalLink, Play } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useVideoHeight, VideoPlayer } from '@/components/video-player';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';
import type { FeedPrompt } from '@/types/db';

const CATEGORY_EMOJI: Record<string, string> = {
  Sports: '🏏', Entertainment: '🎬', Tech: '📱', Money: '💰', College: '🎓', Food: '🍛', Lifestyle: '☕', Comedy: '😂', Science: '🔭', News: '📰',
};

type Props = Pick<FeedPrompt, 'cover_url' | 'cover_credit' | 'video_id' | 'video_short' | 'source_name' | 'source_url' | 'category' | 'auto_kind' | 'title'> & {
  /** `thread` plays the video inline and shows the source link; `card` is a still preview. */
  variant: 'card' | 'thread';
};

/**
 * Edge-to-edge media for auto-generated polls (the parent decides the side padding): a credited thumbnail whose shape
 * follows the video (Shorts portrait, others landscape), inline playback in the thread with our own controls, or a
 * designed category card when there is no picture.
 */
export function PromptCover(p: Props) {
  const { colors } = useTheme();
  const [playing, setPlaying] = useState(false);
  const [width, setWidth] = useState(0);
  const thread = p.variant === 'thread';
  const short = !!p.video_short;
  const threadHeight = useVideoHeight(width || 360, short);
  if (!p.cover_url && !p.auto_kind) return null;

  const visual = p.cover_url ? (
    playing && thread && p.video_id ? (
      <VideoPlayer videoId={p.video_id} short={short} />
    ) : (
      <Pressable
        accessibilityRole={thread && p.video_id ? 'button' : undefined}
        accessibilityLabel={p.video_id ? 'Play video' : undefined}
        disabled={!(thread && p.video_id)}
        onPress={() => setPlaying(true)}
        style={{ backgroundColor: '#000' }}>
        <Image
          source={{ uri: p.cover_url }}
          contentFit="cover"
          style={thread ? { width: '100%', height: threadHeight, backgroundColor: colors.surface2 } : { width: '100%', aspectRatio: short ? 4 / 5 : 16 / 9, backgroundColor: colors.surface2 }}
          accessibilityLabel={p.title}
        />
        {p.video_id ? (
          <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
              <Play size={24} color="#fff" fill="#fff" />
            </View>
          </View>
        ) : null}
        {p.video_id && short ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 10, right: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.6)' }}>
            <Text size={10} weight="semibold" style={{ color: '#fff' }}>
              SHORT
            </Text>
          </View>
        ) : null}
      </Pressable>
    )
  ) : (
    <View style={{ height: thread ? 140 : 96, backgroundColor: withAlpha(colors.accent, 0.2), alignItems: 'center', justifyContent: 'center', gap: 4 }}>
      <Text size={thread ? 40 : 32}>{CATEGORY_EMOJI[p.category ?? ''] ?? '💬'}</Text>
      {p.category ? (
        <Text size={11} weight="semibold" color="accentInk">
          {p.category}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {visual}
      {(p.cover_url && p.cover_credit) || (thread && p.source_url) ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 6, gap: 4 }}>
          {p.cover_url && p.cover_credit ? (
            <Text size={10} color="muted" numberOfLines={1}>
              {p.cover_credit}
            </Text>
          ) : null}
          {thread && p.source_url ? (
            <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(p.source_url!)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <ExternalLink size={12} color={colors.accentInk} />
              <Text size={11.5} color="accentInk" numberOfLines={1}>
                Source: {p.source_name ?? 'Read the story'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
