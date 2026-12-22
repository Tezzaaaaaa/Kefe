import { describe, expect, it, vi } from 'vitest';
import { renderScene } from '@/engine/scene';
import { registerLyricEffect, registerVisualiser } from '@/engine/registries';
import { createSilentBands } from '@/engine/contracts';
import { createProjectDocument } from '@/domain/project';
import { applyDarkFade, darkFade } from '@/engine/fade';
import { createMockContext } from './helpers/canvas';

registerVisualiser({
  kind: 'visualiser',
  id: 'fade-visualiser',
  name: 'Fade visualiser',
  description: '',
  category: 'Test',
  controls: [],
  defaultConfig: {},
  draw: (frame) => {
    frame.ctx.fillStyle = '#123456';
    frame.ctx.fillRect(0, 0, frame.width, frame.height);
  },
});

registerLyricEffect({
  kind: 'lyric',
  id: 'fade-effect',
  name: 'Fade effect',
  description: '',
  category: 'Test',
  controls: [],
  defaultConfig: {},
  draw: (frame) => {
    frame.ctx.fillStyle = '#abcdef';
    frame.ctx.fillText('lyric', 10, 20);
  },
});

function render(visualiserFade: number, effectFade: number) {
  const doc = createProjectDocument({
    id: 'fade-project',
    name: 'Fade',
    effectId: 'fade-effect',
    effectConfig: { darkFade: effectFade },
    backgroundId: 'none',
    backgroundConfig: {},
    visualiserId: 'fade-visualiser',
    visualiserConfig: { darkFade: visualiserFade },
  });
  doc.effect = { id: 'fade-effect', config: { darkFade: effectFade } };
  doc.visualiser = { enabled: true, id: 'fade-visualiser', config: { darkFade: visualiserFade } };

  const ctx = createMockContext();
  const fills: string[] = [];
  vi.spyOn(ctx, 'fillRect').mockImplementation(() => {
    fills.push(String(ctx.fillStyle));
  });
  renderScene(ctx, 200, 100, {
    project: doc,
    timeSeconds: 1,
    durationSeconds: 6,
    audio: createSilentBands(),
    fontStack: 'sans-serif',
    video: null,
    reduceMotion: false,
  });
  return { fills };
}

describe('dark fade', () => {
  it('reads and clamps the layer setting', () => {
    expect(darkFade({})).toBe(0);
    expect(darkFade({ darkFade: 0.4 })).toBeCloseTo(0.4);
    expect(darkFade({ darkFade: -2 })).toBe(0);
    expect(darkFade({ darkFade: 5 })).toBe(1);
  });

  it('paints a black wash only when the amount is above zero', () => {
    const ctx = createMockContext();
    const fillRect = vi.spyOn(ctx, 'fillRect');
    applyDarkFade(ctx, 200, 100, 0);
    expect(fillRect).not.toHaveBeenCalled();
    applyDarkFade(ctx, 200, 100, 0.25);
    expect(fillRect).toHaveBeenCalledWith(0, 0, 200, 100);
    expect(String(ctx.fillStyle)).toBe('rgba(0,0,0,0.250)');
  });

  it('fades the visualiser behind the treatment, then scrims the stage before the type', () => {
    const { fills } = render(0.5, 0.25);
    expect(fills).toContain('#123456');
    expect(fills).toContain('rgba(0,0,0,0.500)');
    expect(fills).toContain('rgba(0,0,0,0.250)');
    // Visualiser paint → its fade → effect scrim → effect type.
    expect(fills.indexOf('#123456')).toBeLessThan(fills.indexOf('rgba(0,0,0,0.500)'));
    expect(fills.indexOf('rgba(0,0,0,0.500)')).toBeLessThan(fills.indexOf('rgba(0,0,0,0.250)'));
  });

  it('leaves the composite untouched at the default zero fade', () => {
    const { fills } = render(0, 0);
    expect(fills.filter((fill) => fill.startsWith('rgba(0,0,0'))).toEqual([]);
  });
});
