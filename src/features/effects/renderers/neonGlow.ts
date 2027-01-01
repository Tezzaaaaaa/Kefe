/**
 * Neon Glow: twin glass tubes bent round each letter's outline, burning on a
 * dark brick wall.
 *
 * Every letter is measured once into a signed distance field, so the tube runs
 * at an even thickness with soft bends, then cached as sprites. Flicker is a
 * pure function of time, so exports match the preview.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { alignmentX, hashNoise, prepareLine } from '../shared';
import { blur } from './acidGlow';
import { insideDistance } from './jelly';
import { radialPool } from '../premiumFinish';

const STACK = '"Bebas Neue", "Anton", Impact, sans-serif';
const EM = 240;
const PAD = 70;
/** How far the lettering is fattened so the two tubes stand well apart. */
const SPREAD = EM * 0.025;
/** Half the thickness of a tube. */
const TUBE = EM * 0.019;

interface Gas {
  id: string;
  name: string;
  /** Hot centre, tube body, tube skin and the light it throws. */
  core: string;
  body: string;
  skin: string;
  halo: string;
}

const GASES: Gas[] = [
  { id: 'ember', name: 'Ember (red-gold)', core: '#fff27a', body: '#ffa40a', skin: '#ff3b00', halo: '#ff1400' },
  { id: 'pink', name: 'Hot pink', core: '#ffe3f3', body: '#ff6ac1', skin: '#f0147f', halo: '#ff0a78' },
  { id: 'cyan', name: 'Electric blue', core: '#e6ffff', body: '#52e4ff', skin: '#0a8dff', halo: '#0066ff' },
  { id: 'green', name: 'Acid green', core: '#f4ffd0', body: '#8dff3a', skin: '#1fc400', halo: '#14b800' },
  { id: 'violet', name: 'Violet', core: '#f1e6ff', body: '#b98bff', skin: '#7426ff', halo: '#5a00ff' },
];

const rgbOf = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

interface Sprite {
  tube: HTMLCanvasElement;
  tight: HTMLCanvasElement;
  wide: HTMLCanvasElement;
  advance: number;
}

const sprites = new Map<string, Sprite | null>();

function paint(w: number, h: number, alpha: Float32Array, colour: string, strength: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const image = ctx.createImageData(w, h);
  const [r, g, b] = rgbOf(colour);
  for (let i = 0; i < alpha.length; i += 1) {
    image.data[i * 4] = r!;
    image.data[i * 4 + 1] = g!;
    image.data[i * 4 + 2] = b!;
    image.data[i * 4 + 3] = Math.min(255, alpha[i]! * strength * 255);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function makeSprite(glyph: string, gas: Gas): Sprite | null {
  const tube = document.createElement('canvas');
  const ctx = tube.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.font = `400 ${EM}px ${STACK}`;
  const advance = ctx.measureText(glyph).width;
  const w = Math.ceil(advance) + PAD * 2;
  const h = EM + PAD * 2;
  tube.width = w;
  tube.height = h;
  ctx.font = `400 ${EM}px ${STACK}`;
  ctx.fillStyle = '#fff';
  ctx.fillText(glyph, PAD, PAD + EM * 0.85);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const raw = new Float32Array(w * h);
  for (let i = 0; i < raw.length; i += 1) raw[i] = (pixels[i * 4 + 3] ?? 0) / 255;

  // Rounding the mask first gives the glass believable bends.
  const soft = blur(raw, w, h, EM * 0.012);
  const inside = insideDistance(soft, w, h);
  const outside = insideDistance(soft.map((v) => 1 - v), w, h);

  // One break per letter, on its left flank, where the tube meets its electrode.
  const gapY = Math.round(PAD + EM * (0.5 + hashNoise(glyph.codePointAt(0)! + 3) * 0.18));
  let gapX = -1;
  for (let x = 1; x < w - 1 && gapX < 0; x += 1) if (soft[gapY * w + x]! > 0.5) gapX = x - SPREAD;

  const core = rgbOf(gas.core);
  const body = rgbOf(gas.body);
  const skin = rgbOf(gas.skin);
  const lit = new Float32Array(w * h);
  const image = ctx.createImageData(w, h);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const at = y * w + x;
      const signed = soft[at]! > 0.5 ? inside[at]! - 0.5 : 0.5 - outside[at]!;
      const u = Math.abs(signed + SPREAD) / TUBE;
      let a = Math.max(0, Math.min(1, (1 - u) * TUBE * 0.8 + 0.5));
      if (a <= 0) continue;
      const fromGap = gapX < 0 ? 1e6 : Math.hypot(x - gapX, y - gapY);
      // Unlit glass across the break, with a bright bead on each side of it.
      const broken = fromGap < TUBE * 1.1;
      const bead = !broken && fromGap < TUBE * 2.1;
      const near = u < 0.62 ? core : body;
      const far = u < 0.62 ? body : skin;
      const mix = u < 0.62 ? u / 0.62 : Math.min(1, (u - 0.62) / 0.38);
      const i = at * 4;
      for (let c = 0; c < 3; c += 1) {
        let v = near[c]! + (far[c]! - near[c]!) * mix;
        if (bead) v = v * 0.35 + core[c]! * 0.65;
        image.data[i + c] = broken ? skin[c]! * 0.7 : v;
      }
      if (broken) a *= 0.45;
      else lit[at] = a;
      image.data[i + 3] = a * 255;
    }
  }
  ctx.clearRect(0, 0, w, h);
  ctx.putImageData(image, 0, 0);

  return {
    tube,
    tight: paint(w, h, blur(lit, w, h, EM * 0.022), gas.skin, 2.8),
    wide: paint(w, h, blur(lit, w, h, EM * 0.085), gas.halo, 3.4),
    advance,
  };
}

function spriteFor(ctx: CanvasRenderingContext2D, glyph: string, gas: Gas): Sprite | null {
  // The measured width changes once the web font arrives, which rebuilds the letter.
  ctx.font = `400 ${EM}px ${STACK}`;
  const key = [glyph, gas.id, gas.body, ctx.measureText(glyph).width].join('|');
  let sprite = sprites.get(key);
  if (sprite === undefined) {
    if (sprites.size > 120) sprites.clear();
    sprite = makeSprite(glyph, gas);
    sprites.set(key, sprite);
  }
  return sprite;
}

const walls = new Map<string, HTMLCanvasElement>();

/** Dark, rough brickwork, built once per frame size. */
function brickWall(width: number, height: number): HTMLCanvasElement {
  const key = `${width}x${height}`;
  let wall = walls.get(key);
  if (wall) return wall;
  wall = document.createElement('canvas');
  wall.width = width;
  wall.height = height;
  const ctx = wall.getContext('2d');
  if (ctx) {
    const rowH = Math.max(6, Math.min(width, height) / 30);
    const brickW = rowH * 2.9;
    const mortar = Math.max(1, rowH * 0.13);
    ctx.fillStyle = '#0b0605';
    ctx.fillRect(0, 0, width, height);
    for (let row = 0; row * rowH < height; row += 1) {
      for (let col = -1; col * brickW < width; col += 1) {
        const seed = row * 131 + col * 17;
        const x = col * brickW + (row % 2 ? brickW / 2 : 0);
        const y = row * rowH;
        const tone = 20 + hashNoise(seed) * 26;
        ctx.fillStyle = `rgb(${tone + 8},${tone * 0.66},${tone * 0.56})`;
        ctx.fillRect(x + mortar / 2, y + mortar / 2, brickW - mortar, rowH - mortar);
        ctx.fillStyle = 'rgba(255,200,180,0.09)';
        ctx.fillRect(x + mortar / 2, y + mortar / 2, brickW - mortar, Math.max(1, rowH * 0.07));
        for (let i = 0; i < 22; i += 1) {
          ctx.fillStyle = i % 3 ? 'rgba(0,0,0,0.35)' : 'rgba(255,190,165,0.07)';
          const s = 1 + hashNoise(seed + i * 5) * rowH * 0.14;
          ctx.fillRect(x + hashNoise(seed + i) * brickW, y + hashNoise(seed + i * 3) * rowH, s, s * 0.7);
        }
      }
    }
    const shade = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.hypot(width, height) * 0.55);
    shade.addColorStop(0, 'rgba(0,0,0,0.15)');
    shade.addColorStop(1, 'rgba(0,0,0,0.9)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
  }
  if (walls.size > 3) walls.clear();
  walls.set(key, wall);
  return wall;
}

export const NEON_GLOW_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'neon-glow',
  name: 'Neon Glow',
  description: 'Twin glass neon tubes outlining tall caps, throwing light onto a dark brick wall.',
  category: 'Neon & Light',
  fontStack: STACK,
  previewCycle: 4.2,
  controls: [
    { key: 'gas', label: 'Colour', type: 'select', default: 'ember', options: [...GASES.map((g) => ({ value: g.id, label: g.name })), { value: 'text', label: 'Text colour' }] },
    { key: 'stage', label: 'Stage', type: 'select', default: 'brick', options: [{ value: 'brick', label: 'Brick wall' }, { value: 'black', label: 'Black' }, { value: 'none', label: 'Over background' }] },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.75, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'flicker', label: 'Flicker', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { gas: 'ember', stage: 'brick', glow: 0.75, flicker: 0.35 },
  draw(frame: LyricFrame) {
    const { ctx, width, height, audio, time, reduceMotion, typography } = frame;
    ensureStackLoaded(STACK);
    const id = readString(frame.config, 'gas', 'ember');
    const own = /^#[0-9a-f]{6}$/i.test(typography.color) ? typography.color : '#ffffff';
    const gas = id === 'text'
      ? { id, name: '', core: '#ffffff', body: own, skin: own, halo: own }
      : GASES.find((g) => g.id === id) ?? GASES[0]!;
    const glow = readNumber(frame.config, 'glow', 0.75);
    const flicker = reduceMotion ? 0 : readNumber(frame.config, 'flicker', 0.35);
    const backing = readString(frame.config, 'stage', 'brick');
    if (backing !== 'none') {
      radialPool(ctx, width, height, [[0, '#160a07'], [0.55, '#0a0505'], [1, '#050303']], 0.5, 0.42, 0.85);
      if (backing === 'brick' && typeof document !== 'undefined') ctx.drawImage(brickWall(width, height), 0, 0);
    }

    const prepared = prepareLine(frame, { fontStack: STACK, sizeMultiplier: 5.6, maxWidthFraction: 0.74, maxLines: 3 });
    if (!prepared.visible || typeof document === 'undefined') return;

    const gap = EM * 0.085 + prepared.layout.trackingPx * (EM / prepared.layout.sizePx);
    const rows = prepared.layout.lines.map((text) => {
      const letters = Array.from(text.toUpperCase()).map((glyph) => {
        if (glyph.trim() === '') return { sprite: null, advance: EM * 0.2 };
        const sprite = spriteFor(ctx, glyph, gas);
        return { sprite, advance: sprite?.advance ?? 0 };
      });
      return { letters, full: letters.reduce((sum, l) => sum + l.advance + gap, -gap) };
    });
    const widest = Math.max(...rows.map((row) => row.full));
    if (widest <= 0) return;
    const scale = Math.min(prepared.layout.sizePx / EM, (width * 0.84) / widest, (height * 0.8) / (rows.length * EM * 0.95));
    const rowHeight = EM * scale * 0.95;
    const top = prepared.anchor - (rowHeight * rows.length) / 2;
    const x = alignmentX(typography.align, width);

    // The sign as a whole dips now and then, like a tired transformer.
    const tick = Math.floor(time * 16);
    const dip = hashNoise(tick + 41) < flicker * 0.09 ? 0.7 : 1;
    const exit = Math.max(0, Math.min(1, prepared.remaining / 0.2));
    const count = rows.reduce((sum, row) => sum + row.letters.length, 0);
    const stagger = Math.min(0.05, (prepared.lineDuration * 0.3) / Math.max(1, count));

    let n = 0;
    const placed = rows.flatMap((row, r) => {
      const full = row.full * scale;
      let cursor = typography.align === 'center' ? x - full / 2 : typography.align === 'right' ? x - full : x;
      const middle = top + rowHeight * (r + 0.5);
      return row.letters.flatMap(({ sprite, advance }) => {
        const centre = cursor + (advance * scale) / 2;
        cursor += (advance + gap) * scale;
        const i = n;
        n += 1;
        const local = prepared.elapsed - i * stagger;
        if (!sprite || (!reduceMotion && local <= 0)) return [];
        // Each tube stutters as it strikes, then holds.
        const striking = !reduceMotion && local < 0.22 && hashNoise(i * 7 + Math.floor(local * 30)) < 0.45;
        return [{ sprite, advance, centre, middle, power: (striking ? 0.25 : dip) * exit }];
      });
    });

    ctx.save();
    const alpha = ctx.globalAlpha;
    for (const layer of ['wide', 'tight', 'tube'] as const) {
      ctx.globalCompositeOperation = layer === 'tube' ? 'source-over' : 'lighter';
      for (const { sprite, advance, centre, middle, power } of placed) {
        const strength = layer === 'tube' ? 1 : layer === 'tight' ? 0.35 + glow * 0.65 : glow * (0.9 + audio.beat * 0.3);
        ctx.globalAlpha = alpha * power * Math.min(1, strength);
        // Cap height centres on the row.
        ctx.drawImage(
          sprite[layer],
          centre - (advance / 2 + PAD) * scale,
          middle - (PAD + EM * 0.5) * scale,
          sprite[layer].width * scale,
          sprite[layer].height * scale,
        );
      }
    }
    // Spill onto the wall behind the sign.
    if (backing === 'brick') {
      const reach = Math.min(width * 0.62, widest * scale * 0.75);
      const spill = ctx.createRadialGradient(width / 2, prepared.anchor, 0, width / 2, prepared.anchor, reach);
      const [sr, sg, sb] = rgbOf(gas.halo);
      spill.addColorStop(0, `rgba(${sr},${sg},${sb},${0.3 * glow * dip * exit})`);
      spill.addColorStop(1, `rgba(${sr},${sg},${sb},0)`);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.fillStyle = spill;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  },
};
