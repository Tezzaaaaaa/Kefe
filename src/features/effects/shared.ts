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
  withAlpha,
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
    offsetX?: number;
    scale?: number;
    glow?: { colour: string; blur: number };
    alignFraction?: number;
    fontStack?: string;
  },
): void {
  const { ctx, width, typography } = frame;
  const { layout } = prepared;
  const scale = options.scale ?? 1;
  const x = alignmentX(typography.align, width, options.alignFraction) + (options.offsetX ?? 0);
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
  } else {
    // A restrained photographic cast lifts every treatment off the plate.
    // It reads as contact shadow rather than a drop-shadow effect.
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = layout.sizePx * 0.18;
    ctx.shadowOffsetY = layout.sizePx * 0.035;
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


/* --------------------------------------------------------------- stage finish */

/** A soft vertical scrim that buys contrast for the type without hiding the plate. */
export function drawStageScrim(
  frame: LyricFrame,
  strength = 0.22,
  spread = 0.34,
): void {
  if (strength <= 0.001) return;
  const { ctx, width, height } = frame;
  const gradient = ctx.createLinearGradient(0, height * (0.5 - spread), 0, height * (0.5 + spread));
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(0.35, `rgba(0,0,0,${strength * 0.75})`);
  gradient.addColorStop(0.65, `rgba(0,0,0,${strength * 0.75})`);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

/** Editorial crop marks + hairlines, kept inside the title-safe margin. */
export function drawFrameMarks(
  frame: LyricFrame,
  colour: string,
  alpha = 0.35,
  inset = 0.055,
): void {
  const { ctx, width, height } = frame;
  const x = width * inset;
  const y = height * inset;
  const arm = Math.min(width, height) * 0.026;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(0.8, width * 0.0008);
  const corners: [number, number, number, number][] = [
    [x, y, 1, 1],
    [width - x, y, -1, 1],
    [x, height - y, 1, -1],
    [width - x, height - y, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * arm);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * arm, cy);
    ctx.stroke();
  }
  ctx.restore();
}

/** A low, coloured pool of light centred behind the active line. */
export function drawAccentHalo(
  frame: LyricFrame,
  centreY: number,
  radiusX: number,
  colour: string,
  strength = 0.12,
): void {
  if (strength <= 0.001 || radiusX <= 0) return;
  const { ctx, width } = frame;
  const halo = ctx.createRadialGradient(width / 2, centreY, 0, width / 2, centreY, radiusX);
  halo.addColorStop(0, withAlpha(colour, strength));
  halo.addColorStop(0.45, withAlpha(colour, strength * 0.35));
  halo.addColorStop(1, withAlpha(colour, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(width / 2 - radiusX, centreY - radiusX * 0.75, radiusX * 2, radiusX * 1.5);
}

/** Fine horizontal scanlines over a bounded area, for CRT/HUD/broadcast looks. */
export function drawScanlines(
  frame: LyricFrame,
  top: number,
  bottom: number,
  left: number,
  right: number,
  alpha: number,
  spacing = 3,
): void {
  if (alpha <= 0.001) return;
  const { ctx } = frame;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  const start = Math.max(0, Math.floor(top));
  const end = Math.min(frame.height, Math.ceil(bottom));
  const x = Math.max(0, Math.floor(left));
  const w = Math.min(frame.width, Math.ceil(right)) - x;
  for (let y = start; y < end; y += spacing) ctx.fillRect(x, y, w, 1);
  ctx.restore();
}
