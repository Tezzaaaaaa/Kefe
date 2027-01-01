/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/no-explicit-any, @typescript-eslint/ban-ts-comment */
// @ts-nocheck
/**
 * Monobloom suite — ported verbatim from the supplied reference HTML.
 *
 * The suite ships five audio-reactive visualisers (Tunnel, Flow field, Light
 * processes, Glass lens, Liquid bloom) that share one audio engine and one
 * settings dock. Each is registered here as its own VisualiserRenderer and keeps
 * its original rendering maths, spectrum response and control set.
 *
 * The only adaptations are the audio source and state ownership:
 *  - instead of the suite's own Web Audio engine, every draw() reads the shared
 *    AudioBands Kefe passes in;
 *  - all persistent state (canvases, particles, the WebGL paint engine, …) lives
 *    per output canvas so the suite can run as a registered renderer with live
 *    previews, an inspector and project integration — exactly as the other
 *    ported suites behave.
 */
import type { FrameBase, VisualiserRenderer } from '@/engine/contracts';
import { makeEffect } from '../visualiser';

type Mode = 'tunnel' | 'flow' | 'light' | 'glass' | 'liquid';

const ALL = 'tunnel flow light glass liquid';
const D2 = 'tunnel flow light glass';

/* Full default settings — identical to the reference suite. */
const DEFAULT_S: Record<string, any> = {
  mode: 'tunnel', segments: 24, items: 12, speed: 1, size: 1.1, lines: 0.8,
  fcount: 1800, fspeed: 1, ftrail: 0.9, fswirl: 1,
  lcurves: 46, llens: 9, ldot: 1, lwarp: 1,
  gsize: 0.47, gmag: 1.25, gedge: 1, grim: 1, gchroma: 1,
  lbhue: 0, lbgrad: 0, lbpal: 0, lblens: false,
  spin: 0.15, react: 1, smooth: 0.6, zoom: 1, brightness: 1, contrast: 1.05, grain: 0.05, trail: 0, glow: 0,
  gain: 1, bass: 1, mid: 1, treble: 1, volume: 0.9, autogain: true, loop: true, idle: true,
  tint: '#ffffff',
  lensText: 'Yale Photo\nPop Up\nLecture Series\n\npresents',
};

/* The reference SLIDERS table, unchanged. Each entry:
   [id, label, min, max, step, modes, tab]. */
const SLIDERS: [string, string, number, number, number, string, string][] = [
  ['segments', 'Segments', 8, 48, 2, 'tunnel', 'shape'],
  ['items', 'Rings', 4, 20, 1, 'tunnel', 'shape'],
  ['speed', 'Tunnel speed', 0, 3, 0.01, 'tunnel', 'shape'],
  ['size', 'Element size', 0.4, 2, 0.01, 'tunnel', 'shape'],
  ['lines', 'Line density', 0, 1, 0.01, 'tunnel', 'shape'],
  ['fcount', 'Particles', 200, 4000, 100, 'flow', 'shape'],
  ['fspeed', 'Speed', 0.1, 3, 0.01, 'flow', 'shape'],
  ['ftrail', 'Trail length', 0.5, 0.98, 0.01, 'flow', 'shape'],
  ['fswirl', 'Swirl scale', 0.3, 2.5, 0.01, 'flow', 'shape'],
  ['lcurves', 'Curve layers', 10, 90, 1, 'light', 'shape'],
  ['llens', 'Lens count', 3, 20, 1, 'light', 'shape'],
  ['ldot', 'Dot size', 1, 4, 0.5, 'light', 'shape'],
  ['lwarp', 'Spectrum warp', 0, 2, 0.01, 'light', 'shape'],
  ['gsize', 'Lens size', 0.15, 0.5, 0.01, 'glass', 'shape'],
  ['gmag', 'Magnification', 1, 5, 0.01, 'glass', 'shape'],
  ['gedge', 'Rim distortion', 0.3, 1.5, 0.01, 'glass', 'shape'],
  ['grim', 'Dark rim', 0, 2, 0.01, 'glass', 'shape'],
  ['gchroma', 'Colour split', 0, 3, 0.01, 'glass', 'shape'],
  ['spin', 'Rotation', -2, 2, 0.01, 'tunnel', 'motion'],
  ['react', 'Reaction', 0, 2, 0.01, 'tunnel', 'motion'],
  ['smooth', 'Smoothing', 0, 0.95, 0.01, D2, 'motion'],
  ['zoom', 'Scale', 0.5, 1.4, 0.01, 'tunnel', 'motion'],
  ['brightness', 'Brightness', 0.5, 1.6, 0.01, ALL, 'look'],
  ['contrast', 'Contrast', 0.6, 1.8, 0.01, ALL, 'look'],
  ['grain', 'Grain', 0, 1, 0.01, D2, 'look'],
  ['trail', 'Trails', 0, 0.9, 0.01, 'tunnel', 'look'],
  ['glow', 'Glow', 0, 1, 0.01, 'tunnel flow light', 'look'],
  ['lbhue', 'Hue shift', 0, 360, 1, 'liquid', 'look'],
  ['lbgrad', 'Hue gradient', 0, 100, 1, 'liquid', 'look'],
  ['gain', 'Input gain', 0, 3, 0.01, ALL, 'audio'],
  ['bass', 'Bass', 0, 2, 0.01, D2, 'audio'],
  ['mid', 'Mid', 0, 2, 0.01, D2, 'audio'],
  ['treble', 'Treble', 0, 2, 0.01, D2, 'audio'],
  ['volume', 'Volume', 0, 1, 0.01, ALL, 'audio'],
];

const TINTS: [string, string][] = [
  ['#ffffff', 'Mono'], ['#bfd8ff', 'Cool'], ['#ffd9ab', 'Warm'], ['#ff6a62', 'Red'], ['#a8ffd0', 'Mint'],
];

/* Liquid-bloom colour palettes (matches the reference suite's picker). */
const LB_PALETTES = ['Tangerine', 'Orchid', 'Lagoon'];

/* ---------------------------------- helpers --------------------------------- */
function clamp(x: number, a: number, b: number) { return x < a ? a : x > b ? b : x; }

const PAT = [2, 4, 1, 2, 3, 5, 2, 0, 3, 1, 4, 2];

/* ----------------------------------- state ---------------------------------- */
interface MBState {
  canvas: HTMLCanvasElement;
  mode: Mode;
  scene: HTMLCanvasElement;
  sctx: CanvasRenderingContext2D;
  gl: HTMLCanvasElement;
  gctx: CanvasRenderingContext2D;
  noise: HTMLCanvasElement;
  noisePat: CanvasPattern | null;
  SRC: HTMLCanvasElement;
  sg: CanvasRenderingContext2D;
  sd: Uint8ClampedArray | null;
  skey: string;
  LC: HTMLCanvasElement;
  lg: CanvasRenderingContext2D;
  lim: ImageData;
  nz: Float32Array;
  lcx: number; lcy: number; tx: number; ty: number; drag: boolean; idle: number; gt: number;
  gimg: HTMLImageElement | null; gimgN: number; gOx: number; gOy: number; gS: number;
  W: number; H: number; dpr: number; clearScene: boolean;
  rot: number; rotG: number; pos: number;
  items: { t: number; ty: number; k: number }[];
  pts: { x: number; y: number; a: number }[];
  flowT: number; lightPh: number;
  A: { bass: number; mid: number; treb: number; bins: Float32Array };
  raw: Float32Array; spec: Float32Array;
  pk: { b: number; m: number; t: number; a: number };
  S: Record<string, any>;
  last: number; live: boolean; reduceMotion: boolean;
  lensText: string;
  liquid: any;
}

const states = new WeakMap<HTMLCanvasElement, MBState>();

function regen(state: MBState) {
  const S = state.S;
  const items = state.items;
  items.length = 0;
  const n = Math.round(S.items);
  for (let i = 0; i < n; i++) items.push({ t: i / n, ty: PAT[i % PAT.length], k: (i * 0.618) % 1 });
}

function initParticles(state: MBState) {
  const pts: { x: number; y: number; a: number }[] = [];
  for (let i = 0; i < 4000; i++) pts.push({ x: Math.random() * state.W, y: Math.random() * state.H, a: Math.random() });
  state.pts = pts;
}

function createState(canvas: HTMLCanvasElement, mode: Mode): MBState {
  const scene = document.createElement('canvas');
  const sctx = scene.getContext('2d')!;
  const gl = document.createElement('canvas');
  const gctx = gl.getContext('2d')!;
  const noise = document.createElement('canvas');
  noise.width = noise.height = 256;
  const nctx = noise.getContext('2d')!;
  const nim = nctx.createImageData(256, 256);
  for (let i = 0; i < nim.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 150;
    nim.data[i] = nim.data[i + 1] = nim.data[i + 2] = v;
    nim.data[i + 3] = 255;
  }
  nctx.putImageData(nim, 0, 0);
  const noisePat = sctx.createPattern(noise, 'repeat');

  const SRC = document.createElement('canvas'); SRC.width = SRC.height = 1200;
  const sg = SRC.getContext('2d', { willReadFrequently: true })!;
  const LC = document.createElement('canvas'); LC.width = LC.height = 400;
  const lg = LC.getContext('2d')!;
  const lim = lg.createImageData(400, 400);

  const NZ = 256;
  const nz = new Float32Array(NZ * NZ);
  let sdd = 7;
  const rnd = () => { sdd = (sdd * 16807) % 2147483647; return sdd / 2147483647; };
  [[16, 0.55], [32, 0.3], [64, 0.15]].forEach((o) => {
    const n = o[0]; const gr: number[] = [];
    for (let i = 0; i < n * n; i++) gr.push(rnd());
    for (let y = 0; y < NZ; y++) for (let x = 0; x < NZ; x++) {
      const fx = (x / NZ) * n, fy = (y / NZ) * n, xi = fx | 0, yi = fy | 0;
      let ax = fx - xi, ay = fy - yi;
      ax = ax * ax * (3 - 2 * ax); ay = ay * ay * (3 - 2 * ay);
      const x1 = (xi + 1) % n, y1 = (yi + 1) % n;
      nz[y * NZ + x] += ((gr[yi * n + xi] * (1 - ax) + gr[yi * n + x1] * ax) * (1 - ay) + (gr[y1 * n + xi] * (1 - ax) + gr[y1 * n + x1] * ax) * ay) * o[1];
    }
  });

  const state: MBState = {
    canvas, mode,
    scene, sctx, gl, gctx, noise, noisePat: noisePat,
    SRC, sg, sd: null, skey: '',
    LC, lg, lim, nz,
    lcx: 0.5, lcy: 0.5, tx: 0.5, ty: 0.5, drag: false, idle: 0, gt: 0,
    gimg: null, gimgN: 0, gOx: 0, gOy: 0, gS: 1,
    W: 0, H: 0, dpr: 1, clearScene: true,
    rot: 0, rotG: 0, pos: 0,
    items: [], pts: [], flowT: 0, lightPh: 0,
    A: { bass: 0, mid: 0, treb: 0, bins: new Float32Array(64) },
    raw: new Float32Array(64), spec: new Float32Array(64),
    pk: { b: 0.1, m: 0.1, t: 0.1, a: 0.1 },
    S: { ...DEFAULT_S, mode },
    last: 0, live: false, reduceMotion: false,
    lensText: DEFAULT_S.lensText,
    liquid: null,
  };
  regen(state);
  if (mode === 'liquid') state.liquid = createLiquid(state);
  if (mode === 'glass') attachGlassPointer(state);
  return state;
}

function getState(canvas: HTMLCanvasElement, mode: Mode): MBState {
  let st = states.get(canvas);
  if (st && st.mode !== mode) {
    // A canvas is bound to a single visualiser; if it was reused for a different
    // mode, rebuild so its internal engine matches.
    states.delete(canvas);
    st = undefined;
  }
  if (!st) {
    st = createState(canvas, mode);
    states.set(canvas, st);
  }
  return st;
}

function attachGlassPointer(state: MBState) {
  const cv = state.canvas;
  if (typeof cv.addEventListener !== 'function') return;
  const gmv = (e: any) => {
    const q = cv.getBoundingClientRect();
    const px = ((e.clientX - q.left) / q.width) * state.W;
    const py = ((e.clientY - q.top) / q.height) * state.H;
    state.tx = Math.min(1, Math.max(0, (px - state.gOx) / state.gS));
    state.ty = Math.min(1, Math.max(0, (py - state.gOy) / state.gS));
  };
  cv.addEventListener('pointerdown', (e: any) => { state.drag = true; state.idle = 0; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* noop */ } gmv(e); });
  cv.addEventListener('pointermove', (e: any) => { if (state.drag || e.pointerType === 'mouse') { state.idle = 0; gmv(e); } });
  ['pointerup', 'pointercancel'].forEach((n: string) => cv.addEventListener(n, () => { state.drag = false; }));
}

function resize(state: MBState, w: number, h: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rw = Math.max(2, Math.floor(w));
  const rh = Math.max(2, Math.floor(h));
  if (rw === state.W && rh === state.H && dpr === state.dpr) return;
  state.W = rw; state.H = rh; state.dpr = dpr;
  state.scene.width = rw; state.scene.height = rh;
  state.gl.width = Math.max(2, Math.floor(rw / 6)); state.gl.height = Math.max(2, Math.floor(rh / 6));
  state.clearScene = true;
  state.sctx.fillStyle = '#000';
  state.sctx.fillRect(0, 0, rw, rh);
  if (state.S.mode === 'flow') initParticles(state);
}

/* ----------------------------- audio analysis ------------------------------ */
function analyse(state: MBState, audio: any, t: number, dt: number) {
  const S = state.S, A = state.A, raw = state.raw, pk = state.pk;
  const live = !!(audio.bass > 1e-4 || audio.mid > 1e-4 || audio.treble > 1e-4 || audio.level > 1e-4);
  let rb = 0, rm = 0, rt = 0;
  if (live) {
    rb = clamp(audio.bass, 0, 1.6);
    rm = clamp(audio.mid, 0, 1.6);
    rt = clamp(audio.treble, 0, 1.6);
    const sp = audio.spectrum;
    for (let i = 0; i < 64; i++) {
      const u = i / 63;
      const idx = Math.min(sp.length - 1, Math.max(0, Math.round(u * (sp.length - 1))));
      raw[i] = sp[idx] || 0;
    }
  } else if (S.idle) {
    rb = 0.28 + 0.16 * Math.sin(t * 1.3);
    rm = 0.22 + 0.1 * Math.sin(t * 0.7 + 1);
    rt = 0.16 + 0.1 * Math.sin(t * 2.1);
    for (let j = 0; j < 64; j++) raw[j] = 0.2 + 0.14 * Math.sin(j * 0.35 + t * 1.1);
  } else {
    rb = rm = rt = 0; raw.fill(0);
  }

  let nb = rb, nm = rm, nt = rt, na = 1;
  if (live && S.autogain) {
    pk.b = Math.max(pk.b * 0.9993, rb, 0.07);
    pk.m = Math.max(pk.m * 0.9993, rm, 0.07);
    pk.t = Math.max(pk.t * 0.9993, rt, 0.05);
    let mx = 0; for (let k = 0; k < 64; k++) if (raw[k] > mx) mx = raw[k];
    pk.a = Math.max(pk.a * 0.9993, mx, 0.07);
    nb = rb / pk.b; nm = rm / pk.m; nt = rt / pk.t; na = 1 / pk.a;
  } else if (live) {
    nb = rb * 1.6; nm = rm * 1.8; nt = rt * 2.4; na = 1.8;
  }

  const g = S.gain;
  const at = 1 - S.smooth * 0.6;
  const rl = 1 - S.smooth * 0.92;
  const tb = clamp(nb * g * S.bass, 0, 1.6);
  const tm = clamp(nm * g * S.mid, 0, 1.6);
  const tt = clamp(nt * g * S.treble, 0, 1.6);
  A.bass += (tb - A.bass) * (tb > A.bass ? at : rl);
  A.mid += (tm - A.mid) * (tm > A.mid ? at : rl);
  A.treb += (tt - A.treb) * (tt > A.treb ? at : rl);
  for (let q = 0; q < 64; q++) {
    const tv = clamp(raw[q] * (live ? na : 1) * g, 0, 1.5);
    A.bins[q] += (tv - A.bins[q]) * (tv > A.bins[q] ? at : rl);
  }
}

/* ----------------------------- shape drawing ------------------------------- */
function hexPath(g: CanvasRenderingContext2D, x: number, y: number, s: number, r: number) {
  g.beginPath();
  for (let j = 0; j < 6; j++) { const a = r + j * Math.PI / 3; g[j ? 'lineTo' : 'moveTo'](x + Math.cos(a) * s, y + Math.sin(a) * s); }
  g.closePath();
}
function poly(g: CanvasRenderingContext2D, p: number[][]) {
  g.beginPath();
  g.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]);
  g.closePath();
}
function shapeItem(g: CanvasRenderingContext2D, it: any, s: number, al: number, lw: number, mo: number, tr: number) {
  const ty = it.ty;
  const W1 = 'rgba(255,255,255,', G = 'rgba(150,150,150,';
  if (ty === 0) {
    const filled = it.k > 0.5;
    poly(g, [[-1.5 * s, 0], [-0.75 * s, -0.95 * s], [0.75 * s, -0.95 * s], [1.5 * s, 0], [0.75 * s, 0.95 * s], [-0.75 * s, 0.95 * s]]);
    g.fillStyle = filled ? 'rgba(232,232,232,' + al * 0.94 + ')' : 'rgba(0,0,0,' + al * 0.92 + ')';
    g.fill();
    g.strokeStyle = W1 + al * (0.7 + 0.3 * tr) + ')'; g.lineWidth = lw * 1.5; g.stroke();
    const C = [[-0.95 * s, 0], [0.35 * s, -0.58 * s], [0.35 * s, 0.58 * s]];
    for (let i = 0; i < 3; i++) {
      hexPath(g, C[i][0], C[i][1], 0.5 * s, 0);
      if (filled) { g.fillStyle = 'rgba(8,8,8,' + al * 0.92 + ')'; g.fill(); g.strokeStyle = G + al * 0.8 + ')'; }
      else g.strokeStyle = W1 + al * 0.85 + ')';
      g.lineWidth = lw; g.stroke();
      if (i < 2) { hexPath(g, C[i][0], C[i][1], 0.2 * s, 0); g.fillStyle = W1 + al * 0.95 + ')'; g.fill(); }
    }
  } else if (ty === 1) {
    g.lineWidth = lw * (1.2 + mo * 0.9); g.strokeStyle = W1 + al * (0.45 + 0.45 * mo) * (0.6 + 0.4 * tr) + ')';
    const w1 = g.lineWidth, st = g.strokeStyle;
    for (let j = 0; j < 4; j++) {
      const x = -1.6 * s + j * 0.85 * s;
      g.beginPath(); g.moveTo(x, -0.75 * s); g.lineTo(x + 0.6 * s, 0); g.lineTo(x, 0.75 * s);
      g.strokeStyle = 'rgba(0,0,0,' + Math.min(1, al * 1.1) + ')'; g.lineWidth = w1 * 2.2; g.stroke();
      g.strokeStyle = st; g.lineWidth = w1; g.stroke();
    }
    g.strokeStyle = G + al * 0.4 + ')'; g.lineWidth = lw * 0.7; g.beginPath(); g.moveTo(-2 * s, 0); g.lineTo(2.2 * s, 0); g.stroke();
  } else if (ty === 2) {
    const rh = 0.78 * s, sp = 1.732 * rh;
    for (let k = -1; k <= 1; k += 2) {
      hexPath(g, k * sp / 2, 0, rh, Math.PI / 6);
      g.fillStyle = 'rgba(0,0,0,' + al * 0.85 + ')'; g.fill();
      g.strokeStyle = W1 + al * (0.7 + 0.3 * tr) + ')'; g.lineWidth = lw * 1.2; g.stroke();
    }
    g.fillStyle = G + al * 0.8 + ')'; g.beginPath();
    g.arc(-sp / 2, 0, Math.max(0.6, rh * 0.13), 0, 6.2832); g.arc(sp / 2, 0, Math.max(0.6, rh * 0.13), 0, 6.2832); g.fill();
  } else if (ty === 3) {
    poly(g, [[1.3 * s, 0], [-0.5 * s, -0.58 * s], [-0.1 * s, 0], [-0.5 * s, 0.58 * s]]);
    g.fillStyle = W1 + al * 0.95 + ')'; g.fill();
    g.beginPath(); g.arc(-1.4 * s, 0, Math.max(0.6, s * 0.07), 0, 6.2832); g.fill();
  } else if (ty === 4) {
    g.fillStyle = W1 + al * (0.5 + 0.5 * tr) + ')';
    for (let d = -1; d <= 1; d++) { g.beginPath(); g.arc(d * 1.2 * s, 0, Math.max(0.7, s * 0.07), 0, 6.2832); g.fill(); }
  } else {
    hexPath(g, 0, 0, 1.5 * s, 0); g.strokeStyle = G + al * 0.6 + ')'; g.lineWidth = lw; g.stroke();
    hexPath(g, 0, 0, 1.0 * s, 0); g.strokeStyle = G + al * 0.35 + ')'; g.stroke();
  }
}

/* ------------------------------- tunnnel ----------------------------------- */
function drawTunnel(g: CanvasRenderingContext2D, t: number, dt: number, state: MBState) {
  const W = state.W, H = state.H, dpr = state.dpr, S = state.S, A = state.A;
  const cx = W / 2, cy = H / 2, rmax = Math.max(W, H) / 2 * 1.05 * S.zoom, N = Math.round(S.segments), half = Math.PI / N, u = dpr, TAU = Math.PI * 2;
  state.pos += dt * S.speed * (0.05 + A.bass * 0.4 * S.react);
  state.rotG += dt * S.spin * (0.08 + A.mid * 0.5);
  if (state.items.length !== Math.round(S.items)) regen(state);
  const mo = 0.5 + 0.5 * Math.sin(t * 0.33);
  const shear = Math.sin(t * 0.21) * 0.4 + A.bass * 0.1 * S.react;
  const lean = 0.16 * Math.sin(t * 0.27);
  const tr = Math.min(1, A.treb);
  g.setTransform(1, 0, 0, 1, 0, 0); g.lineCap = 'butt'; g.lineJoin = 'miter'; g.miterLimit = 4;
  const offs = [0.12, -0.12, 0.36, -0.36, 0.6, -0.6, 0.85, -0.85], nl = Math.ceil(8 * S.lines);
  if (nl > 0) {
    g.beginPath();
    for (let k = 0; k < N; k++) {
      const ac = state.rotG + k * 2 * half;
      for (let j = 0; j < nl; j++) {
        const a1 = ac + offs[j] * half, a2 = a1 + shear * half * (1 + j * 0.15), r1 = rmax * 0.07;
        g.moveTo(cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1);
        g.lineTo(cx + Math.cos(a2) * rmax * 1.05, cy + Math.sin(a2) * rmax * 1.05);
      }
    }
    g.strokeStyle = 'rgba(255,255,255,' + (0.5 + 0.3 * tr) + ')'; g.lineWidth = 1.1 * u; g.stroke();
  }
  g.beginPath();
  for (let k2 = 0; k2 < N; k2++) {
    const a2c = -state.rotG * 1.4 + k2 * 2 * half, wd = half * 0.2, ra = rmax * 0.065, rb = rmax * (0.115 + A.bass * 0.02 * S.react);
    g.moveTo(cx + Math.cos(a2c - wd) * ra, cy + Math.sin(a2c - wd) * ra);
    g.lineTo(cx + Math.cos(a2c) * rb, cy + Math.sin(a2c) * rb);
    g.lineTo(cx + Math.cos(a2c + wd) * ra, cy + Math.sin(a2c + wd) * ra);
  }
  g.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.4 * tr) + ')'; g.fill();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  for (let k4 = 0; k4 < N; k4++) {
    const a4 = state.rotG + k4 * 2 * half;
    for (let rr2 = 0; rr2 < 3; rr2++) { const rd = rmax * (0.075 + rr2 * 0.03); g.fillRect(cx + Math.cos(a4) * rd - 0.6 * u, cy + Math.sin(a4) * rd - 0.6 * u, 1.3 * u, 1.3 * u); }
  }
  g.lineWidth = 1.1 * u; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(cx, cy, rmax * 0.034, 0, TAU); g.stroke();
  g.setLineDash([2 * u, 3.5 * u]); g.strokeStyle = 'rgba(210,210,210,0.7)'; g.beginPath(); g.arc(cx, cy, rmax * 0.05, 0, TAU); g.stroke();
  g.beginPath(); g.arc(cx, cy, rmax * 0.026, 0, TAU); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#000'; g.beginPath(); g.arc(cx, cy, rmax * 0.018, 0, TAU); g.fill();
  const n = state.items.length;
  const rr = new Float32Array(n), ss = new Float32Array(n), aa = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const tt = (state.items[i].t + state.pos) % 1;
    rr[i] = rmax * (0.06 + 0.94 * Math.pow(tt, 1.55));
    ss[i] = rr[i] * 0.085 * S.size * (1 + A.bass * 0.25 * S.react) * (state.items[i].ty === 1 ? (1 + mo * 0.2) : 1);
    aa[i] = Math.min(1, tt * 6) * (tt > 0.88 ? (1 - tt) / 0.12 : 1);
  }
  for (let k3 = 0; k3 < N; k3++) {
    const ph = state.rotG + k3 * 2 * half, o = ph + lean;
    for (let m2 = 0; m2 < n; m2++) {
      if (aa[m2] < 0.02 || ss[m2] < 0.6) continue;
      const c = Math.cos(o), s = Math.sin(o);
      g.setTransform(c, s, -s, c, cx + Math.cos(ph) * rr[m2], cy + Math.sin(ph) * rr[m2]);
      shapeItem(g, state.items[m2], ss[m2], aa[m2] * (state.items[m2].ty === 0 || state.items[m2].ty === 2 ? 1 - 0.35 * mo : 1), Math.max(1.2 * u, ss[m2] * 0.075), mo, tr);
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}

/* --------------------------------- flow ------------------------------------ */
function col(a: number) { return 'hsla(0,0%,95%,' + a + ')'; }
function drawFlow(g: CanvasRenderingContext2D, lv: number[], state: MBState) {
  const W = state.W, H = state.H, dpr = state.dpr, S = state.S, pts = state.pts;
  const b = lv[0], m = lv[1], t = lv[2];
  const n = Math.min(S.fcount, pts.length), sp = S.fspeed * (1.6 + b * 5) * dpr, sc = S.fswirl, fade = S.ftrail;
  const HX = W / dpr / 2, HY = H / dpr / 2;
  state.flowT += 0.004 + m * 0.02;
  const T = state.flowT;
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(0,0,0,' + (1 - fade + 0.01) + ')'; g.fillRect(0, 0, W, H);
  const buckets: number[][] = [[], [], [], []];
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const x = p.x / dpr, y = p.y / dpr, k = 0.0035 / sc;
    const an2 = (Math.sin(x * k + T) + Math.sin(y * k * 1.3 - T * 0.7) + Math.sin((x + y) * k * 0.8 + T * 0.5) + Math.sin(Math.hypot(x - HX, y - HY) * k * 1.5 - T)) * 1.1 + 1.2;
    const ox = p.x, oy = p.y;
    p.x += Math.cos(an2) * sp * (0.6 + p.a * 0.8);
    p.y += Math.sin(an2) * sp * (0.6 + p.a * 0.8);
    p.a -= 0.0;
    if (p.x < 0 || p.x > W || p.y < 0 || p.y > H || Math.random() < 0.004) { p.x = Math.random() * W; p.y = Math.random() * H; continue; }
    buckets[Math.min(3, Math.floor(p.a * 4))].push(ox, oy, p.x, p.y);
  }
  g.lineWidth = dpr;
  const base = 0.35 + t * 1.2;
  for (let bi = 0; bi < 4; bi++) {
    g.strokeStyle = col(Math.min(1, base * (0.4 + bi * 0.3)));
    g.beginPath();
    const a = buckets[bi];
    for (let j = 0; j < a.length; j += 4) { g.moveTo(a[j], a[j + 1]); g.lineTo(a[j + 2], a[j + 3]); }
    g.stroke();
  }
}

/* -------------------------------- light ------------------------------------ */
function drawLight(g: CanvasRenderingContext2D, lv: number[], state: MBState) {
  const W = state.W, H = state.H, dpr = state.dpr, S = state.S, spec = state.spec;
  const b = lv[0], m = lv[1], t = lv[2];
  const K = Math.round(S.lcurves), N = Math.round(S.llens), warp = S.lwarp, dot = S.ldot * dpr, cy = H / 2;
  const amp = H * 0.3 * (1 + b * 0.9);
  state.lightPh += 0.004 + t * 0.03;
  const ph = state.lightPh;
  g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 0, W, H);
  const step = Math.max(1, Math.round(dpr)), br = 1;
  g.fillStyle = col(0.9); g.beginPath();
  for (let x = 0; x < W; x += step) {
    const u = x / W, env = Math.pow(Math.sin(Math.PI * (0.02 + 0.96 * u)), 0.7), sp = spec[Math.floor(u * 63)] * warp;
    const wob = Math.sin(Math.PI * N * u + ph + sp * 2.2);
    const base = Math.abs(wob);
    for (let k = 0; k < K; k++) {
      const s = 1 + Math.pow(k / K, 1.7) * 1.5 + sp * 0.12 * (k / K);
      const yy = amp * env * s * base * (1 + m * 0.5) * (0.55 + 0.45 * Math.cos(k * 0.2));
      const j = (Math.random() - 0.5) * dot * 1.5;
      g.rect(x, cy - yy + j, dot, dot); g.rect(x, cy + yy + j, dot, dot);
    }
  }
  g.fill();
  g.fillStyle = col(Math.min(1, 0.6 * br)); g.beginPath();
  for (let x2 = 0; x2 < W; x2 += step) {
    const u2 = x2 / W, e2 = Math.pow(Math.sin(Math.PI * (0.02 + 0.96 * u2)), 0.7);
    const y2 = amp * e2 * Math.abs(Math.sin(Math.PI * N * u2 + ph + spec[Math.floor(u2 * 63)] * warp * 2.2)) * (1 + m * 0.5) * 0.55;
    g.rect(x2, cy - y2, dot, dot); g.rect(x2, cy + y2, dot, dot);
  }
  g.fill();
}

/* -------------------------------- glass ------------------------------------ */
function nsm(state: MBState, u: number, v: number) {
  const NZ = 256, nz = state.nz;
  u -= Math.floor(u); v -= Math.floor(v);
  return nz[((v * NZ) | 0) * NZ + ((u * NZ) | 0)];
}
function sst(a: number, b: number, x: number) {
  x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x);
}
function smp(state: MBState, x: number, y: number, c: number) {
  const SN = 1200, sd = state.sd!;
  x = x < 0 ? 0 : x > SN - 2 ? SN - 2 : x;
  y = y < 0 ? 0 : y > SN - 2 ? SN - 2 : y;
  const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, q = (yi * SN + xi) * 4 + c;
  return (sd[q] * (1 - fx) + sd[q + 4] * fx) * (1 - fy) + (sd[q + SN * 4] * (1 - fx) + sd[q + SN * 4 + 4] * fx) * fy;
}
function buildSrc(state: MBState) {
  const SN = 1200, sg = state.sg, gimg = state.gimg, gimgN = state.gimgN;
  const key = [state.lensText, gimgN].join('|');
  if (key === state.skey) return;
  state.skey = key;
  sg.fillStyle = 'hsl(0,0%,60%)'; sg.fillRect(0, 0, SN, SN);
  if (gimg) { const iw = gimg.width, ih = gimg.height, sc = Math.max(SN / iw, SN / ih); sg.drawImage(gimg, (SN - iw * sc) / 2, (SN - ih * sc) / 2, iw * sc, ih * sc); }
  const L = (state.lensText || '').split('\n'), fs = SN * 0.05, lh = fs * 1.16;
  sg.font = '900 ' + fs + 'px Arial Black,Helvetica,Arial,sans-serif';
  sg.textAlign = 'center'; sg.textBaseline = 'middle';
  sg.fillStyle = gimg ? '#fff' : '#262626';
  if (gimg) { sg.shadowColor = 'rgba(0,0,0,0.7)'; sg.shadowBlur = fs * 0.2; }
  const top = SN * 0.515 - (L.length - 1) * lh / 2;
  L.forEach((s: string, i: number) => { sg.fillText(s, SN / 2, top + i * lh); });
  sg.shadowBlur = 0;
  state.sd = sg.getImageData(0, 0, SN, SN).data;
}
function drawLens(g: CanvasRenderingContext2D, lv: number[], state: MBState) {
  const W = state.W, H = state.H, S = state.S, spec = state.spec, SD = 1200;
  const b = lv[0], m = lv[1], t = lv[2];
  buildSrc(state);
  state.gt += 0.004 + m * 0.02;
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'hsl(0,0%,60%)'; g.fillRect(0, 0, W, H);
  state.gS = Math.min(W, H);
  state.gOx = (W - state.gS) / 2; state.gOy = (H - state.gS) / 2;
  g.drawImage(state.SRC, state.gOx, state.gOy, state.gS, state.gS);
  state.idle++;
  if (!state.drag && state.live && state.idle > 200) { state.tx = 0.5 + 0.26 * Math.sin(state.gt * 0.7) + 0.1 * Math.sin(state.gt * 1.9); state.ty = 0.5 + 0.26 * Math.cos(state.gt * 0.55) + 0.1 * Math.sin(state.gt * 1.3); }
  state.lcx += (state.tx - state.lcx) * 0.2; state.lcy += (state.ty - state.lcy) * 0.2;
  const r = S.gsize * (1 + b * 0.06), mag = S.gmag + b * 0.5, edge = S.gedge, dk = S.grim, ca = S.gchroma * 0.012 * (1 + t * 3), rc = Math.max(0.35, 1 - 0.28 * edge), a = rc / mag, half = 400 / 2, rs = r * SD, sx0 = state.lcx * SD, sy0 = state.lcy * SD;
  const d = state.lim.data;
  for (let j = 0; j < 400; j++) {
    const dy = (j + 0.5 - half) / half;
    for (let i = 0; i < 400; i++) {
      const dx = (i + 0.5 - half) / half, p = (j * 400 + i) * 4, rho = Math.sqrt(dx * dx + dy * dy), th = Math.atan2(dy, dx);
      const wob = 1 + 0.035 * spec[((th + 3.1416) / 6.2832 * 63) | 0] * (1 + m * 2), rr = rho / wob;
      if (rr >= 1) { d[p + 3] = 0; continue; }
      let s: number, tt: number, e: number;
      if (rr < rc) { s = rr / mag; } else { tt = (rr - rc) / (1 - rc); e = tt * tt * (3 - 2 * tt); s = a + (1 - a) * e; }
      const k = rho > 1e-4 ? s / rho : 1 / mag, ox = dx * k * rs, oy = dy * k * rs, fr = 0.3 + rr;
      const wl = Math.abs(Math.cos(2 * (th + state.gt * 0.5))); const wl2 = wl * Math.sqrt(wl);
      const nzv = nsm(state, th / 6.2832 + state.gt * 0.02, rr * 0.75 + state.gt * 0.05);
      const q = nzv + wl2 * 0.35 + b * 0.25 + spec[((th + 3.1416) / 6.2832 * 63) | 0] * 0.15;
      const bo = sst(0.8, 0.86, rr) * (1 - sst(0.99, 1, rr));
      const blob = sst(0.72, 0.8, q) * bo;
      const ring = Math.exp(-Math.pow((rr - rc) / 0.006, 2)) * 0.6 + Math.exp(-Math.pow((rr - 0.79) / 0.005, 2)) * 0.35 + Math.exp(-Math.pow((rr - 0.975) / 0.006, 2)) * 0.3;
      let dd = dk * (blob * 0.95 + ring); dd = dd > 0.92 ? 0.92 : dd;
      const f = 1 - dd;
      d[p] = smp(state, sx0 + ox * (1 - ca * fr), sy0 + oy * (1 - ca * fr), 0) * f;
      d[p + 1] = smp(state, sx0 + ox, sy0 + oy, 1) * f;
      d[p + 2] = smp(state, sx0 + ox * (1 + ca * fr), sy0 + oy * (1 + ca * fr), 2) * f;
      const al = (1 - rr) * 50; d[p + 3] = al > 1 ? 255 : al * 255;
    }
  }
  state.lg.putImageData(state.lim, 0, 0);
  g.drawImage(state.LC, state.gOx + (state.lcx - r) * state.gS, state.gOy + (state.lcy - r) * state.gS, 2 * r * state.gS, 2 * r * state.gS);
}

/* ------------------------------ composite 2d ------------------------------- */
function render2d(state: MBState, t: number, dt: number, main: CanvasRenderingContext2D) {
  const W = state.W, H = state.H, S = state.S, sctx = state.sctx;
  const A = state.A;
  const lv = [A.bass * 0.6, A.mid * 0.45, A.treb * 0.3];
  sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.globalCompositeOperation = 'source-over';
  if (state.clearScene) { sctx.fillStyle = '#000'; sctx.fillRect(0, 0, W, H); state.clearScene = false; }
  else if (S.mode === 'tunnel') { sctx.fillStyle = 'rgba(0,0,0,' + (S.trail < 0.02 ? 1 : Math.max(0.05, 1 - S.trail * 0.92)) + ')'; sctx.fillRect(0, 0, W, H); }
  if (S.mode === 'tunnel') drawTunnel(sctx, t, dt, state);
  else if (S.mode === 'flow') drawFlow(sctx, lv, state);
  else if (S.mode === 'light') drawLight(sctx, lv, state);
  else drawLens(sctx, lv, state);
  sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.globalCompositeOperation = 'source-over'; sctx.globalAlpha = 1;
  main.setTransform(1, 0, 0, 1, 0, 0); main.globalCompositeOperation = 'source-over'; main.globalAlpha = 1;
  main.filter = 'brightness(' + S.brightness + ') contrast(' + S.contrast + ')';
  main.drawImage(state.scene, 0, 0);
  if (S.glow > 0 && S.mode !== 'glass') {
    state.gctx.imageSmoothingEnabled = true;
    state.gctx.drawImage(state.scene, 0, 0, state.gl.width, state.gl.height);
    main.globalCompositeOperation = 'lighter';
    main.globalAlpha = S.glow * 0.9;
    main.imageSmoothingEnabled = true;
    main.drawImage(state.gl, 0, 0, W, H);
    main.globalAlpha = 1;
  }
  if (S.grain > 0 && state.noisePat) {
    const ox = Math.floor(Math.random() * 256), oy = Math.floor(Math.random() * 256);
    main.globalCompositeOperation = 'overlay';
    main.globalAlpha = S.grain * 0.75;
    main.fillStyle = state.noisePat;
    main.setTransform(1, 0, 0, 1, ox, oy);
    main.fillRect(-ox, -oy, W, H);
    main.setTransform(1, 0, 0, 1, 0, 0);
    main.globalAlpha = 1;
  }
  if (S.tint !== '#ffffff') { main.globalCompositeOperation = 'multiply'; main.fillStyle = S.tint; main.fillRect(0, 0, W, H); }
  main.globalCompositeOperation = 'source-over';
  main.filter = 'none';
}

/* ============================ Liquid bloom (WebGL) ========================== */
/* The full reference shader and paint engine, unchanged. */
const LIQUID_FS = `#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 res,isize; uniform float t,flow,bass,mid,high,beat,useImg,snap,sec; uniform vec3 ages,amps; uniform sampler2D tex,fmap,hist; uniform vec2 com; uniform float head,pal,lens,hue,grad; uniform vec4 D[28],G[8]; uniform vec2 SL[8];
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return v;}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+1.),f.x),f.y),f.z);}
float fbm3(vec3 p){float v=0.,a=.5;for(int i=0;i<3;i++){v+=a*n3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.45;}return v*1.1;}
vec3 ramp(vec3 a,vec3 b,vec3 c,vec3 d,vec3 e,float k){float x=k*5.;
 if(x<1.)return mix(a,b,x); if(x<2.)return mix(b,c,x-1.); if(x<3.)return mix(c,d,x-2.); if(x<4.)return mix(d,e,x-3.); return mix(e,a,x-4.);}
vec3 ink(float k){
 if(pal<.5)return ramp(vec3(.07,.01,.09),vec3(.55,.03,.10),vec3(.98,.45,.08),vec3(1.,.84,.62),vec3(.02,.30,.66),k);
 if(pal<1.5)return ramp(vec3(.04,.01,.14),vec3(.30,.05,.58),vec3(.95,.22,.62),vec3(.55,.92,1.),vec3(.05,.20,.75),k);
 return ramp(vec3(.0,.05,.09),vec3(.0,.36,.42),vec3(.25,.92,.72),vec3(.95,.98,.82),vec3(.02,.17,.52),k);
}
vec3 pick(float i){i=mod(i,4.);
 vec3 a=vec3(1.,.56,.02),b=vec3(.30,.90,.98),c=vec3(.015,.06,.22),d=vec3(.03,.27,.62);
 if(pal>.5){a=vec3(.96,.16,.48);b=vec3(1.,.78,.55);c=vec3(.10,.01,.16);d=vec3(.36,.08,.62);}
 if(pal>1.5){a=vec3(.55,.92,.22);b=vec3(.92,.98,.90);c=vec3(.0,.08,.09);d=vec3(.0,.48,.46);}
 return i<.5?a:i<1.5?b:i<2.5?c:d;}
float fling(vec2 P,vec4 g,float px){
 float S=g.z; vec2 v=P-g.xy;
 if(S<=0.||dot(v,v)>S*S*1.8)return 0.;
 float seed=g.w*53.;
 vec2 o=normalize(g.xy+1e-4), q=vec2(dot(v,o),dot(v,vec2(-o.y,o.x)));
 float a=0.;
  for(int k=0;k<2;k++){
  float cs=S/(k==0?4.:10.);
  vec2 gp=q/cs+seed+float(k)*7.3, id=floor(gp), mid=id+.5+(vec2(h(id+1.3),h(id+8.1))-.5)*.5;
  vec2 at=(mid-seed-float(k)*7.3)*cs; float far=length(at)/S;
  if(h(id+seed)>.62*(1.-far))continue;
  vec2 rd=normalize(at+1e-4), u=gp-mid; u=vec2(dot(u,rd)*.55,dot(u,vec2(-rd.y,rd.x)));
  float rad=.05+.24*pow(h(id+3.7),2.)+(n(gp*4.)-.5)*.08, e=px/cs;
  a=max(a,smoothstep(rad+e,rad-e,length(u)));
 }
 float d=length(q*vec2(.7,1.)), lip=S*.11*(1.+1.4*(n(q/(d+1e-5)*3.+seed)-.5));
 a=max(a,smoothstep(lip+px,lip-px,d));
 return a;
}
vec3 paint(vec2 P){
 vec3 col=vec3(0.); float T=1.;
 float px=1.2/min(res.x,res.y);
 for(int i=27;i>=0;i--){
  for(int j=0;j<8;j++){
   if(int(SL[j].x)!=i)continue;
   float al=fling(P,G[j],px)*SL[j].y; if(al<=0.)continue;
   float k=floor(mod(G[j].w*53.,3.));
   vec3 ink=k<1.?pick(0.):k<2.?pick(1.):mix(pick(0.),vec3(1.,.95,.85),.6);
   col+=T*al*ink*(.85+.3*n(P*90.))*(1.+.25*high); T*=1.-al;
  }
  vec4 q=D[i]; if(q.z<=0.)continue;
  vec2 v=P-q.xy; float d=length(v)+1e-5; vec2 dir=v/d;
  float seed=q.w, kind=mod(floor(seed),7.), sp=fract(seed)*61.;
  float R=q.z*(1.+.42*(n(dir*2.6+sp)-.5)+.22*(n(dir*7.5+sp*1.7)-.5)+.07*(n(dir*23.+sp*2.9)-.5));
  float soft=(kind==2.||kind==5.)?.16*R:.004;
  if(d<R+soft){
   float u=d/R;
   vec2 m=dir*u;
   vec2 w=vec2(n(m*2.3+sp),n(m*2.3+sp+9.))-.5;
   float streak=n(dir*31.+w*5.+sp)*.6+n(dir*67.+w*9.)*.4;
   float swirl=fbm(m*2.4+w*2.6+sp);
   float a0=kind==0.?0.:kind==1.?1.:kind==2.?2.:kind==3.?0.:kind==4.?3.:kind==5.?2.:1.;
   float a1=kind==0.?3.:kind==1.?3.:kind==2.?3.:kind==3.?1.:kind==4.?2.:kind==5.?3.:0.;
   vec3 ink=mix(pick(a0),pick(a1),smoothstep(.52,.68,swirl)*(kind==3.?1.:.75));
   ink=mix(ink,pick(2.),smoothstep(.62,.76,fbm(m*4.2-w*3.+sp))*.7);
   ink*=.74+.52*swirl+(streak-.5)*(.55+.4*mid)*smoothstep(.1,.7,u);
   ink*=1.-.38*smoothstep(.72,1.,u);
   ink+=pick(1.)*.2*exp(-pow((u-.93)*22.,2.))*smoothstep(.4,.7,streak);
   if(kind==6.){ float g=n(m*13.+sp); ink=mix(pick(2.)*.7,pick(0.),smoothstep(.55,.8,g)*.7);
     ink+=(pick(0.)+.2)*step(.82-.12*high,n(m*29.-sp))*(.35+1.1*high); }
   float al=smoothstep(R+soft,R-soft-.004,d+(streak-.5)*soft*2.);
   col+=T*al*ink; T*=1.-al;
   if(T<.02)return col;
  }
  float k=sqrt(max(0.,1.-R*R/max(d*d,R*R*1.0001)));
  P=q.xy+v*k;
 }
 return col+T*vec3(.004,.004,.012);
}
vec3 tint(vec3 col,vec2 q){
 float a=hue+grad*(3.4*q.y+2.2*q.x+2.6*length(q)+1.2*sin(flow*.35));
 if(a==0.)return col;
 vec3 yiq=mat3(.299,.596,.211,.587,-.274,-.523,.114,-.322,.312)*col;
 float cs=cos(a),sn=sin(a); yiq.yz=mat2(cs,sn,-sn,cs)*yiq.yz;
 return clamp(mat3(1.,1.,1.,.956,-.272,-1.106,.621,-.647,1.703)*yiq,0.,1.);
}
float bubbles(vec2 p,float s){vec2 g=p*s,i=floor(g),f=fract(g)-.5;f-=(vec2(h(i),h(i+7.))-.5)*.6;float r=.04+.16*h(i+3.);float d=length(f);
 return step(.82,h(i+11.))*(smoothstep(.03,0.,abs(d-r))+.5*smoothstep(r*.4,0.,d-r*.2));}
vec2 ripple(vec2 p,vec2 o){vec2 d=p-o;float r=length(d)+1e-4,v=0.;
 for(int i=0;i<3;i++){float a=i==0?ages.x:i==1?ages.y:ages.z,k=i==0?amps.x:i==1?amps.y:amps.z;float x=r-a*.95;v+=k*sin(x*38.)*exp(-x*x*110.)*exp(-a*2.2);}
 return d/r*v*.022;}
void main(){
 vec2 uv=gl_FragCoord.xy/res;
 vec2 p=(gl_FragCoord.xy-.5*res)/min(res.x,res.y);
 vec2 w=vec2(fbm(p*2.+vec2(0,flow)),fbm(p*2.+vec2(5.2,1.3-flow)))-.47;
 if(useImg>.5){
  float ra=res.x/res.y, ia=isize.x/isize.y;
  vec2 sc=ra>ia?vec2(ra/ia,1.):vec2(1.,ia/ra);
  vec2 o=ra>ia?vec2((1.-sc.x)*.5,0.):vec2(0.);
  vec2 b0=vec2(uv.x,1.-uv.y)*sc+o;
  vec2 asp=vec2(ia,1.);
  vec3 f=texture2D(fmap,b0).rgb; float m=f.b; vec2 dir=(f.rg*2.-1.)/asp;
  vec2 d=(b0-com)*asp; float r=length(d)+1e-4;
  vec2 base=b0;
  base-=d/asp*(.035*bass+.012*beat)*exp(-r*r*5.)*m;
  vec2 rp=ripple(d,vec2(0.)); base+=rp/asp*(.35+.9*m);
  base+=(vec2(fbm(base*3.+flow*.6),fbm(base*3.+7.-flow*.6))-.47)*(.022+.03*bass)*m;
  float p1=fract(flow*1.6+fbm(base*4.)*.6), p2=fract(p1+.5), k=abs(p1*2.-1.);
  float amp=(.035+.035*mid)*m;
  vec2 s1=1.-abs(1.-abs(base-dir*amp*(p1-.5))), s2=1.-abs(1.-abs(base-dir*amp*(p2-.5)));
  vec3 col=mix(texture2D(tex,s1).rgb,texture2D(tex,s2).rgb,k);
  vec2 e=vec2(.006,0.)/asp;
  vec3 soft=.25*(texture2D(tex,s1+e.xy).rgb+texture2D(tex,s1-e.xy).rgb+texture2D(tex,s1+e.yx).rgb+texture2D(tex,s1-e.yx).rgb);
  float det=max(0.,dot(col-soft,vec3(.33)))*(1.-smoothstep(.25,.6,dot(soft,vec3(.33))));
  col+=det*vec3(1.5,2.6,3.4)*(high+.6*snap)*m;
  col*=1.+.09*m*(sec-.4)+.05*m*beat;
  vec2 out2=max(vec2(0.),abs(b0-.5)-.5)*sc.yx;
  col=mix(tint(col,uv-.5),vec3(.078,.039,.078),smoothstep(0.,.06,max(out2.x,out2.y)));
  gl_FragColor=vec4(col,1);return;
 }
 float tall=clamp(res.y/res.x-1.,0.,1.);
 vec2 c=p-vec2(0.,.14*tall);
 float r=length(c);
 c+=(vec2(fbm(c*2.+flow*.25),fbm(c*2.+5.-flow*.25))-.47)*(.035+.045*bass);
 float w0=flow*.15;
 vec2 e1=vec2(fbm(c*4.5+flow*.12),fbm(c*4.5+7.-flow*.12))-.47;
 vec2 e2=vec2(n(c*19.+e1*6.),n(c*19.-e1*6.+4.))-.5;
 float cr=length(c); vec2 cd=c/(cr+1e-4);
 float run=(n(cd*2.1+3.)-.5)*.62+(n(cd*5.3+11.)-.5)*.30+(n(cd*14.+w0)-.5)*.07;
 float twist=(fbm(c*2.2+flow*.08)-.47)*1.5*smoothstep(.02,.5,cr);
 vec2 cw=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*c;
 vec2 fit=vec2(.86,mix(.86,.58,tall));
 vec3 col=paint(cw*fit*(1.-run*smoothstep(.0,.3,cr))+e1*.085+e2*.012);
 col=tint(col,c);
 float ht=dot(col,vec3(.3,.5,.2));
 #ifdef GL_OES_standard_derivatives
 float mn=min(res.x,res.y);
 vec3 nr=normalize(vec3(-dFdx(ht)*mn*.006,-dFdy(ht)*mn*.006,1.));
 vec3 L=normalize(vec3(-.45,.7,.55));
 col*=.9+.17*max(dot(nr,L),0.);
 col+=vec3(.8,.92,1.)*pow(max(dot(nr,normalize(L+vec3(0,0,1))),0.),45.)*.22*smoothstep(.03,.2,ht);
 #endif
 col*=.9+.16*bass+.08*sec+.06*beat;
 col+=(h(gl_FragCoord.xy+fract(t))-.5)*.018;
 if(lens>.5){float e=smoothstep(.492,.40,length(p-vec2(0.,.14*tall)));col*=e;col=max(col,vec3(.008,.006,.016));}
 gl_FragColor=vec4(col,1);
}`;

/* One shared GL context for every liquid instance, mirroring Kefe's drawGL
   convention so the catalogue's many live thumbnails don't exhaust the
   browser's WebGL context budget. Each draw call is atomic (set uniforms, draw
   once, blit) so concurrent thumbnails never cross-contaminate. */
interface LiquidGL {
  glc: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  prog: WebGLProgram;
  U: Record<string, any>;
  ok: boolean;
}
let _lg: LiquidGL | null = null;
function liquidGL(): LiquidGL | null {
  if (_lg) return _lg.ok ? _lg : null;
  const glc = document.createElement('canvas');
  const gl: any = glc.getContext('webgl') || glc.getContext('experimental-webgl');
  if (!gl) { _lg = { glc, gl: null as any, prog: null as any, U: {}, ok: false }; return null; }
  gl.getExtension('OES_standard_derivatives');
  const sh = (ty: number, src: string) => {
    const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('[monobloom/liquid]', gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 v;void main(){gl_Position=vec4(v,0,1);}'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, LIQUID_FS));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U: Record<string, any> = {};
  for (const k of ['res', 'isize', 't', 'flow', 'bass', 'mid', 'high', 'beat', 'useImg', 'com', 'head', 'pal', 'lens', 'D', 'G', 'SL', 'hue', 'grad', 'snap', 'sec', 'ages', 'amps']) U[k] = gl.getUniformLocation(prog, k);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.uniform1i(gl.getUniformLocation(prog, 'hist'), 2);
  gl.activeTexture(gl.TEXTURE0);
  glc.addEventListener('webglcontextlost', (e: any) => e.preventDefault());
  glc.addEventListener('webglcontextrestored', () => { location.reload(); });
  const L: LiquidGL = { glc, gl, prog, U, ok: true };
  _lg = L;
  return L;
}

function createLiquid(state: MBState) {
  const AC: any = window.AudioContext || (window as any).webkitAudioContext;
  const L = liquidGL();
  if (!L) return { ok: false, draw() {}, loadImage() {}, clearImage() {}, reset() {}, begin() {} };
  const gl: any = L.gl, prog = L.prog, U: Record<string, any> = L.U, glc = L.glc;
  let tex: any = null, ftex: any = null;
  let useImg = 0, isize: number[] = [1, 1], com: number[] = [0, 0];
  let map: any = null;
  const histTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, histTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(2048));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.activeTexture(gl.TEXTURE0);

  const st: any = {
    t: 0, acc: 0, pal: 0, lens: 0, head: 0,
    bass: 0, mid: 0, high: 0, beat: 0, snap: 0, sec: 0, flow: 0, avg: 0, lastHit: 0, prevB: 0,
    ages: [9, 9, 9], amps: [0, 0, 0], peak: [0.35, 0.25, 0.1], ri: 0, seenI: 0,
    scale: Math.min(window.devicePixelRatio || 1, 2), slow: 0,
    calm: false, mode: 'el',
    D: new Float32Array(28 * 4), G: new Float32Array(8 * 4), SL: new Float32Array(8 * 2),
    beads: [] as any[], drops: [] as any[], serial: 0, sinceDrop: 9, sinceSpray: 0, wasOn: false, prevSnap: 0,
    source: null as any, map: null,
  };

  const env = (cur: number, to: number, dt: number, up: number, down: number) => cur + (to - cur) * (1 - Math.exp(-dt / (to > cur ? up : down)));
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const hit = (v: number) => {
    if (st.live) splat(v);
    st.beat = Math.max(st.beat, v);
    st.ages[st.ri] = 0; st.amps[st.ri] = v; st.ri = (st.ri + 1) % 3;
  };
  const drop = (x: number, y: number, size: number, tau: number, kind?: number) => {
    const d = { x, y, id: st.serial, r: 0.004, max: size, tau, seed: ((kind === undefined ? st.serial % 6 : kind) + Math.random() * 0.98) };
    st.serial++; st.drops.push(d);
    if (st.drops.length > 28) st.drops.shift();
    return d;
  };
  const spray = () => {
    st.sinceSpray = 0;
    const a = rnd(0, 6.28), o = rnd(0.14, 0.4);
    st.beads.push({ x: Math.cos(a) * o * 0.86, y: Math.sin(a) * o * 1.6 * (innerHeight > innerWidth ? 0.62 : 0.86), born: st.serial, r: 0, max: rnd(0.07, 0.14), life: rnd(6, 10), seed: Math.random() });
    while (st.beads.length > 8) st.beads.shift();
  };
  const restart = () => {
    st.drops = []; st.beads = []; st.serial = 0; st.sinceDrop = 0; st.sinceSpray = 0;
    st.source = drop(0, 0, 0.46, 1.1, 0);
  };
  const splat = (v: number) => {
    if (st.sinceDrop < 0.3) return;
    st.sinceDrop = 0;
    const a = rnd(0, 6.28), o = rnd(0.02, 0.34), x = Math.cos(a) * o, y = Math.sin(a) * o;
    const small = Math.random() < 0.22, R = small ? rnd(0.045, 0.085) : 0.13 + 0.22 * v * v + rnd(0, 0.08);
    st.source = drop(x, y, R, small ? 0.12 : 0.2 + rnd(0, 0.2));
    if (st.serial % 7 === 0) drop(rnd(-0.1, 0.1), rnd(-0.07, 0.07), 0.075, 0.6, 6);
    if (small && st.sinceSpray > 1.2) spray();
  };
  const pours = (dt: number, on: boolean) => {
    if (on && !st.wasOn && st.t < 0.5 && st.mode !== 'demo') restart();
    st.wasOn = on; st.sinceDrop += dt;
    const slow = st.calm ? 0.4 : 1;
    st.sinceSpray += dt;
    if (st.snap - st.prevSnap > 0.2 && on && st.sinceSpray > 2) spray();
    st.prevSnap = st.snap;
    if (st.sinceSpray > (on ? 4 : 8)) spray();
    for (const b of st.beads) { b.life -= dt * slow; b.r += (b.max - b.r) * (1 - Math.exp(-dt * 16)); }
    st.beads = st.beads.filter((b: any) => b.life > 0);
    st.G.fill(0); st.SL.fill(-1);
    st.beads.forEach((b: any, i: number) => {
      st.G.set([b.x, b.y, b.r, b.seed], i * 4);
      st.SL[i * 2] = 27 - st.drops.filter((d: any) => d.id >= b.born).length;
      st.SL[i * 2 + 1] = Math.min(1, b.life);
    });
    if (on && st.source) st.source.max = Math.min(0.62, Math.sqrt(st.source.max * st.source.max + dt * slow * (0.008 + 0.05 * st.bass * st.bass)));
    if (st.sinceDrop > (on ? 1.6 : 5)) { st.sinceDrop = 0; st.source = drop(rnd(-0.25, 0.25), rnd(-0.25, 0.25), on ? 0.3 : 0.2, on ? 0.9 : 2.4); }
    for (const d of st.drops) d.r += (d.max - d.r) * (1 - Math.exp(-dt * slow / d.tau));
    st.D.fill(0);
    const off = 28 - st.drops.length;
    st.drops.forEach((d: any, i: number) => st.D.set([d.x, d.y, d.r, d.seed], (off + i) * 4));
  };
  const record = (dt: number, g: number) => {
    st.acc += dt * 60 * (st.calm ? 0.4 : 1);
    while (st.acc >= 1) {
      st.acc--; st.head++;
      const px4 = new Uint8Array(4);
      [st.bass, st.mid, st.high, st.beat].forEach((v: number, i: number) => { px4[i] = Math.min(255, v * g * 255); });
      if (!gl) return;
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, histTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, st.head % 512, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px4);
      gl.activeTexture(gl.TEXTURE0);
    }
  };
  const flowField = (src: any) => {
    const k = 256 / Math.max(src.width, src.height), W = Math.max(8, src.width * k | 0), H = Math.max(8, src.height * k | 0);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x2 = c.getContext('2d')!; x2.drawImage(src, 0, 0, W, H);
    const px = x2.getImageData(0, 0, W, H).data, N = W * H;
    const L = new Float32Array(N), S = new Float32Array(N);
    for (let i = 0; i < N; i++) { const r = px[i * 4] / 255, g = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255; L[i] = 0.3 * r + 0.59 * g + 0.11 * b; S[i] = Math.max(r, g, b) - Math.min(r, g, b); }
    const blur = (a: Float32Array, R: number) => {
      for (const [n, m, st2, ln] of [[H, W, 1, W], [W, H, W, 1]] as any[]) {
        for (let j = 0; j < n; j++) {
          const o = j * ln; const line = new Float32Array(m); for (let i = 0; i < m; i++) line[i] = a[o + i * st2];
          let sum = 0; for (let i = -R; i <= R; i++) sum += line[Math.min(m - 1, Math.max(0, i))];
          for (let i = 0; i < m; i++) { a[o + i * st2] = sum / (2 * R + 1); sum += line[Math.min(m - 1, i + R + 1)] - line[Math.max(0, i - R)]; }
        }
      }
      return a;
    };
    const xx = new Float32Array(N), yy = new Float32Array(N), xy = new Float32Array(N), M = new Float32Array(N);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, gx = L[i + 1] - L[i - 1], gy = L[i + W] - L[i - W];
      xx[i] = gx * gx; yy[i] = gy * gy; xy[i] = gx * gy; M[i] = Math.min(1, Math.max(0, (S[i] - 0.08) * 5) + Math.max(0, (0.6 - L[i]) * 3));
    }
    for (const a of [xx, yy, xy]) { blur(a, 5); blur(a, 5); } blur(M, 4); blur(M, 4);
    let cx = 0, cy = 0, cm = 1e-6; for (let i = 0; i < N; i++) { cx += (i % W) * M[i]; cy += (i / W | 0) * M[i]; cm += M[i]; } cx /= cm; cy /= cm;
    const out = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) {
      const th = 0.5 * Math.atan2(2 * xy[i], xx[i] - yy[i]) + Math.PI / 2;
      const dx = Math.cos(th), dy = Math.sin(th);
      const ox = i % W - cx, oy = (i / W | 0) - cy, ol = Math.hypot(ox, oy) + 1e-6;
      const side = (dx * ox + dy * oy) / ol, coh = Math.hypot(xx[i] - yy[i], 2 * xy[i]) / (xx[i] + yy[i] + 1e-6);
      const w = Math.tanh(side * 4) * (0.3 + 0.7 * coh);
      out[i * 4] = 127.5 + 127 * dx * w; out[i * 4 + 1] = 127.5 + 127 * dy * w; out[i * 4 + 2] = 255 * M[i]; out[i * 4 + 3] = 255;
    }
    return { out, W, H, com: [cx / W, cy / H] };
  };
  const loadImage = (f: any) => {
    if (!f || !gl) return;
    const im = new Image(); const url = URL.createObjectURL(f);
    im.onload = () => {
      const k = Math.min(1, 2048 / Math.max(im.width, im.height));
      const c = document.createElement('canvas'); c.width = Math.max(1, im.width * k | 0); c.height = Math.max(1, im.height * k | 0);
      c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
      if (tex) gl.deleteTexture(tex);
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      const F = flowField(c);
      gl.activeTexture(gl.TEXTURE1);
      if (ftex) gl.deleteTexture(ftex);
      ftex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, ftex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, F.W, F.H, 0, gl.RGBA, gl.UNSIGNED_BYTE, F.out);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.activeTexture(gl.TEXTURE0);
      com = F.com; gl.uniform1i(gl.getUniformLocation(prog, 'fmap'), 1);
      isize = [c.width, c.height]; useImg = 1; URL.revokeObjectURL(url);
    };
    im.onerror = () => URL.revokeObjectURL(url);
    im.src = url;
  };

  // whole-song analysis (live analysis covers playback until it is ready)
  const HOP = 220, SR = 22050;
  const consts = { OC: (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext };
  const lbAnalyse = async (f: any, id: number) => {
    map = null;
    const OC = consts.OC;
    if (!OC || f.size > 60e6) return;
    try {
      const data = await f.arrayBuffer();
      const src = await new Promise((ok: any, no: any) => { const p = AC.decodeAudioData(data, ok, no); if (p && p.catch) p.catch(no); });
      if (id !== (state.liquid as any)._token || src.duration > 720) return;
      const o = new OC(3, Math.ceil(src.duration * SR), SR), n = o.createBufferSource(), mg = o.createChannelMerger(3);
      n.buffer = src;
      const filt = (type: string, hz: number, from: any) => { const q = o.createBiquadFilter(); q.type = type; q.frequency.value = hz; from.connect(q); return q; };
      filt('lowpass', 150, filt('lowpass', 150, n)).connect(mg, 0, 0);
      filt('lowpass', 2000, filt('highpass', 250, n)).connect(mg, 0, 1);
      filt('highpass', 4000, filt('highpass', 4000, n)).connect(mg, 0, 2);
      mg.connect(o.destination); n.start();
      const out = await o.startRendering();
      if (id !== (state.liquid as any)._token) return;
      map = features([0, 1, 2].map((c: number) => out.getChannelData(c)));
    } catch (e) { map = null; }
  };
  const features = (ch: any) => {
    const N = Math.floor(ch[0].length / HOP);
    const curve = ch.map((d: any) => {
      const a = new Float32Array(N);
      for (let i = 0; i < N; i++) { let e = 0; const from = Math.max(0, i * HOP - HOP / 2), to = Math.min(d.length, from + HOP * 2); for (let j = from; j < to; j++) e += d[j] * d[j]; a[i] = Math.sqrt(e / (to - from)); }
      return a;
    });
    const onsets = (a: Float32Array, gap: number) => {
      const fl = new Float32Array(N);
      for (let i = 2; i < N; i++) fl[i] = Math.max(0, Math.log1p(100 * a[i]) - Math.log1p(100 * a[i - 2]));
      const hits = new Float32Array(N); let last = -1e9;
      for (let i = 2; i < N - 2; i++) {
        if (fl[i] < 0.18 || fl[i] < fl[i - 1] || fl[i] < fl[i + 1] || i - last < gap) continue;
        let m = 0, q = 0, c = 0; for (let j = Math.max(0, i - 50); j < Math.min(N, i + 50); j++) { m += fl[j]; q += fl[j] * fl[j]; c++; } m /= c;
        if (fl[i] > m + 1.5 * Math.sqrt(Math.max(0, q / c - m * m))) { hits[i] = Math.min(1, fl[i]); last = i; }
      }
      return hits;
    };
    const kick = onsets(curve[0], 22), snap = onsets(curve[1], 14);
    for (const a of curve) { const sorted = Float32Array.from(a).sort(), top = Math.max(0.02, sorted[Math.floor(N * 0.97)] || 0); for (let i = 0; i < N; i++) a[i] = Math.min(1, a[i] / top); }
    const sum = new Float64Array(N + 1); for (let i = 0; i < N; i++) sum[i + 1] = sum[i] + (curve[0][i] + curve[1][i] + curve[2][i]) / 3;
    const sec = new Float32Array(N); let mx = 0.05;
    for (let i = 0; i < N; i++) { const a = Math.max(0, i - 200), b = Math.min(N, i + 200); sec[i] = (sum[b] - sum[a]) / (b - a); mx = Math.max(mx, sec[i]); }
    for (let i = 0; i < N; i++) sec[i] /= mx;
    return { b: curve[0], m: curve[1], h: curve[2], kick, snap, sec, N };
  };

  const px4 = new Uint8Array(4);
  const names = ['Tangerine', 'Orchid', 'Lagoon'];

  // seed the opening frame with paint already on the surface
  restart();
  st.source.r = st.source.max;
  [[-0.12, -0.08, 0.4], [-0.06, 0.2, 0.34], [0.16, -0.1, 0.3], [-0.14, 0.2, 0.24], [0.04, -0.02, 0.2]].forEach((d: any) => { const dr = drop(d[0], d[1], d[2], 0.5); dr.r = d[2]; });
  spray(); spray(); for (const b of st.beads) b.r = b.max;

  const draw = (t: number, dt: number, frame: FrameBase) => {
    const audio = frame.audio;
    const live = !!(audio.bass > 1e-4 || audio.mid > 1e-4 || audio.treble > 1e-4 || audio.level > 1e-4);
    st.live = live;
    st.calm = !!frame.reduceMotion;
    st.mode = 'el';
    let b = 0, m = 0, hi = 0, energy = 0;
    if (map && live && st.mode !== 'demo') {
      const at = Math.max(0, st.t - 0 + 0.015), i = Math.min(map.N - 1, (at * SR / HOP) | 0);
      b = map.b[i]; m = map.m[i]; hi = map.h[i]; energy = map.sec[i];
      if (i > st.seenI && i - st.seenI < 40) for (let j = st.seenI + 1; j <= i; j++) { if (map.kick[j]) hit(0.45 + 0.55 * map.kick[j]); if (map.snap[j]) st.snap = Math.max(st.snap, map.snap[j]); }
      st.seenI = i;
    } else if (live) {
      b = clamp(audio.bass, 0, 1.6); m = clamp(audio.mid, 0, 1.6); hi = clamp(audio.treble, 0, 1.6);
      const pk = st.peak;
      const norm = (v: number, idx: number) => { pk[idx] = Math.max(v, pk[idx] - dt * 0.05, [0.35, 0.25, 0.1][idx]); return v < 0.03 ? 0 : v / pk[idx]; };
      b = norm(b, 0); m = norm(m, 1); hi = norm(hi, 2);
      const rise = Math.max(0, b - st.prevB); st.prevB = b;
      if (rise > 0.08 && rise > st.avg * 3 && t - st.lastHit > 0.22) { hit(Math.min(1, 0.45 + rise * 2)); st.lastHit = t; }
      st.avg += (rise - st.avg) * Math.min(1, dt * 2);
      energy = (b + m + hi) / 3;
    }
    const g = state.S.gain * (st.calm ? 0.35 : 1);
    st.bass = env(st.bass, b * b, dt, 0.02, 0.25);
    st.mid = env(st.mid, m, dt, 0.05, 0.3);
    st.high = env(st.high, hi, dt, 0.01, 0.12);
    st.beat *= Math.exp(-dt * 6);
    st.snap *= Math.exp(-dt * 9);
    st.sec += (energy - st.sec) * Math.min(1, dt * 0.8);
    for (let i = 0; i < 3; i++) st.ages[i] += dt;
    st.flow += dt * (st.calm ? 0.02 : 0.05 + 0.22 * st.mid * g + 0.12 * st.sec);
    if (prog) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, histTex);
      gl.activeTexture(gl.TEXTURE0);
      st.slow = dt > 0.028 ? st.slow + 1 : Math.max(0, st.slow - 1);
      if (st.slow > 45 && st.scale > 0.7) { st.scale *= 0.8; st.slow = 0; }
      const W = Math.floor(frame.width), H = Math.floor(frame.height);
      if (glc.width !== W || glc.height !== H) { glc.width = W; glc.height = H; gl.viewport(0, 0, W, H); }
      gl.uniform2f(U.res, W, H);
      gl.uniform2f(U.isize, isize[0], isize[1]);
      gl.uniform1f(U.t, t % 100);
      gl.uniform1f(U.flow, st.flow);
      gl.uniform1f(U.bass, st.bass * g);
      gl.uniform1f(U.mid, st.mid * g);
      gl.uniform1f(U.high, st.high * g);
      gl.uniform1f(U.beat, st.beat * g);
      pours(dt, live);
      gl.uniform4fv(U.D, st.D);
      gl.uniform4fv(U.G, st.G);
      gl.uniform2fv(U.SL, st.SL);
      gl.uniform1f(U.hue, state.S.lbhue * Math.PI / 180);
      gl.uniform1f(U.grad, state.S.lbgrad / 100);
      gl.uniform1f(U.head, st.head % 30720 + st.acc);
      st.pal = state.S.lbpal; st.lens = state.S.lblens ? 1 : 0;
      gl.uniform1f(U.pal, st.pal);
      gl.uniform1f(U.lens, st.lens);
      gl.uniform1f(U.useImg, useImg);
      gl.uniform2f(U.com, com[0], com[1]);
      gl.uniform1f(U.snap, st.snap * g);
      gl.uniform1f(U.sec, st.sec);
      gl.uniform3f(U.ages, st.ages[0], st.ages[1], st.ages[2]);
      gl.uniform3f(U.amps, st.amps[0] * g, st.amps[1] * g, st.amps[2] * g);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // composite to the visible canvas with the look controls
    const ctx = frame.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.filter = 'brightness(' + state.S.brightness + ') contrast(' + state.S.contrast + ')';
    ctx.drawImage(glc, 0, 0, frame.width, frame.height);
    ctx.filter = 'none';
  };

  return {
    ok: true,
    draw,
    loadImage,
    clearImage: () => { useImg = 0; },
    reset: () => { map = null; },
    begin: (f: any, id: number) => { (state.liquid as any)._token = id; map = null; lbAnalyse(f, id); },
  };
}

/* ------------------------------ driver / factory --------------------------- */
function makeDraw(mode: Mode) {
  return (frame: FrameBase) => {
    const canvas = frame.ctx.canvas;
    const state = getState(canvas, mode);
    const W = frame.width, H = frame.height;
    resize(state, W, H);
    const t = frame.time;
    let dt = t - state.last;
    if (dt < 0 || dt > 0.1) dt = 0.016;
    state.last = t;
    Object.assign(state.S, DEFAULT_S, frame.config);
    state.S.mode = mode;
    state.live = !!(frame.audio.bass > 1e-4 || frame.audio.mid > 1e-4 || frame.audio.treble > 1e-4 || frame.audio.level > 1e-4);
    state.reduceMotion = !!frame.reduceMotion;
    state.lensText = typeof frame.config.lensText === 'string' ? frame.config.lensText : DEFAULT_S.lensText;
    analyse(state, frame.audio, t, dt);
    for (let i = 0; i < 64; i++) state.spec[i] = state.A.bins[i] * 0.55;
    if (mode === 'liquid') {
      if (state.liquid && state.liquid.ok) state.liquid.draw(t, dt, frame);
      else { frame.ctx.fillStyle = '#000'; frame.ctx.fillRect(0, 0, W, H); }
    } else if (state.W) {
      render2d(state, t, dt, frame.ctx);
    }
  };
}

function controlsFor(mode: Mode) {
  const out: any[] = [];
  for (const def of SLIDERS) {
    const modes = def[5].split(' ');
    if (!modes.includes(mode)) continue;
    out.push({
      key: def[0], label: def[1], type: 'slider',
      min: def[2], max: def[3], step: def[4], default: DEFAULT_S[def[0]],
      format: (v: number) => {
        const step = def[4];
        return step >= 1 ? String(Math.round(v)) : v.toFixed(Math.min(2, String(step).split('.')[1]?.length || 2));
      },
      group: ({ shape: 'Shape', motion: 'Motion', look: 'Appearance', audio: 'Audio response' } as const)[def[6] as 'shape' | 'motion' | 'look' | 'audio'],
    });
  }
  // audio tab: gain / band multipliers / idle + autogain behaviour
  out.push({ key: 'idle', label: 'Idle motion when paused', type: 'switch', default: true, group: 'Audio response' });
  out.push({ key: 'autogain', label: 'Auto gain', type: 'switch', default: true, group: 'Audio response' });
  if (mode !== 'liquid') {
    out.push({ key: 'tint', label: 'Tint', type: 'color', default: '#ffffff', group: 'Appearance' });
  }
  if (mode === 'glass') {
    out.push({ key: 'lensText', label: 'Lens text', type: 'text', default: DEFAULT_S.lensText, group: 'Typography' });
  }
  if (mode === 'liquid') {
    out.push({ key: 'lbpal', label: 'Colours', type: 'select', default: '0', options: LB_PALETTES.map((label, i) => ({ value: String(i), label })), group: 'Appearance' });
    out.push({ key: 'lblens', label: 'Round lens mask', type: 'switch', default: false, group: 'Appearance' });
  }
  return out;
}

function monobloomVisualiser(mode: Mode, meta: { name: string; description: string; category: string }): VisualiserRenderer {
  const controls = controlsFor(mode);
  return makeEffect({
    id: `monobloom-${mode}`,
    name: meta.name,
    description: meta.description,
    category: meta.category,
    controls,
    draw: makeDraw(mode),
  });
}

export const MONOBLOOM_VISUALISERS: VisualiserRenderer[] = [
  monobloomVisualiser('tunnel', {
    name: 'Monobloom Tunnel',
    description: 'A black-and-white hexagonal kaleidoscope tunnel that spins to the music.',
    category: 'Monobloom',
  }),
  monobloomVisualiser('flow', {
    name: 'Monobloom Flow field',
    description: 'White particles drifting through a living audio-reactive flow field.',
    category: 'Monobloom',
  }),
  monobloomVisualiser('light', {
    name: 'Monobloom Light processes',
    description: 'Dotted curves that warp and breathe with the spectrum.',
    category: 'Monobloom',
  }),
  monobloomVisualiser('glass', {
    name: 'Monobloom Glass lens',
    description: 'A magnifying glass that refracts lens text or an image over the stage.',
    category: 'Monobloom',
  }),
  monobloomVisualiser('liquid', {
    name: 'Monobloom Liquid bloom',
    description: 'A WebGL bloom of poured paint that reacts to the track in real time.',
    category: 'Monobloom',
  }),
];
