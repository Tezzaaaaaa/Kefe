/**
 * Apple Music-style lyric animation, reimplemented for Kefe's deterministic
 * Canvas renderer from the interaction demonstrated by akshayjadhav4/lyrics-animation:
 * auto-following lyric rows, low-opacity surrounding lines, and sequential
 * per-letter reveals driven by enhanced-LRC word timestamps.
 *
 * No React Native, Reanimated, Skia, timers, or external runtime are required.
 * The composition clock drives every frame, keeping preview, scrubbing, and
 * export visually identical.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { fontSpec, measureTracked, withAlpha } from '@/engine/text';

const APPLE_SYSTEM_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, Helvetica, sans-serif';
const INACTIVE_OPACITY = 0.1;
const ACTIVE_OPACITY = 1;
const ROW_GAP = 35;
const HANDOFF_SECONDS = 0.32;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(value: number): number {
  const t = clamp01(value);
  return 1 - (1 - t) ** 3;
}

function drawRow(
  frame: LyricFrame,
  text: string,
  centerY: number,
  size: number,
  opacity: number,
  active: boolean,
  handoff: number,
): void {
  if (!text.trim() || opacity <= 0.001) return;

  const { ctx, width, typography, line } = frame;
  ctx.save();
  ctx.font = fontSpec(size, 800, APPLE_SYSTEM_STACK);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  const left = width * 0.055;
  const availableWidth = Math.max(1, width - left * 2);
  const glyphs = measureTracked(ctx, text, 0).glyphs;
  const measuredWidth = glyphs.reduce((sum, glyph) => sum + ctx.measureText(glyph).width, 0);
  const fit = Math.min(1, availableWidth / Math.max(1, measuredWidth));
  const x = (width - measuredWidth * fit) / 2;
  const baseline = centerY + size * 0.34;

  ctx.globalAlpha = opacity;
  if (!active) {
    ctx.fillStyle = typography.color;
    ctx.fillText(text, x, baseline, availableWidth / fit);
    ctx.restore();
    return;
  }

  // Enhanced LRC supplies an independent clock for each word. Plain LRC is
  // supported too: its line progress is distributed over the words in order.
  const timedTexts = line.wordTexts;
  const timedElapsed = line.wordElapsedMs;
  const timedDurations = line.wordDurationMs;
  let segments: Array<{ text: string; elapsed: number; duration: number }>;

  if (timedTexts?.length && timedElapsed?.length === timedTexts.length) {
    segments = timedTexts.map((word, index) => ({
      text: word,
      elapsed: timedElapsed[index] ?? -1,
      duration: Math.max(1, timedDurations?.[index] ?? 180),
    }));
  } else {
    const parts = text.match(/\\s+|[^\\s]+/gu) ?? [text];
    const duration = Math.max(500, (line.endMs - line.startMs) || 4000);
    const spoken = parts.filter((part) => !/^\\s+$/u.test(part));
    const step = duration / Math.max(1, spoken.length);
    let wordIndex = 0;
    segments = parts.map((part) => {
      if (/^\\s+$/u.test(part)) return { text: part, elapsed: line.progress * duration, duration: 1 };
      const elapsed = line.progress * duration - wordIndex * step;
      wordIndex += 1;
      return { text: part, elapsed, duration: step };
    });
  }

  let cursorX = x;
  const scaledSize = size * fit;
  const baseColour = typography.color;
  const fadeColour = withAlpha(baseColour, 0.5);

  for (const segment of segments) {
    const chars = Array.from(segment.text);
    if (/^\\s+$/u.test(segment.text)) {
      cursorX += ctx.measureText(segment.text).width * fit;
      continue;
    }
    const perLetterDuration = Math.max(24, segment.duration / Math.max(1, chars.length));
    chars.forEach((char, index) => {
      const glyphElapsed = segment.elapsed - index * perLetterDuration;
      const reveal = frame.reduceMotion ? 1 : clamp01(glyphElapsed / perLetterDuration);
      const eased = easeOutCubic(reveal);
      const glyphWidth = ctx.measureText(char).width * fit;
      ctx.globalAlpha = opacity * (0.5 + 0.5 * eased);
      ctx.fillStyle = reveal >= 1 ? baseColour : fadeColour;
      ctx.fillText(char, cursorX, baseline + (frame.reduceMotion ? 0 : -2 * eased));
      cursorX += glyphWidth;
    });
  }

  ctx.restore();
}

export const APPLE_MUSIC_LYRICS_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'apple',
  name: 'Apple',
  description: 'Apple-style auto-following lyrics with dimmed context rows and sequential, word-timed letter reveals.',
  category: 'Editorial',
  controls: [],
  defaultConfig: {},
  wordSync: true,
  previewCycle: 5,
  fontStack: APPLE_SYSTEM_STACK,
  draw(frame) {
    const { width, height, line, time, reduceMotion } = frame;
    if (!line.hasLyrics) return;

    const size = Math.max(28, Math.min(width * 0.052, 58));
    const rowPitch = size * 1.55 + ROW_GAP;
    const focusY = height * 0.43;
    const previous = line.previousLines ?? (line.previousText ? [line.previousText] : []);
    const following = line.nextLines ?? (line.nextText ? [line.nextText] : []);

    if (line.index < 0) {
      following.slice(0, 5).forEach((text, index) => {
        drawRow(frame, text, focusY + rowPitch * index, size, INACTIVE_OPACITY, false, 1);
      });
      return;
    }

    const elapsed = Math.max(0, time - line.startMs / 1000);
    const handoff = reduceMotion || line.index === 0
      ? 1
      : easeOutCubic(elapsed / HANDOFF_SECONDS);
    const activeY = focusY + rowPitch * (1 - handoff);

    previous.slice(0, 5).forEach((text, index) => {
      const distance = index + 1;
      const opacity = distance === 1
        ? INACTIVE_OPACITY + (ACTIVE_OPACITY - INACTIVE_OPACITY) * (1 - handoff) * 0.15
        : INACTIVE_OPACITY;
      drawRow(frame, text, focusY - rowPitch * distance * handoff, size, opacity, false, handoff);
    });

    drawRow(frame, line.text, activeY, size, ACTIVE_OPACITY, true, handoff);

    following.slice(0, 5).forEach((text, index) => {
      const distance = index + 1;
      drawRow(frame, text, focusY + rowPitch * (distance + 1 - handoff), size, INACTIVE_OPACITY, false, handoff);
    });
  },
};
