/**
 * Bouncing Ball, Word Highlight and Syllable Highlight.
 *
 * The bouncing ball is the oldest karaoke cue: a indicator that travels along
 * the line to the syllable being sung. Word and syllable highlight are the
 * same idea reduced to pure illumination, at word and syllable granularity.
 */
import type { LayerConfig } from '@/domain/project';
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber } from '@/engine/contracts';
import { withAlpha } from '@/engine/text';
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
  type KaraokeEnv,
} from './timing';
import {
  clamp01,
  easeInOutCubic,
  finishStage,
  readStageConfig,
} from './stage';

/* ------------------------------------------------------------ bouncing ball */

const BALL_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  {
    key: 'ballSize',
    label: 'Ball size',
    type: 'slider',
    min: 0.5,
    max: 2,
    step: 0.05,
    default: 1,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Ball',
  },
  {
    key: 'bounce',
    label: 'Bounce',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.55,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Ball',
  },
  {
    key: 'trail',
    label: 'Trail',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.5,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Ball',
  },
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
  SUSTAIN_CONTROL,
];

interface BallPoint {
  x: number;
  y: number;
}

/** Where the ball should be at `t`: on the word being sung, or gliding across a gap. */
function ballPoint(env: KaraokeEnv, t: number): BallPoint | null {
  const { words } = env;
  if (words.length === 0) return null;
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index]!;
    if (t < word.endMs) {
      if (t >= word.startMs) {
        const progress = clamp01((t - word.startMs) / Math.max(1, word.endMs - word.startMs));
        return { x: word.x + word.width * progress, y: word.baseline };
      }
      const previous = words[index - 1];
      const gapStart = previous ? previous.endMs : word.startMs;
      const span = Math.max(1, word.startMs - gapStart);
      const progress = easeInOutCubic((t - gapStart) / span);
      const startX = previous ? previous.x + previous.width : word.x;
      const startY = previous?.baseline ?? word.baseline;
      return {
        x: startX + (word.x - startX) * progress,
        y: startY + (word.baseline - startY) * progress,
      };
    }
  }
  const last = words[words.length - 1]!;
  return { x: last.x + last.width, y: last.baseline };
}

export const BOUNCING_BALL_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-bouncing-ball',
  name: 'Bouncing Ball',
  description: 'A glowing indicator that travels across the lyrics to the syllable being sung, with a motion trail.',
  category: 'Typography',
  wordSync: true,
  previewCycle: 4,
  controls: BALL_CONTROLS,
  defaultConfig: configFromControls(BALL_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const env = karaokeEnv(frame, { offsetMs: stage.offsetMs });
    if (!env) return;
    const { words, t } = env;
    const size = env.layout.sizePx;
    const ballSize = readNumber(frame.config, 'ballSize', 1);
    const bounce = readNumber(frame.config, 'bounce', 0.55);
    const trail = readNumber(frame.config, 'trail', 0.5);
    const activeWord = words.find((word) => word.state === 'active');
    const held = activeWord && !frame.reduceMotion && stage.sustain > 0.01 && activeWord.endMs - activeWord.startMs >= 900;
    const sustainPulse = held ? 0.5 + 0.5 * Math.sin(t / 240) : 0;

    finishStage(frame, env, {
      scrim: 0.24,
      halo: true,
      intensity: stage.intensity,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: stage.upcoming ? 2 : 0,
      harmony: null,
    });

    for (const word of words) {
      const active = word.state === 'active';
      drawWord(env, word, {
        fill: word.state === 'sung' ? env.color : active ? env.accent : withAlpha(env.color, 0.3),
        glow: active
          ? { colour: env.accent, blur: size * 0.24 * (0.4 + stage.intensity * 0.6) }
          : undefined,
      });
    }

    const point = ballPoint(env, t);
    if (!point) return;
    const { ctx, width, height } = frame;
    const radius = Math.max(5, Math.min(Math.min(width, height) * 0.012 * ballSize, size * 0.34)) * (held ? 1 + sustainPulse * 0.12 * stage.sustain : 1);
    const bob = frame.reduceMotion ? 0 : Math.abs(Math.sin(t / 190)) * size * 0.09 * bounce * (held ? 1 + stage.sustain * 0.35 : 1);
    const y = point.y - size * 1.12 - bob;

    ctx.save();
    // Trail: earlier positions, faintest first.
    if (trail > 0.01 && !frame.reduceMotion) {
      for (let ghost = 3; ghost >= 1; ghost -= 1) {
        const past = ballPoint(env, t - ghost * 42);
        if (!past) continue;
        const alpha = trail * 0.22 * (1 - ghost / 4);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = env.accent;
        ctx.beginPath();
        ctx.arc(past.x, past.y - size * 1.12, radius * (0.7 - ghost * 0.1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Contact shadow on the type, then the ball itself.
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(point.x, point.y - size * 0.06, radius * 0.9, radius * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    const body = ctx.createRadialGradient(
      point.x - radius * 0.35,
      y - radius * 0.4,
      radius * 0.1,
      point.x,
      y,
      radius,
    );
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.35, env.accent);
    body.addColorStop(1, withAlpha(env.accent, 0.85));
    ctx.shadowColor = env.accent;
    ctx.shadowBlur = radius * 1.1;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(point.x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(point.x - radius * 0.32, y - radius * 0.36, radius * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};

/* ------------------------------------------------------------ word highlight */

const HIGHLIGHT_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  {
    key: 'scale',
    label: 'Highlight scale',
    type: 'slider',
    min: 0,
    max: 0.2,
    step: 0.005,
    default: 0.06,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Highlight',
  },
  {
    key: 'glow',
    label: 'Glow',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.7,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Highlight',
  },
  {
    key: 'spotlight',
    label: 'Spotlight',
    type: 'switch',
    default: true,
    hint: 'A pool of light behind the active word.',
    group: 'Highlight',
  },
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
  SUSTAIN_CONTROL,
];

export const WORD_HIGHLIGHT_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-word-highlight',
  name: 'Word Highlight',
  description: 'Individual words illuminate as they are sung, with a spotlight and a settled, already-sung state.',
  category: 'Typography',
  wordSync: true,
  previewCycle: 4,
  controls: HIGHLIGHT_CONTROLS,
  defaultConfig: configFromControls(HIGHLIGHT_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const env = karaokeEnv(frame, { offsetMs: stage.offsetMs });
    if (!env) return;
    const { words, t } = env;
    const size = env.layout.sizePx;
    const scale = readNumber(frame.config, 'scale', 0.06);
    const glow = readNumber(frame.config, 'glow', 0.7);
    const spotlight = readBoolean(frame.config, 'spotlight', true);

    finishStage(frame, env, {
      scrim: 0.24,
      halo: true,
      intensity: stage.intensity,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: stage.upcoming ? 2 : 0,
      harmony: null,
    });

    drawWordGhost(env, 0.28);

    const active = words.find((word) => word.state === 'active');
    if (active && spotlight) {
      const { ctx } = env;
      const pad = size * 0.35;
      const pool = ctx.createRadialGradient(
        active.centerX,
        active.baseline - size * 0.3,
        0,
        active.centerX,
        active.baseline - size * 0.3,
        Math.max(active.width, size) * 1.4,
      );
      pool.addColorStop(0, withAlpha(env.accent, 0.16 + 0.12 * glow));
      pool.addColorStop(1, withAlpha(env.accent, 0));
      ctx.save();
      ctx.fillStyle = pool;
      ctx.fillRect(
        active.centerX - active.width * 1.6 - pad,
        active.baseline - size * 1.6,
        active.width * 3.2 + pad * 2,
        size * 2.4,
      );
      ctx.restore();
    }

    for (const word of words) {
      const isActive = word.state === 'active';
      const sustained =
        isActive && !frame.reduceMotion && stage.sustain > 0.01 && word.endMs - word.startMs >= 900;
      const pulse = sustained ? 1 + 0.03 * Math.sin(t / 260) * stage.sustain : 1;
      drawWord(env, word, {
        fill: word.state === 'sung' ? env.color : isActive ? env.accent : withAlpha(env.color, 0.3),
        alpha: word.state === 'upcoming' ? 0.9 : 1,
        glow: isActive && glow > 0.01
          ? { colour: env.accent, blur: size * 0.42 * glow * (0.4 + stage.intensity * 0.6) }
          : undefined,
        scale: isActive ? 1 + scale * pulse : 1,
      });
    }
  },
};

/* --------------------------------------------------------- syllable highlight */

const SYLLABLE_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  {
    key: 'split',
    label: 'Split words into syllables',
    type: 'switch',
    default: true,
    hint: 'Turn off to highlight whole words instead.',
    group: 'Syllables',
  },
  {
    key: 'glow',
    label: 'Glow',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.7,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Syllables',
  },
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
  SUSTAIN_CONTROL,
];

export const SYLLABLE_HIGHLIGHT_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-syllable-highlight',
  name: 'Syllable Highlight',
  description: 'Syllable-level highlighting for rapid vocals, rap and complex passages.',
  category: 'Typography',
  wordSync: true,
  previewCycle: 4,
  controls: SYLLABLE_CONTROLS,
  defaultConfig: configFromControls(SYLLABLE_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const split = readBoolean(frame.config, 'split', true);
    const env = karaokeEnv(frame, { offsetMs: stage.offsetMs, syllables: split });
    if (!env) return;
    const size = env.layout.sizePx;
    const glow = readNumber(frame.config, 'glow', 0.7);

    finishStage(frame, env, {
      scrim: 0.26,
      halo: true,
      intensity: stage.intensity,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: stage.upcoming ? 2 : 0,
      harmony: null,
    });

    // The whole line stays legible; syllables light up in sequence.
    drawWordGhost(env, 0.22);

    const units = split ? env.syllables : env.words;
    for (const unit of units) {
      const isActive = unit.state === 'active';
      const held = isActive && !frame.reduceMotion && stage.sustain > 0.01 && unit.endMs - unit.startMs >= 900;
      const sustainPulse = held ? 0.5 + 0.5 * Math.sin(env.t / 240) : 0;
      drawWord(env, unit, {
        fill: unit.state === 'sung' ? env.color : isActive ? env.accent : withAlpha(env.color, 0.34),
        glow: isActive && glow > 0.01
          ? { colour: env.accent, blur: size * 0.4 * glow * (0.4 + stage.intensity * 0.6) * (held ? 0.8 + sustainPulse * 0.45 : 1) }
          : undefined,
      });
    }
  },
};
