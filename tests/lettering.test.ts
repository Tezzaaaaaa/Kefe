import { describe, expect, it } from 'vitest';
import {
  catmullRomSamples,
  layoutFreehand,
  layoutNeon,
  resample,
  seededRandom,
} from '@/features/effects/renderers/lettering';

describe('hand-lettering engine', () => {
  it('lays out one item per writable character and skips unknown glyphs', () => {
    const layout = layoutFreehand(['AB', '']);
    expect(layout.items).toHaveLength(2);
    expect(layout.width).toBeGreaterThan(0);
    expect(layout.height).toBeCloseTo(2.4, 5);
  });

  it('stagger each letter to 55% of the previous letter duration', () => {
    const [first, second] = layoutFreehand(['AB']).items;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(second!.start).toBeCloseTo(first!.dur * 0.55, 5);
    expect(second!.start).toBeGreaterThan(0);
  });

  it('uses uppercase glyphs and the arrow ligatures', () => {
    const layout = layoutFreehand(['->test']);
    expect(layout.items).toHaveLength(5);
    expect(layout.items[0]!.dur).toBe(380);
  });

  it('produces deterministic geometry for the same line', () => {
    const a = layoutFreehand(['HOLD']).items;
    const b = layoutFreehand(['HOLD']).items;
    expect(a[0]!.strokes[0]!.pts).toEqual(b[0]!.strokes[0]!.pts);
    expect(a[0]!.seed).toBe(b[0]!.seed);
  });

  it('writes every stroke as three-width material with jitter offsets', () => {
    const [letter] = layoutFreehand(['A']).items;
    expect(letter!.strokes.length).toBe(2);
    for (const stroke of letter!.strokes) {
      expect(stroke.pts.length).toBeGreaterThan(2);
      expect(stroke.w).toBeGreaterThan(0);
      expect(stroke.j).toHaveLength(4);
    }
  });
});

describe('neon tube engine', () => {
  it('samples the neon alphabet into curved tube paths', () => {
    const layout = layoutNeon('A');
    expect(layout.curves).toHaveLength(2);
    for (const curve of layout.curves) {
      expect(curve.pts.length).toBeGreaterThan(10);
      expect(curve.len).toBeGreaterThan(0);
      expect(curve.cumulative.at(-1)).toBeCloseTo(curve.len, 5);
    }
  });

  it('fits the reference 8.4 x 2.6 world cell', () => {
    const layout = layoutNeon('WWWWW');
    expect(layout.width).toBeCloseTo(8.4, 4);
    expect(layout.height).toBeLessThanOrEqual(2.6001);
  });

  it('falls back to a question mark for characters outside the alphabet', () => {
    expect(layoutNeon('€').curves.length).toBe(layoutNeon('?').curves.length);
  });
});

describe('stroke sampling', () => {
  it('resamples at a bounded spacing', () => {
    const sampled = resample([[0, 0], [1, 0]], 0.1);
    expect(sampled.length).toBe(11);
    expect(sampled.at(-1)?.[0]).toBeCloseTo(1, 6);
    expect(sampled.at(-1)?.[1]).toBe(0);
  });

  it('interpolates between control points', () => {
    const points = catmullRomSamples([[0, 0], [1, 1], [2, 0]], 4);
    expect(points.length).toBe(9);
    expect(points[0]).toEqual([0, 0]);
    expect(points.at(-1)).toEqual([2, 0]);
  });

  it('is deterministic from a seed', () => {
    const first = seededRandom(42);
    const second = seededRandom(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });
});
