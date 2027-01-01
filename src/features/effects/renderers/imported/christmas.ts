/**
 * Christmas — the Holiday Collection lyric treatment, rebuilt natively.
 *
 * Nine festive script presets (each with its forced Google font, palette and
 * kinetic signature), twelve candles-and-pine palettes and five backdrop
 * templates (Calico Snow, Atelier Arch, Satin Ribbon, Winter Shadow and Pure
 * Paper). Traced mode lays the lyric out in the preset face and paints it
 * through the original four-layer stack — blurred tint shadow, audio-reactive
 * extruded relief, gradient hero with optical plumpness, and a pulsing
 * specular sheen (plus the Twinkle starburst, Festivus overline and Santa
 * ellipse that belong to those artworks). Live mode runs the Apple-style
 * karaoke sweep: Apple Music distance falloff over the neighbouring lines,
 * a 46% base luminance on the active line and a clipped left-to-right
 * 100% sweep following the lyric progress. Original mode restages the pine
 * card plate. Snow is the studio's 128-flake three-plane perspective field;
 * Film Grain adds the broadcast scanlines, jittered 16mm grain and vignette.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { clampNum, mulberry32, surface } from './strokeEngine';
import { radialPool } from '../../premiumFinish';

interface Palette {
  id: string;
  name: string;
  bg: string;
  fg: string;
  grad: string[];
  extrude: string;
  accent: string;
}

const PALETTES: Palette[] = [
  { id: 'calico', name: 'Calico Red', bg: '#1c1d20', fg: '#d9383f', grad: ['#f06064', '#d9383f', '#b4262d'], extrude: '#340b0e', accent: '#f5e4df' },
  { id: 'broadcast', name: '80s Broadcast', bg: '#1f1d1b', fg: '#efe4cf', grad: ['#fff6e4', '#e8d4b2', '#c8aa80'], extrude: '#120e0b', accent: '#d9b589' },
  { id: 'pine', name: 'Hunter Pine', bg: '#142b21', fg: '#f2ead6', grad: ['#f9f4e7', '#eee3cb', '#d8c8a6'], extrude: '#0b1812', accent: '#dfd0ad' },
  { id: 'candy', name: 'Oxblood Velvet', bg: '#341317', fg: '#eedbd5', grad: ['#f8efec', '#e9cfc7', '#cfa79d'], extrude: '#1c090c', accent: '#e3c4bc' },
  { id: 'cranberry', name: 'Bordeaux Gold', bg: '#3d1419', fg: '#d4b57c', grad: ['#ecd6a4', '#d4b57c', '#b39156'], extrude: '#20090c', accent: '#e5cd98' },
  { id: 'champagne', name: 'Noir Champagne', bg: '#151412', fg: '#e5d2ad', grad: ['#f4e8ce', '#dfd0ac', '#bda77e'], extrude: '#0a0908', accent: '#e9d8b6' },
  { id: 'midnight', name: 'Midnight Slate', bg: '#0f1926', fg: '#e8edf2', grad: ['#f4f7fa', '#dde4ec', '#bcc8d4'], extrude: '#080e16', accent: '#d8e2ec' },
  { id: 'emerald', name: 'Aged Forest', bg: '#16221c', fg: '#cdb077', grad: ['#e3cca0', '#cdb077', '#a88c55'], extrude: '#0b120e', accent: '#dcc393' },
  { id: 'gingerbread', name: 'Espresso Bronze', bg: '#1e1612', fg: '#c89b6e', grad: ['#e2c09a', '#c89b6e', '#9e744c'], extrude: '#100b09', accent: '#dbb68e' },
  { id: 'tinsel', name: 'Matte Platinum', bg: '#121214', fg: '#e6ebf0', grad: ['#ffffff', '#e4eaf0', '#c4cdd8'], extrude: '#09090b', accent: '#eef2f6' },
  { id: 'sugarplum', name: 'Muted Plum', bg: '#261624', fg: '#f0dbe0', grad: ['#faf0f2', '#ebd0d6', '#d1b0b8'], extrude: '#140b13', accent: '#f4e2e6' },
  { id: 'holly', name: 'Sage & Ivory', bg: '#1a2621', fg: '#ede5d2', grad: ['#f7f3e9', '#e8dec8', '#cfc1a4'], extrude: '#0e1512', accent: '#ded3b9' },
];

interface Preset {
  id: string;
  name: string;
  karaokePhrase: string;
  fontName: string;
  defaultPalette: string;
  fontFamily: string;
  fontWeight: string;
  fontStyle: string;
  skew: number;
  scaleX: number;
  scaleY: number;
  sizeFactor: number;
  embolden: number;
  tracedBold: number;
  hollow: boolean;
  barStyle: string;
  hasStar: boolean;
  metaW: number;
  metaH: number;
}

const PRESETS: Preset[] = [
  {
    id: 'candy-cane', name: 'Candy Cane', karaokePhrase: 'Sweet Candy Cane', fontName: 'Grand Hotel',
    defaultPalette: 'calico', fontFamily: '"Grand Hotel", "Snell Roundhand", "Brush Script MT", cursive',
    fontWeight: '400', fontStyle: 'normal', skew: 0, scaleX: 0.98, scaleY: 1.06, sizeFactor: 1.12,
    embolden: 0.024, tracedBold: 0.009, hollow: false, barStyle: 'none', hasStar: false, metaW: 706, metaH: 315,
  },
  {
    id: 'twinkle', name: 'Twinkle', karaokePhrase: 'Twinkle Little Star', fontName: 'Kristi',
    defaultPalette: 'midnight', fontFamily: '"Kristi", "Snell Roundhand", "Segoe Script", cursive',
    fontWeight: '400', fontStyle: 'normal', skew: -0.04, scaleX: 1.08, scaleY: 1.1, sizeFactor: 1.48,
    embolden: 0.036, tracedBold: 0.014, hollow: false, barStyle: 'twinkle', hasStar: true, metaW: 750, metaH: 420,
  },
  {
    id: 'cookies', name: 'Cookies', karaokePhrase: 'Warm Holiday Cookies', fontName: 'Sacramento',
    defaultPalette: 'gingerbread', fontFamily: '"Sacramento", "Apple Chancery", "Segoe Script", cursive',
    fontWeight: '400', fontStyle: 'normal', skew: -0.02, scaleX: 1.05, scaleY: 1.03, sizeFactor: 1.24,
    embolden: 0.034, tracedBold: 0.012, hollow: false, barStyle: 'none', hasStar: false, metaW: 651, metaH: 266,
  },
  {
    id: 'egg-nog', name: 'Egg Nog', karaokePhrase: 'Spiced Egg Nog', fontName: 'Yellowtail',
    defaultPalette: 'champagne', fontFamily: '"Yellowtail", "Brush Script MT", "Segoe Script", cursive',
    fontWeight: '400', fontStyle: 'normal', skew: -0.03, scaleX: 1.02, scaleY: 1.0, sizeFactor: 1.08,
    embolden: 0.02, tracedBold: 0.007, hollow: false, barStyle: 'none', hasStar: false, metaW: 810, metaH: 354,
  },
  {
    id: 'festivus', name: 'Festivus', karaokePhrase: 'Happy Festivus To All', fontName: 'Berkshire Swash',
    defaultPalette: 'cranberry', fontFamily: '"Berkshire Swash", "Brush Script MT", "Georgia", serif',
    fontWeight: '400', fontStyle: 'normal', skew: 0, scaleX: 0.98, scaleY: 1.02, sizeFactor: 1.04,
    embolden: 0.018, tracedBold: 0.007, hollow: false, barStyle: 'flat', hasStar: false, metaW: 640, metaH: 264,
  },
  {
    id: 'fruitcake', name: 'Fruitcake', karaokePhrase: 'Groovy Fruitcake Night', fontName: 'Shrikhand',
    defaultPalette: 'sugarplum', fontFamily: '"Shrikhand", "Cooper Black", "Georgia", serif',
    fontWeight: '400', fontStyle: 'normal', skew: -0.02, scaleX: 0.98, scaleY: 1.02, sizeFactor: 0.94,
    embolden: 0.012, tracedBold: 0.005, hollow: false, barStyle: 'none', hasStar: false, metaW: 642, metaH: 264,
  },
  {
    id: 'santa', name: 'Santa', karaokePhrase: 'Santa On His Way', fontName: 'Bagel Fat One',
    defaultPalette: 'holly', fontFamily: '"Bagel Fat One", "Cooper Black", "Arial Rounded MT Bold", sans-serif',
    fontWeight: '400', fontStyle: 'normal', skew: 0, scaleX: 1.02, scaleY: 0.96, sizeFactor: 1.04,
    embolden: 0.012, tracedBold: 0.005, hollow: false, barStyle: 'santa', hasStar: false, metaW: 562, metaH: 354,
  },
  {
    id: 'stockings', name: 'Stockings', karaokePhrase: 'Stockings By The Fire', fontName: 'Italianno',
    defaultPalette: 'emerald', fontFamily: '"Italianno", "Snell Roundhand", "Brush Script MT", cursive',
    fontWeight: '400', fontStyle: 'normal', skew: 0, scaleX: 1.0, scaleY: 1.12, sizeFactor: 1.46,
    embolden: 0.034, tracedBold: 0.013, hollow: false, barStyle: 'none', hasStar: false, metaW: 578, metaH: 354,
  },
  {
    id: 'stuffed', name: 'Stuffed', karaokePhrase: 'Stuffed With Cheer', fontName: 'Leckerli One',
    defaultPalette: 'tinsel', fontFamily: '"Leckerli One", "Arial Rounded MT Bold", "Brush Script MT", cursive',
    fontWeight: '400', fontStyle: 'normal', skew: -0.02, scaleX: 0.98, scaleY: 1.04, sizeFactor: 0.96,
    embolden: 0.0, tracedBold: 0.006, hollow: true, barStyle: 'none', hasStar: false, metaW: 550, metaH: 354,
  },
];

interface Colors {
  bg: string;
  fg: string;
  grad: string[];
  extrude: string;
  accent: string;
}

interface Params {
  preset: Preset;
  colors: Colors;
  template: string;
  mode: string;
  grain: number;
  snow: number;
  depth: number;
  size: number;
  tilt: number;
  react: number;
  strokeAmt: number;
  karaoke: boolean;
  useGradient: boolean;
  invert: boolean;
  layerBase: boolean;
  layerShadow: boolean;
  layerHero: boolean;
  layerSpec: boolean;
  t: number;
  rBass: number;
  rMid: number;
  rTreble: number;
  rEnergy: number;
  px: number;
  py: number;
}

function getPreset(id: string): Preset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0]!;
}

function getPalette(id: string): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0]!;
}

function resolveColors(p: Params): Colors {
  return p.colors;
}

function makeFillStyle(
  c: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  colors: Colors,
  useGradient: boolean,
): string | CanvasGradient {
  if (!useGradient || colors.grad.length < 2) return colors.fg;
  const g = c.createLinearGradient(x0, y0, x1, y1);
  const n = colors.grad.length;
  for (let i = 0; i < n; i += 1) g.addColorStop(i / (n - 1), colors.grad[i]!);
  return g;
}

function fontString(preset: Preset, size: number): string {
  return `${preset.fontStyle} ${preset.fontWeight} ${Math.round(size)}px ${preset.fontFamily}`;
}

/* Procedural velvet micro-grain tile (deterministic). */
let grainTile: HTMLCanvasElement | null = null;
function getGrainCanvas(): HTMLCanvasElement | null {
  if (grainTile) return grainTile;
  if (typeof document === 'undefined') return null;
  const canvas = surface(160, 160);
  const g = canvas.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(160, 160);
  const rnd = mulberry32(20241225);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 112 + Math.floor((rnd() - 0.5) * 44);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v - 4;
    img.data[i + 3] = 17;
  }
  g.putImageData(img, 0, 0);
  grainTile = canvas;
  return canvas;
}

/* True 3D z-depth perspective snowflakes (generated exactly as the studio). */
interface Flake {
  x: number;
  y: number;
  z: number;
  baseR: number;
  speed: number;
  windAmp: number;
  windFreq: number;
  phase: number;
  alpha: number;
}
const SNOWFLAKES: Flake[] = (() => {
  const out: Flake[] = [];
  const h = (seed: number) => {
    const s = Math.sin(seed) * 43758.5453123;
    return s - Math.floor(s);
  };
  for (let i = 0; i < 128; i += 1) {
    const r1 = h(i * 12.9898 + 1.3);
    const r2 = h(i * 78.233 + 2.7);
    const r3 = h(i * 45.164 + 4.1);
    const r4 = h(i * 93.719 + 5.9);
    const z = i < 52 ? 0.08 + r3 * 0.27 : i < 104 ? 0.35 + r3 * 0.37 : 0.72 + r3 * 0.28;
    out.push({
      x: r1 * 2 - 1,
      y: r2,
      z,
      baseR: 1.05 + z * z * 7.2,
      speed: 0.018 + Math.pow(z, 1.55) * 0.145,
      windAmp: 0.012 + z * 0.036,
      windFreq: 0.45 + r4 * 0.55,
      phase: r1 * Math.PI * 2,
      alpha: z < 0.35 ? 0.16 + r4 * 0.14 : z < 0.72 ? 0.28 + r4 * 0.18 : 0.16 + r4 * 0.11,
    });
  }
  return out;
})();

function drawSnowLayer(c: CanvasRenderingContext2D, w: number, h: number, p: Params, pass: 'back' | 'front'): void {
  if (p.template !== 'calico' || p.snow <= 0.01) return;
  const minDim = Math.min(w, h);
  const activeCount = Math.round(SNOWFLAKES.length * (0.32 + p.snow * 0.68));
  const speedMul = 0.62 + p.snow * 0.65 + p.rEnergy * 0.1;
  const flakeBase = p.invert ? 'rgba(38,42,48,' : 'rgba(248,246,240,';
  const scaleFactor = minDim / 540;
  const t = p.t;
  c.save();
  for (let i = 0; i < activeCount; i += 1) {
    const f = SNOWFLAKES[i]!;
    const isForeground = f.z >= 0.72;
    if (pass === 'front' && !isForeground) continue;
    if (pass === 'back' && isForeground) continue;
    const persp = 0.55 + f.z * 0.95;
    const py = ((f.y + t * f.speed * speedMul) % 1.16) - 0.08;
    const sway = Math.sin(t * f.windFreq + f.phase) * f.windAmp;
    const parallaxX = p.px * (f.z * 0.065);
    const parallaxY = p.py * (f.z * 0.038);
    const px = 0.5 + f.x * 0.56 * persp + sway + parallaxX;
    const x = ((px + 2) % 1.16 - 0.08) * w;
    const y = (py + parallaxY) * h;
    const r = f.baseR * scaleFactor;
    if (f.z >= 0.72) {
      const g = c.createRadialGradient(x, y, 0, x, y, r * 2.1);
      g.addColorStop(0, `${flakeBase}${(f.alpha * 0.78).toFixed(3)})`);
      g.addColorStop(0.45, `${flakeBase}${(f.alpha * 0.28).toFixed(3)})`);
      g.addColorStop(1, `${flakeBase}0)`);
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r * 2.1, 0, Math.PI * 2);
      c.fill();
    } else if (f.z >= 0.35) {
      const g = c.createRadialGradient(x, y, 0, x, y, r * 1.45);
      g.addColorStop(0, `${flakeBase}${f.alpha.toFixed(3)})`);
      g.addColorStop(0.6, `${flakeBase}${(f.alpha * 0.35).toFixed(3)})`);
      g.addColorStop(1, `${flakeBase}0)`);
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r * 1.45, 0, Math.PI * 2);
      c.fill();
    } else {
      c.fillStyle = `${flakeBase}${f.alpha.toFixed(3)})`;
      c.beginPath();
      c.arc(x, y, Math.max(0.75, r), 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}

function drawCheckerboard(c: CanvasRenderingContext2D, w: number, h: number, size: number): void {
  const s = size || 18;
  radialPool(c, w, h, [[0, '#182019'], [0.6, '#121815'], [1, '#0b100e']]);
  c.save();
  c.globalAlpha = 0.55;
  c.fillStyle = '#1e2622';
  for (let y = 0; y < h; y += s) {
    for (let x = Math.floor(y / s) % 2 === 0 ? 0 : s; x < w; x += s * 2) c.fillRect(x, y, s, s);
  }
  c.restore();
}

function drawBasePlate(c: CanvasRenderingContext2D, w: number, h: number, p: Params): void {
  const colors = resolveColors(p);
  c.fillStyle = colors.bg;
  c.fillRect(0, 0, w, h);

  const glowBoost = 0.09 + p.rBass * 0.11;
  const keyGrad = c.createRadialGradient(w * 0.5, h * 0.43, Math.min(w, h) * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  keyGrad.addColorStop(0, p.invert ? 'rgba(255,255,255,0.24)' : `rgba(255,248,218,${glowBoost.toFixed(3)})`);
  keyGrad.addColorStop(0.55, 'rgba(0,0,0,0)');
  keyGrad.addColorStop(1, p.invert ? 'rgba(15,35,26,0.14)' : 'rgba(0,0,0,0.34)');
  c.fillStyle = keyGrad;
  c.fillRect(0, 0, w, h);

  // Sampled vintage cardstock tint (the studio's uniform pine tile, soft-light).
  c.save();
  c.globalAlpha = p.invert ? 0.035 : 0.13;
  c.globalCompositeOperation = p.invert ? 'multiply' : 'soft-light';
  c.fillStyle = '#1f4a39';
  c.fillRect(0, 0, w, h);
  c.restore();

  const grain = getGrainCanvas();
  if (grain) {
    c.save();
    const gPat = c.createPattern(grain, 'repeat');
    if (gPat) {
      c.globalAlpha = p.invert ? 0.25 : 0.4;
      c.fillStyle = gPat;
      c.fillRect(0, 0, w, h);
    }
    c.restore();
  }

  const phase = ((p.t % 28) / 28) * Math.PI * 2;
  const minDim = Math.min(w, h);
  const t = p.t;

  if (p.template === 'calico') {
    const fog = c.createRadialGradient(w * 0.5, h * 0.48, minDim * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
    fog.addColorStop(0, p.invert ? 'rgba(0,0,0,0.03)' : 'rgba(220,224,232,0.075)');
    fog.addColorStop(0.6, 'rgba(0,0,0,0)');
    fog.addColorStop(1, p.invert ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.34)');
    c.fillStyle = fog;
    c.fillRect(0, 0, w, h);
    drawSnowLayer(c, w, h, p, 'back');
    const m = minDim * 0.048;
    const len = minDim * 0.042;
    c.save();
    c.strokeStyle = p.invert ? 'rgba(0,0,0,0.22)' : 'rgba(244,236,220,0.22)';
    c.lineWidth = Math.max(1, minDim * 0.0022);
    c.beginPath();
    c.moveTo(m, m + len); c.lineTo(m, m); c.lineTo(m + len, m);
    c.moveTo(w - m - len, m); c.lineTo(w - m, m); c.lineTo(w - m, m + len);
    c.moveTo(m, h - m - len); c.lineTo(m, h - m); c.lineTo(m + len, h - m);
    c.moveTo(w - m - len, h - m); c.lineTo(w - m, h - m); c.lineTo(w - m, h - m - len);
    c.stroke();
    c.restore();
  } else if (p.template === 'arch') {
    const padX = w * 0.068;
    const padTop = h * 0.068;
    const padBot = h * 0.068;
    const aw = w - padX * 2;
    const ah = h - padTop - padBot;
    const rArch = Math.min(aw * 0.44, ah * 0.56);
    const ax = padX;
    const ay = padTop;
    const traceArch = (ctx2: CanvasRenderingContext2D) => {
      ctx2.beginPath();
      ctx2.moveTo(ax, ay + ah);
      ctx2.lineTo(ax, ay + rArch);
      ctx2.arcTo(ax, ay, ax + aw / 2, ay, rArch);
      ctx2.arcTo(ax + aw, ay, ax + aw, ay + rArch, rArch);
      ctx2.lineTo(ax + aw, ay + ah);
      ctx2.closePath();
    };
    c.save();
    traceArch(c);
    c.clip();
    const beamX = w * (0.28 + 0.44 * (0.5 + 0.5 * Math.sin(phase)));
    const beam = c.createLinearGradient(beamX - w * 0.28, 0, beamX + w * 0.24, h);
    beam.addColorStop(0, 'rgba(255,250,235,0)');
    beam.addColorStop(0.38, p.invert ? 'rgba(255,255,255,0.22)' : 'rgba(255,248,225,0.065)');
    beam.addColorStop(0.55, p.invert ? 'rgba(255,255,255,0.14)' : 'rgba(255,248,225,0.04)');
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = beam;
    c.fillRect(ax, ay, aw, ah);
    const mullionX = beamX + Math.cos(phase) * w * 0.04;
    c.globalAlpha = p.invert ? 0.05 : 0.08;
    c.fillStyle = '#000000';
    c.fillRect(mullionX - 3, ay, 6, ah);
    c.restore();

    c.save();
    traceArch(c);
    c.strokeStyle = p.invert ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.34)';
    c.lineWidth = Math.max(1.2, minDim * 0.004);
    c.stroke();
    c.translate(1.2, 1.2);
    traceArch(c);
    c.strokeStyle = colors.accent;
    c.globalAlpha = 0.16 + p.rEnergy * 0.06;
    c.lineWidth = Math.max(0.8, minDim * 0.002);
    c.stroke();
    c.restore();

    const op = minDim * 0.036;
    c.save();
    c.strokeStyle = colors.accent;
    c.globalAlpha = 0.075;
    c.lineWidth = Math.max(0.8, minDim * 0.0018);
    c.strokeRect(op, op, w - op * 2, h - op * 2);
    c.restore();
  } else if (p.template === 'ribbon') {
    const pad = minDim * 0.042;
    c.save();
    c.strokeStyle = colors.accent;
    c.globalAlpha = 0.09;
    c.lineWidth = Math.max(0.8, minDim * 0.002);
    c.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    c.restore();

    const y1 = h * (0.18 + 0.05 * Math.sin(phase));
    const c1y = h * (0.04 + 0.09 * Math.cos(phase));
    const c2y = h * (0.36 + 0.08 * Math.sin(phase + 1.4));
    const y2 = h * (0.24 + 0.06 * Math.cos(phase + 0.6));
    const ribbonGrad = c.createLinearGradient(0, 0, w, h * 0.45);
    ribbonGrad.addColorStop(0, 'rgba(255,255,255,0)');
    ribbonGrad.addColorStop(0.28, colors.accent);
    ribbonGrad.addColorStop(0.65, colors.fg);
    ribbonGrad.addColorStop(1, 'rgba(255,255,255,0)');

    c.save();
    c.strokeStyle = ribbonGrad;
    c.globalAlpha = p.invert ? 0.14 : 0.11 + p.rEnergy * 0.05;
    c.lineWidth = Math.max(10, minDim * 0.032);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-w * 0.08, y1);
    c.bezierCurveTo(w * 0.3, c1y, w * 0.68, c2y, w * 1.08, y2);
    c.stroke();

    const by1 = h * (0.84 + 0.05 * Math.cos(phase));
    const bc1y = h * (0.95 - 0.09 * Math.sin(phase));
    const bc2y = h * (0.64 - 0.07 * Math.cos(phase + 1.1));
    const by2 = h * (0.78 - 0.05 * Math.sin(phase + 0.8));
    c.globalAlpha = p.invert ? 0.16 : 0.13 + p.rEnergy * 0.06;
    c.lineWidth = Math.max(2, minDim * 0.0045);
    c.beginPath();
    c.moveTo(-w * 0.08, by1);
    c.bezierCurveTo(w * 0.34, bc1y, w * 0.66, bc2y, w * 1.08, by2);
    c.stroke();

    c.globalAlpha = 0.16;
    c.lineWidth = Math.max(1, minDim * 0.0018);
    c.beginPath();
    c.moveTo(-w * 0.08, y1 + minDim * 0.035);
    c.bezierCurveTo(w * 0.3, c1y + minDim * 0.028, w * 0.68, c2y + minDim * 0.032, w * 1.08, y2 + minDim * 0.03);
    c.stroke();
    c.restore();
  } else if (p.template === 'shadow') {
    const drawBranch = (ox: number, oy: number, angBase: number, scaleB: number, swaySign: number) => {
      c.save();
      c.translate(ox, oy);
      c.rotate(angBase + swaySign * 0.032 * Math.sin(phase));
      c.scale(scaleB, scaleB);
      c.filter = `blur(${Math.max(4, minDim * 0.016).toFixed(1)}px)`;
      c.strokeStyle = p.invert ? 'rgba(20,30,24,0.13)' : 'rgba(2,6,4,0.52)';
      c.lineCap = 'round';
      c.lineWidth = Math.max(3, minDim * 0.01);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(minDim * 0.22, minDim * 0.05, minDim * 0.48, minDim * 0.14);
      c.stroke();
      for (let i = 0; i < 11; i += 1) {
        const u = 0.14 + (i / 11) * 0.82;
        const bx = u * minDim * 0.48;
        const by = u * u * minDim * 0.14 + u * 0.03 * minDim;
        const len = minDim * (0.095 - u * 0.032);
        c.lineWidth = Math.max(1.5, minDim * 0.0052);
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(bx + Math.cos(-0.65 - u * 0.2) * len, by + Math.sin(-0.65 - u * 0.2) * len);
        c.stroke();
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(bx + Math.cos(0.75 - u * 0.15) * len * 0.92, by + Math.sin(0.75 - u * 0.15) * len * 0.92);
        c.stroke();
      }
      c.restore();
    };
    drawBranch(-minDim * 0.04, -minDim * 0.03, 0.24, 1.05, 1);
    drawBranch(w + minDim * 0.04, h + minDim * 0.02, Math.PI + 0.26, 0.92, -1);
    const wash = c.createRadialGradient(w * 0.12, h * 0.1, 0, w * 0.12, h * 0.1, Math.max(w, h) * 0.65);
    wash.addColorStop(0, p.invert ? 'rgba(255,255,255,0.20)' : 'rgba(255,248,225,0.06)');
    wash.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = wash;
    c.fillRect(0, 0, w, h);
    const pad = minDim * 0.042;
    c.save();
    c.strokeStyle = colors.accent;
    c.globalAlpha = 0.095;
    c.lineWidth = Math.max(0.8, minDim * 0.002);
    c.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    c.restore();
  } else {
    const pad = minDim * 0.042;
    c.save();
    c.strokeStyle = colors.accent;
    c.globalAlpha = 0.13 + p.rEnergy * 0.08;
    c.lineWidth = Math.max(1, minDim * 0.0022);
    c.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    c.restore();
  }

  // Ambient holiday shimmer dust.
  c.save();
  for (let i = 0; i < 18; i += 1) {
    const seed = i * 73.17;
    const sx = (Math.sin(seed * 1.9 + t * 0.055) * 0.5 + 0.5) * w;
    const sy = ((seed * 0.13 + t * (0.015 + p.rEnergy * 0.02) * (0.6 + (i % 4) * 0.22)) % 1) * h;
    const r = (1 + (i % 3) * 0.65) * (minDim / 520) * (1 + p.rEnergy * 0.45);
    c.globalAlpha = 0.05 + 0.1 * (0.5 + 0.5 * Math.sin(t * 1.2 + seed));
    c.fillStyle = colors.accent;
    c.beginPath();
    c.arc(sx, sy, r, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

function drawStarburst(c: CanvasRenderingContext2D, cx: number, cy: number, radius: number, color: string, t: number, intensity: number): void {
  c.save();
  c.translate(cx, cy);
  const spin = t * 0.26;
  const twinkle = 0.78 + 0.34 * Math.sin(t * 4.2);
  const s = radius * twinkle * (0.85 + 0.32 * intensity);
  c.rotate(spin);
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, s * 1.75);
  glow.addColorStop(0, color);
  glow.addColorStop(0.28, 'rgba(255,244,200,0.55)');
  glow.addColorStop(1, 'rgba(255,244,200,0)');
  c.globalAlpha = 0.72 * Math.min(1, twinkle);
  c.fillStyle = glow;
  c.beginPath();
  c.arc(0, 0, s * 1.75, 0, Math.PI * 2);
  c.fill();
  c.globalAlpha = 0.98;
  c.strokeStyle = color;
  c.lineCap = 'round';
  for (let i = 0; i < 8; i += 1) {
    const ang = (i * Math.PI) / 4;
    const len = i % 2 === 0 ? s * 1.12 : s * 0.74;
    c.lineWidth = Math.max(1.2, radius * (i % 2 === 0 ? 0.14 : 0.095));
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
    c.stroke();
  }
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(0, 0, Math.max(1.5, radius * 0.17), 0, Math.PI * 2);
  c.fill();
  c.restore();
}

type Paint = string | CanvasGradient;

function paintGlyphs(
  c: CanvasRenderingContext2D,
  text: string,
  fill: Paint,
  preset: Preset,
  colors: Colors,
  fontSize: number,
  lwOuter: number,
): void {
  if (preset.hollow) {
    const outerW = Math.max(5.5, fontSize * 0.085);
    const innerW = outerW * 0.64;
    c.strokeStyle = fill as string;
    c.lineWidth = outerW;
    c.strokeText(text, 0, 0);
    c.strokeStyle = colors.bg;
    c.lineWidth = innerW;
    c.strokeText(text, 0, 0);
    c.fillStyle = colors.bg;
    c.fillText(text, 0, 0);
  } else {
    c.fillStyle = fill;
    if (lwOuter > 0.75) {
      c.strokeStyle = fill as string;
      c.lineWidth = lwOuter;
      c.strokeText(text, 0, 0);
    }
    c.fillText(text, 0, 0);
  }
}

interface SweepOpts {
  d: number;
  sweepP: number;
  isActive: boolean;
  w: number;
}

function drawAppleSweepLine(
  c: CanvasRenderingContext2D,
  lineText: string,
  cx: number,
  cy: number,
  baseSize: number,
  p: Params,
  opts: SweepOpts,
): void {
  const preset = p.preset;
  const colors = p.colors;
  const { d, sweepP, isActive } = opts;
  const blurPx = d === 0 ? 0 : d === 1 ? 1.4 : d === 2 ? 3.0 : 5.0;
  const lineAlpha = d === 0 ? 1.0 : d === 1 ? 0.4 : d === 2 ? 0.22 : 0.1;
  const lineScale = d === 0 ? 1.0 : d === 1 ? 0.95 : d === 2 ? 0.92 : 0.89;

  c.save();
  c.translate(cx, cy);
  c.scale(lineScale, lineScale);
  c.transform(preset.scaleX, 0, preset.skew, preset.scaleY, 0, 0);
  c.font = fontString(preset, baseSize);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineCap = 'round';

  const lw = Math.max(1, c.measureText(lineText).width);
  const fit = Math.min(1, (opts.w * 0.78) / Math.max(1, lw * preset.scaleX));
  c.scale(fit, fit);
  if (blurPx > 0) c.filter = `blur(${blurPx.toFixed(1)}px)`;

  const emboldenW = preset.hollow ? 0 : baseSize * preset.embolden;
  const depthSteps = isActive && p.layerShadow ? Math.round(p.depth * 8) : 0;
  const stepPx = Math.max(0.6, baseSize * 0.007);

  if (isActive && p.layerShadow) {
    c.save();
    c.globalAlpha = 0.48;
    c.fillStyle = '#07080a';
    c.shadowColor = 'rgba(0,0,0,0.65)';
    c.shadowBlur = Math.max(8, baseSize * 0.22);
    c.fillText(lineText, 0, Math.max(1.5, baseSize * 0.032));
    c.restore();
  }

  if (depthSteps > 0) {
    c.save();
    c.globalAlpha = lineAlpha;
    c.fillStyle = colors.extrude;
    c.strokeStyle = colors.extrude;
    c.lineWidth = preset.hollow ? Math.max(4, baseSize * 0.085) : Math.max(0.5, emboldenW);
    for (let i = depthSteps; i >= 1; i -= 1) {
      c.save();
      c.translate(i * stepPx * 0.7, i * stepPx);
      if (preset.hollow) c.strokeText(lineText, 0, 0);
      else {
        c.fillText(lineText, 0, 0);
        if (c.lineWidth > 1) c.strokeText(lineText, 0, 0);
      }
      c.restore();
    }
    c.restore();
  }

  const faceFill = makeFillStyle(c, -lw * 0.5, -baseSize * 0.48, lw * 0.5, baseSize * 0.48, colors, p.useGradient);

  if (isActive && p.karaoke) {
    c.save();
    c.globalAlpha = 0.46;
    paintGlyphs(c, lineText, faceFill, preset, colors, baseSize, emboldenW);
    c.restore();

    const feather = Math.max(18, lw * 0.14);
    const sweepX = -lw / 2 + (lw + feather) * sweepP;
    c.save();
    c.beginPath();
    c.rect(-lw / 2 - 40, -baseSize * 1.1, Math.max(0, sweepX + lw / 2 + 40), baseSize * 2.2);
    c.clip();
    c.globalAlpha = 1.0;
    paintGlyphs(c, lineText, faceFill, preset, colors, baseSize, emboldenW);
    c.restore();

    if (preset.barStyle === 'flat') {
      c.save();
      c.strokeStyle = faceFill as string;
      c.globalAlpha = 0.92;
      c.lineWidth = Math.max(2.5, baseSize * 0.042);
      c.beginPath();
      c.moveTo(-lw * 0.36, -baseSize * 0.48);
      c.lineTo(-lw * 0.36 + lw * 0.72 * Math.min(1, sweepP * 1.2), -baseSize * 0.48);
      c.stroke();
      c.restore();
    } else if (preset.barStyle === 'santa') {
      c.save();
      c.fillStyle = faceFill;
      c.globalAlpha = 0.92;
      c.beginPath();
      c.ellipse(0, -baseSize * 0.46, lw * 0.44, Math.max(3, baseSize * 0.032), 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    } else if (preset.hasStar && p.layerSpec) {
      drawStarburst(c, lw * 0.04, -baseSize * 0.48, baseSize * 0.095, '#fff8e0', p.t, 0.75 + p.rTreble * 0.45);
    }
  } else {
    c.save();
    c.globalAlpha = lineAlpha;
    paintGlyphs(c, lineText, faceFill, preset, colors, baseSize, emboldenW);
    c.restore();
  }
  c.restore();
}

function wrapWords(c: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines: string[] = [];
  let cur = words[0]!;
  for (let i = 1; i < words.length; i += 1) {
    const trial = `${cur} ${words[i]!}`;
    if (c.measureText(trial).width <= maxW) cur = trial;
    else {
      lines.push(cur);
      cur = words[i]!;
    }
  }
  lines.push(cur);
  return lines;
}

interface FitResult {
  fontSize: number;
  lines: string[];
  widths: number[];
  maxW: number;
  totalH: number;
  lineH: number;
}

function fitTraced(c: CanvasRenderingContext2D, text: string, preset: Preset, w: number, h: number, sizeScale: number): FitResult {
  const availW = w * 0.74;
  const availH = h * 0.66;
  let size = Math.min(h * 0.3, w * 0.16) * preset.sizeFactor * sizeScale;
  let result: FitResult | null = null;
  for (let iter = 0; iter < 70; iter += 1) {
    c.font = fontString(preset, size);
    const lines = wrapWords(c, text, availW);
    const widths = lines.map((l) => c.measureText(l).width);
    const maxW = Math.max(1, ...widths);
    const lineH = size * 1.12;
    const totalH = lineH * lines.length;
    result = { fontSize: size, lines, widths, maxW, totalH, lineH };
    if (lines.length <= 3 && maxW <= availW * 1.02 && totalH <= availH) break;
    size *= 0.94;
    if (size < 8) break;
  }
  return result!;
}

function drawTraced(c: CanvasRenderingContext2D, w: number, h: number, p: Params, text: string): void {
  const preset = p.preset;
  const colors = p.colors;
  const fit = fitTraced(c, text, preset, w, h, p.size);
  const fontSize = fit.fontSize;
  const dh = Math.max(fit.totalH, fontSize * 1.2);
  const swayRot = p.tilt * (0.036 * Math.sin(p.t * 1.85) + p.rMid * 0.018);
  const bobY = p.tilt * Math.sin(p.t * 1.6) * (h * 0.006) - p.rBass * h * 0.008;
  const scaleBoost = 1 + p.rBass * 0.018 * (0.3 + p.tilt);
  const depthSteps = p.layerShadow ? Math.round(p.depth * 9 * (1 + p.rBass * 0.22)) : 0;
  const stepPx = Math.max(0.65, dh * 0.0055);

  c.save();
  c.translate(w / 2, h / 2 + bobY);
  c.rotate(swayRot);
  c.scale(scaleBoost, scaleBoost);
  c.font = fontString(preset, fontSize);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineCap = 'round';

  const drawLines = (dx: number, dy: number) => {
    fit.lines.forEach((line, idx) => {
      const ly = (idx - (fit.lines.length - 1) * 0.5) * fit.lineH + dy;
      c.fillText(line, dx, ly);
    });
  };
  const drawLinesStroke = (dx: number, dy: number) => {
    fit.lines.forEach((line, idx) => {
      const ly = (idx - (fit.lines.length - 1) * 0.5) * fit.lineH + dy;
      c.strokeText(line, dx, ly);
    });
  };

  if (p.layerShadow) {
    c.save();
    const off = depthSteps * stepPx + Math.max(3, dh * 0.022);
    c.translate(off * 0.78, off * 1.08);
    c.filter = `blur(${Math.max(1.5, dh * 0.016).toFixed(1)}px)`;
    c.fillStyle = p.invert ? 'rgba(0,0,0,0.22)' : 'rgba(4,12,8,0.52)';
    drawLines(0, 0);
    c.restore();
  }

  if (depthSteps > 0) {
    c.save();
    c.fillStyle = colors.extrude;
    c.strokeStyle = colors.extrude;
    c.lineWidth = preset.hollow ? Math.max(4, fontSize * 0.085) : Math.max(0.5, fontSize * preset.embolden);
    for (let i = depthSteps; i >= 1; i -= 1) {
      const dx = i * stepPx * 0.72;
      const dy = i * stepPx;
      if (preset.hollow) drawLinesStroke(dx, dy);
      else {
        drawLines(dx, dy);
        if (c.lineWidth > 1) drawLinesStroke(dx, dy);
      }
    }
    c.restore();
  }

  if (p.layerHero) {
    if (p.strokeAmt > 0.02) {
      c.save();
      c.globalAlpha = 0.45 + p.strokeAmt * 0.35;
      c.fillStyle = colors.accent;
      const rOff = p.strokeAmt * Math.max(1.4, dh * 0.016);
      for (let a = 0; a < 8; a += 1) {
        const ang = (a * Math.PI) / 4;
        drawLines(Math.cos(ang) * rOff, Math.sin(ang) * rOff);
      }
      c.restore();
    }
    const heroGrad = makeFillStyle(c, -fit.maxW * 0.5, -fit.totalH * 0.5, -fit.maxW * 0.5 + fit.maxW * 0.15, fit.totalH * 0.5, colors, p.useGradient);
    const boldOff = dh * preset.tracedBold * 0.35;
    const emboldenW = preset.hollow ? 0 : fontSize * preset.embolden;
    const paintAll = (fill: Paint, dx: number, dy: number) => {
      c.save();
      c.translate(dx, dy);
      fit.lines.forEach((line) => {
        // paintGlyphs draws at origin; re-centre per line vertically.
        c.save();
        const idx = fit.lines.indexOf(line);
        c.translate(0, (idx - (fit.lines.length - 1) * 0.5) * fit.lineH);
        paintGlyphs(c, line, fill, preset, colors, fontSize, emboldenW);
        c.restore();
      });
      c.restore();
    };
    if (boldOff > 0.25 && !preset.hollow) {
      for (let a = 0; a < 4; a += 1) {
        const ang = (a * Math.PI) / 2;
        paintAll(heroGrad, Math.cos(ang) * boldOff, Math.sin(ang) * boldOff);
      }
    }
    paintAll(heroGrad, 0, 0);

    // Worksheet decorations belonging to the traced artworks.
    if (preset.barStyle === 'flat') {
      c.save();
      c.strokeStyle = heroGrad as string;
      c.globalAlpha = 0.92;
      c.lineWidth = Math.max(2.5, fontSize * 0.042);
      c.beginPath();
      c.moveTo(-fit.maxW * 0.36, -fontSize * 0.48);
      c.lineTo(fit.maxW * 0.36, -fontSize * 0.48);
      c.stroke();
      c.restore();
    } else if (preset.barStyle === 'santa') {
      c.save();
      c.fillStyle = heroGrad;
      c.globalAlpha = 0.92;
      c.beginPath();
      c.ellipse(0, -fontSize * 0.46, fit.maxW * 0.44, Math.max(3, fontSize * 0.032), 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }

  if (p.layerSpec) {
    c.save();
    c.globalAlpha = 0.28 + 0.14 * (0.5 + 0.5 * Math.sin(p.t * 2.5)) + p.rTreble * 0.24;
    c.globalCompositeOperation = p.invert ? 'soft-light' : 'screen';
    const specGrad = c.createLinearGradient(0, -fontSize * 0.6, 0, fontSize * 0.8);
    specGrad.addColorStop(0, 'rgba(255,255,255,0.85)');
    specGrad.addColorStop(0.55, 'rgba(255,255,255,0.28)');
    specGrad.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = specGrad;
    c.translate(-fontSize * 0.015, -fontSize * 0.025);
    drawLines(0, 0);
    c.restore();
    if (preset.hasStar) {
      drawStarburst(c, fit.maxW * 0.04, -fontSize * 0.48, Math.max(9, fontSize * 0.095), '#fff8e0', p.t, 0.9 + p.rTreble * 0.9);
    }
  }

  c.restore();

  if (p.template === 'calico' && p.layerBase) drawSnowLayer(c, w, h, p, 'front');

  if (p.grain > 0.02) {
    c.save();
    c.globalAlpha = p.grain * 0.095;
    c.fillStyle = '#000000';
    const step = Math.max(3, Math.round(h / 180));
    for (let y = 0; y < h; y += step) c.fillRect(0, y, w, 1);
    const grain = getGrainCanvas();
    if (grain) {
      const gp = c.createPattern(grain, 'repeat');
      if (gp) {
        c.globalAlpha = p.grain * (p.invert ? 0.2 : 0.34);
        const jx = (p.t * 9.5) % 160;
        const jy = (p.t * 6.3) % 160;
        c.translate(-jx, -jy);
        c.fillStyle = gp;
        c.fillRect(jx, jy, w, h);
      }
    }
    c.restore();
    c.save();
    const vig = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(10,6,6,${(p.grain * 0.28).toFixed(3)})`);
    c.fillStyle = vig;
    c.fillRect(0, 0, w, h);
    c.restore();
  }
}

function drawOriginal(c: CanvasRenderingContext2D, w: number, h: number, p: Params): void {
  const preset = p.preset;
  const padX = w * 0.09;
  const padY = h * 0.14;
  const scale = Math.min((w - padX * 2) / preset.metaW, (h - padY * 2) / preset.metaH) * p.size;
  const dw = preset.metaW * scale;
  const dh = preset.metaH * scale;
  c.save();
  c.translate(w / 2, h / 2 - p.rBass * h * 0.012);
  c.rotate(p.tilt * 0.024 * Math.sin(p.t * 1.9));
  c.fillStyle = '#1f4a39';
  c.fillRect(-dw / 2, -dh / 2, dw, dh);

  let fontSize = Math.min(dh * 0.62, dw * 0.34) * preset.sizeFactor;
  c.font = fontString(preset, fontSize);
  const measured = c.measureText(preset.name).width;
  if (measured > dw * 0.84) {
    fontSize = Math.floor((fontSize * dw * 0.84) / measured);
    c.font = fontString(preset, fontSize);
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const lw = Math.max(1, c.measureText(preset.name).width);
  const face = p.useGradient
    ? makeFillStyle(c, -lw * 0.5, -fontSize * 0.5, lw * 0.5, fontSize * 0.5, p.colors, true)
    : '#f6eed2';
  const fill = p.useGradient ? face : '#f6eed2';
  c.save();
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.fillText(preset.name, dw * 0.006, dh * 0.012);
  c.restore();
  paintGlyphs(c, preset.name, fill, preset, { ...p.colors, bg: '#1f4a39' }, fontSize, preset.hollow ? 0 : fontSize * preset.embolden);
  if (preset.barStyle === 'flat') {
    c.save();
    c.strokeStyle = fill as string;
    c.lineWidth = Math.max(2.5, fontSize * 0.042);
    c.beginPath();
    c.moveTo(-lw * 0.36, -fontSize * 0.48);
    c.lineTo(lw * 0.36, -fontSize * 0.48);
    c.stroke();
    c.restore();
  } else if (preset.barStyle === 'santa') {
    c.save();
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(0, -fontSize * 0.46, lw * 0.44, Math.max(3, fontSize * 0.032), 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  if (preset.hasStar) {
    drawStarburst(c, lw * 0.04, -fontSize * 0.48, Math.max(9, fontSize * 0.095), '#fff8e0', p.t, 0.9);
  }
  c.restore();
}

function drawKineticKaraoke(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Params,
  displayLines: string[],
  activeIdx: number,
  sweepP: number,
): void {
  const preset = p.preset;
  const baseSize = Math.min(h * 0.27, w * 0.135) * preset.sizeFactor * p.size;
  const rowGap = Math.max(baseSize * 1.18, h * 0.24);
  c.save();
  const scrim = c.createLinearGradient(0, h * 0.28, 0, h * 0.72);
  scrim.addColorStop(0, 'rgba(0,0,0,0)');
  scrim.addColorStop(0.5, p.invert ? 'rgba(255,255,255,0.10)' : 'rgba(10,12,14,0.22)');
  scrim.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = scrim;
  c.fillRect(0, h * 0.26, w, h * 0.48);
  c.restore();

  for (let i = Math.max(0, activeIdx - 2); i <= Math.min(displayLines.length - 1, activeIdx + 2); i += 1) {
    const offset = i - activeIdx;
    const d = Math.abs(offset);
    const cy = h * 0.5 + offset * rowGap;
    if (cy < -h * 0.12 || cy > h * 1.12) continue;
    drawAppleSweepLine(c, displayLines[i]!, w / 2, cy, baseSize, p, {
      d,
      sweepP: d === 0 ? sweepP : offset < 0 ? 1 : 0,
      isActive: d === 0,
      w,
    });
  }
}

export const CHRISTMAS_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'christmas',
  name: 'Christmas',
  description:
    'The Holiday Collection in nine festive script artworks: Calico snowfall, arch, satin ribbon, pine-shadow and paper backdrops with traced extruded type or the live Apple-style karaoke sweep in Grand Hotel, Kristi, Sacramento and friends.',
  category: 'Handwriting & Ink',
  previewCycle: 6,
  wordSync: true,
  fontStack: '"Grand Hotel", "Snell Roundhand", "Brush Script MT", cursive',
  controls: [
    {
      key: 'presetId', label: 'Artwork preset', type: 'select', default: 'candy-cane', group: 'Artwork',
      options: PRESETS.map((pr) => ({ value: pr.id, label: `${pr.name} · ${pr.fontName}` })),
    },
    {
      key: 'paletteId', label: 'Palette', type: 'select', default: 'calico', group: 'Artwork',
      options: PALETTES.map((pal) => ({ value: pal.id, label: pal.name })),
    },
    {
      key: 'mode', label: 'Mode', type: 'select', default: 'traced', group: 'Artwork',
      options: [
        { value: 'traced', label: 'Traced Artwork' },
        { value: 'live', label: 'Live Karaoke' },
        { value: 'original', label: 'Original Plate' },
      ],
    },
    {
      key: 'template', label: 'Backdrop', type: 'select', default: 'calico', group: 'Backdrop',
      options: [
        { value: 'calico', label: 'Calico Snow' },
        { value: 'arch', label: 'Atelier Arch' },
        { value: 'ribbon', label: 'Satin Ribbon' },
        { value: 'shadow', label: 'Winter Shadow' },
        { value: 'paper', label: 'Pure Paper' },
      ],
    },
    { key: 'grain', label: 'Film grain', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.48, group: 'Film' },
    { key: 'snow', label: 'Snowfall', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.68, group: 'Film' },
    { key: 'depth', label: 'Extrude depth', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.26, group: 'Type' },
    { key: 'size', label: 'Size', type: 'slider', min: 0.55, max: 1.45, step: 0.01, default: 1, group: 'Type' },
    { key: 'tilt', label: 'Tilt / sway', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.22, group: 'Motion' },
    { key: 'react', label: 'Audio reaction', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.45, group: 'Motion' },
    { key: 'strokeAmt', label: 'Outline ring', type: 'slider', min: 0, max: 1, step: 0.01, default: 0, group: 'Type' },
    { key: 'autoColors', label: 'Preset colors', type: 'switch', default: true, group: 'Artwork' },
    { key: 'useGradient', label: 'Gradient foil', type: 'switch', default: true, group: 'Type' },
    { key: 'karaoke', label: 'Karaoke sweep', type: 'switch', default: true, group: 'Motion' },
    { key: 'beat', label: 'Audio beat', type: 'switch', default: true, group: 'Motion' },
    { key: 'invert', label: 'Invert', type: 'switch', default: false, group: 'Stage' },
    { key: 'layerBase', label: 'Base plate', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerShadow', label: 'Shadow / relief', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerHero', label: 'Hero type', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerSpec', label: 'Specular / sparkle', type: 'switch', default: true, group: 'Layers' },
  ],
  defaultConfig: {
    presetId: 'candy-cane',
    paletteId: 'calico',
    mode: 'traced',
    template: 'calico',
    grain: 0.48,
    snow: 0.68,
    depth: 0.26,
    size: 1,
    tilt: 0.22,
    react: 0.45,
    strokeAmt: 0,
    autoColors: true,
    useGradient: true,
    karaoke: true,
    beat: true,
    invert: false,
    layerBase: true,
    layerShadow: true,
    layerHero: true,
    layerSpec: true,
  },
  draw(frame) {
    const { ctx, width: w, height: h } = frame;
    const preset = getPreset(readString(frame.config, 'presetId', 'candy-cane'));
    ensureStackLoaded(preset.fontFamily);
    const autoColors = readBoolean(frame.config, 'autoColors', true);
    const invert = readBoolean(frame.config, 'invert', false);
    const pal = getPalette(autoColors ? preset.defaultPalette : readString(frame.config, 'paletteId', 'calico'));
    const colors: Colors = invert
      ? { bg: pal.fg, fg: pal.bg, grad: [pal.bg, pal.extrude, pal.bg], extrude: 'rgba(0,0,0,0.22)', accent: pal.bg }
      : { bg: pal.bg, fg: pal.fg, grad: pal.grad, extrude: pal.extrude, accent: pal.accent };

    const t = frame.reduceMotion ? 0 : frame.time;
    const beatOn = readBoolean(frame.config, 'beat', true) && !frame.reduceMotion;
    const bass = beatOn ? clampNum(frame.audio.bass, 0, 1) : 0;
    const mid = beatOn ? clampNum(frame.audio.mid, 0, 1) : 0;
    const treble = beatOn ? clampNum(frame.audio.treble, 0, 1) : 0;
    const energy = beatOn ? clampNum(frame.audio.level || bass * 0.45 + mid * 0.35 + treble * 0.2, 0, 1) : 0;
    const react = clampNum(readNumber(frame.config, 'react', 0.45), 0, 1);

    const p: Params = {
      preset,
      colors,
      template: readString(frame.config, 'template', 'calico'),
      mode: readString(frame.config, 'mode', 'traced'),
      grain: clampNum(readNumber(frame.config, 'grain', 0.48), 0, 1),
      snow: clampNum(readNumber(frame.config, 'snow', 0.68), 0, 1),
      depth: clampNum(readNumber(frame.config, 'depth', 0.26), 0, 1),
      size: clampNum(readNumber(frame.config, 'size', 1), 0.55, 1.45),
      tilt: clampNum(readNumber(frame.config, 'tilt', 0.22), 0, 1),
      react,
      strokeAmt: clampNum(readNumber(frame.config, 'strokeAmt', 0), 0, 1),
      karaoke: readBoolean(frame.config, 'karaoke', true),
      useGradient: readBoolean(frame.config, 'useGradient', true),
      invert,
      layerBase: readBoolean(frame.config, 'layerBase', true),
      layerShadow: readBoolean(frame.config, 'layerShadow', true),
      layerHero: readBoolean(frame.config, 'layerHero', true),
      layerSpec: readBoolean(frame.config, 'layerSpec', true),
      t,
      rBass: bass * react,
      rMid: mid * react,
      rTreble: treble * react,
      rEnergy: energy * react,
      px: frame.reduceMotion ? 0 : Math.sin(t * 0.4) * 0.25,
      py: frame.reduceMotion ? 0 : Math.cos(t * 0.31) * 0.18,
    };

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    if (p.layerBase) drawBasePlate(ctx, w, h, p);
    else drawCheckerboard(ctx, w, h, Math.max(12, Math.round(Math.min(w, h) / 28)));

    const text = (frame.line.text || '').trim();
    const displayText = text || preset.karaokePhrase;

    if (p.mode === 'original') {
      drawOriginal(ctx, w, h, p);
    } else if (p.mode === 'live') {
      let sweepP: number;
      if (p.karaoke) {
        const wp = frame.line.wordProgress;
        if (wp && wp.length) {
          sweepP = clampNum(wp.reduce((a, b) => a + clampNum(b, 0, 1), 0) / wp.length, 0, 1);
        } else {
          sweepP = clampNum(frame.line.progress, 0, 1);
          if (!frame.line.hasLyrics) sweepP = (t * 0.24) % 1;
        }
      } else {
        sweepP = 0.5;
      }
      const prev = (frame.line.previousText || '').trim() || preset.name;
      const next = (frame.line.nextText || '').trim() || 'Holiday Collection';
      drawKineticKaraoke(ctx, w, h, p, [prev, displayText, next], 1, sweepP);
    } else {
      drawTraced(ctx, w, h, p, displayText);
    }
    ctx.restore();
  },
};
