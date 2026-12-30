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
  const key = `fish|${text}|${subText}|${size}|${invert ? 1 : 0}|${fontFamily}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const s = Math.max(150, Math.min(360, Math.round(size)));
  const src = makeOffscreen(Math.round(s * 1.5), Math.round(s * 1.5));
  const dst = makeOffscreen(s, s);
  if (!src || !dst) return null;
  const sg = src.ctx;
  sg.fillStyle = invert ? '#0d0d10' : '#f4f3f6'; sg.fillRect(0, 0, src.canvas.width, src.canvas.height);
  sg.fillStyle = invert ? '#f4f3f6' : '#0d0d10';
  sg.textAlign = 'center'; sg.textBaseline = 'middle';
  const rows = 5;
  for (let i = 0; i < rows; i++) {
    const fs = fitFontSize(sg, text, src.canvas.width * 1.3, '900', '', fontFamily, s * 0.34, s * 0.08);
    sg.font = resolveFont('900', '', fs, fontFamily);
    sg.fillText(text.toUpperCase(), src.canvas.width / 2, src.canvas.height * (0.16 + i * 0.17) + rollX * 6);
  }
  sg.font = resolveFont('700', '', Math.max(9, s * 0.05), fontFamily);
  sg.fillText(subText.toUpperCase(), src.canvas.width / 2, src.canvas.height * 0.92);
  const dg = dst.ctx;
  let srcData: ImageData; let dstImg: ImageData;
  try {
    srcData = sg.getImageData(0, 0, src.canvas.width, src.canvas.height);
    dstImg = dg.createImageData(s, s);
  } catch { return dst.canvas; }
  const sd = srcData.data; const dd = dstImg.data;
  const sw = src.canvas.width; const sh = src.canvas.height;
  const strength = clamp(bend, 0.65, 1);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const nx = (x / s - 0.5) * 2; const ny = (y / s - 0.5) * 2;
      const r = Math.hypot(nx, ny);
      if (r > 1) { dd[(y * s + x) * 4 + 3] = 0; continue; }
      const theta = Math.asin(clamp(r * strength, 0, 1)) / Math.PI * 0.5 + r * (1 - strength) * 0.5;
      const scale = r > 0.0001 ? (theta / r) : 1;
      const sxp = clamp(((nx * scale) * 0.5 + 0.5) * sw, 0, sw - 1.001);
      const syp = clamp(((ny * scale) * 0.5 + 0.5) * sh, 0, sh - 1.001);
      const x0 = Math.floor(sxp); const y0 = Math.floor(syp);
      const fx = sxp - x0; const fy = syp - y0;
      const idx = (y * s + x) * 4;
      for (let c = 0; c < 4; c++) {
        const v00 = sd[(y0 * sw + x0) * 4 + c]!; const v10 = sd[(y0 * sw + x0 + 1) * 4 + c]!;
        const v01 = sd[((y0 + 1) * sw + x0) * 4 + c]!; const v11 = sd[((y0 + 1) * sw + x0 + 1) * 4 + c]!;
        dd[idx + c] = Math.round(lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy));
      }
      if (r > 0.985) dd[idx + 3] = Math.round(dd[idx + 3]! * (1 - r) * 40);
    }
  }
  dg.putImageData(dstImg, 0, 0);
  if (cache.size > 24) cache.clear();
  cache.set(key, dst.canvas);
  return dst.canvas;
}

export function ensureFxSize(boxW: number, boxH: number): { rw: number; rh: number } {
  const clampW = Math.max(1, Math.min(1400, boxW));
  const clampH = Math.max(1, Math.min(900, boxH));
  return { rw: clampW, rh: clampH };
}
