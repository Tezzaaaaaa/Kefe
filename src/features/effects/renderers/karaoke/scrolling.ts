/**
 * Scrolling Lyrics.
 *
 * The active line is held at the typography anchor while neighbouring lines
 * glide past it. A fractional line position makes the hand-off continuous;
 * the active row retains the shared word clock instead of becoming a static
 * caption during the scroll.
 */
import type { LayerConfig } from '@/domain/project';
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber } from '@/engine/contracts';
import { drawTrackedText, fontSpec, withAlpha } from '@/engine/text';
import { alignmentX } from '../../shared';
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
  layoutKaraoke,
} from './timing';
import { clamp01, finishStage, readStageConfig } from './stage';

const SCROLL_CONTROLS: ControlDefinition[] = [
  SYNC_CONTROL,
  {
    key: 'smoothing',
    label: 'Scroll smoothing',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.85,
    format: (value: number) => `${Math.round(value * 100)}%`,
    hint: 'Lower values snap between lines instead of gliding.',
    group: 'Scroll',
  },
  {
    key: 'wordHighlight',
    label: 'Highlight sung words',
    type: 'switch',
    default: true,
    group: 'Scroll',
  },
  {
    key: 'showHistory',
    label: 'Show previous lines',
    type: 'switch',
    default: true,
    group: 'Scroll',
  },
  COUNTDOWN_CONTROL,
  COUNTDOWN_WINDOW_CONTROL,
  UPCOMING_CONTROL,
  PROGRESS_CONTROL,
  INTENSITY_CONTROL,
  SUSTAIN_CONTROL,
];

interface ScrollRow {
  index: number;
  text: string;
}

export const SCROLLING_LYRICS_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'karaoke-scrolling',
  name: 'Scrolling Lyrics',
  description: 'Smooth line-by-line scrolling with the active line held prominent and sung words highlighted.',
  category: 'Typography',
  wordSync: true,
  previewCycle: 6,
  controls: SCROLL_CONTROLS,
  defaultConfig: configFromControls(SCROLL_CONTROLS) as LayerConfig,
  draw(frame: LyricFrame) {
    const stage = readStageConfig(frame.config);
    const env = karaokeEnv(frame, { offsetMs: stage.offsetMs });
    if (!env) return;
    const { ctx, width, height, typography } = frame;
    const smoothing = readNumber(frame.config, 'smoothing', 0.85);
    const wordHighlight = readBoolean(frame.config, 'wordHighlight', true);
    const showHistory = readBoolean(frame.config, 'showHistory', true);

    finishStage(frame, env, {
      scrim: 0.18,
      halo: true,
      intensity: stage.intensity * 0.6,
      rail: stage.progress,
      countdown: stage.countdown,
      countdownWindow: stage.countdownWindow,
      upcomingCount: 0,
      harmony: null,
    });

    const baseIndex = env.upcoming ? 0 : Math.max(0, env.line.index);
    const lineStart = env.lineStartMs;
    const nextStart = Math.max(lineStart + 1, env.line.nextStartMs ?? env.lineEndMs);
    const raw = (env.t - lineStart) / Math.max(1, nextStart - lineStart);
    const continuous = baseIndex + clamp01(raw);
    const snapped = Math.round(continuous);
    const floatIndex = frame.reduceMotion
      ? baseIndex
      : continuous * smoothing + snapped * (1 - smoothing);

    const size = env.layout.sizePx;
    const pitch = Math.min(size * 1.9, height * 0.17);
    const x = alignmentX(typography.align, width);
    const rows: ScrollRow[] = [];

    if (showHistory && !env.upcoming) {
      const history = env.line.history ?? [];
      history.forEach((entry, position) => {
        rows.push({ index: baseIndex - history.length + position, text: entry.text });
      });
    }
    rows.push({ index: baseIndex, text: env.layout.text });
    if (stage.upcoming) {
      const nextLines = env.line.nextLines ?? (env.line.nextText ? [env.line.nextText] : []);
      const skip = env.upcoming ? 1 : 0;
      nextLines.slice(skip, skip + 3).forEach((text, position) => {
        rows.push({ index: baseIndex + 1 + position, text });
      });
    }

    for (const row of rows) {
      const distance = row.index - floatIndex;
      if (Math.abs(distance) > 2.45) continue;
      const isCurrent = row.index === baseIndex;
      const fade = Math.max(0, 1 - Math.abs(distance) * 0.42);
      const scale = Math.max(0.62, 1 - Math.abs(distance) * 0.13);
      const y = env.layout.anchor + distance * pitch;

      if (isCurrent && wordHighlight) {
        // Map the original word layout's anchor to the scrolling row's y.
        // This keeps every glyph and its timing slot aligned throughout the
        // transition instead of swapping to a static caption halfway through.
        ctx.save();
        ctx.globalAlpha *= fade;
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        ctx.translate(-x, -env.layout.anchor);
        drawWordGhost(env, 0.3);
        for (const word of env.words) {
          const active = word.state === 'active';
          const held = active && !frame.reduceMotion && stage.sustain > 0.01 && word.endMs - word.startMs >= 900;
          const sustainPulse = held ? 0.5 + 0.5 * Math.sin(env.t / 240) : 0;
          drawWord(env, word, {
            fill: word.state === 'sung' ? env.color : active ? env.accent : withAlpha(env.color, 0.32),
            glow: active
              ? { colour: env.accent, blur: size * 0.3 * (0.4 + stage.intensity * 0.6) * (held ? 0.8 + sustainPulse * 0.45 : 1) }
              : undefined,
          });
        }
        ctx.restore();
        continue;
      }

      const layout = layoutKaraoke(frame, { text: row.text, maxWidthFraction: 0.86 });
      if (!layout) continue;
      ctx.save();
      ctx.globalAlpha *= fade;
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.font = fontSpec(layout.sizePx, layout.weight, layout.stack);
      ctx.textBaseline = 'alphabetic';
      const top = -layout.layout.totalHeight / 2;
      layout.layout.lines.forEach((text, lineIndex) => {
        const baseline = top + layout.layout.lineHeightPx * (lineIndex + 0.5) + layout.sizePx * 0.34;
        drawTrackedText(ctx, text, 0, baseline, layout.trackingPx, typography.align, withAlpha(env.color, 1));
      });
      ctx.restore();
    }
  },
};
