/**
 * Inkbleed Lab: six print treatments matched against the supplied reference
 * cards (Pixelated Kisses, 12 Décembre Receipt, Encore Y2K, Lorem Ipsum
 * Grunge, Blurry Vision, Harddd Copy Halftone).
 *
 * All measurements are in "reference pixels" of the 720 px square cards and are
 * scaled by the short side of the stage. Faces are bundled so every device
 * draws the same letterforms. A card is static for a given line, so it is
 * rendered once at stage resolution and then blitted.
 */
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { clamp, lerp, makeOffscreen, type C } from './y2kShared';
import { softVignette } from '../../premiumFinish';

type Id = 'pixelated' | 'receipt' | 'encore' | 'grunge' | 'blurry' | 'halftone';

interface Preset {
  id: Id;
  name: string;
  description: string;
  family: string;
  weight: number;
  ink: string;
  paper: string;
}

const PRESETS: Preset[] = [
  { id: 'pixelated', name: 'Pixelated Kisses', description: 'Full-bleed condensed red spray paint with a grainy airbrush edge.', family: 'Anton', weight: 400, ink: '#fb2a2d', paper: '#e4e1e2' },
  { id: 'receipt', name: '12 Décembre Receipt', description: 'Small monospace thermal print on white stock, next line as the footer.', family: 'Roboto Mono', weight: 500, ink: '#232221', paper: '#f8f8f7' },
  { id: 'encore', name: 'Encore Y2K', description: 'Wide, hard-slanted black wordmark on flat signal red.', family: 'Arimo', weight: 700, ink: '#050000', paper: '#d60000' },
  { id: 'grunge', name: 'Lorem Ipsum Grunge', description: 'Heavy, battered rubber-stamp caps on grainy grey paper.', family: 'Arimo', weight: 700, ink: '#151515', paper: '#dedede' },
  { id: 'blurry', name: 'Blurry Vision', description: 'Frame-tall stretched navy caps pooling into violet.', family: 'League Gothic', weight: 400, ink: '#06245a', paper: '#7422ff' },
  { id: 'halftone', name: 'Harddd Copy Halftone', description: 'Soft dot-screen lettering on a charcoal photocopy.', family: 'Arimo', weight: 700, ink: '#aeb2ad', paper: '#555956' },
];

/* -------------------------------------------------------------------- noise */

function hash(x: number, y: number, seed: number): number {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  return lerp(
    lerp(hash(ix, iy, seed), hash(ix + 1, iy, seed), ux),
    lerp(hash(ix, iy + 1, seed), hash(ix + 1, iy + 1, seed), ux),
    uy,
  );
}

function smooth(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/* ------------------------------------------------------------------- fields */

interface Field { data: Float32Array; w: number; h: number; }

function sample(f: Field, x: number, y: number): number {
  const cx = clamp(x, 0, f.w - 1.001);
  const cy = clamp(y, 0, f.h - 1.001);
  const x0 = cx | 0;
  const y0 = cy | 0;
  const fx = cx - x0;
  const i = y0 * f.w + x0;
  return lerp(
    lerp(f.data[i]!, f.data[i + 1]!, fx),
    lerp(f.data[i + f.w]!, f.data[i + f.w + 1]!, fx),
    cy - y0,
  );
}

/** Two box passes each way: close enough to a gaussian and O(n). */
function blur(f: Field, radius: number): Field {
  const r = Math.round(radius);
  if (r < 1) return f;
  const { w, h } = f;
  let src = f.data;
  for (let pass = 0; pass < 2; pass += 1) {
    const mid = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    const div = 2 * r + 1;
    for (let y = 0; y < h; y += 1) {
      const row = y * w;
      let acc = 0;
      for (let x = -r; x <= r; x += 1) acc += src[row + clamp(x, 0, w - 1)]!;
      for (let x = 0; x < w; x += 1) {
        mid[row + x] = acc / div;
        acc += src[row + Math.min(w - 1, x + r + 1)]! - src[row + Math.max(0, x - r)]!;
      }
    }
    for (let x = 0; x < w; x += 1) {
      let acc = 0;
      for (let y = -r; y <= r; y += 1) acc += mid[clamp(y, 0, h - 1) * w + x]!;
      for (let y = 0; y < h; y += 1) {
        out[y * w + x] = acc / div;
        acc += mid[Math.min(h - 1, y + r + 1) * w + x]! - mid[Math.max(0, y - r) * w + x]!;
      }
    }
    src = out;
  }
  return { data: src, w, h };
}

/* ------------------------------------------------------------------- layout */

/** Split into `count` lines of as equal a length as word breaks allow. */
export function balanceLines(text: string, count: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let at = 0;
  for (let left = Math.min(count, words.length); left > 0; left -= 1) {
    const target = words.slice(at).join(' ').length / left;
    let line = words[at++]!;
    while (words.length - at >= left && (left === 1 || line.length + (words[at]!.length + 1) / 2 <= target)) {
      line += ` ${words[at++]!}`;
    }
    lines.push(line);
  }
  return lines.length ? lines : [text];
}

/** Fewest lines that let the text sit in `maxWidth` without shrinking past `minScale`. */
function wrap(g: C, text: string, maxWidth: number, minScale: number): { lines: string[]; scale: number } {
  let lines = [text];
  let scale = 1;
  for (let count = 1; count <= 6; count += 1) {
    lines = balanceLines(text, count);
    const widest = Math.max(1, ...lines.map((line) => g.measureText(line).width));
    scale = Math.min(1, maxWidth / widest);
    if (scale >= minScale) break;
  }
  return { lines, scale };
}

/** Stretch each line to fill its own band of the frame, edge to edge. */
function drawFill(g: C, p: Preset, lines: string[], w: number, h: number, margin: number, gap: number): void {
  const band = (h - margin * 2 - gap * (lines.length - 1)) / lines.length;
  g.font = `${p.weight} 200px "${p.family}", "Arial Narrow", sans-serif`;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const cap = g.measureText('H').actualBoundingBoxAscent || 150;
  lines.forEach((line, index) => {
    g.save();
    g.translate(margin, margin + index * (band + gap) + band);
    if (p.id === 'pixelated') g.letterSpacing = '-7px';
    g.scale((w - margin * 2) / Math.max(1, g.measureText(line).width), band / cap);
    g.fillText(line, 0, 0);
    g.restore();
  });
}

function fillLineCount(text: string, w: number, h: number, perLine: number): number {
  const tall = h / w;
  return clamp(Math.ceil((text.length / perLine) * tall), 1, 5);
}

function star(g: C, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.42 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

interface Card {
  text: string;
  next: string;
  w: number;
  h: number;
  u: number;
  size: number;
  align: string;
  focusY: number;
}

/** White-on-transparent lettering for one card. */
function drawLettering(g: C, p: Preset, card: Card): void {
  const { w, h, u, size, focusY } = card;
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.lineJoin = 'round';
  const face = (px: number) => `${p.weight} ${px.toFixed(1)}px "${p.family}", ${p.id === 'receipt' ? 'monospace' : 'Arial, sans-serif'}`;

  if (p.id === 'pixelated' || p.id === 'blurry') {
    const upper = card.text.toUpperCase();
    const lines = balanceLines(upper, fillLineCount(upper, w, h, p.id === 'blurry' ? 18 : 10));
    const margin = (p.id === 'blurry' ? 18 : 14) * u;
    drawFill(g, p, lines, w, h, margin, (p.id === 'blurry' ? 24 : 18) * u);
    return;
  }

  const anchor = (width: number) => (card.align === 'left' ? w * 0.07 : card.align === 'right' ? w * 0.93 - width : (w - width) / 2);
  g.textAlign = 'left';
  g.textBaseline = 'middle';

  if (p.id === 'encore') {
    const px = 57.5 * u * size;
    const stretch = 2.5;
    g.font = face(px);
    g.letterSpacing = `${-0.062 * px}px`;
    const { lines, scale } = wrap(g, card.text.toLowerCase(), (w * 0.84) / stretch, 0.62);
    g.font = face(px * scale);
    g.letterSpacing = `${-0.062 * px * scale}px`;
    g.lineWidth = px * scale * 0.052;
    const pitch = px * scale * 1.04;
    lines.forEach((line, i) => {
      const width = g.measureText(line).width * stretch;
      g.save();
      g.translate(anchor(width), focusY + (i - (lines.length - 1) / 2) * pitch);
      g.transform(stretch, 0, -0.95, 1, 0, 0);
      g.strokeText(line, 0, 0);
      g.fillText(line, 0, 0);
      g.restore();
    });
    return;
  }

  if (p.id === 'receipt') {
    const px = 39.5 * u * size;
    g.font = face(px);
    const { lines, scale } = wrap(g, card.text.toUpperCase(), Math.min(w * 0.88, 640 * u), 0.96);
    g.font = face(px * scale);
    const pitch = 43.5 * u * size;
    const block = focusY - 62 * u - ((lines.length - 1) * pitch) / 2;
    lines.forEach((line, i) => g.fillText(line, anchor(g.measureText(line).width), block + i * pitch));
    if (!card.next) return;
    const footerY = block + (lines.length - 1) * pitch + 131 * u;
    const footer = balanceLines(card.next.toUpperCase(), card.next.length > 24 ? 2 : 1);
    g.font = face(39.5 * u * size);
    footer.forEach((line, i) => {
      // The reference joins its footer words with a solid star.
      // Star the word break nearest the middle.
      const breaks = [...line.matchAll(/ /g)].map((match) => match.index);
      const cut = breaks.sort((a, b) => Math.abs(a - line.length / 2) - Math.abs(b - line.length / 2))[0] ?? -1;
      const left = cut < 0 ? line : line.slice(0, cut);
      const right = cut < 0 ? '' : line.slice(cut + 1);
      const gap = cut < 0 ? 0 : 36 * u * size;
      const leftWidth = g.measureText(left).width;
      const total = leftWidth + gap + g.measureText(right).width;
      const fit = Math.min(1, (w * 0.9) / total);
      const y = footerY + i * pitch;
      g.save();
      g.translate(anchor(total * fit), y);
      g.scale(fit, fit);
      g.fillText(left, 0, 0);
      if (gap) {
        star(g, leftWidth + gap / 2, -u, 20 * u * size);
        g.fillText(right, leftWidth + gap, 0);
      }
      g.restore();
    });
    return;
  }

  if (p.id === 'grunge') {
    const px = 84 * u * size;
    g.font = face(px);
    const { lines, scale } = wrap(g, card.text.toUpperCase(), w * 0.82, 0.8);
    g.font = face(px * scale);
    g.lineWidth = px * scale * 0.08;
    lines.forEach((line, i) => {
      const x = anchor(g.measureText(line).width);
      const y = focusY + 4 * u + (i - (lines.length - 1) / 2) * px * scale * 0.94;
      g.strokeText(line, x, y);
      g.fillText(line, x, y);
    });
    return;
  }

  // Halftone: mixed case, ranged left as one block, very tight leading.
  const px = 136 * u * size;
  g.font = face(px);
  g.letterSpacing = `${-0.012 * px}px`;
  const fitted = wrap(g, card.text, w * 0.82, 0.86);
  const { lines } = fitted;
  let { scale } = fitted;
  const pitchRatio = 0.85;
  scale = Math.min(scale, (h * 0.82) / (lines.length * px * pitchRatio));
  g.font = face(px * scale);
  g.letterSpacing = `${-0.012 * px * scale}px`;
  const widest = Math.max(...lines.map((line) => g.measureText(line).width));
  lines.forEach((line, i) => g.fillText(line, anchor(widest), focusY + (i - (lines.length - 1) / 2) * px * scale * pitchRatio));
}

/* --------------------------------------------------------------------- inks */

interface Look { softness: number; wear: number; grain: number; }

/** Full spread suits the two-line reference; denser cards need less to stay readable. */
function spread(text: string): number {
  return clamp(Math.sqrt(18 / Math.max(1, text.length)), 0.6, 1);
}

/** Colour every pixel of the card from the lettering mask. */
function print(p: Preset, mask: Field, out: Uint8ClampedArray, u: number, ink: number[], paper: number[], look: Look): void {
  const { w, h } = mask;
  const { softness, wear, grain } = look;
  const soft =
    p.id === 'pixelated' ? blur(mask, 6.5 * u * softness)
    : p.id === 'blurry' ? blur(mask, 4.4 * u * softness)
    : p.id === 'halftone' ? blur(mask, 3.2 * u * softness)
    : blur(mask, Math.max(1, 0.8 * u * softness));
  const wide = p.id === 'pixelated' ? blur(mask, 12 * u * softness) : p.id === 'blurry' ? blur(mask, 15 * u * softness) : null;
  const pitch = Math.max(3, 6.2 * u);

  for (let y = 0; y < h; y += 1) {
    const ry = y / u;
    for (let x = 0; x < w; x += 1) {
      const rx = x / u;
      const i = y * w + x;
      const speck = hash(x, y, 3) - 0.5;
      let a = 0;
      let inkShade = 0;
      let paperShade = 0;

      if (p.id === 'pixelated') {
        const dx = (noise(rx / 15, ry / 15, 5) - 0.5) * 6 * u * wear;
        const dy = (noise(rx / 15, ry / 15, 6) - 0.5) * 6 * u * wear;
        const core = smooth(0.14, 0.4, sample(soft, x + dx, y + dy));
        const spray = clamp(sample(wide!, x + dx, y + dy) * 1.7 + speck * 0.75 * grain, 0, 1);
        a = Math.max(core * (0.96 + speck * 0.12), spray * 0.78);
        const mottle = noise(rx / 26, ry / 26, 8) * 0.65 + noise(rx / 7, ry / 7, 9) * 0.35 - 0.5;
        inkShade = mottle * 46 * wear + speck * 40 * grain;
        paperShade = speck * 30 * grain;
      } else if (p.id === 'blurry') {
        const core = smooth(0.24, 0.7, soft.data[i]!);
        a = Math.max(core, clamp(wide!.data[i]! * 1.15, 0, 1) * 0.72);
        inkShade = ((noise((rx + ry) / 46, (ry - rx) / 46, 11) - 0.5) * 12 + (noise(rx / 13, ry / 13, 17) - 0.5) * 5) * wear + speck * 9 * grain;
        paperShade = speck * 10 * grain;
      } else if (p.id === 'halftone') {
        // 45° screen: find the cell, then size its dot from the cell centre.
        const c = Math.SQRT1_2;
        const s = (x + y) * c;
        const t = (y - x) * c;
        const cs = (Math.floor(s / pitch) + 0.5) * pitch;
        const ct = (Math.floor(t / pitch) + 0.5) * pitch;
        const cover = sample(soft, (cs - ct) * c, (cs + ct) * c);
        const radius = pitch * 0.69 * Math.sqrt(cover) * (1 + speck * 0.22 * wear);
        const dot = cover > 0.03 ? clamp(radius - Math.hypot(s - cs, t - ct) + 0.5, 0, 1) : 0;
        a = dot * 0.85 + soft.data[i]! * 0.12;
        inkShade = speck * 34 * grain + (noise(rx / 3, ry / 3, 12) - 0.5) * 24 * wear;
        const streak = (noise(rx / 420, ry / 2.2, 13) - 0.5) * 11 + (noise(rx / 300, ry / 46, 14) - 0.5) * 9;
        const vignette = -10 * smooth(0.45, 1.05, Math.hypot(x / w - 0.5, y / h - 0.5) * 1.6);
        paperShade = (streak + vignette + (noise(rx / 1.7, ry / 1.7, 15) - 0.5) * 22 + speck * 18 + (noise(rx / 70, ry / 70, 18) - 0.5) * 9) * grain;
        if (hash(x >> 2, y >> 2, 16) > 0.99988) paperShade += 70;
      } else if (p.id === 'grunge') {
        const dx = (noise(rx / 3.2, ry / 3.2, 21) - 0.5) * 3 * u * wear;
        const dy = (noise(rx / 3.2, ry / 3.2, 22) - 0.5) * 3 * u * wear;
        a = smooth(0.34, 0.66, sample(soft, x + dx, y + dy));
        const pit = noise(rx / 2.6, ry / 2.6, 23) * 0.6 + noise(rx / 11, ry / 11, 24) * 0.4;
        a *= 1 - smooth(0.69, 0.78, pit) * Math.min(1, wear);
        if (hash(x, y, 25) > 1 - 0.045 * wear) a *= 0.4;
        inkShade = noise(rx / 6, ry / 6, 26) * 26 * wear + speck * 20 * grain;
        const bands = (noise(rx / 500, ry / 34, 27) - 0.5) * 7 + (noise(rx / 190, ry / 150, 28) - 0.5) * 22;
        const light = 13 * (1 - (x / w + y / h));
        paperShade = (5 + bands + light + speck * 24 + (noise(rx / 1.6, ry / 1.6, 29) - 0.5) * 17) * grain;
      } else if (p.id === 'receipt') {
        const dx = (noise(rx / 2.4, ry / 2.4, 31) - 0.5) * 1.9 * u * wear;
        const dy = (noise(rx / 2.4, ry / 2.4, 32) - 0.5) * 1.9 * u * wear;
        a = smooth(0.28, 0.66, sample(soft, x + dx, y + dy));
        a *= 1 - smooth(0.64, 0.86, noise(rx / 1.9, ry / 1.9, 33)) * 0.42 * wear;
        inkShade = noise(rx / 14, ry / 14, 34) * 28 * wear + speck * 34 * grain;
        const weave = (noise(rx / 2.2, ry / 36, 35) - 0.5) * 7 + (noise(rx / 90, ry / 90, 36) - 0.5) * 5;
        paperShade = (weave + speck * 15 + (noise(rx / 1.5, ry / 1.5, 39) - 0.5) * 9) * grain;
        if (noise(rx / 5, ry / 2.5, 37) > 0.955 && hash((rx / 40) | 0, (ry / 40) | 0, 38) > 0.95) paperShade -= 80 * wear;
      } else {
        a = mask.data[i]!;
        // Encore's flat signal red gets a gentle top-light falloff.
        paperShade = speck * 4 * grain + (0.5 - y / h) * 10 * grain;
      }

      a = clamp(a, 0, 1);
      const o = i * 4;
      for (let k = 0; k < 3; k += 1) out[o + k] = lerp(paper[k]! + paperShade, ink[k]! + inkShade, a);
      out[o + 3] = 255;
    }
  }
}

function hexRgb(hex: string, fallback: string): number[] {
  const value = /^#[0-9a-f]{6}/i.test(hex) ? hex : fallback;
  return [1, 3, 5].map((at) => Number.parseInt(value.slice(at, at + 2), 16));
}

/* ----------------------------------------------------------------- renderer */

const cache = new Map<string, HTMLCanvasElement>();

function controlsFor(p: Preset): ControlDefinition[] {
  return [
    { key: 'inkColor', label: 'Ink colour', type: 'color', default: p.ink, group: 'Print' },
    { key: 'bgColor', label: 'Paper colour', type: 'color', default: p.paper, group: 'Print' },
    { key: 'textSize', label: 'Text size', type: 'slider', default: 1, min: 0.6, max: 1.4, step: 0.05, group: 'Print' },
    { key: 'softness', label: 'Ink spread', type: 'slider', default: 1, min: 0.3, max: 2, step: 0.05, group: 'Print' },
    { key: 'wear', label: 'Wear', type: 'slider', default: 1, min: 0, max: 2, step: 0.05, group: 'Print' },
    { key: 'grain', label: 'Grain', type: 'slider', default: 1, min: 0, max: 2, step: 0.05, group: 'Print' },
  ];
}

function makeRenderer(p: Preset): LyricRenderer {
  const controls = controlsFor(p);
  const stack = `"${p.family}"`;
  return {
    kind: 'lyric',
    id: `inkbleed-${p.id}`,
    name: p.name,
    description: p.description,
    category: 'Typography',
    fontStack: stack,
    previewCycle: 4,
    controls,
    defaultConfig: configFromControls(controls),
    draw(frame: LyricFrame) {
      const { ctx, width: w, height: h, config, typography } = frame;
      if (w <= 0 || h <= 0) return;
      ensureStackLoaded(stack);
      const inkHex = readString(config, 'inkColor', p.ink);
      const paperHex = readString(config, 'bgColor', p.paper);
      const look: Look = {
        softness: readNumber(config, 'softness', 1),
        wear: readNumber(config, 'wear', 1),
        grain: readNumber(config, 'grain', 1),
      };
      const size = readNumber(config, 'textSize', 1);
      const text = (frame.line.text || frame.line.nextText).trim();
      const next = frame.line.text ? frame.line.nextText.trim() : '';
      const focusY = h * (typography.position === 'upper' ? 0.3 : typography.position === 'lower' ? 0.72 : 0.5);
      // A card drawn before its face arrives must not be reused afterwards.
      const ready = typeof document === 'undefined' || !document.fonts?.check
        || document.fonts.check(`${p.weight} 40px ${stack}`);
      const key = [p.id, w, h, text, p.id === 'receipt' ? next : '', typography.align, focusY, inkHex, paperHex, size, look.softness, look.wear, look.grain, ready].join('|');
      const hit = cache.get(key);
      if (hit) {
        ctx.drawImage(hit, 0, 0, w, h);
        softVignette(ctx, w, h, 0.07);
        return;
      }

      // Cap the per-pixel work; 1440 covers a 1080p square or 9:16 closely.
      const scale = Math.min(1, 1440 / Math.max(w, h));
      const ww = Math.max(8, Math.round(w * scale));
      const wh = Math.max(8, Math.round(h * scale));
      const mask = makeOffscreen(ww, wh);
      const card = makeOffscreen(ww, wh);
      if (!mask || !card) {
        ctx.fillStyle = paperHex;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = inkHex;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `${p.weight} ${h * 0.09}px ${stack}, sans-serif`;
        ctx.fillText(text, w / 2, focusY, w * 0.9);
        return;
      }
      const u = Math.min(ww, wh) / 720;
      if (text) {
        drawLettering(mask.ctx, p, {
          text, next, w: ww, h: wh, u, size, align: typography.align, focusY: focusY * scale,
        });
      }
      const pixels = mask.ctx.getImageData(0, 0, ww, wh).data;
      const field: Field = { data: new Float32Array(ww * wh), w: ww, h: wh };
      for (let i = 0; i < ww * wh; i += 1) field.data[i] = pixels[i * 4 + 3]! / 255;
      const image = card.ctx.createImageData(ww, wh);
      const printed = p.id === 'pixelated' ? { ...look, softness: look.softness * spread(text) } : look;
      print(p, field, image.data, u, hexRgb(inkHex, p.ink), hexRgb(paperHex, p.paper), printed);
      card.ctx.putImageData(image, 0, 0);
      ctx.drawImage(card.canvas, 0, 0, w, h);
      softVignette(ctx, w, h, 0.07);
      if (cache.size >= 8) cache.delete(cache.keys().next().value!);
      cache.set(key, card.canvas);
    },
  };
}

export const INKBLEED_STUDIO_EFFECTS: LyricRenderer[] = PRESETS.map(makeRenderer);
