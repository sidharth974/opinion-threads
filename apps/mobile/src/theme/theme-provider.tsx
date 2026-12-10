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

import { palettes, type Palette, type ThemeName } from '@/theme/tokens';

export type ThemePref = 'system' | 'dark' | 'light';
const STORAGE_KEY = 'ot.theme_pref';

type ThemeCtx = {
  pref: ThemePref;
  name: ThemeName;
  colors: Palette;
  setPref: (p: ThemePref) => void;
};

const Ctx = createContext<ThemeCtx | null>(null);

export const isThemePref = (v: unknown): v is ThemePref =>
  v === 'system' || v === 'dark' || v === 'light';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>('system');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((v) => {
      if (isThemePref(v)) setPrefState(v);
    });
  }, []);

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    AsyncStorage.setItem(STORAGE_KEY, p).catch(() => {});
  }, []);

  const value = useMemo<ThemeCtx>(() => {
    const name: ThemeName = pref === 'system' ? (system === 'light' ? 'light' : 'dark') : pref;
    return { pref, name, colors: palettes[name], setPref };
  }, [pref, system, setPref]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTheme must be used inside <ThemeProvider>');
  return v;
}
