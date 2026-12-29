/**
 * Inkbleed Lab — the 7 verified print presets from the supplied
 * "Lyric Effects Studio" canvas lab (Pixelated Kisses, 12 Décembre Receipt,
 * Encore Y2K, Brat Soft, Lorem Ipsum Grunge, Blurry Vision, Harddd Copy
 * Halftone), converted to native Kefe lyric treatments.
 *
 * Each preset keeps its exact recipe (font stack, ink/paper colours, blur,
 * choke, turbulence, distress, halo, density, grain and substrate) and runs
 * the lab's pipeline at stage resolution: base alpha mask → blur/optical
 * softening → tileable-noise turbulence displacement → choke threshold →
 * distress erosion → ink pooling, composited multiply over the paper
 * substrate (source-over for the blurry/encore optical looks).
 */
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readNumber, readString } from '@/engine/contracts';
import { alignmentX } from '../../shared';
import { clamp, fitFontSize, lerp, makeOffscreen, resolveFont, type C } from './y2kShared';

interface Preset {
  id: string; name: string; subtitle: string;
  fontFamily: string; weight: string; textCase: 'upper' | 'lower' | 'none';
  substrate: 'cotton' | 'thermal' | 'recycled' | 'photocopy' | 'flat';
  mode: 'halo' | 'standard' | 'optical' | 'halftone';
  inkColor: string; bgColor: string;
  blur: number; choke: number; chokeHardness: number; turbulence: number; distress: number;
  halo: number; scaleX: number; scaleY: number; skewX: number; tracking: number;
  lineHeight: number; fontSize: number; inkDensity: number; paperFiber: number; grain: number;
  showStars?: boolean; halftonePitch?: number; halftoneAngle?: number;
}

const PRESETS: Preset[] = [
  {
    id: 'pixelated', name: 'Pixelated Kisses', subtitle: 'Blur → low-threshold choke + wide airbrush spray halo',
    fontFamily: 'Impact, "Arial Narrow", "Helvetica Neue", Arial, sans-serif', weight: '900', textCase: 'upper',
    substrate: 'cotton', mode: 'halo',
    inkColor: '#ff2e1f', bgColor: '#ededee', blur: 5.8, choke: 0.42, chokeHardness: 9.5, turbulence: 16,
    distress: 10, halo: 54, scaleX: 0.76, scaleY: 1.0, skewX: 0, tracking: -0.015, lineHeight: 0.90,
    fontSize: 112, inkDensity: 28, paperFiber: 46, grain: 62,
  },
  {
    id: 'receipt', name: '12 Décembre Receipt', subtitle: 'Monospace thermal stamp with sharp turbulence erosion',
    fontFamily: '"Courier New", Courier, ui-monospace, monospace', weight: '700', textCase: 'upper',
    substrate: 'thermal', mode: 'standard',
    inkColor: '#2e2d2b', bgColor: '#f2f2f0', blur: 2.2, choke: 0.44, chokeHardness: 14.0, turbulence: 34,
    distress: 62, halo: 0, scaleX: 1.0, scaleY: 1.0, skewX: 0, tracking: 0.05, lineHeight: 1.38,
    fontSize: 94, inkDensity: 32, paperFiber: 52, grain: 56, showStars: true,
  },
  {
    id: 'encore', name: 'Encore Y2K', subtitle: 'Wide slanted Eurostile wordmark with razor-printed edge',
    fontFamily: 'Eurostile, Microgramma, "Arial Black", "Helvetica Neue", sans-serif', weight: '900', textCase: 'lower',
    substrate: 'flat', mode: 'standard',
    inkColor: '#000000', bgColor: '#e10000', blur: 1.1, choke: 0.48, chokeHardness: 24.0, turbulence: 4,
    distress: 0, halo: 0, scaleX: 1.65, scaleY: 1.0, skewX: -20, tracking: -0.055, lineHeight: 0.94,
    fontSize: 100, inkDensity: 6, paperFiber: 0, grain: 8,
  },
  {
    id: 'brat-soft', name: 'Brat Soft', subtitle: 'Arial Narrow lowercase on #8ACE00 with optical 1–2px blur',
    fontFamily: '"Arial Narrow", "Liberation Sans Narrow", "Helvetica Condensed", Arial, sans-serif', weight: '400', textCase: 'lower',
    substrate: 'flat', mode: 'optical',
    inkColor: '#000000', bgColor: '#8ace00', blur: 1.8, choke: 0.0, chokeHardness: 1.0, turbulence: 0,
    distress: 0, halo: 0, scaleX: 1.12, scaleY: 1.0, skewX: 0, tracking: -0.02, lineHeight: 1.06,
    fontSize: 108, inkDensity: 0, paperFiber: 0, grain: 0,
  },
  {
    id: 'grunge', name: 'Lorem Ipsum Grunge', subtitle: 'Heavy rounded bold with fractal distress pitting on gray paper',
    fontFamily: '"Arial Rounded MT Bold", "Arial Black", Impact, sans-serif', weight: '900', textCase: 'upper',
    substrate: 'recycled', mode: 'standard',
    inkColor: '#1a1a1a', bgColor: '#dedede', blur: 2.6, choke: 0.42, chokeHardness: 11.0, turbulence: 38,
    distress: 68, halo: 0, scaleX: 0.96, scaleY: 1.04, skewX: 0, tracking: 0.01, lineHeight: 0.94,
    fontSize: 106, inkDensity: 44, paperFiber: 66, grain: 58,
  },
  {
    id: 'blurry', name: 'Blurry Vision', subtitle: 'Extreme stretched navy ink pooling + diffused indigo halo',
    fontFamily: '"Arial Rounded MT Bold", "Helvetica Neue", Arial, sans-serif', weight: '900', textCase: 'upper',
    substrate: 'flat', mode: 'halo',
    inkColor: '#0c233c', bgColor: '#7f20ff', blur: 8.5, choke: 0.38, chokeHardness: 6.8, turbulence: 18,
    distress: 6, halo: 50, scaleX: 0.72, scaleY: 2.65, skewX: 0, tracking: -0.015, lineHeight: 0.88,
    fontSize: 102, inkDensity: 64, paperFiber: 0, grain: 24,
  },
  {
    id: 'halftone', name: 'Harddd Copy Halftone', subtitle: 'True rotated AM halftone dot screen on photocopy charcoal',
    fontFamily: '"Arial Rounded MT Bold", "Arial Black", "Helvetica Neue", sans-serif', weight: '900', textCase: 'upper',
    substrate: 'photocopy', mode: 'halftone',
    inkColor: '#c8cbc6', bgColor: '#525552', blur: 4.5, choke: 0.28, chokeHardness: 4.5, turbulence: 10,
    distress: 18, halo: 0, scaleX: 0.94, scaleY: 1.0, skewX: 0, tracking: 0.01, lineHeight: 0.92,
    fontSize: 112, inkDensity: 20, paperFiber: 42, grain: 68, halftonePitch: 10.5, halftoneAngle: 45,
  },
];

/* ------------------------------------------------------------ tileable noise */

/* Lattice grids are precomputed once per (period, seed) — only a few dozen
   tiny grids exist, and sampling them keeps the per-pixel pipeline fast
   (the source studio likewise used precomputed tileable noise values). */
const latticeCache = new Map<string, Float32Array>();

function latticeGrid(period: number, seed: number): Float32Array {
  const key = `${period}:${seed}`;
  let grid = latticeCache.get(key);
  if (!grid) {
    grid = new Float32Array(period * period);
    const rnd = mulberry(((seed + 1) * 2654435761) >>> 0 || 1);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd();
    if (latticeCache.size > 64) latticeCache.clear();
    latticeCache.set(key, grid);
  }
  return grid;
}

/** Tileable value noise: lattice wraps at `period` cells. */
function tileNoise(x: number, y: number, period: number, seed: number): number {
  const grid = latticeGrid(period, seed);
  const ix = Math.floor(x); const iy = Math.floor(y);
  const fx = x - ix; const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx); const uy = fy * fy * (3 - 2 * fy);
  const wrap = (v: number) => ((v % period) + period) % period;
  const x0 = wrap(ix); const y0 = wrap(iy); const x1 = wrap(ix + 1); const y1 = wrap(iy + 1);
  const a = grid[y0 * period + x0]!; const b = grid[y0 * period + x1]!;
  const c = grid[y1 * period + x0]!; const d = grid[y1 * period + x1]!;
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

function fbmTile(x: number, y: number, seed: number): number {
  return (
    tileNoise(x * 6, y * 6, 6, seed) * 0.5 +
    tileNoise(x * 12, y * 12, 12, seed + 1) * 0.3 +
    tileNoise(x * 24, y * 24, 24, seed + 2) * 0.2
  );
}

/* Unit noise fields depend only on the working size (preset amounts are
   applied after sampling), so they are computed once per size and reused by
   every preset and frame — this keeps the per-pixel pipeline at full speed. */
interface InkFields {
  turbX: Float32Array; turbY: Float32Array;
  distLow: Float32Array; distMed: Float32Array; distFine: Float32Array;
  poolLow: Float32Array; poolMed: Float32Array;
}
const inkFieldCache = new Map<string, InkFields>();
const inkResultCache = new Map<string, HTMLCanvasElement>();

function inkFields(ww: number, wh: number): InkFields {
  const key = `${ww}x${wh}`;
  let f = inkFieldCache.get(key);
  if (!f) {
    const n = ww * wh;
    f = {
      turbX: new Float32Array(n), turbY: new Float32Array(n),
      distLow: new Float32Array(n), distMed: new Float32Array(n), distFine: new Float32Array(n),
      poolLow: new Float32Array(n), poolMed: new Float32Array(n),
    };
    for (let y = 0; y < wh; y++) {
      for (let x = 0; x < ww; x++) {
        const i = y * ww + x;
        const u = x / ww; const v = y / wh;
        f.turbX[i] = fbmTile(u, v, 11) - 0.5;
        f.turbY[i] = fbmTile(u + 0.37, v + 0.19, 23) - 0.5;
        f.distLow[i] = fbmTile(u, v, 31);
        f.distMed[i] = fbmTile(u * 2.3, v * 2.3, 47);
        f.distFine[i] = tileNoise(x * 0.11, y * 0.11, 24, 59);
        f.poolLow[i] = fbmTile(u, v, 71);
        f.poolMed[i] = fbmTile(u * 2.1, v * 2.1, 83);
      }
    }
    if (inkFieldCache.size > 4) inkFieldCache.clear();
    inkFieldCache.set(key, f);
  }
  return f;
}

function mulberry(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = Number.parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function boxBlurField(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const r = Math.max(0, Math.round(radius));
  if (r === 0) return src;
  const tmp = new Float32Array(w * h); const out = new Float32Array(w * h);
  const div = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * w + clamp(x, 0, w - 1)]!;
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / div;
      acc += src[y * w + clamp(x + r + 1, 0, w - 1)]! - src[y * w + clamp(x - r, 0, w - 1)]!;
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[clamp(y, 0, h - 1) * w + x]!;
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / div;
      acc += tmp[clamp(y + r + 1, 0, h - 1) * w + x]! - tmp[clamp(y - r, 0, h - 1) * w + x]!;
    }
  }
  return out;
}

function sampleBilinear(field: Float32Array, w: number, h: number, x: number, y: number): number {
  const cx = clamp(x, 0, w - 1.001); const cy = clamp(y, 0, h - 1.001);
  const x0 = Math.floor(cx); const y0 = Math.floor(cy);
  const fx = cx - x0; const fy = cy - y0;
  const a = field[y0 * w + x0]!; const b = field[y0 * w + x0 + 1]!;
  const c = field[(y0 + 1) * w + x0]!; const d = field[(y0 + 1) * w + x0 + 1]!;
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}

/** Wrap lyric text into at most `maxLines` centred lines fitting maxWidth. */
function wrapLines(g: C, text: string, maxWidth: number, tracking: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [text];
  const lines: string[] = []; let cur = words[0]!;
  const trackedW = (s: string) => {
    let wdt = 0;
    for (const ch of s) wdt += g.measureText(ch).width + tracking;
    return wdt - tracking;
  };
  for (let i = 1; i < words.length; i++) {
    const cand = `${cur} ${words[i]}`;
    if (trackedW(cand) <= maxWidth || cur.length === 0) cur = cand;
    else { lines.push(cur); cur = words[i]!; }
  }
  lines.push(cur);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines - 1);
  kept.push(lines.slice(maxLines - 1).join(' '));
  return kept;
}

function drawTrackedMask(g: C, line: string, cx: number, cy: number, tracking: number, jitterSeed: number): void {
  const glyphs = Array.from(line);
  let width = 0;
  for (const ch of glyphs) width += g.measureText(ch).width + tracking;
  if (glyphs.length) width -= tracking;
  let cursor = cx - width / 2;
  g.textAlign = 'left'; g.textBaseline = 'middle';
  const rng = mulberry(jitterSeed);
  for (const ch of glyphs) {
    const jy = jitterSeed ? (rng() - 0.5) * 2.2 : 0;
    g.fillText(ch, cursor, cy + jy);
    cursor += g.measureText(ch).width + tracking;
  }
}

function drawSubstrate(g: C, p: Preset, w: number, h: number, grainAmt: number): void {
  const rng = mulberry(9187);
  if (p.substrate === 'thermal') {
    // Roller banding + receipt crease.
    for (let y = 0; y < h; y += 26) {
      g.fillStyle = `rgba(60,58,52,${0.03 + (y / 26 % 2) * 0.02})`;
      g.fillRect(0, y, w, 13);
    }
    g.fillStyle = 'rgba(70,68,60,0.18)';
    g.fillRect(0, h * 0.63, w, 1.5);
  }
  if (p.substrate === 'photocopy') {
    const vig = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(10,10,10,0.35)');
    g.fillStyle = vig; g.fillRect(0, 0, w, h);
  }
  if (p.paperFiber > 0 && p.substrate !== 'flat') {
    const n = Math.round((p.paperFiber / 100) * 900);
    for (let i = 0; i < n; i++) {
      const x = rng() * w; const y = rng() * h; const len = 2 + rng() * 7; const ang = rng() * Math.PI;
      g.strokeStyle = rng() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(40,38,34,0.08)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
    }
  }
  if (grainAmt > 0) {
    const n = Math.round((grainAmt / 100) * 2600);
    for (let i = 0; i < n; i++) {
      const x = rng() * w; const y = rng() * h;
      g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(20,18,16,0.07)';
      g.fillRect(x, y, 1.4, 1.4);
    }
  }
}

function controlsFor(p: Preset): ControlDefinition[] {
  return [
    { key: 'inkColor', label: 'Ink colour', type: 'color', default: p.inkColor, group: 'Print' },
    { key: 'bgColor', label: 'Paper colour', type: 'color', default: p.bgColor, group: 'Print' },
    { key: 'blur', label: 'Blur', type: 'slider', default: p.blur, min: 0, max: 12, step: 0.1, group: 'Print' },
    { key: 'choke', label: 'Choke', type: 'slider', default: p.choke, min: 0, max: 0.6, step: 0.01, group: 'Print' },
    { key: 'turbulence', label: 'Turbulence', type: 'slider', default: p.turbulence, min: 0, max: 60, step: 1, group: 'Print' },
    { key: 'distress', label: 'Distress', type: 'slider', default: p.distress, min: 0, max: 100, step: 1, group: 'Print' },
    { key: 'halo', label: 'Halo', type: 'slider', default: p.halo, min: 0, max: 90, step: 1, group: 'Print' },
    { key: 'inkDensity', label: 'Ink density', type: 'slider', default: p.inkDensity, min: 0, max: 100, step: 1, group: 'Print' },
  ];
}

function makeRenderer(p: Preset): LyricRenderer {
  const controls = controlsFor(p);
  return {
    kind: 'lyric',
    id: `inkbleed-${p.id}`,
    name: p.name,
    description: `${p.subtitle}. Inkbleed Lab print preset with its original recipe and paper substrate.`,
    category: 'Typography',
    fontStack: p.fontFamily,
    previewCycle: 4,
    controls,
    defaultConfig: configFromControls(controls),
    draw(frame: LyricFrame) {
      const { ctx: realCtx, width: w, height: h } = frame;
      if (w <= 0 || h <= 0) return;
      const cfg = frame.config;
      const inkHex = readString(cfg, 'inkColor', p.inkColor);
      const bgHex = readString(cfg, 'bgColor', p.bgColor);
      const blur = readNumber(cfg, 'blur', p.blur);
      const choke = readNumber(cfg, 'choke', p.choke);
      const turbulence = readNumber(cfg, 'turbulence', p.turbulence);
      const distress = readNumber(cfg, 'distress', p.distress);
      const halo = readNumber(cfg, 'halo', p.halo);
      const density = readNumber(cfg, 'inkDensity', p.inkDensity);
      const rawText = (frame.line.text || frame.line.nextText || 'ink').trim() || 'ink';
      const text = p.textCase === 'upper' ? rawText.toUpperCase() : p.textCase === 'lower' ? rawText.toLowerCase() : rawText;
      const cx = alignmentX(frame.typography.align, w);
      const cy = frame.typography.position === 'upper' ? h * 0.3 : frame.typography.position === 'lower' ? h * 0.72 : h * 0.5;
      // The print result is static for a given preset/config/text/size, so
      // cache the composited frame and blit it on subsequent draws.
      const cacheKey = [p.id, w, h, text, cx, cy, inkHex, bgHex, blur, choke, turbulence, distress, halo, density].join('|');
      const hit = inkResultCache.get(cacheKey);
      if (hit) { realCtx.drawImage(hit, 0, 0); return; }
      const stage = makeOffscreen(w, h);
      const g = stage ? stage.ctx : realCtx;
      const finish = () => {
        if (!stage) return;
        realCtx.drawImage(stage.canvas, 0, 0);
        if (inkResultCache.size >= 8) inkResultCache.clear();
        inkResultCache.set(cacheKey, stage.canvas);
      };

      // Paper.
      g.fillStyle = bgHex; g.fillRect(0, 0, w, h);

      const workScale = Math.min(1, 760 / Math.max(w, h));
      const ww = Math.max(8, Math.round(w * workScale));
      const wh = Math.max(8, Math.round(h * workScale));
      const mask = makeOffscreen(ww, wh);
      if (!mask) {
        // Fallback (no offscreen canvas in this context): print the line directly.
        const fs = fitFontSize(g, text, w * 0.82, p.weight, '', p.fontFamily, h * (p.fontSize / 100) * 0.9, 10);
        g.font = resolveFont(p.weight, '', fs, p.fontFamily);
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = inkHex;
        g.fillText(text, cx, cy);
        drawSubstrate(g, p, w, h, p.grain);
        finish(); return;
      }
      const mg = mask.ctx;
      mg.clearRect(0, 0, ww, wh);
      mg.save();
      mg.translate(ww / 2, wh / 2); mg.scale(cx / w * 2 - 1 + 1, 1); // keep identity-ish; real placement below
      mg.restore();
      mg.save();
      mg.translate(cx * workScale, cy * workScale);
      mg.transform(p.scaleX, 0, Math.tan((p.skewX * Math.PI) / 180), p.scaleY, 0, 0);
      const baseSize = (h * workScale) * (p.fontSize / 100) * 1.05;
      const maxW = (w * 0.86 * workScale) / Math.max(0.2, p.scaleX);
      const maxLines = 3;
      let size = baseSize;
      let lines: string[] = [];
      for (let attempt = 0; attempt < 8; attempt++) {
        mg.font = resolveFont(p.weight, '', size, p.fontFamily);
        const tracking = p.tracking * size;
        lines = wrapLines(mg, text, maxW, tracking, maxLines);
        const lh = size * p.lineHeight;
        const totalH = lh * lines.length;
        const maxH = h * 0.6 * workScale;
        let tooWide = false;
        for (const ln of lines) {
          let lw = 0;
          for (const ch of ln) lw += mg.measureText(ch).width + tracking;
          if (lw - tracking > maxW) tooWide = true;
        }
        if (!tooWide && totalH <= maxH) break;
        size *= 0.88;
      }
      const tracking = p.tracking * size;
      const lh = size * p.lineHeight;
      const totalH = lh * lines.length;
      mg.font = resolveFont(p.weight, '', size, p.fontFamily);
      mg.fillStyle = '#ffffff'; mg.lineJoin = 'round'; mg.lineCap = 'round';
      const jitterSeed = p.id === 'receipt' ? 4242 : 0;
      lines.forEach((ln, i) => {
        drawTrackedMask(mg, ln, 0, -totalH / 2 + lh * (i + 0.5), tracking, jitterSeed);
      });
      mg.restore();
      if (p.showStars) {
        mg.font = resolveFont(p.weight, '', Math.max(8, size * 0.32), p.fontFamily);
        mg.fillStyle = '#ffffff'; mg.textAlign = 'center'; mg.textBaseline = 'middle';
        mg.fillText('* * *', ww / 2, cy * workScale + totalH / 2 + size * 0.5);
      }

      // Alpha field + pipeline.
      let alpha: Float32Array;
      try {
        const data = mg.getImageData(0, 0, ww, wh).data;
        alpha = new Float32Array(ww * wh);
        for (let i = 0; i < ww * wh; i++) alpha[i] = data[i * 4 + 3]! / 255;
      } catch {
        g.font = resolveFont(p.weight, '', h * 0.1, p.fontFamily);
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = inkHex;
        g.fillText(text, cx, cy);
        finish(); return;
      }
      const s = Math.min(ww, wh) / 720;
      const blurR = p.mode === 'optical' ? blur * s * 0.7 : blur * s;
      let field = boxBlurField(alpha, ww, wh, blurR);

      // Halo aura (wide blurred tint behind the print).
      if (halo > 0 && p.mode === 'halo') {
        const haloField = boxBlurField(field, ww, wh, (halo / 90) * 26 * s + 2);
        const haloOff = makeOffscreen(ww, wh);
        if (haloOff) {
          const hg = haloOff.ctx;
          let img: ImageData | null = null;
          try { img = hg.createImageData(ww, wh); } catch { img = null; }
          if (img) {
            const [ir, ig, ib] = hexRgb(inkHex);
            const hd = img.data;
            for (let i = 0; i < ww * wh; i++) {
              const a = clamp(haloField[i]! * 0.55, 0, 1);
              hd[i * 4] = ir; hd[i * 4 + 1] = ig; hd[i * 4 + 2] = ib;
              hd[i * 4 + 3] = Math.round(a * 255);
            }
            hg.putImageData(img, 0, 0);
            g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.85;
            g.drawImage(haloOff.canvas, 0, 0, w, h); g.restore();
          }
        }
      }

      if (p.mode === 'halftone') {
        // Rotated AM dot screen.
        const pitch = Math.max(3, (p.halftonePitch ?? 10.5) * workScale * (1080 / Math.max(ww, wh)) * (Math.max(ww, wh) / 1080) * 2.2);
        const angle = ((p.halftoneAngle ?? 45) * Math.PI) / 180;
        drawSubstrate(g, p, w, h, p.grain);
        g.save();
        g.translate(cx, cy); g.rotate(angle); g.translate(-cx, -cy);
        g.fillStyle = inkHex;
        const rng = mulberry(777);
        const step = pitch * (w / ww);
        for (let y = -h; y < h * 2; y += step) {
          for (let x = -w; x < w * 2; x += step) {
            const mx = clamp(Math.round((x / w) * ww), 0, ww - 1);
            const my = clamp(Math.round((y / h) * wh), 0, wh - 1);
            const norm = field[my * ww + mx]!;
            // wear + rng jitter as in the lab
            const wear = 1 - (distress / 100) * 0.4 * fbmTile(x / w, y / h, 5);
            const r = step * 0.5 * Math.sqrt(clamp(norm * wear, 0, 1)) * (0.94 + rng() * 0.12);
            if (r > 0.4) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
          }
        }
        g.restore();
        finish(); return;
      }

      // Stage 3: turbulence displacement.
      if (turbulence > 0) {
        const fields = inkFields(ww, wh);
        const displaced = new Float32Array(ww * wh);
        const mag = turbulence * s * 0.9;
        for (let y = 0; y < wh; y++) {
          for (let x = 0; x < ww; x++) {
            const i = y * ww + x;
            displaced[i] = sampleBilinear(field, ww, wh, x + fields.turbX[i]! * mag * 2, y + fields.turbY[i]! * mag * 2);
          }
        }
        field = displaced;
      }
      // Stage 4: choke threshold.
      if (choke > 0 || p.chokeHardness !== 1) {
        const hard = p.chokeHardness;
        for (let i = 0; i < field.length; i++) {
          field[i] = clamp((field[i]! - choke) * hard + 0.5, 0, 1);
        }
      }
      // Stage 4A: distress erosion.
      if (distress > 0) {
        const fields = inkFields(ww, wh);
        const cut = 1 - (distress / 100) * 0.48;
        const thresh = cut * (distress / 100) * 0.55;
        for (let i = 0; i < field.length; i++) {
          if (field[i]! <= 0) continue;
          const low = fields.distLow[i]!;
          const med = fields.distMed[i]!;
          const fine = fields.distFine[i]!;
          let erosion = low * 0.42 + med * 0.36 + fine * 0.22;
          if (fine > 0.965) erosion = 0; // pin-pricks stay
          if (erosion < thresh) field[i] = field[i]! * clamp(erosion / Math.max(0.001, thresh), 0, 1);
        }
      }

      // Stage 5: ink pooling into the tint.
      const tintOff = makeOffscreen(ww, wh);
      if (!tintOff) { finish(); return; }
      const tg = tintOff.ctx;
      let img: ImageData | null = null;
      try { img = tg.createImageData(ww, wh); } catch { img = null; }
      if (!img) { finish(); return; }
      const [ir, ig, ib] = hexRgb(inkHex);
      const td = img.data;
      const densityAmt = density / 100;
      const poolFields = densityAmt > 0 ? inkFields(ww, wh) : null;
      for (let y = 0; y < wh; y++) {
        for (let x = 0; x < ww; x++) {
          const i = y * ww + x;
          const a = field[i]!;
          let pool = 0;
          if (poolFields) {
            pool = (poolFields.poolLow[i]! * 0.55 + poolFields.poolMed[i]! * 0.45 - 0.5) * 44 * densityAmt / 255;
          }
          const shade = clamp(1 + pool, 0.55, 1.25);
          td[i * 4] = clamp(Math.round(ir * shade), 0, 255);
          td[i * 4 + 1] = clamp(Math.round(ig * shade), 0, 255);
          td[i * 4 + 2] = clamp(Math.round(ib * shade), 0, 255);
          td[i * 4 + 3] = Math.round(clamp(a, 0, 1) * 255);
        }
      }
      tg.putImageData(img, 0, 0);
      drawSubstrate(g, p, w, h, p.grain);
      g.save();
      g.globalCompositeOperation = p.mode === 'optical' || p.id === 'blurry' || p.id === 'encore' ? 'source-over' : 'multiply';
      g.drawImage(tintOff.canvas, 0, 0, w, h);
      g.restore();
      finish();
    },
  };
}

export const INKBLEED_STUDIO_EFFECTS: LyricRenderer[] = PRESETS.map(makeRenderer);
