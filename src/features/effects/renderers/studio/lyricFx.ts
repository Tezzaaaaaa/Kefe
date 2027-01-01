/**
 * Lyric FX Studio — the five scenes from the supplied "Lyric effects FX"
 * canvas studio (Polestar marking system, Hello glass-neon tube, AUX mono
 * strips, VHS CRT OSD, Sunset distressed label poster), converted to native
 * Kefe lyric treatments.
 *
 * The studio's line sequences become the active/previous/next lyric lines,
 * its 1Hz-pulse/analyser bass energy becomes the frame audio bands, and its
 * per-scene toggles (surface, motion, grid/marks, glow/speed/tube, grain/
 * tick, scanlines/jitter, paper/distress) become editor controls. All motion
 * is a pure function of frame time + audio so previews match exports.
 */
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber, readString } from '@/engine/contracts';
import { clamp, makeOffscreen, type C } from './y2kShared';
import { engravedFrame, flourish, goldDust, METALS } from '../luxe';
import { HELLO_SEGMENTS } from './helloSegments';
import { radialPool, shadeHex } from '../../premiumFinish';

/* ------------------------------------------------------------------ shared utils */

const PALETTE = {
  black: '#000000', g11: '#53565A', g9: '#75787B', g7: '#97999B', g5: '#B1B3B3',
  g3: '#C8C9C7', g1: '#D9D9D6', g0: '#ECECE7', white: '#FFFFFF', gold: '#F6BE00',
} as const;

interface Surface {
  name: string; bg: string; ink: string; leadInk: string; grid: string;
  dashTrack: string; dashFill: string; dashTip: string;
  starLight: string; starLightHi: string; starDark: string; starDarkHi: string;
  marks: string; marksText: string; meta: string; frameBorder: string;
}

const SURFACES: Record<string, Surface> = {
  grey0: {
    name: 'Grey 0', bg: PALETTE.g0, ink: PALETTE.black, leadInk: PALETTE.g11,
    grid: 'rgba(151, 153, 155, 0.38)', dashTrack: PALETTE.g3, dashFill: PALETTE.black,
    dashTip: PALETTE.gold, starLight: PALETTE.g11, starLightHi: '#6E7175', starDark: PALETTE.black, starDarkHi: '#1D1F21',
    marks: 'rgba(83, 86, 90, 0.32)', marksText: 'rgba(83, 86, 90, 0.58)',
    meta: PALETTE.g11, frameBorder: PALETTE.g3,
  },
  white: {
    name: 'White', bg: PALETTE.white, ink: PALETTE.black, leadInk: PALETTE.g11,
    grid: 'rgba(177, 179, 179, 0.42)', dashTrack: PALETTE.g1, dashFill: PALETTE.black,
    dashTip: PALETTE.gold, starLight: PALETTE.g11, starLightHi: '#75787B', starDark: PALETTE.black, starDarkHi: '#1D1F21',
    marks: 'rgba(117, 120, 123, 0.30)', marksText: 'rgba(117, 120, 123, 0.56)',
    meta: PALETTE.g9, frameBorder: PALETTE.g1,
  },
  black: {
    name: 'Black', bg: PALETTE.black, ink: PALETTE.white, leadInk: PALETTE.g5,
    grid: 'rgba(117, 120, 123, 0.28)', dashTrack: '#2C2E30', dashFill: PALETTE.white,
    dashTip: PALETTE.gold, starLight: PALETTE.white, starLightHi: '#FFFFFF', starDark: PALETTE.g5, starDarkHi: '#D0D2D2',
    marks: 'rgba(177, 179, 179, 0.26)', marksText: 'rgba(177, 179, 179, 0.52)',
    meta: PALETTE.g7, frameBorder: '#262729',
  },
  gold: {
    name: 'Swedish Gold', bg: PALETTE.gold, ink: PALETTE.black, leadInk: 'rgba(0, 0, 0, 0.68)',
    grid: 'rgba(0, 0, 0, 0.14)', dashTrack: 'rgba(0, 0, 0, 0.18)', dashFill: PALETTE.black,
    dashTip: PALETTE.white, starLight: '#3B2E00', starLightHi: '#594500', starDark: PALETTE.black, starDarkHi: '#1A1500',
    marks: 'rgba(0, 0, 0, 0.26)', marksText: 'rgba(0, 0, 0, 0.56)',
    meta: 'rgba(0, 0, 0, 0.65)', frameBorder: 'rgba(0, 0, 0, 0.22)',
  },
};

const SPECTRUM_RGB: Array<[number, number, number]> = [
  [0, 210, 255], [152, 64, 255], [255, 56, 174], [255, 78, 82], [255, 162, 46],
];

function sampleSpectrumCSS(u: number, alpha: number): string {
  const t = ((u % 1) + 1) % 1;
  const n = SPECTRUM_RGB.length;
  const scaled = t * n;
  const idx = Math.floor(scaled) % n;
  const nextIdx = (idx + 1) % n;
  const f = scaled - Math.floor(scaled);
  const sf = (1 - Math.cos(f * Math.PI)) * 0.5;
  const c0 = SPECTRUM_RGB[idx]!; const c1 = SPECTRUM_RGB[nextIdx]!;
  return `rgba(${Math.round(c0[0] + (c1[0] - c0[0]) * sf)}, ${Math.round(c0[1] + (c1[1] - c0[1]) * sf)}, ${Math.round(c0[2] + (c1[2] - c0[2]) * sf)}, ${alpha})`;
}

function cubicBezierEase(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const p1x = 0.22; const p1y = 1.0; const p2x = 0.36; const p2y = 1.0;
  let t = x;
  for (let i = 0; i < 6; i++) {
    const mt = 1 - t;
    const bx = 3 * mt * mt * t * p1x + 3 * mt * t * t * p2x + t * t * t;
    const dx = 3 * mt * mt * p1x + 6 * mt * t * (p2x - p1x) + 3 * t * t * (1 - p2x);
    if (Math.abs(dx) < 1e-6) break;
    t = clamp(t - (bx - x) / dx, 0, 1);
  }
  const mt = 1 - t;
  return 3 * mt * mt * t * p1y + 3 * mt * t * t * p2y + t * t * t;
}

function easeInOutSine(x: number): number {
  const t = clamp(x, 0, 1);
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatIdx(i: number, total: number): string {
  return `${String(i + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
}
function formatMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
function formatHMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
function clampEllipsis(c: C, text: string, maxW: number): string {
  if (c.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 1 && c.measureText(out + '…').width > maxW) out = out.slice(0, -1);
  return out + '…';
}
function setTracking(c: C, v: string): void {
  try {
    if ('letterSpacing' in c) (c as unknown as { letterSpacing: string }).letterSpacing = v;
  } catch { /* older engines */ }
}

function splitIntoMaxTwoLines(rawText: string, c: C, maxWidth: number): string[] {
  const clean = (rawText || '').trim();
  if (!clean) return [''];
  if (clean.includes('/')) {
    const parts = clean.split('/').map((s) => s.trim()).filter(Boolean);
    return parts.length >= 2 ? [parts[0]!, parts.slice(1).join(' ')] : [parts[0] || ''];
  }
  if (c.measureText(clean).width <= maxWidth) return [clean];
  const words = clean.split(/\s+/);
  if (words.length <= 1) return [clean];
  let bestSplit = 1; let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '); const b = words.slice(i).join(' ');
    const wa = c.measureText(a).width; const wb = c.measureText(b).width;
    if (wa <= maxWidth && wb <= maxWidth) {
      const diff = Math.abs(wa - wb);
      if (diff < bestDiff) { bestDiff = diff; bestSplit = i; }
    }
  }
  let line1 = words.slice(0, bestSplit).join(' ');
  let line2 = words.slice(bestSplit).join(' ');
  if (c.measureText(line1).width > maxWidth) {
    let acc = words[0]!; let idx = 1;
    while (idx < words.length && c.measureText(acc + ' ' + words[idx]).width <= maxWidth) { acc += ' ' + words[idx]; idx++; }
    line1 = acc; line2 = words.slice(idx).join(' ');
  }
  return line2 ? [line1, line2] : [line1];
}

/* HELLO arc-length samples (320 points over the bespoke monoline spline). */
interface HelloPt { x: number; y: number; u: number }
const HELLO_SAMPLES: HelloPt[] = (() => {
  const evalCubic = (p0: [number, number], p1: [number, number], p2: [number, number], p3: [number, number], t: number): [number, number] => {
    const mt = 1 - t; const mt2 = mt * mt; const t2 = t * t;
    return [
      mt2 * mt * p0[0] + 3 * mt2 * t * p1[0] + 3 * mt * t2 * p2[0] + t2 * t * p3[0],
      mt2 * mt * p0[1] + 3 * mt2 * t * p1[1] + 3 * mt * t2 * p2[1] + t2 * t * p3[1],
    ];
  };
  const raw: Array<{ x: number; y: number; d: number }> = [];
  let totalLen = 0; let prev: [number, number] | null = null;
  for (let s = 0; s < HELLO_SEGMENTS.length; s++) {
    const [p0, p1, p2, p3] = HELLO_SEGMENTS[s]!;
    for (let i = s === 0 ? 0 : 1; i <= 26; i++) {
      const pt = evalCubic(p0, p1, p2, p3, i / 26);
      if (prev) totalLen += Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
      raw.push({ x: pt[0], y: pt[1], d: totalLen });
      prev = pt;
    }
  }
  const targetCount = 320;
  const out: HelloPt[] = [];
  let cursor = 0;
  for (let i = 0; i <= targetCount; i++) {
    const targetD = (i / targetCount) * totalLen;
    while (cursor < raw.length - 2 && raw[cursor + 1]!.d < targetD) cursor++;
    const a = raw[cursor]!; const b = raw[cursor + 1]!;
    const f = clamp((targetD - a.d) / Math.max(1e-5, b.d - a.d), 0, 1);
    out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, u: i / targetCount });
  }
  return out;
})();

/* Cached grain/paper tiles (built lazily; null-safe without canvas support). */
let auxGrainCanvas: HTMLCanvasElement | null = null;
let paperTextureCanvas: HTMLCanvasElement | null = null;
let erodeCanvas: HTMLCanvasElement | null = null;

function buildAuxGrain(): HTMLCanvasElement | null {
  if (auxGrainCanvas) return auxGrainCanvas;
  const off = makeOffscreen(256, 256);
  if (!off) return null;
  const gctx = off.ctx;
  try {
    const img = gctx.createImageData(256, 256);
    const rng = mulberry32(1013);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = rng() > 0.5 ? 255 : 0;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v;
      img.data[i + 3] = Math.round(rng() * 26);
    }
    gctx.putImageData(img, 0, 0);
  } catch { /* texture optional */ }
  auxGrainCanvas = off.canvas;
  return auxGrainCanvas;
}

function buildPaperTexture(): HTMLCanvasElement | null {
  if (paperTextureCanvas) return paperTextureCanvas;
  const off = makeOffscreen(512, 512);
  if (!off) return null;
  const pctx = off.ctx;
  const rng = mulberry32(2026);
  pctx.fillStyle = 'rgba(0,0,0,0)';
  pctx.clearRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const x = rng() * 512; const y = rng() * 512; const len = 2 + rng() * 9; const ang = rng() * Math.PI;
    pctx.strokeStyle = rng() > 0.5 ? 'rgba(60,44,30,0.10)' : 'rgba(255,250,240,0.10)';
    pctx.lineWidth = 1;
    pctx.beginPath(); pctx.moveTo(x, y); pctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); pctx.stroke();
  }
  for (let i = 0; i < 500; i++) {
    pctx.fillStyle = rng() > 0.5 ? 'rgba(90,70,50,0.12)' : 'rgba(255,255,255,0.10)';
    pctx.fillRect(rng() * 512, rng() * 512, 1.4, 1.4);
  }
  paperTextureCanvas = off.canvas;
  return paperTextureCanvas;
}

function buildErodePattern(): HTMLCanvasElement | null {
  if (erodeCanvas) return erodeCanvas;
  const off = makeOffscreen(256, 256);
  if (!off) return null;
  const ectx = off.ctx;
  const rng = mulberry32(9917);
  ectx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 640; i++) {
    ectx.fillStyle = `rgba(0,0,0,${0.25 + rng() * 0.6})`;
    ectx.beginPath(); ectx.arc(rng() * 256, rng() * 256, 0.6 + rng() * 2.4, 0, Math.PI * 2); ectx.fill();
  }
  for (let i = 0; i < 90; i++) {
    ectx.strokeStyle = `rgba(0,0,0,${0.15 + rng() * 0.3})`;
    ectx.lineWidth = 0.8;
    const x = rng() * 256; const y = rng() * 256;
    ectx.beginPath(); ectx.moveTo(x, y); ectx.lineTo(x + (rng() - 0.5) * 26, y + (rng() - 0.5) * 4); ectx.stroke();
  }
  erodeCanvas = off.canvas;
  return erodeCanvas;
}

/* Frame-derived studio state. */
interface StudioState {
  text: string; prevText: string; nextText: string;
  allLines: string[]; activeIdx: number; total: number;
  lineProgress: number; transitionT: number; bass: number; elapsed: number;
}

function studioState(frame: LyricFrame, fallback: string): StudioState {
  const line = frame.line;
  const text = (line.text || line.nextText || fallback).trim() || fallback;
  const prevText = line.previousText || '';
  const nextText = line.nextText || '';
  const historyTexts = (line.history ?? []).map((h) => h.text);
  const nextLines = line.nextLines ?? (nextText ? [nextText] : []);
  const allLines = [...historyTexts, text, ...nextLines].filter((s) => s.trim().length > 0);
  let activeIdx = historyTexts.length;
  if (allLines[activeIdx] !== text) activeIdx = Math.max(0, allLines.indexOf(text));
  const startMs = line.startMs ?? 0;
  const transitionT = line.upcoming ? 1 : clamp((frame.time * 1000 - startMs) / 620, 0, 1);
  return {
    text, prevText, nextText, allLines,
    activeIdx: clamp(activeIdx, 0, Math.max(0, allLines.length - 1)),
    total: Math.max(1, allLines.length),
    lineProgress: clamp(line.progress ?? 0, 0, 1),
    transitionT,
    bass: frame.reduceMotion ? 0 : clamp(frame.audio.bass * 0.9 + frame.audio.beat * 0.25, 0, 1),
    elapsed: frame.reduceMotion ? 0 : frame.time,
  };
}

function baseRenderer(partial: Omit<LyricRenderer, 'kind' | 'draw'>, draw: (c: C, w: number, h: number, frame: LyricFrame) => void): LyricRenderer {
  return {
    kind: 'lyric',
    ...partial,
    draw(frame) {
      if (frame.width <= 0 || frame.height <= 0) return;
      draw(frame.ctx, frame.width, frame.height, frame);
    },
  };
}

/* ------------------------------------------------------------------ 1. Polestar */

function drawPolestarStar(c: C, cx: number, cy: number, radius: number, theme: Surface, energy: number, angleRad: number, showMarks: boolean, surfaceId: string): void {
  c.save(); c.translate(cx, cy);
  if (showMarks) {
    const box = radius * 1.12; const ext = radius * 0.34;
    c.save();
    c.strokeStyle = theme.marks; c.lineWidth = Math.max(0.7, radius * 0.011);
    c.strokeRect(-box, -box, box * 2, box * 2);
    c.beginPath();
    c.moveTo(-box - ext, 0); c.lineTo(box + ext, 0);
    c.moveTo(0, -box - ext); c.lineTo(0, box + ext);
    c.stroke();
    const tick = Math.max(3, radius * 0.08);
    c.beginPath();
    c.moveTo(-box, -box - tick * 1.55); c.lineTo(box, -box - tick * 1.55);
    c.moveTo(-box, -box - tick * 2.05); c.lineTo(-box, -box - tick * 1.05);
    c.moveTo(box, -box - tick * 2.05); c.lineTo(box, -box - tick * 1.05);
    c.moveTo(box + tick * 1.55, -box); c.lineTo(box + tick * 1.55, box);
    c.moveTo(box + tick * 1.05, -box); c.lineTo(box + tick * 2.05, -box);
    c.moveTo(box + tick * 1.05, box); c.lineTo(box + tick * 2.05, box);
    c.moveTo(0, -box - tick * 1.85); c.lineTo(0, -box - tick * 1.25);
    c.moveTo(box + tick * 1.25, 0); c.lineTo(box + tick * 1.85, 0);
    c.stroke();
    const labelSize = Math.max(7.5, Math.min(9.5, radius * 0.15));
    c.fillStyle = theme.marksText;
    c.font = `400 ${labelSize}px "Inter", "Helvetica Neue", Arial, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'bottom';
    c.fillText('100', 0, -box - tick * 2.1);
    c.fillText('47', box * 0.5, -box - tick * 1.7);
    c.fillText('42.5', -box * 0.5, -box - tick * 1.7);
    c.save(); c.translate(box + tick * 2.4, 0); c.rotate(Math.PI * 0.5); c.textBaseline = 'bottom'; c.fillText('100', 0, 0); c.restore();
    c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText('45°', box * 0.24, -box * 0.42);
    c.restore();
  }
  const scale = 1 + energy * 0.04;
  c.scale(scale, scale); c.rotate(angleRad);
  const r = radius; const gap = r * 0.017; const waist = r * 0.165; const tipShift = r * 0.012;
  const darkGrad = c.createLinearGradient(-r * 0.2, -r, waist, r);
  darkGrad.addColorStop(0, theme.starDarkHi); darkGrad.addColorStop(0.55, theme.starDark); darkGrad.addColorStop(1, theme.starDarkHi);
  const lightGrad = c.createLinearGradient(-r, 0, r, 0);
  lightGrad.addColorStop(0, theme.starLightHi); lightGrad.addColorStop(0.5, theme.starLight); lightGrad.addColorStop(1, theme.starLightHi);
  c.beginPath();
  c.moveTo(-tipShift, -r); c.lineTo(waist, -waist); c.lineTo(gap, -gap); c.lineTo(-tipShift * 0.5, -waist * 0.92);
  c.closePath(); c.fillStyle = darkGrad; c.fill();
  c.beginPath();
  c.moveTo(r, -tipShift); c.lineTo(waist * 0.92, -tipShift * 0.5); c.lineTo(gap, -gap); c.lineTo(waist, -waist);
  c.closePath(); c.fillStyle = lightGrad; c.fill();
  c.beginPath();
  c.moveTo(-r, tipShift); c.lineTo(-waist, waist); c.lineTo(-gap, gap); c.lineTo(-waist * 0.92, tipShift * 0.5);
  c.closePath(); c.fillStyle = lightGrad; c.fill();
  c.beginPath();
  c.moveTo(tipShift, r); c.lineTo(tipShift * 0.5, waist * 0.92); c.lineTo(-gap, gap); c.lineTo(-waist, waist);
  c.closePath(); c.fillStyle = darkGrad; c.fill();
  if (energy > 0.18 && surfaceId !== 'gold') {
    c.save();
    c.strokeStyle = PALETTE.gold;
    c.globalAlpha = Math.min(0.7, (energy - 0.18) * 0.95);
    c.lineWidth = Math.max(1, r * 0.022);
    c.beginPath();
    c.moveTo(gap, -gap); c.lineTo(waist, -waist);
    c.moveTo(-gap, gap); c.lineTo(-waist, waist);
    c.stroke(); c.restore();
  }
  c.restore();
}

const polestarControls: ControlDefinition[] = [
  { key: 'surface', label: 'Surface', type: 'select', default: 'grey0', options: [
    { value: 'grey0', label: 'Grey 0' }, { value: 'white', label: 'White' }, { value: 'black', label: 'Black' }, { value: 'gold', label: 'Swedish Gold' },
  ], group: 'Polestar' },
  { key: 'motion', label: 'Motion', type: 'select', default: 'mask', options: [
    { value: 'mask', label: 'Mask Slide' }, { value: 'sweep', label: 'Dash Sweep' }, { value: 'crossfade', label: 'Crossfade' },
  ], group: 'Polestar' },
  { key: 'showGrid', label: 'Grid', type: 'switch', default: true, group: 'Polestar' },
  { key: 'showMarks', label: 'Marks', type: 'switch', default: true, group: 'Polestar' },
];

const POLESTAR_EFFECT: LyricRenderer = baseRenderer({
  id: 'polestar-marking',
  name: 'Polestar Marking',
  description: 'Gothenburg design-film precision: grid-locked baselines, gold dash progress and the bevelled Polestar star over the active lyric.',
  category: 'Typography',
  fontStack: '"Inter", "Helvetica Neue", Arial, sans-serif',
  previewCycle: 3.6,
  controls: polestarControls,
  defaultConfig: configFromControls(polestarControls),
}, (c, w, h, frame) => {
  const st = studioState(frame, 'Pure progression');
  const surfaceId = readString(frame.config, 'surface', 'grey0');
  const theme = SURFACES[surfaceId] ?? SURFACES.grey0!;
  const motion = readString(frame.config, 'motion', 'mask');
  const showGrid = readBoolean(frame.config, 'showGrid', true);
  const showMarks = readBoolean(frame.config, 'showMarks', true);
  const isPortrait = h > w * 1.15;
  const isSquare = !isPortrait && Math.abs(w - h) / Math.max(w, h) < 0.12;
  c.save();
  const surfaceGrad = c.createLinearGradient(0, 0, 0, h);
  surfaceGrad.addColorStop(0, shadeHex(theme.bg, 0.03));
  surfaceGrad.addColorStop(0.55, theme.bg);
  surfaceGrad.addColorStop(1, shadeHex(theme.bg, -0.05));
  c.fillStyle = surfaceGrad; c.fillRect(0, 0, w, h);
  const marginX = isPortrait ? w * 0.085 : isSquare ? w * 0.08 : w * 0.075;
  const contentW = w - marginX * 2;
  const fontSize = Math.round(isPortrait ? Math.min(w * 0.105, h * 0.056) : isSquare ? Math.min(w * 0.086, h * 0.086) : Math.min(w * 0.074, h * 0.122));
  const gridStep = Math.max(5, Math.round(fontSize * 0.145));
  const snapToGrid = (y: number, top: number) => top + Math.round((y - top) / gridStep) * gridStep;
  const markingTop = Math.round(isPortrait ? h * 0.30 : isSquare ? h * 0.28 : h * 0.24);
  const leadBaselineY = snapToGrid(markingTop + fontSize * 0.96, markingTop);
  const dashThickness = Math.max(3, Math.round(fontSize * 0.095));
  const dashY = snapToGrid(leadBaselineY + fontSize * 0.54, markingTop);
  const activeLine1BaselineY = snapToGrid(dashY + dashThickness + fontSize * 1.44, markingTop);
  const activeLine2BaselineY = snapToGrid(activeLine1BaselineY + fontSize * 1.08, markingTop);
  const lineHeight = activeLine2BaselineY - activeLine1BaselineY;
  const activeTopY = dashY + dashThickness + fontSize * 0.52;
  const markingBottom = activeLine2BaselineY + gridStep * 3;
  if (showGrid) {
    c.save();
    c.strokeStyle = theme.grid; c.lineWidth = Math.max(0.6, w * 0.00072);
    for (let y = markingTop; y <= markingBottom; y += gridStep) {
      const sy = y + 0.5;
      c.beginPath(); c.moveTo(marginX, sy); c.lineTo(w - marginX, sy); c.stroke();
    }
    c.restore();
  }
  const fontFamily = '"Inter", "Helvetica Neue", Arial, sans-serif';
  const fontStr = `400 ${fontSize}px ${fontFamily}`;
  c.font = fontStr; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; setTracking(c, '-0.03em');
  const activeRaw = st.text;
  const prevRaw = st.prevText || 'Polestar';
  const activeWrapped = splitIntoMaxTwoLines(activeRaw, c, contentW);
  const leadDisplay = splitIntoMaxTwoLines(prevRaw, c, contentW)[0]!;
  const easeT = cubicBezierEase(st.transitionT);
  c.save();
  if (motion === 'mask') {
    c.beginPath(); c.rect(marginX, leadBaselineY - fontSize * 1.05, contentW, fontSize * 1.25); c.clip();
    c.globalAlpha = 0.6 + 0.4 * easeT; c.fillStyle = theme.leadInk;
    c.fillText(leadDisplay, marginX, leadBaselineY + (1 - easeT) * fontSize * 0.25);
  } else if (motion === 'crossfade') {
    c.globalAlpha = 0.52 + 0.48 * easeT; c.fillStyle = theme.leadInk;
    c.fillText(leadDisplay, marginX, leadBaselineY + (1 - easeT) * 1.0);
  } else {
    c.fillStyle = theme.leadInk; c.fillText(leadDisplay, marginX, leadBaselineY);
  }
  c.restore();
  const dashProgress = clamp(st.lineProgress, 0.08, 1);
  const sweepWidth = contentW * dashProgress;
  c.fillStyle = theme.dashTrack; c.fillRect(marginX, dashY, contentW, dashThickness);
  c.fillStyle = theme.dashFill; c.fillRect(marginX, dashY, sweepWidth, dashThickness);
  const tipW = Math.max(dashThickness * 1.7, Math.min(20, contentW * 0.02));
  if (st.bass > 0.06) {
    c.fillStyle = theme.dashTip;
    c.fillRect(Math.max(marginX, marginX + sweepWidth - tipW), dashY, Math.min(tipW, sweepWidth), dashThickness);
  }
  c.save();
  c.font = fontStr; setTracking(c, '-0.03em'); c.fillStyle = theme.ink;
  const baselines = [activeLine1BaselineY, activeLine2BaselineY];
  if (motion === 'mask') {
    activeWrapped.slice(0, 2).forEach((lineText, idx) => {
      const by = baselines[idx]!;
      const localEase = cubicBezierEase(clamp((st.transitionT - idx * 0.14) / 0.86, 0, 1));
      c.save();
      c.beginPath(); c.rect(marginX, by - fontSize * 0.98, contentW + 8, fontSize * 1.24); c.clip();
      c.globalAlpha = 0.12 + 0.88 * localEase;
      c.fillText(lineText, marginX, by + (1 - localEase) * (fontSize * 0.94));
      c.restore();
    });
  } else if (motion === 'sweep') {
    const clipW = contentW * clamp(st.transitionT * 0.35 + dashProgress * 1.12, 0.02, 1);
    c.save(); c.beginPath(); c.rect(marginX, activeTopY - 4, clipW, lineHeight * 2.5); c.clip();
    activeWrapped.slice(0, 2).forEach((t2, idx) => c.fillText(t2, marginX, baselines[idx]!));
    c.restore();
    c.save(); c.beginPath(); c.rect(marginX + clipW, activeTopY - 4, Math.max(0, contentW - clipW), lineHeight * 2.5); c.clip();
    c.globalAlpha = 0.13; activeWrapped.slice(0, 2).forEach((t2, idx) => c.fillText(t2, marginX, baselines[idx]!));
    c.restore();
  } else {
    c.save(); c.globalAlpha = easeT;
    activeWrapped.slice(0, 2).forEach((t2, idx) => c.fillText(t2, marginX, baselines[idx]! + (1 - easeT) * 1.5));
    c.restore();
  }
  c.restore();
  const starRadius = isPortrait ? w * 0.088 : isSquare ? w * 0.068 : Math.min(w * 0.048, h * 0.082);
  const starX = w - marginX - starRadius * 1.15;
  const starY = isPortrait ? h * 0.145 : Math.max(starRadius * 1.45, markingTop * 0.50);
  drawPolestarStar(c, starX, starY, starRadius, theme, st.bass, st.activeIdx * Math.PI * 0.5, showMarks, surfaceId);
  const metaSize = Math.max(9.5, Math.min(12.5, Math.min(w, h) * 0.018));
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.font = `500 ${Math.round(metaSize * 1.18)}px ${fontFamily}`; setTracking(c, '-0.03em');
  c.fillStyle = theme.ink;
  c.fillText('Polestar', marginX, isPortrait ? h * 0.075 : Math.max(metaSize * 2.1, h * 0.082));
  const bottomY = h - (isPortrait ? h * 0.06 : Math.max(metaSize * 1.7, h * 0.068));
  c.font = `400 ${metaSize}px ${fontFamily}`; setTracking(c, '0.02em');
  c.fillStyle = theme.meta;
  c.fillText(`${formatIdx(st.activeIdx, st.total)}  —  ${theme.name.toUpperCase()}`, marginX, bottomY);
  c.textAlign = 'right';
  c.fillText(motion === 'mask' ? 'MASK SLIDE' : motion === 'sweep' ? 'DASH SWEEP' : 'CROSSFADE REGISTER', w - marginX, bottomY);
  setTracking(c, '0px');
  c.restore();
});

/* ------------------------------------------------------------------ 2. Hello */

const helloControls: ControlDefinition[] = [
  { key: 'helloMode', label: 'Effect', type: 'select', default: 'draw', options: [
    { value: 'draw', label: 'Draw-On' }, { value: 'loop', label: 'Loop Ribbon' }, { value: 'beat', label: 'Beat Glow' },
  ], group: 'Hello' },
  { key: 'atelier', label: 'Atelier detailing', type: 'switch', default: true, group: 'Hello' },
  { key: 'glow', label: 'Glow', type: 'slider', default: 1.15, min: 0.2, max: 2.0, step: 0.05, group: 'Hello' },
  { key: 'speed', label: 'Speed', type: 'slider', default: 1.0, min: 0.2, max: 2.5, step: 0.05, group: 'Hello' },
  { key: 'tube', label: 'Tube', type: 'slider', default: 1.0, min: 0.6, max: 1.6, step: 0.05, group: 'Hello' },
];

const HELLO_EFFECT: LyricRenderer = baseRenderer({
  id: 'hello-neon',
  name: 'Hello Neon',
  description: 'Apple-keynote glass tube: the bespoke monoline “hello” spline lights up along the stroke as if being written, other lines written on in flowing Sacramento cursive.',
  category: 'Neon & Light',
  fontStack: '"Sacramento", cursive, sans-serif',
  previewCycle: 4.8,
  controls: helloControls,
  defaultConfig: configFromControls(helloControls),
}, (c, w, h, frame) => {
  const st = studioState(frame, 'hello');
  const helloMode = readString(frame.config, 'helloMode', 'draw');
  const glowIntensity = readNumber(frame.config, 'glow', 1.15);
  const ribbonSpeed = readNumber(frame.config, 'speed', 1.0);
  const tubeThickness = readNumber(frame.config, 'tube', 1.0);
  const rawText = st.text.trim();
  const isIconicHello = rawText.toLowerCase() === 'hello';
  const beatBoost = helloMode === 'beat' ? 1 + st.bass * 1.25 : 1 + st.bass * 0.42;
  const shimmer = 0.94 + Math.sin(st.elapsed * 2.1) * 0.06;
  const glowAmt = glowIntensity * beatBoost * shimmer;
  const phase = st.elapsed * 0.35 * ribbonSpeed;
  // Deterministic ignition sputter for the writing nib: mostly steady, with
  // occasional dips as a real neon tube struggles to catch.
  const hash1 = (n: number): number => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const flickerAt = (): number => {
    const sputter = hash1(Math.floor(st.elapsed * 24) + 7);
    return sputter < 0.14 ? 0.35 : 0.78 + sputter * 0.45;
  };
  let drawProgress = 1;
  if (helloMode === 'draw') drawProgress = easeInOutSine(clamp(st.lineProgress / 0.62, 0, 1));
  else if (helloMode === 'loop') drawProgress = clamp(easeInOutSine(clamp(st.transitionT * 1.35, 0, 1)), 0, 1);
  c.save();
  c.fillStyle = '#000000'; c.fillRect(0, 0, w, h);
  c.save();
  c.globalCompositeOperation = 'lighter';
  const ambG = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.04, w * 0.5, h * 0.5, Math.max(w, h) * 0.52);
  ambG.addColorStop(0, sampleSpectrumCSS(phase * 0.25 + 0.15, Math.min(0.14, 0.065 * glowAmt)));
  ambG.addColorStop(0.55, sampleSpectrumCSS(phase * 0.25 + 0.58, Math.min(0.08, 0.032 * glowAmt)));
  ambG.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = ambG; c.fillRect(0, 0, w, h);
  c.restore();
  if (isIconicHello) {
    const baseBoxW = 600; const baseBoxH = 260;
    const isPortrait = h > w * 1.15;
    const scale = isPortrait ? Math.min((w * 0.86) / baseBoxW, (h * 0.42) / baseBoxH) : Math.min((w * 0.72) / baseBoxW, (h * 0.62) / baseBoxH);
    const offsetX = (w - baseBoxW * scale) * 0.5;
    const offsetY = (h - baseBoxH * scale) * 0.5 - h * 0.015;
    const tubeR = Math.max(8, 22 * scale * tubeThickness);
    const maxIdx = Math.max(2, Math.floor((HELLO_SAMPLES.length - 1) * drawProgress));
    const sampleColorAt = (pt: HelloPt, alpha: number) => sampleSpectrumCSS(pt.u * 2.15 + phase * 0.32, alpha);
    const drawChunkPass = (lineWidth: number, alpha: number, blurPx: number, compositeOp: GlobalCompositeOperation, shiftX: number, shiftY: number, whiteCore: boolean, startIdx = 0, endIdx = maxIdx, glass = false) => {
      c.save();
      c.translate(offsetX + shiftX, offsetY + shiftY); c.scale(scale, scale);
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.lineWidth = lineWidth / scale;
      c.globalCompositeOperation = compositeOp;
      const step = 2;
      for (let i = startIdx; i < endIdx; i += step) {
        const end = Math.min(endIdx, i + step);
        const mid = HELLO_SAMPLES[Math.floor((i + end) * 0.5)]!;
        const col = glass ? `rgba(235, 242, 255, ${alpha})` : whiteCore ? `rgba(255, 255, 255, ${alpha})` : sampleColorAt(mid, alpha);
        c.shadowColor = blurPx > 0 ? col : 'transparent';
        c.shadowBlur = blurPx;
        c.strokeStyle = col;
        c.beginPath();
        c.moveTo(HELLO_SAMPLES[i]!.x, HELLO_SAMPLES[i]!.y);
        for (let k = i + 1; k <= end; k++) c.lineTo(HELLO_SAMPLES[k]!.x, HELLO_SAMPLES[k]!.y);
        c.stroke();
      }
      c.restore();
    };
    // The unlit glass tube sits ahead of the nib, faintly visible in the dark,
    // so the word reads as lighting up stroke by stroke as it is written.
    if (drawProgress < 0.995 && helloMode !== 'beat') {
      drawChunkPass(tubeR * 1.04, 0.05, 0, 'screen', 0, 0, false, 0, HELLO_SAMPLES.length - 1, true);
      drawChunkPass(tubeR * 0.55, 0.075, 0, 'screen', 0, 0, false, 0, HELLO_SAMPLES.length - 1, true);
    }
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i <= maxIdx; i += 14) {
      const pt = HELLO_SAMPLES[i]!;
      const gx = offsetX + pt.x * scale; const gy = offsetY + pt.y * scale;
      // Freshly written tube burns hotter and brighter, then cools behind the nib.
      const heat = drawProgress < 0.995 ? Math.exp(-(maxIdx - i) / 30) : 0;
      const hr = tubeR * (3.4 + glowAmt * 1.15) * (1 + heat * 0.35);
      const g = c.createRadialGradient(gx, gy, 0, gx, gy, hr);
      g.addColorStop(0, sampleColorAt(pt, Math.min(0.4, 0.085 * glowAmt * (1 + heat * 1.4))));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(gx, gy, hr, 0, Math.PI * 2); c.fill();
    }
    c.restore();
    drawChunkPass(tubeR * 1.56, Math.min(0.26, 0.14 * glowAmt), Math.min(28, tubeR * 1.05 * glowAmt), 'lighter', 0, 0, false);
    drawChunkPass(tubeR * 1.16, Math.min(0.38, 0.24 * glowAmt), Math.min(13, tubeR * 0.52 * glowAmt), 'screen', 0, 0, false);
    drawChunkPass(tubeR * 0.92, 0.58, 0, 'screen', 0, 0, false);
    drawChunkPass(tubeR * 0.68, 0.46, 0, 'lighter', 0, 0, false);
    const specShift = Math.max(0.9, tubeR * 0.13);
    drawChunkPass(tubeR * 0.20, Math.min(0.86, 0.64 * shimmer), Math.min(5, tubeR * 0.20), 'lighter', -specShift, -specShift, true);
    const writingIconic = (helloMode === 'draw' || helloMode === 'loop') && drawProgress > 0.02 && drawProgress < 0.995;
    if (writingIconic) {
      // White-hot segment right behind the nib, cooling to spectral colour.
      drawChunkPass(tubeR * 0.52, 0.5, tubeR * 0.3, 'lighter', 0, 0, true, Math.max(0, maxIdx - 44), maxIdx);
    }
    if (writingIconic) {
      const headPt = HELLO_SAMPLES[maxIdx]!;
      const prevPt = HELLO_SAMPLES[Math.max(0, maxIdx - 3)]!;
      let tx = (headPt.x - prevPt.x) * scale; let ty = (headPt.y - prevPt.y) * scale;
      const tLen = Math.hypot(tx, ty) || 1;
      tx /= tLen; ty /= tLen;
      // Hand jitter perpendicular to travel, plus ignition sputter.
      const wob = Math.sin(st.elapsed * 13.7) * Math.max(0.8, tubeR * 0.05);
      const hx = offsetX + headPt.x * scale - ty * wob;
      const hy = offsetY + headPt.y * scale + tx * wob;
      const flick = flickerAt();
      const sparkR = tubeR * 2.6 * Math.min(1.5, glowAmt) * flick;
      c.save(); c.globalCompositeOperation = 'lighter';
      const sg = c.createRadialGradient(hx, hy, 0, hx, hy, sparkR);
      sg.addColorStop(0, `rgba(255,255,255,${Math.min(0.98, 0.9 * flick)})`);
      sg.addColorStop(0.22, sampleColorAt(headPt, Math.min(0.85, 0.7 * flick)));
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = sg; c.beginPath(); c.arc(hx, hy, sparkR, 0, Math.PI * 2); c.fill();
      // Nib core and spark streaks thrown back along the stroke.
      c.fillStyle = `rgba(255,255,255,${Math.min(1, 0.95 * flick)})`;
      c.beginPath(); c.arc(hx, hy, Math.max(1.2, tubeR * 0.2), 0, Math.PI * 2); c.fill();
      c.strokeStyle = `rgba(255,255,255,${0.5 * flick})`;
      c.lineWidth = Math.max(1, tubeR * 0.06);
      c.lineCap = 'round';
      const seedB = Math.floor(st.elapsed * 18);
      const backAngle = Math.atan2(ty, tx) + Math.PI;
      c.beginPath();
      for (let k = 0; k < 4; k += 1) {
        const ang = backAngle + (hash1(seedB * 4 + k) - 0.5) * 1.15;
        const len = tubeR * (0.5 + hash1(seedB * 7 + k * 3) * 0.95) * flick;
        c.moveTo(hx, hy);
        c.lineTo(hx + Math.cos(ang) * len, hy + Math.sin(ang) * len);
      }
      c.stroke();
      c.restore();
    }
  } else {
    const isPortrait = h > w * 1.15;
    const maxTextW = w * 0.84;
    const baseSize = isPortrait ? Math.min(w * 0.26, h * 0.15) : Math.min(w * 0.22, h * 0.36);
    c.font = `400 ${Math.round(baseSize)}px "Sacramento", cursive, sans-serif`;
    // Long or portrait lines stack instead of shrinking to a thin strip.
    const rows = Math.min(3, Math.max(1, Math.ceil(c.measureText(rawText).width / (maxTextW * (isPortrait ? 1.05 : 1.5)))));
    const words = rawText.split(/\s+/);
    const perRow = rawText.length / rows;
    const textLines: string[] = [];
    for (const word of words) {
      const last = textLines[textLines.length - 1];
      if (last !== undefined && (last.length + word.length / 2 < perRow || textLines.length >= rows)) textLines[textLines.length - 1] = `${last} ${word}`;
      else textLines.push(word);
    }
    const measuredW = Math.max(...textLines.map((line) => c.measureText(line).width));
    const fontSize = measuredW > maxTextW ? baseSize * (maxTextW / measuredW) : baseSize;
    const textFont = `400 ${Math.round(fontSize)}px "Sacramento", cursive, sans-serif`;
    c.font = textFont;
    const finalW = Math.min(maxTextW, Math.max(fontSize * 1.5, ...textLines.map((line) => c.measureText(line).width)));
    const leftX = (w - finalW) * 0.5; const rightX = leftX + finalW; const centerY = h * 0.51;
    const makeSpectralGrad = (alpha: number) => {
      const g = c.createLinearGradient(leftX - finalW * 0.15, centerY, rightX + finalW * 0.15, centerY);
      for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, sampleSpectrumCSS((i / 8) * 1.25 - phase * 0.28, alpha));
      return g;
    };
    const strokeBase = Math.max(3, fontSize * 0.055 * tubeThickness);
    // Written on row by row, left to right: each row's nib edge (gently wavy,
    // like a hand) sweeps its own line before the pen drops to the next.
    const specOff = Math.max(0.75, strokeBase * 0.14);
    const totalChars = Math.max(1, textLines.reduce((sum, line) => sum + line.length, 0));
    let accChars = 0;
    textLines.forEach((line, rowIdx) => {
      const rowY = centerY + (rowIdx - (textLines.length - 1) / 2) * fontSize * 1.12;
      const rowFrac = Math.max(0.001, line.length / totalChars);
      const rowP = helloMode === 'beat' ? 1 : clamp((drawProgress - accChars / totalChars) / rowFrac, 0, 1);
      accChars += line.length;
      c.font = textFont;
      const rowW = Math.min(finalW, Math.max(fontSize, c.measureText(line).width));
      const rowLeft = w * 0.5 - rowW / 2;
      const edgeX = rowLeft + rowW * Math.min(1.08, rowP * 1.08);
      const bandTop = rowY - fontSize * 0.62;
      const bandBot = rowY + fontSize * 0.62;
      const edgeAt = (yy: number): number =>
        edgeX + Math.sin(yy * 0.055 + st.elapsed * 2.4) * fontSize * 0.05 + Math.sin(yy * 0.017 - st.elapsed * 1.1) * fontSize * 0.045;
      const writingRow = rowP > 0.02 && rowP < 0.99 && helloMode !== 'beat';
      c.save();
      c.beginPath();
      c.moveTo(rowLeft - fontSize * 0.45, bandTop);
      const edgeSegs = 10;
      for (let sIdx = 0; sIdx <= edgeSegs; sIdx += 1) {
        const yy = bandTop + (sIdx / edgeSegs) * (bandBot - bandTop);
        c.lineTo(edgeAt(yy), yy);
      }
      c.lineTo(rowLeft - fontSize * 0.45, bandBot);
      c.closePath();
      c.clip();
      c.font = textFont; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineCap = 'round';
      c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = makeSpectralGrad(Math.min(0.45, 0.28 * glowAmt));
      c.lineWidth = strokeBase * 2.45; c.shadowColor = sampleSpectrumCSS(phase * 0.35, 0.72); c.shadowBlur = Math.min(38, fontSize * 0.25 * glowAmt);
      c.strokeText(line, w * 0.5, rowY); c.restore();
      c.save(); c.globalCompositeOperation = 'screen'; c.strokeStyle = makeSpectralGrad(Math.min(0.85, 0.65 * glowAmt));
      c.lineWidth = strokeBase * 1.4; c.strokeText(line, w * 0.5, rowY); c.restore();
      c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = makeSpectralGrad(0.78);
      c.lineWidth = strokeBase * 0.90; c.strokeText(line, w * 0.5, rowY);
      c.fillStyle = makeSpectralGrad(0.44); c.fillText(line, w * 0.5, rowY); c.restore();
      c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = `rgba(255,255,255,${Math.min(0.80, 0.56 * shimmer)})`;
      c.lineWidth = Math.max(1.1, strokeBase * 0.24); c.strokeText(line, w * 0.5 - specOff, rowY - specOff); c.restore();
      // White-hot fresh ink just behind the nib edge, cooling as the pen moves on.
      if (writingRow) {
        c.save();
        c.beginPath();
        c.rect(edgeX - fontSize * 1.15, bandTop, fontSize * 1.15, bandBot - bandTop);
        c.clip();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = 'rgba(255,255,255,0.4)';
        c.lineWidth = strokeBase * 0.55;
        c.strokeText(line, w * 0.5, rowY);
        c.restore();
      }
      c.restore();
      // The nib itself, riding the row being written with ignition flicker.
      if (writingRow && (helloMode === 'draw' || helloMode === 'loop')) {
        const flick = flickerAt();
        const sx = edgeAt(rowY);
        const sy = rowY + Math.sin(st.elapsed * 9.3) * fontSize * 0.03;
        const sr = Math.max(16, fontSize * 0.22 * glowAmt) * flick;
        c.save(); c.globalCompositeOperation = 'lighter';
        const sg = c.createRadialGradient(sx, sy, 0, sx, sy, sr);
        sg.addColorStop(0, `rgba(255,255,255,${Math.min(0.98, 0.92 * flick)})`);
        sg.addColorStop(0.28, sampleSpectrumCSS(drawProgress * 1.2 - phase * 0.28, Math.min(0.8, 0.7 * flick)));
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = sg; c.beginPath(); c.arc(sx, sy, sr, 0, Math.PI * 2); c.fill();
        c.fillStyle = `rgba(255,255,255,${Math.min(1, 0.95 * flick)})`;
        c.beginPath(); c.arc(sx, sy, Math.max(1.2, fontSize * 0.022), 0, Math.PI * 2); c.fill();
        c.restore();
      }
    });
  }
  const atelier = readBoolean(frame.config, 'atelier', true);
  if (atelier) {
    const clock = frame.reduceMotion ? 0 : st.elapsed;
    goldDust(c, w, h, clock, METALS.champagne, 55);
    // Neon scrollwork under the word, lit in the same spectrum as the tube.
    const y = h * (h > w * 1.15 ? 0.73 : 0.79);
    c.save();
    c.shadowColor = sampleSpectrumCSS(phase * 0.35, 0.9);
    c.shadowBlur = Math.min(w, h) * 0.035 * glowAmt;
    flourish(c, w / 2, y, Math.min(w * 0.56, h * 0.9), drawProgress, METALS.platinum);
    c.restore();
    flourish(c, w / 2, y, Math.min(w * 0.56, h * 0.9), drawProgress, METALS.platinum);
    engravedFrame(c, w, h, METALS.champagne, 0.45);
  }
  const metaSize = Math.max(9.5, Math.min(12, Math.min(w, h) * 0.017));
  // Keep the footer inside the engraved corners.
  const marginX = w * (atelier ? 0.14 : 0.065); const bottomY = h - Math.max(metaSize * (atelier ? 3 : 1.9), h * (atelier ? 0.085 : 0.06));
  c.save();
  c.font = `400 ${metaSize}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  c.fillStyle = 'rgba(255,255,255,0.38)';
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillText(`${formatIdx(st.activeIdx, st.total)}  —  HELLO NEON`, marginX, bottomY);
  c.textAlign = 'right';
  c.fillText(helloMode === 'draw' ? 'DRAW-ON' : helloMode === 'loop' ? 'LOOP RIBBON' : 'BEAT GLOW', w - marginX, bottomY);
  c.restore();
  c.restore();
});

/* ------------------------------------------------------------------ 3. AUX */

const auxControls: ControlDefinition[] = [
  { key: 'auxGrain', label: 'Grain', type: 'switch', default: true, group: 'AUX' },
  { key: 'auxCursor', label: 'Tick', type: 'switch', default: true, group: 'AUX' },
];

const AUX_EFFECT: LyricRenderer = baseRenderer({
  id: 'aux-strips',
  name: 'AUX Strips',
  description: 'Industrial Swiss terminal: stacked pitch-black mono strips with a live readout, pip and progress rule on the active line.',
  category: 'Typography',
  fontStack: '"Share Tech Mono", "Space Mono", monospace',
  previewCycle: 4,
  controls: auxControls,
  defaultConfig: configFromControls(auxControls),
}, (c, w, h, frame) => {
  const st = studioState(frame, 'PURE SIGNAL');
  const auxGrain = readBoolean(frame.config, 'auxGrain', true);
  const auxCursor = readBoolean(frame.config, 'auxCursor', true);
  c.save();
  const auxStage = c.createLinearGradient(0, 0, 0, h);
  auxStage.addColorStop(0, '#6d6d6d');
  auxStage.addColorStop(0.55, '#616161');
  auxStage.addColorStop(1, '#525252');
  c.fillStyle = auxStage; c.fillRect(0, 0, w, h);
  if (auxGrain) {
    const grain = buildAuxGrain();
    if (grain) {
      c.save();
      const pat = c.createPattern(grain, 'repeat');
      if (pat) { c.globalAlpha = 0.78; c.fillStyle = pat; c.fillRect(0, 0, w, h); }
      c.restore();
    }
  }
  const lines = st.allLines;
  const total = Math.max(1, lines.length);
  const visibleCount = Math.min(7, Math.max(1, total));
  const isPortrait = h > w * 1.15;
  const padX = isPortrait ? w * 0.075 : w * 0.088;
  const padY = isPortrait ? h * 0.14 : h * 0.12;
  const innerW = w - padX * 2; const innerH = h - padY * 2;
  const gap = Math.max(5, Math.round(innerH * 0.025));
  const stripH = Math.min((innerH - gap * (visibleCount - 1)) / visibleCount, isPortrait ? h * 0.088 : h * 0.125);
  const totalBlockH = visibleCount * stripH + (visibleCount - 1) * gap;
  const startY = (h - totalBlockH) * 0.5;
  const fontSize = Math.round(Math.max(12, Math.min(stripH * 0.60, innerW * 0.044)));
  const monoFont = `400 ${fontSize}px "Share Tech Mono", "Space Mono", monospace`;
  const metaSize = Math.round(fontSize * 0.84);
  const metaFont = `400 ${metaSize}px "Share Tech Mono", "Space Mono", monospace`;
  const activeIdx = st.activeIdx;
  const winStart = total <= visibleCount ? 0 : Math.max(0, Math.min(total - visibleCount, activeIdx - Math.floor(visibleCount / 2)));
  const bpm = Math.round(118 + st.bass * 8);
  const tickOn = Math.sin(st.elapsed * Math.PI * 2) > 0;
  const easeT = cubicBezierEase(st.transitionT);
  for (let row = 0; row < visibleCount; row++) {
    const idx = winStart + row;
    const isActive = idx === activeIdx;
    const y = Math.round(startY + row * (stripH + gap));
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.35)';
    c.shadowBlur = Math.max(4, stripH * 0.18);
    c.shadowOffsetY = stripH * 0.06;
    c.fillStyle = isActive ? '#1d1d1f' : '#141414';
    c.fillRect(padX, y, innerW, stripH);
    c.restore();
    if (isActive) {
      c.fillStyle = '#ece7e5';
      c.fillRect(padX, y, Math.max(3, Math.round(stripH * 0.075)), stripH);
      c.fillStyle = 'rgba(216, 209, 208, 0.22)';
      c.fillRect(padX, y, innerW, Math.max(1.5, stripH * 0.045));
      c.fillStyle = '#ece7e5';
      c.fillRect(padX, y, innerW * Math.max(0.03, st.lineProgress), Math.max(1.5, stripH * 0.045));
    }
    const rightPad = Math.max(12, stripH * 0.34);
    const rightX = padX + innerW - rightPad;
    const fakeTime = formatMMSS(idx * 3.6 + (isActive ? st.lineProgress * 3.6 : 0));
    const beatPip = isActive && auxCursor ? (tickOn ? ' ■' : ' □') : '';
    const readout = isActive
      ? `${String(idx + 1).padStart(2, '0')}  ${fakeTime}  ${bpm}BPM${beatPip}`
      : `${String(idx + 1).padStart(2, '0')}  ${fakeTime}`;
    c.font = metaFont;
    setTracking(c, '0.05em');
    const rightW = c.measureText(readout).width;
    const textX = padX + Math.max(14, stripH * 0.38);
    const centerY = y + stripH * 0.52;
    const maxLeftW = Math.max(40, innerW - (textX - padX) - rightW - rightPad - 18);
    c.save();
    c.font = monoFont; c.textAlign = 'left'; c.textBaseline = 'middle'; setTracking(c, '0.06em');
    c.fillStyle = isActive ? '#f2eeec' : 'rgba(216, 209, 208, 0.68)';
    const label = clampEllipsis(c, (lines[idx] || '').toUpperCase(), maxLeftW);
    c.fillText(label, textX + (isActive ? (1 - easeT) * 5 : 0), centerY);
    c.restore();
    c.save();
    c.font = metaFont; c.textAlign = 'right'; c.textBaseline = 'middle'; setTracking(c, '0.05em');
    c.fillStyle = isActive ? '#ece7e5' : 'rgba(216, 209, 208, 0.52)';
    c.fillText(readout, rightX, centerY);
    c.restore();
  }
  setTracking(c, '0px');
  c.restore();
});

/* ------------------------------------------------------------------ 4. VHS */

function drawChromaticText(c: C, text: string, x: number, y: number, color: string, enableFringe: boolean): void {
  if (enableFringe) {
    c.save();
    c.globalAlpha = 0.28;
    c.fillStyle = '#ff2a55'; c.fillText(text, x - 1.1, y);
    c.fillStyle = '#22e6ff'; c.fillText(text, x + 1.1, y);
    c.restore();
  }
  c.fillStyle = color;
  c.fillText(text, x, y);
}

const vhsControls: ControlDefinition[] = [
  { key: 'vhsScanlines', label: 'Scanlines', type: 'switch', default: true, group: 'CRT' },
  { key: 'vhsJitter', label: 'Jitter', type: 'switch', default: true, group: 'CRT' },
];

const VHS_EFFECT: LyricRenderer = baseRenderer({
  id: 'vhs-osd',
  name: 'VHS OSD',
  description: 'Museum-accurate CRT broadcast OSD on blue: inverted bars, tracking meter, chromatic fringe and the active line in an inverted pill.',
  category: 'Typography',
  fontStack: '"VT323", "Share Tech Mono", monospace',
  previewCycle: 4,
  controls: vhsControls,
  defaultConfig: configFromControls(vhsControls),
}, (c, w, h, frame) => {
  const st = studioState(frame, 'REWIND THE NIGHT');
  const scanlines = readBoolean(frame.config, 'vhsScanlines', true);
  const jitterOn = readBoolean(frame.config, 'vhsJitter', true);
  c.save();
  radialPool(c, w, h, [[0, '#0736d4'], [0.55, '#0324b8'], [1, '#021a8f']], 0.5, 0.44, 0.85);
  const isPortrait = h > w * 1.15;
  const padX = isPortrait ? w * 0.08 : w * 0.085;
  const padY = isPortrait ? h * 0.065 : h * 0.07;
  const innerW = w - padX * 2;
  const white = '#e6e6e6'; const blue = '#0324b8';
  const jitterX = jitterOn && !frame.reduceMotion ? Math.sin(st.elapsed * 27) * (st.bass > 0.36 ? 1.8 : 0.28) : 0;
  const blinkOn = !jitterOn || frame.reduceMotion || Math.floor(st.elapsed * 2) % 2 === 0;
  c.save();
  c.translate(jitterX, 0);
  const barH = Math.round(Math.max(30, Math.min(h * 0.102, 56)));
  c.fillStyle = white; c.fillRect(padX, padY, innerW, barH);
  const osdSize = Math.round(Math.max(18, barH * 0.72));
  const osdFont = `400 ${osdSize}px "VT323", "Share Tech Mono", monospace`;
  c.font = osdFont; c.fillStyle = blue; c.textBaseline = 'middle'; setTracking(c, '0.06em');
  const playWord = blinkOn ? '▶ PLAY' : '  PLAY';
  c.textAlign = 'left'; c.fillText(playWord, padX + barH * 0.36, padY + barH * 0.52);
  c.textAlign = 'center'; c.fillText(`VHS / OSD  ${formatHMMSS(st.elapsed)}`, w * 0.5, padY + barH * 0.52);
  c.textAlign = 'right'; c.fillText('SP   AUTO', padX + innerW - barH * 0.36, padY + barH * 0.52);
  const footH = barH; const footY = h - padY - footH;
  c.fillStyle = white; c.fillRect(padX, footY, innerW, footH);
  c.fillStyle = blue; c.font = osdFont;
  c.textAlign = 'left'; c.fillText('SELECT WITH (▲▼)  [AUTO]', padX + footH * 0.36, footY + footH * 0.52);
  c.textAlign = 'right';
  const total = st.total; const activeIdx = st.activeIdx;
  c.fillText(`CH ${String(activeIdx + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`, padX + innerW - footH * 0.36, footY + footH * 0.52);
  const trackY = footY - Math.max(42, h * 0.12);
  const trackH = Math.max(14, Math.round(h * 0.036));
  const labelFontSize = Math.round(Math.max(16, osdSize * 0.88));
  c.font = `400 ${labelFontSize}px "VT323", "Share Tech Mono", monospace`;
  c.textAlign = 'left';
  drawChromaticText(c, 'TRACKING', padX, trackY + trackH * 0.52, white, scanlines);
  const barX = padX + c.measureText('TRACKING').width + 20;
  const barW = Math.max(80, padX + innerW - barX);
  c.strokeStyle = white; c.lineWidth = Math.max(1.5, w * 0.0022);
  c.strokeRect(barX, trackY, barW, trackH);
  const prog = clamp(st.lineProgress, 0.02, 1);
  const fillW = Math.max(4, (barW - 6) * prog);
  c.fillStyle = white; c.fillRect(barX + 3, trackY + 3, fillW, trackH - 6);
  c.fillStyle = blue;
  for (let i = 1; i < 6; i++) c.fillRect(barX + (barW * i) / 6, trackY + 2, 2, trackH - 4);
  const triX = barX + 3 + fillW;
  const triSize = Math.max(6, trackH * 0.45);
  c.fillStyle = white;
  c.beginPath();
  c.moveTo(triX, trackY - 3);
  c.lineTo(triX - triSize * 0.65, trackY - 3 - triSize);
  c.lineTo(triX + triSize * 0.65, trackY - 3 - triSize);
  c.closePath(); c.fill();
  const smallOsd = Math.round(Math.max(13, labelFontSize * 0.78));
  c.font = `400 ${smallOsd}px "VT323", "Share Tech Mono", monospace`;
  c.textAlign = 'left'; drawChromaticText(c, 'BEGIN', barX, trackY + trackH + smallOsd * 0.75, white, false);
  c.textAlign = 'right'; drawChromaticText(c, 'END', barX + barW, trackY + trackH + smallOsd * 0.75, white, false);
  const zoneTop = padY + barH + h * 0.06; const zoneBottom = trackY - h * 0.08;
  const zoneMid = (zoneTop + zoneBottom) * 0.5;
  const lyricFontSize = Math.round(isPortrait ? Math.min(w * 0.11, h * 0.062) : Math.min(w * 0.072, Math.max(24, (zoneBottom - zoneTop) * 0.34)));
  const rowGap = lyricFontSize * 1.40;
  const rows: Array<{ text: string; active: boolean }> = [];
  if (st.prevText) rows.push({ text: st.prevText, active: false });
  rows.push({ text: st.text, active: true });
  if (st.nextText) rows.push({ text: st.nextText, active: false });
  c.font = `400 ${lyricFontSize}px "VT323", "Share Tech Mono", monospace`;
  setTracking(c, '0.05em');
  c.textAlign = 'center'; c.textBaseline = 'middle';
  rows.forEach((row, i) => {
    const relY = zoneMid + (i - Math.floor(rows.length / 2)) * rowGap;
    const txt = clampEllipsis(c, row.text.toUpperCase(), innerW - 36);
    const tw = c.measureText(txt).width;
    if (row.active) {
      const pillPadX = Math.max(14, lyricFontSize * 0.34); const pillH = lyricFontSize * 1.06;
      c.fillStyle = white;
      c.fillRect(w * 0.5 - tw * 0.5 - pillPadX, relY - pillH * 0.5, tw + pillPadX * 2, pillH);
      c.fillStyle = blue;
      c.fillText(txt, w * 0.5, relY + 1);
    } else {
      drawChromaticText(c, txt, w * 0.5, relY, 'rgba(230,230,230,0.74)', scanlines);
    }
  });
  c.restore();
  if (scanlines) {
    c.save();
    c.fillStyle = 'rgba(0, 0, 0, 0.15)';
    const scanStep = h > 900 ? 4 : 3;
    for (let y = 0; y < h; y += scanStep) c.fillRect(0, y, w, 1);
    c.restore();
  }
  c.save();
  const vig = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.36, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0, 8, 42, 0.36)');
  c.fillStyle = vig; c.fillRect(0, 0, w, h);
  c.restore();
  setTracking(c, '0px');
  c.restore();
});

/* ------------------------------------------------------------------ 5. Sunset */

const sunsetControls: ControlDefinition[] = [
  { key: 'sunsetPaper', label: 'Paper', type: 'switch', default: true, group: 'Print' },
  { key: 'sunsetDistress', label: 'Distress', type: 'switch', default: true, group: 'Print' },
];

const SUNSET_EFFECT: LyricRenderer = baseRenderer({
  id: 'sunset-label',
  name: 'Sunset Label',
  description: 'Acid-Y2K print poster: giant stretched eroded headline, checker strip, barcode, starburst and technical label cards.',
  category: 'Typography',
  fontStack: '"Archivo Black", "Arial Black", sans-serif',
  previewCycle: 4,
  controls: sunsetControls,
  defaultConfig: configFromControls(sunsetControls),
}, (c, w, h, frame) => {
  const st = studioState(frame, 'SUNSET');
  const sunsetPaper = readBoolean(frame.config, 'sunsetPaper', true);
  const sunsetDistress = readBoolean(frame.config, 'sunsetDistress', true);
  c.save();
  const bgGrad = c.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0.00, '#ece7df'); bgGrad.addColorStop(0.26, '#ebe5dc'); bgGrad.addColorStop(0.41, '#ef2e82');
  bgGrad.addColorStop(0.60, '#ee4676'); bgGrad.addColorStop(0.75, '#f2b33d'); bgGrad.addColorStop(1.00, '#d9712b');
  c.fillStyle = bgGrad; c.fillRect(0, 0, w, h);
  const ink = '#141312';
  const isPortrait = h > w * 1.15;
  const padX = isPortrait ? w * 0.05 : w * 0.036;
  const innerW = w - padX * 2;
  const total = st.total; const activeIdx = st.activeIdx;
  const activeText = st.text.toUpperCase();
  const nextText = (st.nextText || 'MOVEMENT').toUpperCase();
  const ruleW = Math.max(0.75, w * 0.00105);
  const easeT = cubicBezierEase(st.transitionT);
  const topY = h * 0.04; const topH = Math.max(20, h * 0.068);
  c.strokeStyle = ink; c.lineWidth = ruleW; c.fillStyle = ink;
  const hdrFont = Math.max(10, Math.min(25, topH * 0.56));
  c.font = `400 ${Math.round(hdrFont)}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  c.textBaseline = 'middle';
  c.textAlign = 'left'; c.fillText('MONOCHROME DREAMS', padX, topY + topH * 0.5);
  c.textAlign = 'right'; c.fillText('LABEL SYSTEM', padX + innerW, topY + topH * 0.5);
  const badgeW = innerW * 0.14; const badgeH = hdrFont * 0.72;
  const badgeX = w * 0.5 - badgeW * 0.5; const badgeY = topY + topH * 0.5 - badgeH * 0.5;
  const mg = c.createLinearGradient(badgeX, 0, badgeX + badgeW, 0);
  mg.addColorStop(0, 'rgba(20,19,18,0.08)'); mg.addColorStop(1, ink);
  c.fillStyle = mg; c.fillRect(badgeX, badgeY, badgeW, badgeH);
  const checkY = topY + topH + h * 0.008;
  const sq = Math.max(4, Math.min(10, Math.round(innerW / 88)));
  const rows = 3;
  c.fillStyle = ink;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < Math.floor(innerW / sq); col++) {
      if ((r + col) % 2 === 0) c.fillRect(padX + col * sq, checkY + r * sq, sq, sq);
    }
  }
  const checkBottom = checkY + rows * sq + h * 0.014;
  c.beginPath(); c.moveTo(padX, checkBottom); c.lineTo(padX + innerW, checkBottom); c.stroke();
  const heroTop = checkBottom + h * 0.018;
  const heroH = isPortrait ? h * 0.20 : h * 0.26;
  const heroMidY = heroTop + heroH * 0.5;
  const baseHeroSize = Math.round(heroH * 0.88);
  const hFont = `900 ${baseHeroSize}px "Archivo Black", "Arial Black", sans-serif`;
  const bw = Math.max(1, Math.round(innerW)); const bh = Math.max(1, Math.round(heroH * 1.12));
  const headline = makeOffscreen(bw, bh);
  if (headline) {
    const hctx = headline.ctx;
    hctx.clearRect(0, 0, bw, bh);
    hctx.save();
    hctx.font = hFont; hctx.fillStyle = ink;
    hctx.textAlign = 'center'; hctx.textBaseline = 'middle';
    const rawW = Math.max(1, hctx.measureText(activeText).width);
    const targetStretch = clamp((bw * 0.96) / rawW, 0.52, 1.85);
    hctx.translate(bw * 0.5, bh * 0.52);
    hctx.scale(targetStretch, 1.0);
    hctx.fillText(activeText, 0, 0);
    hctx.restore();
    if (sunsetDistress) {
      const erode = buildErodePattern();
      if (erode) {
        hctx.save();
        hctx.globalCompositeOperation = 'destination-out';
        const ePat = hctx.createPattern(erode, 'repeat');
        if (ePat) { hctx.globalAlpha = 0.56; hctx.fillStyle = ePat; hctx.fillRect(0, 0, bw, bh); }
        hctx.restore();
      }
    }
    c.save();
    c.beginPath(); c.rect(padX, heroTop - 4, bw * easeT + 2, bh + 8); c.clip();
    c.shadowColor = 'rgba(20,19,18,0.28)';
    c.shadowBlur = Math.max(3, h * 0.008);
    c.shadowOffsetY = Math.max(2, h * 0.004);
    c.drawImage(headline.canvas, padX + (1 - easeT) * 18, heroMidY - bh * 0.52);
    c.restore();
  } else {
    c.save();
    c.font = hFont; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ink;
    const rawW = Math.max(1, c.measureText(activeText).width);
    const targetStretch = clamp((bw * 0.96) / rawW, 0.52, 1.85);
    c.translate(w / 2, heroMidY); c.scale(targetStretch, 1);
    c.fillText(activeText, 0, 0);
    c.restore();
  }
  const r1Y = heroTop + heroH + h * 0.015;
  c.strokeStyle = ink;
  c.beginPath(); c.moveTo(padX, r1Y); c.lineTo(padX + innerW, r1Y); c.stroke();
  const specBandY = r1Y + h * 0.02; const specBandH = Math.max(26, h * 0.08);
  c.font = `400 ${Math.round(Math.max(12, specBandH * 0.56))}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  c.fillStyle = ink; c.textBaseline = 'middle';
  c.textAlign = 'left'; c.fillText(`${String(activeIdx + 1).padStart(2, '0')}—${String(total).padStart(2, '0')}  DDEXP2026`, padX, specBandY + specBandH * 0.5);
  c.textAlign = 'center'; c.fillText(nextText || 'MOVEMENT', w * 0.5, specBandY + specBandH * 0.5);
  c.textAlign = 'right'; c.fillText(`${Math.round(st.lineProgress * 100)}%`, padX + innerW, specBandY + specBandH * 0.5);
  const r2Y = specBandY + specBandH + h * 0.012;
  c.beginPath(); c.moveTo(padX, r2Y); c.lineTo(padX + innerW, r2Y); c.stroke();
  const barRowY = r2Y + h * 0.018; const barRowH = Math.max(20, h * 0.068);
  const bcW = innerW * 0.34;
  const rng = mulberry32(991 + activeIdx * 17);
  c.fillStyle = ink;
  let bx = padX;
  while (bx < padX + bcW) {
    const bwLine = Math.max(1, Math.floor(1 + rng() * 3.5));
    const gap = Math.max(1, Math.floor(1 + rng() * 3));
    if (bx + bwLine <= padX + bcW) c.fillRect(bx, barRowY, bwLine, barRowH);
    bx += bwLine + gap;
  }
  const markCX = padX + bcW + innerW * 0.06; const markCY = barRowY + barRowH * 0.5; const markR = barRowH * 0.42;
  c.save(); c.translate(markCX, markCY); c.strokeStyle = ink; c.lineWidth = Math.max(1, markR * 0.14);
  for (let a = 0; a < 12; a++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(markR * 0.25, 0); c.lineTo(markR, 0); c.stroke(); }
  c.restore();
  c.font = `400 ${Math.round(barRowH * 0.64)}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = ink;
  c.fillText('COLOR—CODE', padX + innerW, barRowY + barRowH * 0.52);
  const r3Y = barRowY + barRowH + h * 0.02;
  c.beginPath(); c.moveTo(padX, r3Y); c.lineTo(padX + innerW, r3Y); c.stroke();
  const cardY = r3Y + h * 0.022; const cardH = Math.max(40, h * 0.145);
  const cardGap = Math.max(6, innerW * 0.012); const cardW = (innerW - cardGap * 2) / 3;
  const cardLabels = [
    ['BS24  CE', 'OP3 / TS26', 'OUTPUT: 12V'],
    ['PROGRESS: LIVE', 'ULTRAVOLT TM', 'B247780-234'],
    ['DYN MIC', 'GRID SYSTM 02', 'UV-98 / PPC'],
  ];
  const cardTxtSize = Math.max(8, Math.min(13, cardH * 0.18));
  cardLabels.forEach((rowsArr, i) => {
    const cx = padX + i * (cardW + cardGap);
    c.save();
    c.shadowColor = 'rgba(20,19,18,0.32)';
    c.shadowBlur = Math.max(3, h * 0.006);
    c.shadowOffsetY = Math.max(2, h * 0.003);
    c.fillStyle = 'rgba(20, 19, 18, 0.90)';
    c.fillRect(cx, cardY, cardW, cardH);
    c.restore();
    c.fillStyle = '#f2b33d';
    c.font = `400 ${Math.round(cardTxtSize)}px "Share Tech Mono", monospace`;
    c.textAlign = 'left'; c.textBaseline = 'top';
    rowsArr.forEach((lineStr, li) => c.fillText(lineStr, cx + cardW * 0.08, cardY + cardH * (0.18 + li * 0.28)));
  });
  const fY = cardY + cardH + h * 0.026;
  c.strokeStyle = ink;
  c.beginPath(); c.moveTo(padX, fY); c.lineTo(padX + innerW, fY); c.stroke();
  c.fillStyle = ink;
  c.fillRect(padX, fY - 1.5, innerW * Math.max(0.06, st.lineProgress), 3);
  if (sunsetPaper) {
    const paper = buildPaperTexture();
    if (paper) {
      c.save();
      const pat = c.createPattern(paper, 'repeat');
      if (pat) { c.globalAlpha = Math.min(1, 0.78 + st.bass * 0.22); c.fillStyle = pat; c.fillRect(0, 0, w, h); }
      c.restore();
    }
  }
  c.restore();
});

export const LYRIC_FX_EFFECTS: LyricRenderer[] = [POLESTAR_EFFECT, HELLO_EFFECT, AUX_EFFECT, VHS_EFFECT, SUNSET_EFFECT];
