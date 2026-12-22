import type { FrameBase, VisualiserRenderer } from '@/engine/contracts';
import { readBoolean, readNumber } from '@/engine/contracts';
import { makeEffect } from '../visualiser';
import { hourglassBloom } from './hourglass';

/**
 * Canvas ports of the two raster modes in `Hourglass bloom.html`: the flow-field
 * particle veins and the dot ribbon. The reference renders both into a small,
 * deliberately pixelated canvas that is scaled to the stage, so these ports do
 * the same — one cached offscreen surface per renderer, drawn at up to 960 px
 * and upscaled with smoothing disabled.
 */

const MAX_PARTICLES = 30000;
const GW = 80;
const GH = 80;

const pX = new Float32Array(MAX_PARTICLES);
const pY = new Float32Array(MAX_PARTICLES);
const pLife = new Float32Array(MAX_PARTICLES);
const pVelX = new Float32Array(MAX_PARTICLES);
const pVelY = new Float32Array(MAX_PARTICLES);
const pAge = new Float32Array(MAX_PARTICLES);
const noiseField = new Float32Array(GW * GH);
const ridgeField = new Float32Array(GW * GH);
const gradX = new Float32Array(GW * GH);
const gradY = new Float32Array(GW * GH);

let seeded = false;
let seed = 2463534242;

function random(): number {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
}

function hash2(i: number, j: number): number {
  const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let fx = x - i;
  let fy = y - j;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(i, j);
  const b = hash2(i + 1, j);
  const c = hash2(i, j + 1);
  const d = hash2(i + 1, j + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function buildField(phase: number, aspect: number): void {
  for (let j = 0; j < GH; j += 1) {
    for (let i = 0; i < GW; i += 1) {
      const x = ((i + 0.5) / GW) * aspect;
      const y = (j + 0.5) / GH;
      let total = 0;
      let amp = 0.55;
      let freq = 2.4;
      for (let octave = 0; octave < 3; octave += 1) {
        total +=
          amp *
          valueNoise(
            x * freq + phase * 0.07 * (octave + 1) + octave * 17.3,
            y * freq - phase * 0.05 * (octave + 1) + octave * 9.1,
          );
        amp *= 0.5;
        freq *= 2.1;
      }
      total /= 0.9625;
      noiseField[j * GW + i] = total;
      ridgeField[j * GW + i] = 1 - Math.abs(2 * total - 1);
    }
  }
  for (let j = 0; j < GH; j += 1) {
    for (let i = 0; i < GW; i += 1) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(GW - 1, i + 1);
      const j0 = Math.max(0, j - 1);
      const j1 = Math.min(GH - 1, j + 1);
      const gx = (noiseField[j * GW + i1]! - noiseField[j * GW + i0]!) * GW * 0.5;
      const gy = (noiseField[j1 * GW + i]! - noiseField[j0 * GW + i]!) * GH * 0.5;
      const magnitude = Math.sqrt(gx * gx + gy * gy) + 0.6;
      gradX[j * GW + i] = gx / magnitude;
      gradY[j * GW + i] = gy / magnitude;
    }
  }
}

function sample(field: Float32Array, fx: number, fy: number, i0: number, j0: number, i1: number, j1: number): number {
  return (
    (field[j0 * GW + i0]! * (1 - fx) + field[j0 * GW + i1]! * fx) * (1 - fy) +
    (field[j1 * GW + i0]! * (1 - fx) + field[j1 * GW + i1]! * fx) * fy
  );
}

interface Surface {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
}

function makeSurface(width: number, height: number): Surface | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx, width, height };
}

const veinsSurface: { current: Surface | null } = { current: null };
const veinsImage: { current: ImageData | null; width: number; height: number } = { current: null, width: 0, height: 0 };
const veinsState = { time: 0, bass: 0, mid: 0, treble: 0, level: 0 };
const ribbonSurface: { current: Surface | null } = { current: null };
const ribbonState = { phase: 0, time: 0 };
let ribbonSprites: { white: HTMLCanvasElement; teal: HTMLCanvasElement } | null = null;

function sprite(red: number, green: number, blue: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, `rgba(${red},${green},${blue},1)`);
  gradient.addColorStop(0.22, `rgba(${red},${green},${blue},.6)`);
  gradient.addColorStop(1, `rgba(${red},${green},${blue},0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return canvas;
}

function ensureSprites(): void {
  if (ribbonSprites) return;
  const white = sprite(255, 255, 255);
  const teal = sprite(70, 235, 215);
  if (white && teal) ribbonSprites = { white, teal };
}

function drawVeins(frame: FrameBase, withFrame: boolean): boolean {
  const { width, height, audio, reduceMotion } = frame;
  const renderWidth = Math.max(96, Math.min(960, Math.round(width)));
  const renderHeight = Math.max(64, Math.round((renderWidth * height) / Math.max(1, width)));
  if (!veinsSurface.current || veinsSurface.current.width !== renderWidth || veinsSurface.current.height !== renderHeight) {
    veinsSurface.current = makeSurface(renderWidth, renderHeight);
  }
  const surface = veinsSurface.current;
  if (!surface) return false;
  const ctx = surface.ctx;
  if (!veinsImage.current || veinsImage.width !== renderWidth || veinsImage.height !== renderHeight) {
    try {
      veinsImage.current = ctx.createImageData(renderWidth, renderHeight);
    } catch {
      return false;
    }
    veinsImage.width = renderWidth;
    veinsImage.height = renderHeight;
  }
  const image = veinsImage.current;
  const pixels = new Uint32Array(image.data.buffer);

  const time = reduceMotion ? 0 : frame.time;
  const rawDelta = veinsState.time === 0 ? 0.016 : time - veinsState.time;
  const delta = rawDelta > 0 && rawDelta < 0.1 ? rawDelta : 0.016;
  veinsState.time = time;

  const smoothing = 1 - Math.exp(-delta * 5);
  veinsState.bass += (Math.min(audio.bass, 1.2) - veinsState.bass) * smoothing;
  veinsState.mid += (Math.min(audio.mid, 1.2) - veinsState.mid) * smoothing;
  veinsState.treble += (Math.min(audio.treble, 1.2) - veinsState.treble) * smoothing;
  veinsState.level += (Math.min(audio.level, 1.2) - veinsState.level) * smoothing;
  const { bass, mid, treble: high, level } = veinsState;

  const speed = readNumber(frame.config, 'speed', 1);
  const count = Math.min(
    MAX_PARTICLES,
    Math.max(1000, Math.round(readNumber(frame.config, 'particles', 12000))),
  );
  const dotSize = Math.max(1, Math.round(readNumber(frame.config, 'dotSize', 1)));
  const pullStrength = readNumber(frame.config, 'pull', 1);
  const flowStrength = readNumber(frame.config, 'flow', 1);
  const punch = readNumber(frame.config, 'punch', 1);
  const mirror = readBoolean(frame.config, 'mirror', false);

  const margin = withFrame ? Math.round(Math.min(renderWidth, renderHeight) * 0.07) : 0;
  const rx = margin;
  const ry = margin;
  const rw = renderWidth - margin * 2;
  const rh = renderHeight - margin * 2;
  if (rw < 8 || rh < 8) return false;

  if (!seeded) {
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      pX[i] = random();
      pY[i] = random();
      pLife[i] = random() * 6;
    }
    seeded = true;
  }

  buildField(time * speed * (0.4 + mid * 0.9), rw / rh);

  pixels.fill(0);
  const dotBoost = dotSize + Math.round(Math.min(bass, 1) * punch * 0.7);
  const pull = 0.11 * pullStrength * (1 + bass * 0.4 * punch);
  const flow = 0.24 * flowStrength * (1 + bass * 0.9 * punch);
  const jitter = 0.3 + high * 0.6;
  const threshold = 0.88 - 0.1 * Math.min(bass, 1);
  const response = Math.min(1, delta * 5);
  const bright = ((Math.round((0.5 + 0.2 * Math.min(level, 1)) * 255) << 24) | 0xffffff) >>> 0;
  const faint = ((56 << 24) | 0xffffff) >>> 0;
  const brightDot = 0xffffffff;

  for (let i = 0; i < count; i += 1) {
    let x = pX[i]!;
    let y = pY[i]!;
    let sampleX = x;
    let sampleY = y;
    let flipX = 1;
    let flipY = 1;
    if (mirror) {
      if (x < 0.5) {
        sampleX = 1 - x;
        flipX = -1;
      }
      if (y < 0.5) {
        sampleY = 1 - y;
        flipY = -1;
      }
    }
    const u = Math.min(GW - 1.001, Math.max(0, sampleX * GW - 0.5));
    const v = Math.min(GH - 1.001, Math.max(0, sampleY * GH - 0.5));
    const i0 = u | 0;
    const j0 = v | 0;
    const i1 = i0 + 1;
    const j1 = j0 + 1;
    const ax = u - i0;
    const ay = v - j0;
    const gx = sample(gradX, ax, ay, i0, j0, i1, j1) * flipX;
    const gy = sample(gradY, ax, ay, i0, j0, i1, j1) * flipY;
    const field = sample(noiseField, ax, ay, i0, j0, i1, j1);
    const ridge = sample(ridgeField, ax, ay, i0, j0, i1, j1);
    const signed = Math.max(-1, Math.min(1, (0.5 - field) * 10));
    const targetX = gx * signed * pull + gy * flow + (random() - 0.5) * jitter;
    const targetY = gy * signed * pull - gx * flow + (random() - 0.5) * jitter;
    const vx = pVelX[i]! + (targetX - pVelX[i]!) * response;
    const vy = pVelY[i]! + (targetY - pVelY[i]!) * response;
    pVelX[i] = vx;
    pVelY[i] = vy;
    x += vx * delta;
    y += vy * delta;
    pAge[i] = pAge[i]! + delta;
    pLife[i] = pLife[i]! - delta;
    if (pLife[i]! <= 0 || x < 0 || x >= 1 || y < 0 || y >= 1) {
      x = random();
      y = random();
      pLife[i] = 1.5 + random() * 3.5;
      pAge[i] = 0;
      pVelX[i] = 0;
      pVelY[i] = 0;
    }
    pX[i] = x;
    pY[i] = y;
    const px = rx + ((x * rw) | 0);
    const py = ry + ((y * rh) | 0);
    let colour = bright;
    let size = dotSize;
    if (pAge[i]! < 0.4 || pLife[i]! < 0.4) {
      colour = faint;
    } else if (ridge > threshold) {
      colour = brightDot;
      size = dotBoost;
    }
    if (px + size > renderWidth || py + size > renderHeight) continue;
    if (size === 1) {
      pixels[py * renderWidth + px] = colour;
    } else {
      for (let yy = 0; yy < size; yy += 1) {
        const offset = (py + yy) * renderWidth + px;
        for (let xx = 0; xx < size; xx += 1) pixels[offset + xx] = colour;
      }
    }
  }

  ctx.putImageData(image, 0, 0);
  if (withFrame) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, Math.round(renderWidth / 640));
    ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
  }

  frame.ctx.save();
  frame.ctx.imageSmoothingEnabled = false;
  frame.ctx.drawImage(surface.canvas, 0, 0, width, height);
  frame.ctx.restore();
  return true;
}

const particlesControl = (defaultCount: number) =>
  ({
    key: 'particles',
    label: 'Particles',
    type: 'slider' as const,
    min: 4000,
    max: 30000,
    step: 1000,
    default: defaultCount,
    format: (value: number) => `${(value / 1000).toFixed(1)}k`,
  });

const speedControl = {
  key: 'speed',
  label: 'Motion speed',
  type: 'slider' as const,
  min: 0,
  max: 3,
  step: 0.01,
  default: 1,
  format: (value: number) => `${value.toFixed(2)}×`,
};

export const particleVeins: VisualiserRenderer = makeEffect({
  id: 'particle-veins',
  name: 'Particle Veins',
  description:
    'The reference flow field: thousands of dots dragged along drifting veins, flaring white where the ridges peak and surging with the beat.',
  category: 'Particles',
  controls: [
    particlesControl(12000),
    { key: 'dotSize', label: 'Dot size', type: 'slider', min: 1, max: 3, step: 0.1, default: 1, format: (v: number) => `${v.toFixed(1)} px` },
    { key: 'flow', label: 'Flow along veins', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: (v: number) => v.toFixed(2) },
    { key: 'pull', label: 'Pull into veins', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: (v: number) => v.toFixed(2) },
    { key: 'punch', label: 'Beat punch', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: (v: number) => v.toFixed(2) },
    { key: 'mirror', label: 'Mirror all sides', type: 'switch', default: false },
    { key: 'frame', label: 'Frame', type: 'switch', default: false },
    speedControl,
  ],
  draw(frame) {
    drawVeins(frame, readBoolean(frame.config, 'frame', false));
  },
});

export const bloomVeins: VisualiserRenderer = {
  ...hourglassBloom,
  id: 'bloom-veins',
  name: 'Bloom + Veins',
  description:
    'The reference layered mode: the hourglass bloom behind a live field of particles, both driven by the same analyser.',
  category: 'Gradients',
  controls: [...hourglassBloom.controls, particlesControl(9000)],
  defaultConfig: { ...hourglassBloom.defaultConfig, particles: 9000 },
  draw(frame) {
    hourglassBloom.draw(frame);
    drawVeins(frame, false);
  },
};

export const dotRibbon: VisualiserRenderer = makeEffect({
  id: 'dot-ribbon',
  name: 'Dot Ribbon',
  description:
    'The reference ribbon: a twisted band of glowing dots sweeping across the stage, with a teal wavefront riding its edge.',
  category: 'Particles',
  controls: [
    { key: 'columns', label: 'Ribbon columns', type: 'slider', min: 60, max: 320, step: 1, default: 170, format: (v: number) => `${Math.round(v)}` },
    { key: 'twists', label: 'Ribbon twists', type: 'slider', min: 0.25, max: 2, step: 0.01, default: 0.5, format: (v: number) => v.toFixed(2) },
    { key: 'amplitude', label: 'Ribbon width', type: 'slider', min: 0.1, max: 0.45, step: 0.01, default: 0.22, format: (v: number) => v.toFixed(2) },
    { key: 'dotSize', label: 'Dot size', type: 'slider', min: 1, max: 3, step: 0.1, default: 1, format: (v: number) => `${v.toFixed(1)} px` },
    { key: 'punch', label: 'Beat punch', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: (v: number) => v.toFixed(2) },
    speedControl,
  ],
  draw(frame) {
    drawRibbon(frame);
  },
});

function drawRibbon(frame: FrameBase): boolean {
  const { width, height, audio, reduceMotion } = frame;
  const renderWidth = Math.max(96, Math.min(1100, Math.round(width)));
  const renderHeight = Math.max(64, Math.round((renderWidth * height) / Math.max(1, width)));
  if (!ribbonSurface.current || ribbonSurface.current.width !== renderWidth || ribbonSurface.current.height !== renderHeight) {
    ribbonSurface.current = makeSurface(renderWidth, renderHeight);
  }
  const surface = ribbonSurface.current;
  if (!surface) return false;
  ensureSprites();
  if (!ribbonSprites) return false;
  const ctx = surface.ctx;

  const time = reduceMotion ? 0 : frame.time;
  const delta = ribbonState.time === 0 ? 0.016 : Math.min(0.05, Math.max(0, time - ribbonState.time));
  ribbonState.time = time;
  const speed = readNumber(frame.config, 'speed', 1);
  const bass = Math.min(audio.bass, 1.2);
  const mid = Math.min(audio.mid, 1.2);
  const high = Math.min(audio.treble, 1.2);
  const level = Math.min(audio.level, 1.2);
  const punch = readNumber(frame.config, 'punch', 1);
  ribbonState.phase = (ribbonState.phase + delta * speed * (0.05 + 0.12 * mid + 0.05 * bass)) % 1;

  const columns = Math.max(20, Math.round(readNumber(frame.config, 'columns', 170)));
  const rows = 26;
  const amplitude = readNumber(frame.config, 'amplitude', 0.22) * renderHeight * (1 + 0.3 * Math.min(bass, 1) * punch);
  const twists = readNumber(frame.config, 'twists', 0.5) * Math.PI * 2;
  const spacing = (renderWidth * 1.3) / columns;
  const base = Math.max(1, 0.0016 * Math.min(renderWidth, renderHeight) * (readNumber(frame.config, 'dotSize', 1) / 1.4)) * (1 + 0.35 * Math.min(bass, 1) * punch);
  const clock = time * 3;

  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, renderWidth, renderHeight);
  const haze = ctx.createRadialGradient(
    renderWidth / 2,
    renderHeight / 2,
    0,
    renderWidth / 2,
    renderHeight / 2,
    renderWidth * 0.6,
  );
  haze.addColorStop(0, `rgba(12,70,70,${(0.16 + 0.14 * Math.min(level, 1)).toFixed(3)})`);
  haze.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, renderWidth, renderHeight);
  ctx.globalCompositeOperation = 'lighter';

  for (let i = 0; i < columns; i += 1) {
    const x = -0.15 * renderWidth + (i + 0.5) * spacing;
    const theta = twists * (x / renderWidth) + ribbonState.phase * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const centreY =
      renderHeight * 0.5 + renderHeight * 0.02 * Math.sin(Math.PI * 2 * (x / renderWidth) * 0.6 + ribbonState.phase * Math.PI * 2);
    const edge = 1 - Math.abs(cos);
    const edgeAlpha = 0.35 + edge * edge * 1.1;
    for (let j = 0; j < rows; j += 1) {
      const along = -1 + (2 * j) / (rows - 1);
      const dotX = x + along * amplitude * sin * 0.08;
      const dotY = centreY + along * amplitude * cos;
      const depth = along * sin;
      if (dotX < -20 || dotX > renderWidth + 20) continue;
      const orb = hash2(i + 7, j * 3.1) > 0.992;
      const radius =
        base *
        (orb ? 3.4 + 2.2 * Math.max(0, Math.sin(clock + i * 0.7)) * (0.4 + high) : 1) *
        (0.85 + 0.3 * depth);
      const alpha = Math.min(1, (orb ? 0.95 : 0.5 + 0.4 * (depth * 0.5 + 0.5)) * (0.7 + 0.5 * edgeAlpha) * (0.65 + 0.5 * Math.min(level, 1)));
      const drawSize = radius * 3.2;
      const tealMix = orb ? 0 : Math.min(1, Math.max(0, (edge - 0.2) / 0.5));
      if (tealMix < 0.99) {
        ctx.globalAlpha = alpha * (1 - tealMix);
        ctx.drawImage(ribbonSprites.white, dotX - drawSize, dotY - drawSize, 2 * drawSize, 2 * drawSize);
      }
      if (tealMix > 0.01) {
        ctx.globalAlpha = alpha * tealMix;
        ctx.drawImage(ribbonSprites.teal, dotX - drawSize, dotY - drawSize, 2 * drawSize, 2 * drawSize);
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  frame.ctx.save();
  frame.ctx.imageSmoothingEnabled = false;
  frame.ctx.drawImage(surface.canvas, 0, 0, width, height);
  frame.ctx.restore();
  return true;
}
