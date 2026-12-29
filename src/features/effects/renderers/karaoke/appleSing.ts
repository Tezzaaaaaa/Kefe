/**
 * Apple Music Sing.
 *
 * A focused, premium presentation: large active type, receding context rows,
 * spring line handoffs, per-word fill and optional two-voice colours. Every
 * position is derived from the composition clock, so preview, scrubbing and
 * recording share the same frame.
 */
import type { LayerConfig } from '@/domain/project';
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber, readString } from '@/engine/contracts';
import { drawTrackedText, fontSpec, withAlpha } from '@/engine/text';
import { alignmentX } from '../../shared';
import {
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  INTENSITY_CONTROL,
  PROGRESS_CONTROL,
  SYNC_CONTROL,
  UPCOMING_CONTROL,
  drawWord,
  drawWordFill,
  karaokeEnv,
  layoutKaraoke,
} from './timing';
import {
  clamp01,
  drawSingerBadge,
  finishStage,
  parseSingerTag,
  readStageConfig,
  springProgress,
} from './stage';

const APPLE_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  {
    key: 'duet',
    label: 'Duet voices',
    type: 'switch',
    default: false,
    hint: 'Colour the line by singer instead of using one voice colour.',
    group: 'Voices',
  },
  { key: 'singerAColor', label: 'Singer A colour', type: 'color', default: '#e5484d', group: 'Voices' },
  { key: 'singerBColor', label: 'Singer B colour', type: 'color', default: '#38bdf8', group: 'Voices' },
  { key: 'singerALabel', label: 'Singer A name', type: 'text', default: 'SINGER A', group: 'Voices' },
  { key: 'singerBLabel', label: 'Singer B name', type: 'text', default: 'SINGER B', group: 'Voices' },
  {
    key: 'sustain',
    label: 'Sustained notes',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.7,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Motion',
  },
  {
    key: 'blur',
    label: 'Depth blur',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.6,
    format: (value: number) => `${Math.round(value * 100)}%`,
    group: 'Motion',
  },
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
];

interface SpringParameters {
  frequency: number;
  decay: number;
}

/** Response of the row handoff, tuned by the gap before the line. */
function handoffSpring(gapMs: number): SpringParameters {
  const blend = clamp01((gapMs - 200) / 550);
  const response = 0.48 + 0.27 * blend;
  const frequency = (2 * Math.PI) / response;
  const dampingRatio = 0.9 - 0.12 * blend;
  return { frequency, decay: dampingRatio * frequency };
}

interface ContextRow {
  text: string;
  distance: number;
  singer: 'A' | 'B';
}

/** Paint a receding row with the same tracked-text metrics as the main line. */
function drawContextRow(
  frame: LyricFrame,
  row: ContextRow,
  y: number,
  alpha: number,
  blur: number,
  colour: string,
): void {
  if (alpha <= 0.005) return;
  const layout = layoutKaraoke(frame, {
    text: row.text,
    maxWidthFraction: 0.82,
    maxLines: 2,
    sizeMultiplier: 0.72,
  });
  if (!layout) return;
  const { ctx, width, typography } = frame;
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (blur > 0.05) ctx.filter = `blur(${blur.toFixed(2)}px)`;
  ctx.font = fontSpec(layout.sizePx, layout.weight, layout.stack);
  const x = alignmentX(typography.align, width);
  layout.layout.lines.forEach((text, index) => {
    const baseline = y - layout.layout.totalHeight / 2 + layout.layout.lineHeightPx * (index + 0.5) + layout.sizePx * 0.34;
    drawTrackedText(ctx, text, x, baseline, layout.trackingPx, typography.align, colour);
  });
  ctx.restore();
}

export const APPLE_MUSIC_SING_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-apple-sing',
  name: 'Apple Music Sing',
  description: 'Premium focused-line presentation with spring handoffs, synchronised word fill, held-note glow and duet colours.',
  category: 'Typography',
  wordSync: true,
  previewCycle: 5,
  controls: APPLE_CONTROLS,
  defaultConfig: configFromControls(APPLE_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const rawText = frame.line.text.trim() || (frame.line.upcoming ? frame.line.nextText : '');
    const tag = parseSingerTag(rawText);
    const env = karaokeEnv(frame, {
      ...(tag.text ? { text: tag.text } : {}),
      offsetMs: stage.offsetMs,
      wordTiming: true,
    });
    if (!env) return;
    const { ctx, width, height, typography } = frame;
    const duet = readBoolean(frame.config, 'duet', false);
    const sustain = readNumber(frame.config, 'sustain', 0.7);
    const blurAmount = readNumber(frame.config, 'blur', 0.6);
    const showUpcoming = readBoolean(frame.config, 'upcoming', true);
    const colourA = readString(frame.config, 'singerAColor', '#e5484d');
    const colourB = readString(frame.config, 'singerBColor', '#38bdf8');
    const labelA = readString(frame.config, 'singerALabel', 'SINGER A');
    const labelB = readString(frame.config, 'singerBLabel', 'SINGER B');

    finishStage(frame, env, {
      scrim: 0.16,
      halo: true,
      intensity: stage.intensity * 0.5,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: 0,
      harmony: null,
    });

    const isSingerB = duet
      ? tag.singer === 'B' || (!tag.singer && Math.max(0, env.line.index) % 2 === 1)
      : false;
    const voice = duet ? (isSingerB ? colourB : colourA) : env.color;
    const size = env.layout.sizePx;
    const pitch = Math.min(size * 2.05, height * 0.19);
    const anchor = env.layout.anchor;
    const gapMs = Math.max(0, env.lineStartMs - (env.line.previousEndMs ?? env.lineStartMs));
    const spring = handoffSpring(gapMs);
    const elapsed = Math.max(0, (env.t - env.lineStartMs) / 1000);
    const handoff = frame.reduceMotion || env.upcoming || env.line.index === 0
      ? 1
      : springProgress(elapsed, spring.frequency, spring.decay);

    const previous = env.line.previousLines ?? (env.line.previousText ? [env.line.previousText] : []);
    const following = env.line.nextLines ?? (env.line.nextText ? [env.line.nextText] : []);
    const rows: ContextRow[] = [];
    previous.slice(0, 2).forEach((text, index) => {
      rows.push({
        text,
        distance: -(index + 1),
        singer: Math.max(0, env.line.index - index - 1) % 2 === 0 ? 'A' : 'B',
      });
    });
    if (showUpcoming) {
      following.slice(env.upcoming ? 1 : 0, (env.upcoming ? 1 : 0) + 2).forEach((text, index) => {
        rows.push({
          text,
          distance: index + 1,
          singer: (Math.max(0, env.line.index) + index + 1) % 2 === 0 ? 'A' : 'B',
        });
      });
    }

    // Context rows sit behind the focused line and recede with the spring.
    for (const row of rows) {
      const direction = row.distance < 0 ? -1 : 1;
      const distance = Math.abs(row.distance);
      const y = anchor + direction * distance * pitch + (1 - handoff) * pitch * 0.55;
      const alpha = Math.max(0, (0.3 - (distance - 1) * 0.1) * (0.35 + handoff * 0.65));
      const blur = blurAmount * Math.min(2.4, distance * 0.85);
      const colour = duet ? (row.singer === 'B' ? colourB : colourA) : env.color;
      drawContextRow(frame, row, y, alpha, blur, withAlpha(colour, 0.82));
    }

    // The focused row is translated as a whole during the handoff. Its word
    // slots remain the shared karaoke clock's slots, so fill stays aligned.
    const activeOffset = (1 - handoff) * pitch * 0.65;
    const activeAlpha = env.upcoming ? 0.62 : 0.3 + handoff * 0.7;
    ctx.save();
    ctx.translate(0, activeOffset);
    ctx.globalAlpha *= activeAlpha;
    for (const word of env.words) {
      drawWord(env, word, { fill: withAlpha(voice, 0.3) });
    }
    for (const word of env.words) {
      const active = word.state === 'active';
      const held = active && sustain > 0.01 && word.endMs - word.startMs >= 900;
      const glowStrength = held
        ? (0.5 + 0.5 * Math.sin(env.t / 220)) * sustain
        : stage.intensity * 0.5;
      if (word.progress > 0.001) {
        drawWordFill(env, word, word.width * word.progress, voice, 0.24, {
          colour: isSingerB ? colourB : env.accent,
          blur: size * 0.24 * glowStrength,
        });
      }
      if (active) {
        drawWord(env, word, {
          fill: voice,
          glow: { colour: env.accent, blur: size * 0.28 * (0.3 + stage.intensity * 0.5) },
          scale: 1 + 0.018 * stage.intensity,
        });
      }
    }
    ctx.restore();

    if (duet) {
      const label = isSingerB ? labelB : labelA;
      const colour = isSingerB ? colourB : colourA;
      const badgeX = typography.align === 'right' ? width * 0.9 : typography.align === 'left' ? width * 0.1 : width * 0.9;
      drawSingerBadge(
        frame,
        env,
        badgeX,
        anchor - pitch * 0.55,
        label,
        colour,
        typography.align === 'left' ? 'left' : 'right',
      );
    }
  },
};
