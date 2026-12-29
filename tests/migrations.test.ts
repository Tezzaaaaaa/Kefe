import { describe, expect, it } from 'vitest';
import { migrateProject, type NormaliseContext } from '@/domain/migrations';
import { PROJECT_SCHEMA_VERSION } from '@/domain/project';
import { catalogueDefaults } from '@/features/registry';

const ctx: NormaliseContext = { ...catalogueDefaults(), now: 1_700_000_000_000 };

describe('migrateProject', () => {
  it('upgrades a legacy document and fills defaults', () => {
    const legacy = {
      id: 'old',
      name: 'Legacy piece',
      createdAt: 1_600_000_000_000,
      updatedAt: 1_600_000_000_100,
      aspect: '9:16',
      lyrics: {
        lines: [
          { text: 'Second', startMs: 5000 },
          { text: 'First', startMs: 1000 },
          { text: '   ', startMs: 2000 },
          { text: 'First again', startMs: 1000 },
        ],
      },
    };

    const document = migrateProject(legacy, ctx);
    expect(document.schemaVersion).toBe(PROJECT_SCHEMA_VERSION);
    expect(document.id).toBe('old');
    expect(document.name).toBe('Legacy piece');
    expect(document.aspect).toBe('9:16');
    expect(document.lyrics.lines.map((line) => line.text)).toEqual(['First', 'First again', 'Second']);
    expect(document.media).toBeNull();
    expect(document.intro).toEqual({ enabled: false, styleId: 'cinematic-noir', title: '', artist: '', durationSeconds: 4 });
    expect(document.typography.familyId).toBeTruthy();
    expect(document.effect.id).toBe(ctx.effectId);
    expect(document.export.resolution).toBe(1080);
    expect(typeof document.visualiser.enabled).toBe('boolean');
  });

  it('is defensive about malformed values', () => {
    const document = migrateProject(
      {
        name: 42,
        aspect: 'panorama',
        lyrics: { lines: 'nope', offsetMs: Number.NaN },
        typography: { sizePct: Number.POSITIVE_INFINITY, align: 'justify' },
        export: { resolution: 9999, fps: 12, bitrateMbps: 500 },
        media: { assetId: 'a', kind: 'hologram', durationSeconds: -4 },
      },
      ctx,
    );
    expect(document.name).toBe('Untitled project');
    expect(document.aspect).toBe('16:9');
    expect(document.lyrics.lines).toEqual([]);
    expect(document.lyrics.offsetMs).toBe(0);
    expect(document.typography.sizePct).toBeGreaterThan(0);
    expect(document.typography.align).toBe('center');
    expect(document.export.resolution).toBe(1080);
    expect(document.export.fps).toBe(30);
    expect(document.export.bitrateMbps).toBe(40);
    expect(document.media?.kind).toBe('audio');
    expect(document.media?.durationSeconds).toBe(0);
  });

  it('preserves valid media metadata', () => {
    const document = migrateProject(
      {
        id: 'media-project',
        media: {
          assetId: 'asset-1',
          kind: 'audio',
          name: 'demo.wav',
          mimeType: 'audio/wav',
          sizeBytes: 2048,
          durationSeconds: 63.5,
          sampleRate: 44100,
          channels: 2,
          importedAt: 123,
        },
      },
      ctx,
    );
    expect(document.media).toMatchObject({
      assetId: 'asset-1',
      kind: 'audio',
      durationSeconds: 63.5,
      sampleRate: 44100,
      channels: 2,
    });
  });

  it('normalises song intro settings and bounds the opening duration', () => {
    const document = migrateProject(
      { intro: { enabled: true, styleId: 'neon-electric', title: 'Midnight City', artist: 'M83', durationSeconds: 30 } },
      ctx,
    );
    expect(document.intro).toEqual({
      enabled: true,
      styleId: 'neon-electric',
      title: 'Midnight City',
      artist: 'M83',
      durationSeconds: 8,
    });
  });

  it('merges known effect config values only', () => {
    const document = migrateProject(
      { effect: { id: 'missing-effect', config: { karaoke: false, bogus: { nested: true } } } },
      ctx,
    );
    expect(document.effect.id).toBe('missing-effect');
    expect(document.effect.config.karaoke).toBe(false);
    expect(document.effect.config.bogus).toBeUndefined();
  });

  it('refuses documents from a newer schema', () => {
    expect(() => migrateProject({ schemaVersion: PROJECT_SCHEMA_VERSION + 1 }, ctx)).toThrow(/newer version/i);
  });

  it('rejects a corrupt schema marker instead of inventing a project', () => {
    expect(() => migrateProject({ id: 'x', schemaVersion: 'banana' }, ctx)).toThrow(/invalid schema version/i);
    expect(() => migrateProject({ id: 'x', schemaVersion: Number.NaN }, ctx)).toThrow(/invalid schema version/i);
    // A missing marker means a legacy document and is still migrated.
    expect(migrateProject({ id: 'legacy' }, ctx).schemaVersion).toBe(PROJECT_SCHEMA_VERSION);
  });

  it('rejects non-object input', () => {
    expect(() => migrateProject('not a project', ctx)).toThrow();
    expect(() => migrateProject(null, ctx)).toThrow();
  });
});
