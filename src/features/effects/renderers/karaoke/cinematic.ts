/**
 * Cinematic Lyrics.
 *
 * A restrained, title-sequence treatment: a dark vignette, fine frame marks,
 * staggered word entrances and a small expressive lift on the active word.
 * All motion is a pure function of the lyric clock, so scrubbing and export
 * produce the same frame as live preview.
 */
import type { LayerConfig } from '@/domain/project';
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber } from '@/engine/contracts';
import { drawTrackedText, fontSpec, withAlpha } from '@/engine/text';
import { alignmentX, drawFrameMarks } from '../../shared';
import {
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  INTENSITY_CONTROL,
  PROGRESS_CONTROL,
  SYNC_CONTROL,
  UPCOMING_CONTROL,
  drawWord,
  drawWordGhost,
  karaokeEnv,
  layoutKaraoke,
} from './timing';
import { clamp01, easeOutCubic, finishStage, readStageConfig } from './stage';

const CINEMATIC_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  {
    key: 'entrance',
    label: 'Word entrance',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.65,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Motion',
  },
  {
    key: 'tracking',
    label: 'Cinematic tracking',
    type: 'slider',
    min: -0.04,
    max: 0.18,
    step: 0.005,
    default: 0.025,
    format: (value: number) => `${value.toFixed(3)} em`,
    group: 'Typography',
  },
  {
    key: 'vignette',
    label: 'Vignette',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.65,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Stage',
  },
  {
    key: 'sustain',
    label: 'Sustained notes',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.65,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Motion',
  },
  {
    key: 'context',
    label: 'Context lines',
    type: 'switch',
    default: true,
    group: 'Stage',
  },
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
];

/** Draw a neighbouring line without disturbing the active word clock. */
function drawContextLine(
  frame: LyricFrame,
  text: string,
  y: number,
  alpha: number,
  colour: string,
): void {
  if (!text.trim() || alpha <= 0.005) return;
  const layout = layoutKaraoke(frame, { text, maxWidthFraction: 0.78, maxLines: 2, sizeMultiplier: 0.58 });
  if (!layout) return;
  const { ctx, width, typography } = frame;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = fontSpec(layout.sizePx, layout.weight, layout.stack);
  ctx.fillStyle = colour;
  layout.layout.lines.forEach((line, index) => {
    const baseline = y - layout.layout.totalHeight / 2 + layout.layout.lineHeightPx * (index + 0.5) + layout.sizePx * 0.34;
    drawTrackedText(
      ctx,
      line,
      alignmentX(typography.align, width),
      baseline,
      layout.trackingPx,
      typography.align,
      colour,
    );
  });
  ctx.restore();
}

export const CINEMATIC_LYRICS_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-cinematic',
  name: 'Cinematic Lyrics',
  description: 'Premium cinematic typography with elegant line transitions, expressive word entrances and sustained-note emphasis.',
  category: 'Typography',
  wordSync: true,
  previewCycle: 6,
  controls: CINEMATIC_CONTROLS,
  defaultConfig: configFromControls(CINEMATIC_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const trackingBoost = readNumber(frame.config, 'tracking', 0.025);
    const env = karaokeEnv(frame, { offsetMs: stage.offsetMs, trackingBoost });
    if (!env) return;
    const { ctx, width, height, typography } = frame;
    const entrance = readNumber(frame.config, 'entrance', 0.65);
    const vignetteAmount = readNumber(frame.config, 'vignette', 0.65);
    const showContext = readBoolean(frame.config, 'context', true);
    const size = env.layout.sizePx;
    const elapsed = Math.max(0, env.layout.elapsed);

    finishStage(frame, env, {
      scrim: 0.22,
      halo: true,
      intensity: stage.intensity * 0.45,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: 0,
      harmony: null,
    });

    // A soft optical vignette and a pair of restrained title-safe marks give
    // the type a film-frame finish without hiding the background.
    if (vignetteAmount > 0.001) {
      const vignette = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.18,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72,
      );
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(0.72, `rgba(0,0,0,${0.08 * vignetteAmount})`);
      vignette.addColorStop(1, `rgba(0,0,0,${0.52 * vignetteAmount})`);
      ctx.save();
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    drawFrameMarks(frame, typography.color, 0.22 + stage.intensity * 0.12, 0.045);

    const pitch = Math.min(size * 2.2, height * 0.2);
    if (showContext && !env.upcoming) {
      const previous = env.line.previousLines?.[0] ?? env.line.previousText;
      drawContextLine(frame, previous, env.layout.anchor - pitch, 0.2, withAlpha(env.color, 0.7));
    }
    if (showContext && stage.upcoming) {
      const next = env.upcoming
        ? env.line.nextLines?.[1] ?? ''
        : env.line.nextLines?.[0] ?? env.line.nextText;
      const nextY = env.upcoming ? env.layout.anchor + size * 1.8 : env.layout.anchor + pitch;
      drawContextLine(frame, next, nextY, 0.24, withAlpha(env.color, 0.7));
    }

    drawWordGhost(env, 0.2);

    env.words.forEach((word, index) => {
      const local = frame.reduceMotion
        ? 1
        : easeOutCubic((elapsed - index * 0.035) / 0.42);
      const entranceAmount = entrance * (1 - local);
      const active = word.state === 'active';
      const held = active && !frame.reduceMotion && stage.sustain > 0.01 && word.endMs - word.startMs >= 900;
      const heldPulse = held ? 0.018 * Math.sin(env.t / 250) * stage.sustain : 0;
      const progress = active ? word.progress : word.state === 'sung' ? 1 : 0;
      const expressive = active && !frame.reduceMotion
        ? Math.sin(progress * Math.PI) * 0.025 * stage.intensity
        : 0;
      const alpha = word.state === 'upcoming' ? 0.32 : Math.max(0.08, local);
      drawWord(env, word, {
        fill: word.state === 'sung' ? env.color : active ? env.accent : withAlpha(env.color, 0.34),
        alpha,
        offsetY: entranceAmount * size * 0.32 - expressive * size,
        offsetX: (index % 2 === 0 ? -1 : 1) * entranceAmount * size * 0.025,
        rotate: active && !frame.reduceMotion ? expressive * 0.12 : 0,
        scale: 1 + heldPulse + expressive,
        glow: active
          ? { colour: env.accent, blur: size * 0.32 * (0.3 + stage.intensity * 0.7) }
          : undefined,
      });
    });

    // A fine cinematic rule under the active word, rather than a flashy effect.
    const active = env.words.find((word) => word.state === 'active');
    if (active) {
      const y = active.baseline + size * 0.22;
      ctx.save();
      ctx.strokeStyle = withAlpha(env.accent, 0.72);
      ctx.lineWidth = Math.max(1, size * 0.012);
      ctx.beginPath();
      ctx.moveTo(active.x, y);
      ctx.lineTo(active.x + active.width * clamp01(active.progress), y);
      ctx.stroke();
      ctx.restore();
    }
  },
};
