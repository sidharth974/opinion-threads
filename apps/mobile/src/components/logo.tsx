import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme/theme-provider';

/**
 * Opinion Threads mark: a chat frame cut by a diagonal slash, with a tail at the bottom-left.
 * Geometry matches assets/brand/logo.svg and scripts/make-brand-assets.py.
 */
export function Logo({ size = 58 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size * (592 / 595)} viewBox="215 216 595 592" accessibilityRole="image" accessibilityLabel="Opinion Threads">
      <Path fill={colors.accent} fillRule="evenodd" d="M287 216 H738 A72 72 0 0 1 810 288 V606 A72 72 0 0 1 738 678 H345 L215 808 V288 A72 72 0 0 1 287 216 Z M288 289 H585 L413 461 V605 H288 Z M737 289 V605 H421 Z" />
    </Svg>
  );
}
