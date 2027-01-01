import * as React from 'react';

export type ThemeMode = 'dark' | 'light';
export type ProjectAspect = '16:9' | '9:16' | '1:1';
export type ExportResolution = 720 | 1080;
export type ExportFps = 30 | 60;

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
  defaultAspect: ProjectAspect;
  setDefaultAspect: (value: ProjectAspect) => void;
  defaultResolution: ExportResolution;
  setDefaultResolution: (value: ExportResolution) => void;
  defaultFps: ExportFps;
  setDefaultFps: (value: ExportFps) => void;
  defaultBitrate: number;
  setDefaultBitrate: (value: number) => void;
  defaultIncludeAudio: boolean;
  setDefaultIncludeAudio: (value: boolean) => void;
}

const THEME_KEY = 'kefe-studio:theme';
const MOTION_KEY = 'kefe-studio:reduce-motion';
const AUTO_LYRICS_KEY = 'kefe-studio:auto-lyrics';
const DEFAULT_ASPECT_KEY = 'kefe-studio:default-aspect';
const DEFAULT_RESOLUTION_KEY = 'kefe-studio:default-resolution';
const DEFAULT_FPS_KEY = 'kefe-studio:default-fps';
const DEFAULT_BITRATE_KEY = 'kefe-studio:default-bitrate';
const DEFAULT_AUDIO_KEY = 'kefe-studio:default-include-audio';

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

function readDefaultAspect(): ProjectAspect {
  try { const value = localStorage.getItem(DEFAULT_ASPECT_KEY); if (value === '9:16' || value === '1:1') return value; } catch { /* ignore */ }
  return '16:9';
}
function readDefaultResolution(): ExportResolution {
  try { return localStorage.getItem(DEFAULT_RESOLUTION_KEY) === '720' ? 720 : 1080; } catch { return 1080; }
}
function readDefaultFps(): ExportFps {
  try { return localStorage.getItem(DEFAULT_FPS_KEY) === '60' ? 60 : 30; } catch { return 30; }
}
function readDefaultBitrate(): number {
  try { const value = Number(localStorage.getItem(DEFAULT_BITRATE_KEY)); return [4, 8, 12, 16].includes(value) ? value : 8; } catch { return 8; }
}
function readDefaultAudio(): boolean {
  try { return localStorage.getItem(DEFAULT_AUDIO_KEY) !== 'false'; } catch { return true; }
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
  const [defaultAspect, setDefaultAspectState] = React.useState<ProjectAspect>(readDefaultAspect);
  const [defaultResolution, setDefaultResolutionState] = React.useState<ExportResolution>(readDefaultResolution);
  const [defaultFps, setDefaultFpsState] = React.useState<ExportFps>(readDefaultFps);
  const [defaultBitrate, setDefaultBitrateState] = React.useState<number>(readDefaultBitrate);
  const [defaultIncludeAudio, setDefaultIncludeAudioState] = React.useState<boolean>(readDefaultAudio);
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

  React.useEffect(() => { try { localStorage.setItem(DEFAULT_ASPECT_KEY, defaultAspect); } catch { /* ignore */ } }, [defaultAspect]);
  React.useEffect(() => { try { localStorage.setItem(DEFAULT_RESOLUTION_KEY, String(defaultResolution)); } catch { /* ignore */ } }, [defaultResolution]);
  React.useEffect(() => { try { localStorage.setItem(DEFAULT_FPS_KEY, String(defaultFps)); } catch { /* ignore */ } }, [defaultFps]);
  React.useEffect(() => { try { localStorage.setItem(DEFAULT_BITRATE_KEY, String(defaultBitrate)); } catch { /* ignore */ } }, [defaultBitrate]);
  React.useEffect(() => { try { localStorage.setItem(DEFAULT_AUDIO_KEY, String(defaultIncludeAudio)); } catch { /* ignore */ } }, [defaultIncludeAudio]);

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
      defaultAspect,
      setDefaultAspect: setDefaultAspectState,
      defaultResolution,
      setDefaultResolution: setDefaultResolutionState,
      defaultFps,
      setDefaultFps: setDefaultFpsState,
      defaultBitrate,
      setDefaultBitrate: setDefaultBitrateState,
      defaultIncludeAudio,
      setDefaultIncludeAudio: setDefaultIncludeAudioState,
    }),
    [theme, reduceMotion, autoLyrics, systemPrefersReducedMotion, defaultAspect, defaultResolution, defaultFps, defaultBitrate, defaultIncludeAudio],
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
