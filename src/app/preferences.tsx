import * as React from 'react';

export type ThemeMode = 'dark' | 'light';

interface PreferencesValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  reduceMotion: boolean;
  setReduceMotion: (value: boolean) => void;
  /** Look up synced lyrics from LRCLIB when media is imported. */
  autoLyrics: boolean;
  setAutoLyrics: (value: boolean) => void;
  /** True when the OS asks for reduced motion; the UI honours either source. */
  systemPrefersReducedMotion: boolean;
}

const THEME_KEY = 'kefe-studio:theme';
const MOTION_KEY = 'kefe-studio:reduce-motion';
const AUTO_LYRICS_KEY = 'kefe-studio:auto-lyrics';

const PreferencesContext = React.createContext<PreferencesValue | null>(null);

function readTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    /* ignore */
  }
  return 'dark';
}

function readReduceMotion(): boolean {
  try {
    return localStorage.getItem(MOTION_KEY) === 'true';
  } catch {
    return false;
  }
}

function readAutoLyrics(): boolean {
  try {
    return localStorage.getItem(AUTO_LYRICS_KEY) !== 'false';
  } catch {
    return true;
  }
}

/** Read outside React (the import path is not a component). */
export function autoLyricsEnabled(): boolean {
  return readAutoLyrics();
}

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<ThemeMode>(readTheme);
  const [reduceMotion, setReduceMotionState] = React.useState<boolean>(readReduceMotion);
  const [autoLyrics, setAutoLyricsState] = React.useState<boolean>(readAutoLyrics);
  const [systemPrefersReducedMotion, setSystemPreference] = React.useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a0a0b' : '#f5f5f6');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  React.useEffect(() => {
    document.documentElement.dataset.reduceMotion = String(reduceMotion);
    try {
      localStorage.setItem(MOTION_KEY, String(reduceMotion));
    } catch {
      /* ignore */
    }
  }, [reduceMotion]);

  React.useEffect(() => {
    try {
      localStorage.setItem(AUTO_LYRICS_KEY, String(autoLyrics));
    } catch {
      /* ignore */
    }
  }, [autoLyrics]);

  React.useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const listener = (event: MediaQueryListEvent) => setSystemPreference(event.matches);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
  }, []);

  const value = React.useMemo<PreferencesValue>(
    () => ({
      theme,
      setTheme: setThemeState,
      reduceMotion,
      setReduceMotion: setReduceMotionState,
      autoLyrics,
      setAutoLyrics: setAutoLyricsState,
      systemPrefersReducedMotion,
    }),
    [theme, reduceMotion, autoLyrics, systemPrefersReducedMotion],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesValue {
  const context = React.useContext(PreferencesContext);
  if (!context) throw new Error('usePreferences must be used inside <PreferencesProvider>');
  return context;
}

/** Effective motion preference used by the render engine. */
export function useMotionReduced(): boolean {
  const { reduceMotion, systemPrefersReducedMotion } = usePreferences();
  return reduceMotion || systemPrefersReducedMotion;
}
