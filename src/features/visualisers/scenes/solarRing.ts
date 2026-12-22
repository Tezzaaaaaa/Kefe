import type { AudioBands, FrameBase } from '@/engine/contracts';
import { makeEffect } from '../visualiser';

/**
 * Solar Ring, ported from the reference `ring.html` grain study.
 *
 * The ring's silhouette comes from eight grainy source frames; the colour comes
 * from a dithered hue LUT computed every frame, and shrinking "echo" rings are
 * spawned on beats. Working at 300px keeps the per-pixel loop cheap while the
 * composition still scales to the stage.
 */
const SIZE = 300;
const FRAME_COUNT = 8;
const ANGLE_BINS = 160;
const ZONES = 12;
const TINTS_PER_ZONE = 8;

const frameUrl = (index: number) => `${import.meta.env.BASE_URL}visualisers/solar-ring/frame-${index}.png`;

let maps: Uint8Array[] | null = null;
let loading = false;
let source: HTMLCanvasElement | null = null;
let sourceContext: CanvasRenderingContext2D | null = null;
let imageData: ImageData | null = null;
let pixels: Uint32Array | null = null;
let lookup: Uint16Array | null = null;
let noise: Uint8Array | null = null;
const red = new Float32Array(ZONES * ANGLE_BINS * TINTS_PER_ZONE);
const green = new Float32Array(ZONES * ANGLE_BINS * TINTS_PER_ZONE);
const blue = new Float32Array(ZONES * ANGLE_BINS * TINTS_PER_ZONE);
const gamma = new Float32Array(256);

const state = {
  last: -1,
  phase: 0,
  hue: 16,
  hueTarget: 16,
  spread: 30,
  hueVelocity: 0,
  grainTime: 0,
  frame: 0,
  lastSpawn: -9,
  previousBass: 0,
  echoIndex: 0,
  bass: 0,
  mid: 0,
  treble: 0,
  bands: new Float32Array(64),
  echoes: [] as { t0: number; k: number }[],
};

function hsl(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

function setup(): boolean {
  if (maps) return true;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return false;
  if (loading) return false;
  loading = true;

  lookup = new Uint16Array(SIZE * SIZE);
  noise = new Uint8Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const dx = (x + 0.5 - SIZE / 2) / (SIZE / 2);
      const dy = (y + 0.5 - SIZE / 2) / (SIZE / 2);
      const i = y * SIZE + x;
      const r = Math.hypot(dx, dy);
      const a = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * 255.99);
      const z = Math.max(0, Math.min(11, Math.floor(((r - 0.45) / 0.5) * 12)));
      lookup[i] = (z * ANGLE_BINS + Math.floor((a * ANGLE_BINS) / 256)) << 3;
      noise[i] = (Math.random() * 8) | 0;
    }
  }

  source = document.createElement('canvas');
  source.width = SIZE;
  source.height = SIZE;
  sourceContext = source.getContext('2d');
  if (!sourceContext) return false;
  imageData = sourceContext.createImageData(SIZE, SIZE);
  pixels = new Uint32Array(imageData.data.buffer);

  const loaded: Uint8Array[] = [];
  let pending = FRAME_COUNT;
  const done = () => {
    pending -= 1;
    if (pending === 0) {
      maps = loaded;
      loading = false;
    }
  };
  for (let index = 0; index < FRAME_COUNT; index += 1) {
    const image = new Image();
    image.onload = () => {
      const scratch = document.createElement('canvas');
      scratch.width = SIZE;
      scratch.height = SIZE;
      const ctx = scratch.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        done();
        return;
      }
      ctx.drawImage(image, 0, 0, SIZE, SIZE);
      const data = ctx.getImageData(0, 0, SIZE, SIZE).data;
      const map = new Uint8Array(SIZE * SIZE);
      for (let i = 0; i < SIZE * SIZE; i += 1) map[i] = data[i * 4] ?? 0;
      loaded[index] = map;
      done();
    };
    image.onerror = done;
    image.src = frameUrl(index);
  }
  return false;
}

function analyse(time: number, audio: AudioBands, gain: number): void {
  const silent = audio.level < 0.015;
  const next = new Float32Array(64);
  let b: number;
  let m: number;
  let h: number;
  if (silent) {
    const beat = (time * 1.65) % 1;
    const kick = Math.pow(Math.max(0, 1 - beat * 2.2), 2);
    const off = Math.pow(Math.max(0, 1 - (((time * 1.65) + 0.5) % 1) * 4), 2) * 0.5;
    b = kick * 0.9;
    m = 0.35 + 0.3 * Math.sin(time * 2.1) + off;
    h = 0.25 + 0.25 * Math.sin(time * 7.3) + off * 0.4;
    for (let k = 0; k < 64; k += 1) {
      next[k] = Math.max(0, (0.5 + 0.5 * Math.sin(k * 0.5 + time * 3 + Math.sin(time * 1.3) * 2)) * (1 - k / 90) * (0.3 + kick * 0.7));
    }
  } else {
    const spectrum = audio.spectrum;
    const bin = (k: number) => spectrum[Math.min(spectrum.length - 1, Math.floor((k / 64) * spectrum.length))] ?? 0;
    b = Math.pow(audio.bass, 1.3) * gain;
    m = audio.mid * gain * 1.4;
    h = audio.treble * gain * 2.2;
    for (let k = 0; k < 64; k += 1) next[k] = Math.min(1, bin(k) * gain * 1.2);
  }
  const smooth = (current: number, target: number, rate: number) => current + (target - current) * rate;
  state.bass = smooth(state.bass, Math.min(1, b), b > state.bass ? 0.5 : 0.12);
  state.mid = smooth(state.mid, Math.min(1, m), 0.2);
  state.treble = smooth(state.treble, Math.min(1, h), 0.3);
  for (let k = 0; k < 64; k += 1) {
    state.bands[k] = smooth(state.bands[k] ?? 0, next[k] ?? 0, (next[k] ?? 0) > (state.bands[k] ?? 0) ? 0.45 : 0.15);
  }
}

function paintPlaceholder(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();
  ctx.fillStyle = '#0d0906';
  ctx.fillRect(0, 0, width, height);
  const size = Math.min(width, height) * 0.9;
  ctx.strokeStyle = 'rgba(255, 156, 64, 0.55)';
  ctx.lineWidth = Math.max(2, size * 0.03);
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export const solarRing = makeEffect({
  id: 'ring',
  name: 'Solar Ring',
  description: 'A grainy sun ring that pulses and sparks on every beat.',
  category: 'Rings & Ripples',
  controls: [
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'flow', label: 'Flow', type: 'slider', min: 0, max: 3, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'grain', label: 'Grain', type: 'slider', min: 0, max: 2.5, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'fade', label: 'Fade', type: 'slider', min: 0.5, max: 2, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0, max: 2.5, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'pulse', label: 'Pulse', type: 'slider', min: 0, max: 2.5, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'hue', label: 'Hue', type: 'slider', min: 0, max: 360, step: 1, default: 16, format: (v: number) => `${Math.round(v)}°` },
    { key: 'spread', label: 'Spread', type: 'slider', min: 0, max: 120, step: 1, default: 30, format: (v: number) => `${Math.round(v)}` },
    { key: 'echo', label: 'Echoes', type: 'slider', min: 0, max: 5, step: 1, default: 3, format: (v: number) => `${Math.round(v)}` },
    { key: 'tint', label: 'Tint', type: 'slider', min: 0, max: 90, step: 1, default: 28, format: (v: number) => `${Math.round(v)}` },
    { key: 'gain', label: 'Gain', type: 'slider', min: 0.5, max: 3, step: 0.05, default: 1.3, format: (v: number) => `${v.toFixed(2)}×` },
  ],
  draw(frame: FrameBase) {
    const { ctx, width, height } = frame;
    if (!setup() || !maps || !source || !sourceContext || !imageData || !pixels || !lookup || !noise) {
      paintPlaceholder(ctx, width, height);
      return;
    }

    const value = (key: string, fallback: number) => {
      const raw = frame.config[key];
      return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
    };
    const speed = value('speed', 1);
    const flow = value('flow', 1);
    const grain = value('grain', 1);
    const fade = value('fade', 1);
    const glow = value('glow', 1);
    const pulse = value('pulse', 1);
    const spread = value('spread', 30);
    const echoes = Math.round(value('echo', 3));
    const tint = value('tint', 28);
    const gain = value('gain', 1.3);

    const now = frame.time;
    let dt = state.last < 0 ? 0 : Math.min(0.05, Math.max(0, now - state.last));
    if (now < state.last || now - state.last > 0.5) dt = 0;
    state.last = now;
    analyse(now, frame.audio, gain);

    state.hueTarget = value('hue', 16);
    const ease = 1 - Math.exp(-dt * 6);
    const hueBefore = state.hue;
    state.hue += (state.hueTarget - state.hue) * ease;
    state.spread += (spread - state.spread) * (1 - Math.exp(-dt * 2.2));
    if (dt > 0) state.hueVelocity += ((state.hue - hueBefore) / dt - state.hueVelocity) * 0.15;
    state.phase += dt * (0.3 + state.bass * 1.2 * pulse) * flow * speed + state.hueVelocity * 0.012;

    const shift = (Math.random() * SIZE * SIZE) | 0;
    state.grainTime += dt * (9 + state.treble * 26) * speed;
    if (state.grainTime >= 1) {
      state.grainTime = 0;
      let next = 0;
      do {
        next = Math.floor(Math.random() * maps.length);
      } while (next === state.frame && maps.length > 1);
      state.frame = next;
    }

    const drift = Math.sin(now * 0.35) * 6;
    const effectiveSpread = 120 * Math.pow(state.spread / 120, 1.4);
    const radial = effectiveSpread * 0.07;
    const jitter = (9 + effectiveSpread * 0.15) * grain;

    for (let z = 0; z < ZONES; z += 1) {
      for (let a = 0; a < ANGLE_BINS; a += 1) {
        const angle = (a / ANGLE_BINS) * Math.PI * 2;
        const bandHue = state.hue + drift + effectiveSpread * 0.75 * Math.sin(angle + state.phase) * (0.7 + state.mid * 0.6 * pulse) + (z - 7) * radial;
        const bandIndex = Math.min(63, Math.floor(Math.abs(a / (ANGLE_BINS / 2 - 0.5) - 1) * 63.99));
        const bandEnergy = state.bands[bandIndex] ?? 0;
        for (let q = 0; q < TINTS_PER_ZONE; q += 1) {
          const hue = bandHue + ((q - 3.5) / 3.5) * jitter;
          const slot = ((z * ANGLE_BINS + a) << 3) + q;
          const lightness = Math.min(72, 50 + (state.bass * 9 + bandEnergy * 8) * pulse + 7 * Math.max(0, Math.cos(((hue - 250) * Math.PI) / 180)));
          const [r, g, b] = hsl(hue, 100, lightness);
          red[slot] = r;
          green[slot] = g;
          blue[slot] = b;
        }
      }
    }

    const [br, bg, bb] = hsl(state.hue + 12, 30, 13);
    const fadePower = fade * (1 - 0.3 * state.mid * pulse);
    for (let v = 0; v < 256; v += 1) {
      const intensity = Math.max(0, (v - 40) / 215);
      gamma[v] = Math.pow(intensity, fadePower);
    }

    const map = maps[state.frame % maps.length];
    if (!map) {
      paintPlaceholder(ctx, width, height);
      return;
    }
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      let k = i + shift;
      if (k >= SIZE * SIZE) k -= SIZE * SIZE;
      const v = gamma[map[i]!]!;
      const j = (lookup[i]! + noise[k]!) | 0;
      pixels[i] = (255 << 24) | (((bb + v * ((blue[j] ?? 0) - bb)) | 0) << 16) | (((bg + v * ((green[j] ?? 0) - bg)) | 0) << 8) | ((br + v * ((red[j] ?? 0) - br)) | 0);
    }
    sourceContext.putImageData(imageData, 0, 0);

    const size = Math.min(width, height) * 0.94;
    const left = (width - size) / 2;
    const top = (height - size) / 2;

    ctx.save();
    ctx.fillStyle = `rgb(${br},${bg},${bb})`;
    ctx.fillRect(0, 0, width, height);

    const beat = state.bass > 0.5 && state.previousBass <= 0.5;
    state.previousBass = state.bass;
    const pace = Math.max(speed, 0.2);
    if (state.echoes.length < echoes && ((beat && now - state.lastSpawn > 0.35 / pace) || now - state.lastSpawn > 1.8 / pace)) {
      state.echoes.push({ t0: now, k: state.echoIndex });
      state.echoIndex += 1;
      state.lastSpawn = now;
    }

    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(source, left, top, size, size);

    const life = 2.4 / pace;
    ctx.globalCompositeOperation = 'lighter';
    for (let n = state.echoes.length - 1; n >= 0; n -= 1) {
      const echo = state.echoes[n]!;
      const progress = (now - echo.t0) / life;
      if (progress >= 1 || n >= echoes + 2) {
        state.echoes.splice(n, 1);
        continue;
      }
      const echoSize = size * (1 - progress * 0.7);
      const offset = (size - echoSize) / 2;
      ctx.globalAlpha = 0.8 * Math.pow(1 - progress, 1.4) * Math.min(1, progress * 8);
      ctx.filter = `hue-rotate(${((echo.k % 3) + 1) * tint * (echo.k % 2 ? 1 : -1)}deg)`;
      ctx.drawImage(source, left + offset, top + offset, echoSize, echoSize);
    }
    ctx.filter = 'none';

    const glowAlpha = Math.min(1, (0.12 + state.bass * 0.55 * pulse) * glow);
    ctx.globalAlpha = glowAlpha;
    ctx.drawImage(source, left, top, size, size);
    ctx.restore();
  },
});
