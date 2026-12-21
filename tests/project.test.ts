import { describe, expect, it } from 'vitest';
import {
  PROJECT_SCHEMA_VERSION,
  createProjectDocument,
  defaultTypography,
  firstLyricLine,
  outputDimensions,
  projectDurationSeconds,
} from '@/domain/project';
import { catalogueDefaults } from '@/features/registry';

const defaults = catalogueDefaults();

describe('project document', () => {
  it('creates a valid blank document', () => {
    const doc = createProjectDocument({
      id: 'p1',
      name: 'Blank',
      now: 1000,
      effectId: defaults.effectId,
      effectConfig: defaults.effectConfig,
      backgroundId: defaults.backgroundId,
      backgroundConfig: defaults.backgroundConfig,
      visualiserId: defaults.visualiserId,
      visualiserConfig: defaults.visualiserConfig,
    });
    expect(doc.schemaVersion).toBe(PROJECT_SCHEMA_VERSION);
    expect(doc.createdAt).toBe(1000);
    expect(doc.updatedAt).toBe(1000);
    expect(doc.media).toBeNull();
    expect(doc.lyrics.lines).toEqual([]);
    expect(doc.visualiser.enabled).toBe(true);
    expect(doc.visualiser.id).toBe(defaults.visualiserId);
    expect(projectDurationSeconds(doc)).toBe(0);
    expect(firstLyricLine(doc)).toBeNull();
  });

  it('does not share config objects between documents', () => {
    const a = createProjectDocument({
      id: 'a',
      name: 'A',
      effectId: defaults.effectId,
      effectConfig: defaults.effectConfig,
      backgroundId: defaults.backgroundId,
      backgroundConfig: defaults.backgroundConfig,
      visualiserId: defaults.visualiserId,
      visualiserConfig: defaults.visualiserConfig,
    });
    const b = createProjectDocument({
      id: 'b',
      name: 'B',
      effectId: defaults.effectId,
      effectConfig: defaults.effectConfig,
      backgroundId: defaults.backgroundId,
      backgroundConfig: defaults.backgroundConfig,
      visualiserId: defaults.visualiserId,
      visualiserConfig: defaults.visualiserConfig,
    });
    a.effect.config.mutated = true;
    expect(b.effect.config.mutated).toBeUndefined();
    a.lyrics.lines.push({ id: 'x', text: 'x', startMs: 0 });
    expect(b.lyrics.lines).toHaveLength(0);
  });

  it('provides sensible typography defaults', () => {
    const typography = defaultTypography();
    expect(typography.sizePct).toBeGreaterThan(2);
    expect(typography.sizePct).toBeLessThan(15);
    expect(typography.color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(typography.align).toBe('center');
  });
});

describe('outputDimensions', () => {
  it('matches the aspect ratio at the requested height', () => {
    expect(outputDimensions('16:9', 1080)).toEqual({ width: 1920, height: 1080 });
    expect(outputDimensions('16:9', 720)).toEqual({ width: 1280, height: 720 });
    expect(outputDimensions('9:16', 1080)).toEqual({ width: 608, height: 1080 });
    expect(outputDimensions('1:1', 1080)).toEqual({ width: 1080, height: 1080 });
  });

  it('always returns even dimensions for encoders', () => {
    for (const aspect of ['16:9', '9:16', '1:1'] as const) {
      for (const height of [720, 1080]) {
        const dims = outputDimensions(aspect, height);
        expect(dims.width % 2).toBe(0);
        expect(dims.height % 2).toBe(0);
      }
    }
  });
});
