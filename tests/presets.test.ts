import { beforeEach, describe, expect, it } from 'vitest';
import { createPreset, loadPresets, removePreset } from '@/features/typography/presets';
import { defaultTypography } from '@/domain/project';

const KEY = 'kefe-studio:type-presets:v1';

describe('type presets', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts empty and saves presets newest first', () => {
    expect(loadPresets()).toEqual([]);
    const first = createPreset({
      name: 'Cinema',
      typography: defaultTypography(),
      effectId: 'apple',
      effectConfig: { karaoke: true },
    });
    expect(first).toHaveLength(1);
    const second = createPreset({
      name: 'Poster',
      typography: defaultTypography(),
      effectId: 'chains',
      effectConfig: { glow: 0.4 },
    });
    expect(second[0]?.name).toBe('Poster');
    expect(second[1]?.name).toBe('Cinema');
  });

  it('replaces presets with the same name instead of duplicating', () => {
    createPreset({ name: 'Same', typography: defaultTypography(), effectId: 'apple', effectConfig: {} });
    const presets = createPreset({
      name: 'same',
      typography: defaultTypography(),
      effectId: 'dots',
      effectConfig: {},
    });
    expect(presets).toHaveLength(1);
    expect(presets[0]?.effectId).toBe('dots');
  });

  it('validates names and removes presets', () => {
    expect(() =>
      createPreset({ name: '   ', typography: defaultTypography(), effectId: 'apple', effectConfig: {} }),
    ).toThrow(/name/i);
    const presets = createPreset({
      name: 'Temp',
      typography: defaultTypography(),
      effectId: 'apple',
      effectConfig: {},
    });
    const remaining = removePreset(presets[0]!.id);
    expect(remaining).toHaveLength(0);
    expect(loadPresets()).toHaveLength(0);
  });

  it('ignores corrupted storage', () => {
    localStorage.setItem(KEY, '{not json');
    expect(loadPresets()).toEqual([]);
    localStorage.setItem(KEY, JSON.stringify({ version: 1, presets: [{ id: 1 }, 'bad'] }));
    expect(loadPresets()).toEqual([]);
  });
});
