/**
 * Classic Karaoke and Progressive Fill.
 *
 * Both are word-by-word treatments built on the shared karaoke clock: sung
 * words in the project colour, the word being sung in the accent, upcoming
 * words held back. Classic snaps between those states; Progressive Fill wipes
 * the accent across each word as the vocal moves through it.
 */
import type { LayerConfig } from '@/domain/project';
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber } from '@/engine/contracts';
import { withAlpha } from '@/engine/text';
import { roundRectPath } from '../../shared';
import {
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  HARMONY_COLOUR_CONTROL,
  HARMONY_CONTROL,
  HARMONY_SOURCE_CONTROL,
  INTENSITY_CONTROL,
  PROGRESS_CONTROL,
  SYNC_CONTROL,
  SUSTAIN_CONTROL,
  UPCOMING_CONTROL,
  drawWord,
  drawWordFill,
  drawWordGhost,
  karaokeEnv,
  type KaraokeEnv,
  type PlacedWord,
} from './timing';
import {
  finishStage,
  harmonyColourOf,
  harmonySourceOf,
  parseSingerTag,
  readStageConfig,
} from './stage';

/** A short accent bar under the word being sung. */
function drawActiveMarker(env: KaraokeEnv, word: PlacedWord, colour: string): void {
  const { ctx } = env;
  const size = env.layout.sizePx;
  const y = word.baseline + size * 0.16;
  const width = Math.max(word.width * 0.9, size * 0.3);
  const x = word.centerX - width / 2;
  ctx.save();
  ctx.fillStyle = colour;
  ctx.shadowColor = colour;
  ctx.shadowBlur = size * 0.18;
  roundRectPath(ctx, x, y, width, Math.max(1.5, size * 0.02), size * 0.01);
  ctx.fill();
  ctx.restore();
}

const CLASSIC_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
  SUSTAIN_CONTROL,
  HARMONY_CONTROL,
  HARMONY_SOURCE_CONTROL,
  HARMONY_COLOUR_CONTROL,
];

export const CLASSIC_KARAOKE_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-classic',
  name: 'Classic Karaoke',
  description: 'Traditional word-by-word highlighting with a clear active word, dimmed upcoming words and an instrumental countdown.',
  category: 'Typography',
  wordSync: true,
  previewCycle: 4,
  controls: CLASSIC_CONTROLS,
  defaultConfig: configFromControls(CLASSIC_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const sourceLine = frame.line.text.trim() || (frame.line.upcoming ? frame.line.nextText : '');
    const tagged = parseSingerTag(sourceLine);
    const harmony = readBoolean(frame.config, 'harmony', false);
    const env = karaokeEnv(frame, {
      text: tagged.text,
      offsetMs: stage.offsetMs,
      wordTiming: true,
    });
    if (!env) return;
    const { words, t } = env;
    const size = env.layout.sizePx;
    const reduce = frame.reduceMotion;

    finishStage(frame, env, {
      scrim: 0.2 + stage.intensity * 0.08,
      halo: true,
      intensity: stage.intensity,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: stage.upcoming ? 2 : 0,
      harmony: harmony
        ? { source: harmonySourceOf(frame.config), colour: harmonyColourOf(frame.config, '#7dd3fc') }
        : null,
    });


    for (const word of words) {
      const active = word.state === 'active';
      const sung = word.state === 'sung';
      const fill = sung ? env.color : active ? env.accent : withAlpha(env.color, 0.3);
      const glow = active
        ? { colour: env.accent, blur: size * (0.18 + 0.3 * stage.intensity) }
        : undefined;
      // A held note breathes a little, so sustained vocals read as sustained.
      const sustained =
        active && !reduce && stage.sustain > 0.01 && word.endMs - word.startMs >= 900;
      const pulse = sustained ? 1 + 0.022 * Math.sin(t / 240) * stage.sustain : 1;
      drawWord(env, word, { fill, glow, scale: pulse });
    }

    const active = words.find((word) => word.state === 'active');
    if (active) drawActiveMarker(env, active, env.accent);
  },
};

const FILL_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  {
    key: 'feather',
    label: 'Fill softness',
    type: 'slider',
    min: 0,
    max: 0.6,
    step: 0.01,
    default: 0.2,
    format: (value: number) => `${Math.round(value * 100)}%`,
    hint: 'How soft the leading edge of the colour fill is.',
    group: 'Fill',
  },
  {
    key: 'glow',
    label: 'Fill glow',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.6,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Fill',
  },
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
  SUSTAIN_CONTROL,
];

export const PROGRESSIVE_FILL_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-progressive-fill',
  name: 'Progressive Fill',
  description: 'Smooth colour filling across each word in time with the vocals, with a bright leading edge.',
  category: 'Typography',
  wordSync: true,
  previewCycle: 4,
  controls: FILL_CONTROLS,
  defaultConfig: configFromControls(FILL_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const env = karaokeEnv(frame, { offsetMs: stage.offsetMs });
    if (!env) return;
    const { words } = env;
    const size = env.layout.sizePx;
    const feather = readNumber(frame.config, 'feather', 0.2);
    const glowAmount = readNumber(frame.config, 'glow', 0.6);

    finishStage(frame, env, {
      scrim: 0.22,
      halo: true,
      intensity: stage.intensity * 0.7,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: stage.upcoming ? 2 : 0,
      harmony: null,
    });

    // The whole line stays readable underneath; the fill is the vocal.
    drawWordGhost(env, 0.3);

    for (const word of words) {
      if (word.progress <= 0.001) continue;
      const active = word.state === 'active';
      const fillWidth = word.width * word.progress;
      const held = active && !frame.reduceMotion && stage.sustain > 0.01 && word.endMs - word.startMs >= 900;
      const sustainPulse = held ? 0.5 + 0.5 * Math.sin(env.t / 240) : 0;
      const glow = active && glowAmount > 0.01
        ? {
            colour: env.accent,
            blur: size * 0.32 * glowAmount * (0.4 + stage.intensity * 0.6) * (held ? 0.8 + sustainPulse * 0.45 : 1),
          }
        : undefined;
      drawWordFill(env, word, fillWidth, env.accent, feather, glow);
    }

    // A hairline caret exactly on the fill head, so the sync is legible.
    const active = words.find((word) => word.state === 'active');
    if (active) {
      const { ctx } = env;
      const x = active.x + active.width * active.progress;
      ctx.save();
      ctx.strokeStyle = withAlpha(env.accent, 0.9);
      ctx.shadowColor = env.accent;
      ctx.shadowBlur = size * 0.2;
      ctx.lineWidth = Math.max(1.5, size * 0.02);
      ctx.beginPath();
      ctx.moveTo(x, active.baseline - size * 0.95);
      ctx.lineTo(x, active.baseline + size * 0.2);
      ctx.stroke();
      ctx.restore();
    }
  },
};
