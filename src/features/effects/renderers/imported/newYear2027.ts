/**
 * New Year 2027 — the Holiday Collection's midnight poster, rebuilt natively.
 *
 * A portrait 800×1000 composition (letterboxed onto the stage exactly as the
 * studio exported it) with twelve metallic presets whose palettes morph on a
 * seamless 28-second closed harmonic loop: counter-drifting Lissajous numeral
 * planes with a soft echo depth layer, a gradient-foil "happy / New / Year"
 * pill lockup, an atmospheric top glow, a screen-blended overlay aura and
 * satin sheen ribbons. Traced mode restages the giant cropped "27" backdrop
 * glyphs; vector mode paints the sculptural brushed-metal 2027 plates with
 * cutout separation, a five-stop foil gradient and bevel lighting. Karaoke
 * lyric mode recesses the numerals behind Apple Music-style lines — stepped
 * distance blur/opacity falloff, a 48% unsung base and a character sweep —
 * over a feathered readability scrim. Film grain finishes the print.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { clampNum, mulberry32, surface } from './strokeEngine';

const REF_W = 800;
const REF_H = 1000;
const LOOP_CYCLE = 28.0;
const ARRIVAL_DUR = 2.2;

interface Preset {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  bg: string;
  angle: number;
  contrast: number;
  grain: number;
}

const PRESETS: Preset[] = [
  { id: 'classic-gold', name: 'Classic Gold', primary: '#b87c2a', secondary: '#f9dc94', bg: '#0e0f11', angle: 135, contrast: 100, grain: 18 },
  { id: 'champagne-cream', name: 'Champagne Cream', primary: '#cbb189', secondary: '#fff6e0', bg: '#12110f', angle: 130, contrast: 96, grain: 22 },
  { id: 'rose-gold-espresso', name: 'Rose Gold & Espresso', primary: '#b76b62', secondary: '#f8cfc4', bg: '#180f0e', angle: 140, contrast: 105, grain: 18 },
  { id: 'emerald-brass', name: 'Emerald & Brass', primary: '#1e7d5f', secondary: '#e5c878', bg: '#081410', angle: 132, contrast: 108, grain: 16 },
  { id: 'electric-midnight', name: 'Electric Midnight Blue', primary: '#1e4fd6', secondary: '#7ce2ff', bg: '#060a18', angle: 128, contrast: 112, grain: 14 },
  { id: 'ruby-velvet-gold', name: 'Ruby Velvet & Gold', primary: '#a31d37', secondary: '#f2c464', bg: '#14060a', angle: 138, contrast: 108, grain: 20 },
  { id: 'liquid-silver', name: 'Liquid Silver / Chrome', primary: '#6f7782', secondary: '#f2f5f9', bg: '#0c0d10', angle: 145, contrast: 118, grain: 12 },
  { id: 'sunset-coral-plum', name: 'Sunset Coral & Plum', primary: '#d9584f', secondary: '#ffd199', bg: '#1a0d1c', angle: 125, contrast: 106, grain: 16 },
  { id: 'icy-aurora-mint', name: 'Icy Aurora Mint', primary: '#2aa89c', secondary: '#c4fff0', bg: '#081214', angle: 130, contrast: 106, grain: 14 },
  { id: 'obsidian-noir', name: 'Obsidian Noir', primary: '#3d4048', secondary: '#a8adb8', bg: '#050506', angle: 140, contrast: 116, grain: 24 },
  { id: 'copper-ember', name: 'Copper Ember', primary: '#a64a22', secondary: '#f9b478', bg: '#130a07', angle: 136, contrast: 108, grain: 20 },
  { id: 'neon-violet', name: 'Neon Violet', primary: '#7c2ae8', secondary: '#f2a8ff', bg: '#0c0718', angle: 126, contrast: 114, grain: 12 },
];

const DEFAULT_LYRICS = [
  'Countdown fades to gold',
  'Raise your glass up high',
  'Every midnight dream',
  'Lights the velvet sky',
  'Leave the past behind',
  'Step into the glow',
  'Happy New Year 2027',
  'Watch the future grow',
];

/* ------------------------------------------------------------------ */
/* Colour helpers (ported from the studio engine)                      */
/* ------------------------------------------------------------------ */

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = String(hex || '#000000').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [cl(r), cl(g), cl(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function rgbToHsl(r0: number, g0: number, b0: number): { h: number; s: number; l: number } {
  const r = r0 / 255;
  const g = g0 / 255;
  const b = b0 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return { h: h * 360, s, l };
}

function hslToRgb(h0: number, s0: number, l0: number): { r: number; g: number; b: number } {
  const h = ((h0 % 360) + 360) % 360 / 360;
  const s = Math.max(0, Math.min(1, s0));
  const l = Math.max(0, Math.min(1, l0));
  if (s === 0) {
    const v = l * 255;
    return { r: v, g: v, b: v };
  }
  const hue2rgb = (p: number, q: number, t0: number) => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return { r: hue2rgb(p, q, h + 1 / 3) * 255, g: hue2rgb(p, q, h) * 255, b: hue2rgb(p, q, h - 1 / 3) * 255 };
}

function shiftColor(hex: string, hueDeg: number, contrastPct: number, lumBias = 0): string {
  const rgb = hexToRgb(hex);
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const cf = contrastPct / 100;
  let l = 0.5 + (hsl.l - 0.5) * cf + lumBias;
  l = Math.max(0.02, Math.min(0.98, l));
  const s = Math.max(0, Math.min(1, hsl.s * (0.88 + 0.14 * cf)));
  const out = hslToRgb(hsl.h + hueDeg, s, l);
  return rgbToHex(out.r, out.g, out.b);
}

function mixHex(a: string, b: string, t: number): string {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  return rgbToHex(ra.r + (rb.r - ra.r) * t, ra.g + (rb.g - ra.g) * t, ra.b + (rb.b - ra.b) * t);
}

function getLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

const smoothstep01 = (x: number): number => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

function lerpCurve(x: number, pts: [number, number][]): number {
  if (x <= pts[0]![0]) return pts[0]![1];
  for (let k = 0; k < pts.length - 1; k += 1) {
    const [x0, y0] = pts[k]!;
    const [x1, y1] = pts[k + 1]!;
    if (x <= x1) {
      const t = (x - x0) / Math.max(0.0001, x1 - x0);
      return y0 + (y1 - y0) * t;
    }
  }
  return pts[pts.length - 1]![1];
}

function makeLinearGradient(
  c: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  angleDeg: number,
  c1: string,
  c2: string,
  cMid?: string,
): CanvasGradient {
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  const rad = (angleDeg * Math.PI) / 180;
  const halfLen = Math.hypot(x1 - x0, y1 - y0) * 0.5;
  const dx = Math.cos(rad) * halfLen;
  const dy = Math.sin(rad) * halfLen;
  const g = c.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  g.addColorStop(0, c1);
  if (cMid) g.addColorStop(0.5, cMid);
  g.addColorStop(1, c2);
  return g;
}

/* ------------------------------------------------------------------ */
/* Parameters                                                          */
/* ------------------------------------------------------------------ */

interface Colors {
  primary: string;
  secondary: string;
  mid: string;
  highlight: string;
  bg: string;
  angle: number;
}

interface DigitState {
  alpha: number;
  tx: number;
  ty: number;
  scale: number;
  rot: number;
  gradShift: number;
}

interface IntroState {
  d2: DigitState;
  d7: DigitState;
  echo: DigitState;
  lockAlpha: number;
  lockTy: number;
}

interface Params {
  preset: Preset;
  colors: Colors;
  mode: string;
  lyricMode: string;
  gradientLoop: string;
  lyricTone: string;
  digits: string;
  kicker: string;
  line1: string;
  line2: string;
  badge: string;
  overlayOpacity: number;
  loopSpeed: number;
  lineSpeed: number;
  sheen: number;
  hue: number;
  posterScale: number;
  depthBlur: number;
  numeralLoop: boolean;
  beat: boolean;
  inverted: boolean;
  fullBg: boolean;
  layerBg: boolean;
  layerDigits: boolean;
  layerLockup: boolean;
  layerSheen: boolean;
  t: number;
  loopClock: number;
  audio: number;
  px: number;
  py: number;
  scaleFactor: number;
  sheenPhase: number;
  intro: IntroState;
  lines: string[];
  activeIdx: number;
  progress: number;
}

function getPreset(id: string): Preset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0]!;
}

function getActivePalette(p: Params): Colors {
  const preset = p.preset;
  let prim = preset.primary;
  let sec = preset.secondary;
  let bg = preset.bg;
  let angle = preset.angle;
  let contrast = preset.contrast;

  if (p.gradientLoop === 'all') {
    const n = PRESETS.length;
    const phase = ((p.loopClock * 0.24) % n + n) % n;
    const i0 = Math.floor(phase);
    const i1 = (i0 + 1) % n;
    const frac = smoothstep01(phase - i0);
    const a = PRESETS[i0]!;
    const c = PRESETS[i1]!;
    prim = mixHex(a.primary, c.primary, frac);
    sec = mixHex(a.secondary, c.secondary, frac);
    bg = mixHex(a.bg, c.bg, frac);
    angle = a.angle + (c.angle - a.angle) * frac + Math.sin(p.loopClock * 0.6) * 28;
    contrast = a.contrast + (c.contrast - a.contrast) * frac;
  } else if (p.gradientLoop === 'current') {
    angle = preset.angle + (p.loopClock * 26) % 360;
    const pulse = 0.5 + 0.5 * Math.sin(p.loopClock * 1.15);
    const oP = prim;
    const oS = sec;
    prim = mixHex(oP, oS, pulse * 0.28);
    sec = mixHex(oS, '#ffffff', pulse * 0.16);
  }

  if (p.inverted) {
    const ip = bg;
    const is = mixHex(bg, prim, 0.38);
    const ib = sec;
    prim = ip;
    sec = is;
    bg = ib;
  }

  return {
    primary: shiftColor(prim, p.hue, contrast, -0.02),
    secondary: shiftColor(sec, p.hue, contrast, 0.02),
    mid: shiftColor(mixHex(prim, sec, 0.52), p.hue, contrast, 0),
    highlight: shiftColor(mixHex(sec, '#ffffff', 0.42), p.hue, Math.min(140, contrast), 0.05),
    bg: shiftColor(bg, p.hue * 0.25, 100, 0),
    angle,
  };
}

function getIntroState(p: Params): IntroState {
  const rawT = p.numeralLoop ? p.t : 0;
  const w = (Math.PI * 2 * (((rawT % LOOP_CYCLE) + LOOP_CYCLE) % LOOP_CYCLE)) / LOOP_CYCLE;
  const ax = clampNum(p.t / ARRIVAL_DUR, 0, 1);
  const arrival = ax >= 1 ? 1 : 1 - Math.pow(2, -9 * ax);
  const tx20 = Math.sin(w) * 28 + Math.sin(2 * w) * 8;
  const ty20 = Math.cos(w) * 20 - Math.cos(2 * w) * 6;
  const sc20 = 1.022 + Math.sin(w) * 0.022;
  const rot20 = Math.sin(w + 0.6) * (1.2 * Math.PI / 180);
  const tx27 = -Math.sin(w + 0.8) * 30 - Math.cos(2 * w) * 8;
  const ty27 = -Math.cos(w + 0.5) * 22 + Math.sin(2 * w) * 6;
  const sc27 = 1.022 - Math.sin(w + 0.4) * 0.022;
  const rot27 = -Math.cos(w + 0.3) * (1.2 * Math.PI / 180);
  const settle = 1 + (1 - arrival) * 0.03;
  return {
    d2: { alpha: arrival, tx: tx20, ty: ty20, scale: sc20 * settle, rot: rot20, gradShift: Math.sin(w) * 24 },
    d7: { alpha: arrival, tx: tx27, ty: ty27, scale: sc27 * settle, rot: rot27, gradShift: -Math.sin(w) * 24 },
    echo: {
      alpha: arrival * 0.16,
      tx: Math.cos(w) * 24,
      ty: -Math.sin(w) * 18,
      scale: 1.04 + Math.cos(w) * 0.02,
      rot: Math.sin(w) * (-0.9 * Math.PI / 180),
      gradShift: 0,
    },
    lockAlpha: p.lyricMode === 'karaoke' ? 1 : arrival,
    lockTy: p.lyricMode === 'karaoke' ? 0 : (1 - arrival) * 10,
  };
}

function getLyricColorInfo(colors: Colors, tone: string): { hex: string; rgb: string; isDark: boolean } {
  if (tone === 'white') return { hex: '#ffffff', rgb: '255,255,255', isDark: false };
  if (tone === 'ivory') return { hex: '#f7f6f2', rgb: '247,246,242', isDark: false };
  if (tone === 'ink') return { hex: '#111214', rgb: '17,18,20', isDark: true };
  const useInk = getLuminance(colors.bg) > 0.56;
  return useInk
    ? { hex: '#111214', rgb: '17,18,20', isDark: true }
    : { hex: '#f7f6f2', rgb: '247,246,242', isDark: false };
}

/* Grain tile. */
let grainTile: HTMLCanvasElement | null = null;
function getGrainCanvas(): HTMLCanvasElement | null {
  if (grainTile) return grainTile;
  if (typeof document === 'undefined') return null;
  const canvas = surface(160, 160);
  const g = canvas.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(160, 160);
  const rnd = mulberry32(20270101);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (rnd() - 0.5) * 110;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  grainTile = canvas;
  return canvas;
}

function drawCheckerboard(c: CanvasRenderingContext2D, w: number, h: number): void {
  const size = 20;
  c.fillStyle = '#16181c';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#22252b';
  for (let y = 0; y < h; y += size) {
    for (let x = 0; x < w; x += size) {
      if ((x / size + y / size) % 2 === 0) c.fillRect(x, y, size, size);
    }
  }
}

function drawRoundedRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  c.beginPath();
  c.moveTo(x + rad, y);
  c.arcTo(x + w, y, x + w, y + h, rad);
  c.arcTo(x + w, y + h, x, y + h, rad);
  c.arcTo(x, y + h, x, y, rad);
  c.arcTo(x, y, x + w, y, rad);
  c.closePath();
}

const DIGIT_STACK = '"Arial Black", "Helvetica Neue", "SF Pro Display", Inter, system-ui, sans-serif';
const LOCKUP_STACK = '"Helvetica Neue", "SF Pro Display", Inter, Arial, sans-serif';
const KARAOKE_STACK = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Inter, Arial, sans-serif';

type Paint = string | CanvasGradient;

function drawSheenBand(c: CanvasRenderingContext2D, p: Params, strengthScale: number): CanvasGradient {
  const bandPos = ((p.sheenPhase % 1) + 1) % 1;
  const sweep = -350 + bandPos * (REF_W + REF_H + 700);
  const sg = c.createLinearGradient(sweep - 210, -100, sweep + 210, REF_H + 100);
  const strength = (p.sheen / 100) * strengthScale * (0.5 + p.audio * 0.2);
  sg.addColorStop(0, 'rgba(255,255,255,0)');
  sg.addColorStop(0.5, `rgba(255,255,255,${clampNum(strength, 0, 1).toFixed(3)})`);
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  return sg;
}

/**
 * Traced mode: the giant cropped "2" and "7" backdrop glyphs, reproduced live
 * in a heavy condensed face with the studio's opposing gradient angles and
 * Lissajous drift, plus a sheen band painted only where the glyphs are.
 */
function drawTracedDigits(c: CanvasRenderingContext2D, colors: Colors, p: Params): void {
  const intro = p.intro;
  const loopActive = p.gradientLoop !== 'off';
  const angleShift = p.beat || loopActive ? Math.sin(p.sheenPhase * Math.PI * 2) * 10 : 0;
  const angle2 = colors.angle + angleShift;
  const angle7 = colors.angle + 180 - angleShift;

  const paintGlyph = (ch: string, st: DigitState, par: number, x: number, y: number, size: number, fill: Paint) => {
    c.save();
    c.globalAlpha = st.alpha;
    c.translate(REF_W * 0.5 + p.px * par + st.tx, REF_H * 0.5 + p.py * par + st.ty);
    c.scale(p.scaleFactor * st.scale, p.scaleFactor * st.scale);
    c.translate(-REF_W * 0.5, -REF_H * 0.5);
    // Condensed vertical squeeze matching the traced mask proportions.
    c.translate(REF_W * 0.5, REF_H * 0.5);
    c.scale(0.66, 1.12);
    c.translate(-REF_W * 0.5, -REF_H * 0.5);
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.font = `900 ${size}px ${DIGIT_STACK}`;
    c.fillStyle = fill;
    c.fillText(ch, x, y);
    c.restore();
  };

  if (intro.d2.alpha > 0.005) {
    paintGlyph('2', intro.d2, 5, -165, 565, 1180, makeLinearGradient(c, -40, 20, 480, 960, angle2, colors.primary, colors.secondary, colors.mid));
  }
  if (intro.d7.alpha > 0.005) {
    paintGlyph('7', intro.d7, 2.5, 240, 540, 1080, makeLinearGradient(c, 330, 0, 820, 980, angle7, colors.primary, colors.secondary, colors.mid));
  }
  if (p.layerSheen && p.sheen > 0) {
    const sg = drawSheenBand(c, p, 1);
    if (intro.d2.alpha > 0.005) paintGlyph('2', intro.d2, 5, -165, 565, 1180, sg);
    if (intro.d7.alpha > 0.005) paintGlyph('7', intro.d7, 2.5, 240, 540, 1080, sg);
  }
}

function drawVectorDigits(c: CanvasRenderingContext2D, colors: Colors, p: Params): void {
  const intro = p.intro;
  const text = (p.digits || '2027').trim() || '2027';

  const paintPlate = (str: string, cx: number, cy: number, st: DigitState, gradOff: number, zPar: number, sheenOnly: boolean) => {
    c.save();
    c.globalAlpha = st.alpha;
    c.translate(cx + p.px * zPar + st.tx * 0.62, cy + p.py * zPar + st.ty * 0.44);
    c.rotate(st.rot || 0);
    c.scale(p.scaleFactor * st.scale, p.scaleFactor * st.scale);
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.font = `900 ${plateFontSize}px ${DIGIT_STACK}`;
    c.lineJoin = 'round';
    if (sheenOnly) {
      c.fillStyle = sheenGrad;
      c.fillText(str, 0, 0);
      c.restore();
      return;
    }
    c.lineWidth = 14;
    c.strokeStyle = colors.bg;
    c.strokeText(str, 0, 0);
    const rad = ((colors.angle + gradOff + (st.gradShift || 0)) * Math.PI) / 180;
    const gx = Math.cos(rad) * 260;
    const gy = Math.sin(rad) * 165;
    const mg = c.createLinearGradient(-gx, -gy, gx, gy);
    mg.addColorStop(0.0, colors.primary);
    mg.addColorStop(0.26, colors.mid);
    mg.addColorStop(0.5, colors.secondary);
    mg.addColorStop(0.68, colors.highlight);
    mg.addColorStop(1.0, colors.primary);
    c.fillStyle = mg;
    c.fillText(str, 0, 0);
    c.save();
    c.lineWidth = 3.5;
    c.strokeStyle = colors.highlight;
    c.globalAlpha = st.alpha * 0.42;
    c.strokeText(str, -1.5, -1.5);
    c.restore();
    c.save();
    c.lineWidth = 2.5;
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.globalAlpha = st.alpha * 0.35;
    c.strokeText(str, 1.5, 1.8);
    c.restore();
    c.restore();
  };

  let plateFontSize = 296;
  const sheenGrad = drawSheenBand(c, p, 1);

  if (text.length === 1) {
    c.save();
    c.globalAlpha = intro.d2.alpha;
    c.translate(REF_W * 0.5 + p.px * 4 + intro.d2.tx, REF_H * 0.5 + p.py * 4 + intro.d2.ty);
    c.rotate(intro.d2.rot || 0);
    c.scale(p.scaleFactor * intro.d2.scale, p.scaleFactor * intro.d2.scale);
    c.translate(-REF_W * 0.5, -REF_H * 0.5);
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.font = `900 1320px ${DIGIT_STACK}`;
    c.fillStyle = makeLinearGradient(c, -80, 0, 720, 1000, colors.angle + (intro.d2.gradShift || 0), colors.primary, colors.secondary, colors.mid);
    c.fillText(text[0]!, 395, 530);
    c.restore();
  } else if (text.length === 2) {
    c.save();
    c.globalAlpha = intro.d7.alpha;
    c.translate(REF_W * 0.5 + p.px * 2.5 + intro.d7.tx, REF_H * 0.5 + p.py * 2.5 + intro.d7.ty);
    c.rotate(intro.d7.rot || 0);
    c.scale(p.scaleFactor * intro.d7.scale, p.scaleFactor * intro.d7.scale);
    c.translate(-REF_W * 0.5, -REF_H * 0.5);
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.font = `900 1180px ${DIGIT_STACK}`;
    c.fillStyle = makeLinearGradient(c, 300, 0, 840, 1000, colors.angle + 180 + (intro.d7.gradShift || 0), colors.primary, colors.secondary, colors.mid);
    c.fillText(text[1]!, 240, 540);
    c.restore();
    c.save();
    c.globalAlpha = intro.d2.alpha;
    c.translate(REF_W * 0.5 + p.px * 5 + intro.d2.tx, REF_H * 0.5 + p.py * 5 + intro.d2.ty);
    c.rotate(intro.d2.rot || 0);
    c.scale(p.scaleFactor * intro.d2.scale, p.scaleFactor * intro.d2.scale);
    c.translate(-REF_W * 0.5, -REF_H * 0.5);
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.lineJoin = 'round';
    c.lineWidth = 48;
    c.strokeStyle = colors.bg;
    c.font = `900 1280px ${DIGIT_STACK}`;
    c.strokeText(text[0]!, -165, 565);
    c.fillStyle = makeLinearGradient(c, -100, 0, 480, 1000, colors.angle + (intro.d2.gradShift || 0), colors.primary, colors.secondary, colors.mid);
    c.fillText(text[0]!, -165, 565);
    c.restore();
  } else {
    const leftStr = text.slice(0, Math.ceil(text.length / 2));
    const rightStr = text.slice(Math.ceil(text.length / 2));
    const yBase = 804;
    const maxDigitW = 684;
    let yearSize = 296;
    c.font = `900 ${yearSize}px ${DIGIT_STACK}`;
    while (yearSize > 120 && c.measureText(text).width > maxDigitW) {
      yearSize -= 4;
      c.font = `900 ${yearSize}px ${DIGIT_STACK}`;
    }
    plateFontSize = yearSize;
    const wLeft = c.measureText(leftStr).width;
    const wRight = c.measureText(rightStr).width;
    const pairGap = -6;
    const totalW = wLeft + pairGap + wRight;
    const leftCX = REF_W * 0.5 - totalW * 0.5 + wLeft * 0.5;
    const rightCX = REF_W * 0.5 + totalW * 0.5 - wRight * 0.5;

    if (intro.echo.alpha > 0.005) {
      c.save();
      c.globalAlpha = intro.echo.alpha * 1.15;
      c.translate(REF_W * 0.5 + p.px * 1.4 + intro.echo.tx * 0.85, yBase - 8 + p.py * 1.2 + intro.echo.ty * 0.55);
      c.rotate((intro.echo.rot || 0) * 0.8);
      const es = p.scaleFactor * (1.03 + (intro.echo.scale - 1.04) * 0.8);
      c.scale(es, es);
      c.textBaseline = 'middle';
      c.textAlign = 'center';
      c.font = `900 ${yearSize}px ${DIGIT_STACK}`;
      c.fillStyle = makeLinearGradient(c, -360, -140, 360, 140, colors.angle + 110, colors.primary, colors.secondary, colors.mid);
      c.fillText(text, 0, 0);
      c.restore();
    }

    paintPlate(rightStr, rightCX, yBase + 2, intro.d7, 165, 2.4, false);
    paintPlate(leftStr, leftCX, yBase - 2, intro.d2, 0, 3.8, false);
    if (p.layerSheen && p.sheen > 0) {
      paintPlate(rightStr, rightCX, yBase + 2, intro.d7, 165, 2.4, true);
      paintPlate(leftStr, leftCX, yBase - 2, intro.d2, 0, 3.8, true);
    }
  }

  // Drifting "happy new years" caption in lockstep with the loop.
  c.save();
  c.globalAlpha = intro.d2.alpha * (text.length >= 3 ? 0.68 : 0.48);
  const hnyY = text.length >= 3 ? 654 : 514;
  c.translate(REF_W * 0.5 + p.px * 2.2 + intro.echo.tx * 0.55, hnyY + p.py * 1.8 + intro.echo.ty * 0.35);
  c.rotate((intro.d2.rot || 0) * 0.48);
  const hs = p.scaleFactor * (1 + (intro.d2.scale - 1.02) * 0.4);
  c.scale(hs, hs);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 ${text.length >= 3 ? 36 : 44}px ${LOCKUP_STACK}`;
  c.fillStyle = makeLinearGradient(c, -240, -24, 240, 24, colors.angle + (intro.d2.gradShift || 0) * 0.85, colors.primary, colors.secondary, colors.highlight);
  c.fillText('happy new years', 0, 0);
  c.restore();
}

function drawLockup(c: CanvasRenderingContext2D, colors: Colors, p: Params): void {
  const kicker = (p.kicker || '').trim();
  const line1 = (p.line1 || '').trim();
  const line2 = (p.line2 || '').trim();
  const badge = (p.badge || '').trim();
  const isYearBanner = (p.digits || '').trim().length >= 3;

  c.save();
  c.translate(REF_W * 0.5 + p.px * 9 + (isYearBanner ? -160 : 0), REF_H * 0.5 + p.py * 9 + (isYearBanner ? 115 : 0));
  const lockScale = 0.94 + (p.scaleFactor - 1) * 0.45;
  c.scale(lockScale, lockScale);
  c.translate(-REF_W * 0.5, -REF_H * 0.5);

  const lockGrad = makeLinearGradient(
    c, 430, 260, 740, 480,
    colors.angle + (p.beat ? Math.sin(p.sheenPhase * Math.PI * 2) * 14 : 0),
    colors.secondary, colors.primary, colors.highlight,
  );

  let l1Size = 104;
  if (line1) {
    c.font = `800 ${l1Size}px ${LOCKUP_STACK}`;
    while (l1Size > 42 && c.measureText(line1).width > 224) {
      l1Size -= 2;
      c.font = `800 ${l1Size}px ${LOCKUP_STACK}`;
    }
    c.fillStyle = lockGrad;
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    c.fillText(line1, 512, 341);
  }

  if (kicker) {
    let kSize = 24;
    c.font = `700 ${kSize}px ${LOCKUP_STACK}`;
    let kw = c.measureText(kicker).width;
    while (kSize > 13 && kw > 74) {
      kSize -= 1;
      c.font = `700 ${kSize}px ${LOCKUP_STACK}`;
      kw = c.measureText(kicker).width;
    }
    const pillW = Math.max(66, Math.min(110, kw + 22));
    const pillH = 38;
    const pillX = (line1 ? 506 : 550) - pillW;
    const pillY = 286;
    c.save();
    c.fillStyle = makeLinearGradient(c, pillX, pillY, pillX + pillW, pillY + pillH, colors.angle, colors.primary, colors.secondary, colors.mid);
    drawRoundedRect(c, pillX, pillY, pillW, pillH, 19);
    c.fill();
    c.fillStyle = p.layerBg ? colors.bg : '#0e0f11';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(kicker, pillX + pillW * 0.5, pillY + pillH * 0.5 + 1);
    c.restore();
  }

  let l2CenterX = 574;
  if (line2) {
    let l2Size = 104;
    c.font = `800 ${l2Size}px ${LOCKUP_STACK}`;
    let w2 = c.measureText(line2).width;
    while (l2Size > 42 && w2 > 224) {
      l2Size -= 2;
      c.font = `800 ${l2Size}px ${LOCKUP_STACK}`;
      w2 = c.measureText(line2).width;
    }
    const x2 = Math.max(458, 574 - w2 * 0.5);
    l2CenterX = x2 + w2 * 0.5;
    c.fillStyle = lockGrad;
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    c.fillText(line2, x2, 425);
  }

  if (badge) {
    let bSize = 23;
    c.font = `700 ${bSize}px ${LOCKUP_STACK}`;
    let bw = c.measureText(badge).width;
    while (bSize > 13 && bw > 140) {
      bSize -= 1;
      c.font = `700 ${bSize}px ${LOCKUP_STACK}`;
      bw = c.measureText(badge).width;
    }
    const capW = Math.max(110, bw + 34);
    const capH = 33;
    const capX = l2CenterX - capW * 0.5;
    const capY = 440;
    c.save();
    drawRoundedRect(c, capX, capY, capW, capH, capH * 0.5);
    c.lineWidth = 2.4;
    c.strokeStyle = lockGrad;
    c.stroke();
    c.fillStyle = lockGrad;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(badge, capX + capW * 0.5, capY + capH * 0.5 + 1);
    c.restore();
  }

  c.restore();
}

function wrapLyricText(c: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  if (c.measureText(text).width <= maxW) return [text];
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [text];
  let bestSplit = Math.ceil(words.length / 2);
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const l = words.slice(0, i).join(' ');
    const r = words.slice(i).join(' ');
    const diff = Math.abs(c.measureText(l).width - c.measureText(r).width);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = i;
    }
  }
  return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
}

function setCanvasFilter(c: CanvasRenderingContext2D, px: number): void {
  try {
    c.filter = px > 0.15 ? `blur(${px.toFixed(1)}px)` : 'none';
  } catch {
    c.filter = 'none';
  }
}

function drawAppleKaraoke(c: CanvasRenderingContext2D, colors: Colors, p: Params): void {
  const lines = p.lines;
  const n = Math.max(1, lines.length);
  const isYearBanner = (p.digits || '').trim().length >= 3;
  const focusX = isYearBanner ? 400 : 592;
  const focusY = isYearBanner ? 392 : 344;
  const slotGap = 62;
  const maxLineW = isYearBanner ? 540 : 320;
  const blurScale = p.depthBlur / 100;
  const toneInfo = getLyricColorInfo(colors, p.lyricTone);
  const visualScrollIdx = p.activeIdx;

  c.save();
  c.translate(p.px * 8, p.py * 8);

  if (!p.fullBg) {
    const bgWash = c.createRadialGradient(focusX, focusY, 76, focusX, focusY, 355);
    if (toneInfo.isDark) {
      bgWash.addColorStop(0, 'rgba(255,255,255,0.74)');
      bgWash.addColorStop(0.55, 'rgba(255,255,255,0.40)');
      bgWash.addColorStop(1, 'rgba(255,255,255,0)');
    } else {
      bgWash.addColorStop(0, 'rgba(8,9,12,0.68)');
      bgWash.addColorStop(0.55, 'rgba(8,9,12,0.34)');
      bgWash.addColorStop(1, 'rgba(8,9,12,0)');
    }
    c.fillStyle = bgWash;
    c.fillRect(0, 0, REF_W, REF_H);
  }

  const clipTop = isYearBanner ? 156 : 112;
  const clipBot = isYearBanner ? 592 : 558;
  c.save();
  c.beginPath();
  c.rect(isYearBanner ? 90 : 395, clipTop, isYearBanner ? 620 : 400, clipBot - clipTop);
  c.clip();

  const drawOrder: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (Math.abs(i - visualScrollIdx) <= 3.65) drawOrder.push(i);
  }
  drawOrder.sort((a, b) => Math.abs(b - visualScrollIdx) - Math.abs(a - visualScrollIdx));

  for (const i of drawOrder) {
    const delta = i - visualScrollIdx;
    const absD = Math.abs(delta);
    const isActiveLine = i === p.activeIdx;
    const isPast = delta < -0.05;
    const yPos = focusY + delta * slotGap;

    let scale: number;
    let opacity: number;
    let blurPx: number;
    if (isActiveLine && absD < 0.12) {
      scale = 1.0 + p.audio * 0.012;
      opacity = 1.0;
      blurPx = 0;
    } else {
      scale = lerpCurve(absD, [[0, 1.0], [1, 0.95], [2, 0.92], [3, 0.89]]);
      const d1Op = isPast ? 0.34 : 0.44;
      opacity = lerpCurve(absD, [[0, 1.0], [1, d1Op], [2, 0.22], [3, 0.10]]);
      blurPx = lerpCurve(absD, [[0, 0], [1, 1.6], [2, 3.3], [3, 5.5]]) * blurScale;
    }

    c.save();
    c.translate(focusX, yPos);
    c.scale(scale, scale);
    c.globalAlpha = opacity;
    setCanvasFilter(c, blurPx);

    const rawText = lines[i] ?? '';
    const useActiveStyle = isActiveLine && absD < 0.55;
    const weight = useActiveStyle ? 800 : 600;
    let fontSize = useActiveStyle ? 44 : absD < 1.5 ? 32 : 30;
    c.font = `${weight} ${fontSize}px ${KARAOKE_STACK}`;
    const wrapped = wrapLyricText(c, rawText, maxLineW);
    if (wrapped.length > 1) {
      fontSize = useActiveStyle ? 34 : 26;
      c.font = `${weight} ${fontSize}px ${KARAOKE_STACK}`;
      while (fontSize > 19 && wrapped.some((wline) => c.measureText(wline).width > maxLineW)) {
        fontSize -= 2;
        c.font = `${weight} ${fontSize}px ${KARAOKE_STACK}`;
      }
    } else {
      while (fontSize > 22 && c.measureText(wrapped[0]!).width > maxLineW) {
        fontSize -= 2;
        c.font = `${weight} ${fontSize}px ${KARAOKE_STACK}`;
      }
    }

    const lineH = fontSize * 1.13;
    const startY = -((wrapped.length - 1) * lineH) * 0.5;
    c.textAlign = 'center';
    c.textBaseline = 'middle';

    if (useActiveStyle) {
      c.shadowColor = toneInfo.isDark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.34)';
      c.shadowBlur = 1.5;
      c.shadowOffsetY = 1;
    } else {
      c.shadowColor = 'transparent';
      c.shadowBlur = 0;
      c.shadowOffsetY = 0;
    }

    if (useActiveStyle) {
      const totalChars = wrapped.reduce((acc, s) => acc + Math.max(1, s.length), 0);
      let charsBefore = 0;
      for (let row = 0; row < wrapped.length; row += 1) {
        const rowText = wrapped[row]!;
        const rowY = startY + row * lineH;
        const rowW = c.measureText(rowText).width;
        const rowStart = charsBefore / totalChars;
        const rowEnd = (charsBefore + rowText.length) / totalChars;
        charsBefore += Math.max(1, rowText.length);
        c.fillStyle = `rgba(${toneInfo.rgb}, 0.48)`;
        c.fillText(rowText, 0, rowY);
        const localProg = Math.max(0, Math.min(1, (p.progress - rowStart) / Math.max(0.0001, rowEnd - rowStart)));
        if (localProg > 0.004) {
          c.save();
          const clipLeft = -rowW * 0.5 - 4;
          const clipW = (rowW + 8) * localProg;
          c.beginPath();
          c.rect(clipLeft, rowY - fontSize * 0.78, clipW, fontSize * 1.56);
          c.clip();
          c.shadowColor = 'transparent';
          c.shadowBlur = 0;
          c.fillStyle = toneInfo.hex;
          c.fillText(rowText, 0, rowY);
          c.restore();
        }
      }
    } else {
      c.fillStyle = toneInfo.hex;
      for (let row = 0; row < wrapped.length; row += 1) {
        c.fillText(wrapped[row]!, 0, startY + row * lineH);
      }
    }

    setCanvasFilter(c, 0);
    c.restore();
  }

  c.restore();

  const barW = 148;
  const barH = 3;
  const barX = focusX - barW * 0.5;
  const barY = isYearBanner ? 610 : 572;
  c.fillStyle = `rgba(${toneInfo.rgb}, 0.22)`;
  drawRoundedRect(c, barX, barY, barW, barH, 1.5);
  c.fill();
  const totalProg = (p.activeIdx + clampNum(p.progress, 0, 1)) / Math.max(1, n);
  c.fillStyle = `rgba(${toneInfo.rgb}, 0.90)`;
  drawRoundedRect(c, barX, barY, Math.max(6, barW * totalProg), barH, 1.5);
  c.fill();

  const capY = isYearBanner ? 950 : 614;
  const digitsTxt = (p.digits || '2027').trim() || '2027';
  const capTxt = `${digitsTxt}  ·  ${p.activeIdx + 1} / ${n}`;
  c.fillStyle = `rgba(${toneInfo.rgb}, 0.62)`;
  c.font = `600 13px ${KARAOKE_STACK}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let capDisp = capTxt;
  while (capDisp.length > 6 && c.measureText(capDisp).width > 420) {
    capDisp = capDisp.slice(0, -2) + '…';
  }
  c.fillText(capDisp, isYearBanner ? 400 : focusX, capY);

  c.restore();
}

function drawTopGlow(c: CanvasRenderingContext2D, colors: Colors, p: Params): void {
  const fh = 640;
  const topGlow = c.createRadialGradient(
    REF_W * (0.5 + Math.sin(p.intro.echo.tx * 0.04) * 0.12),
    140,
    40,
    REF_W * 0.5,
    240,
    520,
  );
  topGlow.addColorStop(0.0, colors.primary + '3d');
  topGlow.addColorStop(0.45, colors.secondary + '16');
  topGlow.addColorStop(1.0, 'rgba(0,0,0,0)');
  c.fillStyle = topGlow;
  c.fillRect(0, 0, REF_W, fh);
}

function renderPoster(c: CanvasRenderingContext2D, w: number, h: number, p: Params): void {
  const colors = p.colors;
  c.save();
  if (p.layerBg) {
    c.fillStyle = colors.bg;
    c.fillRect(0, 0, w, h);
  } else {
    drawCheckerboard(c, w, h);
  }

  const s = Math.min(w / REF_W, h / REF_H);
  const ox = (w - REF_W * s) * 0.5;
  const oy = (h - REF_H * s) * 0.5;
  c.translate(ox, oy);
  c.scale(s, s);

  if (p.mode === 'original') {
    if (p.layerBg) drawTopGlow(c, colors, p);
    if (p.layerDigits) drawVectorDigits(c, colors, p);
    if (p.layerLockup) drawLockup(c, colors, p);
  } else {
    if (p.layerBg) drawTopGlow(c, colors, p);

    if (p.layerDigits) {
      c.save();
      if (p.lyricMode === 'karaoke' && !p.fullBg) c.globalAlpha = 0.92;
      const useTraced = p.mode === 'traced' && (p.digits || '27').trim() === '27';
      if (useTraced) drawTracedDigits(c, colors, p);
      else drawVectorDigits(c, colors, p);
      c.restore();
    }

    if (p.gradientLoop !== 'off' && p.overlayOpacity > 0 && p.layerSheen) {
      const ovScale = p.lyricMode === 'karaoke' && !p.fullBg ? 0.52 : 1.0;
      const ovAlpha = (p.overlayOpacity / 100) * (0.42 + p.audio * 0.25) * ovScale;
      c.save();
      c.globalCompositeOperation = 'screen';
      c.globalAlpha = Math.min(0.85, ovAlpha);
      const og = makeLinearGradient(
        c, -80, -80, REF_W + 80, REF_H + 80,
        colors.angle + Math.sin(p.loopClock * 0.55) * 35,
        colors.primary, colors.secondary, colors.mid,
      );
      c.fillStyle = og;
      c.fillRect(0, 0, REF_W, REF_H);
      const ax = REF_W * (0.5 + 0.34 * Math.cos(p.loopClock * 0.42));
      const ay = REF_H * (0.5 + 0.34 * Math.sin(p.loopClock * 0.37));
      const aura = c.createRadialGradient(ax, ay, 40, ax, ay, 540);
      aura.addColorStop(0, colors.highlight);
      aura.addColorStop(0.55, colors.primary);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = Math.min(0.55, ovAlpha * 0.68);
      c.fillStyle = aura;
      c.fillRect(0, 0, REF_W, REF_H);
      c.restore();
    }

    if (p.layerLockup && p.intro.lockAlpha > 0.005) {
      c.save();
      c.globalAlpha = p.intro.lockAlpha;
      c.translate(0, p.intro.lockTy);
      if (p.lyricMode === 'karaoke') drawAppleKaraoke(c, colors, p);
      else drawLockup(c, colors, p);
      c.restore();
    }

    if (p.layerSheen && p.sheen > 0) {
      const bandPos = ((p.sheenPhase % 1) + 1) % 1;
      const sweep = -300 + bandPos * (REF_W + REF_H + 600);
      c.save();
      c.globalCompositeOperation = 'screen';
      const sg = c.createLinearGradient(sweep - 220, -120, sweep + 220, REF_H + 120);
      const st = (p.sheen / 100) * 0.085;
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, `rgba(255,250,235,${st.toFixed(3)})`);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sg;
      c.fillRect(0, 0, REF_W, REF_H);
      c.restore();
    }
  }

  if (p.preset.grain > 0 && p.layerBg) {
    const grain = getGrainCanvas();
    if (grain) {
      const pattern = c.createPattern(grain, 'repeat');
      if (pattern) {
        c.save();
        c.globalAlpha = (p.preset.grain / 100) * 0.14;
        c.globalCompositeOperation = 'overlay';
        c.fillStyle = pattern;
        c.fillRect(0, 0, REF_W, REF_H);
        c.restore();
      }
    }
  }

  c.restore();
}

export const NEW_YEAR_2027_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'new-year-2027',
  name: 'New Year 2027',
  description:
    'Midnight-gold poster typography: twelve morphing metallic gradients, sculptural 2027 numerals drifting on a seamless 28-second harmonic loop, the happy New Year pill lockup and Apple-style karaoke lines over a satin sheen.',
  category: 'Typography',
  previewCycle: 12,
  wordSync: true,
  controls: [
    {
      key: 'presetId', label: 'Metal preset', type: 'select', default: 'classic-gold', group: 'Artwork',
      options: PRESETS.map((pr) => ({ value: pr.id, label: pr.name })),
    },
    {
      key: 'mode', label: 'Mode', type: 'select', default: 'traced', group: 'Artwork',
      options: [
        { value: 'traced', label: 'Traced Numerals' },
        { value: 'live', label: 'Live Type' },
        { value: 'original', label: 'Original Plate' },
      ],
    },
    {
      key: 'lyricMode', label: 'Lyric mode', type: 'select', default: 'poster', group: 'Artwork',
      options: [
        { value: 'poster', label: 'Poster Lockup' },
        { value: 'karaoke', label: 'Karaoke Lines' },
      ],
    },
    {
      key: 'gradientLoop', label: 'Gradient loop', type: 'select', default: 'off', group: 'Motion',
      options: [
        { value: 'off', label: 'Off' },
        { value: 'current', label: 'Current preset' },
        { value: 'all', label: 'All presets' },
      ],
    },
    {
      key: 'lyricTone', label: 'Lyric tone', type: 'select', default: 'auto', group: 'Artwork',
      options: [
        { value: 'auto', label: 'Auto contrast' },
        { value: 'white', label: 'White' },
        { value: 'ivory', label: 'Ivory' },
        { value: 'ink', label: 'Ink' },
      ],
    },
    { key: 'digits', label: 'Numerals', type: 'text', default: '2027', group: 'Lockup' },
    { key: 'kicker', label: 'Kicker', type: 'text', default: 'happy', group: 'Lockup' },
    { key: 'line1', label: 'Line one', type: 'text', default: 'New', group: 'Lockup' },
    { key: 'line2', label: 'Line two', type: 'text', default: 'Year', group: 'Lockup' },
    { key: 'badge', label: 'Badge', type: 'text', default: '2027', group: 'Lockup' },
    { key: 'overlayOpacity', label: 'Overlay opacity', type: 'slider', min: 0, max: 100, step: 1, default: 28, group: 'Atmosphere' },
    { key: 'loopSpeed', label: 'Loop speed', type: 'slider', min: 20, max: 200, step: 1, default: 100, group: 'Motion' },
    { key: 'lineSpeed', label: 'Line speed', type: 'slider', min: 0.4, max: 2.5, step: 0.1, default: 1, group: 'Motion' },
    { key: 'sheen', label: 'Sheen', type: 'slider', min: 0, max: 100, step: 1, default: 38, group: 'Atmosphere' },
    { key: 'hue', label: 'Hue shift', type: 'slider', min: -180, max: 180, step: 1, default: 0, group: 'Artwork' },
    { key: 'posterScale', label: 'Numeral scale', type: 'slider', min: 50, max: 150, step: 1, default: 100, group: 'Type' },
    { key: 'depthBlur', label: 'Depth blur', type: 'slider', min: 0, max: 200, step: 1, default: 100, group: 'Motion' },
    { key: 'numeralLoop', label: 'Numeral loop', type: 'switch', default: true, group: 'Motion' },
    { key: 'beat', label: 'Audio beat', type: 'switch', default: true, group: 'Motion' },
    { key: 'inverted', label: 'Invert palette', type: 'switch', default: false, group: 'Stage' },
    { key: 'fullBg', label: 'Full-intensity background', type: 'switch', default: false, group: 'Stage' },
    { key: 'layerBg', label: 'Background', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerDigits', label: 'Numerals', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerLockup', label: 'Lockup / lyrics', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerSheen', label: 'Sheen & overlay', type: 'switch', default: true, group: 'Layers' },
  ],
  defaultConfig: {
    presetId: 'classic-gold',
    mode: 'traced',
    lyricMode: 'poster',
    gradientLoop: 'off',
    lyricTone: 'auto',
    digits: '2027',
    kicker: 'happy',
    line1: 'New',
    line2: 'Year',
    badge: '2027',
    overlayOpacity: 28,
    loopSpeed: 100,
    lineSpeed: 1,
    sheen: 38,
    hue: 0,
    posterScale: 100,
    depthBlur: 100,
    numeralLoop: true,
    beat: true,
    inverted: false,
    fullBg: false,
    layerBg: true,
    layerDigits: true,
    layerLockup: true,
    layerSheen: true,
  },
  draw(frame) {
    const { ctx, width: w, height: h } = frame;
    const preset = getPreset(readString(frame.config, 'presetId', 'classic-gold'));
    const t = frame.reduceMotion ? 0 : frame.time;
    const beatOn = readBoolean(frame.config, 'beat', true) && !frame.reduceMotion;
    const audio = beatOn
      ? clampNum(frame.audio.level || frame.audio.bass * 0.45 + frame.audio.mid * 0.35 + frame.audio.treble * 0.2, 0, 1)
      : 0;
    const loopSpeed = clampNum(readNumber(frame.config, 'loopSpeed', 100), 20, 200);
    const gradientLoop = readString(frame.config, 'gradientLoop', 'off');
    const loopClock = t * (loopSpeed / 100);
    const sheen = clampNum(readNumber(frame.config, 'sheen', 38), 0, 100);
    const numeralLoop = readBoolean(frame.config, 'numeralLoop', true);
    const beat = readBoolean(frame.config, 'beat', true);
    const loopMul = gradientLoop !== 'off' ? loopSpeed / 100 : 1;
    const beatSpeed = numeralLoop || beat || gradientLoop !== 'off' ? (0.055 + (sheen / 100) * 0.14) * loopMul : 0;
    const sheenPhase = frame.reduceMotion ? 0.34 : t * beatSpeed;
    const breathe = (beat || gradientLoop !== 'off') && !frame.reduceMotion ? Math.sin(t * 1.45) * 0.008 + audio * 0.016 : 0;
    const lineSpeed = clampNum(readNumber(frame.config, 'lineSpeed', 1), 0.4, 2.5);

    // Karaoke line window from the resolved lyric view (or the studio's
    // auto-playing default lyric sheet before the first line).
    let lines: string[];
    let activeIdx: number;
    let progress: number;
    const text = (frame.line.text || '').trim();
    if (text || frame.line.hasLyrics) {
      const prevs =
        frame.line.previousLines && frame.line.previousLines.length
          ? [...frame.line.previousLines].reverse()
          : frame.line.previousText
            ? [frame.line.previousText]
            : [];
      const nexts =
        frame.line.nextLines && frame.line.nextLines.length
          ? [...frame.line.nextLines]
          : frame.line.nextText
            ? [frame.line.nextText]
            : [];
      lines = [...prevs, text || 'Happy New Year 2027', ...nexts];
      activeIdx = prevs.length;
      const wp = frame.line.wordProgress;
      progress =
        wp && wp.length
          ? clampNum(wp.reduce((a, b) => a + clampNum(b, 0, 1), 0) / wp.length, 0, 1)
          : clampNum(frame.line.progress, 0, 1);
    } else {
      lines = [...DEFAULT_LYRICS];
      const lineDur = 3.0 / Math.max(0.25, lineSpeed);
      const pos = frame.reduceMotion ? 0 : t / lineDur;
      activeIdx = Math.floor(pos) % lines.length;
      progress = pos - Math.floor(pos);
    }

    const p: Params = {
      preset,
      colors: {
        primary: preset.primary,
        secondary: preset.secondary,
        mid: preset.secondary,
        highlight: preset.secondary,
        bg: preset.bg,
        angle: preset.angle,
      },
      mode: readString(frame.config, 'mode', 'traced'),
      lyricMode: readString(frame.config, 'lyricMode', 'poster'),
      gradientLoop,
      lyricTone: readString(frame.config, 'lyricTone', 'auto'),
      digits: readString(frame.config, 'digits', '2027'),
      kicker: readString(frame.config, 'kicker', 'happy'),
      line1: readString(frame.config, 'line1', 'New'),
      line2: readString(frame.config, 'line2', 'Year'),
      badge: readString(frame.config, 'badge', '2027'),
      overlayOpacity: clampNum(readNumber(frame.config, 'overlayOpacity', 28), 0, 100),
      loopSpeed,
      lineSpeed,
      sheen,
      hue: clampNum(readNumber(frame.config, 'hue', 0), -180, 180),
      posterScale: clampNum(readNumber(frame.config, 'posterScale', 100), 50, 150),
      depthBlur: clampNum(readNumber(frame.config, 'depthBlur', 100), 0, 200),
      numeralLoop,
      beat,
      inverted: readBoolean(frame.config, 'inverted', false),
      fullBg: readBoolean(frame.config, 'fullBg', false),
      layerBg: readBoolean(frame.config, 'layerBg', true),
      layerDigits: readBoolean(frame.config, 'layerDigits', true),
      layerLockup: readBoolean(frame.config, 'layerLockup', true),
      layerSheen: readBoolean(frame.config, 'layerSheen', true),
      t,
      loopClock,
      audio,
      px: frame.reduceMotion ? 0 : Math.sin(t * 0.43) * 0.35,
      py: frame.reduceMotion ? 0 : Math.cos(t * 0.37) * 0.25,
      scaleFactor: clampNum(readNumber(frame.config, 'posterScale', 100), 50, 150) / 100 + breathe,
      sheenPhase,
      intro: {
        d2: { alpha: 1, tx: 0, ty: 0, scale: 1, rot: 0, gradShift: 0 },
        d7: { alpha: 1, tx: 0, ty: 0, scale: 1, rot: 0, gradShift: 0 },
        echo: { alpha: 0, tx: 0, ty: 0, scale: 1, rot: 0, gradShift: 0 },
        lockAlpha: 1,
        lockTy: 0,
      },
      lines,
      activeIdx,
      progress,
    };
    p.colors = getActivePalette(p);
    p.intro = getIntroState(p);

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    renderPoster(ctx, w, h, p);
    ctx.restore();
  },
};
