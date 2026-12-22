import { describe, expect, it } from 'vitest';
import { listVisualisers } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { SILENT_BANDS, type FrameBase } from '@/engine/contracts';
import { defaultTypography } from '@/domain/project';
import { createMockContext } from './helpers/canvas';

ensureRenderersRegistered();

const HOURGLASS_IDS = [
  'hourglass-bloom',
  'bloom-veins',
  'particle-veins',
  'moire-disc',
  'dot-ribbon',
] as const;

function frameFor(id: string): FrameBase {
  const visualiser = listVisualisers().find((entry) => entry.id === id);
  return {
    ctx: createMockContext(),
    width: 640,
    height: 360,
    time: 2.5,
    duration: 12,
    audio: {
      ...SILENT_BANDS,
      level: 0.4,
      bass: 0.55,
      mid: 0.3,
      treble: 0.2,
      spectrum: new Array<number>(32).fill(0.4),
      wave: new Array<number>(128).fill(0.5),
    },
    config: { ...(visualiser?.defaultConfig ?? {}) },
    typography: defaultTypography(),
    fontStack: 'Inter, sans-serif',
    video: null,
    reduceMotion: false,
  };
}

describe('hourglass bloom reference', () => {
  it('registers all five visual modes from the reference', () => {
    const visualisers = listVisualisers();
    for (const id of HOURGLASS_IDS) {
      const visualiser = visualisers.find((entry) => entry.id === id);
      expect(visualiser, `${id} is missing`).toBeTruthy();
      expect(visualiser!.kind).toBe('visualiser');
      expect(visualiser!.description.length).toBeGreaterThan(30);
      expect(visualiser!.controls.length).toBeGreaterThan(2);
      expect(visualiser!.defaultConfig.speed).toBeTypeOf('number');
    }
    expect(new Set(visualisers.map((visualiser) => visualiser.id)).size).toBe(visualisers.length);
  });

  it('keeps the reference palettes and shape controls on the bloom', () => {
    const bloom = listVisualisers().find((entry) => entry.id === 'hourglass-bloom')!;
    const palette = bloom.controls.find((control) => control.key === 'palette');
    expect(palette?.type).toBe('select');
    expect(palette?.options?.map((option) => option.value)).toEqual([
      'Neon bloom',
      'Ice',
      'Ember',
      'Monochrome',
    ]);
    expect(bloom.defaultConfig.palette).toBe('Neon bloom');
    expect(bloom.controls.map((control) => control.key)).toEqual(
      expect.arrayContaining(['width', 'glow', 'curl', 'detail', 'bands', 'flow', 'hue', 'punch']),
    );
    expect(bloom.category).toBe('Gradients');
  });

  it('draws every mode through the studio frame contract without throwing', () => {
    for (const id of HOURGLASS_IDS) {
      const visualiser = listVisualisers().find((entry) => entry.id === id)!;
      const frame = frameFor(id);
      expect(() => visualiser.draw(frame), id).not.toThrow();
      // Canvas modes must write through the frame's context; shader modes fall
      // back cleanly when WebGL is unavailable in jsdom.
      expect(() => visualiser.draw({ ...frame, reduceMotion: true }), `${id} reduced motion`).not.toThrow();
    }
  });

  it('gives the canvas modes their reference controls', () => {
    const veins = listVisualisers().find((entry) => entry.id === 'particle-veins')!;
    expect(veins.controls.map((control) => control.key)).toEqual(
      expect.arrayContaining(['particles', 'dotSize', 'flow', 'pull', 'mirror', 'frame']),
    );
    expect(veins.category).toBe('Particles');

    const ribbon = listVisualisers().find((entry) => entry.id === 'dot-ribbon')!;
    expect(ribbon.controls.map((control) => control.key)).toEqual(
      expect.arrayContaining(['columns', 'twists', 'amplitude', 'dotSize']),
    );
    expect(ribbon.category).toBe('Particles');

    const moire = listVisualisers().find((entry) => entry.id === 'moire-disc')!;
    expect(moire.controls.map((control) => control.key)).toEqual(
      expect.arrayContaining(['density', 'spread', 'hue']),
    );
  });
});
