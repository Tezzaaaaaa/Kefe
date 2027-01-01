/**
 * Dust Off: the letters start caked in settled dust. A gust crosses them and the
 * dust breaks away from the letterforms themselves, drifting off downwind and
 * leaving clean polished lettering. Runs once per line.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { drawLine, grain, hash, lineBaseline, lineWidth, makeEffect, vignette, type Scene } from './runtime';

const unit = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => { const t = unit(v); return t * t * (3 - 2 * t); };

function surface(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w)); canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

function sized(canvas: HTMLCanvasElement, w: number, h: number): void {
  const width = Math.max(1, Math.round(w)); const height = Math.max(1, Math.round(h));
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
}

let tile: HTMLCanvasElement | null = null;

/** Clumped grit: fine speckle, a few crumbs and hairs. */
function grit(): HTMLCanvasElement {
  if (tile) return tile;
  const canvas = surface(320, 320);
  const g = canvas.getContext('2d');
  if (g) {
    for (let i = 0; i < 9000; i += 1) {
      const tone = hash(i * 3 + 1);
      g.fillStyle = tone > 0.62 ? `rgba(226,214,190,${0.25 + hash(i) * 0.6})` : `rgba(72,60,44,${0.2 + hash(i * 5) * 0.6})`;
      const s = 0.6 + hash(i * 7) ** 4 * 3.6;
      g.fillRect(hash(i * 11) * 320, hash(i * 13) * 320, s, s);
    }
    g.lineWidth = 0.8;
    for (let i = 0; i < 70; i += 1) {
      const x = hash(i * 17) * 300; const y = hash(i * 19) * 300;
      g.strokeStyle = `rgba(215,202,176,${0.2 + hash(i) * 0.35})`;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (hash(i * 23) - 0.5) * 30, y + (hash(i * 29) - 0.5) * 30, x + (hash(i * 31) - 0.5) * 36, y + (hash(i * 37) - 0.5) * 36);
      g.stroke();
    }
  }
  tile = canvas;
  return canvas;
}

let letters: HTMLCanvasElement | null = null;

function fillGrit(g: CanvasRenderingContext2D, width: number, height: number, zoom: number): void {
  const pattern = g.createPattern(grit(), 'repeat');
  if (!pattern) return;
  g.save();
  g.scale(zoom, zoom);
  g.fillStyle = pattern;
  g.fillRect(0, 0, width / zoom, height / zoom);
  g.restore();
}

function words(scene: Scene, fill: string, shadow?: { colour: string; blur: number; y?: number }): void {
  scene.lines.forEach((line, index) => {
    drawLine(scene, line, scene.width / 2, lineBaseline(scene, index), { fill, ...(shadow ? { shadow } : {}) });
  });
}

interface Grain { x: number; y: number; }

let sample: { key: string; grains: Grain[] } | null = null;

/** Points lying on the actual letterforms, read back from a small render. */
function letterGrains(scene: Scene, widest: number): Grain[] {
  const ready = document.fonts?.check?.(`${scene.weight} 40px ${scene.stack}`) ?? true;
  const key = [scene.lines.join('\n'), scene.width, scene.height, scene.textSizePx.toFixed(1), scene.anchor, scene.stack, ready].join('|');
  if (sample?.key === key) return sample.grains;
  const shrink = Math.min(1, 640 / Math.max(scene.width, scene.height));
  const canvas = surface(scene.width * shrink, scene.height * shrink);
  const g = canvas.getContext('2d');
  let grains: Grain[] = [];
  if (g?.getImageData) {
    g.scale(shrink, shrink);
    words({ ...scene, ctx: g }, '#fff');
    const data = g.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let y = 0; y < canvas.height; y += 1) {
      for (let x = 0; x < canvas.width; x += 1) {
        if (data[(y * canvas.width + x) * 4 + 3]! > 120) grains.push({ x: x / shrink, y: y / shrink });
      }
    }
    // An even, unpatterned thinning to a fixed budget.
    const keep = Math.min(1, 4200 / Math.max(1, grains.length));
    grains = grains.filter((_, i) => hash(i * 61 + 9) < keep);
  }
  if (!grains.length) {
    const top = lineBaseline(scene, 0) - scene.textSizePx * 0.75;
    const bottom = lineBaseline(scene, scene.lines.length - 1);
    grains = Array.from({ length: 1200 }, (_, i) => ({ x: scene.width / 2 + (hash(i * 3) - 0.5) * widest, y: top + hash(i * 5) * (bottom - top) }));
  }
  sample = { key, grains };
  return grains;
}

/** The gust's leading edge as it crosses the lettering. */
interface Gust { start: number; sweep: number; from: number; to: number; at: (y: number, time: number) => number; }

function gustFor(scene: Scene, widest: number): Gust {
  const { width } = scene;
  const duration = Math.max(0.6, (scene.frame.line.endMs - scene.frame.line.startMs) / 1000);
  const speed = Math.max(0.1, Number(scene.frame.config.speed ?? 1));
  const hold = Number(scene.frame.config.hold ?? 0.8);
  const start = Math.min(hold * 0.75, duration * 0.2);
  const sweep = Math.max(0.5, Math.min(2.1, duration * 0.52) / speed);
  const ragged = scene.textSizePx * 0.28;
  const from = width / 2 - widest / 2 - ragged * 2;
  const to = width / 2 + widest / 2 + ragged * 2;
  return {
    start,
    sweep,
    from,
    to,
    at: (y, time) => {
      const p = unit((time - start) / sweep);
      const k = y / scene.textSizePx;
      return from + (to - from) * p + (Math.sin(k * 5 + p * 9) * 0.6 + Math.sin(k * 13 - p * 17) * 0.35) * ragged;
    },
  };
}

function drawDust(scene: Scene): void {
  const { ctx, width, height } = scene;
  const time = scene.elapsed;
  const u = Math.min(width, height);

  const backdrop = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.hypot(width, height) * 0.55);
  backdrop.addColorStop(0, '#2b2016');
  backdrop.addColorStop(1, '#070504');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, width, height);

  const outro = unit((scene.frame.line.endMs / 1000 - scene.frame.time) / 0.3);
  ctx.save();
  ctx.globalAlpha *= outro;

  // The polished lettering that was there all along.
  const shine = ctx.createLinearGradient(0, scene.anchor - scene.textSizePx, 0, scene.anchor + scene.textSizePx);
  shine.addColorStop(0, '#fffaf0');
  shine.addColorStop(0.5, '#efdcb4');
  shine.addColorStop(1, '#c9a368');
  words(scene, shine as unknown as string, { colour: 'rgba(0,0,0,0.7)', blur: scene.textSizePx * 0.12, y: scene.textSizePx * 0.06 });

  if (typeof document === 'undefined') { ctx.restore(); return; }
  letters ??= surface(width, height);
  sized(letters, width, height);
  const l = letters.getContext('2d');
  if (!l) { ctx.restore(); return; }
  const widest = Math.max(1, ...scene.lines.map((line) => lineWidth(scene, line)));
  const gust = gustFor(scene, widest);
  const grains = letterGrains(scene, widest);
  const zoom = Math.max(0.6, u / 900);

  if (time < gust.start + gust.sweep + 0.05) {
    // A thick matte coat on each letter, hiding the polish completely.
    l.clearRect(0, 0, width, height);
    l.globalCompositeOperation = 'source-over';
    words({ ...scene, ctx: l }, '#6f6455');
    l.globalCompositeOperation = 'source-atop';
    fillGrit(l, width, height, zoom);
    fillGrit(l, width, height, zoom * 2.4);
    l.globalCompositeOperation = 'source-over';
    // Loose fluff standing proud of the letters, heaped a little on top.
    for (let i = 0; i < grains.length; i += 1) {
      const grain = grains[i]!;
      const size = u * (0.0012 + hash(i * 23) ** 3 * 0.0042);
      const tone = hash(i * 29);
      l.fillStyle = tone > 0.66 ? 'rgba(196,182,156,0.8)' : tone > 0.3 ? 'rgba(128,115,94,0.85)' : 'rgba(86,76,61,0.85)';
      l.beginPath();
      l.arc(grain.x + (hash(i * 31) - 0.5) * u * 0.008, grain.y + (hash(i * 37) - 0.65) * u * 0.01, size, 0, Math.PI * 2);
      l.fill();
    }
    // Strip the coat from everything the gust has passed.
    if (time > gust.start) {
      l.globalCompositeOperation = 'destination-out';
      for (const [back, alpha] of [[0.5, 1], [0.25, 0.6], [0, 0.4]] as const) {
        l.fillStyle = `rgba(0,0,0,${alpha})`;
        l.beginPath();
        l.moveTo(-width, 0);
        for (let i = 0; i <= 60; i += 1) {
          const y = (i / 60) * height;
          l.lineTo(gust.at(y, time) - back * scene.textSizePx, y);
        }
        l.lineTo(-width, height);
        l.closePath();
        l.fill();
      }
      l.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(letters, 0, 0);
  }

  // The coat comes away from the letters: each grain leaves as the gust hits it.
  const moving = scene.reduced ? 0 : grains.length;
  for (let i = 0; i < moving; i += 1) {
    const grain = grains[i]!;
    const share = unit((grain.x - gust.from) / (gust.to - gust.from));
    const age = time - (gust.start + gust.sweep * share + hash(i * 7) * 0.07);
    const life = 0.5 + hash(i * 11) * 1.3;
    if (age <= 0 || age >= life) continue;
    const p = age / life;
    const mass = 0.35 + hash(i * 13) * 0.65;
    const drift = u * (0.1 * age + 0.28 * age * age) * (1.35 - mass * 0.7) * (0.4 + hash(i * 43));
    const swirl = Math.sin(age * (4 + hash(i * 17) * 8) + i) * u * 0.045 * p;
    const lift = u * (hash(i * 19) - 0.72) * 0.3 * age + u * 0.11 * mass * age * age;
    const size = u * (0.0016 + hash(i * 23) ** 3 * 0.006) * (1 - p * 0.4);
    ctx.fillStyle = `rgba(${hash(i * 29) > 0.5 ? '214,198,166' : '150,132,104'},${(1 - p) ** 1.2})`;
    ctx.beginPath();
    ctx.ellipse(grain.x + drift + swirl * 0.5, grain.y + lift + swirl, size * (1 + age * 1.6), size, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Small soft clouds puffing off the letters and thinning downwind.
  for (let i = 0; i < Math.min(moving, 90); i += 1) {
    const grain = grains[Math.floor(hash(i * 41 + 5) * grains.length)]!;
    const share = unit((grain.x - gust.from) / (gust.to - gust.from));
    const age = time - (gust.start + gust.sweep * share);
    const life = 0.7 + hash(i * 47) * 0.9;
    if (age <= 0 || age >= life) continue;
    const p = age / life;
    const x = grain.x + u * 0.14 * age;
    const y = grain.y - u * 0.07 * p;
    const r = scene.textSizePx * (0.14 + hash(i * 53) * 0.2) * (0.6 + p * 2);
    const puff = ctx.createRadialGradient(x, y, 0, x, y, r);
    puff.addColorStop(0, `rgba(176,158,128,${0.26 * (1 - p) ** 1.5 * smooth(age / 0.1)})`);
    puff.addColorStop(1, 'rgba(176,158,128,0)');
    ctx.fillStyle = puff;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // A glint runs across the cleaned lettering.
  const glintAt = (time - gust.start - gust.sweep - 0.15) / 0.8;
  if (glintAt > 0 && glintAt < 1) {
    l.clearRect(0, 0, width, height);
    words({ ...scene, ctx: l }, '#ffffff');
    const x = width / 2 - widest / 2 + (widest + u * 0.3) * glintAt - u * 0.15;
    const band = l.createLinearGradient(x - u * 0.12, 0, x + u * 0.12, height * 0.08);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.5, 'rgba(255,255,255,1)');
    band.addColorStop(1, 'rgba(255,255,255,0)');
    l.globalCompositeOperation = 'source-in';
    l.fillStyle = band;
    l.fillRect(0, 0, width, height);
    l.globalCompositeOperation = 'source-over';
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(letters, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  ctx.restore();
  grain(scene, 900, 0.04);
  vignette(scene);
}

export const dustEffect: LyricRenderer = makeEffect({
  id: 'dust-off',
  name: 'Dust Off',
  category: 'Handwriting & Ink',
  description: 'Letters caked in settled dust until a gust strips it off them in a drifting plume, leaving clean polished lettering.',
  font: '"Big Shoulders Display", "Anton", Impact, sans-serif',
  weight: 800,
  casing: 'upper',
  size: 0.24,
  maxWidth: 0.82,
  duration: 4.4,
  draw: drawDust,
});
