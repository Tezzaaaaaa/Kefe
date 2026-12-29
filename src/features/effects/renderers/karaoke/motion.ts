/**
 * Word Bounce and Typewriter.
 *
 * Word Bounce gives every word a spring as it is sung. Typewriter reveals the
 * line character by character, driven by the vocal clock rather than a fixed
 * typing speed, with a caret on the reveal head.
 */
import type { LayerConfig } from '@/domain/project';
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber } from '@/engine/contracts';
import { drawTrackedText, fontSpec, measureTracked, withAlpha } from '@/engine/text';
import {
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  INTENSITY_CONTROL,
  PROGRESS_CONTROL,
  SYNC_CONTROL,
  SUSTAIN_CONTROL,
  UPCOMING_CONTROL,
  drawWord,
  drawWordGhost,
  karaokeEnv,
} from './timing';
import { finishStage, readStageConfig } from './stage';

/* -------------------------------------------------------------- word bounce */

const BOUNCE_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  {
    key: 'bounce',
    label: 'Bounce',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.6,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Motion',
  },
  {
    key: 'lift',
    label: 'Lift',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.5,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Motion',
  },
  SUSTAIN_CONTROL,
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
];

export const WORD_BOUNCE_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-word-bounce',
  name: 'Word Bounce',
  description: 'Active words animate with a polished spring scale and a small hop as each one lands.',
  category: 'Typography',
  wordSync: true,
  previewCycle: 4,
  controls: BOUNCE_CONTROLS,
  defaultConfig: configFromControls(BOUNCE_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const env = karaokeEnv(frame, { offsetMs: stage.offsetMs });
    if (!env) return;
    const { words, t } = env;
    const size = env.layout.sizePx;
    const bounce = readNumber(frame.config, 'bounce', 0.6);
    const lift = readNumber(frame.config, 'lift', 0.5);
    const reduce = frame.reduceMotion;

    finishStage(frame, env, {
      scrim: 0.22,
      halo: true,
      intensity: stage.intensity,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: stage.upcoming ? 2 : 0,
      harmony: null,
    });

    drawWordGhost(env, 0.26);

    for (const word of words) {
      const active = word.state === 'active';
      const p = word.progress;
      // A damped oscillation over the word: it lands, rings, and settles.
      const osc = !reduce && p > 0 && p < 1 ? Math.exp(-3.1 * p) * Math.sin(p * Math.PI * 2.4) : 0;
      const held = active && !reduce && stage.sustain > 0.01 && word.endMs - word.startMs >= 900;
      const pulse = held ? 0.018 * Math.sin(t / 260) * stage.sustain : 0;
      const scale = 1 + bounce * 0.17 * osc + pulse;
      const offsetY = -Math.abs(osc) * size * 0.16 * lift;
      drawWord(env, word, {
        fill: word.state === 'sung' ? env.color : active ? env.accent : withAlpha(env.color, 0.3),
        glow: active
          ? { colour: env.accent, blur: size * 0.26 * (0.4 + stage.intensity * 0.6) }
          : undefined,
        scale,
        offsetY,
      });
    }
  },
};

/* -------------------------------------------------------------- typewriter */

const TYPEWRITER_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  {
    key: 'ghost',
    label: 'Upcoming ghost',
    type: 'slider',
    min: 0,
    max: 0.6,
    step: 0.01,
    default: 0.18,
    format: (value: number) => `${Math.round(value * 100)}%`,
    hint: 'How faintly the not-yet-sung words show through.',
    group: 'Typewriter',
  },
  {
    key: 'caret',
    label: 'Caret',
    type: 'switch',
    default: true,
    group: 'Typewriter',
  },
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
  SUSTAIN_CONTROL,
];

export const TYPEWRITER_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-typewriter',
  name: 'Typewriter',
  description: 'Words and characters progressively reveal in synchronisation with the vocals, caret on the reveal head.',
  category: 'Typography',
  wordSync: true,
  previewCycle: 5,
  controls: TYPEWRITER_CONTROLS,
  defaultConfig: configFromControls(TYPEWRITER_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const env = karaokeEnv(frame, { offsetMs: stage.offsetMs });
    if (!env) return;
    const { ctx, words, t } = env;
    const size = env.layout.sizePx;
    const ghost = readNumber(frame.config, 'ghost', 0.18);
    const caretOn = readBoolean(frame.config, 'caret', true);

    finishStage(frame, env, {
      scrim: 0.24,
      halo: true,
      intensity: stage.intensity * 0.6,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: stage.upcoming ? 2 : 0,
      harmony: null,
    });

    drawWordGhost(env, ghost);

    let headX: number | null = null;
    let headY = 0;
    ctx.save();
    ctx.font = fontSpec(size, env.layout.weight, env.layout.stack);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    for (const word of words) {
      const glyphs = Array.from(word.text);
      const revealed = Math.max(0, Math.min(glyphs.length, Math.floor(word.progress * glyphs.length + 0.0001)));
      const shown = glyphs.slice(0, revealed).join('');
      const active = word.state === 'active';
      const held = active && !frame.reduceMotion && stage.sustain > 0.01 && word.endMs - word.startMs >= 900;
      const sustainPulse = held ? 0.5 + 0.5 * Math.sin(t / 240) : 0;
      if (shown) {
        const fill = word.state === 'sung' ? env.color : active ? env.accent : env.color;
        ctx.fillStyle = fill;
        ctx.shadowColor = active ? env.accent : 'transparent';
        ctx.shadowBlur = active ? size * 0.22 * stage.intensity * (held ? 0.8 + sustainPulse * 0.45 : 1) : 0;
        drawTrackedText(ctx, shown, word.x, word.baseline, env.layout.trackingPx, 'left', fill);
        ctx.shadowBlur = 0;
      }
      if (active) {
        const width = measureTracked(ctx, shown, env.layout.trackingPx).width;
        headX = word.x + width + env.layout.trackingPx * 0.5;
        headY = word.baseline;
      }
    }
    ctx.restore();

    if (caretOn && headX !== null) {
      const blink = frame.reduceMotion ? 1 : 0.55 + 0.45 * Math.sin(t / 160);
      ctx.save();
      ctx.globalAlpha = Math.max(0.15, blink);
      ctx.strokeStyle = env.accent;
      ctx.shadowColor = env.accent;
      ctx.shadowBlur = size * 0.24;
      ctx.lineWidth = Math.max(1.5, size * 0.022);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(headX, headY - size * 0.86);
      ctx.lineTo(headX, headY + size * 0.12);
      ctx.stroke();
      ctx.restore();
    }
  },
};
