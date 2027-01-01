/**
 * Canvas runtime for the imported Lyric Effects catalogue.
 *
 * The reference suite is a set of DOM/CSS experiments. Everything here is a
 * deterministic Canvas2D re-creation of the same type, timing, colour and
 * motion language, so the effects work in the editor, thumbnails, posters and
 * the recorded export without an iframe.
 */
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber } from '@/engine/contracts';
import { anchorY, applyCasing, drawTrackedText, fontSpec, measureTracked, withAlpha, wrapText } from '@/engine/text';
import { ensureStackLoaded, nearestWeight } from '@/features/typography/fonts';
import { radialPool, shadeHex } from '../../premiumFinish';

export type Fill = string | CanvasGradient | CanvasPattern;

export const clamp = (value: number, min = 0, max = 1): number => Math.max(min, Math.min(max, value));

export function noise(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function hash(seed: number): number {
  let value = seed | 0;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

export const easeOutCubic = (t: number): number => 1 - (1 - clamp(t)) ** 3;
export const easeOutQuint = (t: number): number => 1 - (1 - clamp(t)) ** 5;
export const easeOutExpo = (t: number): number => (t >= 1 ? 1 : 1 - 2 ** (-10 * clamp(t)));
export const easeInOutCubic = (t: number): number =>
  clamp(t) < 0.5 ? 4 * clamp(t) ** 3 : 1 - (-2 * clamp(t) + 2) ** 3 / 2;

export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (value: number) => number {
  const curve = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  return (value: number) => {
    const target = clamp(value);
    let low = 0;
    let high = 1;
    for (let i = 0; i < 14; i += 1) {
      const middle = (low + high) / 2;
      if (curve(middle, x1, x2) < target) low = middle;
      else high = middle;
    }
    return curve((low + high) / 2, y1, y2);
  };
}

export const easeOutBack = (t: number, overshoot = 1.4): number => {
  const x = clamp(t) - 1;
  return 1 + (overshoot + 1) * x ** 3 + overshoot * x ** 2;
};

export const easeElastic = (t: number): number => {
  const x = clamp(t);
  if (x === 0 || x === 1) return x;
  return 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};

export function hexToRgb(colour: string): [number, number, number] | null {
  const hex = colour.replace('#', '').trim();
  if (hex.length === 3) {
    return [Number.parseInt(hex[0]! + hex[0]!, 16), Number.parseInt(hex[1]! + hex[1]!, 16), Number.parseInt(hex[2]! + hex[2]!, 16)];
  }
  if (hex.length !== 6) return null;
  return [Number.parseInt(hex.slice(0, 2), 16), Number.parseInt(hex.slice(2, 4), 16), Number.parseInt(hex.slice(4, 6), 16)];
}

export function mixColour(a: string, b: string, amount: number): string {
  const av = hexToRgb(a);
  const bv = hexToRgb(b);
  if (!av || !bv) return a;
  const t = clamp(amount);
  return `rgb(${Math.round(av[0] + (bv[0] - av[0]) * t)},${Math.round(av[1] + (bv[1] - av[1]) * t)},${Math.round(av[2] + (bv[2] - av[2]) * t)})`;
}

export function rgba(colour: string, alpha: number): string {
  const rgb = hexToRgb(colour);
  if (!rgb) return colour;
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(alpha)})`;
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export interface Unit {
  text: string;
  /** Centre of the unit. */
  x: number;
  y: number;
  width: number;
  index: number;
  lineIndex: number;
  lineCount: number;
  charIndex: number;
  wordIndex: number;
  total: number;
}

export interface Scene {
  frame: LyricFrame;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** Loop-local time, already divided by the speed control. */
  t: number;
  /** Time since the line started, in seconds. */
  elapsed: number;
  duration: number;
  lines: string[];
  /** Shared lyric glyph size; motion and scene geometry continue using sizePx. */
  textSizePx: number;
  sizePx: number;
  lineHeightPx: number;
  trackingPx: number;
  stack: string;
  weight: number;
  anchor: number;
  color: string;
  audio: LyricFrame['audio'];
  scale: number;
  /** The project's reduced-motion flag, for damping bespoke motion. */
  reduced: boolean;
}

export interface ImportedOptions {
  id: string;
  name: string;
  category: string;
  description: string;
  /** Base animation length in seconds. */
  duration?: number;
  font?: string;
  weight?: number;
  casing?: 'upper' | 'lower' | 'title' | 'none';
  /** Font size as a fraction of stage height. */
  size?: number;
  maxWidth?: number;
  maxLines?: number;
  lineHeight?: number;
  tracking?: number;
  color?: string;
  controls?: ControlDefinition[];
  draw: (scene: Scene) => void;
}

const BASE_CONTROLS: ControlDefinition[] = [
  {
    key: 'speed',
    label: 'Speed',
    type: 'slider',
    min: 0.35,
    max: 2,
    step: 0.05,
    default: 1,
    format: (value: number) => `${value.toFixed(2)}×`,
  },
  {
    key: 'scale',
    label: 'Scale',
    type: 'slider',
    min: 0.55,
    max: 1.45,
    step: 0.01,
    default: 1,
    format: (value: number) => `${Math.round(value * 100)}%`,
  },
  {
    key: 'hold',
    label: 'Hold',
    type: 'slider',
    min: 0,
    max: 4,
    step: 0.1,
    default: 0.8,
    format: (value: number) => `${value.toFixed(1)}s`,
  },
];

export function createScene(frame: LyricFrame, options: ImportedOptions): Scene | null {
  const { ctx, width, height, typography } = frame;
  const source = frame.line.text.trim();
  if (!source || frame.line.upcoming) return null;

  const casing = options.casing ?? 'none';
  const text =
    casing === 'none'
      ? applyCasing(source, typography.casing)
      : casing === 'upper'
        ? source.toUpperCase()
        : casing === 'lower'
          ? source.toLowerCase()
          : applyCasing(source, 'title');

  const isLyricFX = options.category === 'LyricFX';
  const stack = isLyricFX ? '"Techna Sans", ui-sans-serif, system-ui, sans-serif' : options.font ?? frame.fontStack;
  if (isLyricFX) ensureStackLoaded(stack);
  const weight = isLyricFX ? 400 : nearestWeight(typography.familyId, options.weight ?? typography.weight);
  const maxWidth = width * (options.maxWidth ?? 0.84);
  const maxLines = options.maxLines ?? 3;
  const trackingEm = options.tracking ?? 0;
  let sizePx = height * (options.size ?? typography.sizePct / 100);
  sizePx *= readNumber(frame.config, 'scale', 1);
  sizePx = Math.max(8, sizePx);
  // LyricFX treatments share one glyph size. Keep sizePx untouched for each
  // treatment's original motion, glow, and decorative geometry calculations.
  let textSizePx = options.category === 'LyricFX' ? height * 0.13 : sizePx;
  textSizePx *= readNumber(frame.config, 'scale', 1);
  textSizePx = Math.max(8, textSizePx);

  let layoutSizePx = options.category === 'LyricFX' ? textSizePx : sizePx;
  let lines: string[] = [];
  let trackingPx = 0;
  for (let attempt = 0; attempt < 18; attempt += 1) {
    ctx.font = fontSpec(layoutSizePx, weight, stack);
    trackingPx = trackingEm * layoutSizePx;
    lines = [];
    for (const paragraph of text.split(/\n+/)) {
      lines.push(...wrapText(ctx, paragraph, maxWidth, trackingPx));
    }
    if (lines.length <= maxLines) break;
    layoutSizePx *= 0.9;
  }
  if (!lines.length) return null;
  lines = lines.slice(0, maxLines);

  ctx.font = fontSpec(layoutSizePx, weight, stack);
  const widest = Math.max(...lines.map((line) => measureTracked(ctx, line, trackingPx).width));
  if (widest > maxWidth) {
    layoutSizePx *= maxWidth / widest;
    trackingPx = trackingEm * layoutSizePx;
  }
  textSizePx = layoutSizePx;
  if (options.category !== 'LyricFX') sizePx = layoutSizePx;

  const lineHeightPx = textSizePx * (options.lineHeight ?? Math.max(1.02, typography.lineHeight));
  const hold = readNumber(frame.config, 'hold', 0.8);
  const speed = Math.max(0.1, readNumber(frame.config, 'speed', 1));
  const duration = Math.max(0.3, options.duration ?? 2.4) + hold;
  const elapsed = Math.max(0, frame.time - frame.line.startMs / 1000);
  const t = (elapsed / speed) % duration;

  return {
    frame,
    ctx,
    width,
    height,
    t,
    elapsed,
    duration,
    lines,
    textSizePx,
    sizePx,
    lineHeightPx,
    trackingPx,
    stack,
    weight,
    anchor: anchorY(typography.position, height),
    color: options.color ?? typography.color,
    audio: frame.audio,
    scale: readNumber(frame.config, 'scale', 1),
    reduced: frame.reduceMotion,
  };
}

export function setFont(scene: Scene, sizePx = scene.textSizePx, weight = scene.weight, stack = scene.stack): void {
  scene.ctx.font = fontSpec(sizePx, weight, stack);
}

export function lineBaseline(scene: Scene, index: number): number {
  return scene.anchor + (index - (scene.lines.length - 1) / 2) * scene.lineHeightPx + scene.textSizePx * 0.34;
}

export function lineWidth(scene: Scene, text: string): number {
  setFont(scene);
  return measureTracked(scene.ctx, text, scene.trackingPx).width;
}

export function drawLine(
  scene: Scene,
  text: string,
  x: number,
  y: number,
  options: {
    fill?: Fill;
    alpha?: number;
    stroke?: string;
    lineWidth?: number;
    tracking?: number;
    align?: CanvasTextAlign;
    shadow?: { colour: string; blur: number; x?: number; y?: number };
  } = {},
): number {
  const { ctx } = scene;
  const alpha = options.alpha ?? 1;
  if (alpha <= 0.001) return 0;
  ctx.save();
  ctx.globalAlpha *= alpha;
  setFont(scene);
  if (options.shadow) {
    ctx.shadowColor = options.shadow.colour;
    ctx.shadowBlur = options.shadow.blur;
    ctx.shadowOffsetX = options.shadow.x ?? 0;
    ctx.shadowOffsetY = options.shadow.y ?? 0;
  }
  const width = drawTrackedText(
    ctx,
    text,
    x,
    y,
    options.tracking ?? scene.trackingPx,
    options.align === 'left' ? 'left' : options.align === 'right' ? 'right' : 'center',
    (options.fill ?? scene.color) as unknown as string,
  );
  if (options.stroke) {
    ctx.strokeStyle = options.stroke;
    ctx.lineWidth = options.lineWidth ?? Math.max(1, scene.sizePx * 0.02);
    ctx.lineJoin = 'round';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const total = measureTracked(ctx, text, options.tracking ?? scene.trackingPx);
    let cursor = options.align === 'left' ? x : options.align === 'right' ? x - total.width : x - total.width / 2;
    for (const glyph of total.glyphs) {
      ctx.strokeText(glyph, cursor, y);
      cursor += ctx.measureText(glyph).width + (options.tracking ?? scene.trackingPx);
    }
  }
  ctx.restore();
  return width;
}

export function lineUnits(scene: Scene): Unit[] {
  const total = scene.lines.length;
  return scene.lines.map((text, index) => ({
    text,
    x: scene.width / 2,
    y: lineBaseline(scene, index),
    width: lineWidth(scene, text),
    index,
    lineIndex: index,
    lineCount: total,
    charIndex: 0,
    wordIndex: 0,
    total,
  }));
}

export function wordUnits(scene: Scene, lineIndex?: number): Unit[] {
  const units: Unit[] = [];
  const indices = lineIndex === undefined ? scene.lines.map((_, index) => index) : [lineIndex];
  let running = 0;
  for (const index of indices) {
    const text = scene.lines[index] ?? '';
    const words = text.split(/\s+/).filter(Boolean);
    setFont(scene);
    const space = scene.ctx.measureText(' ').width + scene.trackingPx;
    const widths = words.map((word) => measureTracked(scene.ctx, word, scene.trackingPx).width);
    const totalWidth = widths.reduce((sum, width) => sum + width, 0) + space * Math.max(0, words.length - 1);
    let x = scene.width / 2 - totalWidth / 2;
    words.forEach((word, wordIndex) => {
      units.push({
        text: word,
        x: x + (widths[wordIndex] ?? 0) / 2,
        y: lineBaseline(scene, index),
        width: widths[wordIndex] ?? 0,
        index: running,
        lineIndex: index,
        lineCount: scene.lines.length,
        charIndex: 0,
        wordIndex,
        total: words.length,
      });
      x += (widths[wordIndex] ?? 0) + space;
      running += 1;
    });
  }
  return units;
}

export function charUnits(scene: Scene, lineIndex?: number): Unit[] {
  const units: Unit[] = [];
  const indices = lineIndex === undefined ? scene.lines.map((_, index) => index) : [lineIndex];
  let running = 0;
  for (const index of indices) {
    const text = scene.lines[index] ?? '';
    const glyphs = Array.from(text);
    setFont(scene);
    const widths = glyphs.map((glyph) => measureTracked(scene.ctx, glyph, scene.trackingPx).width);
    const totalWidth = widths.reduce((sum, width) => sum + width, 0);
    let x = scene.width / 2 - totalWidth / 2;
    glyphs.forEach((glyph, charIndex) => {
      units.push({
        text: glyph,
        x: x + (widths[charIndex] ?? 0) / 2,
        y: lineBaseline(scene, index),
        width: widths[charIndex] ?? 0,
        index: running,
        lineIndex: index,
        lineCount: scene.lines.length,
        charIndex,
        wordIndex: 0,
        total: glyphs.length,
      });
      x += widths[charIndex] ?? 0;
      running += 1;
    });
  }
  return units;
}

export interface UnitTransform {
  dx?: number;
  dy?: number;
  scale?: number;
  scaleX?: number;
  scaleY?: number;
  rotate?: number;
  skewX?: number;
  alpha?: number;
  blur?: number;
  clip?: { x: number; y: number; width: number; height: number };
}

/** Draw one unit around its own centre, applying the full CSS-like transform. */
export function drawUnit(
  scene: Scene,
  unit: Unit,
  transform: UnitTransform,
  paint: (ctx: CanvasRenderingContext2D) => void,
): void {
  const { ctx } = scene;
  const alpha = transform.alpha ?? 1;
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(unit.x + (transform.dx ?? 0), unit.y + (transform.dy ?? 0));
  if (transform.rotate) ctx.rotate(transform.rotate);
  if (transform.skewX) ctx.transform(1, 0, Math.tan(transform.skewX), 1, 0, 0);
  const sx = (transform.scale ?? 1) * (transform.scaleX ?? 1);
  const sy = (transform.scale ?? 1) * (transform.scaleY ?? 1);
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  if (transform.blur && transform.blur > 0.1) ctx.filter = `blur(${transform.blur.toFixed(2)}px)`;
  if (transform.clip) {
    ctx.beginPath();
    ctx.rect(transform.clip.x, transform.clip.y, transform.clip.width, transform.clip.height);
    ctx.clip();
  }
  paint(ctx);
  ctx.restore();
}

export function withClip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  paint: () => void,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, Math.max(0, width), Math.max(0, height));
  ctx.clip();
  paint();
  ctx.restore();
}

export function fitSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  size: number,
  weight: number,
  stack: string,
): number {
  ctx.font = fontSpec(size, weight, stack);
  const width = Math.max(1, ctx.measureText(text).width);
  return size * Math.min(1, maxWidth / width);
}

export function makeEffect(options: ImportedOptions): LyricRenderer {
  const controls = [...BASE_CONTROLS, ...(options.controls ?? [])];
  const defaultConfig: Record<string, number | string | boolean> = {};
  for (const control of controls) defaultConfig[control.key] = control.default;
  return {
    kind: 'lyric',
    id: options.id,
    name: options.name,
    description: options.description,
    category: options.category,
    controls,
    defaultConfig,
    previewCycle: options.duration ?? 2.4,
    ...(options.font ? { fontStack: options.font } : {}),
    draw(frame) {
      const scene = createScene(frame, options);
      if (!scene) return;
      options.draw(scene);
    },
  };
}

/** A subtle, deterministic star/dust field shared by atmospheric effects. */
export function dustField(
  scene: Scene,
  count: number,
  colour: string,
  alpha = 0.35,
  speed = 6,
): void {
  const { ctx, width, height, t } = scene;
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const seed = hash(i * 71 + 13);
    const x = hash(i * 37 + 5) * width;
    const y = (hash(i * 53 + 7) * height + t * speed * (0.4 + seed)) % height;
    const radius = 0.4 + seed * 1.8;
    ctx.fillStyle = withAlpha(colour, alpha * (0.25 + seed * 0.75));
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function vignette(scene: Scene): void {
  const { ctx, width, height } = scene;
  const gradient = ctx.createRadialGradient(width / 2, height / 2, height * 0.2, width / 2, height / 2, width * 0.75);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, 'rgba(0,0,0,0.52)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

export function stage(scene: Scene, colour = '#080b11'): void {
  radialPool(scene.ctx, scene.width, scene.height, [
    [0, shadeHex(colour, 0.10)],
    [0.6, colour],
    [1, shadeHex(colour, -0.20)],
  ], 0.5, 0.44, 0.85);
}

export function scanlines(scene: Scene, spacing = 3, alpha = 0.12): void {
  const { ctx, width, height } = scene;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = '#000';
  for (let y = 0; y < height; y += spacing) ctx.fillRect(0, y, width, 1);
  ctx.restore();
}

export function grain(scene: Scene, count = 2200, alpha = 0.05): void {
  const { ctx, width, height, t } = scene;
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const x = hash(i * 13 + Math.floor(t * 24) * 7) * width;
    const y = hash(i * 29 + Math.floor(t * 24) * 11) * height;
    ctx.fillStyle = `rgba(255,255,255,${alpha * hash(i * 3)})`;
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.restore();
}
