/**
 * Jelly: one word at a time in inflated, glossy candy letters.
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
import { radialPool, shadeHex, softVignette } from '../premiumFinish';

const STACK = '"Archivo Black", "Anton", Impact, sans-serif';
/** Sprite resolution: font size the letters are lit at, and the margin round them. */
const EM = 240;
const PAD = 30;

const CANDY = ['#ee6c2e', '#27c672', '#e8264b', '#f4c62f', '#f2619b', '#57a3f2', '#7a43dd'];
const PALETTES: { id: string; name: string; colours: string[] }[] = [
  { id: 'candy', name: 'Candy mix', colours: CANDY },
  { id: 'blue', name: 'Blueberry', colours: ['#1f6fe5'] },
  { id: 'cherry', name: 'Cherry', colours: ['#e8264b'] },
  { id: 'lime', name: 'Lime', colours: ['#63c51d'] },
  { id: 'grape', name: 'Grape', colours: ['#8a3ee0'] },
];
const STAGES: Record<string, string> = { blue: '#3780e2', cream: '#f7f5f0' };

/** Distance from each inside pixel to the outline (two-pass chamfer). */
export function insideDistance(mask: Float32Array, w: number, h: number): Float32Array {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i += 1) d[i] = mask[i]! > 0.5 ? 1e6 : 0;
  const relax = (at: number, from: number, cost: number) => {
    if (d[from]! + cost < d[at]!) d[at] = d[from]! + cost;
  };
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const at = y * w + x;
      relax(at, at - 1, 1);
      relax(at, at - w, 1);
      relax(at, at - w - 1, 1.414);
      relax(at, at - w + 1, 1.414);
    }
  }
  for (let y = h - 2; y > 0; y -= 1) {
    for (let x = w - 2; x > 0; x -= 1) {
      const at = y * w + x;
      relax(at, at + 1, 1);
      relax(at, at + w, 1);
      relax(at, at + w + 1, 1.414);
      relax(at, at + w - 1, 1.414);
    }
  }
  return d;
}

interface Sprite {
  body: HTMLCanvasElement;
  shadow: HTMLCanvasElement;
  advance: number;
}

const sprites = new Map<string, Sprite | null>();

function makeSprite(glyph: string, colour: string, gloss: number): Sprite | null {
  const body = document.createElement('canvas');
  const probe = body.getContext('2d', { willReadFrequently: true });
  if (!probe) return null;
  probe.font = `400 ${EM}px ${STACK}`;
  const advance = probe.measureText(glyph).width;
  const w = Math.ceil(advance) + PAD * 2;
  const h = Math.ceil(EM * 1.3) + PAD * 2;
  body.width = w;
  body.height = h;
  probe.font = `400 ${EM}px ${STACK}`;
  probe.textBaseline = 'alphabetic';
  probe.fillStyle = probe.strokeStyle = '#fff';
  probe.lineJoin = 'round';
  probe.lineWidth = EM * 0.025;
  probe.strokeText(glyph, PAD, PAD + EM * 0.98);
  probe.fillText(glyph, PAD, PAD + EM * 0.98);
  const pixels = probe.getImageData(0, 0, w, h).data;
  const raw = new Float32Array(w * h);
  for (let i = 0; i < raw.length; i += 1) raw[i] = (pixels[i * 4 + 3] ?? 0) / 255;

  // Blur then re-cut, which rounds every corner like a moulded toy.
  const soft = blur(raw, w, h, EM * 0.02);
  const mask = soft.map((v) => Math.max(0, Math.min(1, (v - 0.5) * 5 + 0.5)));
  const radius = EM * 0.095;
  const dome = insideDistance(mask, w, h).map((d) => {
    const k = 1 - Math.min(d, radius) / radius;
    return Math.sqrt(Math.max(0, 1 - k * k)) * radius;
  });
  const height = blur(dome, w, h, 3);

  const rgb = [1, 3, 5].map((i) => Number.parseInt(colour.slice(i, i + 2), 16));
  const image = probe.createImageData(w, h);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const at = y * w + x;
      if (mask[at]! <= 0) continue;
      let nx = (height[at - 1]! - height[at + 1]!) * 0.5;
      let ny = (height[at - w]! - height[at + w]!) * 0.5;
      const len = Math.hypot(nx, ny, 0.8);
      nx /= len;
      ny /= len;
      const nz = 0.8 / len;
      // Key light from the upper left.
      const diffuse = Math.max(0, nx * -0.42 + ny * -0.55 + nz * 0.72);
      const spec = Math.max(0, nx * -0.24 + ny * -0.32 + nz * 0.92) ** 70;
      // A second, thin window reflection down the right-hand shoulder.
      const glint = Math.max(0, nx * 0.56 + ny * -0.16 + nz * 0.81) ** 120;
      const bounce = Math.max(0, ny) * (1 - nz) * 0.35;
      const shade = 0.52 + diffuse * 0.6 + bounce;
      const white = Math.min(1, (spec * 0.95 + glint * 0.6) * gloss * 1.25);
      const i = at * 4;
      for (let c = 0; c < 3; c += 1) {
        const base = Math.min(255, rgb[c]! * shade);
        image.data[i + c] = base + (255 - base) * white;
      }
      image.data[i + 3] = mask[at]! * 255;
    }
  }
  probe.putImageData(image, 0, 0);

  // Quarter-size blurred silhouette for the soft cast shadow.
  const sw = Math.ceil(w / 4) + 80;
  const sh = Math.ceil(h / 4) + 80;
  const small = new Float32Array(sw * sh);
  for (let y = 0; y < h; y += 4) {
    for (let x = 0; x < w; x += 4) small[(y / 4 + 40) * sw + x / 4 + 40] = mask[y * w + x]!;
  }
  const cast = blur(small, sw, sh, 13);
  const shadow = document.createElement('canvas');
  shadow.width = sw;
  shadow.height = sh;
  const sctx = shadow.getContext('2d');
  if (sctx) {
    const dark = sctx.createImageData(sw, sh);
    for (let i = 0; i < cast.length; i += 1) {
      dark.data[i * 4] = 8;
      dark.data[i * 4 + 1] = 30;
      dark.data[i * 4 + 2] = 110;
      dark.data[i * 4 + 3] = cast[i]! * 140;
    }
    sctx.putImageData(dark, 0, 0);
  }
  return { body, shadow, advance };
}

function spriteFor(ctx: CanvasRenderingContext2D, glyph: string, colour: string, gloss: number): Sprite | null {
  // The measured width changes once the web font arrives, which re-lights the letter.
  ctx.font = `400 ${EM}px ${STACK}`;
  const key = [glyph, colour, gloss, ctx.measureText(glyph).width].join('|');
  let sprite = sprites.get(key);
  if (sprite === undefined) {
    if (sprites.size > 240) sprites.clear();
    sprite = makeSprite(glyph, colour, gloss);
    sprites.set(key, sprite);
  }
  return sprite;
}

/** The word being sung, and how long it has been up. Longer words hold longer. */
export function wordAt(text: string, elapsed: number, duration: number): { word: string; age: number; span: number; index: number } | null {
  const words = text.split(/\s+/).filter(Boolean);
  const weights = words.map((word) => Array.from(word).length + 2);
  const total = weights.reduce((sum, value) => sum + value, 0);
  let start = 0;
  for (let index = 0; index < words.length; index += 1) {
    const span = (weights[index]! / total) * duration * 0.94;
    if (elapsed < start + span || index === words.length - 1) {
      return { word: words[index]!, age: elapsed - start, span, index };
    }
    start += span;
  }
  return null;
}

/** 0 → 1 with a springy overshoot. */
const spring = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-t * 7) * Math.cos(t * 13));

export const JELLY_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'jelly',
  name: 'Jelly',
  description: 'One word at a time in glossy inflated candy letters that tumble in and bounce.',
  category: 'Editorial',
  fontStack: STACK,
  controls: [
    { key: 'palette', label: 'Flavour', type: 'select', default: 'candy', options: PALETTES.map((p) => ({ value: p.id, label: p.name })) },
    { key: 'stage', label: 'Stage', type: 'select', default: 'blue', options: [{ value: 'blue', label: 'Blue' }, { value: 'cream', label: 'Cream' }, { value: 'none', label: 'Over background' }] },
    { key: 'squish', label: 'Squish', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.55, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'gloss', label: 'Gloss', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.75, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { palette: 'candy', stage: 'blue', squish: 0.55, gloss: 0.75 },
  draw(frame: LyricFrame) {
    const { ctx, width, height, audio, time, reduceMotion, typography } = frame;
    ensureStackLoaded(STACK);
    const stage = STAGES[readString(frame.config, 'stage', 'blue')];
    if (stage) {
      radialPool(ctx, width, height, [[0, shadeHex(stage, 0.12)], [0.55, stage], [1, shadeHex(stage, -0.16)]], 0.5, 0.42, 0.85);
    }
    const prepared = prepareLine(frame, { fontStack: STACK });
    if (!prepared.visible || typeof document === 'undefined') return;
    const current = wordAt(applyCasing(frame.line.text, typography.casing), prepared.elapsed, prepared.lineDuration);
    if (!current) return;

    const squish = readNumber(frame.config, 'squish', 0.55);
    const gloss = readNumber(frame.config, 'gloss', 0.75);
    const { colours } = PALETTES.find((p) => p.id === readString(frame.config, 'palette', 'candy')) ?? PALETTES[0]!;
    const glyphs = Array.from(current.word);
    const letters = glyphs.map((glyph, i) => spriteFor(ctx, glyph, colours[i % colours.length]!, gloss));
    const gap = EM * 0.045;
    const full = letters.reduce((sum, s) => sum + (s?.advance ?? 0) + gap, -gap);
    if (full <= 0) return;
    // Sized by the typography slider (7% is neutral), then held inside the frame.
    const wanted = ((height * 0.2) / EM) * (typography.sizePct / 7);
    const age = reduceMotion ? current.span : Math.max(0, current.age);
    const zoom = reduceMotion ? 1 : 0.9 + 0.14 * Math.min(1, age / Math.max(0.3, current.span));
    const scale = Math.min(wanted, (width * 0.82) / full) * zoom;
    const x = alignmentX(typography.align, width);
    let cursor = typography.align === 'center' ? x - (full * scale) / 2 : typography.align === 'right' ? x - full * scale : x;
    const baseline = prepared.anchor + EM * scale * 0.3;
    const stagger = Math.min(0.035, (current.span * 0.25) / glyphs.length);

    const placed = letters.flatMap((sprite, i) => {
      if (!sprite) return [];
      const centre = cursor + (sprite.advance * scale) / 2;
      cursor += (sprite.advance + gap) * scale;
      const seed = current.index * 31 + i;
      const local = age - i * stagger;
      if (!reduceMotion && local <= 0) return [];
      const inward = reduceMotion ? 1 : spring(local);
      const away = 1 - inward;
      const sway = reduceMotion ? 0 : Math.sin(time * 6 - i * 0.8);
      const jiggle = squish * (away * 0.22 + audio.beat * 0.18 + sway * (0.015 + audio.bass * 0.06));
      return [{
        sprite,
        x: centre + away * width * (0.3 + hashNoise(seed) * 0.2),
        y: baseline + away * height * (hashNoise(seed + 5) - 0.5) * 0.3 - Math.max(0, sway) * audio.bass * squish * EM * scale * 0.12,
        turn: away * (hashNoise(seed + 9) - 0.5) * 2.4 + (hashNoise(seed + 2) - 0.5) * 0.14 + sway * 0.025 * squish,
        sx: scale * (1 - jiggle * 0.6),
        sy: scale * (1 + jiggle),
      }];
    });

    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, prepared.remaining / 0.15));
    for (const layer of ['shadow', 'body'] as const) {
      for (const letter of placed) {
        const { sprite } = letter;
        const drop = layer === 'shadow' ? EM * scale * 0.34 : 0;
        ctx.save();
        ctx.translate(letter.x + drop, letter.y + drop * 0.9);
        ctx.rotate(letter.turn);
        ctx.scale(letter.sx, letter.sy);
        const left = -sprite.advance / 2 - PAD;
        const top = -EM * 0.98 - PAD;
        if (layer === 'body') ctx.drawImage(sprite.body, left, top);
        else ctx.drawImage(sprite.shadow, left - 160, top - 160, sprite.shadow.width * 4, sprite.shadow.height * 4);
        ctx.restore();
      }
    }
    if (stage) softVignette(ctx, width, height, 0.16);
    ctx.restore();
  },
};
