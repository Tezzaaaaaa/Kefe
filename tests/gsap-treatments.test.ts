/// <reference types="gsap" />
import { gsap } from 'gsap/gsap-core';
import { describe, expect, it } from 'vitest';
import { defaultTypography, type LayerConfig, type TypographySettings } from '@/domain/project';
import { createSilentBands, type LyricFrame, type LyricRenderer } from '@/engine/contracts';
import { listLyricEffects } from '@/engine/registries';
import { MAX_CHOREOGRAPHIES } from '@/features/effects/renderers/gsap/timeline';
import { drawBlock, prepareLine } from '@/features/effects/shared';
import { effectPreviewFrame } from '@/features/libraries/previewFrames';
import { ensureRenderersRegistered } from '@/features/registry';
import { fontStackFor } from '@/features/typography/fonts';
import { createRecordingContext, type DrawnText } from './helpers/canvas';

ensureRenderersRegistered();

const TREATMENTS = listLyricEffects().filter((effect) => effect.id.startsWith('gsap-'));
const WIDTH = 1920;
const HEIGHT = 1080;
const LINE_START = 1;
const LONG_LINE = 'All the quiet rooms we painted gold are waiting for the morning to begin again';

interface Shot {
  config?: LayerConfig;
  text?: string;
  /** Length of the line in seconds. */
  length?: number;
  beat?: number;
  typography?: Partial<TypographySettings>;
  reduceMotion?: boolean;
}

function frameAt(ctx: CanvasRenderingContext2D, seconds: number, shot: Shot): LyricFrame {
  const length = shot.length ?? 4;
  const typography = { ...defaultTypography(), ...shot.typography };
  return {
    ctx,
    width: WIDTH,
    height: HEIGHT,
    time: LINE_START + seconds,
    duration: 60,
    audio: { ...createSilentBands(), beat: shot.beat ?? 0 },
    config: shot.config ?? {},
    typography,
    fontStack: fontStackFor(typography.familyId),
    video: null,
    reduceMotion: shot.reduceMotion ?? false,
    line: {
      text: shot.text ?? 'Hold the light',
      previousText: '',
      nextText: '',
      index: 1,
      progress: seconds / length,
      startMs: LINE_START * 1000,
      endMs: (LINE_START + length) * 1000,
      hasLyrics: true,
      upcoming: false,
    },
  };
}

function shoot(effect: LyricRenderer, seconds: number, shot: Shot = {}): { picture: string; texts: DrawnText[] } {
  const { ctx, log, texts } = createRecordingContext();
  effect.draw(frameAt(ctx, seconds, { ...shot, config: { ...effect.defaultConfig, ...shot.config } }));
  return { picture: log.join('\n'), texts };
}

/** Every value a control can usefully take: all options, both ends of a slider. */
function settings(effect: LyricRenderer): { key: string; values: LayerConfig[string][] }[] {
  return effect.controls.map((control) => ({
    key: control.key,
    values:
      control.type === 'select'
        ? (control.options ?? []).map((option) => option.value)
        : control.type === 'switch'
          ? [true, false]
          : [control.min!, control.default, control.max!],
  }));
}

const variants = (effect: LyricRenderer): LayerConfig[] =>
  settings(effect).flatMap(({ key, values }) => values.map((value) => ({ [key]: value })));

const moments = (count: number, length: number): number[] =>
  Array.from({ length: count }, (_, index) => (index / (count - 1)) * length);

const placed = (texts: DrawnText[]) =>
  texts
    .filter((drawn) => drawn.alpha > 0.01)
    .map((drawn) => `${drawn.text} ${drawn.x.toFixed(1)} ${drawn.y.toFixed(1)} ${drawn.rotation.toFixed(3)} ${drawn.scale.toFixed(3)}`)
    .sort();

describe('GSAP treatments', () => {
  it('are filed under Typography in the five-category library', () => {
    expect(TREATMENTS.every((effect) => effect.category === 'Typography')).toBe(true);
    expect(TREATMENTS.map((effect) => effect.id)).toEqual([
      'gsap-choreography',
      'gsap-flight-path',
      'gsap-trampoline',
      'gsap-reflow',
      'gsap-mosaic',
      'gsap-blowout',
    ]);
  });

  describe.each(TREATMENTS.map((effect) => [effect.name, effect] as const))('%s', (_name, effect) => {
    it('draws the same frame whichever way the playhead arrived', () => {
      const length = 2.7;
      const times = moments(14, length);
      for (const config of [{}, ...variants(effect)]) {
        const played = times.map((time) => shoot(effect, time, { config, length, beat: 0.5 }).picture);
        const visits = [...times.keys()].reverse().concat([3, 11, 0, 8, 1, 13, 5]);
        for (const index of visits) {
          const scrubbed = shoot(effect, times[index]!, { config, length, beat: 0.5 }).picture;
          expect(scrubbed === played[index], `${JSON.stringify(config)} at ${times[index]!.toFixed(2)} s`).toBe(true);
        }
      }
    });

    it('draws the same frame whatever was drawn before it', () => {
      const times = [0.2, 0.7, 3.8];
      const look = (shot: Shot) => times.map((time) => shoot(effect, time, shot).picture).join('\n');
      const forgetTimelines = () => {
        for (let extra = 0; extra <= MAX_CHOREOGRAPHIES; extra += 1) shoot(effect, 0.5, { text: 'a', length: 5 + extra / 10 });
      };
      const left: Shot = { typography: { align: 'left' } };
      const right: Shot = { typography: { align: 'right' } };
      const pairs: [before: Shot, shot: Shot][] = [
        ...variants(effect).map((config): [Shot, Shot] => [{}, { config }]),
        [{}, { typography: { color: '#00ff00' } }],
        [{}, { typography: { accentColor: '#00ff00' } }],
        [{}, { length: 2.5 }],
        [{}, { text: 'Hold the light until morning' }],
        [{}, left],
        // One more letter in the same width, then the same letters in less width.
        [{}, { text: 'Hold thelights' }],
        [left, { ...left, text: 'Hold thelight' }],
        [right, { ...right, text: 'Hold thelight' }],
      ];
      for (const [before, shot] of pairs) {
        forgetTimelines();
        const alone = look(shot);
        forgetTimelines();
        look(before);
        // A cache key that misses a value would hand back the timeline of `before`.
        expect(look(shot) === alone, JSON.stringify([before, shot])).toBe(true);
      }
    });

    it('rests exactly where the shared typography puts the line', () => {
      const looks: Shot[] = [
        {},
        { text: LONG_LINE },
        { typography: { align: 'left', position: 'upper', tracking: 0.1 } },
        { text: LONG_LINE, typography: { align: 'right', position: 'lower', casing: 'upper', lineHeight: 1.4 } },
      ];
      for (const look of looks) {
        const { ctx, texts } = createRecordingContext();
        const frame = frameAt(ctx, 5, { ...look, length: 10 });
        drawBlock(frame, prepareLine(frame, { maxWidthFraction: 0.82, maxLines: 3 }), { fill: '#fff' });
        const expected = placed(texts.filter((drawn) => drawn.text.trim().length > 0));
        expect(expected.length).toBeGreaterThan(0);
        expect(placed(shoot(effect, 5, { ...look, length: 10 }).texts)).toEqual(expected);
      }
    });

    it('has no control that does nothing', () => {
      const times = moments(24, 4);
      for (const { key, values } of settings(effect)) {
        const pictures = values.map((value) =>
          times.map((time) => shoot(effect, time, { config: { [key]: value }, beat: 0.8, text: 'Hold the light until morning' }).picture).join('\n'),
        );
        expect(new Set(pictures).size, `${key}: ${values.join(', ')}`).toBe(new Set(values).size);
      }
    });

    it('is gone by the time the next line starts, unless told to stay', () => {
      const stays = (config: LayerConfig) => config.exit === 'none' || config.exit === false;
      for (const config of [{}, ...variants(effect)].filter((candidate) => !stays(candidate))) {
        const left = shoot(effect, 4, { config }).texts.filter(
          (drawn) => drawn.alpha > 0.01 && drawn.x > -100 && drawn.x < WIDTH && drawn.y > 0 && drawn.y < HEIGHT + 100,
        );
        expect(left, JSON.stringify(config)).toEqual([]);
      }
    });

    it('holds the finished line long enough to read, even on a quick one', () => {
      const length = 0.9;
      const resting = placed(shoot(effect, 5, { length: 10 }).texts);
      const times = moments(181, length);
      const share = (visible: (drawn: DrawnText) => boolean) =>
        times.filter((time) => placed(shoot(effect, time, { length }).texts.filter(visible)).join() === resting.join()).length / times.length;
      expect(share((drawn) => drawn.alpha > 0.99)).toBeGreaterThan(0.28);
      // And for most of that time with no ghost of a trail behind it.
      expect(share(() => true)).toBeGreaterThan(0.2);
    });

    it('only fades under reduced motion', () => {
      const frames = moments(9, 4)
        .slice(1, -1)
        .map((time) => shoot(effect, time, { reduceMotion: true, beat: 1 }).texts);
      const resting = placed(shoot(effect, 5, { length: 10 }).texts);
      for (const texts of frames) expect(placed(texts)).toEqual(resting);
    });

    it('starts its library thumbnail from a clean stage', () => {
      const { ctx, log } = createRecordingContext();
      effectPreviewFrame(effect, 0)(ctx, 640, 360, 1);
      // The posh demo stage paints its full ink backdrop before the treatment
      // draws, so a thumbnail can never smear from a previous frame.
      expect(log[0]).toMatch(/^createRadialGradient\(243\.2,108,0,320,180,/);
      expect(log.slice(1, 3)).toEqual(['fillStyle=gradient(0 #191b22, 0.55 #101218, 1 #0a0b0f)', 'fillRect(0,0,640,360)']);
    });
  });

  it('leaves nothing running on the GSAP clock', () => {
    for (const effect of TREATMENTS) for (const config of variants(effect)) shoot(effect, 0.4, { config, length: 3.3 });
    // Counted, not listed: printing timelines in a failure exhausts the worker.
    expect(gsap.globalTimeline.getChildren().length).toBe(0);
  });

  it('moves a combining accent together with its letter', () => {
    const [choreography] = TREATMENTS;
    const { texts } = shoot(choreography!, 0.3, { text: 'Cafe\u0301 noir', config: { mask: false } });
    const letter = texts.find((drawn) => drawn.text === 'e');
    const accent = texts.find((drawn) => drawn.text === '\u0301');
    expect(letter).toBeDefined();
    expect(accent?.y).toBeCloseTo(letter!.y, 5);
    expect(accent?.alpha).toBe(letter!.alpha);
    expect(texts.some((drawn) => Math.abs(drawn.y - letter!.y) > 1)).toBe(true);
  });
});
