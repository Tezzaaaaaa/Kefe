/**
 * Shared drawing helpers for the Y2K emblem studio conversions.
 * Ports the procedural helpers from the supplied
 * "Kefe — Y2K Lyric Logo Studio (26 Emblems + FX)" canvas studio so each
 * emblem keeps its original geometry, shading and motion character.
 * Everything here is a pure function of (ctx, time, audio) — no clocks.
 */
export type C = CanvasRenderingContext2D;

export function resolveFont(weight: string, style: string, px: number, family: string): string {
  return `${style ? style + ' ' : ''}${weight} ${Math.max(1, px).toFixed(1)}px ${family}`;
}

export function fitFontSize(g: C, text: string, maxWidth: number, weight: string, style: string, family: string, maxPx: number, minPx: number): number {
  let size = maxPx;
  g.font = resolveFont(weight, style, size, family);
  const m = g.measureText(text).width;
  if (m > maxWidth && m > 0) size = Math.max(minPx, size * (maxWidth / m));
  return size;
}

export function clamp(v: number, a: number, b: number): number { return Math.max(a, Math.min(b, v)); }
export function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }

/* ------------------------------------------------------------------ offscreen */

export interface Off { canvas: HTMLCanvasElement; ctx: C; }

export function makeOffscreen(w: number, h: number): Off | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w));
    canvas.height = Math.max(1, Math.round(h));
    const ctx = canvas.getContext('2d') as C | null;
    if (!ctx) return null;
    return { canvas, ctx: ctx as C };
  } catch { return null; }
}

const cache = new Map<string, HTMLCanvasElement>();

/* ------------------------------------------------------------------ shapes */

export function drawSparkle4(g: C, x: number, y: number, r: number, rot: number, fill: string | null, stroke: string | null, strokeW: number): void {
  g.save(); g.translate(x, y); g.rotate(rot); g.beginPath();
  const inner = r * 0.23;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4; const rad = i % 2 === 0 ? r : inner;
    if (i === 0) g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  g.closePath(); g.lineJoin = 'round';
  if (stroke && strokeW > 0) { g.strokeStyle = stroke; g.lineWidth = strokeW; g.stroke(); }
  if (fill) { g.fillStyle = fill; g.fill(); }
  g.restore();
}

export function drawConcaveStar4(g: C, x: number, y: number, r: number, rot: number, fill: string | null, stroke: string | null, strokeW: number, pinch = 0.14): void {
  g.save(); g.translate(x, y); g.rotate(rot);
  const p = r * pinch;
  g.beginPath();
  g.moveTo(0, -r); g.quadraticCurveTo(p, -p, r, 0); g.quadraticCurveTo(p, p, 0, r);
  g.quadraticCurveTo(-p, p, -r, 0); g.quadraticCurveTo(-p, -p, 0, -r);
  g.closePath(); g.lineJoin = 'round'; g.lineCap = 'round';
  if (stroke && strokeW > 0) { g.strokeStyle = stroke; g.lineWidth = strokeW; g.stroke(); }
  if (fill) { g.fillStyle = fill; g.fill(); }
  g.restore();
}

export function drawStar5Path(g: C, cx: number, cy: number, outerR: number, innerR: number, cornerR: number, rot: number): void {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const prev = pts[(i + 9) % 10]!; const curr = pts[i]!; const next = pts[(i + 1) % 10]!;
    const v1x = prev.x - curr.x; const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x; const v2y = next.y - curr.y;
    const l1 = Math.hypot(v1x, v1y) || 1; const l2 = Math.hypot(v2x, v2y) || 1;
    const cr = Math.min(cornerR, l1 * 0.42, l2 * 0.42);
    if (i === 0) g.moveTo(curr.x + (v1x / l1) * cr, curr.y + (v1y / l1) * cr);
    else g.lineTo(curr.x + (v1x / l1) * cr, curr.y + (v1y / l1) * cr);
    g.quadraticCurveTo(curr.x, curr.y, curr.x + (v2x / l2) * cr, curr.y + (v2y / l2) * cr);
  }
  g.closePath();
}

export function drawRoundRectPath(g: C, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + rr, y); g.lineTo(x + w - rr, y); g.quadraticCurveTo(x + w, y, x + w, y + rr);
  g.lineTo(x + w, y + h - rr); g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  g.lineTo(x + rr, y + h); g.quadraticCurveTo(x, y + h, x, y + h - rr);
  g.lineTo(x, y + rr); g.quadraticCurveTo(x, y, x + rr, y); g.closePath();
}

export function drawMiniHeart(g: C, x: number, y: number, s: number, color: string): void {
  g.save(); g.translate(x, y); g.beginPath();
  g.moveTo(0, s * 0.35);
  g.bezierCurveTo(-s * 0.9, -s * 0.35, -s * 0.5, -s * 0.95, 0, -s * 0.38);
  g.bezierCurveTo(s * 0.5, -s * 0.95, s * 0.9, -s * 0.35, 0, s * 0.35);
  g.closePath(); g.fillStyle = color; g.fill(); g.restore();
}

export function drawTaperedArc(g: C, rx: number, ry: number, aStart: number, aEnd: number, maxThick: number, steps: number, fill: string, stroke: string | null, strokeW: number): void {
  const outer: Array<{ x: number; y: number }> = []; const inner: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps; const a = aStart + (aEnd - aStart) * f;
    const taper = Math.pow(Math.sin(f * Math.PI), 0.76);
    const nx = Math.cos(a) / rx; const ny = Math.sin(a) / ry;
    const nl = Math.hypot(nx, ny) || 1;
    const off = taper * maxThick * 0.5;
    const bx = Math.cos(a) * rx; const by = Math.sin(a) * ry;
    outer.push({ x: bx + (nx / nl) * off, y: by + (ny / nl) * off });
    inner.push({ x: bx - (nx / nl) * off, y: by - (ny / nl) * off });
  }
  g.beginPath();
  g.moveTo(outer[0]!.x, outer[0]!.y);
  for (let i = 1; i < outer.length; i++) g.lineTo(outer[i]!.x, outer[i]!.y);
  for (let i = inner.length - 1; i >= 0; i--) g.lineTo(inner[i]!.x, inner[i]!.y);
  g.closePath(); g.lineJoin = 'round'; g.lineCap = 'round';
  if (stroke && strokeW > 0) { g.strokeStyle = stroke; g.lineWidth = strokeW; g.stroke(); }
  g.fillStyle = fill; g.fill();
}

export function drawWireSphere(g: C, cx: number, cy: number, radius: number, spin: number, tiltX: number, ink: string, sticker: string, lineW: number, latList: number[], lonCount: number, stickerWrap: boolean): void {
  g.save(); g.translate(cx, cy);
  if (stickerWrap) {
    g.beginPath(); g.arc(0, 0, radius + lineW * 2.8, 0, Math.PI * 2); g.fillStyle = ink; g.fill();
    g.beginPath(); g.arc(0, 0, radius + lineW * 1.4, 0, Math.PI * 2); g.fillStyle = sticker; g.fill();
  }
  g.beginPath(); g.arc(0, 0, radius, 0, Math.PI * 2); g.fillStyle = sticker; g.fill();
  g.strokeStyle = ink; g.lineWidth = lineW * 1.75; g.stroke();
  g.save(); g.beginPath(); g.arc(0, 0, radius, 0, Math.PI * 2); g.clip();
  const cosT = Math.cos(tiltX); const sinT = Math.sin(tiltX);
  g.strokeStyle = ink; g.lineWidth = lineW; g.lineCap = 'round';
  for (const lat of latList) {
    const phi = lat * Math.PI * 0.5;
    const rLat = Math.cos(phi) * radius; const yLat = Math.sin(phi) * radius;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const th = (i / 40) * Math.PI * 2;
      const x3 = rLat * Math.cos(th); const z3 = rLat * Math.sin(th);
      const y2 = yLat * cosT - z3 * sinT;
      if (i === 0) g.moveTo(x3, y2); else g.lineTo(x3, y2);
    }
    g.stroke();
  }
  for (let m = 0; m < lonCount; m++) {
    const lon = spin + (m * Math.PI) / lonCount;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const phi = -Math.PI / 2 + (i / 40) * Math.PI;
      const x3 = radius * Math.cos(phi) * Math.cos(lon);
      const y3 = radius * Math.sin(phi);
      const z3 = radius * Math.cos(phi) * Math.sin(lon);
      const y2 = y3 * cosT - z3 * sinT;
      if (i === 0) g.moveTo(x3, y2); else g.lineTo(x3, y2);
    }
    g.stroke();
  }
  g.restore(); g.restore();
}

/* ------------------------------------------------------------------ text layers */

export interface UnitedItem {
  text: string; font: string; x?: number; y?: number; skew?: number;
  sx?: number; sy?: number; track?: number; align?: CanvasTextAlign; baseline?: CanvasTextBaseline;
}

/** Centred tracked text at (cx, cy); fill and/or stroke. Mirrors the studio helper. */
export function drawTrackedLocal(g: C, text: string, cx: number, cy: number, trackingPx: number, fill: string | null, stroke: string | null, strokeW: number): void {
  const glyphs = Array.from(text);
  let width = 0;
  for (const ch of glyphs) width += g.measureText(ch).width + trackingPx;
  if (glyphs.length) width -= trackingPx;
  let cursor = cx - width / 2;
  const prevAlign = g.textAlign; const prevBase = g.textBaseline;
  g.textAlign = 'left'; g.textBaseline = 'middle';
  if (stroke && strokeW > 0) { g.strokeStyle = stroke; g.lineWidth = strokeW; g.lineJoin = 'round'; }
  if (fill) g.fillStyle = fill;
  for (const ch of glyphs) {
    if (stroke && strokeW > 0) g.strokeText(ch, cursor, cy);
    if (fill) g.fillText(ch, cursor, cy);
    cursor += g.measureText(ch).width + trackingPx;
  }
  g.textAlign = prevAlign; g.textBaseline = prevBase;
}

export function drawUnitedLayerText(g: C, items: UnitedItem[], strokeCol: string | null, strokeW: number, fillCol: string | null, dx = 0, dy = 0): void {
  g.save(); g.translate(dx, dy); g.lineJoin = 'round'; g.lineCap = 'round'; g.miterLimit = 2;
  const pass = (mode: 'stroke' | 'fill') => {
    for (const it of items) {
      if (!it.text) continue;
      g.save(); g.translate(it.x || 0, it.y || 0);
      if (it.skew) g.transform(1, 0, it.skew, 1, 0, 0);
      if (it.sx || it.sy) g.scale(it.sx || 1, it.sy || 1);
      g.font = it.font; g.textAlign = it.align || 'center'; g.textBaseline = it.baseline || 'middle';
      if (it.track) {
        if (mode === 'stroke') drawTrackedLocal(g, it.text, 0, 0, it.track, null, strokeCol, strokeW);
        else if (fillCol) drawTrackedLocal(g, it.text, 0, 0, it.track, fillCol, null, 0);
      } else if (mode === 'stroke') {
        if (strokeCol) { g.strokeStyle = strokeCol; g.lineWidth = strokeW; g.strokeText(it.text, 0, 0); }
      } else if (fillCol) { g.fillStyle = fillCol; g.fillText(it.text, 0, 0); }
      g.restore();
    }
  };
  if (strokeCol && strokeW > 0) pass('stroke');
  if (fillCol) pass('fill');
  g.restore();
}

export function drawSteppedExtrusion(g: C, items: UnitedItem[], color: string, strokeW: number, steps: number, stepX: number, stepY: number): void {
  for (let s = steps; s >= 1; s--) drawUnitedLayerText(g, items, color, strokeW, color, s * stepX, s * stepY);
}

/** Sticker text: outer kiss-cut stroke, inner ink stroke, face fill. */
export function drawStickerText(g: C, text: string, x: number, y: number, fontStr: string, fill: string, ink: string, sticker: string, outerW: number, innerW: number, useSticker: boolean): void {
  g.save(); g.font = fontStr; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'round';
  if (useSticker && outerW > 0) { g.strokeStyle = sticker; g.lineWidth = outerW; g.strokeText(text, x, y); }
  if (innerW > 0) { g.strokeStyle = ink; g.lineWidth = innerW; g.strokeText(text, x, y); }
  g.fillStyle = fill; g.fillText(text, x, y);
  g.restore();
}

/* ------------------------------------------------------------------ cloud + riso grain */

function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}
function noise2(x: number, y: number): number {
  const ix = Math.floor(x); const iy = Math.floor(y);
  const fx = x - ix; const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const a = hash2(ix, iy); const b = hash2(ix + 1, iy); const c = hash2(ix, iy + 1); const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uyField(fy) + (a - b - c + d) * ux * uyField(fy);
}
function uyField(fy: number): number { return fy * fy * (3 - 2 * fy); }
function fbm(x: number, y: number): number {
  let val = 0; let amp = 0.5; let freq = 1;
  for (let i = 0; i < 4; i++) { val += amp * noise2(x * freq, y * freq); freq *= 2.02; amp *= 0.5; }
  return val;
}

const cloudCache = new Map<string, HTMLCanvasElement>();

export function getCloudCanvas(w: number, h: number): HTMLCanvasElement | null {
  const key = `${Math.round(w / 16)}x${Math.round(h / 16)}`;
  const hit = cloudCache.get(key);
  if (hit) return hit;
  const cw = Math.max(110, Math.min(240, Math.round(w / 3.6)));
  const ch = Math.max(110, Math.min(240, Math.round(h / 3.6)));
  const off = makeOffscreen(cw, ch);
  if (!off) return null;
  const { canvas, ctx: g } = off;
  let img: ImageData;
  try { img = g.createImageData(cw, ch); } catch { return null; }
  const d = img.data;
  const aspect = w / Math.max(1, h);
  for (let y = 0; y < ch; y++) {
    const v = y / ch;
    for (let x = 0; x < cw; x++) {
      const u = x / cw;
      const nx = u * 2.85 * Math.max(1, aspect * 0.85);
      const ny = v * 2.85 / Math.max(1, 0.85 / aspect);
      const wx = fbm(nx * 0.78 + 2.1, ny * 0.78 + 4.3);
      const wy = fbm(nx * 0.78 + 6.4, ny * 0.78 + 1.5);
      const cVal = fbm(nx + wx * 1.15, ny + wy * 0.92) * 0.68 + fbm(nx * 1.65 - wy * 0.55 + 3.7, ny * 1.65 + wx * 0.45) * 0.32;
      const s2m = clamp((cVal - 0.28) / 0.30, 0, 1);
      const m2c = clamp((cVal - 0.53) / 0.34, 0, 1);
      let r = lerp(127, 184, s2m); let gc = lerp(148, 184, s2m); let b = lerp(201, 224, s2m);
      const ca = Math.pow(m2c, 1.18);
      r = lerp(r, 237, ca * 0.88); gc = lerp(gc, 219, ca * 0.82); b = lerp(b, 232, ca * 0.84);
      const topBand = Math.pow(Math.max(0, 1 - v * 1.32), 1.35);
      const ul = Math.max(0, 1 - Math.hypot(u * 1.1, v * 1.35));
      const ur = Math.max(0, 1 - Math.hypot((1 - u) * 1.05, v * 1.25));
      const blush = Math.min(1, topBand * 0.42 + ul * 0.38 + ur * 0.52);
      r = lerp(r, 199, blush * 0.62); gc = lerp(gc, 142, blush * 0.55); b = lerp(b, 166, blush * 0.58);
      const bc = Math.pow(Math.max(0, v - 0.58) / 0.42, 1.4) * 0.28;
      r = lerp(r, 127, bc); gc = lerp(gc, 148, bc); b = lerp(b, 201, bc);
      const idx = (y * cw + x) * 4;
      d[idx] = clamp(Math.round(r), 0, 255); d[idx + 1] = clamp(Math.round(gc), 0, 255);
      d[idx + 2] = clamp(Math.round(b), 0, 255); d[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  if (cloudCache.size > 6) cloudCache.clear();
  cloudCache.set(key, canvas);
  return canvas;
}

let grainCanvas: HTMLCanvasElement | null = null;
let halftoneCanvas: HTMLCanvasElement | null = null;
const patternCache = new WeakMap<object, { grain: CanvasPattern | null; halftone: CanvasPattern | null }>();

function ensureGrainTextures(): void {
  if (grainCanvas && halftoneCanvas) return;
  const size = 192;
  const off = makeOffscreen(size, size);
  if (!off) return;
  const g = off.ctx;
  try {
    const img = g.createImageData(size, size); const d = img.data;
    let seed = 9187;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < d.length; i += 4) {
      const n = (rand() + rand() + rand()) / 3;
      const speck = rand() > 0.992 ? (rand() > 0.5 ? -44 : 36) : 0;
      const v = clamp(Math.round(n * 238 + speck), 0, 255);
      d[i] = clamp(v + 4, 0, 255); d[i + 1] = v; d[i + 2] = clamp(v + 7, 0, 255); d[i + 3] = 34;
    }
    g.putImageData(img, 0, 0);
  } catch { /* fall through */ }
  grainCanvas = off.canvas;
  const hoff = makeOffscreen(12, 12);
  if (hoff) {
    const hg = hoff.ctx;
    hg.fillStyle = 'rgba(28, 27, 34, 0.08)';
    hg.beginPath(); hg.arc(3, 3, 0.95, 0, Math.PI * 2); hg.fill();
    hg.beginPath(); hg.arc(9, 9, 0.85, 0, Math.PI * 2); hg.fill();
    halftoneCanvas = hoff.canvas;
  }
}

function patternsFor(target: C): { grain: CanvasPattern | null; halftone: CanvasPattern | null } {
  ensureGrainTextures();
  let entry = patternCache.get(target);
  if (!entry) {
    entry = {
      grain: grainCanvas ? target.createPattern(grainCanvas, 'repeat') : null,
      halftone: halftoneCanvas ? target.createPattern(halftoneCanvas, 'repeat') : null,
    };
    patternCache.set(target, entry);
  }
  return entry;
}

export type BackdropKind = 'cloud' | 'black' | 'paper';

export function applyRisographGrain(target: C, w: number, h: number, t: number, animated: boolean, backdrop: BackdropKind): void {
  const pats = patternsFor(target);
  if (pats.halftone && backdrop !== 'black') {
    target.save();
    target.globalAlpha = backdrop === 'cloud' ? 0.40 : 0.22;
    target.globalCompositeOperation = 'multiply';
    target.fillStyle = pats.halftone; target.fillRect(0, 0, w, h);
    target.restore();
  }
  if (pats.grain) {
    target.save();
    target.globalAlpha = backdrop === 'cloud' ? 0.66 : backdrop === 'black' ? 0.40 : 0.32;
    target.globalCompositeOperation = backdrop === 'black' ? 'screen' : 'overlay';
    const gx = animated ? Math.floor((t * 14) % 48) : 0;
    const gy = animated ? Math.floor((t * 11) % 48) : 0;
    target.translate(-gx, -gy);
    target.fillStyle = pats.grain; target.fillRect(0, 0, w + 64, h + 64);
    target.restore();
  }
}

export function drawBackdrop(target: C, w: number, h: number, t: number, backdrop: BackdropKind): void {
  if (backdrop === 'cloud') {
    const cloud = getCloudCanvas(w, h);
    if (cloud) {
      const dx = Math.sin(t * 0.12) * w * 0.02; const dy = Math.cos(t * 0.09) * h * 0.015;
      target.drawImage(cloud, -w * 0.04 + dx, -h * 0.04 + dy, w * 1.08, h * 1.08);
      return;
    }
    target.fillStyle = '#b8b8d8'; target.fillRect(0, 0, w, h);
  } else if (backdrop === 'black') {
    target.fillStyle = '#0e0e12'; target.fillRect(0, 0, w, h);
  } else {
    target.fillStyle = '#f4f3f6'; target.fillRect(0, 0, w, h);
  }
}

/* ------------------------------------------------------------------ chrome / holo / normal fields */

export function makeChromeGradient(target: C, hSpan: number, t: number, kick: number, invert: boolean): CanvasGradient {
  const grad = target.createLinearGradient(0, -hSpan, 0, hSpan);
  const shift = (Math.sin(t * 0.7) * 0.5 + kick * 0.3);
  const stops: Array<[number, string]> = invert
    ? [[0, '#3a3f4a'], [0.18, '#14161c'], [0.34, '#6a7284'], [0.48, '#22252e'], [0.52, '#8d97a8'], [0.72, '#2c3038'], [1, '#101216']]
    : [[0, '#e8f2ff'], [0.16, '#7d8aa0'], [0.32, '#f4f8ff'], [0.46, '#39404e'], [0.5 + shift * 0.02, '#dfe9f5'], [0.68, '#23272f'], [0.86, '#aebdd2'], [1, '#171a20']];
  for (const [o, c] of stops) grad.addColorStop(clamp(o, 0, 1), c);
  return grad;
}

export function updateHoloFoilTexture(t: number, kick: number, invert: boolean): HTMLCanvasElement | null {
  const key = `holo|${Math.round(t * 12)}|${invert ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const w = 160; const h = 80;
  const off = makeOffscreen(w, h);
  if (!off) return null;
  const g = off.ctx;
  let img: ImageData;
  try { img = g.createImageData(w, h); } catch { return null; }
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w; const v = y / h;
      const wave = 0.5 + 0.5 * Math.sin((u * 3.1 + v * 1.7 + t * 0.34) * Math.PI * 2);
      const rF = 0.5 + 0.5 * Math.sin((u * 2.0 - v * 2.6 + t * 0.21) * Math.PI * 2);
      const gF = 0.5 + 0.5 * Math.cos((u * 2.7 + v * 1.2 - t * 0.27) * Math.PI * 2);
      const bF = 0.5 + 0.5 * Math.sin((u * 1.3 + v * 3.3 + t * 0.31) * Math.PI * 2);
      const micro = 0.92 + 0.08 * Math.sin((x * 0.9 + y * 2.3 + t * 6) * Math.PI);
      let r = (140 + 115 * rF) * micro * (0.85 + wave * 0.3 + kick * 0.08);
      let gc = (150 + 105 * gF) * micro;
      let b = (170 + 85 * bF) * micro;
      if (invert) { r *= 0.55; gc *= 0.55; b *= 0.7; }
      const idx = (y * w + x) * 4;
      d[idx] = clamp(Math.round(r), 0, 255); d[idx + 1] = clamp(Math.round(gc), 0, 255); d[idx + 2] = clamp(Math.round(b), 0, 255); d[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  if (cache.size > 24) cache.clear();
  cache.set(key, off.canvas);
  return off.canvas;
}

export interface NormalField { w: number; h: number; height: Float32Array; }

function boxBlurAlpha(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(w * h); const out = new Float32Array(w * h);
  const r = Math.max(1, Math.round(radius));
  // horizontal
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * w + clamp(x, 0, w - 1)]!;
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / (2 * r + 1);
      const xa = clamp(x - r, 0, w - 1); const xb = clamp(x + r + 1, 0, w - 1);
      acc += src[y * w + xb]! - src[y * w + xa]!;
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[clamp(y, 0, h - 1) * w + x]!;
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / (2 * r + 1);
      const ya = clamp(y - r, 0, h - 1); const yb = clamp(y + r + 1, 0, h - 1);
      acc += tmp[yb * w + x]! - tmp[ya * w + x]!;
    }
  }
  return out;
}

export interface NormalFieldOpts { metaballChoke?: boolean; radii: number[]; weights: number[]; bumpScale: number; domePow: number; }

const fieldCache = new Map<string, NormalField>();

export function getCachedNormalField(key: string, mw: number, mh: number, drawMask: (g: C, w: number, h: number) => void, opts: NormalFieldOpts): NormalField | null {
  const hit = fieldCache.get(key);
  if (hit) return hit;
  const off = makeOffscreen(mw, mh);
  if (!off) return null;
  const { ctx: mg } = off;
  mg.clearRect(0, 0, mw, mh);
  drawMask(mg, mw, mh);
  let alpha: Float32Array;
  try {
    const data = mg.getImageData(0, 0, mw, mh).data;
    alpha = new Float32Array(mw * mh);
    for (let i = 0; i < mw * mh; i++) alpha[i] = data[i * 4 + 3]! / 255;
  } catch { return null; }
  if (opts.metaballChoke) {
    const blurred = boxBlurAlpha(alpha, mw, mh, 3);
    for (let i = 0; i < alpha.length; i++) {
      const blend = 0.42 + 0.16 * (i % mw) / mw; // y .42–.58 approx via x blend kept simple
      void blend;
      alpha[i] = clamp(alpha[i]! * 0.6 + blurred[i]! * 0.4, 0, 1);
    }
  }
  const height = new Float32Array(mw * mh);
  let wsum = 0;
  for (const wgt of opts.weights) wsum += wgt;
  for (let i = 0; i < opts.radii.length; i++) {
    const blurred = boxBlurAlpha(alpha, mw, mh, opts.radii[i]!);
    const wgt = (opts.weights[i] ?? 0) / (wsum || 1);
    for (let j = 0; j < height.length; j++) height[j] = height[j]! + blurred[j]! * wgt;
  }
  for (let j = 0; j < height.length; j++) height[j] = Math.pow(clamp(height[j]!, 0, 1), opts.domePow);
  const field: NormalField = { w: mw, h: mh, height };
  if (fieldCache.size > 12) fieldCache.clear();
  fieldCache.set(key, field);
  return field;
}

/** Acidic chrome shading: pewter bands, sharp horizon, cobalt/gold (or silver) rims. */
export function shadeAcidChromeField(field: NormalField, t: number, kick: number, chromaticRim: boolean, bumpScale = 14.5): HTMLCanvasElement | null {
  const { w, h, height } = field;
  const off = makeOffscreen(w, h);
  if (!off) return null;
  const g = off.ctx;
  let img: ImageData;
  try { img = g.createImageData(w, h); } catch { return null; }
  const d = img.data;
  const horizon = 0.52 + Math.sin(t * 0.9) * 0.03;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const hv = height[i]!;
      if (hv < 0.015) { d[i * 4 + 3] = 0; continue; }
      const hx0 = height[y * w + clamp(x - 1, 0, w - 1)]!;
      const hx1 = height[y * w + clamp(x + 1, 0, w - 1)]!;
      const hy0 = height[clamp(y - 1, 0, h - 1) * w + x]!;
      const hy1 = height[clamp(y + 1, 0, h - 1) * w + x]!;
      let nx = (hx0 - hx1) * bumpScale * 0.12;
      let ny = (hy0 - hy1) * bumpScale * 0.12;
      let nz = 1;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      // light from upper-left, animated sweep
      const lx = -0.45 + Math.sin(t * 0.8) * 0.15; const ly = -0.75; const lz = 0.85;
      const ll = Math.hypot(lx, ly, lz); const dl = (nx * lx + ny * ly + nz * lz) / ll;
      const hvx = -nx * 0.3; const hvy = -ny * 0.3; const hvz = nz;
      const hl = Math.hypot(hvx, hvy, hvz) || 1;
      const spec = Math.pow(Math.max(0, (hvx * lx / ll + hvy * ly / ll + hvz * lz / ll) / hl), 90);
      const fres = Math.pow(1 - Math.max(0, nz), 3);
      const v = y / h;
      // pewter band gradient with sharp horizon line
      let base: [number, number, number];
      if (v < horizon) {
        const f = v / horizon;
        base = [lerp(198, 110, f), lerp(206, 118, f), lerp(220, 132, f)];
      } else {
        const f = (v - horizon) / (1 - horizon);
        base = [lerp(70, 150, f), lerp(76, 156, f), lerp(92, 168, f)];
      }
      const shade = clamp(0.35 + dl * 0.75, 0, 1.4);
      let r = base[0] * shade; let gc = base[1] * shade; let b = base[2] * shade;
      if (chromaticRim) {
        const cobalt: [number, number, number] = [30, 155, 255];
        const gold: [number, number, number] = [255, 170, 40];
        const topMix = fres * clamp(1 - v * 1.6, 0, 1) * 1.1;
        const botMix = fres * clamp((v - 0.45) * 1.6, 0, 1) * 1.1;
        r = lerp(r, cobalt[0], topMix); gc = lerp(gc, cobalt[1], topMix); b = lerp(b, cobalt[2], topMix);
        r = lerp(r, gold[0], botMix); gc = lerp(gc, gold[1], botMix); b = lerp(b, gold[2], botMix);
      } else {
        r = lerp(r, 220, fres * 0.5); gc = lerp(gc, 228, fres * 0.5); b = lerp(b, 240, fres * 0.5);
      }
      r += spec * 255 * (0.7 + kick * 0.3); gc += spec * 255 * (0.7 + kick * 0.3); b += spec * 255 * (0.75 + kick * 0.3);
      const idx = i * 4;
      d[idx] = clamp(Math.round(r), 0, 255); d[idx + 1] = clamp(Math.round(gc), 0, 255); d[idx + 2] = clamp(Math.round(b), 0, 255);
      d[idx + 3] = clamp(Math.round(clamp(hv * 1.6, 0, 1) * 255), 0, 255);
    }
  }
  g.putImageData(img, 0, 0);
  return off.canvas;
}

/* ------------------------------------------------------------------ fisheye */

export function getFisheyeCanvas(text: string, subText: string, size: number, bend: number, invert: boolean, rollX: number, fontFamily: string): HTMLCanvasElement | null {
  const s = Math.max(150, Math.min(360, Math.round(size)));
  // Animated parameters are quantised into cache buckets: the caller feeds a
  // breathing bend and a rocking roll, and re-baking every frame would hitch.
  const bendQ = Math.round(clamp(bend, 0.7, 1.2) * 20);
  const bendV = bendQ / 20;
  const rollQ = Math.round((clamp(rollX, -1, 1) * 0.6) / 0.06);
  const rollV = rollQ * 0.06;
  const key = `fish2|${text}|${subText}|${s}|${bendQ}|${rollQ}|${invert ? 1 : 0}|${fontFamily}`;
  const hit = cache.get(key);
  if (hit) return hit;

  // Equirectangular sphere texture: lyric rows and sub-captions tile seamlessly
  // around the globe, with a latitude/longitude grid under the ink.
  const tw = Math.max(512, Math.round(s * 3));
  const th = Math.round(tw / 2);
  const src = makeOffscreen(tw, th);
  const dst = makeOffscreen(s, s);
  if (!src || !dst) return null;
  const base = invert ? '#101216' : '#eceaf1';
  const ink = invert ? '#f4f3f6' : '#16141c';
  const sg = src.ctx;
  sg.fillStyle = base;
  sg.fillRect(0, 0, tw, th);
  const poleShade = sg.createLinearGradient(0, 0, 0, th);
  poleShade.addColorStop(0, 'rgba(0,0,0,0.24)');
  poleShade.addColorStop(0.3, 'rgba(0,0,0,0)');
  poleShade.addColorStop(0.7, 'rgba(0,0,0,0)');
  poleShade.addColorStop(1, 'rgba(0,0,0,0.24)');
  sg.fillStyle = poleShade;
  sg.fillRect(0, 0, tw, th);
  sg.strokeStyle = invert ? 'rgba(244,243,246,0.10)' : 'rgba(22,20,28,0.10)';
  sg.lineWidth = Math.max(1, tw * 0.0016);
  sg.beginPath();
  for (let i = 0; i < 12; i += 1) {
    sg.moveTo((i * tw) / 12, 0);
    sg.lineTo((i * tw) / 12, th);
  }
  for (let i = 1; i < 6; i += 1) {
    sg.moveTo(0, (i * th) / 6);
    sg.lineTo(tw, (i * th) / 6);
  }
  sg.stroke();

  sg.textAlign = 'center';
  sg.textBaseline = 'middle';
  const upper = text.toUpperCase() || 'KEFE';
  const tileRow = (value: string, v: number, weight: string, maxPx: number, minPx: number, targetW: number, alpha: number, offsetFrac: number) => {
    const fsWanted = fitFontSize(sg, value, tw * targetW, weight, '', fontFamily, maxPx, minPx);
    sg.font = resolveFont(weight, '', fsWanted, fontFamily);
    const textW = Math.max(1, sg.measureText(value).width);
    const n = Math.max(2, Math.min(6, Math.round(tw / (textW * 1.22))));
    const spacing = tw / n;
    const fs = fitFontSize(sg, value, spacing * 0.94, weight, '', fontFamily, fsWanted, minPx * 0.7);
    sg.font = resolveFont(weight, '', fs, fontFamily);
    sg.globalAlpha = alpha;
    for (let k = 0; k < n; k += 1) {
      const cx = (k + offsetFrac) * spacing;
      // Drawn three times so a glyph crossing the seam wraps seamlessly.
      sg.fillText(value, cx - tw, v * th);
      sg.fillText(value, cx, v * th);
      sg.fillText(value, cx + tw, v * th);
    }
    sg.globalAlpha = 1;
  };
  sg.fillStyle = ink;
  tileRow(upper, 0.24, '900', th * 0.3, th * 0.07, 0.4, 0.92, 0);
  tileRow(upper, 0.5, '900', th * 0.36, th * 0.08, 0.44, 1, 0.5);
  tileRow(upper, 0.76, '900', th * 0.3, th * 0.07, 0.4, 0.92, 0.25);
  const sub = (subText || 'OPTIC').toUpperCase();
  tileRow(sub, 0.37, '700', th * 0.1, th * 0.035, 0.22, 0.75, 0.3);
  tileRow(sub, 0.63, '700', th * 0.1, th * 0.035, 0.22, 0.75, 0.8);

  let srcData: ImageData;
  let dstImg: ImageData;
  try {
    srcData = sg.getImageData(0, 0, tw, th);
    dstImg = dst.ctx.createImageData(s, s);
  } catch { return null; }
  const sd = srcData.data;
  const dd = dstImg.data;

  // Disc geometry for this size/bend: texture longitude/latitude per pixel
  // plus the fixed spherical shading (the roll only scrolls longitude, so a
  // re-bake after a roll step is a cheap resample of cached geometry).
  const geoKey = `${s}|${bendQ}`;
  let geo = fishGeometry.get(geoKey);
  if (!geo) {
    const count = s * s;
    const lon = new Float32Array(count);
    const row0 = new Int32Array(count);
    const rowF = new Float32Array(count);
    const shade = new Float32Array(count);
    const spec = new Float32Array(count);
    const rim = new Float32Array(count);
    const fade = new Float32Array(count);
    const thetaMax = (Math.PI / 2) * (0.85 + 0.25 * bendV);
    const tilt = -0.38;
    const cosTilt = Math.cos(tilt);
    const sinTilt = Math.sin(tilt);
    const lLen = Math.hypot(-0.52, -0.6, 0.62);
    const lx = -0.52 / lLen; const ly = -0.6 / lLen; const lz = 0.62 / lLen;
    const hLen = Math.hypot(-0.52 / lLen, -0.6 / lLen, 0.62 / lLen + 1);
    const hx = -0.52 / lLen / hLen; const hy = -0.6 / lLen / hLen; const hz = (0.62 / lLen + 1) / hLen;
    for (let y = 0; y < s; y += 1) {
      for (let x = 0; x < s; x += 1) {
        const i = y * s + x;
        const nx = ((x + 0.5) / s - 0.5) * 2;
        const ny = ((y + 0.5) / s - 0.5) * 2;
        const r = Math.hypot(nx, ny);
        if (r > 1) continue;
        const theta = r * thetaMax;
        const sinTheta = Math.sin(theta);
        const px = r > 1e-6 ? (sinTheta * nx) / r : 0;
        const py = r > 1e-6 ? (sinTheta * ny) / r : 0;
        const pz = Math.cos(theta);
        const y1 = py * cosTilt - pz * sinTilt;
        const z1 = py * sinTilt + pz * cosTilt;
        lon[i] = Math.atan2(px, z1);
        const lat = Math.asin(clamp(y1, -1, 1));
        const vPos = (0.5 - lat / Math.PI) * th - 0.5;
        const y0 = Math.max(0, Math.min(th - 2, Math.floor(vPos)));
        row0[i] = y0;
        rowF[i] = clamp(vPos - y0, 0, 1);
        const dot = px * lx + py * ly + pz * lz;
        shade[i] = 0.34 + 0.74 * clamp((dot + 0.35) / 1.35, 0, 1);
        const dotH = px * hx + py * hy + pz * hz;
        spec[i] = Math.pow(Math.max(dotH, 0), 44) * 0.9;
        rim[i] = Math.pow(1 - Math.abs(pz), 2.4) * 0.4;
        fade[i] = r > 0.985 ? clamp((1 - r) / 0.015, 0, 1) : 1;
      }
    }
    geo = { lon, row0, rowF, shade, spec, rim, fade };
    if (fishGeometry.size >= 4) {
      const oldest = fishGeometry.keys().next().value;
      if (oldest !== undefined) fishGeometry.delete(oldest);
    }
    fishGeometry.set(geoKey, geo);
  }

  const rimR = invert ? 120 : 205;
  const rimG = invert ? 170 : 216;
  const rimB = invert ? 255 : 232;
  const twoPi = Math.PI * 2;
  for (let i = 0; i < s * s; i += 1) {
    const fade = geo.fade[i]!;
    if (fade <= 0) continue;
    let u = (geo.lon[i]! + rollV) / twoPi + 0.5;
    u -= Math.floor(u);
    const uPos = u * tw - 0.5;
    const x0 = Math.floor(uPos);
    const fx = uPos - x0;
    const xa = ((x0 % tw) + tw) % tw;
    const xb = (xa + 1) % tw;
    const y0 = geo.row0[i]!;
    const fy = geo.rowF[i]!;
    const shade = geo.shade[i]!;
    const specAdd = geo.spec[i]! * 255;
    const rimAmt = geo.rim[i]!;
    const idx = i * 4;
    const topRow = y0 * tw;
    const botRow = (y0 + 1) * tw;
    for (let c = 0; c < 3; c += 1) {
      const v00 = sd[(topRow + xa) * 4 + c]!;
      const v10 = sd[(topRow + xb) * 4 + c]!;
      const v01 = sd[(botRow + xa) * 4 + c]!;
      const v11 = sd[(botRow + xb) * 4 + c]!;
      const tex = lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy);
      const rimC = c === 0 ? rimR : c === 1 ? rimG : rimB;
      dd[idx + c] = clamp(Math.round(tex * shade + specAdd + rimAmt * rimC), 0, 255);
    }
    dd[idx + 3] = Math.round(255 * fade);
  }
  dst.ctx.putImageData(dstImg, 0, 0);
  if (cache.size > 40) cache.clear();
  cache.set(key, dst.canvas);
  return dst.canvas;
}

const fishGeometry = new Map<string, {
  lon: Float32Array; row0: Int32Array; rowF: Float32Array;
  shade: Float32Array; spec: Float32Array; rim: Float32Array; fade: Float32Array;
}>();

export function ensureFxSize(boxW: number, boxH: number): { rw: number; rh: number } {
  const clampW = Math.max(1, Math.min(1400, boxW));
  const clampH = Math.max(1, Math.min(900, boxH));
  return { rw: clampW, rh: clampH };
}
