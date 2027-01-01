/**
 * Acid Glow: black liquid lettering wrapped in a thermal halo on black.
 *
 * The line is rasterised into a small mask, blurred twice (tight and wide),
 * then each frame is warped and gradient-mapped through a palette ramp. The
 * blur is done in JS because `ctx.filter` is not available in every browser.
 * Only the halo melts: the lettering on top is drawn crisp at full size so the
 * words stay readable over any background.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { drawTrackedText, fontSpec } from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';
import { alignmentX, easeOutCubic, hashNoise, prepareLine, type PreparedLine } from '../shared';
import { radialPool } from '../premiumFinish';

/** Ramp stops: [density, r, g, b, a]. Density rises toward the glyph core. */
type Stop = [number, number, number, number, number];

const ramp = (rim: string, mid: string, hot: string, edge: string): Stop[] => {
  const rgb = (hex: string) =>
    [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  return [
    [0, ...rgb(rim), 0],
    [0.07, ...rgb(rim), 0.75],
    [0.15, ...rgb(rim), 1],
    [0.25, ...rgb(mid), 1],
    [0.34, ...rgb(hot), 1],
    [0.43, ...rgb(edge), 1],
    [0.53, 6, 4, 5, 1],
    [1, 6, 4, 5, 1],
  ];
};

const PALETTES: { id: string; name: string; stops: Stop[] }[] = [
  { id: 'thermal', name: 'Thermal', stops: ramp('#3f74e0', '#f2b23c', '#f0561f', '#7a0c14') },
  { id: 'toxic', name: 'Toxic', stops: ramp('#0f9d8f', '#d8f53a', '#4fd61c', '#0b4a1c') },
  { id: 'ultraviolet', name: 'Ultraviolet', stops: ramp('#4b3bff', '#ff6ad5', '#b026ff', '#2a0650') },
  { id: 'ice', name: 'Ice', stops: ramp('#1c46c9', '#eaffff', '#48d5ff', '#08266b') },
  { id: 'sunset', name: 'Sunset', stops: ramp('#a234a8', '#ffd45a', '#ff5a6e', '#5c0a3c') },
  { id: 'mono', name: 'Mono', stops: ramp('#6d6d72', '#ffffff', '#c9c9ce', '#2a2a2e') },
];

const luts = new Map<string, Uint8ClampedArray>();

function paletteLut(id: string): Uint8ClampedArray {
  const palette = PALETTES.find((entry) => entry.id === id) ?? PALETTES[0]!;
  let lut = luts.get(palette.id);
  if (lut) return lut;
  lut = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i += 1) {
    const v = i / 255;
    const next = palette.stops.findIndex((stop) => stop[0] >= v);
    const b = palette.stops[Math.max(1, next)]!;
    const a = palette.stops[Math.max(1, next) - 1]!;
    const t = (v - a[0]) / Math.max(0.0001, b[0] - a[0]);
    for (let c = 0; c < 3; c += 1) lut[i * 4 + c] = a[c + 1]! + (b[c + 1]! - a[c + 1]!) * t;
    lut[i * 4 + 3] = (a[4] + (b[4] - a[4]) * t) * 255;
  }
  luts.set(palette.id, lut);
  return lut;
}

/** Three-pass running-sum box blur, a close stand-in for a Gaussian. */
export function blur(source: Float32Array, w: number, h: number, radius: number): Float32Array {
  const out = Float32Array.from(source);
  const line = new Float32Array(Math.max(w, h));
  const r = Math.max(1, Math.round(radius));
  const span = r * 2 + 1;
  const run = (start: number, step: number, length: number) => {
    for (let i = 0; i < length; i += 1) line[i] = out[start + i * step]!;
    let sum = 0;
    for (let i = 0; i <= r && i < length; i += 1) sum += line[i]!;
    for (let i = 0; i < length; i += 1) {
      out[start + i * step] = sum / span;
      if (i + r + 1 < length) sum += line[i + r + 1]!;
      if (i - r >= 0) sum -= line[i - r]!;
    }
  };
  for (let pass = 0; pass < 3; pass += 1) {
    for (let y = 0; y < h; y += 1) run(y * w, 1, w);
    for (let x = 0; x < w; x += 1) run(x, w, h);
  }
  return out;
}

/** Bilinear read, so warped edges stay smooth. */
function sample(data: Float32Array, at: number, w: number, fx: number, fy: number): number {
  const top = data[at]! + (data[at + 1]! - data[at]!) * fx;
  const bottom = data[at + w]! + (data[at + w + 1]! - data[at + w]!) * fx;
  return top + (bottom - top) * fy;
}

interface Field {
  key: string;
  tight: Float32Array;
  wide: Float32Array;
}

let surface: HTMLCanvasElement | null = null;
let field: Field | null = null;

function buildField(
  frame: LyricFrame,
  prepared: PreparedLine,
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  spread: number,
  swellRatio: number,
): Field {
  const { typography, width } = frame;
  const { layout } = prepared;
  const scale = w / width;
  const size = layout.sizePx * scale;
  const key = [
    layout.lines.join('\n'), prepared.stack, typography.familyId, typography.weight,
    typography.align, typography.position, layout.trackingPx, layout.lineHeightPx, size, w, h, spread, swellRatio,
  ].join('|');
  if (field?.key === key) return field;

  ctx.clearRect(0, 0, w, h);
  ctx.font = fontSpec(size, nearestWeight(typography.familyId, typography.weight), prepared.stack);
  const x = alignmentX(typography.align, width) * scale;
  const top = (prepared.anchor - layout.totalHeight / 2) * scale;
  // Stamping the fill around a small circle fattens thin faces into solid blobs.
  const swell = size * swellRatio;
  layout.lines.forEach((text, index) => {
    const baseline = top + layout.lineHeightPx * scale * (index + 0.5) + size * 0.34;
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      drawTrackedText(
        ctx, text, x + Math.cos(angle) * swell, baseline + Math.sin(angle) * swell,
        (layout.trackingPx + layout.sizePx * 0.05) * scale, typography.align, '#ffffff',
      );
    }
  });
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const mask = new Float32Array(w * h);
  for (let i = 0; i < mask.length; i += 1) mask[i] = (pixels[i * 4 + 3] ?? 0) / 255;

  field = {
    key,
    tight: blur(mask, w, h, size * 0.055),
    wide: blur(mask, w, h, size * (0.12 + spread * 0.18)),
  };
  return field;
}

/** The readable lettering, laid out exactly like the mask but never warped. */
function drawFace(frame: LyricFrame, prepared: PreparedLine): void {
  const { ctx, width, typography } = frame;
  const { layout } = prepared;
  const x = alignmentX(typography.align, width);
  const top = prepared.anchor - layout.totalHeight / 2;
  ctx.font = fontSpec(layout.sizePx, nearestWeight(typography.familyId, typography.weight), prepared.stack);
  layout.lines.forEach((text, index) => {
    const baseline = top + layout.lineHeightPx * (index + 0.5) + layout.sizePx * 0.34;
    drawTrackedText(
      ctx, text, x, baseline, layout.trackingPx + layout.sizePx * 0.05, typography.align, typography.color,
    );
  });
}

export const ACID_GLOW_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'acid-glow',
  name: 'Acid Glow',
  description: 'Crisp lettering inside a melting, grainy thermal halo, in six colourways.',
  category: 'Neon & Light',
  controls: [
    {
      key: 'palette',
      label: 'Colour',
      type: 'select',
      default: 'thermal',
      options: PALETTES.map((palette) => ({ value: palette.id, label: palette.name })),
    },
    {
      key: 'letters',
      label: 'Letters',
      type: 'select',
      default: 'bright',
      options: [
        { value: 'bright', label: 'Bright (text colour)' },
        { value: 'black', label: 'Black' },
      ],
    },
    { key: 'spread', label: 'Glow spread', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.5, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'melt', label: 'Melt', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'flow', label: 'Flow speed', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'grain', label: 'Grain', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.5, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { palette: 'thermal', letters: 'bright', spread: 0.5, melt: 0.35, flow: 0.35, grain: 0.5 },
  draw(frame) {
    const { ctx, width, height, audio, reduceMotion } = frame;
    const grain = readNumber(frame.config, 'grain', 0.5);

    radialPool(ctx, width, height, [[0, '#101216'], [0.55, '#060607'], [1, '#020203']], 0.5, 0.44, 0.85);
    // Over a visualiser the stage above is dropped; this veil is translucent so
    // it stays, and keeps a bright backdrop from swallowing the words.
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, width, height);

    // Star-like speckle, fixed to the frame so export matches preview.
    const dot = Math.max(1, Math.min(width, height) / 720);
    ctx.fillStyle = '#c9ccd6';
    for (let i = 0; i < Math.round(grain * 700); i += 1) {
      ctx.globalAlpha = 0.08 + hashNoise(i + 0.7) * 0.3;
      ctx.fillRect(hashNoise(i) * width, hashNoise(i + 913) * height, dot, dot);
    }
    ctx.globalAlpha = 1;

    const prepared = prepareLine(frame, { maxWidthFraction: 0.78, maxLines: 3, sizeMultiplier: 2.9 });
    if (!prepared.visible || typeof document === 'undefined') return;

    const bufferScale = 520 / Math.max(width, height);
    const w = Math.max(2, Math.round(width * bufferScale));
    const h = Math.max(2, Math.round(height * bufferScale));
    surface ??= document.createElement('canvas');
    if (surface.width !== w || surface.height !== h) {
      surface.width = w;
      surface.height = h;
      field = null;
    }
    const buffer = surface.getContext('2d', { willReadFrequently: true });
    if (!buffer) return;

    const spread = readNumber(frame.config, 'spread', 0.5);
    const bright = readString(frame.config, 'letters', 'bright') !== 'black';
    // Bright letters sit inside a fatter dark core, which outlines them.
    const { tight, wide } = buildField(frame, prepared, buffer, w, h, spread, bright ? 0.03 : 0.008);
    const lut = paletteLut(readString(frame.config, 'palette', 'thermal'));

    const entrance = reduceMotion ? 1 : easeOutCubic(prepared.elapsed / 0.45);
    const exit = Math.max(0, Math.min(1, prepared.remaining / 0.25));
    const melt = readNumber(frame.config, 'melt', 0.35) * (1 + (1 - entrance) * 2.5);
    const t = reduceMotion ? 0 : frame.time * (0.25 + readNumber(frame.config, 'flow', 0.35) * 2.5);
    const size = prepared.layout.sizePx * bufferScale;
    const amp = melt * size * 0.055 * (1 + audio.bass * 0.25);
    const k = (Math.PI * 2) / Math.max(8, size * 1.25);
    const gain = 1.08 + audio.beat * 0.1;

    const image = buffer.createImageData(w, h);
    const data = image.data;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const dx = (Math.sin(y * k + t) + 0.5 * Math.sin((x + y) * k * 2.1 - t * 1.3)) * amp;
        const dy = (Math.sin(x * k * 0.85 - t * 0.8) + 0.5 * Math.sin((x - y) * k * 1.7 + t)) * amp;
        const sx = Math.max(0, Math.min(w - 1.001, x + dx));
        const sy = Math.max(0, Math.min(h - 1.001, y + dy));
        const x0 = sx | 0;
        const y0 = sy | 0;
        const at = y0 * w + x0;
        // Untouched pixels are the common case; leave them before the maths.
        if (wide[at]! + tight[at]! + wide[at + w + 1]! + tight[at + w + 1]! < 0.004) continue;
        const fx = sx - x0;
        const fy = sy - y0;
        // A slow drifting mix gives the halo uneven, liquid thickness.
        const mix = 0.5 + 0.5 * Math.sin(x * k * 0.6 + t * 0.5) * Math.sin(y * k * 0.7 - t * 0.4);
        const density = (sample(tight, at, w, fx, fy) * (1 - mix * 0.55) + sample(wide, at, w, fx, fy) * mix * 0.55) * gain;
        const level = density >= 1 ? 255 : (density * 255) | 0;
        if (level === 0) continue;
        const i = (y * w + x) * 4;
        const speck = 1 + (hashNoise(x * 3.1 + y * 57.3) - 0.5) * grain * 0.4;
        data[i] = lut[level * 4]! * speck;
        data[i + 1] = lut[level * 4 + 1]! * speck;
        data[i + 2] = lut[level * 4 + 2]! * speck;
        data[i + 3] = lut[level * 4 + 3]!;
      }
    }
    buffer.putImageData(image, 0, 0);

    ctx.globalAlpha = Math.min(entrance * 1.6, exit, 1);
    ctx.drawImage(surface, 0, 0, width, height);
    if (bright) drawFace(frame, prepared);
    ctx.globalAlpha = 1;
  },
};
