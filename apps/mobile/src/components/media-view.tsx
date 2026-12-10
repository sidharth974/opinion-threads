import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Play } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/text';
import { useMediaUrl } from '@/lib/api/media-url';
import { formatDuration } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';
import type { MediaItem } from '@/types/db';

/** Image, or video poster that turns into an inline player on tap (mockup: play button + duration chip). */
export function MediaView({ item, height = 120, cover }: { item: MediaItem; height?: number; cover?: boolean }) {
  const { colors } = useTheme();
  const url = useMediaUrl(item.bucket, item.path);
  const thumb = useMediaUrl(item.bucket, item.thumb_path);
  const [playing, setPlaying] = useState(false);

  const frame: ViewStyle = cover
    ? { height, marginHorizontal: -14, marginTop: -14, marginBottom: 10, borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden', backgroundColor: colors.surface2 }
    : { height, marginVertical: 6, borderRadius: radius.media, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface2 };

  if (item.kind === 'image') {
    return (
      <View style={frame}>
        {url ? (
          <Image source={{ uri: url }} style={{ flex: 1 }} contentFit="cover" transition={150} accessibilityLabel="Attached image" />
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
          {thumb ? <Image source={{ uri: thumb }} style={{ flex: 1 }} contentFit="cover" /> : null}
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
