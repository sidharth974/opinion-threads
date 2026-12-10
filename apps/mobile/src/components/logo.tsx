import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme/theme-provider';

/**
 * Opinion Threads mark: a hollow speech bubble whose tail grows out of its bottom-left edge.
 * Geometry matches assets/brand/logo.svg and scripts/make-brand-assets.py.
 */
export function Logo({ size = 58 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size * (636 / 762)} viewBox="102 194 762 636" accessibilityRole="image" accessibilityLabel="Opinion Threads">
      <Path
        fill={colors.accent}
        fillRule="evenodd"
        d="M260 204 H764 A90 90 0 0 1 854 294 V600 A90 90 0 0 1 764 690 H340 L112 822 L170 630 V294 A90 90 0 0 1 260 204 Z M270 260 H754 A44 44 0 0 1 798 304 V590 A44 44 0 0 1 754 634 H270 A44 44 0 0 1 226 590 V304 A44 44 0 0 1 270 260 Z"
      />
    </Svg>
  );
}
