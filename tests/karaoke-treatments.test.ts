import { describe, expect, it } from 'vitest';
import type { LyricFrame, LyricView } from '@/engine/contracts';
import { createSilentBands } from '@/engine/contracts';
import { renderScene } from '@/engine/scene';
import { createProjectDocument, defaultTypography, type LayerConfig } from '@/domain/project';
import { fontStackFor } from '@/features/typography/fonts';
import { KARAOKE_EFFECTS } from '@/features/effects/renderers/karaoke';
import { karaokeEnv, karaokeTiming, splitSyllables } from '@/features/effects/renderers/karaoke/timing';
import { effectPreviewFrame } from '@/features/libraries/previewFrames';
import { createMockContext, createRecordingContext } from './helpers/canvas';

const IDs = [
  'karaoke-classic',
  'karaoke-progressive-fill',
  'karaoke-bouncing-ball',
  'karaoke-word-highlight',
  'karaoke-syllable-highlight',
  'karaoke-scrolling',
  'karaoke-apple-sing',
  'karaoke-neon-glow',
  'karaoke-word-bounce',
  'karaoke-typewriter',
  'karaoke-dual-colour-duet',
  'karaoke-cinematic',
];

function activeLine(overrides: Partial<LyricView> = {}): LyricView {
  return {
    text: 'Hold the light',
    previousText: 'A previous line',
    nextText: 'The next line',
    nextLines: ['The next line', 'A later line'],
    previousLines: ['A previous line'],
    index: 1,
    progress: 0.35,
    startMs: 1000,
    endMs: 4000,
    lineEndMs: 4000,
    nextStartMs: 5000,
    hasLyrics: true,
    upcoming: false,
    ...overrides,
  };
}

function balancedRecordingContext(): ReturnType<typeof createRecordingContext> & {
  depth: () => number;
  underflow: () => boolean;
} {
  const recording = createRecordingContext();
  let depth = 0;
  let underflow = false;
  const ctx = new Proxy(recording.ctx, {
    get(target, key) {
      if (key === 'save') {
        return () => {
          depth += 1;
          target.save();
        };
      }
      if (key === 'restore') {
        return () => {
          depth -= 1;
          if (depth < 0) underflow = true;
          target.restore();
        };
      }
      const value = Reflect.get(target, key) as unknown;
      if (typeof value === 'function') return (value as (...args: unknown[]) => unknown).bind(target);
      return value;
    },
    set(target, key, value) {
      return Reflect.set(target, key, value);
    },
  });
  return {
    ...recording,
    ctx: ctx as CanvasRenderingContext2D,
    depth: () => depth,
    underflow: () => underflow,
  };
}

function frameFor(
  effectIndex: number,
  line: LyricView = activeLine(),
  overrides: Partial<LyricFrame> = {},
): LyricFrame {
  const effect = KARAOKE_EFFECTS[effectIndex]!;
  const typography = defaultTypography();
  return {
    ctx: createMockContext(),
    width: 640,
    height: 360,
    time: 2,
    duration: 10,
    audio: createSilentBands(),
    config: { ...effect.defaultConfig },
    typography,
    fontStack: fontStackFor(typography.familyId),
    video: null,
    reduceMotion: false,
    line,
    ...overrides,
  };
}

describe('karaoke treatment catalogue', () => {
  it('contains the twelve requested treatments in a browsable family', () => {
    expect(KARAOKE_EFFECTS.map((effect) => effect.id)).toEqual(IDs);
    expect(new Set(KARAOKE_EFFECTS.map((effect) => effect.id)).size).toBe(12);
    expect(KARAOKE_EFFECTS.every((effect) => effect.category === 'Karaoke' && effect.wordSync)).toBe(true);
  });

  it('uses enhanced-LRC syllable timestamps instead of guessing them', () => {
    const line = activeLine({
      text: 'Hello world',
      startMs: 1000,
      endMs: 4000,
      lineEndMs: 4000,
      wordTexts: ['Hel', 'lo ', 'world'],
      // At 1.3s: Hel is complete, lo is active, world has not started.
      wordElapsedMs: [300, 100, -500],
      wordDurationMs: [200, 600, 1200],
    });
    const frame = frameFor(0, line, { time: 1.3 });
    const timing = karaokeTiming(frame, { syllables: true });
    expect(timing?.timed).toBe(true);
    expect(timing?.words.map((word) => word.text)).toEqual(['Hello', 'world']);
    expect(timing?.words[0]?.startMs).toBe(1000);
    expect(timing?.words[0]?.endMs).toBe(1800);
    const helloSyllables = timing?.syllables.filter((syllable) => syllable.wordIndex === 0);
    expect(helloSyllables?.map((syllable) => syllable.text)).toEqual(['Hel', 'lo']);
    expect(helloSyllables?.[0]?.state).toBe('sung');
    expect(helloSyllables?.[1]?.state).toBe('active');
    expect(helloSyllables?.[1]?.startMs).toBe(1200);
  });

  it('keeps a proportional clock for plain LRC and honours sync correction', () => {
    const line = activeLine({ text: 'extraordinary vocals' });
    const plain = karaokeTiming(frameFor(0, line), { syllables: true });
    expect(plain?.timed).toBe(false);
    expect(plain?.words).toHaveLength(2);
    expect(plain?.syllables.length).toBeGreaterThan(plain?.words.length ?? 0);
    expect(splitSyllables('extraordinary').join('')).toBe('extraordinary');

    const corrected = karaokeTiming(frameFor(0, line), { offsetMs: 100 });
    // The source clock stays fixed; either explicit or frame-config correction
    // moves only the playhead used to calculate progress.
    expect(corrected?.words[0]?.startMs).toBe(plain?.words[0]?.startMs);
    expect(corrected?.words[0]?.progress).toBeGreaterThan(plain?.words[0]?.progress ?? 0);
    const fromFrame = karaokeTiming(frameFor(0, line, { config: { offsetMs: 100 } }));
    expect(fromFrame?.words[0]?.startMs).toBe(corrected?.words[0]?.startMs);
    expect(fromFrame?.words[0]?.progress).toBeCloseTo(corrected?.words[0]?.progress ?? 0);
  });

  it('builds an upcoming vocal preview during an instrumental', () => {
    const line = activeLine({
      text: '',
      upcoming: true,
      index: -1,
      nextText: 'Next vocal',
      nextLines: ['Next vocal', 'Later vocal'],
      nextStartMs: 3000,
    });
    const env = karaokeEnv(frameFor(0, line, { time: 1 }));
    expect(env?.upcoming).toBe(true);
    expect(env?.layout.text).toBe('Next vocal');
    expect(env?.words[0]?.startMs).toBe(3000);
  });

  it('shows an instrumental countdown before the next vocal', () => {
    const effect = KARAOKE_EFFECTS[0]!;
    const line = activeLine({
      text: '',
      upcoming: true,
      index: -1,
      nextText: 'Next vocal',
      nextLines: ['Next vocal', 'Later vocal'],
      nextStartMs: 3000,
    });
    const { ctx, texts } = createRecordingContext();
    effect.draw(frameFor(0, line, { time: 1, ctx }));
    expect(texts.some((text) => text.text === '2')).toBe(true);
    expect(texts.some((text) => text.text === 'NEXT')).toBe(true);
  });

  it('draws every treatment with balanced canvas state at multiple sizes', () => {
    for (const [index, effect] of KARAOKE_EFFECTS.entries()) {
      for (const dimensions of [{ width: 640, height: 360 }, { width: 360, height: 640 }]) {
        const { ctx, texts, depth, underflow } = balancedRecordingContext();
        const frame = frameFor(index, activeLine(), { ...dimensions, ctx });
        expect(() => effect.draw(frame), effect.id).not.toThrow();
        expect(texts.length, effect.id).toBeGreaterThan(0);
        expect(depth(), effect.id).toBe(0);
        expect(underflow(), effect.id).toBe(false);
      }
    }
  });

  it('renders through the shared scene/export path without regressions', () => {
    for (const effect of KARAOKE_EFFECTS) {
      const doc = createProjectDocument({
        id: `karaoke-${effect.id}`,
        name: effect.name,
        effectId: effect.id,
        effectConfig: { ...effect.defaultConfig },
        backgroundId: 'none',
        backgroundConfig: {},
        visualiserId: 'none',
        visualiserConfig: {},
      });
      doc.visualiser = { ...doc.visualiser, enabled: false };
      doc.lyrics.lines = [
        { id: 'a', text: 'Hold the light', startMs: 1000 },
        { id: 'b', text: 'The next line', startMs: 5000 },
      ];
      for (const [width, height] of [[640, 360], [360, 640]] as const) {
        expect(() => renderScene(createMockContext(), width, height, {
          project: doc,
          timeSeconds: 2,
          durationSeconds: 10,
          audio: createSilentBands(),
          fontStack: fontStackFor(doc.typography.familyId),
          video: null,
          reduceMotion: false,
        }), effect.id).not.toThrow();
      }
    }
  });

  it('provides live representative thumbnails for every treatment', () => {
    for (const effect of KARAOKE_EFFECTS) {
      const { ctx, texts } = createRecordingContext();
      const draw = effectPreviewFrame(effect, 0);
      for (const time of [0.5, 1.5, 2.5]) draw(ctx, 640, 360, time);
      expect(texts.length, effect.id).toBeGreaterThan(0);
    }
  });

  it('uses independent singer colours in the duet treatment', () => {
    const effect = KARAOKE_EFFECTS.find((candidate) => candidate.id === 'karaoke-dual-colour-duet')!;
    const config: LayerConfig = {
      ...effect.defaultConfig,
      singerAColor: '#ff0000',
      singerBColor: '#0000ff',
      duetMode: 'tags',
    };
    const { ctx, texts } = createRecordingContext();
    effect.draw(frameFor(10, activeLine({ text: '[A] Hold the light' }), { config, time: 1.5, ctx }));
    expect(texts.some((text) => text.fill === '#ff0000')).toBe(true);
  });
});
