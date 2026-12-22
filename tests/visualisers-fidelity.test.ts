import { describe, expect, it } from 'vitest';
import type { FrameBase } from '@/engine/contracts';
import { SILENT_BANDS } from '@/engine/contracts';
import { IMPORTED_VISUALISERS } from '@/features/visualisers/imported';
import { createMockContext } from './helpers/canvas';

const byId = (id: string) => {
  const scene = IMPORTED_VISUALISERS.find((item) => item.id === id);
  if (!scene) throw new Error(`missing visualiser ${id}`);
  return scene;
};

function frame(config: Record<string, number | string | boolean> = {}): FrameBase {
  return {
    ctx: createMockContext(),
    width: 640,
    height: 360,
    time: 1.25,
    duration: 12,
    audio: SILENT_BANDS,
    config,
    typography: {} as FrameBase['typography'],
    fontStack: 'Inter, sans-serif',
    video: null,
    reduceMotion: false,
  };
}

describe('visualiser fidelity pass', () => {
  it('replaces Green Dust with the Blue Satin preset', () => {
    expect(IMPORTED_VISUALISERS.some((scene) => scene.id === 'green-dust')).toBe(false);
    const satin = byId('blue-satin');
    expect(satin.name).toBe('Blue Satin');
    expect(satin.defaultConfig.look).toBe('satin');
    const looks = satin.controls.find((control) => control.key === 'look');
    expect(looks?.options?.map((option) => option.value)).toEqual(['satin', 'darkglass']);
  });

  it('opens Silk Road on the Lumina palette', () => {
    const road = byId('silk-road');
    expect(road.defaultConfig.palette).toBe('lumina');
    const palette = road.controls.find((control) => control.key === 'palette');
    expect(palette?.default).toBe('lumina');
  });

  it('renders every rebuilt visualiser without WebGL or loaded assets', () => {
    const ids = [
      'liquid-glass',
      'glass-lens',
      'fluid-ink',
      'plasma-eye',
      'plasma-wave',
      'grey-classic',
      'grey-spikes',
      'ring',
      'fractal-glass',
      'halo-drift',
      'ribbon-wave',
      'harplight',
    ];
    for (const id of ids) {
      const scene = byId(id);
      expect(typeof scene.draw).toBe('function');
      expect(() => scene.draw(frame({}))).not.toThrow();
    }
  });

  it('exposes the reference Fluid Ink palette and mode presets', () => {
    const ink = byId('fluid-ink');
    const style = ink.controls.find((control) => control.key === 'style');
    expect(style?.options?.map((option) => option.value)).toEqual([
      'ink-bloom',
      'vortex',
      'marbling',
      'liquid-chrome',
      'deep-ocean',
      'kaleidoscope',
    ]);
    expect(ink.controls.find((control) => control.key === 'palette')?.options?.length).toBe(7);
  });
});
