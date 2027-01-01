/**
 * Freehand: lyrics chalked onto a framed slate. The hand-authored stroke
 * alphabet is written letter by letter with a chalk stick following the tip,
 * dust falling from it, erased ghosting on the board and a wooden tray below.
 * Deterministic, so preview and export match.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { FH_GLYPHS, layoutFreehand, type FreehandLayout, type Point } from './lettering';
import { easeOutCubic, hashNoise } from '../shared';

type C = CanvasRenderingContext2D;

const unit = (v: number) => Math.max(0, Math.min(1, v));
const pct = (v: number) => `${Math.round(v * 100)}%`;

const BOARDS: Record<string, { light: string; dark: string }> = {
  slate: { light: '#333b3c', dark: '#14191a' },
  green: { light: '#2e5243', dark: '#112419' },
};

function surface(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w)); canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

/* ------------------------------------------------------------------- the text */

/** The stroke alphabet is unaccented capitals: fold to it, remembering macrons. */
export function chalkWords(text: string): Array<{ word: string; macrons: boolean[] }> {
  return text
    .replace(/[‘’ʻʼ`]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
    .toUpperCase()
    .split(/\s+/)
    .map((raw) => {
      let word = '';
      const macrons: boolean[] = [];
      for (const ch of Array.from(raw.normalize('NFC'))) {
        const parts = ch.normalize('NFD');
        const base = parts[0]!;
        if (!FH_GLYPHS[base]) continue;
        word += base;
        macrons.push(parts.includes('̄'));
      }
      return { word, macrons };
    })
    .filter((entry) => entry.word);
}

/** Pick the row break that lets the hand write largest. */
function fitRows(words: string[], boxW: number, boxH: number): { layout: FreehandLayout; scale: number } {
  let best: { layout: FreehandLayout; scale: number } | null = null;
  for (let count = 1; count <= Math.min(6, words.length); count += 1) {
    const rows: string[] = [];
    let rest = words;
    for (let left = count; left > 1; left -= 1) {
      const target = rest.join(' ').length / left;
      let take = 1;
      while (take < rest.length - left + 1 && Math.abs(rest.slice(0, take + 1).join(' ').length - target) <= Math.abs(rest.slice(0, take).join(' ').length - target)) take += 1;
      rows.push(rest.slice(0, take).join(' '));
      rest = rest.slice(take);
    }
    rows.push(rest.join(' '));
    const layout = layoutFreehand(rows);
    // Centre each row on the block.
    let index = 0;
    for (const row of rows) {
      const length = Array.from(row.replace(/ /g, '')).length;
      const letters = layout.items.slice(index, index + length);
      index += length;
      const last = letters[letters.length - 1];
      if (!last) continue;
      const shift = (layout.width - (last.x + last.w)) / 2;
      for (const letter of letters) letter.x += shift;
    }
    const scale = Math.min(boxW / layout.width, boxH / layout.height);
    if (!best || scale > best.scale) best = { layout, scale };
  }
  return best!;
}

/* ------------------------------------------------------------------ the board */

interface Room { x: number; y: number; w: number; h: number; frame: number; tray: number; }

function room(width: number, height: number, framed: boolean): Room {
  const u = Math.min(width, height);
  const frame = framed ? u * 0.042 : 0;
  const tray = framed ? u * 0.05 : 0;
  return { x: frame, y: frame, w: width - frame * 2, h: height - frame * 2 - tray, frame, tray };
}

let smudgePlate: HTMLCanvasElement | null = null;
let smudgeKey = '';

/** Transparent layer of wiped-off chalk: swipes, haze and powder. */
function smudges(width: number, height: number): HTMLCanvasElement {
  const key = `${Math.round(width)}x${Math.round(height)}`;
  if (smudgePlate && smudgeKey === key) return smudgePlate;
  const canvas = surface(width, height);
  const g = canvas.getContext('2d');
  if (g) {
    const u = Math.min(width, height);
    for (let i = 0; i < 26; i += 1) {
      const x = hashNoise(i * 3.1) * width; const y = hashNoise(i * 4.7) * height;
      const r = u * (0.1 + hashNoise(i * 2.2) * 0.28);
      g.save();
      g.translate(x, y); g.rotate(-0.35 + hashNoise(i) * 0.7); g.scale(1.9, 0.5);
      const haze = g.createRadialGradient(0, 0, 0, 0, 0, r);
      haze.addColorStop(0, `rgba(215,225,220,${0.025 + hashNoise(i * 8.8) * 0.05})`);
      haze.addColorStop(1, 'rgba(215,225,220,0)');
      g.fillStyle = haze;
      g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
    }
    // Duster streaks.
    g.lineCap = 'round';
    for (let i = 0; i < 520; i += 1) {
      const cluster = Math.floor(i / 40);
      const x = hashNoise(cluster * 9.3) * width + (hashNoise(i * 1.9) - 0.5) * u * 0.2;
      const y = hashNoise(cluster * 5.7) * height + (hashNoise(i * 2.3) - 0.5) * u * 0.12;
      g.strokeStyle = `rgba(225,232,228,${0.012 + hashNoise(i) * 0.035})`;
      g.lineWidth = u * (0.001 + hashNoise(i * 6.1) * 0.005);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + u * 0.08, y - u * 0.035, x + u * (0.1 + hashNoise(i * 3) * 0.14), y - u * 0.012);
      g.stroke();
    }
    const specks = Math.round((width * height) / 700);
    for (let i = 0; i < specks; i += 1) {
      g.fillStyle = `rgba(235,240,236,${0.04 + hashNoise(i * 2.1) * 0.16})`;
      const s = u * (0.0008 + hashNoise(i * 7.7) ** 4 * 0.003);
      g.fillRect(hashNoise(i * 1.37) * width, hashNoise(i * 2.91) * height, s, s);
    }
  }
  smudgePlate = canvas; smudgeKey = key;
  return canvas;
}

function woodBar(ctx: C, x: number, y: number, w: number, h: number, vertical: boolean, seed: number): void {
  const grad = vertical ? ctx.createLinearGradient(x, y, x + w, y) : ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#b07c47');
  grad.addColorStop(0.18, '#8a5a2e');
  grad.addColorStop(0.75, '#6a4120');
  grad.addColorStop(1, '#3d230f');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fill();
  const length = vertical ? h : w; const depth = vertical ? w : h;
  ctx.lineWidth = Math.max(1, depth * 0.025);
  for (let i = 0; i < 16; i += 1) {
    const at = depth * (0.08 + hashNoise(seed + i * 1.7) * 0.86);
    const from = hashNoise(seed + i * 3.3) * length * 0.7;
    const to = from + length * (0.1 + hashNoise(seed + i * 5.1) * 0.3);
    const drift = (hashNoise(seed + i) - 0.5) * depth * 0.18;
    ctx.strokeStyle = hashNoise(i + seed) > 0.4 ? 'rgba(45,22,6,0.35)' : 'rgba(255,214,160,0.16)';
    ctx.beginPath();
    if (vertical) { ctx.moveTo(x + at, y + from); ctx.quadraticCurveTo(x + at + drift, y + (from + to) / 2, x + at, y + Math.min(h, to)); }
    else { ctx.moveTo(x + from, y + at); ctx.quadraticCurveTo(x + (from + to) / 2, y + at + drift, x + Math.min(w, to), y + at); }
    ctx.stroke();
  }
}

function stick(ctx: C, x: number, y: number, length: number, thick: number, colour: string, angle: number): void {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(length * 0.55, thick * 0.65, length * 0.55, thick * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, -thick * 0.32); ctx.lineTo(thick * 0.25, -thick * 0.5); ctx.lineTo(length, -thick * 0.5);
  ctx.quadraticCurveTo(length + thick * 0.3, 0, length, thick * 0.5); ctx.lineTo(thick * 0.25, thick * 0.5); ctx.lineTo(0, thick * 0.22);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.rect(thick * 0.25, thick * 0.14, length - thick * 0.25, thick * 0.32); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath(); ctx.rect(thick * 0.25, -thick * 0.36, length - thick * 0.25, thick * 0.14); ctx.fill();
  ctx.restore();
}

function frameAndTray(ctx: C, width: number, height: number, space: Room, accent: string): void {
  const { frame, tray } = space;
  if (frame <= 0) return;
  ctx.save();
  // Shadow the frame casts into the board.
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = frame * 0.35;
  ctx.beginPath(); ctx.rect(space.x, space.y, space.w, space.h); ctx.stroke();
  woodBar(ctx, 0, 0, width, frame, false, 11);
  woodBar(ctx, 0, 0, frame, height, true, 23);
  woodBar(ctx, width - frame, 0, frame, height, true, 37);
  woodBar(ctx, 0, space.y + space.h, width, frame, false, 53);
  woodBar(ctx, 0, space.y + space.h + frame, width, tray, false, 71);
  const ledge = space.y + space.h + frame * 0.5;
  ctx.fillStyle = 'rgba(240,240,232,0.14)';
  for (let i = 0; i < 260; i += 1) {
    ctx.beginPath(); ctx.arc(hashNoise(i * 2.2) * width, ledge + hashNoise(i * 5.4) * frame * 0.35, frame * 0.02 + hashNoise(i) * frame * 0.05, 0, Math.PI * 2); ctx.fill();
  }
  const thick = frame * 0.42;
  stick(ctx, width * 0.12, ledge - thick * 0.2, thick * 4.4, thick, '#f1eee4', -0.01);
  stick(ctx, width * 0.12 + thick * 5.4, ledge - thick * 0.15, thick * 2.8, thick, accent, 0.03);
  stick(ctx, width * 0.12 + thick * 9.4, ledge - thick * 0.15, thick * 3.4, thick, '#e79a9a', -0.02);
  // Felt duster.
  const dw = frame * 3.1; const dh = frame * 0.5; const dx = width * 0.88 - dw; const dy = ledge - dh * 0.75;
  ctx.fillStyle = '#c89a62'; ctx.beginPath(); ctx.rect(dx, dy, dw, dh * 0.62); ctx.fill();
  ctx.fillStyle = '#2b2b2e'; ctx.beginPath(); ctx.rect(dx + dw * 0.02, dy + dh * 0.62, dw * 0.96, dh * 0.5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.rect(dx, dy, dw, dh * 0.12); ctx.fill();
  ctx.restore();
}

/* ---------------------------------------------------------------------- chalk */

let grainCanvas: HTMLCanvasElement | null = null;

/** Pits where chalk skips over the tooth of the slate. */
function toothTile(): HTMLCanvasElement {
  if (grainCanvas) return grainCanvas;
  const canvas = surface(256, 256);
  const g = canvas.getContext('2d');
  if (g) {
    for (let i = 0; i < 5200; i += 1) {
      g.fillStyle = `rgba(0,0,0,${0.35 + hashNoise(i * 3.9) * 0.65})`;
      const s = 0.7 + hashNoise(i * 7.3) ** 3 * 2.4;
      g.fillRect(hashNoise(i * 1.13) * 256, hashNoise(i * 2.71) * 256, s, s);
    }
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 1;
    for (let i = 0; i < 240; i += 1) {
      const x = hashNoise(i * 4.4) * 256; const y = hashNoise(i * 6.6) * 256; const l = 5 + hashNoise(i) * 16;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * 0.6, y - l * 0.8); g.stroke();
    }
  }
  grainCanvas = canvas;
  return canvas;
}

/** One hand-pulled chalk line: a soft body, ragged edges and loose powder. */
function chalkLine(g: C, points: Point[], width: number, colour: string, seed: number, powder: number): void {
  if (points.length < 2) return;
  g.strokeStyle = colour;
  g.fillStyle = colour;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const passes: Array<[number, number, number]> = [[1, 0.88, 0], [0.34, 0.7, 0.44], [0.3, 0.55, -0.46], [0.18, 0.9, 0.18]];
  passes.forEach(([weight, alpha, side], pass) => {
    g.globalAlpha = alpha;
    g.lineWidth = width * weight;
    g.beginPath();
    points.forEach(([x, y], i) => {
      const n = seed + i * 3.7 + pass * 19;
      const px = x + side * width * 0.7 + (hashNoise(n) - 0.5) * width * 0.28;
      const py = y + side * width * 0.5 + (hashNoise(n * 1.9) - 0.5) * width * 0.28;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    });
    g.stroke();
  });
  points.forEach(([x, y], i) => {
    for (let k = 0; k < 2; k += 1) {
      const n = seed + i * 13 + k * 101;
      if (hashNoise(n * 2.3) > powder) continue;
      g.globalAlpha = 0.18 + hashNoise(n * 4.1) * 0.5;
      const s = width * (0.04 + hashNoise(n * 5.9) ** 3 * 0.16);
      g.fillRect(x + (hashNoise(n) - 0.5) * width * 2.4, y + (hashNoise(n * 1.7) - 0.3) * width * 2.4, s, s);
    }
  });
  g.globalAlpha = 1;
}

/** Points along a curve or polyline, trimmed to `progress` of its length. */
function flourish(from: Point, control: Point, to: Point, progress: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= 40; i += 1) {
    const t = (i / 40) * progress;
    out.push([
      (1 - t) ** 2 * from[0] + 2 * (1 - t) * t * control[0] + t * t * to[0],
      (1 - t) ** 2 * from[1] + 2 * (1 - t) * t * control[1] + t * t * to[1],
    ]);
  }
  return out;
}

function starPoints(x: number, y: number, r: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= 5; i += 1) {
    const a = -Math.PI / 2 + i * ((Math.PI * 4) / 5);
    out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  return out.flatMap((p, i) => {
    const q = out[i + 1];
    if (!q) return [p];
    return [0, 0.25, 0.5, 0.75].map((t): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
  });
}

let chalkLayer: HTMLCanvasElement | null = null;

function write(frame: LyricFrame, space: Room, accent: string): void {
  const { ctx, width, height, line, time, typography, config } = frame;
  const words = chalkWords(line.text);
  if (!words.length) return;
  const alpha = easeOutCubic((time - line.startMs / 1000) / 0.15) * unit((line.endMs / 1000 - time) / 0.3);
  if (alpha <= 0) return;

  const u = Math.min(width, height);
  const boxW = space.w * 0.82;
  const boxH = space.h * 0.62;
  const fitted = fitRows(words.map((w) => w.word), boxW, boxH);
  const scale = Math.min(fitted.scale, u * 0.23);
  const layout = fitted.layout;
  const originX = space.x + (space.w - layout.width * scale) / 2;
  const originY = space.y + (space.h - layout.height * scale) / 2;

  const speed = readNumber(config, 'speed', 1);
  const wobble = readNumber(config, 'wobble', 1);
  const grain = readNumber(config, 'grain', 0.7);
  const dust = readNumber(config, 'dust', 0.6);
  const reveal = readBoolean(config, 'reveal', true) && !frame.reduceMotion;
  const duration = Math.max(0.6, (line.endMs - line.startMs) / 1000);
  const span = Math.max(0.35, (duration * 0.72) / Math.max(0.25, speed));
  const elapsed = time - line.startMs / 1000;
  const clock = reveal ? (elapsed / span) * layout.end : layout.end;

  chalkLayer ??= surface(width, height);
  if (chalkLayer.width !== Math.round(width) || chalkLayer.height !== Math.round(height)) {
    chalkLayer.width = Math.round(width); chalkLayer.height = Math.round(height);
  }
  const g = chalkLayer.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, width, height);

  const ink = typography.color.toLowerCase() === '#ffffff' ? '#f4f2e9' : typography.color;
  const macrons = words.flatMap((w) => w.macrons);
  // The last word gets the coloured stick.
  const accentFrom = words.length > 1 ? layout.items.length - words[words.length - 1]!.word.length : layout.items.length;
  let tip: Point | null = null;

  layout.items.forEach((letter, index) => {
    const progress = unit((clock - letter.start) / Math.max(1, letter.dur));
    if (progress <= 0) return;
    const colour = index >= accentFrom ? accent : ink;
    const cos = Math.cos(letter.rot); const sin = Math.sin(letter.rot);
    const place = ([px, py]: Point): Point => {
      const lx = (px - letter.w / 2) * letter.sx;
      const ly = (py - 0.5) * letter.sy;
      return [
        originX + (letter.x + letter.w / 2 + lx * cos - ly * sin) * scale,
        originY + (letter.y + 0.5 + lx * sin + ly * cos) * scale,
      ];
    };
    let remaining = progress * letter.total;
    letter.strokes.forEach((stroke, s) => {
      if (remaining <= 0) return;
      const fraction = Math.min(1, remaining / stroke.len);
      remaining -= stroke.len;
      const count = Math.max(2, Math.ceil(fraction * (stroke.pts.length - 1)) + 1);
      const points = stroke.pts.slice(0, count).map((p, i): Point => {
        const [x, y] = place(p);
        return [
          x + (hashNoise(letter.seed + i * 7.1 + s) - 0.5) * wobble * scale * 0.012,
          y + (hashNoise(letter.seed + i * 11.3 + s) - 0.5) * wobble * scale * 0.012,
        ];
      });
      chalkLine(g, points, scale * stroke.w * 0.72, colour, letter.seed + s * 31, dust * 0.85);
      if (progress < 1) tip = points[points.length - 1]!;
    });
    if (macrons[index] && progress >= 1) {
      const bar = [0.18, 0.35, 0.5, 0.65, 0.82].map((t) => place([letter.w * t, -0.045]));
      chalkLine(g, bar, scale * 0.07, colour, letter.seed + 907, dust * 0.5);
    }
  });

  // Flourishes follow once the words are down.
  const after = reveal ? unit((elapsed - span) / Math.max(0.2, duration * 0.14)) : 1;
  if (after > 0) {
    const baseY = originY + layout.height * scale + u * 0.015;
    const half = Math.min(boxW * 0.42, (layout.width * scale) / 2);
    const mid = space.x + space.w / 2;
    const y = Math.min(baseY, space.y + space.h * 0.91);
    chalkLine(g, flourish([mid - half, y], [mid, y - u * 0.035], [mid + half, y - u * 0.006], after), u * 0.011, accent, 411, dust);
    chalkLine(g, flourish([mid - half * 0.7, y + u * 0.026], [mid + half * 0.1, y + u * 0.004], [mid + half * 0.82, y + u * 0.018], unit(after * 1.6 - 0.6)), u * 0.007, accent, 523, dust);
    if (after > 0.6) {
      const top = Math.max(space.y + space.h * 0.1, originY - u * 0.05);
      const left = Math.max(space.x + u * 0.07, originX - u * 0.02);
      chalkLine(g, starPoints(left, top, u * 0.032), u * 0.0065, accent, 631, dust);
      chalkLine(g, starPoints(width - left, y + u * 0.02, u * 0.022), u * 0.005, ink, 743, dust);
      for (let i = -1; i <= 1; i += 1) {
        const a = -Math.PI / 4 + i * 0.45;
        const from: Point = [width - left + Math.cos(a) * u * 0.012, top + Math.sin(a) * u * 0.012];
        const to: Point = [width - left + Math.cos(a) * u * 0.052, top + Math.sin(a) * u * 0.052];
        chalkLine(g, flourish(from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], to, 1), u * 0.006, ink, 850 + i, dust);
      }
    }
  }

  if (grain > 0.01) {
    const pattern = g.createPattern(toothTile(), 'repeat');
    if (pattern) {
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = unit(grain);
      const zoom = Math.max(1, u / 720);
      g.scale(zoom, zoom);
      g.fillStyle = pattern;
      g.fillRect(0, 0, width / zoom, height / zoom);
      g.restore();
    }
  }

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.shadowColor = 'rgba(235,240,232,0.35)';
  ctx.shadowBlur = u * 0.008;
  ctx.drawImage(chalkLayer, 0, 0);
  ctx.restore();

  const point = tip as Point | null;
  if (point && reveal && clock < layout.end) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    // Powder tumbling from the tip.
    ctx.fillStyle = ink;
    for (let i = 0; i < Math.round(dust * 34); i += 1) {
      const age = (time * 1.7 + hashNoise(i * 3.3)) % 1;
      ctx.globalAlpha = alpha * (1 - age) * 0.75;
      const x = point[0] + (hashNoise(i * 5.1) - 0.5) * u * 0.07 * (0.3 + age);
      const y = point[1] + age * age * u * 0.13;
      ctx.beginPath(); ctx.arc(x, y, u * (0.0008 + hashNoise(i) * 0.0024), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = alpha;
    stick(ctx, point[0], point[1], u * 0.11, u * 0.026, '#f1eee4', -0.82 + Math.sin(time * 14) * 0.05);
    ctx.restore();
  }
}

export const freehand: LyricRenderer = {
  kind: 'lyric',
  id: 'freehand',
  name: 'Freehand',
  description: 'Lyrics chalked onto a framed slate: textured hand-lettering written stroke by stroke, falling chalk dust, coloured flourishes and a wooden tray.',
  category: 'Handwriting & Ink',
  controls: [
    { key: 'board', label: 'Board', type: 'select', default: 'slate', options: [
      { value: 'slate', label: 'Black slate' },
      { value: 'green', label: 'Schoolroom green' },
      { value: 'none', label: 'My background' },
    ] },
    { key: 'accent', label: 'Colour chalk', type: 'color', default: '#f4cf6a' },
    { key: 'frame', label: 'Wooden frame & tray', type: 'switch', default: true },
    { key: 'speed', label: 'Writing speed', type: 'slider', min: 0.25, max: 2, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'wobble', label: 'Hand wobble', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: pct },
    { key: 'grain', label: 'Chalk texture', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.7, format: pct },
    { key: 'dust', label: 'Chalk dust', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6, format: pct },
    { key: 'reveal', label: 'Write-on reveal', type: 'switch', default: true },
  ],
  defaultConfig: { board: 'slate', accent: '#f4cf6a', frame: true, speed: 1, wobble: 1, grain: 0.7, dust: 0.6, reveal: true },
  draw(frame) {
    const { ctx, width, height, line, config } = frame;
    const board = BOARDS[readString(config, 'board', 'slate')];
    const accent = readString(config, 'accent', '#f4cf6a');
    const space = room(width, height, board ? readBoolean(config, 'frame', true) : false);
    if (board) {
      const fill = ctx.createRadialGradient(width / 2, height * 0.42, 0, width / 2, height / 2, Math.hypot(width, height) * 0.6);
      fill.addColorStop(0, board.light);
      fill.addColorStop(1, board.dark);
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(smudges(width, height), 0, 0);
    }
    if (!line.upcoming) write(frame, space, accent);
    if (board) frameAndTray(ctx, width, height, space, accent);
  },
};
