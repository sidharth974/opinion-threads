/** Design tokens lifted 1:1 from mvp-screens.html. */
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

export const palettes: Record<ThemeName, Palette> = {
  dark: {
    bg: '#0b0c10',
    surface: '#13151C',
    surface2: '#191C26',
    border: '#242735',
    text: '#F2F3F7',
    text2: '#d6d8e2',
    muted: '#8A8FA3',
    accent: '#D1FE17',
    onAccent: '#0b0c10',
    accentInk: '#D1FE17',
    danger: '#FF5C6C',
    ok: '#3DDC97',
    stance: ['#D1FE17', '#7C8CFF', '#FF9F6B', '#5CE1E6', '#FF7AC6', '#B58CFF'],
    scrim: 'rgba(0,0,0,0.6)',
  },
  light: {
    bg: '#F6F7FA',
    surface: '#FFFFFF',
    surface2: '#EEF0F5',
    border: '#E1E4EC',
    text: '#12141A',
    text2: '#2A2E3B',
    muted: '#5F6578',
    accent: '#D1FE17',
    onAccent: '#0b0c10',
    accentInk: '#4A6300',
    danger: '#D6293D',
    ok: '#14935E',
    stance: ['#4A6300', '#4B5BE0', '#D9682A', '#0E8A91', '#C23A93', '#7A4FD6'],
    scrim: 'rgba(20,24,40,0.4)',
  },
};

export type AccentId = 'neon' | 'ocean' | 'sunset' | 'grape' | 'mint' | 'rose' | 'mono';
type AccentSpec = { label: string; dark: { accent: string; onAccent: string }; light: { accent: string; onAccent: string; ink: string } };

/** Slack-style colour themes: they replace the accent used for buttons, chips, links and the first poll option. */
export const accentThemes: Record<AccentId, AccentSpec> = {
  neon: { label: 'Neon', dark: { accent: '#D1FE17', onAccent: '#0b0c10' }, light: { accent: '#D1FE17', onAccent: '#0b0c10', ink: '#4A6300' } },
  ocean: { label: 'Ocean', dark: { accent: '#4CC9F0', onAccent: '#06202b' }, light: { accent: '#4CC9F0', onAccent: '#06202b', ink: '#0A6C8F' } },
  sunset: { label: 'Sunset', dark: { accent: '#FF9F6B', onAccent: '#2a1204' }, light: { accent: '#FF9F6B', onAccent: '#2a1204', ink: '#B34E12' } },
  grape: { label: 'Grape', dark: { accent: '#B58CFF', onAccent: '#1a0d33' }, light: { accent: '#B58CFF', onAccent: '#1a0d33', ink: '#6A3FD1' } },
  mint: { label: 'Mint', dark: { accent: '#3DDC97', onAccent: '#04241a' }, light: { accent: '#3DDC97', onAccent: '#04241a', ink: '#0E7F52' } },
  rose: { label: 'Rose', dark: { accent: '#FF7AC6', onAccent: '#330a22' }, light: { accent: '#FF7AC6', onAccent: '#330a22', ink: '#B0287A' } },
  mono: { label: 'Mono', dark: { accent: '#F2F3F7', onAccent: '#0b0c10' }, light: { accent: '#12141A', onAccent: '#FFFFFF', ink: '#12141A' } },
};
export const ACCENT_IDS = Object.keys(accentThemes) as AccentId[];
export const isAccentId = (v: unknown): v is AccentId => typeof v === 'string' && v in accentThemes;

export function withAccent(base: Palette, name: ThemeName, id: AccentId): Palette {
  if (id === 'neon') return base;
  const spec = accentThemes[id];
  const t = name === 'dark' ? spec.dark : spec.light;
  const ink = name === 'dark' ? spec.dark.accent : spec.light.ink;
  return { ...base, accent: t.accent, onAccent: t.onAccent, accentInk: ink, stance: [name === 'dark' ? t.accent : ink, ...base.stance.slice(1)] as unknown as Palette['stance'] };
}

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
