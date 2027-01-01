/**
 * Retro Stack: heavy 70s unicase display caps, marigold faces on a solid red
 * drop extrusion, with a little print grain.
 *
 * Each letter is drawn once into a face sprite and a side sprite; the extrusion
 * is the side sprite repeated down the diagonal. Motion is a pure function of
 * time and audio, so exports match the preview.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { alignmentX, hashNoise, prepareLine } from '../shared';
import { radialPool, softVignette } from '../premiumFinish';

const STACK = '"Jost", "League Spartan", "Futura", sans-serif';
const EM = 240;
const PAD = 24;
/** Cap height of the face as a share of the font size. */
const CAP = 0.7;

const INKS = [
  { id: 'sunset', name: 'Marigold / red', face: '#fbac02', side: '#f0372c' },
  { id: 'jungle', name: 'Jungle green', face: '#14a870', side: '#0a5c41' },
  { id: 'bubble', name: 'Pink / plum', face: '#ff7eb6', side: '#8a2a8c' },
  { id: 'surf', name: 'Sky / navy', face: '#5fd0f5', side: '#2147b8' },
  { id: 'cream', name: 'Cream / rust', face: '#fff0cc', side: '#c4501f' },
];

interface Sprite {
  face: HTMLCanvasElement;
  side: HTMLCanvasElement;
  advance: number;
}

const sprites = new Map<string, Sprite | null>();

/** Unicase shapes: tall arched N and M, and a rounded E cut from a C. */
function drawGlyph(ctx: CanvasRenderingContext2D, glyph: string, baseline: number): void {
  if (glyph === 'N' || glyph === 'M') {
    const lower = glyph.toLowerCase();
    const xHeight = ctx.measureText(lower).actualBoundingBoxAscent || EM * 0.47;
    ctx.save();
    ctx.translate(PAD, baseline);
    ctx.scale(1.1, (EM * CAP) / xHeight);
    ctx.fillText(lower, 0, 0);
    ctx.restore();
    return;
  }
  if (glyph === 'E') {
    ctx.fillText('C', PAD, baseline);
    const width = ctx.measureText('C').width;
    ctx.fillRect(PAD + width * 0.2, baseline - EM * (CAP / 2 + 0.065), width * 0.66, EM * 0.13);
    return;
  }
  ctx.fillText(glyph, PAD, baseline);
}

function advanceOf(ctx: CanvasRenderingContext2D, glyph: string): number {
  if (glyph === 'N' || glyph === 'M') return ctx.measureText(glyph.toLowerCase()).width * 1.1;
  return ctx.measureText(glyph === 'E' ? 'C' : glyph).width;
}

function makeSprite(glyph: string, face: string, side: string, grain: number): Sprite | null {
  const top = document.createElement('canvas');
  const under = document.createElement('canvas');
  const ctx = top.getContext('2d', { willReadFrequently: true });
  const sctx = under.getContext('2d');
  if (!ctx || !sctx) return null;
  ctx.font = `900 ${EM}px ${STACK}`;
  const advance = advanceOf(ctx, glyph);
  const w = Math.ceil(advance) + PAD * 2;
  const h = Math.ceil(EM * 1.3) + PAD * 2;
  top.width = under.width = w;
  top.height = under.height = h;
  ctx.font = `900 ${EM}px ${STACK}`;
  ctx.fillStyle = face;
  drawGlyph(ctx, glyph, PAD + EM * 0.9);

  // The side is the same silhouette in the darker ink, shaded to its base.
  sctx.drawImage(top, 0, 0);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = side;
  sctx.fillRect(0, 0, w, h);
  sctx.globalCompositeOperation = 'source-atop';
  const sideShade = sctx.createLinearGradient(0, 0, 0, h);
  sideShade.addColorStop(0, 'rgba(255,255,255,0.10)');
  sideShade.addColorStop(1, 'rgba(0,0,0,0.24)');
  sctx.fillStyle = sideShade;
  sctx.fillRect(0, 0, w, h);

  if (grain > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < w * h * 0.04 * grain; i += 1) {
      ctx.fillStyle = i % 2 ? 'rgba(120,30,0,0.22)' : 'rgba(255,250,210,0.2)';
      ctx.fillRect(hashNoise(i) * w, hashNoise(i + 517) * h, 2.5, 2.5);
    }
  }
  // Studio light over the face: a sheen up top settling into shade below.
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-atop';
  const sheen = ctx.createLinearGradient(0, PAD * 0.3, 0, h * 0.98);
  sheen.addColorStop(0, 'rgba(255,255,255,0.20)');
  sheen.addColorStop(0.42, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  return { face: top, side: under, advance };
}

function spriteFor(ctx: CanvasRenderingContext2D, glyph: string, face: string, side: string, grain: number): Sprite | null {
  // The measured width changes once the web font arrives, which redraws the letter.
  ctx.font = `900 ${EM}px ${STACK}`;
  const key = [glyph, face, side, grain, advanceOf(ctx, glyph)].join('|');
  let sprite = sprites.get(key);
  if (sprite === undefined) {
    if (sprites.size > 160) sprites.clear();
    sprite = makeSprite(glyph, face, side, grain);
    sprites.set(key, sprite);
  }
  return sprite;
}

/** 0 → 1 with a springy overshoot. */
const spring = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-t * 9) * Math.cos(t * 13));

export const RETRO_STACK_EFFECT: LyricRenderer = {
  kind: 'lyric',
  // The id is kept so saved projects open with the new treatment.
  id: 'gta-vi',
  name: 'Retro Stack',
  description: 'Chunky 70s unicase caps with a solid drop extrusion that pushes out of each letter.',
  category: 'Typography',
  fontStack: STACK,
  previewCycle: 2.8,
  controls: [
    { key: 'ink', label: 'Inks', type: 'select', default: 'sunset', options: INKS.map((i) => ({ value: i.id, label: i.name })) },
    { key: 'stage', label: 'Stage', type: 'select', default: 'black', options: [{ value: 'black', label: 'Black' }, { value: 'none', label: 'Over background' }] },
    { key: 'depth', label: 'Depth', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'grain', label: 'Grain', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'bounce', label: 'Bounce', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.4, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { ink: 'sunset', stage: 'black', depth: 0.6, grain: 0.6, bounce: 0.4 },
  draw(frame: LyricFrame) {
    const { ctx, width, height, audio, reduceMotion, typography } = frame;
    ensureStackLoaded(STACK);
    const onBlack = readString(frame.config, 'stage', 'black') === 'black';
    if (onBlack) {
      radialPool(ctx, width, height, [[0, '#1c0f0a'], [0.55, '#070403'], [1, '#030303']], 0.5, 0.44, 0.85);
    }
    const prepared = prepareLine(frame, { fontStack: STACK, sizeMultiplier: 4.6, maxWidthFraction: 0.74, maxLines: 3 });
    if (!prepared.visible || typeof document === 'undefined') return;

    const ink = INKS.find((i) => i.id === readString(frame.config, 'ink', 'sunset')) ?? INKS[0]!;
    const grain = readNumber(frame.config, 'grain', 0.6);
    const bounce = readNumber(frame.config, 'bounce', 0.4);
    const depth = readNumber(frame.config, 'depth', 0.6) * EM * 0.15;
    const gap = EM * 0.016 + prepared.layout.trackingPx * (EM / prepared.layout.sizePx);

    const rows = prepared.layout.lines.map((text) => {
      const letters = Array.from(text.toUpperCase()).map((glyph) => {
        if (glyph.trim() === '') return { sprite: null, advance: EM * 0.24 };
        const sprite = spriteFor(ctx, glyph, ink.face, ink.side, grain);
        return { sprite, advance: sprite?.advance ?? 0 };
      });
      return { letters, full: letters.reduce((sum, l) => sum + l.advance + gap, -gap) };
    });
    const widest = Math.max(...rows.map((row) => row.full));
    if (widest <= 0) return;
    const rowEm = EM * (CAP + 0.14);
    const scale = Math.min(prepared.layout.sizePx / EM, (width * 0.82) / (widest + depth), (height * 0.8) / (rows.length * rowEm + depth));
    const rowHeight = rowEm * scale;
    const top = prepared.anchor - (rowHeight * rows.length) / 2;
    const x = alignmentX(typography.align, width);
    const count = rows.reduce((sum, row) => sum + row.letters.length, 0);
    const stagger = Math.min(0.04, (prepared.lineDuration * 0.3) / Math.max(1, count));

    let n = 0;
    const placed = rows.flatMap((row, r) => {
      const full = (row.full + depth) * scale;
      let cursor = typography.align === 'center' ? x - full / 2 : typography.align === 'right' ? x - full : x;
      const baseline = top + rowHeight * (r + 0.5) + EM * CAP * 0.5 * scale;
      return row.letters.flatMap(({ sprite, advance }) => {
        const left = cursor;
        cursor += (advance + gap) * scale;
        const i = n;
        n += 1;
        const local = prepared.elapsed - i * stagger;
        if (!sprite || (!reduceMotion && local <= 0)) return [];
        const grow = reduceMotion ? 1 : spring(local);
        const kick = reduceMotion ? 0 : audio.beat * bounce;
        return [{
          sprite,
          x: left + (advance * scale) / 2,
          y: baseline - kick * EM * scale * 0.04 * (i % 2 ? 1 : 0.4),
          advance,
          grow: 0.6 + grow * 0.4,
          deep: Math.max(0, depth * grow * (1 + kick * 0.5)),
        }];
      });
    });

    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, prepared.remaining / 0.18));
    // All the sides first, so no extrusion ever covers a neighbour's face.
    for (const layer of ['side', 'face'] as const) {
      for (const letter of placed) {
        const { sprite, advance, deep } = letter;
        const size = scale * letter.grow;
        const left = letter.x - (advance * size) / 2 - PAD * size;
        const up = letter.y - (PAD + EM * 0.9) * size;
        const w = sprite.face.width * size;
        const h = sprite.face.height * size;
        if (layer === 'face') {
          ctx.drawImage(sprite.face, left, up, w, h);
          continue;
        }
        const steps = Math.ceil((deep * scale) / 1.5);
        for (let s = steps; s >= 1; s -= 1) {
          const off = (deep * scale * s) / steps;
          ctx.drawImage(sprite.side, left + off, up + off, w, h);
        }
      }
    }
    if (onBlack) softVignette(ctx, width, height, 0.2);
    ctx.restore();
  },
};
