/**
 * Apple Music-style lyric treatment, based on the visual and motion behaviour
 * documented by binimum/am-lyrics (MPL-2.0).
 *
 * Supports both line-synced LRC and enhanced LRC with individual word timing.
 * Line-synced sources highlight the complete active line; timed sources wipe
 * each word using its own playback interval.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { fontSpec, measureTracked, withAlpha } from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';
import { easeOutCubic } from '../shared';

function appleSpringParams(gapSec: number, wordSynced: boolean): { frequency: number; damping: number; lookAheadSec: number } {
  let frequency = 10;
  let damping = 9;
  if (wordSynced) {
    const clamped = Math.min(0.75, Math.max(0.2, gapSec));
    const normalised = (clamped - 0.2) / 0.55;
    const dampingRatio = 0.82 + (1 - normalised) * 0.1;
    const response = 0.58 + normalised * 0.17;
    frequency = (2 * Math.PI) / response;
    damping = dampingRatio * frequency;
  }
  const dampingRatio = damping / frequency;
  const settlingSec = Math.log(1000 / Math.sqrt(1 - dampingRatio * dampingRatio)) / damping;
  return { frequency, damping, lookAheadSec: settlingSec * 0.58 };
}

function sampleAppleSpring(time: number, frequency: number, damping: number): number {
  if (time <= 0) return 1;
  const omega = Math.sqrt(frequency * frequency - damping * damping);
  const decay = Math.exp(-damping * time);
  return decay * (Math.cos(omega * time) + (damping / omega) * Math.sin(omega * time));
}

const APPLE_SYSTEM_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';


function drawAppleTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
  align: 'left' | 'center' | 'right',
  fill: string | CanvasGradient,
): void {
  const { width, glyphs } = measureTracked(ctx, text, tracking);
  let cursor = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = fill;
  for (const glyph of glyphs) {
    ctx.fillText(glyph, cursor, y);
    cursor += ctx.measureText(glyph).width + tracking;
  }
}

function drawAppleLine(
  frame: LyricFrame,
  text: string,
  y: number,
  size: number,
  alpha: number,
  blur: number,
  colour: string,
  active = false,
): void {
  const { ctx, width, height, typography } = frame;
  const weight = active ? Math.max(600, nearestWeight(typography.familyId, typography.weight)) : 650;
  const stack = APPLE_SYSTEM_STACK;
  const tracking = Math.min(0, typography.tracking * size);
  const maxWidth = width * 0.9;
  const words = active && frame.line.wordTexts?.length
    ? frame.line.wordTexts
    : (text.match(/\S+\s*/g) ?? []);
  if (!words.length) return;

  ctx.save();
  ctx.font = fontSpec(size, weight, stack);
  const fullText = text;
  const metrics = measureTracked(ctx, fullText, tracking);
  const x = typography.align === 'left'
    ? width * 0.12
    : typography.align === 'right'
      ? width * 0.88
      : width / 2;

  // Keep the same simple single-line geometry as the native lyric stack.
  // Shrink long phrases rather than introducing title-card line breaks.
  const scale = Math.min(1, maxWidth / Math.max(1, metrics.width));
  const drawSize = size * scale;
  ctx.font = fontSpec(drawSize, weight, stack);
  const drawMetrics = measureTracked(ctx, fullText, tracking * scale);
  const drawLeft = typography.align === 'center'
    ? x - drawMetrics.width / 2
    : typography.align === 'right'
      ? x - drawMetrics.width
      : x;
  const baseline = y + drawSize * 0.36;

  ctx.globalAlpha = alpha;
  if (blur > 0) ctx.filter = `blur(${(blur * height) / 1080}px)`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  drawAppleTrackedText(ctx, fullText, x, baseline, tracking * scale, typography.align, withAlpha(colour, 0.35));

  if (active) {
    const wordProgress = frame.line.wordProgress;
    ctx.globalAlpha = alpha;
    ctx.filter = 'none';

    if (wordProgress?.length === words.length) {
      // Each source-timed word/syllable owns its own wipe, so overlapping
      // syllable timings do not incorrectly advance the following segment.
      let cursor = drawLeft;
      words.forEach((segment, index) => {
        const segmentWidth = measureTracked(ctx, segment, tracking * scale).width;
        const progress = Math.max(0, Math.min(1, wordProgress[index] ?? 0));
        const revealWidth = segmentWidth * easeOutCubic(progress);
        if (revealWidth > 0.25) {
          const featherStart = Math.max(0, revealWidth - drawSize * 0.75);
          const gradient = ctx.createLinearGradient(cursor, 0, cursor + revealWidth, 0);
          gradient.addColorStop(0, typography.color);
          gradient.addColorStop(Math.min(1, featherStart / revealWidth), typography.color);
          gradient.addColorStop(1, withAlpha(typography.color, 0));
          ctx.save();
          ctx.beginPath();
          ctx.rect(cursor, y - drawSize * 0.8, revealWidth, drawSize * 1.4);
          ctx.clip();
          drawAppleTrackedText(ctx, segment, cursor, baseline, tracking * scale, 'left', gradient);
          ctx.restore();
        }
        cursor += segmentWidth;
      });
    } else {
      // Ordinary LRC is line-synced in am-lyrics, so the complete active
      // phrase changes to primary ink instead of inventing word timestamps.
      ctx.globalAlpha = alpha * easeOutCubic((frame.time - frame.line.startMs / 1000) / 0.7);
      drawAppleTrackedText(ctx, fullText, x, baseline, tracking * scale, typography.align, typography.color);
    }
  }

  ctx.restore();
}

export const APPLE_MUSIC_LYRICS_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'apple',
  name: 'Apple',
  description: 'Apple Music-style scrolling lyrics with focused-line emphasis, softened surrounding lines and a word-by-word highlight.',
  category: 'Core',
  controls: [],
  defaultConfig: {},
  fontStack: APPLE_SYSTEM_STACK,
  draw(frame) {
    const { height, line, time, reduceMotion } = frame;
    if (!line.hasLyrics) return;

    const size = Math.max(24, Math.min(height * 0.052, (frame.typography.sizePct / 100) * height));
    const lineGap = size * 1.94;
    const focusY = height * 0.235;
    const previousLines = line.previousLines ?? (line.previousText ? [line.previousText] : []);
    const nextLines = line.nextLines ?? (line.nextText ? [line.nextText] : []);
    const lineStart = line.startMs / 1000;
    const lineEnd = line.endMs / 1000;
    const spring = appleSpringParams((line.endMs - line.startMs) / 1000, Boolean(line.wordProgress?.length));
    const transitionStart = Math.max(lineStart, lineEnd - spring.lookAheadSec);
    const transitionElapsed = time - transitionStart;

    // Predictively scroll the whole lyric stack before the next line begins,
    // using the same damped spring response as the line-synced reference.
    const scrollProgress = reduceMotion || !nextLines.length || transitionElapsed <= 0
      ? 0
      : Math.max(0, Math.min(1, 1 - sampleAppleSpring(transitionElapsed, spring.frequency, spring.damping)));
    const scrollOffset = scrollProgress * lineGap;

    previousLines.slice(0, 5).forEach((text, index) => {
      const distance = index + 1;
      drawAppleLine(
        frame,
        text,
        focusY - lineGap * distance - scrollOffset,
        size,
        0.5,
        3,
        frame.typography.color,
      );
    });

    drawAppleLine(
      frame,
      line.text,
      focusY - scrollOffset,
      size,
      1,
      0,
      frame.typography.color,
      true,
    );

    nextLines.slice(0, 5).forEach((text, index) => {
      const distance = index + 1;
      const opacity = distance === 1 ? 0.55 : distance === 2 ? 0.5 : distance === 3 ? 0.45 : 0.4;
      const blur = Math.min(4, distance + 1);
      drawAppleLine(
        frame,
        text,
        focusY + lineGap * distance - scrollOffset,
        size,
        opacity,
        blur,
        frame.typography.color,
      );
    });
  },
};
