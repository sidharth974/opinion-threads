import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Download, FileText, Music, Play } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/text';
import { useMediaUrl } from '@/lib/api/media-url';
import { formatBytes, formatDuration } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';
import type { MediaItem } from '@/types/db';

/** Image, or video poster that turns into an inline player on tap (mockup: play button + duration chip). */
/** Tile takes the media's own shape (clamped so very tall/wide files stay reasonable); contained, never cropped. */
export function mediaRatio(item: Pick<MediaItem, 'width' | 'height'>): number {
  if (!item.width || !item.height) return 16 / 9;
  return Math.min(2.2, Math.max(0.75, item.width / item.height));
}

export function MediaView({ item, cover, bleed }: { item: MediaItem; cover?: boolean; bleed?: boolean }) {
  const [measured, setMeasured] = useState<number | null>(null);
  const aspectRatio = item.width && item.height ? mediaRatio(item) : measured ?? mediaRatio(item);
  const onLoad = (e: { source: { width: number; height: number } }) => {
    if (!item.width || !item.height) setMeasured(mediaRatio({ width: e.source.width, height: e.source.height }));
  };
  const { colors } = useTheme();
  const url = useMediaUrl(item.bucket, item.path);
  const thumb = useMediaUrl(item.bucket, item.thumb_path);
  const [playing, setPlaying] = useState(false);

  const frame: ViewStyle = bleed
    ? { aspectRatio, overflow: 'hidden', backgroundColor: url ? 'transparent' : colors.surface2 }
    : cover
    ? { aspectRatio, marginHorizontal: -14, marginTop: -14, marginBottom: 10, borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden', backgroundColor: url ? 'transparent' : colors.surface2 }
    : { aspectRatio, marginVertical: 6, borderRadius: radius.media, overflow: 'hidden', backgroundColor: url ? 'transparent' : colors.surface2 };

  if (item.kind === 'file') {
    const ext = (item.name?.split('.').pop() ?? 'file').toUpperCase().slice(0, 5);
    const audio = (item.mime ?? '').startsWith('audio/');
    const Icon = audio ? Music : FileText;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${item.name ?? 'file'}`}
        disabled={!url}
        onPress={() => url && void Linking.openURL(url)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          marginVertical: 6,
          padding: 10,
          borderRadius: radius.media,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface2,
          opacity: url ? 1 : 0.6,
        }}>
        <View style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={18} color={colors.accentInk} />
        </View>
        <View style={{ flex: 1 }}>
          <Text size={12.5} weight="semibold" numberOfLines={1}>
            {item.name ?? 'Attachment'}
          </Text>
          <Text size={11} color="muted">
            {ext}
            {item.size ? ` · ${formatBytes(item.size)}` : ''}
          </Text>
        </View>
        <Download size={16} color={colors.muted} />
      </Pressable>
    );
  }

  if (item.kind === 'image') {
    return (
      <View style={frame}>
        {url ? (
          <Image source={{ uri: url }} style={{ flex: 1 }} contentFit="contain" transition={150} onLoad={onLoad} accessibilityLabel="Attached image" />
        ) : null}
      </View>
    );
  }

  return (
    <View style={frame}>
      {playing && url ? (
        <InlineVideo url={url} />
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Play video" onPress={() => setPlaying(true)} style={{ flex: 1 }}>
          {thumb ? <Image source={{ uri: thumb }} style={{ flex: 1 }} contentFit="contain" /> : null}
          <View
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              marginLeft: -19,
              marginTop: -19,
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: 'rgba(11,12,16,0.65)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Play size={16} color="#fff" fill="#fff" style={{ marginLeft: 2 }} />
          </View>
          {item.duration_ms ? (
            <View style={{ position: 'absolute', right: 8, bottom: 6, backgroundColor: 'rgba(11,12,16,0.7)', paddingVertical: 2, paddingHorizontal: 6, borderRadius: 999 }}>
              <Text size={10} style={{ color: '#fff' }}>
                {formatDuration(item.duration_ms)}
              </Text>
            </View>
          ) : null}
        </Pressable>
      )}
    </View>
  );
}

function InlineVideo({ url }: { url: string }) {
  const player = useVideoPlayer({ uri: url }, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls />;
}
