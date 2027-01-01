/**
 * Ransom Note: every letter is its own cutting, torn from a different
 * magazine and pasted down crooked.
 *
 * Cuttings are generated, not scanned: typeface, inks, case, shape and tilt are
 * all picked from a seed, so preview and export match.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { alignmentX, hashNoise, prepareLine } from '../shared';

/** [family, weight] */
const FACES: [string, number][] = [
  ['Anton', 400],
  ['Playfair Display', 700],
  ['Bodoni Moda', 700],
  ['Archivo Black', 400],
  ['Courier Prime', 700],
  ['Inter', 900],
  ['Lobster', 400],
  ['Bebas Neue', 400],
  ['Cinzel', 700],
  ['Jost', 900],
];
/** Every family at once, so the loader fetches the lot. */
const STACK = FACES.map(([family]) => `"${family}"`).join(', ');

/** [paper, ink] */
const COLOUR_CUTS: [string, string][] = [
  ['#f3eee2', '#141414'], ['#141414', '#f6f2e8'], ['#d92b2b', '#fff6ea'], ['#f4d21f', '#17130a'],
  ['#1f5fbf', '#f7f3e6'], ['#ee3b8b', '#fdf4f0'], ['#e8e4da', '#c4202c'], ['#1d8a57', '#fdf6d8'],
  ['#ef7c1f', '#1a1108'], ['#9fd3e6', '#14275c'], ['#c9bda4', '#2a1d14'], ['#f6f3ea', '#1b3a8f'],
  ['#7a2436', '#f2d9c9'], ['#b9a3e0', '#231042'], ['#f2b8c6', '#8d1038'], ['#8a8f94', '#ffffff'],
];
const MONO_CUTS: [string, string][] = [
  ['#f3f0e8', '#111111'], ['#121212', '#f3f0e8'], ['#d8d4ca', '#161616'], ['#8f8b83', '#f8f6f0'], ['#ffffff', '#2b2b2b'],
];

const EM = 200;
const PAD = 26;

interface Scrap {
  canvas: HTMLCanvasElement;
  /** Size of the paper itself, excluding the shadow margin. */
  width: number;
  height: number;
}

const scraps = new Map<string, Scrap | null>();

function makeScrap(glyph: string, seed: number, mono: boolean, mix: boolean): Scrap | null {
  let step = 0;
  const rand = () => hashNoise(seed * 13.7 + (step += 1) * 7.31);
  const cuts = mono ? MONO_CUTS : COLOUR_CUTS;
  const [paper, ink] = cuts[Math.floor(rand() * cuts.length)]!;
  const [family, weight] = FACES[Math.floor(rand() * FACES.length)]!;
  const flip = rand();
  const letter = !mix ? glyph.toUpperCase() : flip < 0.3 ? glyph.toLowerCase() : glyph.toUpperCase();
  const punctuation = !/[\p{L}\p{N}]/u.test(glyph);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const font = `${weight} ${EM}px "${family}", serif`;
  ctx.font = font;
  const m = ctx.measureText(letter);
  const ascent = m.actualBoundingBoxAscent ?? EM * 0.72;
  const descent = m.actualBoundingBoxDescent ?? 0;
  const inkW = Math.max(1, m.width);
  // Punctuation keeps its own size on the line; letters fill their cutting.
  const inkH = punctuation ? EM * 0.72 : Math.max(EM * 0.3, ascent + descent);
  const tall = EM * (0.92 + rand() * 0.22);
  const fit = (tall * (0.7 + rand() * 0.1)) / inkH;
  const wide = Math.max(tall * (punctuation ? 0.34 : 0.56), inkW * fit + tall * (0.12 + rand() * 0.16));
  canvas.width = Math.ceil(wide) + PAD * 2;
  canvas.height = Math.ceil(tall) + PAD * 2;

  // Scissor-cut outline: four wobbly corners with a nick or two along the edges.
  const corner = () => (rand() - 0.5) * tall * 0.11;
  const points: [number, number][] = [
    [corner(), corner()], [wide * (0.3 + rand() * 0.4), corner() * 0.5], [wide + corner(), corner()],
    [wide + corner() * 0.5, tall * (0.3 + rand() * 0.4)], [wide + corner(), tall + corner()],
    [wide * (0.3 + rand() * 0.4), tall + corner() * 0.5], [corner(), tall + corner()],
    [corner() * 0.5, tall * (0.3 + rand() * 0.4)],
  ];
  ctx.beginPath();
  points.forEach(([px, py], i) => (i ? ctx.lineTo(px + PAD, py + PAD) : ctx.moveTo(px + PAD, py + PAD)));
  ctx.closePath();
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetX = 5;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = paper;
  ctx.fill();
  ctx.restore();
  ctx.clip();

  // Some cuttings keep a ruled border or the print screen of their old page.
  const trim = rand();
  if (trim < 0.18) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.strokeRect(PAD + 14, PAD + 14, wide - 28, tall - 28);
  } else if (trim < 0.34) {
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.14;
    for (let y = PAD; y < PAD + tall; y += 13) {
      for (let x = PAD + ((y / 13) % 2) * 6; x < PAD + wide; x += 13) ctx.fillRect(x, y, 5, 5);
    }
    ctx.globalAlpha = 1;
  }

  ctx.font = font;
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.translate(PAD + wide / 2, PAD + tall / 2);
  ctx.scale(fit, fit);
  const baseline = punctuation ? EM * 0.36 : (ascent - descent) / 2;
  ctx.fillText(letter, 0, baseline);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Newsprint speckle and worn ink.
  for (let i = 0; i < 700; i += 1) {
    ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.2)';
    ctx.fillRect(PAD + rand() * wide, PAD + rand() * tall, 1.6, 1.6);
  }
  // Cut-paper bevel: light caught on the top edge, shade along the base.
  const bevel = ctx.createLinearGradient(0, PAD, 0, PAD + tall);
  bevel.addColorStop(0, 'rgba(255,255,255,0.13)');
  bevel.addColorStop(0.35, 'rgba(255,255,255,0)');
  bevel.addColorStop(1, 'rgba(0,0,0,0.10)');
  ctx.fillStyle = bevel;
  ctx.fillRect(PAD - 4, PAD - 4, wide + 8, tall + 8);
  return { canvas, width: wide, height: tall };
}

function scrapFor(ctx: CanvasRenderingContext2D, glyph: string, seed: number, mono: boolean, mix: boolean): Scrap | null {
  // Widths change as each web font arrives, which re-cuts the letter.
  // The second random draw in makeScrap picks the face.
  const face = FACES[Math.floor(hashNoise(seed * 13.7 + 2 * 7.31) * FACES.length)]!;
  ctx.font = `${face[1]} ${EM}px "${face[0]}", serif`;
  const key = [glyph, seed, mono, mix, ctx.measureText(glyph).width].join('|');
  let scrap = scraps.get(key);
  if (scrap === undefined) {
    if (scraps.size > 260) scraps.clear();
    scrap = makeScrap(glyph, seed, mono, mix);
    scraps.set(key, scrap);
  }
  return scrap;
}

const sheets = new Map<string, HTMLCanvasElement>();

/** Creased, speckled backing paper, built once per frame size. */
function backing(width: number, height: number, light: boolean): HTMLCanvasElement {
  const key = `${width}x${height}:${light}`;
  let sheet = sheets.get(key);
  if (sheet) return sheet;
  sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  const ctx = sheet.getContext('2d');
  if (ctx) {
    const unit = Math.min(width, height);
    ctx.fillStyle = light ? '#ecebe7' : '#111111';
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 26; i += 1) {
      const x = hashNoise(i * 5) * width;
      const y = hashNoise(i * 5 + 1) * height;
      const r = unit * (0.1 + hashNoise(i * 5 + 2) * 0.3);
      const fold = ctx.createRadialGradient(x, y, 0, x, y, r);
      const tone = i % 2 ? '255,255,255' : light ? '110,105,95' : '0,0,0';
      fold.addColorStop(0, `rgba(${tone},${light ? 0.1 : 0.07})`);
      fold.addColorStop(1, `rgba(${tone},0)`);
      ctx.fillStyle = fold;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 2600; i += 1) {
      ctx.fillStyle = light ? 'rgba(40,40,40,0.2)' : 'rgba(255,255,255,0.16)';
      const s = hashNoise(i + 0.3) < 0.02 ? unit * 0.004 : unit * 0.0012;
      ctx.fillRect(hashNoise(i) * width, hashNoise(i + 711) * height, s, s);
    }
  }
  if (sheets.size > 3) sheets.clear();
  sheets.set(key, sheet);
  return sheet;
}

export const RANSOM_NOTE_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'ransom-note',
  name: 'Ransom Note',
  description: 'Every letter cut from a different magazine and slapped down crooked.',
  category: 'Typography',
  fontStack: STACK,
  previewCycle: 4,
  controls: [
    { key: 'inks', label: 'Cuttings', type: 'select', default: 'colour', options: [{ value: 'colour', label: 'Full colour' }, { value: 'mono', label: 'Black and white' }] },
    { key: 'stage', label: 'Stage', type: 'select', default: 'black', options: [{ value: 'black', label: 'Black paper' }, { value: 'white', label: 'White paper' }, { value: 'none', label: 'Over background' }] },
    { key: 'letters', label: 'Letters', type: 'select', default: 'mixed', options: [{ value: 'mixed', label: 'Mixed case' }, { value: 'upper', label: 'All caps' }] },
    { key: 'mess', label: 'Crookedness', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.5, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'jitter', label: 'Stop-motion jitter', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.25, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'shuffle', label: 'Shuffle cuttings', type: 'slider', min: 1, max: 40, step: 1, default: 7, format: (v: number) => `#${v}` },
  ],
  defaultConfig: { inks: 'colour', stage: 'black', letters: 'mixed', mess: 0.5, jitter: 0.25, shuffle: 7 },
  draw(frame: LyricFrame) {
    const { ctx, width, height, audio, time, reduceMotion, typography } = frame;
    ensureStackLoaded(STACK);
    const stage = readString(frame.config, 'stage', 'black');
    if (stage !== 'none') {
      ctx.fillStyle = stage === 'white' ? '#ecebe7' : '#111111';
      ctx.fillRect(0, 0, width, height);
      if (typeof document !== 'undefined') ctx.drawImage(backing(width, height, stage === 'white'), 0, 0);
    }
    const prepared = prepareLine(frame, { sizeMultiplier: 2.2 });
    if (!prepared.visible || typeof document === 'undefined') return;

    const mono = readString(frame.config, 'inks', 'colour') === 'mono';
    const mix = readString(frame.config, 'letters', 'mixed') === 'mixed';
    const mess = readNumber(frame.config, 'mess', 0.5);
    const jitter = reduceMotion ? 0 : readNumber(frame.config, 'jitter', 0.25);
    const shuffle = readNumber(frame.config, 'shuffle', 7);

    let n = 0;
    const words = prepared.text.split(/\s+/).filter(Boolean).map((word) => {
      const pieces = Array.from(word).flatMap((glyph) => {
        const index = n;
        n += 1;
        const seed = shuffle * 1009 + glyph.codePointAt(0)! * 31 + index;
        const scrap = scrapFor(ctx, glyph, seed, mono, mix);
        return scrap ? [{ scrap, index, seed }] : [];
      });
      return { pieces, width: pieces.reduce((sum, p) => sum + p.scrap.width + EM * 0.04, -EM * 0.04) };
    });
    if (!words.length) return;

    // Cuttings are wider than type, so words are wrapped by their paper widths.
    const space = EM * 0.45;
    const rowEm = EM * 1.26;
    const boxW = width * 0.86;
    let scale = Math.min(prepared.layout.sizePx / EM, ...words.map((w) => boxW / w.width));
    let rows: (typeof words)[] = [];
    for (let attempt = 0; attempt < 30; attempt += 1) {
      rows = [[]];
      let used = 0;
      for (const word of words) {
        const row = rows[rows.length - 1]!;
        const next = used + (row.length ? space : 0) + word.width;
        if (row.length && next * scale > boxW) {
          rows.push([word]);
          used = word.width;
        } else {
          row.push(word);
          used = next;
        }
      }
      if (rows.length * rowEm * scale <= height * 0.82) break;
      scale *= 0.92;
    }

    const top = prepared.anchor - (rows.length * rowEm * scale) / 2;
    const x = alignmentX(typography.align, width);
    const stagger = Math.min(0.06, (prepared.lineDuration * 0.45) / Math.max(1, n));
    // Jitter steps at 8 fps, like paper animated by hand.
    const tick = Math.floor(time * 8);

    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, prepared.remaining / 0.15));
    rows.forEach((row, r) => {
      const full = (row.reduce((sum, w) => sum + w.width + space, -space)) * scale;
      let cursor = typography.align === 'center' ? x - full / 2 : typography.align === 'right' ? x - full : x;
      const middle = top + rowEm * scale * (r + 0.5);
      for (const word of row) {
        for (const { scrap, index, seed } of word.pieces) {
          const centre = cursor + (scrap.width * scale) / 2;
          cursor += (scrap.width + EM * 0.04) * scale;
          const local = prepared.elapsed - index * stagger;
          if (!reduceMotion && local <= 0) continue;
          // Slapped on: arrives large and lands flat.
          const landing = reduceMotion ? 0 : Math.max(0, 1 - local / 0.14);
          const shake = (salt: number) => (hashNoise(seed + tick * 17 + salt) - 0.5) * jitter;
          const size = scale * (1 + landing * 0.45 + audio.beat * 0.05);
          ctx.save();
          ctx.translate(
            centre + shake(1) * EM * scale * 0.08,
            middle + (hashNoise(seed + 3) - 0.5) * mess * EM * scale * 0.24 + shake(2) * EM * scale * 0.08,
          );
          ctx.rotate((hashNoise(seed + 5) - 0.5) * mess * 0.36 + shake(3) * 0.1 + landing * (hashNoise(seed + 8) - 0.5) * 0.6);
          ctx.scale(size, size);
          ctx.drawImage(scrap.canvas, -scrap.width / 2 - PAD, -scrap.height / 2 - PAD);
          ctx.restore();
        }
        cursor += (space - EM * 0.04) * scale;
      }
    });
    ctx.restore();
  },
};
