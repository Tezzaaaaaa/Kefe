/**
 * Bubblegum: glossy inflated balloon lettering in hot pink, on black with
 * twinkles.
 *
 * Each letter is lit once from a height field built off its own outline, then
 * cached as a sprite. Motion is a pure function of time and audio, so exports
 * match the preview.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { applyCasing } from '@/engine/text';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { alignmentX, hashNoise, prepareLine } from '../shared';
import { blur } from './acidGlow';
import { radialPool } from '../premiumFinish';
import { insideDistance } from './jelly';

const STACK = '"Cherry Bomb One", "Titan One", "Lilita One", sans-serif';
/** Sprite resolution: font size the letters are lit at, and the margin round them. */
const EM = 220;
const PAD = 44;

/** Body colour and the deeper tone it rolls into at the edges. */
const FLAVOURS = [
  { id: 'pink', name: 'Bubblegum pink', body: '#f8457c', edge: '#b51250' },
  { id: 'grape', name: 'Grape', body: '#a45bf5', edge: '#55189e' },
  { id: 'blue', name: 'Blue raspberry', body: '#3fa4ff', edge: '#0b4fb0' },
  { id: 'lime', name: 'Sour apple', body: '#72d636', edge: '#2b7d0c' },
  { id: 'text', name: 'Text colour', body: '', edge: '' },
];

const rgbOf = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const hexA = (hex: string, alpha: number): string => {
  const [r, g, b] = rgbOf(hex);
  return `rgba(${r},${g},${b},${alpha})`;
};

interface Sprite {
  canvas: HTMLCanvasElement;
  advance: number;
}

const sprites = new Map<string, Sprite | null>();

function makeSprite(glyph: string, body: string, edge: string, gloss: number, puff: number): Sprite | null {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.font = `400 ${EM}px ${STACK}`;
  const advance = ctx.measureText(glyph).width;
  const w = Math.ceil(advance) + PAD * 2;
  const h = Math.ceil(EM * 1.3) + PAD * 2;
  canvas.width = w;
  canvas.height = h;
  ctx.font = `400 ${EM}px ${STACK}`;
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  ctx.lineJoin = ctx.lineCap = 'round';
  // Fattening the outline is what turns a rounded face into a blown-up one.
  ctx.lineWidth = EM * (0.006 + puff * 0.036);
  ctx.strokeText(glyph, PAD, PAD + EM * 0.98);
  ctx.fillText(glyph, PAD, PAD + EM * 0.98);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const raw = new Float32Array(w * h);
  for (let i = 0; i < raw.length; i += 1) raw[i] = (pixels[i * 4 + 3] ?? 0) / 255;

  // Blur then re-cut, which melts every corner into a liquid curve.
  const mask = blur(raw, w, h, EM * 0.018).map((v) => Math.max(0, Math.min(1, (v - 0.48) * 5 + 0.5)));
  const radius = EM * (0.09 + puff * 0.085);
  const dome = insideDistance(mask, w, h).map((d) => {
    const k = 1 - Math.min(d, radius) / radius;
    return Math.sqrt(Math.max(0, 1 - k * k)) * radius;
  });
  const height = blur(dome, w, h, 5);

  const base = rgbOf(body);
  const deep = rgbOf(edge);
  const image = ctx.createImageData(w, h);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const at = y * w + x;
      if (mask[at]! <= 0) continue;
      let nx = (height[at - 1]! - height[at + 1]!) * 0.5;
      let ny = (height[at - w]! - height[at + w]!) * 0.5;
      const len = Math.hypot(nx, ny, 0.62);
      nx /= len;
      ny /= len;
      const nz = 0.62 / len;
      const diffuse = Math.max(0, nx * -0.36 + ny * -0.58 + nz * 0.73);
      // Hot wet highlight up and left, with a broad sheen round it.
      const facing = Math.max(0, nx * -0.3 + ny * -0.46 + nz * 0.84);
      const spec = facing ** 36;
      const sheen = facing ** 9 * 0.22;
      // Studio window reflected along the right shoulder, and a lip of light below.
      const glint = Math.max(0, nx * 0.6 + ny * -0.08 + nz * 0.8) ** 60 * 0.55;
      const lip = Math.max(0, ny) ** 3 * (1 - nz) * 0.9;
      const white = Math.min(1, (spec * 1.15 + glint + sheen) * gloss * 1.2);
      // Edges roll away into the deeper tone.
      const rim = Math.min(1, (1 - nz) ** 1.7 * 1.1);
      const shade = 0.66 + diffuse * 0.5;
      const i = at * 4;
      for (let c = 0; c < 3; c += 1) {
        let v = (base[c]! * (1 - rim) + deep[c]! * rim) * shade;
        v += (255 - v) * lip * 0.45 * gloss;
        image.data[i + c] = Math.min(255, v + (255 - v) * white);
      }
      image.data[i + 3] = mask[at]! * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return { canvas, advance };
}

function spriteFor(ctx: CanvasRenderingContext2D, glyph: string, body: string, edge: string, gloss: number, puff: number): Sprite | null {
  // The measured width changes once the web font arrives, which re-lights the letter.
  ctx.font = `400 ${EM}px ${STACK}`;
  const key = [glyph, body, edge, gloss, puff, ctx.measureText(glyph).width].join('|');
  let sprite = sprites.get(key);
  if (sprite === undefined) {
    if (sprites.size > 160) sprites.clear();
    sprite = makeSprite(glyph, body, edge, gloss, puff);
    sprites.set(key, sprite);
  }
  return sprite;
}

/** Four-point stars that breathe in place. */
function twinkles(frame: LyricFrame): void {
  const { ctx, width, height, time, reduceMotion } = frame;
  const unit = Math.min(width, height);
  ctx.save();
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 46; i += 1) {
    const x = hashNoise(i * 3 + 1) * width;
    const y = hashNoise(i * 3 + 2) * height;
    const big = i % 4 === 0;
    const beat = reduceMotion ? 1 : 0.65 + 0.35 * Math.sin(time * (1 + hashNoise(i) * 2) + i);
    const r = unit * (big ? 0.008 + hashNoise(i * 7) * 0.01 : 0.0018) * beat;
    ctx.globalAlpha = big ? 0.85 : 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }
  ctx.restore();
}

/** 0 → 1 with a springy overshoot. */
const spring = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-t * 8) * Math.cos(t * 14));

export const BUBBLEGUM_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'bubblegum',
  name: 'Bubblegum',
  description: 'Glossy inflated liquid balloon lettering that blows up into place, with twinkling stars.',
  category: 'Typography',
  fontStack: STACK,
  previewCycle: 5,
  controls: [
    { key: 'flavour', label: 'Flavour', type: 'select', default: 'pink', options: FLAVOURS.map((f) => ({ value: f.id, label: f.name })) },
    { key: 'stage', label: 'Stage', type: 'select', default: 'black', options: [{ value: 'black', label: 'Black with stars' }, { value: 'none', label: 'Over background' }] },
    { key: 'caps', label: 'Letters', type: 'select', default: 'upper', options: [{ value: 'upper', label: 'All caps' }, { value: 'typed', label: 'Follow typography' }] },
    { key: 'puff', label: 'Puffiness', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'gloss', label: 'Gloss', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.8, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'bounce', label: 'Bounce', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.5, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { flavour: 'pink', stage: 'black', caps: 'upper', puff: 0.6, gloss: 0.8, bounce: 0.5 },
  draw(frame) {
    const { ctx, width, height, audio, time, reduceMotion, typography } = frame;
    ensureStackLoaded(STACK);
    const chosen = FLAVOURS.find((f) => f.id === readString(frame.config, 'flavour', 'pink')) ?? FLAVOURS[0]!;
    const own = /^#[0-9a-f]{6}$/i.test(typography.color) ? typography.color : FLAVOURS[0]!.body;
    const body = chosen.body || own;
    const edge = chosen.edge || `#${rgbOf(own).map((v) => Math.round(v * 0.55).toString(16).padStart(2, '0')).join('')}`;
    if (readString(frame.config, 'stage', 'black') === 'black') {
      radialPool(ctx, width, height, [[0, '#1d0716'], [0.55, '#0a0309'], [1, '#050305']], 0.5, 0.42, 0.85);
      radialPool(ctx, width, height, [[0, hexA(body, 0.14)], [1, hexA(body, 0)]], 0.5, 0.5, 0.6);
      twinkles(frame);
    }
    const caps = readString(frame.config, 'caps', 'upper') === 'upper';
    const prepared = prepareLine(frame, { fontStack: STACK, sizeMultiplier: 3, maxWidthFraction: 0.74, maxLines: 3 });
    if (!prepared.visible || typeof document === 'undefined') return;

    const gloss = readNumber(frame.config, 'gloss', 0.8);
    const puff = readNumber(frame.config, 'puff', 0.6);
    const bounce = readNumber(frame.config, 'bounce', 0.5);
    const gap = EM * (0.008 + puff * 0.03) + prepared.layout.trackingPx * (EM / prepared.layout.sizePx);

    const rows = prepared.layout.lines.map((text) => {
      const shown = caps ? text.toUpperCase() : applyCasing(text, typography.casing);
      const letters = Array.from(shown).map((glyph) => {
        if (glyph.trim() === '') return { sprite: null, advance: EM * 0.3 };
        const sprite = spriteFor(ctx, glyph, body, edge, gloss, puff);
        return { sprite, advance: sprite?.advance ?? 0 };
      });
      return { letters, full: letters.reduce((sum, l) => sum + l.advance + gap, -gap) };
    });
    const widest = Math.max(...rows.map((row) => row.full));
    if (widest <= 0) return;
    // Caps run wider than the measured text, so fit the whole block again.
    const scale = Math.min(
      prepared.layout.sizePx / EM,
      (width * 0.86) / widest,
      (height * 0.8) / (rows.length * EM * 1.02),
    );
    const rowHeight = EM * scale * 1.02;
    const top = prepared.anchor - (rowHeight * rows.length) / 2;
    const x = alignmentX(typography.align, width);
    const count = rows.reduce((sum, row) => sum + row.letters.length, 0);
    const stagger = Math.min(0.045, (prepared.lineDuration * 0.35) / Math.max(1, count));

    ctx.save();
    const fade = Math.max(0, Math.min(1, prepared.remaining / 0.18));
    // Two passes: a wide flavour-tinted glow under the tight contact shadow.
    const drawPass = (glow: boolean) => {
      ctx.save();
      ctx.globalAlpha *= fade * (glow ? 0.55 : 1);
      if (glow) {
        ctx.shadowColor = hexA(body, 0.6);
        ctx.shadowBlur = EM * scale * 0.3;
        ctx.shadowOffsetY = 0;
      } else {
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = EM * scale * 0.12;
        ctx.shadowOffsetY = EM * scale * 0.06;
      }
      let n = 0;
      rows.forEach((row, r) => {
        const full = row.full * scale;
        let cursor = typography.align === 'center' ? x - full / 2 : typography.align === 'right' ? x - full : x;
        const baseline = top + rowHeight * r + EM * scale * 0.82;
        for (const { sprite, advance } of row.letters) {
          const centre = cursor + (advance * scale) / 2;
          cursor += (advance + gap) * scale;
          const i = n;
          n += 1;
          const local = prepared.elapsed - i * stagger;
          if (!sprite || (!reduceMotion && local <= 0)) continue;
          const grow = reduceMotion ? 1 : spring(local);
          const wobble = reduceMotion ? 0 : Math.sin(time * 4.2 - i * 0.7) * bounce;
          const squash = wobble * 0.028 + (reduceMotion ? 0 : audio.beat * bounce * 0.09);
          ctx.save();
          // Scale about the letter's middle so it inflates rather than rises.
          ctx.translate(centre, baseline - EM * scale * 0.34 - audio.bass * Math.max(0, wobble) * EM * scale * 0.08);
          ctx.rotate((hashNoise(i + 4) - 0.5) * 0.09 + wobble * 0.02);
          ctx.scale(scale * grow * (1 - squash * 0.6), scale * grow * (1 + squash));
          ctx.drawImage(sprite.canvas, -advance / 2 - PAD, -EM * 0.64 - PAD);
          ctx.restore();
        }
      });
      ctx.restore();
    };
    drawPass(true);
    drawPass(false);
    ctx.restore();
  },
};
