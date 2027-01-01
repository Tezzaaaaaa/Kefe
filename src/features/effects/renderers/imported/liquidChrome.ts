/**
 * Liquid Chrome 3D — raymarched molten-mercury lettering, rebuilt from the
 * Liquid Chrome studio engine.
 *
 * The bespoke Chrome Script alphabet (variable-width Catmull-Rom splines) is
 * packed as tapered capsules into a 16-bit data texture and raymarched in
 * WebGL with smooth-union joins, oblate gravity-settled cross-sections, a
 * blendable studio HDRI and specular crescents — the original GLSL is kept
 * verbatim in `liquidChromeShader.ts`. Where WebGL is unavailable (or a long
 * line wraps), the studio's own Canvas2D heightfield engine takes over:
 * melt-blurred alpha, Chamfer distance-transform volume, Sobel-normal chrome
 * shading with obsidian reflection flags, machined 3D extrusion slices and a
 * floating oval shadow. Modes: Live Type (any lyric, five font presets) and
 * the A–Z specimen Sheet.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { CHROME_GLYPHS, type ChromeGlyph } from './studioGlyphs';
import { CHROME_FRAG_SRC, CHROME_VERT_SRC } from './liquidChromeShader';
import { clampNum, surface } from './strokeEngine';

type GL = WebGLRenderingContext;

const MAX_SEGS = 256;
const POS_MIN = -2.8;
const POS_MAX = 2.8;
const Z_MIN = -1.2;
const Z_MAX = 1.2;
const R_MIN = 0;
const R_MAX = 0.45;

const TRACKING = 0.06;
const SKEW = -0.1;

function getGlyph(ch: string): ChromeGlyph | null {
  if (CHROME_GLYPHS[ch]) return CHROME_GLYPHS[ch]!;
  const lo = ch.toLowerCase();
  if (CHROME_GLYPHS[lo]) return CHROME_GLYPHS[lo]!;
  const up = ch.toUpperCase();
  if (CHROME_GLYPHS[up]) return CHROME_GLYPHS[up]!;
  return null;
}

/** Smooth Catmull-Rom interpolation for variable-thickness spline points. */
function sampleSpline(pts: ReadonlyArray<readonly [number, number, number]>, segsPerSpan: number): [number, number, number][] {
  if (!pts.length) return [];
  if (pts.length === 1) return [[pts[0]![0], pts[0]![1], pts[0]![2]]];
  if (pts.length === 2) {
    const out: [number, number, number][] = [];
    for (let i = 0; i <= segsPerSpan; i += 1) {
      const t = i / segsPerSpan;
      out.push([
        pts[0]![0] + (pts[1]![0] - pts[0]![0]) * t,
        pts[0]![1] + (pts[1]![1] - pts[0]![1]) * t,
        pts[0]![2] + (pts[1]![2] - pts[0]![2]) * t,
      ]);
    }
    return out;
  }
  const out: [number, number, number][] = [];
  const cr = (a: number, b: number, c: number, d: number, t: number) => {
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  };
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    for (let s = 0; s < segsPerSpan; s += 1) {
      const t = s / segsPerSpan;
      out.push([
        cr(p0[0], p1[0], p2[0], p3[0], t),
        cr(p0[1], p1[1], p2[1], p3[1], t),
        Math.max(0.28, cr(p0[2], p1[2], p2[2], p3[2], t)),
      ]);
    }
  }
  const last = pts[pts.length - 1]!;
  out.push([last[0], last[1], last[2]]);
  return out;
}

function drawChromeGlyph(
  mctx: CanvasRenderingContext2D,
  glyph: ChromeGlyph,
  ox: number,
  oy: number,
  scale: number,
  baseRad: number,
  skew: number,
): void {
  mctx.save();
  mctx.translate(ox, oy);
  if (skew) mctx.transform(1, 0, skew, 1, 0, 0);
  mctx.fillStyle = '#ffffff';
  if (glyph.strokes) {
    for (const stroke of glyph.strokes) {
      const samples = sampleSpline(stroke, 10);
      for (const [sx, sy, sw] of samples) {
        const r = Math.max(1.5, baseRad * sw);
        mctx.beginPath();
        mctx.arc(sx * scale, sy * scale, r, 0, Math.PI * 2);
        mctx.fill();
      }
    }
  }
  if (glyph.dots) {
    for (const [dx, dy, dr] of glyph.dots) {
      const r = Math.max(2.5, dr * scale * 0.92 + baseRad * 0.25);
      mctx.beginPath();
      mctx.arc(dx * scale, dy * scale, r, 0, Math.PI * 2);
      mctx.fill();
    }
  }
  mctx.restore();
}

function drawMoltenBridge(
  mctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number,
  meltAmt: number,
): void {
  const dx = x2 - x1;
  if (dx < -4 || dx > 68) return;
  const midX = (x1 + x2) * 0.5;
  const sag = Math.min(18, Math.abs(dx) * 0.24 + 5) * (0.6 + meltAmt * 0.8);
  const midY = (y1 + y2) * 0.5 + sag;
  const midR = Math.min(r1, r2) * (0.5 + meltAmt * 0.34);
  const samples = sampleSpline(
    [
      [x1, y1, r1 * 0.88],
      [midX, midY, midR],
      [x2, y2, r2 * 0.88],
    ],
    12,
  );
  mctx.fillStyle = '#ffffff';
  for (const [sx, sy, sr] of samples) {
    mctx.beginPath();
    mctx.arc(sx, sy, Math.max(1.5, sr), 0, Math.PI * 2);
    mctx.fill();
  }
}

function wrapLines(text: string, maxChars: number): string[] {
  const clean = (text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return ['Visual'];
  const words = clean.split(' ');
  if (words.length <= 1 || clean.length <= maxChars) return [clean];
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 2);
}

function getFontSpec(preset: string, px: number): { font: string; skew: number } {
  switch (preset) {
    case 'script':
      return {
        font: `italic 700 ${px}px "Snell Roundhand", "Apple Chancery", "Zapfino", "Brush Script MT", "Segoe Script", "URW Chancery L", "Georgia", cursive, serif`,
        skew: -0.14,
      };
    case 'editorial':
      return {
        font: `italic 700 ${px}px "Playfair Display", "Didot", "Bodoni MT", "Times New Roman", "Georgia", serif`,
        skew: -0.08,
      };
    case 'bubble':
      return { font: `800 ${px}px "Arial Rounded MT Bold", "Trebuchet MS", "Nunito", "DejaVu Sans", sans-serif`, skew: 0 };
    case 'display':
    default:
      return { font: `900 ${px}px "Impact", "Arial Black", "Liberation Sans", "DejaVu Sans", sans-serif`, skew: -0.05 };
  }
}

interface ChromeParams {
  mode: string; // 'live' | 'sheet'
  sheetSet: string;
  fontPreset: string;
  inflate: number;
  melt: number;
  contrast: number;
  depth3d: number;
  lightWrap: number;
  invert: boolean;
  beat: boolean;
  layerBase: boolean;
  layerShadow: boolean;
  layerHero: boolean;
  layerSpec: boolean;
}

const SHEET_SETS: Record<string, string[]> = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
  lower: 'abcdefghijklmnopqrstuvwxyz'.split(''),
  nums: "0123456789'.,!?-".split(''),
};

interface HitBox {
  ch: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Field {
  key: string;
  W: number;
  H: number;
  alphaField: Float32Array;
  heightField: Float32Array;
  distField: Float32Array;
  bounds: { cx: number; cy: number; w: number; h: number };
  extMaskCanvas: HTMLCanvasElement;
  chromeCanvas: HTMLCanvasElement;
  specCanvas: HTMLCanvasElement;
  shadeKey: string;
  hitBoxes: HitBox[];
}

let fieldCache: Field | null = null;
let sheetHitBoxes: HitBox[] = [];

function boxBlur(src: Float32Array, dst: Float32Array, tmp: Float32Array, w: number, h: number, r: number): void {
  if (r < 1) {
    dst.set(src);
    return;
  }
  const inv = 1 / (r + r + 1);
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    let sum = src[row]! * (r + 1);
    for (let i = 1; i <= r; i += 1) sum += src[row + (i < w ? i : w - 1)]!;
    for (let x = 0; x < w; x += 1) {
      tmp[row + x] = sum * inv;
      const l = x - r;
      const rr = x + r + 1;
      sum -= src[row + (l >= 0 ? l : 0)]!;
      sum += src[row + (rr < w ? rr : w - 1)]!;
    }
  }
  for (let x = 0; x < w; x += 1) {
    let sum = tmp[x]! * (r + 1);
    for (let i = 1; i <= r; i += 1) sum += tmp[(i < h ? i : h - 1) * w + x]!;
    for (let y = 0; y < h; y += 1) {
      dst[y * w + x] = sum * inv;
      const u = y - r;
      const d = y + r + 1;
      sum -= tmp[(u >= 0 ? u : 0) * w + x]!;
      sum += tmp[(d < h ? d : h - 1) * w + x]!;
    }
  }
}

function renderChromeScriptToMask(
  mctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  text: string,
  p: ChromeParams,
): void {
  const lines = wrapLines(text, 11);
  const tracking = TRACKING;
  const spaceW = 0.36;
  const lineMetrics = lines.map((line) => {
    let total = 0;
    const items: { ch: string; x: number; g: ChromeGlyph | null }[] = [];
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i]!;
      if (ch === ' ') {
        total += spaceW;
        items.push({ ch: ' ', x: total, g: null });
      } else {
        const g = getGlyph(ch);
        if (g) {
          items.push({ ch, x: total, g });
          total += g.adv + tracking;
        }
      }
    }
    if (total > tracking) total -= tracking;
    return { line, items, width: Math.max(0.5, total) };
  });
  const maxNormW = Math.max(...lineMetrics.map((m) => m.width));
  const maxScaleByW = (W * 0.84) / maxNormW;
  const maxScaleByH = lines.length === 1 ? H * 0.44 : H * 0.27;
  const scale = Math.min(W * 0.43, maxScaleByW, maxScaleByH);
  const baseRad = Math.max(8, scale * 0.096 * (0.85 + p.inflate * 0.18));
  const lineStep = scale * 1.24;
  const startCenterY = H * 0.495 + scale * 0.34;

  lineMetrics.forEach((m, li) => {
    const lineW = m.width * scale;
    const startX = (W - lineW) * 0.5;
    const baseLineY = startCenterY + (li - (lineMetrics.length - 1) * 0.5) * lineStep;
    let prevAnchor: { x: number; y: number; r: number } | null = null;
    for (let i = 0; i < m.items.length; i += 1) {
      const item = m.items[i]!;
      if (!item.g) {
        prevAnchor = null;
        continue;
      }
      const bounce = Math.sin(i * 1.25) * 0.018 * scale;
      const ox = startX + item.x * scale;
      const oy = baseLineY + (item.g.yOff || 0) * scale + bounce;
      if (prevAnchor && item.g.entry && p.melt > 0.06) {
        const ex = ox + item.g.entry[0] * scale + SKEW * (item.g.entry[1] * scale);
        const ey = oy + item.g.entry[1] * scale;
        const er = baseRad * item.g.entry[2];
        drawMoltenBridge(mctx, prevAnchor.x, prevAnchor.y, prevAnchor.r, ex, ey, er, p.melt);
      }
      drawChromeGlyph(mctx, item.g, ox, oy, scale, baseRad, SKEW);
      if (item.g.exit) {
        prevAnchor = {
          x: ox + item.g.exit[0] * scale + SKEW * (item.g.exit[1] * scale),
          y: oy + item.g.exit[1] * scale,
          r: baseRad * item.g.exit[2],
        };
      } else {
        prevAnchor = null;
      }
    }
  });
}

function renderAlphabetSheetToMask(mctx: CanvasRenderingContext2D, W: number, H: number, setKey: string, p: ChromeParams): HitBox[] {
  const chars = SHEET_SETS[setKey] ?? SHEET_SETS.upper!;
  const boxes: HitBox[] = [];
  const cols = setKey === 'nums' ? 4 : 6;
  const rows = Math.ceil(chars.length / cols);
  const padX = W * 0.06;
  const padY = H * 0.08;
  const cellW = (W - padX * 2) / cols;
  const cellH = (H - padY * 2) / rows;
  const scale = Math.min(cellW * 0.72, cellH * 0.62);
  const baseRad = Math.max(3.4, scale * 0.075 * (0.85 + p.inflate * 0.18));
  const skew = -0.09;
  chars.forEach((ch, idx) => {
    const g = getGlyph(ch);
    if (!g) return;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = padX + (col + 0.5) * cellW;
    const cy = padY + (row + 0.5) * cellH;
    const ox = cx - g.adv * scale * 0.44;
    const oy = cy + scale * (setKey === 'lower' ? 0.3 : 0.45);
    drawChromeGlyph(mctx, g, ox, oy, scale, baseRad, skew);
    boxes.push({ ch, x: (padX + col * cellW) / W, y: (padY + row * cellH) / H, w: cellW / W, h: cellH / H });
  });
  return boxes;
}

function buildHeightField(text: string, p: ChromeParams): Field {
  const key = [
    p.mode,
    p.sheetSet,
    p.fontPreset,
    text,
    p.inflate.toFixed(3),
    p.melt.toFixed(3),
  ].join('|');
  if (fieldCache && fieldCache.key === key) return fieldCache;

  const W = 720;
  const H = 720;
  const maskC = surface(W, H);
  const mctx = maskC.getContext('2d');
  let bounds = { cx: 0.5, cy: 0.49, w: 0.72, h: 0.34 };
  sheetHitBoxes = [];
  if (mctx) {
    mctx.clearRect(0, 0, W, H);
    if (p.mode === 'sheet') {
      sheetHitBoxes = renderAlphabetSheetToMask(mctx, W, H, p.sheetSet, p);
    } else if (p.fontPreset === 'chrome_script') {
      renderChromeScriptToMask(mctx, W, H, text || 'Visual', p);
    } else {
      const lines = wrapLines(text, 12);
      const maxLen = Math.max(...lines.map((l) => l.length));
      let fontSize =
        lines.length === 1
          ? Math.min(205, Math.max(76, Math.round(W * (0.94 / Math.max(3.2, maxLen * 0.56)))))
          : Math.min(138, Math.max(66, Math.round(W * (0.88 / Math.max(4, maxLen * 0.56)))));
      const spec = getFontSpec(p.fontPreset, fontSize);
      mctx.font = spec.font;
      mctx.textAlign = 'center';
      mctx.textBaseline = 'middle';
      const measuredW = Math.max(...lines.map((l) => mctx.measureText(l).width));
      if (measuredW > W * 0.8) {
        fontSize = Math.floor((fontSize * (W * 0.8)) / measuredW);
        mctx.font = getFontSpec(p.fontPreset, fontSize).font;
      }
      const strokeW = Math.max(6, Math.round(fontSize * 0.145 * (0.82 + p.inflate * 0.22)));
      mctx.lineJoin = 'round';
      mctx.lineCap = 'round';
      mctx.fillStyle = '#ffffff';
      mctx.strokeStyle = '#ffffff';
      mctx.lineWidth = strokeW;
      const lineGap = fontSize * 0.94;
      const centerY = H * 0.485;
      mctx.save();
      mctx.translate(W * 0.5, centerY);
      if (spec.skew) mctx.transform(1, 0, spec.skew, 1, 0, 0);
      lines.forEach((line, idx) => {
        const ly = (idx - (lines.length - 1) * 0.5) * lineGap;
        mctx.strokeText(line, 0, ly);
        mctx.fillText(line, 0, ly);
      });
      mctx.restore();
    }
  }

  const raw = mctx ? mctx.getImageData(0, 0, W, H).data : new Uint8ClampedArray(W * H * 4);
  const N = W * H;
  const baseA = new Float32Array(N);
  for (let i = 0; i < N; i += 1) baseA[i] = raw[i * 4 + 3]! / 255;

  const tmp = new Float32Array(N);
  const melted = new Float32Array(N);
  const meltEff = p.mode === 'sheet' ? Math.min(0.28, p.melt * 0.45) : p.melt;
  const meltR = Math.round(2 + meltEff * 7);
  if (meltR > 1) {
    const b1 = new Float32Array(N);
    boxBlur(baseA, b1, tmp, W, H, meltR);
    boxBlur(b1, melted, tmp, W, H, Math.max(1, meltR - 1));
    const low = 0.45 - meltEff * 0.04;
    const high = low + 0.045;
    for (let i = 0; i < N; i += 1) {
      const t = clampNum((melted[i]! - low) / (high - low), 0, 1);
      melted[i] = t * t * (3 - 2 * t);
    }
  } else {
    melted.set(baseA);
  }

  let minX = W;
  let maxX = 0;
  let minY = H;
  let maxY = 0;
  for (let y = 0; y < H; y += 1) {
    const row = y * W;
    for (let x = 0; x < W; x += 1) {
      if (melted[row + x]! > 0.35) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX > minX && maxY > minY) {
    bounds = { cx: ((minX + maxX) * 0.5) / W, cy: ((minY + maxY) * 0.5) / H, w: (maxX - minX) / W, h: (maxY - minY) / H };
  }

  const dist = new Float32Array(N);
  const INF = 1e6;
  for (let i = 0; i < N; i += 1) dist[i] = melted[i]! > 0.42 ? INF : 0;
  const d1 = 1;
  const d2 = 1.41421356;
  for (let y = 1; y < H - 1; y += 1) {
    const row = y * W;
    for (let x = 1; x < W - 1; x += 1) {
      const i = row + x;
      let v = dist[i]!;
      if (v === 0) continue;
      const a = dist[i - W]! + d1;
      if (a < v) v = a;
      const b = dist[i - 1]! + d1;
      if (b < v) v = b;
      const c = dist[i - W - 1]! + d2;
      if (c < v) v = c;
      const d = dist[i - W + 1]! + d2;
      if (d < v) v = d;
      dist[i] = v;
    }
  }
  let maxDist = 0;
  for (let y = H - 2; y >= 1; y -= 1) {
    const row = y * W;
    for (let x = W - 2; x >= 1; x -= 1) {
      const i = row + x;
      let v = dist[i]!;
      if (v === 0) continue;
      const a = dist[i + W]! + d1;
      if (a < v) v = a;
      const b = dist[i + 1]! + d1;
      if (b < v) v = b;
      const c = dist[i + W - 1]! + d2;
      if (c < v) v = c;
      const d = dist[i + W + 1]! + d2;
      if (d < v) v = d;
      dist[i] = v;
      if (v < INF && v > maxDist) maxDist = v;
    }
  }
  const distRaw = new Float32Array(dist);
  const distSm = new Float32Array(N);
  const polR = p.mode === 'sheet' ? 2 : 5;
  boxBlur(dist, distSm, tmp, W, H, polR);
  boxBlur(distSm, dist, tmp, W, H, Math.max(1, polR - 1));

  const rClamp = Math.max(8, maxDist * 0.88 * (1 + 0.14 * (p.inflate - 1)));
  const hRaw = new Float32Array(N);
  for (let i = 0; i < N; i += 1) {
    if (melted[i]! <= 0.004) continue;
    const t = clampNum(dist[i]! / rClamp, 0, 1);
    hRaw[i] = Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
  }
  const hField = new Float32Array(N);
  boxBlur(hRaw, hField, tmp, W, H, p.mode === 'sheet' ? 1 : 2);

  const extMaskCanvas = surface(W, H);
  const emCtx = extMaskCanvas.getContext('2d');
  if (emCtx) {
    const emImg = emCtx.createImageData(W, H);
    const emd = emImg.data;
    for (let i = 0; i < N; i += 1) {
      const a = melted[i]!;
      if (a <= 0.02) continue;
      const o = i * 4;
      emd[o] = 255;
      emd[o + 1] = 255;
      emd[o + 2] = 255;
      emd[o + 3] = Math.round(a * 255);
    }
    emCtx.putImageData(emImg, 0, 0);
  }

  fieldCache = {
    key,
    W,
    H,
    alphaField: melted,
    heightField: hField,
    distField: distRaw,
    bounds,
    extMaskCanvas,
    chromeCanvas: surface(W, H),
    specCanvas: surface(W, H),
    shadeKey: '',
    hitBoxes: sheetHitBoxes,
  };
  return fieldCache;
}

function shadeChromeBuffer(field: Field, lx: number, ly: number, p: ChromeParams): void {
  const qx = Math.round(lx / 0.02) * 0.02;
  const qy = Math.round(ly / 0.02) * 0.02;
  const shadeKey = [qx.toFixed(2), qy.toFixed(2), p.contrast.toFixed(3), p.inflate.toFixed(3), p.invert ? 1 : 0, p.mode].join('|');
  if (field.shadeKey === shadeKey) return;
  field.shadeKey = shadeKey;

  const { W, H } = field;
  const aF = field.alphaField;
  const hF = field.heightField;
  const cCtx = field.chromeCanvas.getContext('2d');
  const sCtx = field.specCanvas.getContext('2d');
  if (!cCtx || !sCtx) return;
  const cImg = cCtx.createImageData(W, H);
  const sImg = sCtx.createImageData(W, H);
  const cd = cImg.data;
  const sd = sImg.data;
  const normalStrength = (p.mode === 'sheet' ? 1.18 : 1.42) * p.inflate;
  const contrast = p.contrast;
  const invert = p.invert;
  const shiftX = lx * 0.42;
  const shiftY = ly * 0.36;

  for (let y = 1; y < H - 1; y += 1) {
    const row = y * W;
    for (let x = 1; x < W - 1; x += 1) {
      const i = row + x;
      const a = aF[i]!;
      if (a <= 0.01) continue;
      const tl = hF[i - W - 1]!;
      const t = hF[i - W]!;
      const tr = hF[i - W + 1]!;
      const l = hF[i - 1]!;
      const r = hF[i + 1]!;
      const bl = hF[i + W - 1]!;
      const b = hF[i + W]!;
      const br = hF[i + W + 1]!;
      let nx = (tl + 2 * l + bl - (tr + 2 * r + br)) * normalStrength;
      let ny = (tl + 2 * t + tr - (bl + 2 * b + br)) * normalStrength;
      let nz = 1;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;
      const rx = 2 * nz * nx + shiftX * 1.45;
      const ry = 2 * nz * ny + shiftY * 1.4;
      const wave = Math.sin(rx * 2.6 + ry * 1.15) * 0.12 + Math.sin(rx * 5.2 - ry * 2.1) * 0.045;
      const hor = ry + wave;
      let lum = 0.41 - 0.08 * Math.abs(rx);
      const flagMid = Math.exp(-(((hor - 0.06) / 0.13) ** 2)) * 0.88;
      const flagTop = Math.exp(-(((hor + 0.38) / 0.085) ** 2)) * 0.78;
      const flagLow = Math.exp(-(((hor - 0.44) / 0.095) ** 2)) * 0.76;
      lum *= (1 - flagMid * 0.9) * (1 - flagTop * 0.75) * (1 - flagLow * 0.72);
      const softTop = Math.exp(-(((hor + 0.6 - Math.abs(rx) * 0.12) / 0.062) ** 2)) * 1.04;
      const softMid = Math.exp(-(((hor + 0.22) / 0.055) ** 2)) * 0.5;
      const floorBounce = Math.exp(-(((hor - 0.7) / 0.1) ** 2)) * 0.46;
      const sideGlow = Math.exp(-(((Math.abs(rx) - 0.56) / 0.1) ** 2)) * 0.28;
      const dx = rx + 0.3 - shiftX * 0.6;
      const dy = ry + 0.52 - shiftY * 0.6;
      const glintTL = Math.exp(-(dx * dx / 0.036 + (dy * dy) / 0.022)) * 0.92;
      lum = lum + softTop + softMid + floorBounce + sideGlow + glintTL;
      const rimSheen = Math.exp(-(((nz - 0.34) / 0.045) ** 2)) * clampNum(-ny * 0.5 + 0.52, 0.12, 1) * 0.55;
      lum += rimSheen;
      const rimDark = clampNum((nz - 0.12) / 0.18, 0.04, 1);
      lum *= invert ? 0.35 + 0.65 * rimDark : rimDark;
      lum = clampNum(lum, 0, 1);
      lum = Math.pow(lum, 1.14 / contrast);
      const sCurve = lum * lum * (3 - 2 * lum);
      lum = clampNum(lum * 0.32 + sCurve * 0.68, 0, 1);
      const dRaw = field.distField[i]!;
      const edgePx = invert ? 1 : clampNum(dRaw / 2.2, 0.18, 1);
      const v = Math.round(lum * edgePx * 255);
      const o = i * 4;
      cd[o] = v;
      cd[o + 1] = v;
      cd[o + 2] = v;
      cd[o + 3] = Math.round(a * 255);
      const sp = Math.max(0, (lum - 0.84) / 0.16);
      if (sp > 0.01) {
        sd[o] = 255;
        sd[o + 1] = 255;
        sd[o + 2] = 255;
        sd[o + 3] = Math.round(Math.min(1, sp * 1.15) * a * 255);
      }
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  sCtx.putImageData(sImg, 0, 0);
}

/* ------------------------------------------------------------------ */
/* WebGL raymarched path                                               */
/* ------------------------------------------------------------------ */

interface GlState {
  tried: boolean;
  supported: boolean;
  canvas: HTMLCanvasElement | null;
  gl: GL | null;
  prog: WebGLProgram | null;
  dataTex: WebGLTexture | null;
  u: Record<string, WebGLUniformLocation | null>;
  bufData: Uint8Array;
  packKey: string;
  segCount: number;
  boxMin: [number, number, number];
  boxMax: [number, number, number];
  floorY: number;
}

const glState: GlState = {
  tried: false,
  supported: false,
  canvas: null,
  gl: null,
  prog: null,
  dataTex: null,
  u: {},
  bufData: new Uint8Array(MAX_SEGS * 4 * 4),
  packKey: '',
  segCount: 0,
  boxMin: [-1.4, -0.7, -0.4],
  boxMax: [1.4, 0.7, 0.4],
  floorY: -0.76,
};

function compileShader(gl: GL, type: number, source: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error('shader create failed');
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || 'Shader compile failed';
    gl.deleteShader(sh);
    throw new Error(log);
  }
  return sh;
}

function initWebGL(): void {
  if (glState.tried) return;
  glState.tried = true;
  if (typeof document === 'undefined') return;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl', { alpha: true, antialias: true, preserveDrawingBuffer: true }) ??
      c.getContext('experimental-webgl', { alpha: true, antialias: true, preserveDrawingBuffer: true })) as GL | null;
    if (!gl) return;
    const vs = compileShader(gl, gl.VERTEX_SHADER, CHROME_VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, CHROME_FRAG_SRC);
    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, MAX_SEGS, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, glState.bufData);
    const names = [
      'uRes', 'uSegTex', 'uSegCount', 'uBoxMin', 'uBoxMax', 'uFloorY', 'uSmoothK', 'uContrast',
      'uLightWrap', 'uYaw', 'uPitch', 'uTime', 'uInvert', 'uShowBase', 'uShowShadow', 'uShowHero', 'uShowSpec', 'uBeat',
    ];
    for (const name of names) glState.u[name] = gl.getUniformLocation(prog, name);
    gl.uniform1i(glState.u.uSegTex ?? null, 0);
    glState.canvas = c;
    glState.gl = gl;
    glState.prog = prog;
    glState.dataTex = tex;
    glState.supported = true;
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      glState.supported = false;
    });
  } catch {
    glState.supported = false;
  }
}

function pack16(val: number, mn: number, mx: number, dst: Uint8Array, idx: number): void {
  const t = clampNum((val - mn) / (mx - mn), 0, 1);
  const q = Math.round(t * 65535);
  dst[idx] = (q >> 8) & 255;
  dst[idx + 1] = q & 255;
}

function packRB(rVal: number, isNew: boolean, dst: Uint8Array, idx: number): void {
  const t = clampNum((rVal - R_MIN) / (R_MAX - R_MIN), 0, 1);
  const q15 = Math.round(t * 32767);
  const packed = q15 * 2 + (isNew ? 1 : 0);
  dst[idx] = (packed >> 8) & 255;
  dst[idx + 1] = packed & 255;
}

type V3 = [number, number, number, number];
interface Seg3 {
  a: V3;
  b: V3;
  isNew: boolean;
}

function packCapsulesForText(text: string, p: ChromeParams): void {
  const key = [text, p.inflate.toFixed(3), p.melt.toFixed(3), p.depth3d.toFixed(3)].join('|');
  if (glState.packKey === key) return;
  glState.packKey = key;
  const tracking = TRACKING;
  const skew = SKEW;
  const items: { x: number; g: ChromeGlyph | null }[] = [];
  let total = 0;
  const clean = (text || 'Visual').trim().slice(0, 14) || 'Visual';
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]!;
    if (ch === ' ') {
      total += 0.36;
      items.push({ x: total, g: null });
      continue;
    }
    const g = getGlyph(ch);
    if (g) {
      items.push({ x: total, g });
      total += g.adv + tracking;
    }
  }
  if (total > tracking) total -= tracking;
  const scale = Math.min(1.02, 2.48 / Math.max(0.6, total));
  const baseR = 0.108 * scale * (0.85 + p.inflate * 0.22);
  const zAmp = 0.22 * p.depth3d * scale;
  const cxOff = -total * scale * 0.48;
  const cyOff = 0.06 * scale;

  const segs: Seg3[] = [];
  let prev: V3 | null = null;
  for (let idx = 0; idx < items.length; idx += 1) {
    const item = items[idx]!;
    if (!item.g) {
      prev = null;
      continue;
    }
    const g = item.g;
    const bounce = Math.sin(idx * 1.1) * 0.015 * scale;
    const ox = cxOff + item.x * scale;
    const oy = cyOff - (g.yOff || 0) * scale - bounce;
    const zPhase = idx * 0.9;
    const to3d = (pxN: number, pyN: number, sw: number, tU: number): V3 => {
      const gravSwell = pyN < -0.22 ? 1 + Math.min(0.14, (-pyN - 0.22) * 0.18) : 1;
      return [
        ox + pxN * scale + skew * (pyN * scale),
        oy - pyN * scale,
        Math.sin(tU * Math.PI + zPhase * 0.7) * zAmp + (-pyN - 0.35) * zAmp * 0.55,
        baseR * sw * gravSwell,
      ];
    };
    if (prev && g.entry && p.melt > 0.06) {
      const ex = to3d(g.entry[0], g.entry[1], g.entry[2] * 0.65, 0);
      const dx = ex[0] - prev[0];
      if (dx >= -0.05 && dx <= 0.65) {
        const mx = (prev[0] + ex[0]) * 0.5;
        const my = (prev[1] + ex[1]) * 0.5 - Math.min(0.08, Math.abs(dx) * 0.16 + 0.02);
        const mz = (prev[2] + ex[2]) * 0.5 - zAmp * 0.45;
        const mr = Math.min(prev[3], ex[3]) * (0.3 + p.melt * 0.18);
        segs.push({ a: [prev[0], prev[1], prev[2], prev[3] * 0.8], b: [mx, my, mz, mr], isNew: true });
        segs.push({ a: [mx, my, mz, mr], b: [ex[0], ex[1], ex[2], ex[3] * 0.8], isNew: false });
      }
    }
    if (g.strokes) {
      for (const st of g.strokes) {
        const pts = sampleSpline(st, 5);
        const n = Math.max(1, pts.length - 1);
        for (let i = 0; i < n; i += 1) {
          const a = to3d(pts[i]![0], pts[i]![1], pts[i]![2], i / n);
          const b = to3d(pts[i + 1]![0], pts[i + 1]![1], pts[i + 1]![2], (i + 1) / n);
          segs.push({ a, b, isNew: i === 0 });
        }
      }
    }
    if (g.dots) {
      for (const dot of g.dots) {
        const a = to3d(dot[0], dot[1], (dot[2] * 1.15) / 0.088 * 0.9, 0.5);
        a[2] += zAmp * 0.25;
        segs.push({ a, b: [a[0], a[1] + 0.001, a[2], a[3]], isNew: true });
      }
    }
    prev = g.exit ? to3d(g.exit[0], g.exit[1], g.exit[2] * 0.65, 1) : null;
    if (segs.length >= MAX_SEGS) break;
  }

  const count = Math.min(MAX_SEGS, segs.length);
  const data = glState.bufData;
  data.fill(0);
  let minX = 9;
  let minY = 9;
  let minZ = 9;
  let maxX = -9;
  let maxY = -9;
  let maxZ = -9;
  for (let i = 0; i < count; i += 1) {
    const s = segs[i]!;
    const pad = Math.max(s.a[3], s.b[3]);
    minX = Math.min(minX, s.a[0] - pad, s.b[0] - pad);
    maxX = Math.max(maxX, s.a[0] + pad, s.b[0] + pad);
    minY = Math.min(minY, s.a[1] - pad, s.b[1] - pad);
    maxY = Math.max(maxY, s.a[1] + pad, s.b[1] + pad);
    minZ = Math.min(minZ, s.a[2] - pad, s.b[2] - pad);
    maxZ = Math.max(maxZ, s.a[2] + pad, s.b[2] + pad);
    const o0 = i * 4;
    const o1 = (1 * MAX_SEGS + i) * 4;
    const o2 = (2 * MAX_SEGS + i) * 4;
    const o3 = (3 * MAX_SEGS + i) * 4;
    pack16(s.a[0], POS_MIN, POS_MAX, data, o0);
    pack16(s.a[1], POS_MIN, POS_MAX, data, o0 + 2);
    pack16(s.a[2], Z_MIN, Z_MAX, data, o1);
    pack16(s.a[3], R_MIN, R_MAX, data, o1 + 2);
    pack16(s.b[0], POS_MIN, POS_MAX, data, o2);
    pack16(s.b[1], POS_MIN, POS_MAX, data, o2 + 2);
    pack16(s.b[2], Z_MIN, Z_MAX, data, o3);
    packRB(s.b[3], s.isNew, data, o3 + 2);
  }
  const kPad = 0.04 + p.melt * 0.08;
  glState.segCount = count;
  glState.boxMin = [minX - kPad, minY - kPad, minZ - kPad];
  glState.boxMax = [maxX + kPad, maxY + kPad, maxZ + kPad];
  glState.floorY = Math.min(-0.62, minY - 0.34);
  if (glState.supported && glState.gl && glState.dataTex) {
    const gl = glState.gl;
    gl.bindTexture(gl.TEXTURE_2D, glState.dataTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MAX_SEGS, 4, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }
}

function renderWebGL(w: number, h: number, time: number, px: number, py: number, beatPulse: number, p: ChromeParams, text: string): boolean {
  initWebGL();
  if (!glState.supported || !glState.gl || !glState.canvas || !glState.prog) return false;
  packCapsulesForText(text, p);
  const gl = glState.gl;
  const canvas = glState.canvas;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(glState.prog);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, glState.dataTex);
  const yaw = px * 0.38;
  const pitch = clampNum(py * 0.24, -0.85, 0.85);
  const smoothK = 0.036 + p.melt * 0.1;
  const u = glState.u;
  gl.uniform2f(u.uRes ?? null, w, h);
  gl.uniform1i(u.uSegCount ?? null, glState.segCount);
  gl.uniform3fv(u.uBoxMin ?? null, glState.boxMin);
  gl.uniform3fv(u.uBoxMax ?? null, glState.boxMax);
  gl.uniform1f(u.uFloorY ?? null, glState.floorY);
  gl.uniform1f(u.uSmoothK ?? null, smoothK);
  gl.uniform1f(u.uContrast ?? null, p.contrast);
  gl.uniform1f(u.uLightWrap ?? null, p.lightWrap);
  gl.uniform1f(u.uYaw ?? null, yaw);
  gl.uniform1f(u.uPitch ?? null, pitch);
  gl.uniform1f(u.uTime ?? null, time);
  gl.uniform1f(u.uInvert ?? null, p.invert ? 1 : 0);
  gl.uniform1f(u.uShowBase ?? null, p.layerBase ? 1 : 0);
  gl.uniform1f(u.uShowShadow ?? null, p.layerShadow ? 1 : 0);
  gl.uniform1f(u.uShowHero ?? null, p.layerHero ? 1 : 0);
  gl.uniform1f(u.uShowSpec ?? null, p.layerSpec ? 1 : 0);
  gl.uniform1f(u.uBeat ?? null, beatPulse);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.flush();
  return true;
}

/* ------------------------------------------------------------------ */
/* Canvas2D stage composition                                          */
/* ------------------------------------------------------------------ */

function drawCheckerboard(targetCtx: CanvasRenderingContext2D, w: number, h: number): void {
  const sz = Math.max(14, Math.round(w / 28));
  targetCtx.fillStyle = '#26282c';
  targetCtx.fillRect(0, 0, w, h);
  targetCtx.fillStyle = '#35383e';
  for (let y = 0; y < h; y += sz) {
    for (let x = (Math.floor(y / sz) % 2) * sz; x < w; x += sz * 2) {
      targetCtx.fillRect(x, y, sz, sz);
    }
  }
}

function drawStudioBase(targetCtx: CanvasRenderingContext2D, w: number, h: number, invert: boolean): void {
  if (invert) {
    const g = targetCtx.createRadialGradient(w * 0.5, h * 0.44, w * 0.05, w * 0.5, h * 0.5, w * 0.72);
    g.addColorStop(0, '#23252a');
    g.addColorStop(0.65, '#15161a');
    g.addColorStop(1, '#0b0c0e');
    targetCtx.fillStyle = g;
    targetCtx.fillRect(0, 0, w, h);
    return;
  }
  // Procedural light studio cyclorama matching the source backdrop plate.
  const g = targetCtx.createRadialGradient(w * 0.5, h * 0.42, w * 0.04, w * 0.5, h * 0.52, w * 0.78);
  g.addColorStop(0, '#e8e9ea');
  g.addColorStop(0.45, '#c9cacc');
  g.addColorStop(0.8, '#9a9b9d');
  g.addColorStop(1, '#76787a');
  targetCtx.fillStyle = g;
  targetCtx.fillRect(0, 0, w, h);
  const floor = targetCtx.createLinearGradient(0, h * 0.62, 0, h);
  floor.addColorStop(0, 'rgba(255,255,255,0)');
  floor.addColorStop(1, 'rgba(90,91,93,0.35)');
  targetCtx.fillStyle = floor;
  targetCtx.fillRect(0, h * 0.62, w, h * 0.38);
}

function drawDynamicShadow(
  targetCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  px: number,
  py: number,
  beatScale: number,
  bounds: Field['bounds'],
  invert: boolean,
): void {
  const b = bounds;
  const cx = (b.cx - px * 0.018) * w;
  const cy = clampNum(b.cy + b.h * 0.56 + 0.14 - py * 0.01, 0.76, 0.89) * h;
  const rx = clampNum(b.w * w * 0.52 * beatScale, w * 0.18, w * 0.45);
  const ry = clampNum(h * 0.032, h * 0.022, h * 0.042);
  targetCtx.save();
  targetCtx.translate(cx, cy);
  targetCtx.scale(1, ry / rx);
  const g = targetCtx.createRadialGradient(0, 0, rx * 0.04, 0, 0, rx);
  if (invert) {
    g.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
    g.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    g.addColorStop(0, 'rgba(18, 20, 24, 0.28)');
    g.addColorStop(0.45, 'rgba(18, 20, 24, 0.15)');
    g.addColorStop(0.78, 'rgba(18, 20, 24, 0.05)');
    g.addColorStop(1, 'rgba(18, 20, 24, 0)');
  }
  targetCtx.fillStyle = g;
  targetCtx.beginPath();
  targetCtx.arc(0, 0, rx, 0, Math.PI * 2);
  targetCtx.fill();
  targetCtx.restore();
}

let extSliceCanvas: HTMLCanvasElement | null = null;

function draw3DExtrusion(
  targetCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  px: number,
  py: number,
  field: Field,
  p: ChromeParams,
): void {
  if (p.depth3d <= 0.02) return;
  const isSheet = p.mode === 'sheet';
  const dScale = p.depth3d * (isSheet ? 0.55 : 1);
  const slices = Math.max(3, Math.round(14 * dScale));
  const exDx = -px * w * 0.024 * dScale;
  const exDy = (w * 0.015 - py * h * 0.018) * dScale;
  if (!extSliceCanvas) extSliceCanvas = surface(field.W, field.H);
  if (extSliceCanvas.width !== field.W || extSliceCanvas.height !== field.H) {
    extSliceCanvas.width = field.W;
    extSliceCanvas.height = field.H;
  }
  const sCtx = extSliceCanvas.getContext('2d');
  if (!sCtx) return;
  for (let k = slices; k >= 1; k -= 1) {
    const t = k / slices;
    const sx = exDx * t;
    const sy = exDy * t;
    const sideVal = Math.round(clampNum(14 + (1 - t) * 48 + Math.exp(-(((t - 0.35) / 0.14) ** 2)) * 88, 10, 220));
    sCtx.globalCompositeOperation = 'source-over';
    sCtx.clearRect(0, 0, field.W, field.H);
    sCtx.drawImage(field.extMaskCanvas, 0, 0);
    sCtx.globalCompositeOperation = 'source-in';
    sCtx.fillStyle = `rgb(${sideVal},${sideVal},${sideVal})`;
    sCtx.fillRect(0, 0, field.W, field.H);
    targetCtx.drawImage(extSliceCanvas, -w * 0.5 + sx, -h * 0.5 + sy, w, h);
  }
}

export const LIQUID_CHROME_3D_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'liquid-chrome-3d',
  name: 'Liquid Chrome 3D',
  description:
    'Molten mercury lettering raymarched in real 3D from the bespoke Chrome Script spline alphabet, with inflate, melt, contrast, machined depth and a blendable studio HDRI — plus the A–Z specimen sheet and cohesive font presets.',
  category: 'Typography',
  previewCycle: 6,
  fontStack: '"Playfair Display", "Nunito", sans-serif',
  controls: [
    {
      key: 'mode', label: 'Mode', type: 'select', default: 'live', group: 'Engine',
      options: [
        { value: 'live', label: 'Live Type' },
        { value: 'sheet', label: 'A–Z Sheet' },
      ],
    },
    {
      key: 'fontPreset', label: 'Font preset', type: 'select', default: 'chrome_script', group: 'Engine',
      options: [
        { value: 'chrome_script', label: 'Chrome Script (A–Z)' },
        { value: 'script', label: 'Flowing Script' },
        { value: 'editorial', label: 'Editorial Italic' },
        { value: 'bubble', label: 'Rounded Bold' },
        { value: 'display', label: 'Heavy Display' },
      ],
    },
    {
      key: 'sheetSet', label: 'Sheet set', type: 'select', default: 'upper', group: 'Engine',
      options: [
        { value: 'upper', label: 'Uppercase A–Z' },
        { value: 'lower', label: 'Lowercase a–z' },
        { value: 'nums', label: 'Numbers & marks' },
      ],
    },
    { key: 'inflate', label: 'Inflate', type: 'slider', min: 0.55, max: 1.6, step: 0.05, default: 1, group: 'Mercury' },
    { key: 'melt', label: 'Melt / ligature', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.56, group: 'Mercury' },
    { key: 'contrast', label: 'Contrast', type: 'slider', min: 0.7, max: 1.45, step: 0.05, default: 1.05, group: 'Mercury' },
    { key: 'depth3d', label: '3D depth', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, group: 'Mercury' },
    { key: 'lightWrap', label: 'Light wrap', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.32, group: 'Mercury' },
    { key: 'beat', label: 'Audio beat', type: 'switch', default: false, group: 'Motion' },
    { key: 'invert', label: 'Studio invert', type: 'switch', default: false, group: 'Stage' },
    { key: 'layerBase', label: 'Base plate', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerShadow', label: 'Shadow / back', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerHero', label: 'Hero type', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerSpec', label: 'Specular / front', type: 'switch', default: true, group: 'Layers' },
  ],
  defaultConfig: {
    mode: 'live',
    fontPreset: 'chrome_script',
    sheetSet: 'upper',
    inflate: 1,
    melt: 0.56,
    contrast: 1.05,
    depth3d: 1,
    lightWrap: 0.32,
    beat: false,
    invert: false,
    layerBase: true,
    layerShadow: true,
    layerHero: true,
    layerSpec: true,
  },
  draw(frame) {
    const { ctx, width: w, height: h } = frame;
    const p: ChromeParams = {
      mode: readString(frame.config, 'mode', 'live') === 'sheet' ? 'sheet' : 'live',
      sheetSet: readString(frame.config, 'sheetSet', 'upper'),
      fontPreset: readString(frame.config, 'fontPreset', 'chrome_script'),
      inflate: clampNum(readNumber(frame.config, 'inflate', 1), 0.55, 1.6),
      melt: clampNum(readNumber(frame.config, 'melt', 0.56), 0, 1),
      contrast: clampNum(readNumber(frame.config, 'contrast', 1.05), 0.7, 1.45),
      depth3d: clampNum(readNumber(frame.config, 'depth3d', 1), 0, 2),
      lightWrap: clampNum(readNumber(frame.config, 'lightWrap', 0.32), 0, 1),
      invert: readBoolean(frame.config, 'invert', false),
      beat: readBoolean(frame.config, 'beat', false),
      layerBase: readBoolean(frame.config, 'layerBase', true),
      layerShadow: readBoolean(frame.config, 'layerShadow', true),
      layerHero: readBoolean(frame.config, 'layerHero', true),
      layerSpec: readBoolean(frame.config, 'layerSpec', true),
    };
    const text = (frame.line.text || '').trim();
    const time = frame.reduceMotion ? 0 : frame.time;
    const beatPulse =
      p.beat && !frame.reduceMotion ? clampNum(frame.audio.beat * 0.8 + frame.audio.bass * 0.35, 0, 1) : 0;
    const scaleBoost = 1 + beatPulse * 0.032;
    // Deterministic gentle parallax in place of the studio pointer orbit.
    const px = frame.reduceMotion ? 0 : Math.sin(time * 0.55) * 0.45;
    const py = frame.reduceMotion ? 0 : Math.cos(time * 0.42) * 0.32;

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    if (p.layerBase) drawStudioBase(ctx, w, h, p.invert);
    else drawCheckerboard(ctx, w, h);

    const clean = text.slice(0, 32);
    const singleLine = wrapLines(clean, 11).length <= 1 && clean.length <= 14;
    const useGL = p.mode === 'live' && p.fontPreset === 'chrome_script' && singleLine && !!clean;
    if (useGL && renderWebGL(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), time, px, py, beatPulse, p, clean)) {
      if (glState.canvas) ctx.drawImage(glState.canvas, 0, 0, w, h);
      ctx.restore();
      return;
    }

    const floatY = p.mode === 'sheet' || frame.reduceMotion ? 0 : Math.sin(time * 1.15) * h * 0.006;
    const field = buildHeightField(clean || 'Visual', p);
    shadeChromeBuffer(field, px, py, p);

    if (p.layerShadow && p.mode !== 'sheet') {
      drawDynamicShadow(ctx, w, h, px, py, scaleBoost, field.bounds, p.invert);
    }

    if (p.mode === 'sheet' && field.hitBoxes.length) {
      ctx.save();
      ctx.font = `600 ${Math.max(10, Math.round(w * 0.018))}px -apple-system, sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = p.invert ? 'rgba(255,255,255,0.22)' : 'rgba(20,21,24,0.22)';
      for (const box of field.hitBoxes) {
        ctx.fillText(box.ch, (box.x + box.w * 0.92) * w, (box.y + box.h * 0.96) * h);
      }
      ctx.restore();
    }

    if (p.layerHero) {
      ctx.save();
      const ox = p.mode === 'sheet' ? px * w * 0.006 : px * w * 0.02;
      const oy = p.mode === 'sheet' ? py * h * 0.006 : py * h * 0.016 + floatY;
      ctx.translate(w * 0.5 + ox, h * 0.5 + oy);
      ctx.scale(scaleBoost, scaleBoost);
      if (p.mode === 'live') {
        const skewY = -px * 0.018 * Math.min(1.5, p.depth3d);
        const scaleX = 1 - Math.abs(px) * 0.032 * Math.min(1.5, p.depth3d);
        const scaleY = 1 - Math.abs(py) * 0.022 * Math.min(1.5, p.depth3d);
        ctx.transform(scaleX, skewY, 0, scaleY, 0, 0);
      }
      draw3DExtrusion(ctx, w, h, px, py, field, p);
      ctx.drawImage(field.chromeCanvas, -w * 0.5, -h * 0.5, w, h);
      ctx.restore();
    }

    if (p.layerSpec) {
      ctx.save();
      const ox = p.mode === 'sheet' ? px * w * 0.008 : px * w * 0.026;
      const oy = p.mode === 'sheet' ? py * h * 0.008 : py * h * 0.02 + floatY;
      ctx.translate(w * 0.5 + ox, h * 0.5 + oy);
      ctx.scale(scaleBoost, scaleBoost);
      const specPulse = 0.55 + 0.25 * Math.sin(time * 1.8) + beatPulse * 0.4;
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(1, specPulse);
      ctx.drawImage(field.specCanvas, -w * 0.5, -h * 0.5, w, h);
      ctx.restore();
    }

    if (p.layerBase && p.layerHero) {
      ctx.save();
      const sweepPos = ((time * 0.14) % 1.9) - 0.45;
      const sg = ctx.createLinearGradient(w * (sweepPos - 0.25), 0, w * (sweepPos + 0.25), h);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, p.invert ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.06)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    ctx.restore();
  },
};
