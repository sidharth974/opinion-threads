import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/theme/theme-provider';

/**
 * Opinion Threads mark: a speech bubble whose thread forks into two sides (vote, then discuss).
 * Geometry matches assets/brand/logo.svg and scripts/make-brand-assets.py.
 */
export function Logo({ size = 58 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="150 170 724 700" accessibilityRole="image" accessibilityLabel="Opinion Threads">
      <Path
        d="M320 200 H704 A140 140 0 0 1 844 340 V560 A140 140 0 0 1 704 700 H430 L200 830 L180 700 V340 A140 140 0 0 1 320 200 Z"
        fill={colors.accent}
      />
      <Path
        d="M512 610 V500 M512 500 L390 392 M512 500 L634 392"
        stroke={colors.onAccent}
        strokeWidth={58}
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx={390} cy={392} r={52} fill={colors.onAccent} />
      <Circle cx={634} cy={392} r={52} fill={colors.onAccent} />
    </Svg>
  );
}
