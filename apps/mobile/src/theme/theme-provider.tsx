import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { DEFAULT_THEME, isAccentId, themes, type AccentId, type Palette, type ThemeName } from '@/theme/tokens';

const ACCENT_KEY = 'ot.accent';

type ThemeCtx = {
  name: ThemeName;
  colors: Palette;
  /** Selected Catppuccin flavour id. */
  accent: AccentId;
  setAccent: (a: AccentId) => void;
};

const Ctx = createContext<ThemeCtx | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [accent, setAccentState] = useState<AccentId>(DEFAULT_THEME);

  useEffect(() => {
    AsyncStorage.getItem(ACCENT_KEY).then((v) => {
      if (isAccentId(v)) setAccentState(v);
    });
  }, []);

  const setAccent = useCallback((a: AccentId) => {
    setAccentState(a);
    AsyncStorage.setItem(ACCENT_KEY, a).catch(() => {});
  }, []);

  const value = useMemo<ThemeCtx>(() => {
    const t = themes[accent];
    return { name: t.name, colors: t.palette, accent, setAccent };
  }, [accent, setAccent]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTheme must be used inside <ThemeProvider>');
  return v;
}
