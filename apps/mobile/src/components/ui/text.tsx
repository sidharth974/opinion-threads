import { Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { fonts, type Palette } from '@/theme/tokens';

type ColorKey = 'text' | 'text2' | 'muted' | 'accentInk' | 'danger' | 'ok' | 'onAccent';
type Weight = keyof typeof fonts;

export type AppTextProps = TextProps & {
  size?: number;
  weight?: Weight;
  color?: ColorKey;
  lineHeight?: number;
};

export function Text({ size = 14, weight = 'regular', color = 'text', lineHeight, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  const base: TextStyle = {
    fontFamily: fonts[weight],
    fontSize: size,
    color: colors[color as keyof Palette] as string,
    ...(lineHeight ? { lineHeight } : null),
  };
  return <RNText {...rest} style={[base, style]} />;
}

/** Small uppercase label ("● Live · 9:00 AM", "Media (optional)"). */
export function Tag({ live, style, ...rest }: AppTextProps & { live?: boolean }) {
  return (
    <Text
      size={10}
      weight="medium"
      color={live ? 'accentInk' : 'muted'}
      style={[{ letterSpacing: 0.8, textTransform: 'uppercase' }, style]}
      {...rest}
    />
  );
}
