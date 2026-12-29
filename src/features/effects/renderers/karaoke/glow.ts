/**
 * Neon Glow.
 *
 * Dark room, lit type: the word being sung burns in the accent with a layered
 * neon halo, already-sung words settle to a steady glow, and the rest of the
 * line waits in the dark. A hairline of light runs under the active word.
 */
import type { LayerConfig } from '@/domain/project';
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readNumber } from '@/engine/contracts';
import { drawTrackedText, fontSpec, withAlpha } from '@/engine/text';
import {
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  INTENSITY_CONTROL,
  PROGRESS_CONTROL,
  SYNC_CONTROL,
  UPCOMING_CONTROL,
  drawWord,
  karaokeEnv,
  type KaraokeEnv,
  type WordLike,
} from './timing';
import { finishStage, readStageConfig } from './stage';

const NEON_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  {
    key: 'glow',
    label: 'Neon glow',
    type: 'slider',
    min: 0,
    max: 1.4,
    step: 0.01,
    default: 0.9,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Neon',
  },
  {
    key: 'flicker',
    label: 'Flicker',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.25,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Neon',
  },
  {
    key: 'sustain',
    label: 'Sustained notes',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.7,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Neon',
  },
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
];

/** One neon pass: a coloured halo under a hot core. */
function drawNeonWord(env: KaraokeEnv, word: WordLike, colour: string, glow: number, flicker: number): void {
  const { ctx } = env;
  const size = env.layout.sizePx;
  ctx.save();
  ctx.font = fontSpec(size, env.layout.weight, env.layout.stack);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = withAlpha(colour, 0.9);
  ctx.shadowBlur = size * 0.55 * glow * flicker;
  ctx.fillStyle = withAlpha(colour, 0.55);
  drawTrackedText(ctx, word.text, word.x, word.baseline, env.layout.trackingPx, 'left', withAlpha(colour, 0.55));
  ctx.shadowBlur = size * 0.16 * glow * flicker;
  drawTrackedText(ctx, word.text, word.x, word.baseline, env.layout.trackingPx, 'left', withAlpha('#ffffff', 0.5 + 0.2 * flicker));
  ctx.restore();
}

export const NEON_GLOW_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-neon-glow',
  name: 'Neon Glow',
  description: 'Active lyrics illuminate with layered neon lighting, a hot core and a glow that follows the vocal.',
  category: 'Neon & Light',
  wordSync: true,
  previewCycle: 4,
  controls: NEON_CONTROLS,
  defaultConfig: configFromControls(NEON_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const env = karaokeEnv(frame, { offsetMs: stage.offsetMs });
    if (!env) return;
    const { ctx, words, t } = env;
    const size = env.layout.sizePx;
    const glow = readNumber(frame.config, 'glow', 0.9);
    const flickerAmount = readNumber(frame.config, 'flicker', 0.25);

    finishStage(frame, env, {
      scrim: 0.3,
      halo: true,
      intensity: stage.intensity,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: stage.upcoming ? 2 : 0,
      harmony: null,
    });

    // A dark room with a coloured pool, so the neon has something to reflect.
    const pool = ctx.createRadialGradient(
      frame.width / 2,
      env.layout.anchor,
      0,
      frame.width / 2,
      env.layout.anchor,
      Math.min(frame.width, frame.height) * 0.55,
    );
    pool.addColorStop(0, withAlpha(env.accent, 0.06 + 0.05 * glow));
    pool.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, frame.width, frame.height);
    ctx.restore();

    const flicker = frame.reduceMotion
      ? 1
      : 1 - flickerAmount * 0.35 + flickerAmount * 0.35 * Math.sin(t / 90) * Math.sin(t / 37 + 1.3);

    for (const word of words) {
      if (word.state === 'upcoming') {
        drawWord(env, word, { fill: withAlpha(env.color, 0.16) });
        continue;
      }
      const active = word.state === 'active';
      const held = active && stage.sustain > 0.01 && word.endMs - word.startMs >= 900;
      const strength = (active ? 1 : 0.55) * glow * (held ? 0.85 + 0.3 * Math.sin(t / 240) * stage.sustain : 1);
      drawNeonWord(env, word, active ? env.accent : env.color, strength, flicker);
    }

    // A tube of light under the active word.
    const active = words.find((word) => word.state === 'active');
    if (active) {
      const y = active.baseline + size * 0.18;
      ctx.save();
      ctx.strokeStyle = withAlpha(env.accent, 0.9);
      ctx.shadowColor = env.accent;
      ctx.shadowBlur = size * 0.4 * glow * flicker;
      ctx.lineWidth = Math.max(1.5, size * 0.025);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(active.x - size * 0.06, y);
      ctx.lineTo(active.x + active.width + size * 0.06, y);
      ctx.stroke();
      ctx.restore();
    }
  },
};
