/**
 * Project schema migrations and defensive normalisation.
 *
 * Persisted data is user data: it must never crash the app and must never be
 * silently discarded. `migrateProject` upgrades any older document it
 * understands, and fills missing fields with defaults. Unknown fields survive
 * only where the current schema declares them.
 */
import {
  ASPECT_RATIOS,
  PROJECT_SCHEMA_VERSION,
  defaultExportSettings,
  defaultTypography,
  type AspectRatio,
  type LayerConfig,
  type LyricLine,
  type ProjectDocument,
} from './project';
import { createId } from '@/lib/id';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function str(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return typeof value === 'string' && (options as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function config(value: unknown): LayerConfig {
  if (!isRecord(value)) return {};
  const result: LayerConfig = {};
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw === 'number' && Number.isFinite(raw)) result[key] = raw;
    else if (typeof raw === 'string' || typeof raw === 'boolean') result[key] = raw;
  }
  return result;
}

export interface NormaliseContext {
  /** Fallback ids/configs from the live registries. */
  effectId: string;
  effectConfig: LayerConfig;
  backgroundId: string;
  backgroundConfig: LayerConfig;
  visualiserId: string;
  visualiserConfig: LayerConfig;
  now?: number;
}

function normaliseLines(value: unknown): LyricLine[] {
  if (!Array.isArray(value)) return [];
  const lines: LyricLine[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const text = str(raw.text, '');
    const startMs = Math.max(0, num(raw.startMs, 0));
    if (text.trim().length === 0) continue;
    const words = Array.isArray(raw.words)
      ? raw.words.flatMap((entry) => {
          if (!isRecord(entry)) return [];
          const wordText = str(entry.text, '');
          const wordStartMs = Math.max(0, num(entry.startMs, startMs));
          const wordEndMs = Math.max(wordStartMs + 1, num(entry.endMs, wordStartMs + 1));
          return wordText ? [{ text: wordText, startMs: wordStartMs, endMs: wordEndMs }] : [];
        })
      : [];
    lines.push({
      id: str(raw.id, createId('line')),
      text,
      startMs,
      ...(words.length ? { words } : {}),
    });
  }
  return lines.sort((a, b) => a.startMs - b.startMs);
}

/**
 * Coerce an arbitrary persisted value into a valid ProjectDocument.
 * Throws only when the value is not an object at all.
 */
export function migrateProject(raw: unknown, ctx: NormaliseContext): ProjectDocument {
  if (!isRecord(raw)) throw new Error('Project record is not an object');
  const now = ctx.now ?? Date.now();
  const version = raw.schemaVersion === undefined ? 1 : num(raw.schemaVersion, Number.NaN);
  if (!Number.isFinite(version)) {
    throw new Error('Project record has an invalid schema version');
  }
  if (version > PROJECT_SCHEMA_VERSION) {
    throw new Error(
      `This project was saved by a newer version of Kefe Studio (schema ${version}). Open it with that version.`,
    );
  }

  const typographyRaw = isRecord(raw.typography) ? raw.typography : {};
  const lyricsRaw = isRecord(raw.lyrics) ? raw.lyrics : {};
  const effectRaw = isRecord(raw.effect) ? raw.effect : {};
  const backgroundRaw = isRecord(raw.background) ? raw.background : {};
  const visualiserRaw = isRecord(raw.visualiser) ? raw.visualiser : {};
  const mediaRaw = isRecord(raw.media) ? raw.media : null;
  const exportRaw = isRecord(raw.export) ? raw.export : {};

  const aspect = oneOf<AspectRatio>(raw.aspect, ASPECT_RATIOS, '16:9');
  const base = defaultTypography();

  const document: ProjectDocument = {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: str(raw.id, createId('project')),
    name: str(raw.name, 'Untitled project').slice(0, 120),
    createdAt: num(raw.createdAt, now),
    updatedAt: num(raw.updatedAt, now),
    aspect,
    media: mediaRaw
      ? {
          assetId: str(mediaRaw.assetId, ''),
          kind: oneOf(mediaRaw.kind, ['audio', 'video'] as const, 'audio'),
          name: str(mediaRaw.name, 'Imported media'),
          mimeType: str(mediaRaw.mimeType, 'application/octet-stream'),
          sizeBytes: Math.max(0, num(mediaRaw.sizeBytes, 0)),
          durationSeconds: Math.max(0, num(mediaRaw.durationSeconds, 0)),
          sampleRate: num(mediaRaw.sampleRate, 0) || undefined,
          channels: num(mediaRaw.channels, 0) || undefined,
          videoHasAudio: bool(mediaRaw.videoHasAudio, false),
          importedAt: num(mediaRaw.importedAt, now),
        }
      : null,
    lyrics: {
      lines: normaliseLines(lyricsRaw.lines),
      offsetMs: num(lyricsRaw.offsetMs, 0),
    },
    effect: {
      id: str(effectRaw.id, ctx.effectId),
      config: { ...ctx.effectConfig, ...config(effectRaw.config) },
      // Kinetic motion is optional and inert when unknown: keep any non-empty
      // id (the scene ignores ids with no motion definition) plus its config.
      ...(typeof effectRaw.motionId === 'string' && effectRaw.motionId.trim().length > 0
        ? { motionId: effectRaw.motionId }
        : {}),
      ...(isRecord(effectRaw.motionConfig) ? { motionConfig: config(effectRaw.motionConfig) } : {}),
    },
    typography: {
      familyId: str(typographyRaw.familyId, base.familyId),
      weight: num(typographyRaw.weight, base.weight),
      sizePct: num(typographyRaw.sizePct, base.sizePct),
      lineHeight: num(typographyRaw.lineHeight, base.lineHeight),
      tracking: num(typographyRaw.tracking, base.tracking),
      align: oneOf(typographyRaw.align, ['left', 'center', 'right'] as const, base.align),
      casing: oneOf(typographyRaw.casing, ['none', 'upper', 'lower', 'title'] as const, base.casing),
      color: str(typographyRaw.color, base.color),
      accentColor: str(typographyRaw.accentColor, base.accentColor),
      position: oneOf(typographyRaw.position, ['upper', 'center', 'lower'] as const, base.position),
      shadow: bool(typographyRaw.shadow, base.shadow),
    },
    background: {
      id: str(backgroundRaw.id, ctx.backgroundId),
      config: { ...ctx.backgroundConfig, ...config(backgroundRaw.config) },
    },
    visualiser: {
      enabled: bool(visualiserRaw.enabled, true),
      id: str(visualiserRaw.id, ctx.visualiserId),
      config: { ...ctx.visualiserConfig, ...config(visualiserRaw.config) },
    },
    export: {
      resolution: num(exportRaw.resolution, 1080) >= 1080 ? 1080 : 720,
      fps: num(exportRaw.fps, 30) >= 60 ? 60 : 30,
      bitrateMbps: Math.min(40, Math.max(1, num(exportRaw.bitrateMbps, defaultExportSettings().bitrateMbps))),
      includeAudio: bool(exportRaw.includeAudio, true),
    },
  };

  return document;
}
