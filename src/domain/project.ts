/**
 * Kefe Studio project document.
 *
 * This module is the single source of truth for the persisted shape. It is
 * pure (no DOM, no storage) so it can be unit-tested and reused by future
 * integrations. Persisted documents always carry a `schemaVersion`; see
 * `migrations.ts` for the upgrade path.
 */

export const PROJECT_SCHEMA_VERSION = 3;

export const ASPECT_RATIOS = ['16:9', '9:16', '1:1'] as const;
export type AspectRatio = (typeof ASPECT_RATIOS)[number];

export type MediaKind = 'audio' | 'video';

export type ConfigValue = number | string | boolean;
export type LayerConfig = Record<string, ConfigValue>;

export interface MediaReference {
  /** Identifier of the blob stored in the asset store. */
  assetId: string;
  kind: MediaKind;
  name: string;
  mimeType: string;
  sizeBytes: number;
  durationSeconds: number;
  sampleRate?: number;
  channels?: number;
  /** True when the source is a video that also contains an audio stream. */
  videoHasAudio?: boolean;
  importedAt: number;
}

export interface LyricWord {
  text: string;
  /** Word/syllable start time in milliseconds relative to the composition. */
  startMs: number;
  /** Word/syllable end time in milliseconds relative to the composition. */
  endMs: number;
}

export interface LyricLine {
  id: string;
  text: string;
  /** Start time in milliseconds relative to the start of the composition. */
  startMs: number;
  /** Optional word/syllable timing from enhanced LRC or another word-synced source. */
  words?: LyricWord[];
}

export interface TypographySettings {
  familyId: string;
  weight: number;
  /** Type size as a percentage of the stage height. */
  sizePct: number;
  /** Multiplier applied to the type size. */
  lineHeight: number;
  /** Letter spacing in em. */
  tracking: number;
  align: 'left' | 'center' | 'right';
  casing: 'none' | 'upper' | 'lower' | 'title';
  color: string;
  accentColor: string;
  position: 'upper' | 'center' | 'lower';
  shadow: boolean;
}

export interface LyricEffectSettings {
  id: string;
  config: LayerConfig;
}

export interface BackgroundSettings {
  id: string;
  config: LayerConfig;
}

export interface VisualiserSettings {
  enabled: boolean;
  id: string;
  config: LayerConfig;
}

export interface ExportSettings {
  /** Output height in pixels. Width follows from the project aspect ratio. */
  resolution: 720 | 1080;
  fps: 30 | 60;
  /** Target video bitrate in megabits per second. */
  bitrateMbps: number;
  includeAudio: boolean;
}

export interface LyricsDocument {
  lines: LyricLine[];
  /** Global timing offset in milliseconds, applied on top of line starts. */
  offsetMs: number;
}

export interface SongIntroSettings {
  enabled: boolean;
  styleId: string;
  title: string;
  artist: string;
  durationSeconds: number;
}

export interface ProjectDocument {
  schemaVersion: number;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  aspect: AspectRatio;
  media: MediaReference | null;
  intro: SongIntroSettings;
  lyrics: LyricsDocument;
  effect: LyricEffectSettings;
  typography: TypographySettings;
  background: BackgroundSettings;
  visualiser: VisualiserSettings;
  export: ExportSettings;
}

/** The fields a user can edit. System fields are owned by the repository. */
export type ProjectPatch = Partial<
  Omit<ProjectDocument, 'id' | 'schemaVersion' | 'createdAt'>
>;

export const STAGE_DIMENSIONS: Record<AspectRatio, { width: number; height: number }> = {
  '16:9': { width: 1920, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
};

/** Output pixel dimensions for a project at its configured export resolution. */
export function outputDimensions(aspect: AspectRatio, height: number): { width: number; height: number } {
  const base = STAGE_DIMENSIONS[aspect];
  const width = Math.round((base.width / base.height) * height);
  // Video encoders expect even dimensions for most codecs.
  return { width: even(width), height: even(height) };
}

function even(value: number): number {
  return value % 2 === 0 ? value : value + 1;
}

export function defaultExportSettings(): ExportSettings {
  return { resolution: 1080, fps: 30, bitrateMbps: 8, includeAudio: true };
}

export function defaultTypography(): TypographySettings {
  return {
    familyId: 'inter',
    weight: 600,
    sizePct: 6.4,
    lineHeight: 1.12,
    tracking: -0.015,
    align: 'center',
    casing: 'none',
    color: '#f5f5f4',
    accentColor: '#e5484d',
    position: 'center',
    shadow: false,
  };
}

export function createEmptyLyrics(): LyricsDocument {
  return { lines: [], offsetMs: 0 };
}

/** A blank document used when a project is created. */
export function createProjectDocument(options: {
  id: string;
  name: string;
  now?: number;
  effectId: string;
  effectConfig: LayerConfig;
  backgroundId: string;
  backgroundConfig: LayerConfig;
  visualiserId: string;
  visualiserConfig: LayerConfig;
}): ProjectDocument {
  const now = options.now ?? Date.now();
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: options.id,
    name: options.name,
    createdAt: now,
    updatedAt: now,
    aspect: '16:9',
    media: null,
    intro: { enabled: false, styleId: 'cinematic-noir', title: '', artist: '', durationSeconds: 4 },
    lyrics: createEmptyLyrics(),
    effect: { id: options.effectId, config: { ...options.effectConfig } },
    typography: defaultTypography(),
    background: { id: options.backgroundId, config: { ...options.backgroundConfig } },
    visualiser: { enabled: true, id: options.visualiserId, config: { ...options.visualiserConfig } },
    export: defaultExportSettings(),
  };
}

/** Human summary of the media length; 0 when no media is attached. */
export function projectDurationSeconds(project: ProjectDocument): number {
  return project.media?.durationSeconds ?? 0;
}

export function lyricCount(project: ProjectDocument): number {
  return project.lyrics.lines.length;
}

/** First non-empty lyric line, used for honest type-specimen previews. */
export function firstLyricLine(project: ProjectDocument): string | null {
  const line = project.lyrics.lines.find((candidate) => candidate.text.trim().length > 0);
  return line ? line.text : null;
}
