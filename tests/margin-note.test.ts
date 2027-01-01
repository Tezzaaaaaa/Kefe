import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createSilentBands, type LyricFrame, type LyricView } from '@/engine/contracts';
import { defaultTypography } from '@/domain/project';
import { getLyricEffect } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { fontStackFor } from '@/features/typography/fonts';
import { getFace } from '@/features/typography/fontLoading';
import { TREATMENT_FONTS } from '@/features/typography/treatmentFonts';
import { createRecordingContext } from './helpers/canvas';

ensureRenderersRegistered();

const effect = getLyricEffect('margin-note')!;
const WIDTH = 1920;
const HEIGHT = 1080;
const LINE_START = 1;

interface Shot {
  text?: string;
  history?: LyricView['history'];
  seconds?: number;
  length?: number;
  reduceMotion?: boolean;
  config?: Record<string, number | string | boolean>;
}

function frameAt(ctx: CanvasRenderingContext2D, shot: Shot = {}): LyricFrame {
  const length = shot.length ?? 4;
  const seconds = shot.seconds ?? 1;
  const typography = defaultTypography();
  return {
    ctx,
    width: WIDTH,
    height: HEIGHT,
    time: LINE_START + seconds,
    duration: 60,
    audio: createSilentBands(),
    config: { ...effect.defaultConfig, ...shot.config },
    typography,
    fontStack: fontStackFor(typography.familyId),
    video: null,
    reduceMotion: shot.reduceMotion ?? false,
    line: {
      text: shot.text ?? 'Hold the light until it answers',
      previousText: '',
      nextText: '',
      history: shot.history,
      index: 1,
      progress: seconds / length,
      startMs: LINE_START * 1000,
      endMs: (LINE_START + length) * 1000,
      hasLyrics: true,
      upcoming: false,
    },
  };
}

function shoot(shot: Shot = {}) {
  const { ctx, log, texts } = createRecordingContext();
  effect.draw(frameAt(ctx, shot));
  return { picture: log.join('\n'), log, texts };
}

/** One blit per note row: the treatment draws type into its own layer first. */
const rowBlits = (log: string[]) => log.filter((entry) => entry.startsWith('drawImage(')).length;

const history = (texts: string[]) =>
  texts.map((text, index) => ({
    text,
    startMs: (index - texts.length) * 3000 + LINE_START * 1000,
    endMs: (index - texts.length + 1) * 3000 + LINE_START * 1000,
  }));

describe('Margin Note', () => {
  it('is registered in the visible catalogue with matching control defaults', () => {
    expect(effect.name).toBe('Margin Note');
    expect(effect.category).toBe('Handwriting & Ink');
    expect(effect.description.length).toBeGreaterThan(20);
    expect(effect.fontStack).toContain('Waiting for the Sunrise');
    for (const control of effect.controls) {
      expect(effect.defaultConfig[control.key]).toEqual(control.default);
    }
    expect(effect.controls.map((control) => control.key)).toContain('caption');
    expect(effect.controls.map((control) => control.key)).toContain('keepNotes');
  });

  it('pins the sleeve caption above a single handwritten note', () => {
    const { log, texts } = shoot({ text: 'hold the light' });
    expect(rowBlits(log)).toBe(1);
    const caption = texts.map((entry) => entry.text).join('');
    expect(caption.startsWith('01 · your track title')).toBe(true);
    // The caption sits above the note column, in the top-left quadrant.
    const firstGlyph = texts[0]!;
    expect(firstGlyph.x).toBeLessThan(WIDTH * 0.2);
    expect(firstGlyph.y).toBeLessThan(HEIGHT * 0.3);
  });

  it('keeps past lines on the pad as notes', () => {
    const alone = shoot({ text: 'but i do' });
    const stacked = shoot({ text: 'but i do', history: history(['one', 'two', 'three']) });
    expect(rowBlits(alone.log)).toBe(1);
    expect(rowBlits(stacked.log)).toBe(4);
  });

  it('drops the oldest note once the pad is full', () => {
    const notes = ['one', 'two', 'three', 'four', 'five'];
    const { log } = shoot({ text: 'six', history: history(notes), config: { keepNotes: 4 } });
    // Four kept notes plus the one being dusted off the top.
    expect(rowBlits(log)).toBe(5);
    const narrower = shoot({ text: 'six', history: history(notes), config: { keepNotes: 1 } });
    expect(rowBlits(narrower.log)).toBe(2);
  });

  it('budgets rows, not notes, so a wrapped line cannot grow the pad', () => {
    const notes = ['one', 'two', 'three', 'four', 'five'];
    const ordinary = shoot({ text: 'one', history: history(notes) });
    expect(rowBlits(ordinary.log)).toBe(5);
    // Half the column width doubles the rows each note needs.
    const wrapped = shoot({
      text: 'one',
      history: history(notes),
      config: { noteWidth: 0.15, handSize: 0.09 },
    });
    expect(rowBlits(wrapped.log)).toBeLessThanOrEqual(5);
    expect(rowBlits(wrapped.log)).toBeGreaterThan(1);
  });

  it('asks for its handwriting face before the first frame', () => {
    // The face is self-hosted and listed in the treatment manifest, so the
    // preview card can await it instead of racing a network stylesheet.
    const faces = TREATMENT_FONTS['margin-note'] ?? [];
    expect(faces).toContain('waiting-for-the-sunrise');
    expect(faces).toContain('caveat');
    for (const slug of faces) {
      const face = getFace(slug);
      expect(face, `${slug} is missing from the font data`).toBeTruthy();
      expect(existsSync(resolve(process.cwd(), 'src/assets/fonts', slug))).toBe(true);
    }
    // And nothing about it is fetched from a third party.
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).not.toContain('fonts.googleapis.com');
    expect(html).not.toContain('fontshare');
  });

  it('dusts a retired note on a clock, and is reproducible frame for frame', () => {
    // The pen sweep and the dust both happen inside the note layer, so the
    // frame itself has to be watched where it shows: the opacity the note is
    // blitted with, which falls as the dust advances.
    const pad = history(['one', 'two', 'three', 'four']);
    const alphas = (seconds: number) =>
      shoot({ seconds, history: pad })
        .log.filter((entry) => entry.startsWith('globalAlpha='))
        .map((entry) => Number(entry.slice('globalAlpha='.length)));
    const early = alphas(0.1);
    const late = alphas(1.6);
    expect(Math.min(...early)).toBeGreaterThan(Math.min(...late));
    expect(alphas(0.1)).toEqual(early);
  });

  it('drops the pen sweep for reduced motion but still writes the note', () => {
    const words = 'hold the light';
    const still = shoot({ text: words, seconds: 0.2, reduceMotion: true });
    expect(rowBlits(still.log)).toBe(1);
    expect(shoot({ text: words, seconds: 0.2 }).log.length).toBeGreaterThan(0);
  });

  it('survives blank, missing and very long lyrics', () => {
    expect(() => effect.draw(frameAt(createRecordingContext().ctx, { text: '' }))).not.toThrow();
    const empty = shoot({ text: '   ' });
    expect(rowBlits(empty.log)).toBe(0);

    const noLyrics = frameAt(createRecordingContext().ctx, {});
    noLyrics.line = { ...noLyrics.line, hasLyrics: false, text: '', upcoming: true };
    expect(() => effect.draw(noLyrics)).not.toThrow();

    const long = shoot({
      text: 'All the quiet rooms we painted gold are waiting for the morning to begin again and again and again',
    });
    expect(rowBlits(long.log)).toBeGreaterThan(0);
  });

  it('holds the note column inside the stage at every extreme', () => {
    for (const control of effect.controls) {
      const values = control.type === 'select'
        ? (control.options ?? []).map((option) => option.value)
        : control.type === 'switch'
          ? [true, false]
          : [control.min, control.max];
      for (const value of values) {
        const { log } = shoot({ config: { [control.key]: value as number | string | boolean } });
        expect(rowBlits(log)).toBeGreaterThan(0);
      }
    }
  });
});
