/**
 * Shared Canvas2D helpers for the Cinema Titles and Spectral Tunnel suites.
 *
 * The source files are standalone DOM studios. Kefe ports their drawing
 * language into the same frame contract used by preview, thumbnails and video
 * export. Nothing here owns a clock or a second animation loop: every mark is
 * a function of the supplied lyric frame and its real audio bands.
 */
import type { ControlDefinition, LyricFrame } from '@/engine/contracts';
import { readNumber } from '@/engine/contracts';
import {
  anchorY,
  applyCasing,
  fontSpec,
  measureTracked,
  wrapText,
  type TextAlign,
} from '@/engine/text';
import { ensureStackLoaded, nearestWeight } from '@/features/typography/fonts';

export type Paint = string | CanvasGradient | CanvasPattern;

export const clamp = (value: number, min = 0, max = 1): number =>
  Math.max(min, Math.min(max, value));

export const lerp = (a: number, b: number, amount: number): number =>
  a + (b - a) * amount;

export const easeOutCubic = (value: number): number => 1 - (1 - clamp(value)) ** 3;
export const easeInOutCubic = (value: number): number => {
  const t = clamp(value);
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
};

/** Stable hash noise; unlike Math.random this is identical in preview/export. */
export function hash(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

export function rgba(colour: string, alpha: number): string {
  const hex = colour.replace('#', '').trim();
  if (hex.length === 3) {
    const r = Number.parseInt(hex[0]! + hex[0]!, 16);
    const g = Number.parseInt(hex[1]! + hex[1]!, 16);
    const b = Number.parseInt(hex[2]! + hex[2]!, 16);
    return `rgba(${r},${g},${b},${clamp(alpha)})`;
  }
  if (hex.length !== 6) return colour;
  const r = Number.parseInt(hex.slice(0, 2), 16);
  const g = Number.parseInt(hex.slice(2, 4), 16);
  const b = Number.parseInt(hex.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${clamp(alpha)})`;
}

export function mixColour(a: string, b: string, amount: number): string {
  const parse = (colour: string): [number, number, number] | null => {
    const hex = colour.replace('#', '');
    if (hex.length !== 6) return null;
    return [
      Number.parseInt(hex.slice(0, 2), 16),
      Number.parseInt(hex.slice(2, 4), 16),
      Number.parseInt(hex.slice(4, 6), 16),
    ];
  };
  const av = parse(a);
  const bv = parse(b);
  if (!av || !bv) return a;
  const t = clamp(amount);
  return `rgb(${Math.round(lerp(av[0], bv[0], t))},${Math.round(lerp(av[1], bv[1], t))},${Math.round(lerp(av[2], bv[2], t))})`;
}

export function percentControl(
  key: string,
  label: string,
  defaultValue: number,
  min = 0,
  max = 1,
  step = 0.01,
  hint?: string,
): ControlDefinition {
  return {
    key,
    label,
    type: 'slider',
    min,
    max,
    step,
    default: defaultValue,
    hint,
    format: (value: number) => `${Math.round(value * 100)}%`,
  };
}

export function selectControl(
  key: string,
  label: string,
  defaultValue: string,
  options: Array<{ value: string; label: string }>,
  hint?: string,
): ControlDefinition {
  return { key, label, type: 'select', default: defaultValue, options, hint };
}

export function switchControl(key: string, label: string, defaultValue: boolean, hint?: string): ControlDefinition {
  return { key, label, type: 'switch', default: defaultValue, hint };
}

export interface ReferenceLayout {
  lines: string[];
  sizePx: number;
  lineHeightPx: number;
  totalHeight: number;
  trackingPx: number;
  stack: string;
  weight: number;
  anchor: number;
}

export interface ReferenceLayoutOptions {
  maxWidthFraction?: number;
  maxLines?: number;
  sizeMultiplier?: number;
  lineHeight?: number;
  stack?: string;
  weight?: number;
  casing?: 'none' | 'upper' | 'lower' | 'title';
  preserveLines?: boolean;
  /** Balance an unbroken phrase into two rows, as the poster studio does. */
  balanceLines?: boolean;
  /** Override the project tracking, in em units. */
  tracking?: number;
  anchor?: number;
}

/**
 * Lay out lyrics without depending on browser DOM text metrics. Manual line
 * breaks are retained for the tunnel/poster treatments, while ordinary
 * lyric lines use the same greedy wrapping as the rest of Kefe.
 */
export function layoutReferenceText(
  frame: LyricFrame,
  options: ReferenceLayoutOptions = {},
): ReferenceLayout {
  const { ctx, width, height, typography } = frame;
  const stack = options.stack ?? frame.fontStack;
  ensureStackLoaded(stack);
  const weight = options.weight ?? nearestWeight(typography.familyId, typography.weight);
  const source = applyCasing(frame.line.text, options.casing ?? typography.casing).trim();
  const maxWidth = width * (options.maxWidthFraction ?? 0.84);
  const maxLines = Math.max(1, options.maxLines ?? 3);
  const requestedScale = readNumber(frame.config, 'scale', 1);
  let sizePx = Math.max(
    8,
    height * (typography.sizePct / 100) * (options.sizeMultiplier ?? 1) * requestedScale,
  );
  let paragraphs = options.preserveLines ? source.split(/\n+/) : [source];
  if (options.balanceLines && !source.includes('\n') && source.length > 12 && maxLines > 1) {
    const words = source.split(/\s+/).filter(Boolean);
    if (words.length > 2) {
      const midpoint = Math.ceil(words.length / 2);
      paragraphs = [words.slice(0, midpoint).join(' '), words.slice(midpoint).join(' ')];
    }
  }
  let lines: string[] = [];
  let trackingPx = 0;

  for (let attempt = 0; attempt < 20; attempt += 1) {
    ctx.font = fontSpec(sizePx, weight, stack);
    trackingPx = (options.tracking ?? typography.tracking) * sizePx;
    lines = paragraphs.flatMap((paragraph) =>
      paragraph.trim() ? wrapText(ctx, paragraph.trim(), maxWidth, trackingPx) : [],
    );
    const widest = Math.max(0, ...lines.map((text) => measureTracked(ctx, text, trackingPx).width));
    if (lines.length <= maxLines && widest <= maxWidth) break;
    if (lines.length > maxLines) sizePx *= 0.9;
    else if (widest > 0) sizePx *= Math.max(0.72, maxWidth / widest);
    sizePx = Math.max(8, sizePx);
  }

  // A single unbroken word can still exceed the stage after the final pass.
  ctx.font = fontSpec(sizePx, weight, stack);
  trackingPx = (options.tracking ?? typography.tracking) * sizePx;
  const widest = Math.max(0, ...lines.map((text) => measureTracked(ctx, text, trackingPx).width));
  if (widest > maxWidth && widest > 0) {
    sizePx *= maxWidth / widest;
    ctx.font = fontSpec(sizePx, weight, stack);
    trackingPx = (options.tracking ?? typography.tracking) * sizePx;
  }
  lines = lines.slice(0, maxLines);
  const lineHeightPx = sizePx * (options.lineHeight ?? Math.max(1.02, typography.lineHeight));
  return {
    lines,
    sizePx,
    lineHeightPx,
    totalHeight: lineHeightPx * lines.length,
    trackingPx,
    stack,
    weight,
    anchor: options.anchor ?? anchorY(typography.position, height),
  };
}

export interface PaintTrackedOptions {
  alpha?: number;
  stroke?: Paint;
  lineWidth?: number;
  baseline?: CanvasTextBaseline;
  shadow?: { colour: string; blur: number; x?: number; y?: number };
}

/** Draw tracked glyphs with optional outline, gradient fill and shadow. */
export function paintTracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  trackingPx: number,
  align: TextAlign,
  fill: Paint | null,
  options: PaintTrackedOptions = {},
): number {
  const measured = measureTracked(ctx, text, trackingPx);
  let cursor = align === 'center' ? x - measured.width / 2 : align === 'right' ? x - measured.width : x;
  ctx.save();
  ctx.globalAlpha *= options.alpha ?? 1;
  ctx.textAlign = 'left';
  ctx.textBaseline = options.baseline ?? 'middle';
  if (options.shadow) {
    ctx.shadowColor = options.shadow.colour;
    ctx.shadowBlur = options.shadow.blur;
    ctx.shadowOffsetX = options.shadow.x ?? 0;
    ctx.shadowOffsetY = options.shadow.y ?? 0;
  }
  if (options.stroke) {
    ctx.strokeStyle = options.stroke;
    ctx.lineWidth = options.lineWidth ?? 1;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }
  if (fill) ctx.fillStyle = fill;
  for (const glyph of measured.glyphs) {
    if (options.stroke) ctx.strokeText(glyph, cursor, y);
    if (fill) ctx.fillText(glyph, cursor, y);
    cursor += ctx.measureText(glyph).width + trackingPx;
  }
  ctx.restore();
  return measured.width;
}

export interface DrawLayoutOptions {
  fill: Paint | null;
  stroke?: Paint;
  lineWidth?: number;
  alpha?: number;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  rotation?: number;
  align?: TextAlign;
  baseline?: CanvasTextBaseline;
  shadow?: { colour: string; blur: number; x?: number; y?: number };
}

/** Paint a laid-out block around its shared vertical anchor. */
export function drawReferenceLayout(
  frame: LyricFrame,
  layout: ReferenceLayout,
  options: DrawLayoutOptions,
): void {
  if (!layout.lines.length) return;
  const { ctx, width } = frame;
  const x = width / 2;
  const scale = options.scale ?? 1;
  ctx.save();
  ctx.translate(x + (options.offsetX ?? 0), layout.anchor + (options.offsetY ?? 0));
  ctx.rotate(options.rotation ?? 0);
  ctx.scale(scale, scale);
  ctx.translate(-x, -layout.anchor);
  ctx.font = fontSpec(layout.sizePx, layout.weight, layout.stack);
  layout.lines.forEach((text, index) => {
    const y = layout.anchor +
      (index - (layout.lines.length - 1) / 2) * layout.lineHeightPx;
    paintTracked(
      ctx,
      text,
      x,
      y,
      layout.trackingPx,
      options.align ?? 'center',
      options.fill,
      {
        alpha: options.alpha,
        stroke: options.stroke,
        lineWidth: options.lineWidth,
        baseline: options.baseline ?? 'middle',
        shadow: options.shadow,
      },
    );
  });
  ctx.restore();
}

export function drawSmallText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  sizePx: number,
  colour: Paint,
  options: { weight?: number; stack?: string; align?: TextAlign; tracking?: number; alpha?: number; maxWidth?: number } = {},
): void {
  ctx.save();
  let fittedSize = sizePx;
  const stack = options.stack ?? '"Inter", ui-sans-serif, sans-serif';
  const weight = options.weight ?? 500;
  const baseTracking = options.tracking ?? sizePx * 0.08;
  ctx.font = fontSpec(fittedSize, weight, stack);
  if (options.maxWidth !== undefined) {
    const measured = measureTracked(ctx, text, baseTracking).width;
    if (measured > options.maxWidth && measured > 0) {
      fittedSize *= options.maxWidth / measured;
      ctx.font = fontSpec(fittedSize, weight, stack);
    }
  }
  paintTracked(
    ctx,
    text,
    x,
    y,
    baseTracking * (sizePx > 0 ? fittedSize / sizePx : 1),
    options.align ?? 'center',
    colour,
    { alpha: options.alpha, baseline: 'middle' },
  );
  ctx.restore();
}

/* ------------------------------------------------------------- local plates */

const REFERENCE_ASSET_FILES: Record<string, string> = {
  'cinema-gothic': 'cinema-gothic.webp',
  'cinema-cracked': 'cinema-cracked.webp',
  'cinema-a24': 'cinema-a24.webp',
  'cinema-highway': 'cinema-highway.webp',
  'cinema-panel': 'cinema-panel.webp',
  'cinema-summit': 'cinema-summit.webp',
  'collage-butterfly': 'collage-butterfly.webp',
  'collage-ms1': 'collage-ms1.webp',
  'collage-ms2': 'collage-ms2.webp',
  'collage-ms3': 'collage-ms3.webp',
  'mural-sanctuary': 'mural-sanctuary.webp',
  'mural-frame': 'mural-frame.webp',
  'mural-shimmer': 'mural-shimmer.webp',
  'rosehill-paper': 'rosehill-paper.webp',
  'rosehill-crest': 'rosehill-crest.png',
  'rosehill-rule': 'rosehill-rule.png',
  'poster-alpine': 'poster-alpine.webp',
  'poster-beach': 'poster-beach.webp',
  'poster-meadow': 'poster-meadow.webp',
  'poster-linen': 'poster-linen.webp',
  'poster-bloom': 'poster-bloom.webp',
  'poster-groove': 'poster-groove.webp',
  'rain-plate': 'rain-plate.webp',
};

const imageCache = new Map<string, HTMLImageElement>();

/** Start a local image request once; return it only after it has pixels. */
export function referenceImage(key: string): HTMLImageElement | null {
  let image = imageCache.get(key);
  const file = REFERENCE_ASSET_FILES[key];
  if (!file) return null;
  if (!image && typeof Image !== 'undefined') {
    image = new Image();
    image.decoding = 'async';
    image.src = `${import.meta.env.BASE_URL}effects/${file}`;
    imageCache.set(key, image);
  }
  if (!image || !image.complete || image.naturalWidth <= 0 || image.naturalHeight <= 0) return null;
  return image;
}

const tintedImageCache = new Map<string, HTMLCanvasElement>();

/** Tint a transparent local PNG once, matching the Rosehill source asset. */
export function tintedReferenceImage(key: string, colour: string): HTMLCanvasElement | null {
  const image = referenceImage(key);
  if (!image || typeof document === 'undefined') return null;
  const cacheKey = `${key}:${colour}`;
  const cached = tintedImageCache.get(cacheKey);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
  tintedImageCache.set(cacheKey, canvas);
  return canvas;
}

export function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
  zoom = 1,
  offsetX = 0,
  offsetY = 0,
): void {
  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;
  if (sourceWidth <= 0 || sourceHeight <= 0) return;
  const stageRatio = width / height;
  const imageRatio = sourceWidth / sourceHeight;
  let cropWidth = sourceWidth;
  let cropHeight = sourceHeight;
  if (imageRatio > stageRatio) cropWidth = sourceHeight * stageRatio;
  else cropHeight = sourceWidth / stageRatio;
  const cropX = (sourceWidth - cropWidth) / 2;
  const cropY = (sourceHeight - cropHeight) / 2;
  const drawWidth = width * zoom;
  const drawHeight = height * zoom;
  ctx.drawImage(
    image,
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    (width - drawWidth) / 2 + offsetX,
    (height - drawHeight) / 2 + offsetY,
    drawWidth,
    drawHeight,
  );
}

/** A restrained procedural plate used before a local image has decoded. */
export function paintFallbackPlate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  colours: [string, string, string],
  time = 0,
): void {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, colours[0]);
  gradient.addColorStop(0.52, colours[1]);
  gradient.addColorStop(1, colours[2]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 5; i += 1) {
    const x = width * (0.12 + hash(i * 19 + 2) * 0.76);
    const y = height * (0.15 + hash(i * 23 + 7) * 0.7);
    const radius = Math.min(width, height) * (0.18 + hash(i * 29) * 0.25);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, rgba(colours[i % 2 === 0 ? 0 : 2], 0.2));
    glow.addColorStop(1, rgba(colours[1], 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = colours[0];
  ctx.lineWidth = Math.max(1, width * 0.001);
  const drift = Math.sin(time * 0.2) * width * 0.01;
  for (let i = 0; i < 7; i += 1) {
    ctx.beginPath();
    ctx.moveTo(-width * 0.1 + drift, height * (0.15 + i * 0.12));
    ctx.lineTo(width * 1.1 + drift, height * (0.02 + i * 0.12));
    ctx.stroke();
  }
  ctx.restore();
}

export function paintPlate(
  frame: LyricFrame,
  key: string,
  fallback: [string, string, string],
  options: { zoom?: number; offsetX?: number; offsetY?: number; time?: number; filter?: string } = {},
): void {
  const { ctx, width, height } = frame;
  const image = referenceImage(key);
  if (image) {
    ctx.save();
    ctx.filter = options.filter ?? 'none';
    drawCoverImage(
      ctx,
      image,
      width,
      height,
      options.zoom ?? 1,
      options.offsetX ?? 0,
      options.offsetY ?? 0,
    );
    ctx.restore();
  } else {
    paintFallbackPlate(ctx, width, height, fallback, options.time ?? frame.time);
  }
}

export function drawVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strength = 0.42,
): void {
  if (strength <= 0) return;
  const gradient = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.16,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.72,
  );
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(0.62, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, `rgba(0,0,0,${clamp(strength)})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

export function drawGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amount: number,
  time: number,
  seed = 1,
  reduceMotion = false,
): void {
  if (amount <= 0.001) return;
  const count = Math.min(1100, Math.max(80, Math.floor((width * height) / 2400)));
  const tick = reduceMotion ? 0 : Math.floor(time * 12);
  ctx.save();
  ctx.globalAlpha = clamp(amount) * 0.22;
  for (let i = 0; i < count; i += 1) {
    const x = hash(i * 17 + seed + tick * 7) * width;
    const y = hash(i * 31 + seed * 3 + tick * 11) * height;
    const light = hash(i * 43 + seed) > 0.48;
    ctx.fillStyle = light ? '#fff' : '#000';
    const size = Math.max(0.6, Math.min(width, height) * 0.0012);
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

export function drawScanlines(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  spacing: number,
  alpha: number,
): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha);
  ctx.fillStyle = '#000';
  const step = Math.max(2, spacing);
  for (let y = 0; y < height; y += step) ctx.fillRect(0, y, width, Math.max(1, step * 0.22));
  ctx.restore();
}

export function drawFrameBorder(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  colour: string,
  inset = 0.045,
  alpha = 0.5,
): void {
  ctx.save();
  ctx.globalAlpha = clamp(alpha);
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(1, Math.min(width, height) * 0.002);
  const x = width * inset;
  const y = height * inset;
  ctx.strokeRect(x, y, width - x * 2, height - y * 2);
  ctx.restore();
}

export function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colour: Paint,
  points = 4,
  rotation = 0,
): void {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const angle = rotation + (i / (points * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? radius : radius * 0.28;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colour: Paint,
  rotation = 0,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, radius * 0.85);
  ctx.bezierCurveTo(-radius * 1.25, radius * 0.05, -radius * 0.9, -radius * 0.85, 0, -radius * 0.35);
  ctx.bezierCurveTo(radius * 0.9, -radius * 0.85, radius * 1.25, radius * 0.05, 0, radius * 0.85);
  ctx.fill();
  ctx.restore();
}

export function lineTime(frame: LyricFrame): number {
  return Math.max(0, frame.time - frame.line.startMs / 1000);
}

export function motionTime(frame: LyricFrame): number {
  return frame.reduceMotion ? 0 : frame.time;
}

export function audioEnergy(frame: LyricFrame): number {
  return clamp(frame.audio.level * 0.35 + frame.audio.bass * 0.45 + frame.audio.beat * 0.2);
}
