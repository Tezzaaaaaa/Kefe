import { describe, expect, it } from 'vitest';
import { createSilentBands, type FrameBase, type LyricFrame, type LyricView } from '@/engine/contracts';
import { defaultTypography } from '@/domain/project';
import { ensureRenderersRegistered } from '@/features/registry';
import {
  getBackground,
  getLyricEffect,
  getVisualiser,
  listBackgrounds,
  listLyricEffects,
  listVisualisers,
} from '@/engine/registries';
import { fontStackFor } from '@/features/typography/fonts';
import { createMockContext } from './helpers/canvas';

ensureRenderersRegistered();

const typography = defaultTypography();
const fontStack = fontStackFor(typography.familyId);

function baseFrame(overrides: Partial<FrameBase> = {}): FrameBase {
  return {
    ctx: createMockContext(),
    width: 1920,
    height: 1080,
    time: 2,
    duration: 30,
    audio: createSilentBands(),
    config: {},
    typography,
    fontStack,
    video: null,
    reduceMotion: false,
    ...overrides,
  };
}

function lineView(overrides: Partial<LyricView> = {}): LyricView {
  return {
    text: 'Hold the light until it answers',
    previousText: 'A previous line',
    nextText: 'The next line',
    index: 1,
    progress: 0.4,
    startMs: 1000,
    endMs: 4000,
    hasLyrics: true,
    upcoming: false,
    ...overrides,
  };
}

describe('renderer catalogue', () => {
  it('registers unique, complete lyric treatments', () => {
    const effects = listLyricEffects();
    expect(effects.map((effect) => effect.name)).not.toEqual(expect.arrayContaining([
      'Cyber Equalizer', 'Cinematic Noir', 'Romantic Script', 'Editorial',
      'Gothic Atmosphere', 'Paper & Brush', 'Brutalist Pop', 'Clean Minimal', 'Cyber Weave',
      'Volumetric Fog', 'Gravity Well', 'Crystal Glass', 'Matrix Stream', 'Tunnel Zoom',
      'S Target', 'Laser Horizon', 'Acrux Serif', 'REDLINE',
      'Thermal Heat', 'Acid Fluid', 'Acid Melt', 'Acid Liquid', 'Ferrofluid Pulse', 'Embossed Metal', 'Liquid Ink', 'Distressed Ink',
      'Ink', 'Round', 'Discoceria', 'Jonda Metal', 'Stamp', 'Prism Reflection',
    ]));
    expect(effects.filter((effect) => effect.name === 'Liquid Chrome').map((effect) => effect.id))
      .toEqual(['y2k-liquid-chrome']);
    expect(effects.some((effect) => effect.id === 'void' || effect.id === 'script')).toBe(false);
    expect(getLyricEffect('void')).toBeNull();
    expect(getLyricEffect('script')).toBeNull();
    expect(effects.length).toBeGreaterThanOrEqual(6);
    expect(effects.some((effect) => effect.id.startsWith('premium-'))).toBe(false);
    expect(getLyricEffect('typewriter-fill')?.name).toBe('Typewriter Fill');
    expect(getLyricEffect('typewriter-fill')?.fontStack).toContain('Big Shoulders Display');
    expect(getLyricEffect('typewriter-fill')?.controls.map((control) => control.key)).toEqual([
      'speed', 'padding', 'gap', 'bloom', 'pixelSize', 'colour', 'cursor',
    ]);
    expect(getLyricEffect('typewriter-fill')?.previewCycle).toBe(6);
    expect(new Set(effects.map((effect) => effect.id)).size).toBe(effects.length);
    expect(new Set(effects.map((effect) => effect.category))).toEqual(new Set(['LyricFX', 'Typography', 'Handwriting & Ink', 'Neon & Light', 'Editorial']));
    expect(effects.filter((effect) => effect.category === 'Neon & Light').map((effect) => effect.id)).toEqual([
      'hello-neon', 'neon-glow', 'acid-glow', 'neon-flow',
    ]);
    for (const effect of effects) {
      expect(effect.kind).toBe('lyric');
      expect(effect.name.length).toBeGreaterThan(0);
      expect(effect.description.length).toBeGreaterThan(10);
      expect(Array.isArray(effect.controls)).toBe(true);
      for (const control of effect.controls) {
        expect(Object.prototype.hasOwnProperty.call(effect.defaultConfig, control.key)).toBe(true);
        expect(effect.defaultConfig[control.key]).toEqual(control.default);
        if (control.type === 'select') expect(control.options?.length).toBeGreaterThan(0);
        if (control.type === 'slider') {
          expect(typeof control.min).toBe('number');
          expect(typeof control.max).toBe('number');
        }
      }
      expect(getLyricEffect(effect.id)?.id).toBe(effect.id);
    }
  });

  it('registers backgrounds and visualisers with resolvable defaults', () => {
    const backgrounds = listBackgrounds();
    expect(backgrounds.length).toBeGreaterThanOrEqual(5);
    for (const background of backgrounds) {
      expect(getBackground(background.id)?.id).toBe(background.id);
      for (const control of background.controls) {
        expect(background.defaultConfig[control.key]).toEqual(control.default);
      }
    }
    const visualisers = listVisualisers();
    expect(visualisers.some((visualiser) => visualiser.id === 'moji-dance')).toBe(true);
    expect(visualisers.length).toBeGreaterThanOrEqual(4);
    for (const visualiser of visualisers) {
      expect(getVisualiser(visualiser.id)?.id).toBe(visualiser.id);
      for (const control of visualiser.controls) {
        expect(visualiser.defaultConfig[control.key]).toEqual(control.default);
      }
    }
  });


  it('registers Moji Dance with its complete 3D typography controls', () => {
    const moji = getVisualiser('moji-dance');
    expect(moji).not.toBeNull();
    expect(moji?.name).toBe('Moji Dance');
    expect(moji?.category).toBe('Typography');
    expect(moji?.controls.map((control) => control.key)).toEqual([
      'word', 'baseColor', 'accentColor', 'depth', 'bounce', 'wobble',
      'spacing', 'glow', 'tilt', 'camera',
    ]);
    for (const control of moji!.controls) {
      expect(moji!.defaultConfig[control.key]).toEqual(control.default);
    }
    const audio = createSilentBands();
    audio.bass = 0.9;
    audio.beat = 1;
    audio.level = 0.8;
    expect(() => moji!.draw(baseFrame({ config: { ...moji!.defaultConfig, word: 'FA‘ASAMOA' }, audio }))).not.toThrow();
    expect(() => moji!.draw(baseFrame({ config: { ...moji!.defaultConfig }, reduceMotion: true }))).not.toThrow();
  });

  it('keeps renderer settings schemas complete, valid and free of duplicate controls', () => {
    const renderers = [...listLyricEffects(), ...listVisualisers(), ...listBackgrounds()];
    for (const renderer of renderers) {
      const keys = renderer.controls.map((control) => control.key);
      expect(new Set(keys).size, renderer.id).toBe(keys.length);
      for (const control of renderer.controls) {
        expect(control.label.trim().length, `${renderer.id}:${control.key} label`).toBeGreaterThan(0);
        expect(Object.prototype.hasOwnProperty.call(renderer.defaultConfig, control.key), `${renderer.id}:${control.key} default`).toBe(true);
        expect(renderer.defaultConfig[control.key], `${renderer.id}:${control.key} default value`).toEqual(control.default);
        if (control.type === 'slider') {
          expect(control.min, `${renderer.id}:${control.key} min`).toBeTypeOf('number');
          expect(control.max, `${renderer.id}:${control.key} max`).toBeTypeOf('number');
          expect(control.step ?? 1, `${renderer.id}:${control.key} step`).toBeGreaterThan(0);
          expect(Number(control.default), `${renderer.id}:${control.key} default in range`).toBeGreaterThanOrEqual(control.min!);
          expect(Number(control.default), `${renderer.id}:${control.key} default in range`).toBeLessThanOrEqual(control.max!);
        }
        if (control.type === 'select') {
          expect(control.options?.length, `${renderer.id}:${control.key} options`).toBeGreaterThan(0);
          expect(control.options?.some((option) => option.value === control.default), `${renderer.id}:${control.key} selected default`).toBe(true);
        }
      }
    }

    // These two deliberately preserve fixed reference looks rather than expose
    // arbitrary styling controls: Apple follows the shared typography system;
    // Radial Op-Art is a fixed shader composition.
    expect(getLyricEffect('apple')?.controls).toHaveLength(0);
    expect(getVisualiser('grey-opart')?.controls).toHaveLength(0);
  });

  it('exposes the important sphere and Liquid Glass tuning controls', () => {
    for (const id of ['grey-classic', 'grey-spikes']) {
      const renderer = getVisualiser(id);
      expect(renderer?.controls.map((control) => control.key)).toContain('speed');
      expect(renderer?.defaultConfig.speed).toBe(1);
    }
    const liquidGlass = getVisualiser('liquid-glass');
    expect(liquidGlass?.controls.map((control) => control.key)).toContain('opacity');
    expect(liquidGlass?.defaultConfig.opacity).toBe(1);
  });

  it('returns null for unknown ids rather than throwing', () => {
    expect(getLyricEffect('nope')).toBeNull();
    expect(getBackground('nope')).toBeNull();
    expect(getVisualiser('nope')).toBeNull();
  });
});

describe('lyric renderers draw safely', () => {
  const cases: { label: string; line: LyricView }[] = [
    { label: 'active line', line: lineView() },
    { label: 'first frame', line: lineView({ progress: 0, text: 'Start' }) },
    { label: 'last frame', line: lineView({ progress: 1 }) },
    { label: 'empty line', line: lineView({ text: '' }) },
    { label: 'upcoming', line: lineView({ upcoming: true, text: '' }) },
    { label: 'no lyrics', line: lineView({ hasLyrics: false, text: '', nextText: '' }) },
    {
      label: 'long line',
      line: lineView({ text: 'A very long lyric line that must wrap across several rows without overflowing the stage or crashing the renderer' }),
    },
  ];

  for (const effect of listLyricEffects()) {
    for (const testCase of cases) {
      it(`${effect.name} · ${testCase.label}`, () => {
        const frame: LyricFrame = {
          ...baseFrame({ config: { ...effect.defaultConfig } }),
          line: testCase.line,
        };
        expect(() => effect.draw(frame)).not.toThrow();
      });
    }

    it(`${effect.name} · reacts to audio and reduced motion`, () => {
      const audio = createSilentBands();
      audio.bass = 0.9;
      audio.beat = 1;
      audio.level = 0.8;
      for (const config of [
        { ...effect.defaultConfig },
        Object.fromEntries(effect.controls.map((control) => [control.key, control.default])),
      ]) {
        expect(() =>
          effect.draw({
            ...baseFrame({ config, audio, reduceMotion: true }),
            line: lineView(),
          }),
        ).not.toThrow();
      }
    });
  }
});

describe('background and visualiser renderers draw safely', () => {
  for (const background of listBackgrounds()) {
    it(`${background.name} renders without media`, () => {
      expect(() => background.draw(baseFrame({ config: { ...background.defaultConfig } }))).not.toThrow();
    });
  }

  for (const visualiser of listVisualisers()) {
    it(`${visualiser.name} renders with an idle and an active signal`, () => {
      expect(() => visualiser.draw(baseFrame({ config: { ...visualiser.defaultConfig } }))).not.toThrow();
      const audio = createSilentBands();
      audio.spectrum = audio.spectrum.map((_, index) => (index % 5) / 5);
      audio.wave = audio.wave.map((_, index) => (index % 32) / 32);
      audio.bass = 0.8;
      audio.beat = 1;
      expect(() =>
        visualiser.draw(baseFrame({ config: { ...visualiser.defaultConfig }, audio })),
      ).not.toThrow();
    });
  }
});
