/**
 * Apple Music-style lyric treatment, based on the visual and motion behaviour
 * documented by binimum/am-lyrics (MPL-2.0).
 *
 * Kefe currently stores line-level LRC timestamps only. The progressive wipe
 * therefore uses a proportional word estimate until word-timed lyric data is
 * available; the visual treatment and line focus model remain deterministic.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { fontSpec, measureTracked, withAlpha } from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';
import { easeOutCubic } from './shared';

function sampleAppleSpring(time: number): number {
  if (time <= 0) return 1;
  const frequency = 10;
  const damping = 9;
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
  const { ctx, width, typography } = frame;
  const weight = active ? Math.max(600, nearestWeight(typography.familyId, typography.weight)) : 650;
  const stack = frame.fontStack || APPLE_SYSTEM_STACK;
  const tracking = Math.min(0, typography.tracking * size);
  const maxWidth = width * 0.78;
  const words = text.trim().split(/\s+/).filter(Boolean);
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
  if (blur > 0) ctx.filter = `blur(${blur}px)`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  drawAppleTrackedText(ctx, fullText, x, baseline, tracking * scale, typography.align, withAlpha(colour, 0.35));

  if (active) {
    // Apple Music's active syllables wipe from secondary ink to primary ink.
    // The source project has per-word timestamps; line-only LRC is distributed
    // evenly here rather than pretending those word timestamps exist.
    const progress = Math.max(0, Math.min(1, frame.line.progress));
    const targetWords = progress * words.length;
    const completeWords = Math.floor(targetWords);
    const partialWord = targetWords - completeWords;
    const activeText = words.slice(0, completeWords).join(' ');
    let activeWidth = 0;
    if (activeText) activeWidth = measureTracked(ctx, activeText, tracking * scale).width;
    if (completeWords > 0 && completeWords < words.length) {
      const separator = measureTracked(ctx, ' ', tracking * scale).width;
      const currentWord = words[completeWords] ?? '';
      const currentWidth = measureTracked(ctx, currentWord, tracking * scale).width;
      activeWidth += separator + currentWidth * easeOutCubic(partialWord);
    } else if (completeWords === words.length) {
      activeWidth = drawMetrics.width;
    }

    if (activeWidth > 0.25) {
      const gradientStart = Math.max(0, activeWidth - drawSize * 0.75);
      const gradient = ctx.createLinearGradient(drawLeft, 0, drawLeft + activeWidth, 0);
      gradient.addColorStop(0, typography.color);
      gradient.addColorStop(Math.min(1, gradientStart / activeWidth), typography.color);
      gradient.addColorStop(1, withAlpha(typography.color, 0));
      ctx.save();
      ctx.beginPath();
      ctx.rect(drawLeft, y - drawSize * 0.8, activeWidth, drawSize * 1.4);
      ctx.clip();
      ctx.globalAlpha = alpha;
      ctx.filter = 'none';
      drawAppleTrackedText(ctx, fullText, x, baseline, tracking * scale, typography.align, gradient);
      ctx.restore();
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
    const { width, height, line, time, reduceMotion } = frame;
    if (!line.hasLyrics) return;

    const size = Math.max(24, Math.min(height * 0.052, (frame.typography.sizePct / 100) * height));
    const lineGap = size * 1.65;
    const focusY = height * 0.235;
    const elapsed = Math.max(0, time - line.startMs / 1000);

    // Keep the focused lyric in the upper reading position while the full
    // nearby lyric stack moves upward into place on each line transition.
    const settle = reduceMotion ? 0 : sampleAppleSpring(elapsed) * lineGap * 0.72;
    const previousLines = line.previousLines ?? (line.previousText ? [line.previousText] : []);
    const nextLines = line.nextLines ?? (line.nextText ? [line.nextText] : []);

    previousLines.slice(0, 5).forEach((text, index) => {
      const distance = index + 1;
      drawAppleLine(
        frame,
        text,
        focusY - lineGap * distance + settle,
        size,
        0.5,
        3,
        frame.typography.color,
      );
    });

    drawAppleLine(
      frame,
      line.text,
      focusY + settle,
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
        focusY + lineGap * distance + settle,
        size,
        opacity,
        blur,
        frame.typography.color,
      );
    });
  },
};
