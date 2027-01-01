import { readBoolean, readString } from '@/engine/contracts';
import { flourish, gilt, glint, goldDust, metalFor } from '../luxe';
import type { LyricRenderer } from '@/engine/contracts';
import { fontSpec, withAlpha } from '@/engine/text';
import {
  clamp,
  easeOutCubic,
  lineBaseline,
  makeEffect,
  type Scene,
} from './runtime';

type Point = { x: number; y: number };
type Stroke = { points: Point[]; length: number; minX: number; minY: number };
type Skeleton = { strokes: Stroke[]; width: number; height: number };
type Scratch = { mask: HTMLCanvasElement; ink: HTMLCanvasElement };

const SCRIPT = '"Meow Script", "Dancing Script", "Caveat", cursive';
const INK = '#f4eee4';
const WET_INK = '#fff8ed';
const skeletonCache = new Map<string, Skeleton>();
const scratchCache = new Map<string, Scratch>();

function neighbours(index: number, width: number, height: number): number[] {
  const x = index % width;
  const y = Math.floor(index / width);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) out.push(ny * width + nx);
    }
  }
  return out;
}

function thin(binary: Uint8Array, width: number, height: number): void {
  const remove: number[] = [];
  let changed = true;
  let iteration = 0;
  while (changed && iteration++ < 36) {
    changed = false;
    for (let phase = 0; phase < 2; phase += 1) {
      remove.length = 0;
      for (let y = 1; y < height - 1; y += 1) {
        for (let x = 1; x < width - 1; x += 1) {
          const i = y * width + x;
          if (!binary[i]) continue;
          const p = [
            binary[i - width]!, binary[i - width + 1]!, binary[i + 1]!,
            binary[i + width + 1]!, binary[i + width]!, binary[i + width - 1]!,
            binary[i - 1]!, binary[i - width - 1]!,
          ];
          const count = p.reduce((sum, value) => sum + value, 0);
          if (count < 2 || count > 6) continue;
          let transitions = 0;
          for (let n = 0; n < 8; n += 1) if (!p[n] && p[(n + 1) % 8]) transitions += 1;
          if (transitions !== 1) continue;
          const keep = phase === 0
            ? p[0]! * p[2]! * p[4]! === 0 && p[2]! * p[4]! * p[6]! === 0
            : p[0]! * p[2]! * p[6]! === 0 && p[0]! * p[4]! * p[6]! === 0;
          if (keep) remove.push(i);
        }
      }
      if (remove.length) {
        changed = true;
        for (const index of remove) binary[index] = 0;
      }
    }
  }
}

function buildSkeleton(scene: Scene): Skeleton {
  const scale = Math.min(0.62, 760 / scene.width, 430 / scene.height);
  const width = Math.max(80, Math.round(scene.width * scale));
  const height = Math.max(60, Math.round(scene.height * scale));
  const key = [scene.lines.join('\n'), scene.stack, scene.weight, Math.round(scene.sizePx * scale), Math.round(scene.lineHeightPx * scale), Math.round(scene.trackingPx * scale), width, height].join('|');
  const cached = skeletonCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { strokes: [], width, height };

  const size = scene.sizePx * scale;
  const font = fontSpec(size, scene.weight, scene.stack);
  if (document.fonts && !document.fonts.check(font)) {
    void document.fonts.load(font);
    return { strokes: [], width, height };
  }
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  scene.lines.forEach((line, index) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    ctx.fillText(line, width / 2, lineBaseline(scene, index) * scale);
  });

  const image = ctx.getImageData(0, 0, width, height);
  let minX = width, minY = height, maxX = 0, maxY = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (image.data[(y * width + x) * 4 + 3]! > 70) {
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return { strokes: [], width, height };

  const pad = 3;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad); maxY = Math.min(height - 1, maxY + pad);
  const sw = maxX - minX + 1;
  const sh = maxY - minY + 1;
  const binary = new Uint8Array(sw * sh);
  for (let y = 0; y < sh; y += 1) {
    for (let x = 0; x < sw; x += 1) {
      binary[y * sw + x] = image.data[((y + minY) * width + x + minX) * 4 + 3]! > 70 ? 1 : 0;
    }
  }
  thin(binary, sw, sh);

  const edgeSeen = new Set<number>();
  const edgeKey = (a: number, b: number) => Math.min(a, b) * binary.length + Math.max(a, b);
  const adjacent = (i: number) => neighbours(i, sw, sh).filter((n) => binary[n]);
  const paths: number[][] = [];

  const trace = (start: number, next: number) => {
    const path = [start, next];
    edgeSeen.add(edgeKey(start, next));
    let previous = start;
    let current = next;
    for (let guard = 0; guard < binary.length; guard += 1) {
      const options = adjacent(current).filter((n) => n !== previous && !edgeSeen.has(edgeKey(current, n)));
      if (!options.length) break;
      if (adjacent(current).length !== 2) break;
      const following = options[0]!;
      edgeSeen.add(edgeKey(current, following));
      previous = current;
      current = following;
      path.push(current);
      if (adjacent(current).length !== 2) break;
    }
    if (path.length > 1) paths.push(path);
  };

  for (let i = 0; i < binary.length; i += 1) {
    if (!binary[i]) continue;
    const around = adjacent(i);
    if (around.length === 2) continue;
    for (const next of around) if (!edgeSeen.has(edgeKey(i, next))) trace(i, next);
  }
  // Closed loops have no endpoints; trace any remaining unvisited edges.
  for (let i = 0; i < binary.length; i += 1) {
    if (!binary[i]) continue;
    const around = adjacent(i);
    if (around.length === 0) paths.push([i]);
    for (const next of around) if (!edgeSeen.has(edgeKey(i, next))) trace(i, next);
  }

  const strokes: Stroke[] = paths.map((path) => {
    const points = path.map((index) => ({
      x: (index % sw + minX) / scale,
      y: (Math.floor(index / sw) + minY) / scale,
    }));
    let length = 0;
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1]!;
      const b = points[i]!;
      length += Math.hypot(b.x - a.x, b.y - a.y);
    }
    if (points.length === 1) length = scene.sizePx * 0.08;
    return { points, length, minX: Math.min(...points.map((p) => p.x)), minY: Math.min(...points.map((p) => p.y)) };
  }).filter((stroke) => stroke.length > scene.sizePx * 0.035);

  strokes.sort((a, b) => a.minX - b.minX || a.minY - b.minY);
  const result = { strokes, width, height };
  skeletonCache.set(key, result);
  if (skeletonCache.size > 24) skeletonCache.delete(skeletonCache.keys().next().value!);
  return result;
}

function scratch(width: number, height: number): Scratch {
  const key = `${width}x${height}`;
  const cached = scratchCache.get(key);
  if (cached) return cached;
  const mask = document.createElement('canvas');
  const ink = document.createElement('canvas');
  mask.width = ink.width = width;
  mask.height = ink.height = height;
  const result = { mask, ink };
  scratchCache.set(key, result);
  if (scratchCache.size > 4) scratchCache.delete(scratchCache.keys().next().value!);
  return result;
}

export const SCRAWL_EFFECT: LyricRenderer = makeEffect({
  id: 'scrawl',
  name: 'Scrawl',
  category: 'Handwriting & Ink',
  description: 'A fluid, self-writing script treatment with true centreline stroke reveals, natural pen rhythm and fresh-to-dry ink.',
  font: SCRIPT,
  weight: 400,
  casing: 'none',
  size: 0.22,
  maxWidth: 0.84,
  maxLines: 4,
  lineHeight: 1.14,
  tracking: 0,
  duration: 4.8,
  controls: [
    { key: 'leaf', label: 'Ink', type: 'select', default: 'gold', options: [
      { value: 'gold', label: 'Gold leaf' }, { value: 'rose', label: 'Rose gold' }, { value: 'platinum', label: 'Platinum' }, { value: 'champagne', label: 'Champagne' }, { value: 'ink', label: 'Original ivory ink' },
    ], group: 'Atelier' },
    { key: 'detailing', label: 'Flourish & gold dust', type: 'switch', default: true, group: 'Atelier' },
  ],
  draw(scene) {
    const { ctx, width, height, t, sizePx } = scene;
    const skeleton = buildSkeleton(scene);
    if (!skeleton.strokes.length) return;
    const totalLength = skeleton.strokes.reduce((sum, stroke) => sum + stroke.length, 0);
    const writingTime = Math.max(1.7, Math.min(4.2, totalLength / Math.max(160, sizePx * 8)));
    const pause = Math.min(0.035, writingTime * 0.16 / skeleton.strokes.length);
    const available = writingTime - pause * skeleton.strokes.length;
    const durations = skeleton.strokes.map((stroke) => available * stroke.length / totalLength + pause);
    const progress = clamp(t / writingTime);

    const { mask, ink } = scratch(width, height);
    const maskCtx = mask.getContext('2d');
    const inkCtx = ink.getContext('2d');
    if (!maskCtx || !inkCtx) return;
    maskCtx.clearRect(0, 0, width, height);
    inkCtx.clearRect(0, 0, width, height);

    let elapsed = scene.reduced ? writingTime : Math.max(0, t);
    let activePoint: Point | undefined;
    for (let i = 0; i < skeleton.strokes.length; i += 1) {
      const stroke = skeleton.strokes[i]!;
      const duration = durations[i]!;
      const local = clamp(elapsed / duration);
      elapsed -= duration;
      if (local <= 0) break;

      const target = stroke.length * easeOutCubic(local);
      let travelled = 0;
      maskCtx.beginPath();
      maskCtx.moveTo(stroke.points[0]!.x, stroke.points[0]!.y);
      activePoint = stroke.points[0];
      if (stroke.points.length === 1) {
        maskCtx.arc(stroke.points[0]!.x, stroke.points[0]!.y, sizePx * 0.045, 0, Math.PI * 2);
        maskCtx.fill();
        if (local < 1) break;
        continue;
      }
      for (let p = 1; p < stroke.points.length; p += 1) {
        const from = stroke.points[p - 1]!;
        const to = stroke.points[p]!;
        const segment = Math.hypot(to.x - from.x, to.y - from.y);
        if (travelled + segment >= target) {
          const amount = segment > 0 ? (target - travelled) / segment : 0;
          maskCtx.lineTo(from.x + (to.x - from.x) * amount, from.y + (to.y - from.y) * amount);
          activePoint = { x: from.x + (to.x - from.x) * amount, y: from.y + (to.y - from.y) * amount };
          break;
        }
        maskCtx.lineTo(to.x, to.y);
        travelled += segment;
        activePoint = to;
      }
      maskCtx.lineCap = 'round';
      maskCtx.lineJoin = 'round';
      maskCtx.lineWidth = sizePx * 0.92;
      maskCtx.stroke();
      if (local < 1) break;
    }

    // Reveal the original font's true contours through its extracted writing centreline.
    inkCtx.save();
    inkCtx.font = fontSpec(sizePx, scene.weight, scene.stack);
    inkCtx.textBaseline = 'alphabetic';
    scene.lines.forEach((line, index) => {
      inkCtx.textAlign = 'center';
      inkCtx.textBaseline = 'alphabetic';
      inkCtx.fillStyle = INK;
      inkCtx.fillText(line, width / 2, lineBaseline(scene, index));
    });
    inkCtx.globalCompositeOperation = 'destination-in';
    inkCtx.drawImage(mask, 0, 0);
    inkCtx.restore();
    const leaf = readString(scene.frame.config, 'leaf', 'gold');
    const metal = metalFor(leaf);
    const clock = scene.reduced ? 0 : scene.elapsed;
    const detailing = readBoolean(scene.frame.config, 'detailing', true);
    const lastLine = lineBaseline(scene, scene.lines.length - 1);
    if (detailing) goldDust(ctx, width, height, clock, metal, 36);
    // Soft cast shadow under the written line, like ink sitting on the page.
    ctx.save();
    ctx.globalAlpha *= 0.5;
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = sizePx * 0.07;
    ctx.shadowOffsetY = sizePx * 0.03;
    ctx.drawImage(ink, 0, 0);
    ctx.restore();
    if (leaf === 'ink') ctx.drawImage(ink, 0, 0);
    else {
      const box = { top: lineBaseline(scene, 0) - sizePx * 0.75, bottom: lastLine + sizePx * 0.35 };
      gilt(ctx, width, height, sizePx, box, metal, clock, (g) => g.drawImage(ink, 0, 0), scene.lines.length);
    }
    if (detailing) {
      flourish(ctx, width / 2, Math.min(lastLine + sizePx * 0.62, height * 0.9), Math.min(width * 0.6, sizePx * 5), clamp((t - writingTime * 0.7) / 1.1), metal);
      if (progress >= 1 && !scene.reduced) {
        const beat = (t - writingTime) % 1.4;
        glint(ctx, width / 2 + Math.sin(Math.floor((t - writingTime) / 1.4) * 2.4) * width * 0.22, lineBaseline(scene, 0) - sizePx * 0.45, sizePx * 0.3, Math.sin(clamp(beat / 0.8) * Math.PI));
      }
    }

    // Fresh ink gets a fleeting warm glint at the leading edge, then settles to the final ink.
    if (activePoint && progress < 1 && !scene.reduced) {
      ctx.save();
      const glow = ctx.createRadialGradient(activePoint.x, activePoint.y, 0, activePoint.x, activePoint.y, sizePx * 0.24);
      glow.addColorStop(0, withAlpha(WET_INK, 0.32));
      glow.addColorStop(1, withAlpha(WET_INK, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(activePoint.x, activePoint.y, sizePx * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },
});
