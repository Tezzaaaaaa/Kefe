/**
 * Ink Bleed: stretched heavy type that soaks into paper.
 *
 * The line is rasterised to a mask, blurred, then re-thresholded against fibre
 * noise, which swells strokes, rounds corners and frays edges like wet print.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { drawTrackedText, fontSpec, measureTracked } from '@/engine/text';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { alignmentX, easeOutCubic, hashNoise, prepareLine } from '../shared';
import { blur } from './acidGlow';
import { shadeHex, softVignette } from '../premiumFinish';

const STACK = '"Archivo Black", "Anton", Impact, sans-serif';

const INKS: Record<string, { name: string; paper: string | null; ink: [number, number, number] }> = {
  night: { name: 'White on black', paper: '#050505', ink: [238, 236, 230] },
  print: { name: 'Black on paper', paper: '#ece6d8', ink: [18, 16, 15] },
  riso: { name: 'Red on paper', paper: '#ece6d8', ink: [217, 47, 51] },
  overlay: { name: 'Over background', paper: null, ink: [255, 255, 255] },
};

/** Smooth value noise in 0..1. */
function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const at = (dx: number, dy: number) => hashNoise((xi + dx) * 1.37 + (yi + dy) * 57.13);
  const a = at(0, 0) + (at(1, 0) - at(0, 0)) * u;
  const b = at(0, 1) + (at(1, 1) - at(0, 1)) * u;
  return a + (b - a) * v;
}

let surface: HTMLCanvasElement | null = null;
let soft: { key: string; data: Float32Array } | null = null;
let inked = '';

export const INK_BLEED_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'ink-bleed',
  name: 'Ink Bleed',
  description: 'Stretched heavy type with swollen, frayed wet-ink edges and paper grain.',
  category: 'Handwriting & Ink',
  fontStack: STACK,
  controls: [
    { key: 'ink', label: 'Stock', type: 'select', default: 'night', options: Object.entries(INKS).map(([value, p]) => ({ value, label: p.name })) },
    { key: 'stretch', label: 'Stretch', type: 'slider', min: 0.6, max: 2.4, step: 0.05, default: 1.35, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'bleed', label: 'Bleed', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.4, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'rough', label: 'Fray', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.55, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'grain', label: 'Grain', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.5, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'boil', label: 'Boil', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.25, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { ink: 'night', stretch: 1.35, bleed: 0.4, rough: 0.55, grain: 0.5, boil: 0.25 },
  draw(frame: LyricFrame) {
    const { ctx, width, height, typography, reduceMotion } = frame;
    ensureStackLoaded(STACK);
    const stockId = readString(frame.config, 'ink', 'night');
    const stock = INKS[stockId] ?? INKS.night!;
    const grain = readNumber(frame.config, 'grain', 0.5);
    if (stock.paper) {
      const paperGrad = ctx.createLinearGradient(0, 0, 0, height);
      paperGrad.addColorStop(0, shadeHex(stock.paper, 0.05));
      paperGrad.addColorStop(0.55, stock.paper);
      paperGrad.addColorStop(1, shadeHex(stock.paper, -0.07));
      ctx.fillStyle = paperGrad;
      ctx.fillRect(0, 0, width, height);
      const dot = Math.max(1, Math.min(width, height) / 600);
      ctx.fillStyle = `rgb(${stock.ink.join(',')})`;
      for (let i = 0; i < Math.round(grain * 1400); i += 1) {
        ctx.globalAlpha = 0.05 + hashNoise(i + 0.3) * 0.18;
        ctx.fillRect(hashNoise(i) * width, hashNoise(i + 501) * height, dot, dot);
      }
      // Short fibre flecks for a handmade stock feel.
      ctx.strokeStyle = `rgb(${stock.ink.join(',')})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < Math.round(grain * 260); i += 1) {
        ctx.globalAlpha = 0.04 + hashNoise(i + 900) * 0.07;
        const fx = hashNoise(i + 901) * width;
        const fy = hashNoise(i + 902) * height;
        const len = 2 + hashNoise(i + 903) * 7;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + len, fy + (hashNoise(i + 904) - 0.5) * 1.6);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const stretch = readNumber(frame.config, 'stretch', 1.35);
    const prepared = prepareLine(frame, {
      maxWidthFraction: 0.82,
      maxLines: 3,
      sizeMultiplier: 2.6 / Math.sqrt(Math.max(1, stretch)),
      fontStack: STACK,
    });
    if (!prepared.visible || typeof document === 'undefined') return;

    const scale = 760 / Math.max(width, height);
    const w = Math.max(2, Math.round(width * scale));
    const h = Math.max(2, Math.round(height * scale));
    surface ??= document.createElement('canvas');
    if (surface.width !== w || surface.height !== h) {
      surface.width = w;
      surface.height = h;
      soft = null;
    }
    const buffer = surface.getContext('2d', { willReadFrequently: true });
    if (!buffer) return;

    const { layout } = prepared;
    const size = layout.sizePx * scale;
    const bleed = readNumber(frame.config, 'bleed', 0.5);
    const rough = readNumber(frame.config, 'rough', 0.55);
    // Include font readiness, so a fallback-face mask is rebuilt once it loads.
    buffer.font = fontSpec(size, 400, STACK);
    const probe = buffer.measureText(prepared.text).width;
    const softKey = [layout.lines.join('\n'), size, w, h, stretch, typography.align, typography.position, layout.trackingPx, layout.lineHeightPx, probe].join('|');
    if (soft?.key !== softKey) {
      buffer.clearRect(0, 0, w, h);
      const x = alignmentX(typography.align, width) * scale;
      const lineHeight = layout.lineHeightPx * scale * Math.max(1, stretch) * 1.04;
      // Never let tall stretches leave the frame.
      const tall = Math.min(1, (h * 0.86) / (lineHeight * layout.lines.length));
      const first = prepared.anchor * scale - (lineHeight * tall * layout.lines.length) / 2;
      layout.lines.forEach((text, index) => {
        const tracking = layout.trackingPx * scale;
        const fit = Math.min(1, (w * 0.86) / Math.max(1, measureTracked(buffer, text, tracking).width));
        buffer.save();
        buffer.translate(x, first + lineHeight * tall * (index + 0.5));
        buffer.scale(fit, stretch * tall);
        drawTrackedText(buffer, text, 0, size * 0.36, tracking, typography.align, '#ffffff');
        buffer.restore();
      });
      const pixels = buffer.getImageData(0, 0, w, h).data;
      const mask = new Float32Array(w * h);
      for (let i = 0; i < mask.length; i += 1) mask[i] = (pixels[i * 4 + 3] ?? 0) / 255;
      soft = { key: softKey, data: blur(mask, w, h, size * 0.05) };
      inked = '';
    }

    // Ink soaks outward over the first half second, in stepped print frames.
    const soak = reduceMotion ? 1 : Math.round(easeOutCubic(prepared.elapsed / 0.5) * 8) / 8;
    const boil = reduceMotion ? 0 : readNumber(frame.config, 'boil', 0.25);
    const step = boil > 0 ? Math.floor(frame.time * boil * 16) % 4 : 0;
    const inkKey = [softKey, soak, step, bleed, rough, grain, stockId].join('|');
    if (inked !== inkKey) {
      const field = soft.data;
      const threshold = 0.55 - bleed * soak * 0.46;
      const grid = Math.max(2, size * 0.11);
      const fine = Math.max(1, size * 0.022);
      const image = buffer.createImageData(w, h);
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const at = y * w + x;
          const value = field[at]!;
          if (value < 0.015) continue;
          const fibre = noise(x / grid + step * 7, y / grid) * 0.65 + noise(x / fine, y / fine + step * 3) * 0.35 - 0.5;
          const edge = value + fibre * rough * 0.9 - threshold;
          if (edge <= -0.04) continue;
          const solid = Math.min(1, (edge + 0.04) / 0.08);
          // Speckled voids where the ink did not take.
          const void_ = hashNoise(x * 3.7 + y * 91.3) < grain * 0.07 ? 0.45 : 1;
          const i = at * 4;
          // Dense cores take the ink deepest: darker on paper stocks,
          // brighter where pale ink sits on the night stock.
          const core = stockId === 'night' ? 0.88 + solid * 0.12 : 1 - 0.2 * solid;
          image.data[i] = stock.ink[0]! * core;
          image.data[i + 1] = stock.ink[1]! * core;
          image.data[i + 2] = stock.ink[2]! * core;
          image.data[i + 3] = solid * void_ * 255;
        }
      }
      buffer.putImageData(image, 0, 0);
      inked = inkKey;
    }

    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, prepared.remaining / 0.2));
    ctx.drawImage(surface, 0, 0, width, height);
    softVignette(ctx, width, height, stock.paper ? 0.14 : 0.22);
    ctx.restore();
  },
};
