import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { notoAnimatedUrl } from '@/lib/emoji';

/** Animated Noto emoji; shows the static Unicode emoji while loading or if the animation is unavailable. */
export function AnimatedEmoji({ emoji, size = 24, animate = true }: { emoji: string; size?: number; animate?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {failed || !animate ? (
        <Text style={{ fontSize: size * 0.82, lineHeight: size }}>{emoji}</Text>
      ) : (
        <Image
          source={{ uri: notoAnimatedUrl(emoji) }}
          style={{ width: size, height: size }}
          contentFit="contain"
          cachePolicy="memory-disk"
          onError={() => setFailed(true)}
          accessibilityLabel={emoji}
        />
      )}
    </View>
  );
}
