/**
 * Saved type + treatment presets.
 *
 * Presets live in localStorage because they are tiny, user-scoped preferences
 * rather than project data. They are versioned and validated on read.
 */
import type { LayerConfig, TypographySettings } from '@/domain/project';
import { type ThemeMode } from '@/app/preferences';

const KEY = 'kefe-studio:type-presets:v1';

export { type ThemeMode };

export interface TypePreset {
  id: string;
  name: string;
  createdAt: number;
  typography: TypographySettings;
  effectId: string;
  effectConfig: LayerConfig;
  motionId?: string;
  motionConfig?: LayerConfig;
}

interface StoredShape {
  version: 1;
  presets: TypePreset[];
}

function isPreset(value: unknown): value is TypePreset {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.createdAt === 'number' &&
    typeof candidate.typography === 'object' &&
    candidate.typography !== null &&
    typeof candidate.effectId === 'string' &&
    typeof candidate.effectConfig === 'object' &&
    candidate.effectConfig !== null
  );
}

export function loadPresets(): TypePreset[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return [];
    const shape = parsed as StoredShape;
    if (shape.version !== 1 || !Array.isArray(shape.presets)) return [];
    return shape.presets.filter(isPreset);
  } catch {
    return [];
  }
}

function write(presets: TypePreset[]): void {
  const payload: StoredShape = { version: 1, presets };
  try {
    localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    throw new Error('Presets could not be saved because browser storage is unavailable or full.');
  }
}

export function createPreset(input: {
  name: string;
  typography: TypographySettings;
  effectId: string;
  effectConfig: LayerConfig;
  motionId?: string;
  motionConfig?: LayerConfig;
}): TypePreset[] {
  const name = input.name.trim().slice(0, 64);
  if (!name) throw new Error('Give the preset a name.');
  const presets = loadPresets().filter((preset) => preset.name.toLowerCase() !== name.toLowerCase());
  const preset: TypePreset = {
    id: `preset_${Date.now().toString(36)}`,
    name,
    createdAt: Date.now(),
    typography: { ...input.typography },
    effectId: input.effectId,
    effectConfig: { ...input.effectConfig },
    ...(input.motionId ? { motionId: input.motionId } : {}),
    ...(input.motionConfig ? { motionConfig: { ...input.motionConfig } } : {}),
  };
  const next = [preset, ...presets].slice(0, 24);
  write(next);
  return next;
}

export function removePreset(id: string): TypePreset[] {
  const next = loadPresets().filter((preset) => preset.id !== id);
  write(next);
  return next;
}
