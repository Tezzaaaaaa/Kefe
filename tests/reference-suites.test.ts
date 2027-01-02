import { describe, expect, it } from 'vitest';
import { getLyricEffect, listLyricEffects } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';

ensureRenderersRegistered();

const SUPPLIED_IDS = [
  'gothic', 'cracked', 'a24', 'highway', 'panel', 'summit',
  'spectral', 'collage', 'rain', 'mural', 'rosehill',
  'alpine', 'beach', 'meadow', 'linen', 'poster-bloom', 'groove',
] as const;

describe('supplied reference-suite integration', () => {
  it('registers all seventeen native lyric treatments', () => {
    const visible = new Set(listLyricEffects().map((effect) => effect.id));
    for (const id of SUPPLIED_IDS) {
      expect(getLyricEffect(id), id).not.toBeNull();
      expect(visible.has(id), `${id} should be browsable`).toBe(true);
    }
  });

  it('keeps legacy bloom and resolves the spectral lotus alias', () => {
    expect(getLyricEffect('bloom')?.name).toBe('Bloom');
    expect(getLyricEffect('poster-bloom')?.name).toBe('Bloom Haze');
    expect(getLyricEffect('lotus')?.id).toBe('mural');
    expect(listLyricEffects().some((effect) => effect.id === 'lotus')).toBe(false);
  });
});
