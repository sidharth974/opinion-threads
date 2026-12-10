import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedEmoji } from '@/components/animated-emoji';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { markIntroSeen } from '@/lib/intro';
import { useTheme } from '@/theme/theme-provider';

const SLIDES = [
  { emoji: '🗳️', title: 'Vote first', body: 'Every prompt is a question with a few sides. Pick yours to see where everyone stands.' },
  { emoji: '💬', title: 'Then talk it out', body: 'Join the threaded discussion. Reply, react with animated emoji, and share photos, video or files.' },
  { emoji: '🕶️', title: 'Anonymous by default', body: 'You appear under a handle unless you choose to show your name. The app owner can always see who is behind a comment.' },
] as const;

/** First launch: a three-slide tour before sign-in. */
export default function Welcome() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(0);
  const last = page === SLIDES.length - 1;

  const next = () => (last ? markIntroSeen() : setPage(page + 1));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 }}>
        <Logo size={40} />
        {!last ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={markIntroSeen}>
            <Text size={13} color="muted">
              Skip
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View key={page} style={{ flex: 1, paddingHorizontal: 30, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <AnimatedEmoji emoji={SLIDES[page].emoji} size={150} />
        <Text size={28} weight="bold" style={{ textAlign: 'center' }} accessibilityRole="header">
          {SLIDES[page].title}
        </Text>
        <Text size={14.5} color="muted" lineHeight={21} style={{ textAlign: 'center' }}>
          {SLIDES[page].body}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 18 }}>
        {SLIDES.map((_, i) => (
          <View key={i} style={{ width: i === page ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i === page ? colors.accent : colors.border }} />
        ))}
      </View>
      <View style={{ paddingHorizontal: 20 }}>
        <Button label={last ? 'Get started' : 'Next'} onPress={next} />
      </View>
    </View>
  );
}
