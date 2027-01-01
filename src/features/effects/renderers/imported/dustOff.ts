/**
 * Dust Off: the line starts buried under a settled film of dust. A gust crosses
 * the frame, lifts the dust off in a turbulent plume that drifts and thins, and
 * leaves clean polished lettering behind it. Runs once per line.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { drawLine, hash, lineBaseline, lineWidth, makeEffect, vignette, type Scene } from './runtime';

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

let film: HTMLCanvasElement | null = null;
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

/** How far the gust has to travel, including its ragged edge. */
interface Gust { from: number; to: number; at: (y: number, time: number) => number; progress: (t: number) => number; }

function gustFor(scene: Scene): Gust {
  const { width, height } = scene;
  const duration = Math.max(0.6, (scene.frame.line.endMs - scene.frame.line.startMs) / 1000);
  const speed = Math.max(0.1, Number(scene.frame.config.speed ?? 1));
  const hold = Number(scene.frame.config.hold ?? 0.8);
  const start = Math.min(hold * 0.5, duration * 0.18);
  const sweep = Math.max(0.35, Math.min(1.7, duration * 0.5) / speed);
  const ragged = width * 0.07;
  const from = -ragged * 2;
  const to = width + ragged * 2;
  return {
    from,
    to,
    progress: (t) => start + sweep * unit(t),
    at: (y, time) => {
      const p = unit((time - start) / sweep);
      const wave = Math.sin((y / height) * 9 + p * 7) * 0.55 + Math.sin((y / height) * 23 - p * 13) * 0.3;
      return from + (to - from) * p + wave * ragged;
    },
  };
}

function drawDust(scene: Scene): void {
  const { ctx, width, height } = scene;
  const time = scene.elapsed;
  const u = Math.min(width, height);
  const gust = gustFor(scene);
  const gustStart = gust.progress(0);
  const gustEnd = gust.progress(1);

  const backdrop = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.hypot(width, height) * 0.55);
  backdrop.addColorStop(0, '#2a2119');
  backdrop.addColorStop(1, '#080605');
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
  film ??= surface(width, height);
  letters ??= surface(width, height);
  sized(film, width, height);
  sized(letters, width, height);
  const g = film.getContext('2d');
  const l = letters.getContext('2d');
  if (!g || !l) { ctx.restore(); return; }
  const zoom = Math.max(0.6, u / 900);
  const wiped = time >= gustEnd + 0.05;

  if (!wiped) {
    // Felted grime over the letters themselves, dulling them almost entirely.
    l.clearRect(0, 0, width, height);
    l.globalCompositeOperation = 'source-over';
    words({ ...scene, ctx: l }, '#86765c');
    l.globalCompositeOperation = 'source-atop';
    fillGrit(l, width, height, zoom);
    fillGrit(l, width, height, zoom * 2.6);
    l.globalCompositeOperation = 'source-over';

    // A thinner sheet of the same dust over the whole surface.
    g.clearRect(0, 0, width, height);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(150,132,104,0.2)';
    g.fillRect(0, 0, width, height);
    g.globalAlpha = 0.6;
    fillGrit(g, width, height, zoom * 1.4);
    g.globalAlpha = 1;
    g.drawImage(letters, 0, 0);

    // Wipe everything the gust has passed, feathering the leading edge.
    if (time > gustStart) {
      g.globalCompositeOperation = 'destination-out';
      for (const [back, alpha] of [[0.09, 1], [0.045, 0.6], [0, 0.35]] as const) {
        g.fillStyle = `rgba(0,0,0,${alpha})`;
        g.beginPath();
        g.moveTo(-width, 0);
        for (let i = 0; i <= 40; i += 1) {
          const y = (i / 40) * height;
          g.lineTo(gust.at(y, time) - back * width, y);
        }
        g.lineTo(-width, height);
        g.closePath();
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(film, 0, 0);
  }

  // Dust knocked loose: each grain leaves when the gust reaches it.
  const widest = Math.max(1, ...scene.lines.map((line) => lineWidth(scene, line)));
  const top = lineBaseline(scene, 0) - scene.textSizePx;
  const bottom = lineBaseline(scene, scene.lines.length - 1) + scene.textSizePx * 0.25;
  const calm = scene.reduced ? 0 : 1;
  const count = 2600;
  for (let i = 0; i < count * calm; i += 1) {
    const onType = i % 10 < 7;
    const x = onType ? width / 2 + (hash(i * 3 + 2) - 0.5) * widest : hash(i * 3 + 2) * width;
    const y = onType ? top + hash(i * 5 + 3) * (bottom - top) : hash(i * 5 + 3) * height;
    // Invert the sweep to find when the front arrives at this grain.
    const share = (x - gust.from) / (gust.to - gust.from);
    const released = gustStart + (gustEnd - gustStart) * unit(share) + hash(i * 7) * 0.09;
    const age = time - released;
    const life = 0.55 + hash(i * 11) * 1.25;
    if (age <= 0 || age >= life) continue;
    const p = age / life;
    const mass = 0.35 + hash(i * 13) * 0.65;
    const drift = width * (0.1 * age + 0.22 * age * age) * (1.25 - mass * 0.6);
    const swirl = Math.sin(age * (5 + hash(i * 17) * 7) + i) * u * 0.05 * p;
    const lift = u * (hash(i * 19) - 0.68) * 0.34 * age + u * 0.09 * mass * age * age;
    const size = u * (0.0011 + hash(i * 23) ** 4 * 0.007) * (1 + p * 0.5);
    ctx.fillStyle = `rgba(${hash(i * 29) > 0.5 ? '226,210,176' : '166,145,112'},${(1 - p) ** 1.4 * 0.95})`;
    ctx.beginPath();
    ctx.ellipse(x + drift + swirl * 0.5, y + lift + swirl, size * (1 + age * 2.2), size, -0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft clouds billowing off the front and thinning downwind.
  for (let i = 0; i < 70 * calm; i += 1) {
    const share = hash(i * 41 + 5);
    const born = gustStart + (gustEnd - gustStart) * share;
    const age = time - born;
    const life = 0.8 + hash(i * 43) * 0.9;
    if (age <= 0 || age >= life) continue;
    const p = age / life;
    const y = top - scene.textSizePx * 0.2 + hash(i * 47) * (bottom - top + scene.textSizePx * 0.4);
    const x = gust.from + (gust.to - gust.from) * share + width * 0.16 * age;
    const r = u * (0.03 + hash(i * 53) * 0.07) * (0.5 + p * 1.8);
    const puff = ctx.createRadialGradient(x, y - u * 0.08 * p, 0, x, y - u * 0.08 * p, r);
    puff.addColorStop(0, `rgba(196,176,140,${0.3 * (1 - p) ** 1.5 * smooth(age / 0.12)})`);
    puff.addColorStop(1, 'rgba(196,176,140,0)');
    ctx.fillStyle = puff;
    ctx.fillRect(x - r, y - u * 0.08 * p - r, r * 2, r * 2);
  }

  // A glint runs across the cleaned lettering.
  const glintAt = (time - gustEnd - 0.1) / 0.8;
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
  vignette(scene);
}

export const dustEffect: LyricRenderer = makeEffect({
  id: 'dust-off',
  name: 'Dust Off',
  category: 'Handwriting & Ink',
  description: 'The line sits under a film of settled dust until a gust sweeps it off in a drifting plume, leaving clean polished lettering.',
  font: '"Big Shoulders Display", "Anton", Impact, sans-serif',
  weight: 800,
  casing: 'upper',
  size: 0.24,
  maxWidth: 0.82,
  duration: 4.4,
  draw: drawDust,
});
