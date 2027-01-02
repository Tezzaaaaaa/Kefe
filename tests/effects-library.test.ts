import { describe, expect, it } from 'vitest';
import { listLyricEffects } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import type { LyricRenderer } from '@/engine/contracts';
import { effectPreviewFrame } from '@/features/libraries/previewFrames';
import {
  FACET_OPTIONS,
  SPECIMEN_FIT,
  TAG_FACET_KEYS,
  effectFacets,
  hasEffectFacets,
  parseEffectFacets,
} from '@/features/libraries/effectCatalogueMeta';
import { DEFAULT_SAMPLE_TEXT, readRecentEffectIds, recordEffectUse } from '@/features/libraries/libraryPreferences';
import { createRecordingContext } from './helpers/canvas';

describe('lyric treatment facets', () => {
  it('tags every visible treatment, so new treatments cannot ship untagged', () => {
    ensureRenderersRegistered();
    const untagged = listLyricEffects().filter((effect) => !hasEffectFacets(effect.id)).map((effect) => effect.id);
    expect(untagged).toEqual([]);
  });

  it('gives every treatment at least one value in each tag facet', () => {
    ensureRenderersRegistered();
    for (const effect of listLyricEffects()) {
      const facets = effectFacets(effect.id);
      for (const facet of TAG_FACET_KEYS) {
        expect(facets[facet].length, `${effect.id} ${facet}`).toBeGreaterThan(0);
      }
    }
  });

  it('only uses labels that the filter panel offers', () => {
    ensureRenderersRegistered();
    for (const effect of listLyricEffects()) {
      const facets = effectFacets(effect.id);
      for (const facet of TAG_FACET_KEYS) {
        for (const value of facets[facet]) expect(FACET_OPTIONS[facet]).toContain(value);
      }
    }
  });

  it('rejects unknown codes and malformed entries', () => {
    expect(() => parseEffectFacets('nope|tech|calm|line')).toThrow(/Unknown style code/);
    expect(() => parseEffectFacets('y2k|tech|calm')).toThrow(/four segments/);
    expect(parseEffectFacets('y2k|tech|calm|line')).toEqual({
      style: ['Y2K & digital'],
      theme: ['Tech & space'],
      mood: ['Calm'],
      motion: ['Line by line'],
    });
  });

  it('keeps specimen fits within a sensible range', () => {
    for (const [id, fit] of Object.entries(SPECIMEN_FIT)) {
      expect(fit, id).toBeGreaterThan(0.5);
      expect(fit, id).toBeLessThanOrEqual(1);
    }
  });
});

describe('library preview text', () => {
  it('renders every treatment with custom sample copy without throwing', () => {
    ensureRenderersRegistered();
    const sample = { line: 'Custom lyric line', title: 'Test Song', artist: 'Test Artist' };
    for (const effect of listLyricEffects()) {
      const { ctx } = createRecordingContext();
      const frame = effectPreviewFrame(effect, 0, undefined, sample);
      for (const time of [0, 1.3, 2.7]) frame(ctx, 640, 360, time);
    }
  });

  it('hands the custom lyric line to the real renderer', () => {
    ensureRenderersRegistered();
    const effect = listLyricEffects().find((item) => item.id === 'brat')!;
    const seen: string[] = [];
    const spy: LyricRenderer = {
      ...effect,
      draw: (frame) => {
        seen.push(frame.line.text);
      },
    };
    const { ctx } = createRecordingContext();
    effectPreviewFrame(spy, 0, undefined, { line: '  Sung by the sample  ' })(ctx, 640, 360, 1);
    expect(seen).toEqual(['Sung by the sample']);
  });

  it('keeps the treatment’s own showcase line when no sample line is set', () => {
    ensureRenderersRegistered();
    const effect = listLyricEffects().find((item) => item.id === 'gsap-choreography')!;
    const seen: string[] = [];
    const spy: LyricRenderer = { ...effect, draw: (frame) => void seen.push(frame.line.text) };
    const { ctx } = createRecordingContext();
    effectPreviewFrame(spy, 0, undefined, { line: '' })(ctx, 640, 360, 1);
    expect(seen).toEqual(['Make it move']);
  });

  it('defaults to the studio’s demo copy', () => {
    expect(DEFAULT_SAMPLE_TEXT).toEqual({ line: '', title: 'Midnight City', artist: 'M83' });
  });
});

describe('recently used treatments', () => {
  it('moves the latest treatment to the front without duplicates', () => {
    localStorage.clear();
    recordEffectUse('brat');
    recordEffectUse('jelly');
    recordEffectUse('brat');
    expect(readRecentEffectIds()).toEqual(['brat', 'jelly']);
  });

  it('ignores a corrupt stored value', () => {
    localStorage.setItem('kefe.lyric-effects.recent.v1', '{not json');
    expect(readRecentEffectIds()).toEqual([]);
    localStorage.clear();
  });
});
