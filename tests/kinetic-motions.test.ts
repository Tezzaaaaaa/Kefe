import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MOTION_CONFIG,
  KINETIC_MOTIONS,
  drawKineticMotion,
  getKineticMotion,
} from '@/engine/motions';
import { getLyricEffect, listLyricEffects, registerLyricEffect } from '@/engine/registries';
import { createSilentBands } from '@/engine/contracts';
import { renderScene } from '@/engine/scene';
import { createProjectDocument } from '@/domain/project';
import { migrateProject, type NormaliseContext } from '@/domain/migrations';
import { catalogueDefaults, ensureRenderersRegistered } from '@/features/registry';
import { motionPreviewFrame } from '@/features/libraries/previewFrames';
import { createMockContext } from './helpers/canvas';

ensureRenderersRegistered();

const ctx: NormaliseContext = { ...catalogueDefaults(), now: 1_700_000_000_000 };

registerLyricEffect({
  kind: 'lyric',
  id: 'motion-test-effect',
  name: 'Motion test effect',
  description: '',
  category: 'Test',
  controls: [],
  defaultConfig: {},
  draw: (frame) => {
    frame.ctx.fillStyle = '#abcdef';
    frame.ctx.fillText('lyric', 10, 20);
  },
});

function sourceCanvas(width = 200, height = 100): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function frame(progress: number, elapsed: number, beat = 0) {
  const audio = createSilentBands();
  audio.beat = beat;
  audio.bass = beat * 0.5;
  return { elapsed, progress, audio, reduceMotion: false, config: { ...DEFAULT_MOTION_CONFIG } };
}

describe('kinetic motion catalogue', () => {
  it('distils every former LyricFX treatment into exactly one motion', () => {
    expect(KINETIC_MOTIONS).toHaveLength(73);
    expect(new Set(KINETIC_MOTIONS.map((motion) => motion.id)).size).toBe(KINETIC_MOTIONS.length);
    for (const motion of KINETIC_MOTIONS) {
      expect(motion.name.length).toBeGreaterThan(0);
      expect(motion.description.length).toBeGreaterThan(10);
      // The original renderer stays registered (hidden) for legacy projects.
      const renderer = getLyricEffect(motion.id);
      expect(renderer, motion.id).not.toBeNull();
      expect(renderer?.category).toBe('LyricFX');
      expect(renderer?.hidden).toBe(true);
      expect(getKineticMotion(motion.id)?.id).toBe(motion.id);
    }
  });

  it('keeps LyricFX treatments out of the visible treatment catalogue', () => {
    const visible = listLyricEffects();
    expect(visible.some((effect) => effect.category === 'LyricFX')).toBe(false);
    for (const motion of KINETIC_MOTIONS) {
      expect(visible.map((effect) => effect.id)).not.toContain(motion.id);
    }
  });

  it('returns null for unknown or empty motion ids', () => {
    expect(getKineticMotion(undefined)).toBeNull();
    expect(getKineticMotion('')).toBeNull();
    expect(getKineticMotion('no-such-motion')).toBeNull();
  });
});

describe('drawKineticMotion', () => {
  it('draws the surface back for every motion across the line lifecycle', () => {
    const source = sourceCanvas();
    for (const motion of KINETIC_MOTIONS) {
      for (const progress of [0, 0.25, 0.6, 0.95, 1]) {
        const ctx = createMockContext();
        const drawImage = vi.spyOn(ctx, 'drawImage');
        expect(() =>
          drawKineticMotion(ctx, source, motion, frame(progress, progress * 3, progress > 0.5 ? 0.8 : 0), 200, 100),
        ).not.toThrow();
        expect(drawImage.mock.calls.length, `${motion.id} @ ${progress}`).toBeGreaterThan(0);
        expect(drawImage.mock.calls[0]?.[0]).toBe(source);
      }
    }
  });

  it('plays the surface plainly when motion is reduced or amount is zero', () => {
    const source = sourceCanvas();
    const motion = getKineticMotion('spin')!;
    for (const overrides of [
      { reduceMotion: true, config: { ...DEFAULT_MOTION_CONFIG } },
      { reduceMotion: false, config: { motionSpeed: 1, motionAmount: 0 } },
    ]) {
      const ctx = createMockContext();
      const drawImage = vi.spyOn(ctx, 'drawImage');
      drawKineticMotion(ctx, source, motion, { ...frame(0.1, 0.3), ...overrides }, 200, 100);
      expect(drawImage).toHaveBeenCalledTimes(1);
      expect(drawImage).toHaveBeenCalledWith(source, 0, 0, 200, 100);
    }
  });
});

describe('scene motion compositing', () => {
  function render(motionId: string | undefined) {
    const doc = createProjectDocument({
      id: 'motion-project',
      name: 'Motion',
      effectId: 'motion-test-effect',
      effectConfig: {},
      backgroundId: 'none',
      backgroundConfig: {},
      visualiserId: 'none',
      visualiserConfig: {},
    });
    doc.effect = {
      id: 'motion-test-effect',
      config: {},
      ...(motionId ? { motionId, motionConfig: { ...DEFAULT_MOTION_CONFIG } } : {}),
    };
    const ctx = createMockContext();
    const drawImage = vi.spyOn(ctx, 'drawImage');
    renderScene(ctx, 200, 100, {
      project: doc,
      timeSeconds: 1,
      durationSeconds: 6,
      audio: createSilentBands(),
      fontStack: 'sans-serif',
      video: null,
      reduceMotion: false,
    });
    return drawImage;
  }

  it('renders the treatment to a surface and composites it through the motion', () => {
    const drawImage = render('spin');
    expect(drawImage.mock.calls.length).toBeGreaterThan(0);
    expect(drawImage.mock.calls[0]?.[0]).toBeInstanceOf(HTMLCanvasElement);
  });

  it('plays the treatment directly when no motion is selected', () => {
    expect(render(undefined)).not.toHaveBeenCalled();
  });

  it('ignores unknown motion ids instead of breaking the render', () => {
    expect(() => render('no-such-motion')).not.toThrow();
    expect(render('no-such-motion')).not.toHaveBeenCalled();
  });
});

describe('motion persistence', () => {
  it('preserves a saved motion and its config through migration', () => {
    const document = migrateProject(
      {
        id: 'motion-legacy',
        effect: {
          id: 'brat',
          config: {},
          motionId: 'elastic',
          motionConfig: { motionSpeed: 1.5, motionAmount: 0.5, nested: { bad: true }, list: [1] },
        },
      },
      ctx,
    );
    expect(document.effect.motionId).toBe('elastic');
    expect(document.effect.motionConfig).toEqual({ motionSpeed: 1.5, motionAmount: 0.5 });
  });

  it('drops empty motion ids and tolerates projects saved before motions existed', () => {
    expect(migrateProject({ effect: { motionId: '   ' } }, ctx).effect.motionId).toBeUndefined();
    expect(migrateProject({ effect: { motionId: 42 } }, ctx).effect.motionId).toBeUndefined();
    expect(migrateProject({}, ctx).effect.motionId).toBeUndefined();
    expect(migrateProject({}, ctx).effect.motionConfig).toBeUndefined();
  });

  it('keeps rendering a legacy LyricFX treatment chosen as the effect itself', () => {
    const document = migrateProject({ id: 'legacy-spin', effect: { id: 'spin', config: {} } }, ctx);
    expect(document.effect.id).toBe('spin');
    const ctx2 = createMockContext();
    expect(() =>
      renderScene(ctx2, 320, 180, {
        project: document,
        timeSeconds: 1,
        durationSeconds: 6,
        audio: createSilentBands(),
        fontStack: 'sans-serif',
        video: null,
        reduceMotion: false,
      }),
    ).not.toThrow();
  });
});

describe('motion previews', () => {
  it('previews a motion over the current treatment frame', () => {
    const renderer = getLyricEffect('brat');
    expect(renderer).not.toBeNull();
    for (const id of ['spin', 'iris', 'elastic', 'karaoke-apple-sing']) {
      const motion = getKineticMotion(id);
      expect(motion).not.toBeNull();
      const ctx = createMockContext();
      const drawImage = vi.spyOn(ctx, 'drawImage');
      const preview = motionPreviewFrame(renderer!, motion!);
      expect(() => preview(ctx, 320, 180, 0.8)).not.toThrow();
      expect(drawImage.mock.calls.length).toBeGreaterThan(0);
    }
  });
});
