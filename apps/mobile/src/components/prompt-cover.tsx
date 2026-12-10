import { Image } from 'expo-image';
import { ExternalLink, Play } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';
import type { FeedPrompt } from '@/types/db';

const CATEGORY_EMOJI: Record<string, string> = {
  Sports: '🏏', Entertainment: '🎬', Tech: '📱', Money: '💰', College: '🎓', Food: '🍛', Lifestyle: '☕', Comedy: '😂', Science: '🔭',
};

// YouTube refuses to play (error 153) when the embed is opened as a top-level page with no referrer.
// Wrapping it in an iframe on a real https origin gives it a valid Referer/origin.
const EMBED_ORIGIN = 'https://sidharth974.github.io';
function embedHtml(videoId: string): string {
  const id = videoId.replace(/[^\w-]/g, '').slice(0, 20);
  const src = `https://www.youtube.com/embed/${id}?playsinline=1&rel=0&autoplay=1&origin=${encodeURIComponent(EMBED_ORIGIN)}`;
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style></head><body><iframe src="${src}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></body></html>`;
}

type Props = Pick<FeedPrompt, 'cover_url' | 'cover_credit' | 'video_id' | 'source_name' | 'source_url' | 'category' | 'auto_kind' | 'title'> & {
  /** `thread` plays the video inline and shows the source link; `card` is a still preview. */
  variant: 'card' | 'thread';
};

/** Cover for auto-generated polls: a credited thumbnail (with inline YouTube playback in the thread), or a designed card. */
export function PromptCover(p: Props) {
  const { colors } = useTheme();
  const [playing, setPlaying] = useState(false);
  if (!p.cover_url && !p.auto_kind) return null;
  const thread = p.variant === 'thread';

  const visual = p.cover_url ? (
    playing && p.video_id ? (
      <View style={{ aspectRatio: 16 / 9, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' }}>
        <WebView
          source={{ html: embedHtml(p.video_id), baseUrl: `${EMBED_ORIGIN}/opinion-threads/` }}
          originWhitelist={['*']}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          javaScriptEnabled
          setSupportMultipleWindows={false}
          style={{ backgroundColor: '#000' }}
        />
      </View>
    ) : (
      <Pressable
        accessibilityRole={thread && p.video_id ? 'button' : undefined}
        accessibilityLabel={p.video_id ? 'Play video' : undefined}
        disabled={!(thread && p.video_id)}
        onPress={() => setPlaying(true)}>
        <Image source={{ uri: p.cover_url }} contentFit="cover" style={{ aspectRatio: 16 / 9, borderRadius: 16, backgroundColor: colors.surface2 }} accessibilityLabel={p.title} />
        {p.video_id ? (
          <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
              <Play size={22} color="#fff" fill="#fff" />
            </View>
          </View>
        ) : null}
      </Pressable>
    )
  ) : (
    <View style={{ height: thread ? 120 : 84, borderRadius: 16, backgroundColor: withAlpha(colors.accent, 0.2), alignItems: 'center', justifyContent: 'center', gap: 4 }}>
      <Text size={thread ? 38 : 30}>{CATEGORY_EMOJI[p.category ?? ''] ?? '💬'}</Text>
      {p.category ? (
        <Text size={11} weight="semibold" color="accentInk">
          {p.category}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={{ gap: 5, marginBottom: thread ? 0 : 8 }}>
      {visual}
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
  );
}
