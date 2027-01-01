/**
 * Neon Flow: condensed caps filled with a looping neon ramp that pours downward
 * and bends around the inside of every letter, finished with a thin lit rim.
 *
 * Each line is analysed once (phase, coverage and rim per pixel); a frame then
 * only shifts the phase through the colour table, so playback stays cheap.
 * The ramp, loop length and edge bend were measured from a screen recording.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { drawTrackedText, fontSpec, measureTracked } from '@/engine/text';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { alignmentX, prepareLine, type PreparedLine } from '../shared';
import { blur } from './acidGlow';
import { radialPool } from '../premiumFinish';

const STACK = '"Anton", Impact, "Arial Narrow", sans-serif';
/** Seconds for the ramp to repeat. */
const LOOP_SECONDS = 6.85;
/** Ramp repeats per cap height. */
const BANDS_PER_CAP = 0.565;
/** How far round the loop the colour at a letter's edge is shifted. */
const EDGE_SHIFT = 0.41;

/** One full loop, evenly spaced, in playback order. */
const RAMP = [
  '940f66', 'b9175f', 'e31e55', 'fa2256', 'fc266b', 'fe2b85', 'fc2b9e', 'fd31c2', 'fd33df',
  'fa4bf0', 'f384f4', 'e8b6f6', 'e6ecf9', 'c8f9fc', '92f0ff', '66e6fd', '42dcfc', '1ad6fe',
  '03c3fb', '0da9ff', '197ffc', '2656fe', '303cff', '3a1bff', '3e02f2', '3503c1', '29048f',
  '1b0060', '15043a', '130425', '210139', '320050', '450067', '660871', '8f1168',
].map((hex) => [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)));

const STEPS = 1024;
let lut: Uint8ClampedArray | null = null;

export function neonRamp(): Uint8ClampedArray {
  if (lut) return lut;
  lut = new Uint8ClampedArray(STEPS * 3);
  for (let i = 0; i < STEPS; i += 1) {
    const at = (i / STEPS) * RAMP.length;
    const a = RAMP[Math.floor(at)]!;
    const b = RAMP[(Math.floor(at) + 1) % RAMP.length]!;
    for (let c = 0; c < 3; c += 1) lut[i * 3 + c] = a[c]! + (b[c]! - a[c]!) * (at % 1);
  }
  return lut;
}

interface Field {
  key: string;
  x: number;
  y: number;
  image: ImageData;
  /** Offsets of painted pixels, with their fixed phase and rim strength. */
  at: Uint32Array;
  phase: Float32Array;
  rim: Float32Array;
}

let surface: HTMLCanvasElement | null = null;
let field: Field | null = null;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function buildField(
  frame: LyricFrame,
  prepared: PreparedLine,
  buffer: CanvasRenderingContext2D,
  scale: number,
  depth: number,
): Field | null {
  const { typography, width, height } = frame;
  const { layout } = prepared;
  buffer.font = fontSpec(layout.sizePx, 400, STACK);
  // The measured width is in the key so a fallback-face mask is rebuilt once the font loads.
  const key = [
    layout.lines.join('\n'), layout.sizePx, layout.trackingPx, layout.lineHeightPx, typography.align,
    typography.position, width, height, scale, depth, buffer.measureText(prepared.text).width,
  ].join('|');
  if (field?.key === key) return field;

  const cap = buffer.measureText('H').actualBoundingBoxAscent || layout.sizePx * 0.86;
  const lineHeight = Math.max(layout.lineHeightPx, cap * 1.2);
  const widest = Math.max(1, ...layout.lines.map((text) => measureTracked(buffer, text, layout.trackingPx).width));
  const block = lineHeight * (layout.lines.length - 1) + cap;
  const fit = Math.min(1, (width * 0.9) / widest, (height * 0.86) / block);
  const size = layout.sizePx * fit;
  const capPx = cap * fit;
  const step = lineHeight * fit;
  const total = block * fit;
  const top = Math.max(height * 0.07, Math.min(height * 0.93 - total, prepared.anchor - total / 2));
  const anchorX = alignmentX(typography.align, width);
  const left = typography.align === 'left' ? anchorX : typography.align === 'right' ? anchorX - widest * fit : anchorX - (widest * fit) / 2;

  const pad = capPx * 0.3;
  const x0 = Math.floor((left - pad) * scale);
  const y0 = Math.floor((top - pad) * scale);
  const w = Math.max(2, Math.ceil((widest * fit + pad * 2) * scale));
  const h = Math.max(2, Math.ceil((total + pad * 2) * scale));
  surface!.width = w;
  surface!.height = h;
  buffer.setTransform(scale, 0, 0, scale, -x0, -y0);
  buffer.font = fontSpec(size, 400, STACK);
  layout.lines.forEach((text, index) => {
    drawTrackedText(buffer, text, anchorX, top + step * index + capPx, layout.trackingPx * fit, typography.align, '#ffffff');
  });
  buffer.setTransform(1, 0, 0, 1, 0, 0);

  const pixels = buffer.getImageData(0, 0, w, h).data;
  const mask = new Float32Array(w * h);
  for (let i = 0; i < mask.length; i += 1) mask[i] = (pixels[i * 4 + 3] ?? 0) / 255;
  const capBuf = capPx * scale;
  const corner = Math.max(1, Math.round(capBuf * 0.008));
  const round = blur(mask, w, h, corner);
  const bend = blur(mask, w, h, capBuf * depth);
  const halo = blur(mask, w, h, capBuf * 0.018);

  const image = buffer.createImageData(w, h);
  const at: number[] = [];
  const phase: number[] = [];
  const rim: number[] = [];
  for (let y = 0; y < h; y += 1) {
    // Every row of lettering restarts the ramp from its own cap line.
    const sy = (y + y0 + 0.5) / scale;
    const row = Math.max(0, Math.min(layout.lines.length - 1, Math.floor((sy - top + (step - capPx) / 2) / step)));
    const capRel = (sy - top - row * step) / capPx;
    for (let x = 0; x < w; x += 1) {
      const n = y * w + x;
      const s = round[n]!;
      const cover = clamp01((s - 0.5) * corner * 2.4 + 0.5);
      const glow = halo[n]! * 0.55;
      const alpha = cover + (1 - cover) * glow;
      if (alpha < 0.01) continue;
      image.data[n * 4 + 3] = alpha * 255;
      at.push(n);
      phase.push(0.281 - BANDS_PER_CAP * capRel + EDGE_SHIFT * Math.min(0.62, 2 * (1 - bend[n]!)));
      // Positive: lit rim just inside the edge. -1: purple spill outside it.
      rim.push(cover < 0.5 ? -1 : clamp01(1 - Math.abs(s - 0.7) / 0.28));
    }
  }
  field = {
    key,
    x: x0 / scale,
    y: y0 / scale,
    image,
    at: Uint32Array.from(at),
    phase: Float32Array.from(phase),
    rim: Float32Array.from(rim),
  };
  return field;
}

export const NEON_FLOW_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'neon-flow',
  name: 'Neon Flow',
  description: 'Tall condensed caps with a neon ramp pouring through them and a thin lit rim.',
  category: 'Neon & Light',
  fontStack: STACK,
  previewCycle: LOOP_SECONDS,
  controls: [
    { key: 'backdrop', label: 'Backdrop', type: 'select', default: 'black', options: [{ value: 'black', label: 'Black' }, { value: 'overlay', label: 'Over background' }] },
    { key: 'speed', label: 'Flow speed', type: 'slider', min: 0, max: 2.5, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'depth', label: 'Edge depth', type: 'slider', min: 0.01, max: 0.07, step: 0.001, default: 0.031, format: (v: number) => `${Math.round((v / 0.031) * 100)}%` },
  ],
  defaultConfig: { backdrop: 'black', speed: 1, depth: 0.031 },
  draw(frame) {
    const { ctx, width, height, typography, reduceMotion } = frame;
    ensureStackLoaded(STACK);
    if (readString(frame.config, 'backdrop', 'black') === 'black') {
      radialPool(ctx, width, height, [[0, '#0a0618'], [0.5, '#030309'], [1, '#000000']], 0.5, 0.46, 0.85);
      radialPool(ctx, width, height, [[0, 'rgba(88,48,190,0.20)'], [1, 'rgba(88,48,190,0)']], 0.5, 0.5, 0.55);
    }

    const prepared = prepareLine(
      { ...frame, typography: { ...typography, casing: 'upper' } },
      { maxWidthFraction: 0.82, maxLines: 3, sizeMultiplier: 4.2, fontStack: STACK },
    );
    if (!prepared.visible || typeof document === 'undefined') return;

    surface ??= document.createElement('canvas');
    const buffer = surface.getContext('2d', { willReadFrequently: true });
    if (!buffer) return;
    const scale = Math.min(1, 1440 / Math.max(width, height));
    const built = buildField(frame, prepared, buffer, scale, readNumber(frame.config, 'depth', 0.031));
    if (!built) return;

    const colours = neonRamp();
    const time = reduceMotion ? 2 : frame.time * readNumber(frame.config, 'speed', 1);
    const shift = time / LOOP_SECONDS;
    const { image, at, phase, rim } = built;
    const data = image.data;
    for (let j = 0; j < at.length; j += 1) {
      const i = at[j]! * 4;
      const lit = rim[j]!;
      if (lit < 0) {
        data[i] = 84;
        data[i + 1] = 14;
        data[i + 2] = 112;
        continue;
      }
      const p = phase[j]! + shift;
      const c = (((p - Math.floor(p)) * STEPS) | 0) * 3;
      const white = lit * 0.38;
      data[i] = colours[c]! + (214 - colours[c]!) * white;
      data[i + 1] = colours[c + 1]! + (200 - colours[c + 1]!) * white;
      data[i + 2] = colours[c + 2]! + (255 - colours[c + 2]!) * white;
    }
    buffer.putImageData(image, 0, 0);

    ctx.save();
    ctx.globalAlpha *= clamp01(Math.min(prepared.elapsed / 0.12 + 0.2, prepared.remaining / 0.2));
    ctx.drawImage(surface, built.x, built.y, surface.width / scale, surface.height / scale);
    ctx.restore();
  },
};
