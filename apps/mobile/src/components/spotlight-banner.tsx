import { useRouter } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useMySpotlight } from '@/lib/api/spotlight';
import { timeLeft } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';

/** Shown above the feed to the member who currently holds the weekly Spotlight. */
export function SpotlightBanner() {
  const router = useRouter();
  const { colors } = useTheme();
  const s = useMySpotlight().data;
  if (!s) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="You won the Spotlight. Post your prompt."
      onPress={() => router.push('/spotlight')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        marginBottom: 12,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: withAlpha(colors.accent, 0.5),
        backgroundColor: withAlpha(colors.accent, 0.1),
      }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Sparkles size={20} color={colors.onAccent} strokeWidth={2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text size={14} weight="semibold">
          You won the Spotlight
        </Text>
        <Text size={12} color="muted">
          Post one prompt for everyone · {timeLeft(s.expires_at)}
        </Text>
      </View>
      <Text size={12} weight="semibold" color="accentInk">
        Post
      </Text>
    </Pressable>
  );
}
