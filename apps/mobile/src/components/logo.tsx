import Svg, { Circle, G, Path } from 'react-native-svg';

import { useTheme } from '@/theme/theme-provider';

const INK = '#101010';

/**
 * Opinion Threads mark: a lime circle with two chat bubbles (Lucide "messages-square", stroke 2); the icon box is 50%
 * of the circle. Same geometry as assets/brand/logo.svg and scripts/make-brand-assets.py (the app icon).
 */
export function Logo({ size = 58 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityRole="image" accessibilityLabel="Opinion Threads">
      <Circle cx={12} cy={12} r={12} fill={colors.accent} />
      <G transform="translate(6 6) scale(0.5)" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
        <Path d="M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1" />
      </G>
    </Svg>
  );
}
