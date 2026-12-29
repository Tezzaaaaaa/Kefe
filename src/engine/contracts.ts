/**
 * Stable contracts between the render engine and feature modules.
 *
 * The engine never imports a concrete effect, background or visualiser. Feature
 * modules register renderers that satisfy these interfaces, which keeps the
 * render loop independent of the content catalogue.
 */
import type { LayerConfig, TypographySettings } from '@/domain/project';

export interface AudioBands {
  /** 0..1 overall loudness. */
  level: number;
  bass: number;
  mid: number;
  treble: number;
  /** Pulses to 1 on a detected onset, decays quickly. */
  beat: number;
  /** 32 log-spaced frequency magnitudes, 0..1. */
  spectrum: number[];
  /** 128 downsampled time-domain samples, 0..1 (0.5 = silence). */
  wave: number[];
}

export function createSilentBands(): AudioBands {
  return {
    level: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    beat: 0,
    spectrum: new Array<number>(32).fill(0),
    wave: new Array<number>(128).fill(0.5),
  };
}

/** Immutable quiet baseline for renderers that run without a clock. */
export const SILENT_BANDS: AudioBands = createSilentBands();

export interface ControlOption {
  value: string;
  label: string;
}

export interface ControlDefinition {
  key: string;
  label: string;
  type: 'slider' | 'switch' | 'select' | 'color' | 'text';
  default: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  /** Display formatter for slider values read back in the inspector. */
  format?: (value: number) => string;
  options?: ControlOption[];
  hint?: string;
  /** Groups controls within the inspector. */
  group?: string;
}

export interface FrameBase {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** Composition time in seconds. */
  time: number;
  duration: number;
  audio: AudioBands;
  config: LayerConfig;
  typography: TypographySettings;
  /** Resolved CSS font stack for the current typography family. */
  fontStack: string;
  /** Video element for project-media backgrounds, when available. */
  video: HTMLVideoElement | null;
  /** When true, renderers should avoid gratuitous motion. */
  reduceMotion: boolean;
}

/** One lyric line that has already been sung, as a treatment may need it. */
export interface LyricHistoryLine {
  text: string;
  startMs: number;
  endMs: number;
}

export interface LyricView {
  text: string;
  previousText: string;
  nextText: string;
  /**
   * Timed text of the lines before the active one, oldest first, capped at a
   * short window. Treatments that accumulate notes across lines read this;
   * frames built by hand may leave it out.
   */
  history?: LyricHistoryLine[];
  /** Nearby lyric rows for scroll-stack treatments (nearest first). */
  previousLines?: string[];
  nextLines?: string[];
  /** Per-word progress (0..1), populated only when source timing exists. */
  wordProgress?: number[];
  /** Elapsed playback time for each timed word, in milliseconds. */
  wordElapsedMs?: number[];
  /** Duration of each timed word, in milliseconds. */
  wordDurationMs?: number[];
  /** Exact text segments paired with wordProgress, including source spacing. */
  wordTexts?: string[];
  /** End of the previous vocal, used to match the line-handoff spring. */
  previousEndMs?: number;
  /** End of this vocal, distinct from the next row's start when timed. */
  lineEndMs?: number;
  /** Start of the following row, when one exists. */
  nextStartMs?: number;
  /** Index of the active line, or -1 before the first line. */
  index: number;
  /** Progress through the active line, 0..1. */
  progress: number;
  startMs: number;
  endMs: number;
  hasLyrics: boolean;
  /** True when playback is before the first timed line. */
  upcoming: boolean;
}

export interface LyricFrame extends FrameBase {
  line: LyricView;
}

export interface LyricRenderer {
  kind: 'lyric';
  /** Kept registered for old projects but omitted from the catalogue. */
  hidden?: boolean;
  id: string;
  name: string;
  description: string;
  category: string;
  controls: ControlDefinition[];
  defaultConfig: LayerConfig;
  /** Loop length used by catalogue previews, in seconds. */
  previewCycle?: number;
  /** This treatment includes its own song title opening before the lyrics. */
  openingCard?: boolean;
  /**
   * True when the treatment highlights individual words or syllables and so
   * needs the whole active line. The scene then leaves the words-on-screen
   * window alone instead of slicing the line before it reaches the renderer.
   */
  wordSync?: boolean;
  /**
   * Font stack this renderer forces instead of the project stack. Canvas
   * drawing never triggers a webfont fetch on its own, so callers warm it
   * through `ensureStackLoaded` before the first frame.
   */
  fontStack?: string;
  draw: (frame: LyricFrame) => void;
}

export interface BackgroundRenderer {
  kind: 'background';
  id: string;
  name: string;
  description: string;
  category: string;
  controls: ControlDefinition[];
  defaultConfig: LayerConfig;
  draw: (frame: FrameBase) => void;
}

export interface VisualiserRenderer {
  kind: 'visualiser';
  /** Kept registered for old projects but omitted from the catalogue. */
  hidden?: boolean;
  id: string;
  name: string;
  description: string;
  category: string;
  controls: ControlDefinition[];
  defaultConfig: LayerConfig;
  draw: (frame: FrameBase) => void;
}

/** Build a config object from control defaults, allowing overrides. */
export function configFromControls(
  controls: ControlDefinition[],
  overrides: LayerConfig = {},
): LayerConfig {
  const config: LayerConfig = {};
  for (const control of controls) config[control.key] = control.default;
  return { ...config, ...overrides };
}

export function readNumber(config: LayerConfig, key: string, fallback: number): number {
  const value = config[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function readString(config: LayerConfig, key: string, fallback: string): string {
  const value = config[key];
  return typeof value === 'string' ? value : fallback;
}

export function readBoolean(config: LayerConfig, key: string, fallback: boolean): boolean {
  const value = config[key];
  return typeof value === 'boolean' ? value : fallback;
}
