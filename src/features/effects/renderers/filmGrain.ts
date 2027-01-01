/**
 * Film Grain: a 1960s western print running through a worn projector. Wood-type
 * lettering, a dusk frontier title plate, emulsion grain, scratches, hairs,
 * gate weave and reel burns. Deterministic per film frame.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { applyCasing, drawTrackedText, fontSpec, layoutTextBlock } from '@/engine/text';
import { alignmentX, easeOutCubic, hashNoise } from '../shared';
import { ensureFace } from './luxe';
import { drawWantedPoster } from './wantedPoster';

type C = CanvasRenderingContext2D;

const FACES: Record<string, string> = {
  western: "'Rye', 'Sancreek', serif",
  wanted: "'Sancreek', 'Rye', serif",
};

const unit = (v: number) => Math.max(0, Math.min(1, v));
const pct = (v: number) => `${Math.round(v * 100)}%`;

function canvasOf(w: number, h: number): [HTMLCanvasElement, C | null] {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

/* ------------------------------------------------------------ emulsion grain */

const TILE = 256;
let grainTiles: HTMLCanvasElement[] | null = null;

/** A handful of pre-rolled silver-halide tiles, cycled at 24 fps. */
function grainSet(): HTMLCanvasElement[] {
  if (grainTiles) return grainTiles;
  grainTiles = [];
  for (let n = 0; n < 4; n += 1) {
    const [canvas, g] = canvasOf(TILE, TILE);
    if (!g?.createImageData) return grainTiles;
    const image = g.createImageData(TILE, TILE);
    let seed = 9301 + n * 7919;
    const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < image.data.length; i += 4) {
      const v = 128 + (next() + next() + next() - 1.5) * 150;
      image.data[i] = v; image.data[i + 1] = v; image.data[i + 2] = v; image.data[i + 3] = 255;
    }
    g.putImageData(image, 0, 0);
    grainTiles.push(canvas);
  }
  return grainTiles;
}

function drawGrain(ctx: C, width: number, height: number, amount: number, seed: number): void {
  const tiles = grainSet();
  if (amount <= 0.01 || !tiles.length) return;
  const tile = tiles[seed % tiles.length];
  const pattern = tile && ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  // Clumps stay the same apparent size at any export resolution.
  const scale = Math.max(1, Math.min(width, height) / 620);
  const dx = Math.floor(hashNoise(seed * 1.31) * TILE);
  const dy = Math.floor(hashNoise(seed * 2.17) * TILE);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-dx, -dy);
  ctx.fillStyle = pattern;
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = amount * 0.85;
  ctx.fillRect(0, 0, width / scale + TILE, height / scale + TILE);
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillRect(0, 0, width / scale + TILE, height / scale + TILE);
  ctx.restore();
}

/* ------------------------------------------------------------ frontier plate */

function mesa(ctx: C, width: number, height: number, base: number, points: Array<[number, number]>, colour: string): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-width * 0.05, height * 1.05);
  ctx.lineTo(-width * 0.05, base);
  for (const [x, lift] of points) ctx.lineTo(x * width, base - lift * height);
  ctx.lineTo(width * 1.05, base);
  ctx.lineTo(width * 1.05, height * 1.05);
  ctx.closePath();
  ctx.fill();
}

function cactus(ctx: C, x: number, base: number, size: number): void {
  ctx.strokeStyle = '#140a05';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.17;
  ctx.beginPath();
  ctx.moveTo(x, base); ctx.lineTo(x, base - size);
  ctx.moveTo(x, base - size * 0.38); ctx.lineTo(x - size * 0.28, base - size * 0.38); ctx.lineTo(x - size * 0.28, base - size * 0.72);
  ctx.moveTo(x, base - size * 0.52); ctx.lineTo(x + size * 0.26, base - size * 0.52); ctx.lineTo(x + size * 0.26, base - size * 0.82);
  ctx.stroke();
}

/** Technicolor dusk over mesa country. */
function frontier(ctx: C, width: number, height: number, time: number): void {
  const unitPx = Math.min(width, height);
  const horizon = height * 0.76;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#24140f');
  sky.addColorStop(0.42, '#6e2f18');
  sky.addColorStop(0.74, '#b8622a');
  sky.addColorStop(1, '#e2a453');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  const sunX = width * 0.7;
  const sunY = horizon - unitPx * 0.09 + Math.sin(time * 0.05) * unitPx * 0.008;
  const halo = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, unitPx * 0.6);
  halo.addColorStop(0, 'rgba(255,224,150,0.75)');
  halo.addColorStop(0.2, 'rgba(255,180,90,0.32)');
  halo.addColorStop(1, 'rgba(255,150,70,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#ffe2a0';
  ctx.beginPath(); ctx.arc(sunX, sunY, unitPx * 0.085, 0, Math.PI * 2); ctx.fill();

  mesa(ctx, width, height, horizon, [
    [0.04, 0.02], [0.09, 0.1], [0.19, 0.1], [0.24, 0.03], [0.38, 0.015],
    [0.56, 0.01], [0.62, 0.035], [0.8, 0.02], [0.84, 0.075], [0.93, 0.075], [0.97, 0.02],
  ], '#6b2c1a');
  mesa(ctx, width, height, horizon + height * 0.05, [
    [0.1, 0.012], [0.3, 0.03], [0.34, 0.085], [0.4, 0.085], [0.44, 0.025], [0.7, 0.008], [0.9, 0.03],
  ], '#3a1a10');
  mesa(ctx, width, height, horizon + height * 0.11, [[0.2, 0.03], [0.5, 0.008], [0.78, 0.035]], '#1c0e08');
  cactus(ctx, width * 0.1, horizon + height * 0.1, unitPx * 0.15);
  cactus(ctx, width * 0.89, horizon + height * 0.09, unitPx * 0.1);
}

/** Aged saloon-poster card for the title-card look. */
function titleCard(ctx: C, width: number, height: number): void {
  const unitPx = Math.min(width, height);
  const paper = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.65);
  paper.addColorStop(0, '#5a3a22');
  paper.addColorStop(1, '#170d07');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  const inset = unitPx * 0.11;
  ctx.strokeStyle = 'rgba(232,205,150,0.75)';
  ctx.lineWidth = unitPx * 0.008;
  ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
  ctx.lineWidth = unitPx * 0.002;
  const inner = inset + unitPx * 0.022;
  ctx.strokeRect(inner, inner, width - inner * 2, height - inner * 2);
  for (const x of [inner, width - inner]) for (const y of [inner, height - inner]) star(ctx, x, y, unitPx * 0.032, '#e8cd96');
}

/* ------------------------------------------------------------------ lettering */

function star(ctx: C, x: number, y: number, radius: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? radius * 0.43 : radius;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

function rule(ctx: C, x: number, y: number, half: number, size: number): void {
  ctx.save();
  ctx.strokeStyle = '#e8cd96';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = size * 0.1; ctx.shadowOffsetY = size * 0.04;
  for (const [offset, weight] of [[0, 0.04], [0.09, 0.016]] as const) {
    ctx.lineWidth = Math.max(1, size * weight);
    ctx.beginPath();
    ctx.moveTo(x - half, y + offset * size); ctx.lineTo(x - size * 0.42, y + offset * size);
    ctx.moveTo(x + size * 0.42, y + offset * size); ctx.lineTo(x + half, y + offset * size);
    ctx.stroke();
  }
  star(ctx, x, y + size * 0.04, size * 0.22, '#e8cd96');
  ctx.restore();
}

let inkLayer: HTMLCanvasElement | null = null;

/** Cream wood type with a stamped block shadow and worn, pitted ink. */
function lettering(frame: LyricFrame, stack: string): void {
  const { ctx, width, height, typography, line, time } = frame;
  const layout = layoutTextBlock({
    ctx, text: applyCasing(line.text, typography.casing), maxWidth: width * 0.76, height, stack, weight: 400,
    sizePct: typography.sizePct, lineHeight: Math.max(1.12, typography.lineHeight), tracking: Math.max(0.01, typography.tracking), maxLines: 3,
  });
  const size = layout.sizePx;
  const x = alignmentX(typography.align, width, 0.8);
  const anchor = height * (typography.position === 'upper' ? 0.32 : typography.position === 'lower' ? 0.68 : 0.47);
  const top = anchor - layout.totalHeight / 2;
  const fadeIn = easeOutCubic((time - line.startMs / 1000) / 0.45);
  const fadeOut = unit((line.endMs / 1000 - time) / 0.4);
  const alpha = fadeIn * fadeOut;
  if (alpha <= 0) return;

  inkLayer ??= document.createElement('canvas');
  if (inkLayer.width !== Math.round(width) || inkLayer.height !== Math.round(height)) {
    inkLayer.width = Math.round(width); inkLayer.height = Math.round(height);
  }
  const ink = inkLayer.getContext('2d') ?? ctx;
  if (ink !== ctx) ink.clearRect(0, 0, width, height);

  ink.save();
  ink.font = fontSpec(size, 400, stack);
  const paint = (dx: number, dy: number, colour: string) => {
    layout.lines.forEach((text, i) => {
      const baseline = top + layout.lineHeightPx * (i + 0.5) + size * 0.34;
      drawTrackedText(ink, text, x + dx, baseline + dy, layout.trackingPx, typography.align, colour);
    });
  };
  // Block shadow: the offset second pass of a two-colour poster press.
  for (let i = 8; i >= 1; i -= 1) paint(i * size * 0.0085, i * size * 0.0095, i === 8 ? '#120804' : '#4a160a');
  ink.shadowColor = 'rgba(255,214,150,0.45)'; ink.shadowBlur = size * 0.12;
  const face = ink.createLinearGradient(0, top, 0, top + layout.totalHeight);
  face.addColorStop(0, '#fbeecb'); face.addColorStop(0.55, '#f0d9a4'); face.addColorStop(1, '#e3bd7c');
  paint(0, 0, typography.color.toLowerCase() === '#ffffff' ? (face as unknown as string) : typography.color);
  ink.restore();

  if (ink !== ctx) {
    // Pits where the ink never took. Fixed per line so the type does not boil.
    ink.save();
    ink.globalCompositeOperation = 'destination-out';
    const specks = Math.round(260 * layout.lines.length);
    for (let i = 0; i < specks; i += 1) {
      const s = line.index * 31 + i;
      ink.globalAlpha = 0.25 + hashNoise(s * 3.3) * 0.55;
      const r = size * (0.004 + hashNoise(s * 5.1) ** 3 * 0.018);
      ink.beginPath();
      ink.arc(width * (0.1 + hashNoise(s * 1.7) * 0.8), top + hashNoise(s * 2.9) * layout.totalHeight, r, 0, Math.PI * 2);
      ink.fill();
    }
    ink.restore();
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = size * 0.22; ctx.shadowOffsetY = size * 0.08;
    ctx.drawImage(inkLayer, 0, 0);
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha *= alpha;
  const middle = typography.align === 'center' ? x : width / 2;
  const half = Math.min(width * 0.27, size * 4.5);
  rule(ctx, middle, top - size * 0.22, half, size * 0.62);
  rule(ctx, middle, top + layout.totalHeight + size * 0.22, half, size * 0.62);
  ctx.restore();
}

/* ------------------------------------------------------------ print damage */

function damage(ctx: C, width: number, height: number, dust: number, time: number, seed: number): void {
  if (dust <= 0.01) return;
  const unitPx = Math.min(width, height);
  // Dirt on the print: dark blobs, with the odd bright pinhole.
  const count = Math.round(8 + dust * 44);
  for (let i = 0; i < count; i += 1) {
    const x = hashNoise(seed * 3.1 + i * 1.7) * width;
    const y = hashNoise(seed * 5.3 + i * 2.9) * height;
    const r = unitPx * (0.0012 + hashNoise(seed + i * 7.7) ** 4 * 0.011);
    ctx.fillStyle = hashNoise(seed + i * 4.2) > 0.72 ? `rgba(255,246,222,${0.35 + dust * 0.45})` : `rgba(14,7,2,${0.4 + dust * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + hashNoise(i + seed)), hashNoise(i * 9.1) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tramline scratches that wander for a beat then jump.
  for (let s = 0; s < 4; s += 1) {
    const beat = Math.floor(time * (1.1 + s * 0.45)) + s * 57;
    if (hashNoise(beat * 1.9) > 0.25 + dust * 0.6) continue;
    const x = hashNoise(beat + 4.2) * width + (hashNoise(seed + s) - 0.5) * unitPx * 0.006;
    ctx.strokeStyle = s % 2 ? `rgba(20,10,4,${0.2 + dust * 0.4})` : `rgba(255,240,205,${0.15 + dust * 0.4})`;
    ctx.lineWidth = Math.max(1, unitPx * (0.0009 + hashNoise(beat) * 0.0016));
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (hashNoise(seed * 2) - 0.5) * unitPx * 0.02, height * 0.33, x - (hashNoise(seed * 3) - 0.5) * unitPx * 0.02, height * 0.66, x + (hashNoise(seed) - 0.5) * unitPx * 0.012, height);
    ctx.stroke();
  }
  // A hair caught in the gate.
  const hair = Math.floor(time * 2.5);
  if (hashNoise(hair * 6.1) < dust * 0.55) {
    let x = hashNoise(hair * 2.2) * width;
    let y = hashNoise(hair * 3.4) * height;
    ctx.strokeStyle = 'rgba(12,6,2,0.75)';
    ctx.lineWidth = Math.max(1, unitPx * 0.0018);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 0; i < 4; i += 1) {
      const nx = x + (hashNoise(hair + i * 1.3) - 0.5) * unitPx * 0.09;
      const ny = y + (hashNoise(hair + i * 2.7) - 0.5) * unitPx * 0.09;
      ctx.quadraticCurveTo(x + (hashNoise(hair + i) - 0.5) * unitPx * 0.08, y, nx, ny);
      x = nx; y = ny;
    }
    ctx.stroke();
  }
  // Changeover cue: the burnt dot projectionists watched for.
  if (time % 11 < 0.17) {
    const r = unitPx * 0.028;
    ctx.fillStyle = 'rgba(12,5,1,0.88)';
    ctx.strokeStyle = 'rgba(255,190,90,0.9)';
    ctx.lineWidth = r * 0.22;
    ctx.beginPath(); ctx.arc(width - r * 3, height * 0.075 + r * 2.4, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

/** Rounded projector aperture with black surround, or widescreen bars. */
function gate(ctx: C, width: number, height: number, letterbox: boolean, jitter: number): void {
  const unitPx = Math.min(width, height);
  const bar = letterbox ? height * 0.075 : unitPx * 0.018;
  const side = unitPx * 0.018;
  const r = unitPx * 0.045;
  const x0 = side + jitter; const x1 = width - side + jitter;
  const y0 = bar; const y1 = height - bar;
  ctx.fillStyle = '#060301';
  ctx.beginPath();
  ctx.rect(-5, -5, width + 10, height + 10);
  ctx.moveTo(x0 + r, y0);
  ctx.quadraticCurveTo(x0, y0, x0, y0 + r);
  ctx.lineTo(x0, y1 - r);
  ctx.quadraticCurveTo(x0, y1, x0 + r, y1);
  ctx.lineTo(x1 - r, y1);
  ctx.quadraticCurveTo(x1, y1, x1, y1 - r);
  ctx.lineTo(x1, y0 + r);
  ctx.quadraticCurveTo(x1, y0, x1 - r, y0);
  ctx.closePath();
  ctx.fill('evenodd');
}

export const filmGrain: LyricRenderer = {
  kind: 'lyric',
  id: 'film-grain',
  name: 'Film Grain',
  description: 'A 1960s western print: a worn wanted bill in spurred wood type, with film grain, scratches, gate weave and reel burns.',
  category: 'Editorial',
  fontStack: FACES.western,
  controls: [
    { key: 'scene', label: 'Scene', type: 'select', default: 'poster', options: [
      { value: 'poster', label: 'Wanted bill' },
      { value: 'frontier', label: 'Frontier dusk' },
      { value: 'card', label: 'Saloon title card' },
      { value: 'footage', label: 'My background, graded' },
    ] },
    { key: 'face', label: 'Type', type: 'select', default: 'western', options: [
      { value: 'western', label: 'Western wood type' },
      { value: 'wanted', label: 'Wanted poster' },
    ] },
    { key: 'grain', label: 'Grain', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.55, format: pct },
    { key: 'letterbox', label: 'Letterbox', type: 'switch', default: true },
    { key: 'flicker', label: 'Flicker', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: pct },
    { key: 'dust', label: 'Dust & scratches', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.55, format: pct },
    { key: 'weave', label: 'Gate weave', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.4, format: pct },
    { key: 'leak', label: 'Light leak', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: pct },
  ],
  defaultConfig: { scene: 'poster', face: 'western', grain: 0.55, letterbox: true, flicker: 0.35, dust: 0.55, weave: 0.4, leak: 0.35 },
  draw(frame) {
    const { ctx, width, height, audio, line, time, config } = frame;
    const scene = readString(config, 'scene', 'poster');
    const stack = FACES[readString(config, 'face', 'western')] ?? "'Rye', serif";
    const grain = readNumber(config, 'grain', 0.55);
    const flicker = frame.reduceMotion ? 0 : readNumber(config, 'flicker', 0.35);
    const dust = readNumber(config, 'dust', 0.55);
    const weave = frame.reduceMotion ? 0 : readNumber(config, 'weave', 0.4);
    const leak = readNumber(config, 'leak', 0.35);
    const letterbox = readBoolean(config, 'letterbox', true);
    const seed = Math.abs(Math.floor(time * 24));
    const poster = scene === 'poster';
    ensureFace(fontSpec(48, 400, poster ? FACES.wanted! : stack));

    const jx = (hashNoise(seed * 1.7) - 0.5) * weave * width * 0.006;
    const jy = (hashNoise(seed * 2.9) - 0.5) * weave * height * 0.008;

    ctx.save();
    ctx.translate(jx, jy);
    if (poster) drawWantedPoster(frame);
    else if (scene === 'card') titleCard(ctx, width, height);
    else if (scene === 'footage') {
      // Push whatever is underneath towards a faded sepia print.
      ctx.save();
      ctx.globalCompositeOperation = 'color';
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#9a6534';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#d9a56a';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else frontier(ctx, width, height, time);

    if (!poster && !line.upcoming && line.text.trim()) lettering(frame, stack);
    ctx.restore();

    // Vignette from the projector lens.
    const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.3, width / 2, height / 2, Math.hypot(width, height) * 0.56);
    vignette.addColorStop(0, 'rgba(20,9,2,0)');
    vignette.addColorStop(1, poster ? 'rgba(14,6,1,0.45)' : 'rgba(14,6,1,0.78)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    if (leak > 0.01) {
      // Reel burn creeping in from the edges, lifted by the music.
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const burnStrength = poster ? 0.35 : 1;
      for (const [side, speed, phase] of [[0, 0.31, 0], [1, 0.23, 2.4]] as const) {
        const pulse = unit(0.55 + 0.45 * Math.sin(time * speed * 2 + phase));
        const x = width * (side ? 1.02 : -0.02);
        const y = height * (0.5 + 0.35 * Math.sin(time * speed + phase));
        const r = Math.max(width, height) * 0.42;
        const burn = ctx.createRadialGradient(x, y, 0, x, y, r);
        burn.addColorStop(0, `rgba(255,190,80,${unit(leak * pulse * burnStrength * (0.7 + audio.level))})`);
        burn.addColorStop(0.45, `rgba(220,70,20,${leak * pulse * burnStrength * 0.4})`);
        burn.addColorStop(1, 'rgba(180,40,10,0)');
        ctx.fillStyle = burn;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.restore();
    }

    drawGrain(ctx, width, height, poster ? grain * 0.45 : grain, seed);

    if (flicker > 0.01) {
      const swing = (hashNoise(seed * 0.91) - 0.5) * flicker;
      ctx.fillStyle = swing > 0 ? `rgba(255,226,170,${swing * 0.2})` : `rgba(10,4,0,${-swing * 0.45})`;
      ctx.fillRect(0, 0, width, height);
    }

    damage(ctx, width, height, poster ? dust * 0.6 : dust, time, seed);
    // The bill has its own timber surround, so it skips the projector gate.
    if (!poster) gate(ctx, width, height, letterbox, jx * 0.5);
  },
};
