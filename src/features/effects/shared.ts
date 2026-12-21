/** Shared helpers for lyric treatments. */
import type { LyricFrame } from '@/engine/contracts';
import {
  anchorY,
  applyCasing,
  drawTrackedText,
  fontSpec,
  layoutTextBlock,
  measureTracked,
  type TextBlockLayout,
} from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';

export interface PreparedLine {
  text: string;
  layout: TextBlockLayout;
  /** Seconds since the line started (0 before the line). */
  elapsed: number;
  /** Seconds until the line ends. */
  remaining: number;
  lineDuration: number;
  visible: boolean;
  anchor: number;
  /** Font stack the block was measured with; treatments may override it. */
  stack: string;
}

export function prepareLine(
  frame: LyricFrame,
  options: { maxWidthFraction?: number; maxLines?: number; sizeMultiplier?: number; alignWidthFraction?: number; fontStack?: string } = {},
): PreparedLine {
  const { typography, ctx, width, height, line, time } = frame;
  const fontStack = options.fontStack ?? frame.fontStack;
  const maxWidth = width * (options.maxWidthFraction ?? 0.82);
  const sizePct = typography.sizePct * (options.sizeMultiplier ?? 1);
  const text = applyCasing(line.text, typography.casing);
  const weight = nearestWeight(typography.familyId, typography.weight);
  ctx.font = fontSpec((sizePct / 100) * height, weight, fontStack);
  const layout = layoutTextBlock({
    ctx,
    text,
    maxWidth,
    height,
    stack: fontStack,
    weight,
    sizePct,
    lineHeight: typography.lineHeight,
    tracking: typography.tracking,
    maxLines: options.maxLines ?? 4,
  });
  const elapsed = time - line.startMs / 1000;
  const remaining = line.endMs / 1000 - time;
  return {
    text,
    layout,
    elapsed,
    remaining,
    lineDuration: Math.max(0.05, (line.endMs - line.startMs) / 1000),
    visible: line.text.trim().length > 0 && !line.upcoming,
    anchor: anchorY(typography.position, height),
    stack: fontStack,
  };
}

export function alignmentX(align: 'left' | 'center' | 'right', width: number, fraction = 0.88): number {
  if (align === 'left') return width * ((1 - fraction) / 2);
  if (align === 'right') return width * (1 - (1 - fraction) / 2);
  return width / 2;
}

export function drawBlock(
  frame: LyricFrame,
  prepared: PreparedLine,
  options: {
    fill: string;
    alpha?: number;
    offsetY?: number;
    scale?: number;
    glow?: { colour: string; blur: number };
    alignFraction?: number;
    fontStack?: string;
  },
): void {
  const { ctx, width, typography } = frame;
  const { layout } = prepared;
  const scale = options.scale ?? 1;
  const x = alignmentX(typography.align, width, options.alignFraction);
  const total = layout.totalHeight * scale;
  const top = prepared.anchor + (options.offsetY ?? 0) - total / 2;

  ctx.save();
  ctx.globalAlpha *= options.alpha ?? 1;
  ctx.translate(x, top + total / 2);
  ctx.scale(scale, scale);
  ctx.translate(-x, -(top + total / 2));
  ctx.font = fontSpec(layout.sizePx, nearestWeight(typography.familyId, typography.weight), options.fontStack ?? prepared.stack);
  if (options.glow) {
    ctx.shadowColor = options.glow.colour;
    ctx.shadowBlur = options.glow.blur;
  }
  if (typography.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = layout.sizePx * 0.35;
    ctx.shadowOffsetY = layout.sizePx * 0.08;
  }
  layout.lines.forEach((textLine, index) => {
    const baseline = top + layout.lineHeightPx * (index + 0.5) + layout.sizePx * 0.34;
    drawTrackedText(ctx, textLine, x, baseline, layout.trackingPx, typography.align, options.fill);
  });
  ctx.restore();
}

/** Width of a single line of text at the prepared size, in stage pixels. */
export function measuredWidth(frame: LyricFrame, prepared: PreparedLine, text: string): number {
  frame.ctx.font = fontSpec(prepared.layout.sizePx, 500, frame.fontStack);
  return measureTracked(frame.ctx, text, prepared.layout.trackingPx).width;
}

export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - (1 - clamped) ** 3;
}

export function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5 ? 4 * clamped ** 3 : 1 - (-2 * clamped + 2) ** 3 / 2;
}

/** Deterministic hash-based noise for film artefacts. */
export function hashNoise(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, r);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}
