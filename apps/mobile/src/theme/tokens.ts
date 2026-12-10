import { flavors } from '@catppuccin/palette';

/** Light/dark mode of a theme (drives status bar etc.). */
export type ThemeName = 'dark' | 'light';

export type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  text2: string;
  muted: string;
  accent: string;
  onAccent: string;
  accentInk: string;
  danger: string;
  ok: string;
  /** Stance colours, in poll-option order. */
  stance: readonly [string, string, string, string, string, string];
  scrim: string;
};

/** The four Catppuccin flavours the app ships with. */
export type AccentId = 'mocha' | 'macchiato' | 'frappe' | 'latte';
type FlavorKey = AccentId;
type ThemeSpec = { label: string; name: ThemeName; accentKey: string; palette: Palette };

const hex = (f: FlavorKey, c: string): string =>
  (flavors[f].colors as unknown as Record<string, { hex: string }>)[c].hex;

function build(f: FlavorKey, label: string, name: ThemeName, accentKey: string): ThemeSpec {
  const h = (c: string) => hex(f, c);
  const dark = name === 'dark';
  const accent = h(accentKey);
  const others = ['blue', 'peach', 'teal', 'pink', 'mauve', 'yellow', 'sapphire', 'lavender']
    .filter((c) => h(c) !== accent)
    .slice(0, 5)
    .map(h);
  return {
    label,
    name,
    accentKey,
    palette: {
      bg: dark ? h('crust') : h('mantle'),
      surface: h('base'),
      surface2: dark ? h('surface0') : h('crust'),
      border: dark ? h('surface1') : h('surface0'),
      text: h('text'),
      text2: h('subtext1'),
      muted: h('subtext0'),
      accent,
      onAccent: dark ? h('crust') : h('base'),
      accentInk: accent,
      danger: h('red'),
      ok: h('green'),
      stance: [accent, ...others] as unknown as Palette['stance'],
      scrim: dark ? 'rgba(0,0,0,0.6)' : 'rgba(76,79,105,0.4)',
    },
  };
}

export const themes: Record<AccentId, ThemeSpec> = {
  mocha: build('mocha', 'Mocha', 'dark', 'mauve'),
  macchiato: build('macchiato', 'Macchiato', 'dark', 'green'),
  frappe: build('frappe', 'Frappé', 'dark', 'peach'),
  latte: build('latte', 'Latte', 'light', 'blue'),
};
export const DEFAULT_THEME: AccentId = 'mocha';
export const ACCENT_IDS = Object.keys(themes) as AccentId[];
export const isAccentId = (v: unknown): v is AccentId => typeof v === 'string' && Object.prototype.hasOwnProperty.call(themes, v);

export const radius = { card: 20, field: 14, pill: 999, media: 14, thumb: 12, bar: 12 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

/** `#rrggbb` + alpha (0..1) -> rgba string. */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
