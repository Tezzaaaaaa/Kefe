/**
 * Typewriter Fill: the line sits unlit on an amber LED panel and is filled in
 * character by character behind a block cursor, with each new strike running
 * white-hot before it settles. Follows word timing when the lyrics carry it,
 * types briskly and then holds when they do not.
 */
import type { LyricFrame, LyricRenderer, LyricView } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { applyCasing, fontSpec } from '@/engine/text';
import { softVignette } from '../premiumFinish';

const STACK = '"Big Shoulders Display", Impact, "Arial Narrow", sans-serif';
const WEIGHT = 900;
/** Cap height of the face, in ems; rows are stacked on it. */
const CAP = 0.8;
/** Seconds a fresh character takes to cool from white to the type colour. */
const COOL = 0.22;

const unit = (v: number) => Math.max(0, Math.min(1, v));

/* ---------------------------------------------------------------------- timing */

/**
 * The moment, in seconds from the start of the line, that each character of
 * each word is struck.
 */
export function strikeTimes(line: LyricView, words: string[], speed: number): number[][] {
  const duration = Math.max(0.3, (line.endMs - line.startMs) / 1000);
  const total = Math.max(1, words.reduce((sum, word) => sum + Array.from(word).length, 0));
  // About sixteen keys a second, never using more than 60% of the line.
  const span = Math.min(duration * 0.6, total * 0.062) / Math.max(0.1, speed);
  let typed = 0;
  const steady = words.map((word) => Array.from(word).map(() => (typed++ / total) * span));

  const elapsed = line.wordElapsedMs;
  const progress = line.wordProgress;
  if (!elapsed || !progress || elapsed.length !== words.length || progress.length !== words.length) return steady;
  // Word-timed lyrics: recover when each word began, then type it quickly.
  const now = line.progress * duration;
  return words.map((word, i) => {
    const length = Array.from(word).length;
    const begun = progress[i]! > 0 ? now - elapsed[i]! / 1000 : Number.POSITIVE_INFINITY;
    return Array.from(word).map((_, k) => begun + k * Math.min(0.05, 0.3 / length));
  });
}

/* ---------------------------------------------------------------------- layout */

interface Row { words: number[]; size: number; squeeze: number; width: number; }

/** Break into rows so the type fills the panel without being pulled out of shape. */
function setRows(g: CanvasRenderingContext2D, words: string[], boxW: number, boxH: number, gap: number): Row[] {
  g.font = fontSpec(100, WEIGHT, STACK);
  let best: { rows: Row[]; cover: number } | null = null;
  for (let count = 1; count <= Math.min(5, words.length); count += 1) {
    const groups: number[][] = [];
    let next = 0;
    for (let left = count; left > 0; left -= 1) {
      const target = words.slice(next).join(' ').length / left;
      const group = [next++];
      const text = () => group.map((i) => words[i]).join(' ').length;
      while (next <= words.length - left && (left === 1 || Math.abs(text() + words[next]!.length + 1 - target) <= Math.abs(text() - target))) group.push(next++);
      groups.push(group);
    }
    const rows: Row[] = groups.map((group) => {
      const natural = Math.max(1, g.measureText(group.map((i) => words[i]).join(' ')).width);
      const size = Math.min((boxW / natural) * 100, boxH * 0.72);
      return { words: group, size, squeeze: 1, width: (natural / 100) * size };
    });
    const height = rows.reduce((sum, r) => sum + r.size * CAP, 0) + gap * (rows.length - 1);
    const fit = Math.min(1, boxH / height);
    for (const row of rows) {
      row.size *= fit;
      row.width *= fit;
      row.squeeze = Math.min(1.16, boxW / row.width);
      row.width *= row.squeeze;
    }
    const cover = rows.reduce((sum, r) => sum + r.width * r.size * CAP, 0);
    if (!best || cover > best.cover) best = { rows, cover };
  }
  return best?.rows ?? [];
}

/* ------------------------------------------------------------------ LED panel */

function surface(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, w); canvas.height = Math.max(1, h);
  return canvas;
}

function sized(canvas: HTMLCanvasElement, w: number, h: number): void {
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
}

let cells: HTMLCanvasElement | null = null;
let panel: HTMLCanvasElement | null = null;
const masks = new Map<number, HTMLCanvasElement>();

/** One LED cell's surround: everything outside the rounded emitter is removed. */
function maskTile(cell: number): HTMLCanvasElement {
  let tile = masks.get(cell);
  if (tile) return tile;
  tile = surface(cell, cell);
  const g = tile.getContext('2d');
  if (g) {
    const gap = Math.max(1, Math.round(cell * 0.16));
    const side = cell - gap;
    g.fillStyle = '#000';
    g.beginPath();
    g.rect(0, 0, cell, cell);
    const r = side * 0.28;
    g.moveTo(r, 0);
    g.arcTo(side, 0, side, side, r); g.arcTo(side, side, 0, side, r);
    g.arcTo(0, side, 0, 0, r); g.arcTo(0, 0, side, 0, r);
    g.closePath();
    g.fill('evenodd');
  }
  masks.set(cell, tile);
  return tile;
}

function mix(hex: string, amount: number): string {
  const value = /^#([0-9a-f]{6})$/i.exec(hex)?.[1];
  if (!value) return hex;
  const channels = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
  const [r, g, b] = channels.map((c) => Math.round(c + (255 - c) * amount));
  return `rgb(${r},${g},${b})`;
}

function draw(frame: LyricFrame): void {
  const { ctx, width, height, line, time, typography, config, reduceMotion } = frame;
  const colour = readString(config, 'colour', '#ff6a00');
  const backdrop = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.hypot(width, height) * 0.55);
  backdrop.addColorStop(0, '#1e1006');
  backdrop.addColorStop(1, '#030201');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, width, height);

  const words = applyCasing(line.text, typography.casing).split(/\s+/).filter(Boolean);
  if (line.upcoming || !words.length || typeof document === 'undefined') return;
  const elapsed = time - line.startMs / 1000;
  const alpha = unit(elapsed / 0.08 + 0.2) * unit((line.endMs / 1000 - time) / 0.18);
  if (alpha <= 0) return;

  const w = Math.round(width); const h = Math.round(height);
  const unitPx = Math.min(width, height);
  // Cells scale with the frame so thumbnails match the export.
  const cell = Math.max(2, Math.round((readNumber(config, 'pixelSize', 7) * unitPx) / 1080));
  const columns = Math.ceil(w / cell); const lines = Math.ceil(h / cell);
  cells ??= surface(columns, lines);
  panel ??= surface(w, h);
  sized(cells, columns, lines);
  sized(panel, w, h);
  const small = cells.getContext('2d');
  const big = panel.getContext('2d');
  if (!small || !big) return;

  const padding = Math.max(0, Math.min(0.18, readNumber(config, 'padding', 0.07)));
  const boxW = width * (1 - padding * 2);
  const boxH = height * (1 - padding * 2);
  const gap = height * Math.max(0, Math.min(0.12, readNumber(config, 'gap', 0.035)));
  const rows = setRows(small, words, boxW, boxH, gap);
  const times = strikeTimes(line, words, readNumber(config, 'speed', 1));
  const typedAt = reduceMotion ? Number.POSITIVE_INFINITY : elapsed;

  small.setTransform(1, 0, 0, 1, 0, 0);
  small.clearRect(0, 0, columns, lines);
  small.setTransform(1 / cell, 0, 0, 1 / cell, 0, 0);
  small.textAlign = 'left';
  small.textBaseline = 'alphabetic';

  const stackH = rows.reduce((sum, r) => sum + r.size * CAP, 0) + gap * (rows.length - 1);
  let y = (height - stackH) / 2;
  let cursor: { x: number; base: number; size: number; squeeze: number } | null = null;
  let lastStrike = Number.NEGATIVE_INFINITY;

  for (const row of rows) {
    const base = y + row.size * CAP;
    const x = (width - row.width) / 2;
    cursor ??= { x, base, size: row.size, squeeze: row.squeeze };
    small.save();
    small.translate(x, base);
    small.scale(row.squeeze, 1);
    small.font = fontSpec(row.size, WEIGHT, STACK);
    let before = '';
    for (const index of row.words) {
      const chars = Array.from(words[index]!);
      chars.forEach((char, k) => {
        const at = times[index]![k]!;
        const left = small.measureText(before).width;
        before += char;
        const age = typedAt - at;
        if (age < 0) {
          // Unlit: the shape of what is still to come.
          small.globalAlpha = 0.17;
          small.fillStyle = colour;
        } else {
          small.globalAlpha = 1;
          small.fillStyle = mix(colour, unit(1 - age / COOL) * 0.85);
          if (at >= lastStrike) {
            lastStrike = at;
            cursor = { x: x + small.measureText(before).width * row.squeeze, base, size: row.size, squeeze: row.squeeze };
          }
        }
        small.fillText(char, left, 0);
      });
      before += ' ';
    }
    small.restore();
    y += row.size * CAP + gap;
  }

  const idle = typedAt - lastStrike > 0.25;
  if (cursor && readBoolean(config, 'cursor', true) && !reduceMotion && (!idle || time % 0.9 < 0.5)) {
    const blockW = cursor.size * 0.34 * cursor.squeeze;
    small.globalAlpha = 0.72;
    small.fillStyle = mix(colour, 0.45);
    small.fillRect(Math.min(cursor.x + cursor.size * 0.035, width - blockW), cursor.base - cursor.size * CAP, blockW, cursor.size * CAP);
  }

  // Blow the cells up with hard edges, then cut the LED grid into them.
  big.setTransform(1, 0, 0, 1, 0, 0);
  big.globalCompositeOperation = 'source-over';
  big.clearRect(0, 0, w, h);
  big.imageSmoothingEnabled = false;
  big.drawImage(cells, 0, 0, columns * cell, lines * cell);
  if (cell >= 3) {
    const grid = big.createPattern(maskTile(cell), 'repeat');
    if (grid) {
      big.globalCompositeOperation = 'destination-out';
      big.fillStyle = grid;
      big.fillRect(0, 0, w, h);
      big.globalCompositeOperation = 'source-over';
    }
  }

  const bloom = Math.max(0, readNumber(config, 'bloom', 0.8));
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(panel, 0, 0, width, height);
  if (bloom > 0.001) {
    const base = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'screen';
    // A tight halo on the emitters and a wide spill across the glass.
    for (const [radius, strength] of [[0.008, 0.6], [0.045, 0.45]] as const) {
      ctx.filter = `blur(${Math.max(1, unitPx * radius).toFixed(1)}px)`;
      ctx.globalAlpha = base * Math.min(1, strength * bloom);
      ctx.drawImage(panel, 0, 0, width, height);
    }
  }
  ctx.restore();
  // Glass finish over the panel: edge falloff and a faint diagonal sheen.
  softVignette(ctx, width, height, 0.38);
  const sheen = ctx.createLinearGradient(0, 0, width, height);
  sheen.addColorStop(0, 'rgba(255,190,120,0.05)');
  sheen.addColorStop(0.45, 'rgba(255,190,120,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.10)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);
}

export const typewriterFill: LyricRenderer = {
  kind: 'lyric',
  id: 'typewriter-fill',
  name: 'Typewriter Fill',
  description: 'Big condensed type on an amber LED panel: unlit letters fill in keystroke by keystroke, white-hot, behind a block cursor with a soft bloom.',
  category: 'Typography',
  fontStack: STACK,
  previewCycle: 6,
  controls: [
    { key: 'speed', label: 'Typing speed', type: 'slider', min: 0.35, max: 2.5, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'padding', label: 'Frame padding', type: 'slider', min: 0, max: 0.18, step: 0.005, default: 0.07, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'gap', label: 'Line gap', type: 'slider', min: 0, max: 0.12, step: 0.005, default: 0.035, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'bloom', label: 'Bloom', type: 'slider', min: 0, max: 1.5, step: 0.05, default: 0.8, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'pixelSize', label: 'Pixel size', type: 'slider', min: 2, max: 24, step: 1, default: 7, format: (v: number) => `${Math.round(v)} px` },
    { key: 'colour', label: 'Type colour', type: 'color', default: '#ff6a00' },
    { key: 'cursor', label: 'Block cursor', type: 'switch', default: true },
  ],
  defaultConfig: { speed: 1, padding: 0.07, gap: 0.035, bloom: 0.8, pixelSize: 7, colour: '#ff6a00', cursor: true },
  draw,
};
