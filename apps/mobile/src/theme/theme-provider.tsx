import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';

import { isAccentId, palettes, withAccent, type AccentId, type Palette, type ThemeName } from '@/theme/tokens';

export type ThemePref = 'system' | 'dark' | 'light';
const STORAGE_KEY = 'ot.theme_pref';
const ACCENT_KEY = 'ot.accent';

type ThemeCtx = {
  pref: ThemePref;
  name: ThemeName;
  colors: Palette;
  setPref: (p: ThemePref) => void;
  accent: AccentId;
  setAccent: (a: AccentId) => void;
};

const Ctx = createContext<ThemeCtx | null>(null);

export const isThemePref = (v: unknown): v is ThemePref =>
  v === 'system' || v === 'dark' || v === 'light';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>('system');
  const [accent, setAccentState] = useState<AccentId>('neon');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((v) => {
      if (isThemePref(v)) setPrefState(v);
    });
    AsyncStorage.getItem(ACCENT_KEY).then((v) => {
      if (isAccentId(v)) setAccentState(v);
    });
  }, []);

  const setAccent = useCallback((a: AccentId) => {
    setAccentState(a);
    AsyncStorage.setItem(ACCENT_KEY, a).catch(() => {});
  }, []);

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    AsyncStorage.setItem(STORAGE_KEY, p).catch(() => {});
  }, []);

  const value = useMemo<ThemeCtx>(() => {
    const name: ThemeName = pref === 'system' ? (system === 'light' ? 'light' : 'dark') : pref;
    return { pref, name, colors: withAccent(palettes[name], name, accent), setPref, accent, setAccent };
  }, [pref, system, setPref, accent, setAccent]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTheme must be used inside <ThemeProvider>');
  return v;
}
