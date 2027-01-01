/**
 * Zoom Burst: a ribbon of words rolling behind an inverted magnifying glass.
 * The lens is pinched at the middle, where the word reads at its true size,
 * and magnifies harder and harder towards the top and bottom.
 *
 * The lens map is worked out once per frame size; each frame only slides the
 * ribbon under it, so preview and export match.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { applyCasing } from '@/engine/text';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { hashNoise, prepareLine } from '../shared';
import { wordAt } from './jelly';
import { radialPool, shadeHex } from '../premiumFinish';

const STACK = '"Inter", "Archivo Black", Arial, sans-serif';

/** [void, streak, lettering, fringe A, fringe B] */
const TONES = [
  { id: 'violet', name: 'Violet flash', dark: '#0b0220', streak: '#e9e2f8', type: '#fbf8ff', cool: '#4b36d6', warm: '#d98aa8' },
  { id: 'ice', name: 'Ice', dark: '#01101f', streak: '#dcf1fb', type: '#ffffff', cool: '#1668d8', warm: '#63d9c8' },
  { id: 'ember', name: 'Ember', dark: '#1a0402', streak: '#ffe3c4', type: '#fff9f0', cool: '#d3261a', warm: '#ffb02e' },
  { id: 'mono', name: 'Black and white', dark: '#050505', streak: '#e8e8e8', type: '#ffffff', cool: '#6a6a6a', warm: '#a8a8a8' },
];

const rgbOf = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

interface Lens {
  key: string;
  /** Texture column and row offset seen by each screen pixel. */
  x: Float32Array;
  y: Float32Array;
}

let lens: Lens | null = null;

function lensFor(w: number, h: number, cy: number, cap: number, power: number): Lens {
  const key = [w, h, cy, cap, power].join('|');
  if (lens?.key === key) return lens;
  const x = new Float32Array(w * h);
  const y = new Float32Array(w * h);
  // True size inside `flat`, a thin dark lip, then the next row pulled hard.
  // It saturates short of that row's far edge, so one word fills each half.
  const flat = cap * 0.56;
  const lip = cap * 0.7;
  const start = cap * 0.64;
  const span = cap * (0.6 - power * 0.24);
  const reach = span / (0.48 - power * 0.3);
  const across = h * (0.34 - power * 0.2);
  for (let col = 0; col < w; col += 1) {
    const u = (col + 0.5 - w / 2) / (w / 2);
    // The pinch: the clear band is shallow mid-frame and opens at the sides.
    const bow = 1 + u * u * 0.3;
    for (let row = 0; row < h; row += 1) {
      const offset = (row + 0.5 - cy) / bow;
      const d = Math.abs(offset);
      const beyond = Math.max(0, d - flat);
      const i = row * w + col;
      x[i] = w / 2 + (col + 0.5 - w / 2) / (1 + beyond / across);
      const past = d <= flat ? d
        : d < lip ? flat + ((start - flat) * (d - flat)) / (lip - flat)
        : start + span * (1 - Math.exp(-(d - lip) / reach));
      y[i] = Math.sign(offset) * past;
    }
  }
  lens = { key, x, y };
  return lens;
}

interface Ribbon {
  key: string;
  data: Uint8Array;
  width: number;
  height: number;
}

let ribbon: Ribbon | null = null;

/** Two rows, the sung word and the one after it, repeating for ever. */
function ribbonFor(first: string, second: string, w: number, pitch: number, cap: number): Ribbon | null {
  const height = pitch * 2;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const em = 100;
  ctx.font = `900 ${em}px ${STACK}`;
  const key = [first, second, w, pitch, cap, ctx.measureText(first + second).width].join('|');
  if (ribbon?.key === key) return ribbon;
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  ctx.lineJoin = 'round';
  ctx.lineWidth = em * 0.025;
  ctx.textAlign = 'center';
  [first, second].forEach((word, index) => {
    const measured = Math.max(1, ctx.measureText(word).width - em * 0.035 * word.length);
    const sy = cap / (em * 0.73);
    const sx = Math.min((w * 0.8) / measured, sy * 1.7);
    // The first row is centred on the seam, so it is drawn at both ends.
    for (const centre of index === 0 ? [0, height] : [pitch]) {
      ctx.save();
      ctx.translate(w / 2, centre);
      ctx.scale(sx, sy);
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${-em * 0.035}px`;
      ctx.strokeText(word, 0, em * 0.365);
      ctx.fillText(word, 0, em * 0.365);
      ctx.restore();
    }
  });
  const pixels = ctx.getImageData(0, 0, w, height).data;
  const data = new Uint8Array(w * height);
  for (let i = 0; i < data.length; i += 1) data[i] = pixels[i * 4 + 3] ?? 0;
  ribbon = { key, data, width: w, height };
  return ribbon;
}

/** Bilinear read: clamped sideways, wrapping top to bottom. */
function sample(r: Ribbon, x: number, y: number): number {
  const { data, width, height } = r;
  if (x < 0 || x >= width - 1) return 0;
  let wrapped = y % height;
  if (wrapped < 0) wrapped += height;
  const x0 = x | 0;
  const y0 = wrapped | 0;
  const y1 = y0 + 1 === height ? 0 : y0 + 1;
  const fx = x - x0;
  const top = data[y0 * width + x0]! + (data[y0 * width + x0 + 1]! - data[y0 * width + x0]!) * fx;
  const low = data[y1 * width + x0]! + (data[y1 * width + x0 + 1]! - data[y1 * width + x0]!) * fx;
  return top + (low - top) * (wrapped - y0);
}

let surface: HTMLCanvasElement | null = null;
let soft: HTMLCanvasElement | null = null;

export const ZOOM_BURST_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'zoom-burst',
  name: 'Zoom Burst',
  description: 'Words roll behind an inverted magnifying glass: true size in the middle, hugely magnified above and below.',
  category: 'Typography',
  fontStack: STACK,
  previewCycle: 4,
  controls: [
    { key: 'tone', label: 'Colour', type: 'select', default: 'violet', options: TONES.map((t) => ({ value: t.id, label: t.name })) },
    { key: 'focus', label: 'Centre shows', type: 'select', default: 'word', options: [{ value: 'word', label: 'One word at a time' }, { value: 'line', label: 'Whole line' }] },
    { key: 'burst', label: 'Magnification', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.7, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'punch', label: 'Punch', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'grain', label: 'Grain', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.4, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { tone: 'violet', focus: 'word', burst: 0.7, punch: 0.6, grain: 0.4 },
  draw(frame: LyricFrame) {
    const { ctx, width, height, audio, time, reduceMotion, typography } = frame;
    ensureStackLoaded(STACK);
    const tone = TONES.find((t) => t.id === readString(frame.config, 'tone', 'violet')) ?? TONES[0]!;
    radialPool(ctx, width, height, [[0, shadeHex(tone.dark, 0.3)], [0.55, tone.dark], [1, shadeHex(tone.dark, -0.4)]], 0.5, 0.46, 0.85);
    const prepared = prepareLine(frame, { fontStack: STACK });
    if (!prepared.visible || typeof document === 'undefined') return;

    const text = applyCasing(frame.line.text, typography.casing).toUpperCase();
    const words = text.split(/\s+/).filter(Boolean);
    let main = words.join(' ');
    let next = main;
    let age = prepared.elapsed;
    if (readString(frame.config, 'focus', 'word') === 'word') {
      const current = wordAt(text, prepared.elapsed, prepared.lineDuration);
      if (!current) return;
      main = current.word;
      next = words[current.index + 1] ?? words[current.index - 1] ?? main;
      age = current.age;
    }

    const scaleDown = Math.min(1, 720 / Math.max(width, height));
    const w = Math.max(2, Math.round(width * scaleDown));
    const h = Math.max(2, Math.round(height * scaleDown));
    const cap = Math.round(Math.min(h * 0.11, w * 0.14));
    const pitch = Math.round(cap * 1.14);
    const cy = Math.round(h * (prepared.anchor / height));
    const map = lensFor(w, h, cy, cap, readNumber(frame.config, 'burst', 0.7));
    const strip = ribbonFor(main, next, w, pitch, cap);
    surface ??= document.createElement('canvas');
    if (surface.width !== w || surface.height !== h) {
      surface.width = w;
      surface.height = h;
    }
    const out = surface.getContext('2d');
    if (!strip || !out) return;

    // Each new word rolls in fast; a held one goes round again every beat or so.
    const punch = readNumber(frame.config, 'punch', 0.6);
    const held = Math.max(0, age);
    const cycle = held % 0.9;
    const t = Math.min(1, cycle / 0.34);
    const eased = 1 - (1 - t) ** 3;
    const moving = reduceMotion ? 0 : (1 - t) ** 2;
    const travel = held < 0.9 ? 1 : 2;
    const drift = reduceMotion ? 0 : Math.sin(time * 2.3) * pitch * 0.035 + audio.beat * punch * pitch * 0.12;
    const scroll = (reduceMotion ? 0 : -(1 - eased) * travel * pitch) + drift;
    const smear = moving * pitch * 0.14 * punch;

    const dark = rgbOf(tone.dark);
    const lit = rgbOf(tone.streak);
    const image = out.createImageData(w, h);
    const data = image.data;
    for (let row = 0, i = 0; row < h; row += 1) {
      for (let col = 0; col < w; col += 1, i += 1) {
        const sx = map.x[i]!;
        const sy = map.y[i]! + scroll;
        // Red and blue bend by slightly different amounts, as in cheap glass.
        const split = (sx - w / 2) * 0.007;
        let g = sample(strip, sx, sy);
        let r = sample(strip, sx + split, sy + 0.6);
        let b = sample(strip, sx - split, sy - 0.6);
        if (smear > 0.5) {
          const trail = sample(strip, sx, sy - smear);
          g = (g + trail) / 2;
          r = (r + trail) / 2;
          b = (b + trail) / 2;
        }
        const o = i * 4;
        data[o] = dark[0]! + ((lit[0]! - dark[0]!) * r) / 255;
        data[o + 1] = dark[1]! + ((lit[1]! - dark[1]!) * g) / 255;
        data[o + 2] = dark[2]! + ((lit[2]! - dark[2]!) * b) / 255;
        data[o + 3] = 255;
      }
    }
    out.putImageData(image, 0, 0);

    // Zoom blur: average the frame with slightly larger copies of itself, so
    // focus falls away towards the edges.
    soft ??= document.createElement('canvas');
    if (soft.width !== w || soft.height !== h) {
      soft.width = w;
      soft.height = h;
    }
    const haze = soft.getContext('2d');
    if (!haze) return;
    for (let tap = 0; tap < 8; tap += 1) {
      const scale = 1 + tap * 0.011;
      haze.globalAlpha = 1 / (tap + 1);
      haze.drawImage(surface, (w * (1 - scale)) / 2, cy * (1 - scale), w * scale, h * scale);
    }
    haze.globalAlpha = 1;
    // The word at the centre of the lens stays sharp.
    for (const [half, strength] of [[0.64, 0.25], [0.61, 0.4], [0.58, 0.55], [0.55, 1]] as const) {
      haze.globalAlpha = strength;
      haze.drawImage(surface, 0, cy - cap * half, w, cap * half * 2, 0, cy - cap * half, w, cap * half * 2);
    }
    haze.globalAlpha = 1;

    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, prepared.remaining / 0.15));
    ctx.drawImage(soft, 0, 0, width, height);
    // Bloom and a milky veil, thicker away from the middle.
    ctx.globalCompositeOperation = 'lighter';
    const alpha = ctx.globalAlpha;
    for (const [scale, strength] of [[1.012, 0.1], [1.04, 0.07]] as const) {
      ctx.globalAlpha = alpha * strength;
      ctx.drawImage(soft, (width * (1 - scale)) / 2, prepared.anchor * (1 - scale), width * scale, height * scale);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    const veil = ctx.createRadialGradient(width / 2, prepared.anchor, height * 0.08, width / 2, prepared.anchor, height * 0.5);
    veil.addColorStop(0, `${tone.streak}00`);
    veil.addColorStop(1, `${tone.streak}26`);
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, height);

    const edge = ctx.createRadialGradient(width / 2, prepared.anchor, Math.min(width, height) * 0.4, width / 2, prepared.anchor, Math.hypot(width, height) * 0.62);
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, width, height);

    const grain = readNumber(frame.config, 'grain', 0.4);
    const unit = Math.max(1, Math.min(width, height) / 540);
    const tick = Math.floor(time * 24);
    for (let i = 0; i < Math.round(grain * 7000); i += 1) {
      ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.18)';
      ctx.fillRect(hashNoise(i + tick * 3.7) * width, hashNoise(i * 1.9 + tick) * height, unit, unit);
    }
    ctx.restore();
  },
};
