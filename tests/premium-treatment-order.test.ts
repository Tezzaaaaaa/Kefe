import { describe, expect, it } from 'vitest';
import { prioritisePremiumTreatments } from '@/features/libraries/EffectsLibraryPage';
import { SIGNATURE_PREMIUM_EFFECTS } from '@/features/effects/renderers/imported/premium';

describe('premium lyric treatment ordering', () => {
  it('places every designated premium treatment before non-premium treatments', () => {
    const premium = SIGNATURE_PREMIUM_EFFECTS.map((effect) => ({ id: effect.id, category: effect.category }));
    const ordinary = [
      { id: 'brat', category: 'Typography' },
      { id: 'scrawl', category: 'Handwriting & Ink' },
      { id: 'lyricfx-extra', category: 'LyricFX' },
    ];
    const input = [ordinary[0]!, premium[0]!, ordinary[2]!, premium[1]!, ordinary[1]!];

    const result = prioritisePremiumTreatments(input, 'all');

    const premiumCount = premium.length;
    expect(result.slice(0, 2).map((effect) => effect.id)).toEqual([premium[0]!.id, premium[1]!.id]);
    expect(result.slice(premiumCount).map((effect) => effect.id)).toEqual(['brat', 'scrawl', 'lyricfx-extra']);
  });

  it('keeps premium treatments at the top when a category filter is active', () => {
    const premium = SIGNATURE_PREMIUM_EFFECTS.slice(0, 2).map((effect) => ({ id: effect.id, category: effect.category }));
    const other = { id: 'other-lyricfx', category: 'LyricFX' };
    expect(prioritisePremiumTreatments([other, ...premium], 'LyricFX').map((effect) => effect.id))
      .toEqual([...premium.map((effect) => effect.id), other.id]);
  });
});
