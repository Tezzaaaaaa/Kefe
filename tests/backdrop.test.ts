import { describe, expect, it, vi } from 'vitest';
import { colourAlpha, overVisualiser } from '@/engine/backdrop';
import { renderScene } from '@/engine/scene';
import { registerLyricEffect, registerVisualiser } from '@/engine/registries';
import { createProjectDocument } from '@/domain/project';
import { createSilentBands } from '@/engine/contracts';
import { createMockContext } from './helpers/canvas';

function project(effectId: string, visualiserId: string) {
  const doc = createProjectDocument({
    id: 'p',
    name: 'p',
    effectId,
    effectConfig: {},
    backgroundId: 'none',
    backgroundConfig: {},
    visualiserId,
    visualiserConfig: {},
  });
  doc.effect = { id: effectId, config: {} };
  doc.visualiser = { enabled: true, id: visualiserId, config: {} };
  return doc;
}

function render(effectId: string, visualiserId: string) {
  const ctx = createMockContext();
  const fills: string[] = [];
  const fillRect = vi.spyOn(ctx, 'fillRect').mockImplementation(() => {
    fills.push(String(ctx.fillStyle));
  });
  const fillText = vi.spyOn(ctx, 'fillText');
  renderScene(ctx, 200, 100, {
    project: project(effectId, visualiserId),
    timeSeconds: 1,
    durationSeconds: 6,
    audio: createSilentBands(),
    fontStack: 'sans-serif',
    video: null,
    reduceMotion: false,
  });
  return { fillRect, fillText, fills };
}

describe('colourAlpha', () => {
  it('reads solid, hex and functional colour alphas', () => {
    expect(colourAlpha('#8ace00')).toBe(1);
    expect(colourAlpha('#00000000')).toBe(0);
    expect(colourAlpha('#00000080')).toBeCloseTo(128 / 255, 3);
    expect(colourAlpha('rgba(0, 0, 0, 0.25)')).toBeCloseTo(0.25, 3);
    expect(colourAlpha('rgb(10, 10, 10)')).toBe(1);
    expect(colourAlpha('transparent')).toBe(0);
  });
});

describe('overVisualiser', () => {
  it('drops opaque full-frame stages but keeps translucent veils and partial fills', () => {
    const ctx = createMockContext();
    const fillRect = vi.spyOn(ctx, 'fillRect');
    const overlay = overVisualiser(ctx, 200, 100);

    overlay.fillStyle = '#8ace00';
    overlay.fillRect(0, 0, 200, 100);
    overlay.fillStyle = 'rgba(0,0,0,0.25)';
    overlay.fillRect(0, 0, 200, 100);
    overlay.fillStyle = '#ff0000';
    overlay.fillRect(20, 10, 40, 40);

    expect(fillRect).toHaveBeenCalledTimes(2);
    expect(fillRect).toHaveBeenNthCalledWith(1, 0, 0, 200, 100);
    expect(fillRect).toHaveBeenNthCalledWith(2, 20, 10, 40, 40);
  });

  it('drops poster gradients while keeping vignettes', () => {
    const ctx = createMockContext();
    const fillRect = vi.spyOn(ctx, 'fillRect');
    const overlay = overVisualiser(ctx, 200, 100);

    const poster = overlay.createLinearGradient(0, 0, 200, 100);
    poster.addColorStop(0, '#241b17');
    poster.addColorStop(1, '#050505');
    overlay.fillStyle = poster;
    overlay.fillRect(0, 0, 200, 100);

    const vignette = overlay.createRadialGradient(100, 50, 10, 100, 50, 120);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.52)');
    overlay.fillStyle = vignette;
    overlay.fillRect(0, 0, 200, 100);

    expect(fillRect).toHaveBeenCalledTimes(1);
  });

  it('does not erase the layers beneath with a full-frame clear', () => {
    const ctx = createMockContext();
    const clearRect = vi.spyOn(ctx, 'clearRect');
    const overlay = overVisualiser(ctx, 200, 100);
    overlay.clearRect(0, 0, 200, 100);
    overlay.clearRect(0, 0, 10, 10);
    expect(clearRect).toHaveBeenCalledTimes(1);
  });
});

describe('renderScene layering', () => {
  const log: string[] = [];
  registerVisualiser({ kind: 'visualiser', id: 'test-layer-vis', name: 'Test', description: '', category: 'Test', controls: [], defaultConfig: {}, draw: () => { log.push('visualiser'); } });
  registerLyricEffect({
    kind: 'lyric',
    id: 'test-layer-effect',
    name: 'Test',
    description: '',
    category: 'Test',
    controls: [],
    defaultConfig: {},
    draw: (frame) => {
      log.push('effect');
      frame.ctx.fillStyle = '#101010';
      frame.ctx.fillRect(0, 0, frame.width, frame.height);
      frame.ctx.fillStyle = 'rgba(0,0,0,0.2)';
      frame.ctx.fillRect(0, 0, frame.width, frame.height);
      frame.ctx.fillText('lyric', 10, 20);
    },
  });

  it('paints the visualiser first, then the treatment without its opaque stage', () => {
    const { fillText, fills } = render('test-layer-effect', 'test-layer-vis');
    expect(log).toEqual(['visualiser', 'effect']);
    expect(fills).toContain('rgba(0,0,0,0.2)');
    expect(fills).not.toContain('#101010');
    expect(fillText).toHaveBeenCalledWith('lyric', 10, 20);
  });

  it('keeps the treatment stage when no visualiser is enabled', () => {
    const ctx = createMockContext();
    const fills: string[] = [];
    vi.spyOn(ctx, 'fillRect').mockImplementation(() => {
      fills.push(String(ctx.fillStyle));
    });
    const doc = project('test-layer-effect', 'test-layer-vis');
    doc.visualiser = { ...doc.visualiser, enabled: false };
    renderScene(ctx, 200, 100, {
      project: doc,
      timeSeconds: 1,
      durationSeconds: 6,
      audio: createSilentBands(),
      fontStack: 'sans-serif',
      video: null,
      reduceMotion: false,
    });
    expect(fills).toContain('#101010');
    expect(fills).toContain('rgba(0,0,0,0.2)');
  });
});
