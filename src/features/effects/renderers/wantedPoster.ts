/**
 * Film Grain's poster scene: a letterpress western bill on aged parchment,
 * nailed to planks. Spurred wood type in black and oxblood, star and arrow
 * rules, worn ink and bullet holes. Deterministic so preview and export match.
 */
import type { LyricFrame } from '@/engine/contracts';
import { fontSpec } from '@/engine/text';
import { easeOutCubic, hashNoise } from '../shared';

type C = CanvasRenderingContext2D;

const FACE = "'Sancreek', 'Rye', serif";
const BLACK = '#17100a';
const RED = '#5c130f';
const JOINERS = new Set(['AND', '&', 'OR', 'BUT']);

const unit = (v: number) => Math.max(0, Math.min(1, v));

function surface(w: number, h: number): [HTMLCanvasElement, C | null] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w)); canvas.height = Math.max(1, Math.round(h));
  return [canvas, canvas.getContext('2d')];
}

/* ------------------------------------------------------------- planks + paper */

interface Sheet { x: number; y: number; w: number; h: number; }

const sheetFor = (width: number, height: number): Sheet => {
  const m = Math.min(width, height) * 0.035;
  return { x: m, y: m, w: width - m * 2, h: height - m * 2 };
};

function planks(g: C, width: number, height: number): void {
  g.fillStyle = '#2a190d';
  g.fillRect(0, 0, width, height);
  const board = Math.min(width, height) / 7;
  for (let row = 0; row * board < height; row += 1) {
    const y = row * board;
    g.fillStyle = `rgba(${90 + hashNoise(row) * 40},${55 + hashNoise(row + 3) * 20},30,0.35)`;
    g.fillRect(0, y, width, board);
    for (let i = 0; i < 26; i += 1) {
      g.fillStyle = `rgba(8,4,1,${0.15 + hashNoise(row * 31 + i) * 0.35})`;
      g.fillRect(hashNoise(row * 7 + i * 1.3) * width - width * 0.2, y + hashNoise(row * 11 + i * 2.1) * board, width * (0.08 + hashNoise(i + row) * 0.4), Math.max(1, board * 0.012));
    }
    g.fillStyle = '#0a0503';
    g.fillRect(0, y, width, board * 0.035);
  }
}

/** Ragged, nicked outline of the bill. */
function tornPath(g: C, sheet: Sheet): void {
  const { x, y, w, h } = sheet;
  const rough = Math.min(w, h) * 0.008;
  const corners: Array<[number, number]> = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
  g.beginPath();
  g.moveTo(x, y);
  for (let side = 0; side < 4; side += 1) {
    const [ax, ay] = corners[side]!; const [bx, by] = corners[side + 1]!;
    const steps = 60;
    for (let i = 1; i <= steps; i += 1) {
      const n = side * 101 + i;
      const tear = hashNoise(n * 2.3) > 0.93 ? rough * 3 : rough;
      const depth = i === steps ? rough : hashNoise(n) * tear;
      const nx = side === 1 ? -1 : side === 3 ? 1 : 0;
      const ny = side === 0 ? 1 : side === 2 ? -1 : 0;
      g.lineTo(ax + ((bx - ax) * i) / steps + nx * depth, ay + ((by - ay) * i) / steps + ny * depth);
    }
  }
  g.closePath();
}

function bulletHole(g: C, x: number, y: number, r: number, seed: number): void {
  const scorch = g.createRadialGradient(x, y, r * 0.6, x, y, r * 2.6);
  scorch.addColorStop(0, 'rgba(45,22,6,0.85)');
  scorch.addColorStop(1, 'rgba(45,22,6,0)');
  g.fillStyle = scorch;
  g.beginPath(); g.arc(x, y, r * 2.6, 0, Math.PI * 2); g.fill();
  for (const [scale, colour] of [[1.35, '#d9bd8a'], [1, '#0b0502']] as const) {
    g.fillStyle = colour;
    g.beginPath();
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      const d = r * scale * (0.75 + hashNoise(seed + i * 1.9) * 0.45);
      g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    g.closePath(); g.fill();
  }
}

let plate: HTMLCanvasElement | null = null;
let plateKey = '';

function paperPlate(width: number, height: number): HTMLCanvasElement | null {
  const key = `${Math.round(width)}x${Math.round(height)}`;
  if (plate && plateKey === key) return plate;
  const [canvas, g] = surface(width, height);
  if (!g) return null;
  const sheet = sheetFor(width, height);
  const u = Math.min(width, height);
  planks(g, width, height);

  g.save();
  g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = u * 0.04; g.shadowOffsetY = u * 0.012;
  tornPath(g, sheet);
  g.fillStyle = '#c9a56c';
  g.fill();
  g.restore();

  g.save();
  tornPath(g, sheet);
  g.clip();
  const glow = g.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.hypot(width, height) * 0.58);
  glow.addColorStop(0, '#e6cc98');
  glow.addColorStop(0.55, '#cfab71');
  glow.addColorStop(0.85, '#a87b43');
  glow.addColorStop(1, '#6e4520');
  g.fillStyle = glow;
  g.fillRect(0, 0, width, height);
  // Tea stains and foxing.
  for (let i = 0; i < 46; i += 1) {
    const x = hashNoise(i * 3.7) * width; const y = hashNoise(i * 5.9) * height;
    const r = u * (0.02 + hashNoise(i * 2.3) ** 2 * 0.16);
    const stain = g.createRadialGradient(x, y, 0, x, y, r);
    stain.addColorStop(0, `rgba(105,62,22,${0.04 + hashNoise(i) * 0.13})`);
    stain.addColorStop(1, 'rgba(105,62,22,0)');
    g.fillStyle = stain;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Paper fibre.
  const specks = Math.round((width * height) / 260);
  for (let i = 0; i < specks; i += 1) {
    g.fillStyle = hashNoise(i * 1.3) > 0.45 ? 'rgba(70,40,14,0.22)' : 'rgba(255,240,205,0.25)';
    const s = u * (0.0008 + hashNoise(i * 7.1) ** 3 * 0.004);
    g.fillRect(hashNoise(i * 2.7) * width, hashNoise(i * 4.9) * height, s, s);
  }
  g.strokeStyle = 'rgba(60,32,8,0.5)';
  g.lineWidth = u * 0.018;
  tornPath(g, sheet);
  g.stroke();
  g.restore();

  bulletHole(g, sheet.x + sheet.w * 0.055, sheet.y + sheet.h * 0.37, u * 0.017, 3);
  bulletHole(g, sheet.x + sheet.w * 0.945, sheet.y + sheet.h * 0.2, u * 0.019, 19);
  bulletHole(g, sheet.x + sheet.w * 0.93, sheet.y + sheet.h * 0.86, u * 0.013, 41);

  plate = canvas; plateKey = key;
  return canvas;
}

/* ------------------------------------------------------------------ lettering */

function star(g: C, x: number, y: number, r: number, colour: string): void {
  g.fillStyle = colour;
  g.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.4 : r;
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath(); g.fill();
}

/** A hairline that ends in an arrow point, running from `from` towards `to`. */
function arrowRule(g: C, from: number, to: number, y: number, t: number): void {
  const dir = Math.sign(to - from) || 1;
  g.fillStyle = BLACK;
  g.fillRect(Math.min(from, to - dir * t * 7), y - t / 2, Math.abs(to - from) - t * 7, t);
  g.fillRect(Math.min(from, to - dir * t * 14), y + t * 1.4, Math.abs(to - from) - t * 14, t * 0.45);
  g.beginPath();
  g.moveTo(to, y);
  g.lineTo(to - dir * t * 6, y - t * 2.4);
  g.lineTo(to - dir * t * 10, y);
  g.lineTo(to - dir * t * 6, y + t * 2.4);
  g.closePath(); g.fill();
  g.beginPath(); g.arc(to - dir * t * 12, y, t * 1.1, 0, Math.PI * 2); g.fill();
}

interface Row { text: string; joiner: boolean; }

/** Split a lyric into big poster lines, with "and"/"or"/"but" set small between them. */
export function posterRows(text: string, perLine: number): Row[] {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  const join = words.findIndex((w, i) => i > 0 && i < words.length - 1 && JOINERS.has(w));
  const balance = (part: string[]): Row[] => {
    if (!part.length) return [];
    const total = part.join(' ').length;
    const count = Math.min(part.length, Math.max(1, Math.ceil(total / perLine)));
    const rows: Row[] = [];
    let rest = part;
    for (let left = count; left > 1; left -= 1) {
      const target = rest.join(' ').length / left;
      let take = 1;
      while (take < rest.length - left + 1 && Math.abs(rest.slice(0, take + 1).join(' ').length - target) <= Math.abs(rest.slice(0, take).join(' ').length - target)) take += 1;
      rows.push({ text: rest.slice(0, take).join(' '), joiner: false });
      rest = rest.slice(take);
    }
    rows.push({ text: rest.join(' '), joiner: false });
    return rows;
  };
  if (join < 0) return balance(words);
  return [...balance(words.slice(0, join)), { text: words[join]!, joiner: true }, ...balance(words.slice(join + 1))];
}

let ink: HTMLCanvasElement | null = null;

function lettering(frame: LyricFrame): void {
  const { ctx, width, height, line, time } = frame;
  const alpha = easeOutCubic((time - line.startMs / 1000) / 0.3) * unit((line.endMs / 1000 - time) / 0.3);
  if (alpha <= 0) return;
  const sheet = sheetFor(width, height);
  const u = Math.min(width, height);
  const portrait = height > width;
  if (!ink) ink = document.createElement('canvas');
  if (ink.width !== Math.round(width) || ink.height !== Math.round(height)) {
    ink.width = Math.round(width); ink.height = Math.round(height);
  }
  const g = ink.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, width, height);

  const rows = posterRows(line.text, portrait ? 9 : 13);
  const measureAt = 100;
  g.font = fontSpec(measureAt, 400, FACE);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const boxW = sheet.w * 0.76;
  const boxH = sheet.h * 0.74;
  const maxSize = boxH * 0.46;
  // Each big line is set to the measure, as a job printer would lock it up.
  const set = rows.map((row) => {
    const m = g.measureText(row.text).width || 1;
    const size = row.joiner ? 0 : Math.min(maxSize, (boxW / m) * measureAt);
    return { ...row, size, measure: m };
  });
  const smallest = Math.min(...set.filter((r) => !r.joiner).map((r) => r.size), maxSize);
  for (const row of set) if (row.joiner) row.size = smallest * 0.38;
  const natural = set.reduce((sum, r) => sum + r.size * 0.96, 0);
  const fit = Math.min(1, boxH / Math.max(1, natural));
  // Let the type stand taller than its natural cut when there is spare depth.
  const stretch = Math.min(1.3, boxH / Math.max(1, natural * fit));
  const stackH = natural * fit * stretch;
  let y = height / 2 - stackH / 2;
  const redRow = set.filter((r) => !r.joiner).length > 1 ? 1 : -1;
  let big = 0;
  for (const row of set) {
    const size = row.size * fit;
    const slot = size * 0.96 * stretch;
    const drawn = (row.measure / measureAt) * size;
    const colour = !row.joiner && big === redRow ? RED : BLACK;
    g.save();
    g.translate(width / 2, y + slot * 0.86);
    g.scale(row.joiner ? 1 : Math.min(1.18, boxW / Math.max(1, drawn)), stretch);
    g.font = fontSpec(size, 400, FACE);
    g.fillStyle = colour;
    g.fillText(row.text, 0, 0);
    g.restore();
    if (row.joiner) {
      const gap = drawn / 2 + size * 0.45;
      const mid = y + slot * 0.52;
      const t = Math.max(1, u * 0.004);
      arrowRule(g, width / 2 - boxW / 2, width / 2 - gap, mid, t);
      arrowRule(g, width / 2 + boxW / 2, width / 2 + gap, mid, t);
    } else {
      if (big === redRow) {
        const half = Math.min(1.18 * drawn, boxW) / 2;
        const r = Math.min(size * 0.17, sheet.w * 0.035);
        const inset = Math.max(sheet.x + sheet.w * 0.065, width / 2 - half - r * 1.5);
        star(g, inset, y + slot * 0.52, r, RED);
        star(g, width - inset, y + slot * 0.52, r, RED);
      }
      big += 1;
    }
    y += slot;
  }

  // Masthead rule: star between two arrow points.
  const ruleY = Math.max(sheet.y + sheet.h * 0.065, height / 2 - stackH / 2 - u * 0.045);
  const t = Math.max(1, u * 0.004);
  arrowRule(g, width / 2 - boxW / 2, width / 2 - u * 0.05, ruleY, t);
  arrowRule(g, width / 2 + boxW / 2, width / 2 + u * 0.05, ruleY, t);
  star(g, width / 2, ruleY, u * 0.03, BLACK);
  const footY = Math.min(sheet.y + sheet.h * 0.935, height / 2 + stackH / 2 + u * 0.05);
  arrowRule(g, width / 2, width / 2 - boxW / 2, footY, t);
  arrowRule(g, width / 2, width / 2 + boxW / 2, footY, t);

  // Worn letterpress: flecks and scuffs where the ink never took.
  g.save();
  g.globalCompositeOperation = 'destination-out';
  const flecks = Math.round((boxW * stackH) / (u * u * 0.00022));
  for (let i = 0; i < Math.min(5200, flecks); i += 1) {
    const s = line.index * 131 + i;
    g.globalAlpha = 0.35 + hashNoise(s * 3.3) * 0.6;
    const r = u * (0.0005 + hashNoise(s * 5.1) ** 5 * 0.0048);
    const x = width / 2 - boxW / 2 + hashNoise(s * 1.7) * boxW;
    const y = height / 2 - stackH / 2 + hashNoise(s * 2.9) * stackH;
    g.beginPath();
    for (let k = 0; k < 5; k += 1) {
      const angle = (k / 5) * Math.PI * 2 + hashNoise(s) * 6;
      const reach = r * (0.5 + hashNoise(s + k * 7.3) * 1.5);
      g.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    }
    g.fill();
  }
  g.restore();

  ctx.save();
  ctx.globalAlpha *= alpha * 0.96;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(ink, 0, 0);
  ctx.restore();
}

export function drawWantedPoster(frame: LyricFrame): void {
  const { ctx, width, height, line } = frame;
  const paper = paperPlate(width, height);
  if (paper) ctx.drawImage(paper, 0, 0);
  if (!line.upcoming && line.text.trim()) lettering(frame);
}
