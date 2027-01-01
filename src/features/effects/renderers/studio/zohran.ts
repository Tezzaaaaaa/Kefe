/**
 * Zohran Campaign Typography — the poster modes from the supplied
 * "Zohran — Campaign Typography Studio": specimen hero, A–Z specimen sheet,
 * Brooklyn arch, Manhattan deco Flatiron, Queensboro truss, Staten Island
 * ferry and Bronx zoo, converted to native Kefe lyric treatments.
 *
 * The hard-angled 12-step extrusion engine, the vectorised A–Z glyph paths
 * (cap height 100 units, evenodd counters), the four colourways, the font
 * specs and the screenprint texture are ported as-is. The studio's sub-line
 * becomes a text control, kinetic off/calm/on maps to frame audio energy,
 * and multi-word lyric lines are fitted by the same shrink-to-fit measure.
 */
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readString } from '@/engine/contracts';
import { clamp, drawRoundRectPath, type C } from './y2kShared';
import { balanceLines } from './inkbleed';
import { ZOHRAN_GLYPHS } from './zohranGlyphs';
import { shadeHex, softVignette } from '../../premiumFinish';

interface Colorway { id: string; name: string; bg: string; primary: string; shadow: string; alt: string; ink: string; stripe: string; }
const COLORWAYS: Colorway[] = [
  { id: 'classic', name: 'Blue / Gold / Red', bg: '#0c13a0', primary: '#ffb200', shadow: '#e23314', alt: '#f8f6f0', ink: '#0c13a0', stripe: '#e23314' },
  { id: 'queens', name: 'Gold / White / Red', bg: '#ffb200', primary: '#f8f6f0', shadow: '#e23314', alt: '#0c13a0', ink: '#0c13a0', stripe: '#e23314' },
  { id: 'staten', name: 'Red / White / Blue', bg: '#e23314', primary: '#f8f6f0', shadow: '#0c13a0', alt: '#ffb200', ink: '#0c13a0', stripe: '#ffb200' },
  { id: 'deco', name: 'Blue / White / Gold', bg: '#0c13a0', primary: '#f8f6f0', shadow: '#ffb200', alt: '#e23314', ink: '#0c13a0', stripe: '#ffb200' },
];
function colorway(id: string): Colorway { return COLORWAYS.find((c) => c.id === id) ?? COLORWAYS[0]!; }

interface FontSpec { label: string; family: string; weight: string; style: string; scale: number; track: number; isVector?: boolean; }
const FONTS: Record<string, FontSpec> = {
  zohran_vec: { label: 'Zohran (Vectorised)', family: '"Fraunces", Georgia, serif', weight: '900', style: 'normal', scale: 1.0, track: 0.045, isVector: true },
  fraunces: { label: 'Fraunces 900', family: '"Fraunces", Georgia, serif', weight: '900', style: 'normal', scale: 1.0, track: -0.02 },
  yeseva: { label: 'Yeseva One', family: '"Yeseva One", Georgia, serif', weight: '400', style: 'normal', scale: 0.96, track: -0.015 },
  rozha: { label: 'Rozha One', family: '"Rozha One", Georgia, serif', weight: '400', style: 'normal', scale: 1.04, track: -0.02 },
  shrikhand: { label: 'Shrikhand', family: '"Shrikhand", Georgia, serif', weight: '400', style: 'normal', scale: 0.95, track: -0.01 },
  bricolage: { label: 'Bricolage Grotesque 800', family: '"Bricolage Grotesque", sans-serif', weight: '800', style: 'normal', scale: 0.98, track: -0.03 },
  playfair: { label: 'Playfair Display 900 Italic', family: '"Playfair Display", Georgia, serif', weight: '900', style: 'italic', scale: 0.96, track: -0.02 },
  anton: { label: 'Anton', family: '"Anton", sans-serif', weight: '400', style: 'normal', scale: 1.06, track: 0.0 },
};

/* Vector glyph Path2D cache — built lazily, text fallback where unsupported. */
const pathCache = new Map<string, Path2D | null>();
function glyphPath(ch: string): Path2D | null {
  if (pathCache.has(ch)) return pathCache.get(ch) ?? null;
  let p: Path2D | null = null;
  try {
    if (typeof Path2D !== 'undefined') p = new Path2D(ZOHRAN_GLYPHS[ch]!.d);
  } catch { p = null; }
  pathCache.set(ch, p);
  return p;
}

interface EngineState { shadow: 'dl' | 'dr' | 'flat'; warmth: boolean; fontKey: string; colorwayId?: string; }
function fontSpecOf(state: EngineState): FontSpec { return FONTS[state.fontKey] ?? FONTS.fraunces!; }
function fontString(sizePx: number, spec: FontSpec, forceStyle: string | null = null): string {
  const st = forceStyle || spec.style;
  return `${st} ${spec.weight} ${Math.max(8, sizePx)}px ${spec.family}`;
}
function glyphWobble(idx: number, amp: number, warmth: boolean): { dx: number; dy: number; rot: number } {
  if (!warmth || amp <= 0) return { dx: 0, dy: 0, rot: 0 };
  const s1 = Math.sin(idx * 12.9898 + 4.1414);
  const s2 = Math.cos(idx * 78.233 + 1.618);
  const s3 = Math.sin(idx * 39.425 + 9.21);
  return { dx: s1 * amp * 0.45, dy: s2 * amp * 0.35, rot: s3 * 0.012 };
}
function extrudeVector(depth: number, shadow: EngineState['shadow']): { x: number; y: number; steps: number } {
  if (shadow === 'flat') return { x: 0, y: 0, steps: 0 };
  if (shadow === 'dr') return { x: depth * 0.85, y: depth * 0.92, steps: 12 };
  return { x: -depth * 0.88, y: depth * 0.92, steps: 12 };
}
function measureGlyphWidth(g: C, ch: string, size: number, spec: FontSpec): number {
  const upper = ch.toUpperCase();
  if (spec.isVector && ZOHRAN_GLYPHS[upper]) return (ZOHRAN_GLYPHS[upper]!.w / 100) * size;
  if (spec.isVector && ch === ' ') return size * 0.34;
  return g.measureText(ch).width;
}

interface GlyphPos { ch: string; cx: number; cy: number; w: number; rot: number; scale: number; }

function renderGlyphOp(g: C, gp: GlyphPos, mode: 'stroke' | 'fill', size: number, spec: FontSpec): void {
  const upper = gp.ch.toUpperCase();
  const vecPath = spec.isVector && ZOHRAN_GLYPHS[upper] ? glyphPath(upper) : null;
  if (vecPath) {
    const s = size / 100;
    g.save();
    g.translate(-gp.w / 2, -size * 0.50);
    g.scale(s, s);
    if (mode === 'stroke') { g.lineWidth = g.lineWidth / s; g.stroke(vecPath); }
    else g.fill(vecPath, 'evenodd');
    g.restore();
  } else {
    if (mode === 'stroke') g.strokeText(gp.ch, -gp.w / 2, 0);
    else g.fillText(gp.ch, -gp.w / 2, 0);
  }
}

interface ExtrudeOpts {
  fontSpec?: FontSpec; fill?: string; shadowColor?: string; outlineColor?: string | null;
  outlineWidth?: number; depth?: number; tracking?: number; align?: string;
  energy?: number; time?: number; kineticAmt?: number; forceStyle?: string | null; baseline?: CanvasTextBaseline;
}

function drawExtrudedText(g: C, text: string, x: number, y: number, size: number, opts: ExtrudeOpts, state: EngineState): void {
  const spec = opts.fontSpec ?? fontSpecOf(state);
  const cw = colorway(state.colorwayId ?? 'classic');
  const fill = opts.fill ?? cw.primary;
  const shadowColor = opts.shadowColor ?? cw.shadow;
  const outlineColor = opts.outlineColor ?? null;
  const outlineWidth = opts.outlineWidth ?? 0;
  const depth = opts.depth !== undefined ? opts.depth : size * 0.082;
  const tracking = (opts.tracking !== undefined ? opts.tracking : spec.track) * size;
  const align = opts.align ?? 'center';
  const energy = opts.energy ?? 0;
  const time = opts.time ?? 0;
  const kineticAmt = opts.kineticAmt ?? 0;
  g.save();
  g.font = fontString(size, spec, opts.forceStyle ?? null);
  g.textBaseline = opts.baseline ?? 'middle';
  g.textAlign = 'left';
  const chars = Array.from(text);
  if (!chars.length) { g.restore(); return; }
  const widths = chars.map((ch) => measureGlyphWidth(g, ch, size, spec));
  const totalW = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
  let startX = x - totalW / 2;
  if (align === 'left') startX = x;
  if (align === 'right') startX = x - totalW;
  const ext = extrudeVector(depth * (1 + kineticAmt * energy * 0.55), state.shadow);
  const wobbleAmp = state.warmth ? Math.max(0.4, size * 0.005) : 0;
  let cursorX = startX;
  const glyphPositions: GlyphPos[] = [];
  for (let i = 0; i < chars.length; i++) {
    const wdt = widths[i]!;
    const phase = time * 4.2 - i * 0.55;
    const popY = kineticAmt > 0 ? Math.sin(phase) * energy * size * 0.055 * kineticAmt : 0;
    const popScale = kineticAmt > 0 ? 1 + Math.max(0, Math.sin(phase)) * energy * 0.045 * kineticAmt : 1;
    const wb = spec.isVector ? { dx: 0, dy: 0, rot: 0 } : glyphWobble(i, wobbleAmp, state.warmth);
    glyphPositions.push({
      ch: chars[i]!, cx: cursorX + wdt / 2 + wb.dx, cy: y + popY + wb.dy, w: wdt,
      rot: wb.rot + (kineticAmt > 0 ? Math.sin(phase * 0.7) * energy * 0.025 * kineticAmt : 0),
      scale: popScale,
    });
    cursorX += wdt + tracking;
  }
  if (ext.steps > 0) {
    g.fillStyle = shadowColor; g.strokeStyle = shadowColor; g.lineJoin = 'round'; g.lineCap = 'round';
    for (let s = ext.steps; s >= 1; s--) {
      const tt = s / ext.steps;
      const ox = ext.x * tt; const oy = ext.y * tt;
      for (const gp of glyphPositions) {
        g.save(); g.translate(gp.cx + ox, gp.cy + oy); g.rotate(gp.rot); g.scale(gp.scale, gp.scale);
        if (outlineWidth > 0) { g.lineWidth = outlineWidth * 0.9; renderGlyphOp(g, gp, 'stroke', size, spec); }
        renderGlyphOp(g, gp, 'fill', size, spec);
        g.restore();
      }
    }
  }
  if (outlineColor && outlineWidth > 0) {
    g.strokeStyle = outlineColor; g.lineJoin = 'round'; g.lineCap = 'round';
    for (const gp of glyphPositions) {
      g.save(); g.translate(gp.cx, gp.cy); g.rotate(gp.rot); g.scale(gp.scale, gp.scale);
      g.lineWidth = outlineWidth;
      renderGlyphOp(g, gp, 'stroke', size, spec);
      g.restore();
    }
  }
  for (const gp of glyphPositions) {
    g.save(); g.translate(gp.cx, gp.cy); g.rotate(gp.rot); g.scale(gp.scale, gp.scale);
    const faceGrad = g.createLinearGradient(0, -size * 0.55, 0, size * 0.45);
    faceGrad.addColorStop(0, shadeHex(fill, 0.10));
    faceGrad.addColorStop(0.55, fill);
    faceGrad.addColorStop(1, shadeHex(fill, -0.12));
    g.fillStyle = faceGrad;
    renderGlyphOp(g, gp, 'fill', size, spec);
    g.restore();
  }
  if (state.warmth && size > 36) {
    g.save();
    g.globalAlpha = 0.08; g.strokeStyle = '#ffffff';
    for (const gp of glyphPositions) {
      g.save(); g.translate(gp.cx + 0.7, gp.cy - 0.7); g.rotate(gp.rot); g.scale(gp.scale, gp.scale);
      g.lineWidth = Math.max(0.8, size * 0.008);
      renderGlyphOp(g, gp, 'stroke', size, spec);
      g.restore();
    }
    g.restore();
  }
  g.restore();
}

function fitFontSizeZ(g: C, text: string, maxWidth: number, startSize: number, minSize: number, spec: FontSpec, trackingRatio?: number): number {
  const track = trackingRatio !== undefined ? trackingRatio : spec.track;
  let size = startSize * (spec.scale || 1);
  const chars = Array.from(text);
  let guard = 0;
  while (size > minSize && guard < 600) {
    guard++;
    g.font = fontString(size, spec);
    const widths = chars.reduce((acc, ch) => acc + measureGlyphWidth(g, ch, size, spec), 0);
    const totalW = widths + track * size * Math.max(0, chars.length - 1);
    if (totalW <= maxWidth) break;
    size -= 2;
  }
  return Math.max(minSize, size);
}

/** Wrap a lyric into the lines that give the biggest lettering inside a poster's title box. */
function fitBlock(g: C, text: string, maxWidth: number, maxHeight: number, maxSize: number, spec: FontSpec): { lines: string[]; size: number } {
  let best = { lines: [text], size: 0 };
  const words = text.split(/\s+/).filter(Boolean).length;
  for (let count = 1; count <= Math.min(6, Math.max(1, words)); count += 1) {
    const lines = balanceLines(text, count);
    const start = Math.min(maxSize, maxHeight / (lines.length * 1.14));
    const size = Math.min(...lines.map((line) => fitFontSizeZ(g, line, maxWidth, start / (spec.scale || 1), 8, spec)));
    // An extra line has to earn its place.
    if (size > best.size * 1.08) best = { lines, size };
  }
  return best;
}

/** Vertical centre of line `i` in a stacked block centred on `y`. */
function lineY(y: number, i: number, count: number, size: number): number {
  return y + (i - (count - 1) / 2) * size * 1.14;
}

function drawBlock(g: C, block: { lines: string[]; size: number }, x: number, y: number, opts: ExtrudeOpts, state: EngineState): void {
  block.lines.forEach((line, i) => {
    drawExtrudedText(g, line, x, lineY(y, i, block.lines.length, block.size), block.size, { ...opts, time: (opts.time ?? 0) + i * 0.2 }, state);
  });
}

function drawScreenprintTexture(g: C, W: number, H: number, alpha = 0.028): void {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = '#ffffff';
  const step = Math.max(14, Math.floor(W / 90));
  for (let y = 0; y < H; y += step) {
    for (let x = 0; x < W; x += step) {
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      if (n - Math.floor(n) > 0.72) g.fillRect(x, y, 2, 2);
    }
  }
  g.restore();
}

function drawCloud(g: C, cx: number, cy: number, r: number): void {
  g.beginPath();
  g.moveTo(cx - r, cy + r * 0.28);
  g.lineTo(cx + r, cy + r * 0.28);
  g.arc(cx + r * 0.45, cy + r * 0.05, r * 0.42, 0.4, Math.PI * 1.15, true);
  g.arc(cx - r * 0.1, cy - r * 0.15, r * 0.48, Math.PI * 1.9, Math.PI * 1.05, true);
  g.arc(cx - r * 0.6, cy + r * 0.08, r * 0.34, Math.PI * 1.5, Math.PI * 0.78, true);
  g.closePath();
  g.stroke();
}

interface PosterCtx { title: string; sub: string; time: number; energy: number; kAmt: number; state: EngineState & { colorwayId: string }; }

function renderSpecimenHero(g: C, W: number, H: number, c: Colorway, pc: PosterCtx): void {
  const title = pc.title;
  const sub = pc.sub.toUpperCase();
  g.fillStyle = c.bg; g.fillRect(0, 0, W, H);
  const grad = g.createRadialGradient(W * 0.5, H * 0.45, W * 0.06, W * 0.5, H * 0.5, W * 0.72);
  grad.addColorStop(0, 'rgba(255,255,255,0.06)'); grad.addColorStop(1, 'rgba(0,0,0,0.16)');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const lean = pc.kAmt > 0 ? Math.sin(pc.time * 2.2) * pc.energy * 0.022 * pc.kAmt : 0;
  g.save();
  g.translate(W / 2, H / 2); g.rotate(lean); g.translate(-W / 2, -H / 2);
  g.save();
  g.fillStyle = c.alt; g.globalAlpha = 0.85;
  g.font = `700 ${Math.round(H * 0.032)}px "Inter", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const eyebrow = sub && sub !== title ? `NEW YORK CITY  ·  ${sub}` : 'NEW YORK CITY  ·  CAMPAIGN TYPOGRAPHY';
  g.fillText(eyebrow, W / 2, H * 0.14);
  g.restore();
  const block = fitBlock(g, title, W * 0.86, H * 0.52, Math.min(H * 0.44, W * 0.25), fontSpecOf(pc.state));
  const size = block.size;
  drawBlock(g, block, W / 2, H * 0.48, {
    fill: c.primary, shadowColor: c.shadow, depth: size * 0.088,
    outlineColor: pc.state.shadow === 'flat' ? c.shadow : null,
    outlineWidth: pc.state.shadow === 'flat' ? size * 0.022 : 0,
    energy: pc.energy, time: pc.time, kineticAmt: pc.kAmt,
  }, pc.state);
  g.save();
  g.strokeStyle = c.primary; g.globalAlpha = 0.35;
  g.lineWidth = Math.max(1.5, W * 0.002);
  g.beginPath(); g.moveTo(W * 0.32, H * 0.78); g.lineTo(W * 0.68, H * 0.78); g.stroke();
  g.globalAlpha = 0.72; g.fillStyle = c.alt;
  g.font = `500 ${Math.round(H * 0.024)}px "Inter", sans-serif`;
  g.textAlign = 'center';
  g.fillText('“Zohran” Font by Matthew Hinders-Anderson · Wordmark by Aneesh Bhoopathy', W / 2, H * 0.86, W * 0.92);
  g.restore();
  g.restore();
  drawScreenprintTexture(g, W, H, 0.022);
}

/** Portrait sheet: the two columns of the landscape layout become two stacked bands. */
function renderSheetTall(g: C, W: number, H: number, c: Colorway, pc: PosterCtx): void {
  g.save();
  g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = c.alt;
  g.font = `800 ${Math.round(W * 0.085)}px "Bricolage Grotesque", "Inter", sans-serif`;
  g.fillText('“Zohran” font', W / 2, H * 0.07, W * 0.9);
  g.globalAlpha = 0.68;
  g.font = `400 ${Math.round(W * 0.032)}px "Fraunces", Georgia, serif`;
  g.fillText('Font by Matthew Hinders-Anderson based on', W / 2, H * 0.12, W * 0.9);
  g.fillText('original wordmark by Aneesh Bhoopathy', W / 2, H * 0.145, W * 0.9);
  g.restore();
  const spec = fontSpecOf(pc.state);
  const block = fitBlock(g, pc.title, W * 0.88, H * 0.44, H * 0.16, spec);
  drawBlock(g, block, W / 2, H * 0.40, {
    fill: c.primary, shadowColor: c.shadow, depth: block.size * 0.085,
    energy: pc.energy, time: pc.time, kineticAmt: pc.kAmt * 0.6,
  }, pc.state);
  const size = fitFontSizeZ(g, 'MANHATTAN', W * 0.42, H * 0.05, 8, spec);
  ['BRONX', 'BROOKLYN', 'MANHATTAN', 'QUEENS', 'STATEN', 'ISLAND'].forEach((name, i) => {
    drawExtrudedText(g, name, W * (i % 2 ? 0.74 : 0.26), H * (0.72 + Math.floor(i / 2) * 0.08), size, {
      fill: c.primary, shadowColor: c.shadow, depth: size * 0.085,
      energy: pc.energy, time: pc.time + i * 0.2, kineticAmt: pc.kAmt * 0.5,
    }, pc.state);
  });
  drawScreenprintTexture(g, W, H, 0.02);
}

function renderSpecimenAZ(g: C, W: number, H: number, c: Colorway, pc: PosterCtx): void {
  g.fillStyle = c.bg; g.fillRect(0, 0, W, H);
  if (H > W) { renderSheetTall(g, W, H, c, pc); return; }
  g.save();
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = c.alt; g.globalAlpha = 0.92;
  g.font = `800 ${Math.round(H * 0.056)}px "Bricolage Grotesque", "Inter", sans-serif`;
  g.fillText('“Zohran” font', W * 0.06, H * 0.125);
  g.fillStyle = c.alt; g.globalAlpha = 0.68;
  g.font = `400 ${Math.round(H * 0.026)}px "Fraunces", Georgia, serif`;
  g.fillText('Font by Matthew Hinders-Anderson based on', W * 0.30, H * 0.105);
  g.fillText('original wordmark by Aneesh Bhoopathy', W * 0.30, H * 0.145);
  g.restore();
  const block = fitBlock(g, pc.title, W * 0.54, H * 0.66, H * 0.22, fontSpecOf(pc.state));
  drawBlock(g, block, W * 0.33, H * 0.57, {
    fill: c.primary, shadowColor: c.shadow, depth: block.size * 0.085,
    energy: pc.energy, time: pc.time, kineticAmt: pc.kAmt * 0.6,
  }, pc.state);
  const rightX = W * 0.79; const rightMaxW = W * 0.31;
  g.save();
  g.translate(rightX - rightMaxW * 0.30, H * 0.24); g.rotate(-0.18);
  g.fillStyle = c.shadow;
  g.font = `italic 800 ${Math.round(H * 0.032)}px "Inter", sans-serif`;
  g.textAlign = 'center';
  g.fillText('THE', 0, 0);
  g.restore();
  const bSize = fitFontSizeZ(g, 'MANHATTAN', rightMaxW, H * 0.088, H * 0.045, fontSpecOf(pc.state));
  const boroughs: Array<[string, number, number]> = [
    ['BRONX', 0.29, 1.12], ['BROOKLYN', 0.43, 1.0], ['MANHATTAN', 0.56, 0.94],
    ['QUEENS', 0.69, 1.05], ['STATEN', 0.81, 0.96], ['ISLAND', 0.90, 0.96],
  ];
  boroughs.forEach(([name, yFrac, mult], i) => {
    drawExtrudedText(g, name, rightX, H * yFrac, bSize * mult, {
      fill: c.primary, shadowColor: c.shadow, depth: bSize * 0.085,
      energy: pc.energy, time: pc.time + i * 0.2, kineticAmt: pc.kAmt * 0.5,
    }, pc.state);
  });
  drawScreenprintTexture(g, W, H, 0.02);
}

function renderBrooklyn(g: C, W: number, H: number, c: Colorway, pc: PosterCtx): void {
  const bgCol = c.id === 'classic' ? '#ffb200' : c.bg;
  const primaryCol = c.id === 'classic' ? '#f8f6f0' : c.primary;
  const accentBlue = c.id === 'classic' ? '#0c13a0' : c.alt === '#f8f6f0' ? '#0c13a0' : c.alt;
  const accentRed = c.id === 'classic' ? '#e23314' : c.shadow;
  g.fillStyle = bgCol; g.fillRect(0, 0, W, H);
  g.save();
  g.fillStyle = accentRed;
  const stripeCount = 12;
  for (let i = 0; i < stripeCount; i++) {
    const sx = (W / stripeCount) * i - W * 0.04;
    g.beginPath();
    g.moveTo(sx, H * 0.72); g.lineTo(sx + W * 0.045, H * 0.72);
    g.lineTo(sx + W * 0.015, H); g.lineTo(sx - W * 0.03, H);
    g.closePath(); g.fill();
  }
  g.restore();
  g.save();
  g.strokeStyle = accentBlue; g.globalAlpha = 0.7;
  g.lineWidth = Math.max(1.5, W * 0.0022);
  g.beginPath();
  g.moveTo(0, H * 0.62);
  g.quadraticCurveTo(W * 0.25, H * 0.14, W * 0.58, H * 0.56);
  g.quadraticCurveTo(W * 0.78, H * 0.28, W, H * 0.45);
  g.stroke();
  for (let x = W * 0.04; x < W * 0.85; x += W * 0.038) {
    const t = x / W;
    const topY = t < 0.58 ? H * (0.62 - Math.sin((t / 0.58) * Math.PI) * 0.34) : H * (0.56 - Math.sin(((t - 0.58) / 0.42) * Math.PI) * 0.18);
    g.beginPath(); g.moveTo(x, topY); g.lineTo(x, H * 0.74); g.stroke();
  }
  g.restore();
  g.save();
  const wx = W * 0.88; const wy = H * 0.31; const wr = H * 0.32;
  const spin = pc.kAmt > 0 ? pc.time * 0.18 * pc.kAmt + pc.energy * 0.08 * pc.kAmt : 0;
  g.translate(wx, wy); g.rotate(spin);
  g.strokeStyle = accentBlue; g.lineWidth = Math.max(2, W * 0.0028);
  g.beginPath(); g.arc(0, 0, wr, 0, Math.PI * 2); g.stroke();
  g.lineWidth = Math.max(1.2, W * 0.0016);
  g.beginPath(); g.arc(0, 0, wr * 0.74, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * wr, Math.sin(a) * wr); g.stroke();
    g.fillStyle = bgCol; g.strokeStyle = accentBlue;
    g.beginPath(); g.rect(Math.cos(a) * wr - 7, Math.sin(a) * wr - 5, 14, 12); g.fill(); g.stroke();
  }
  g.restore();
  g.save();
  g.strokeStyle = accentRed; g.lineWidth = Math.max(1.8, W * 0.0022);
  g.beginPath();
  g.moveTo(W * 0.085, H * 0.62); g.lineTo(W * 0.098, H * 0.14);
  g.lineTo(W * 0.118, H * 0.14); g.lineTo(W * 0.13, H * 0.62);
  g.stroke();
  g.beginPath();
  g.moveTo(W * 0.06, H * 0.19); g.lineTo(W * 0.155, H * 0.19);
  g.lineTo(W * 0.125, H * 0.13); g.lineTo(W * 0.09, H * 0.13);
  g.closePath(); g.stroke();
  g.restore();
  const arcSpec = fontSpecOf(pc.state);
  const arch = fitBlock(g, pc.title, W * 0.72, H * 0.36, H * 0.21, arcSpec);
  const arcSize = arch.size;
  const archCenterX = W * 0.42;
  const archRadius = W * 0.78;
  const ext = extrudeVector(arcSize * 0.075 * (1 + pc.kAmt * pc.energy * 0.4), pc.state.shadow);
  g.save();
  g.font = fontString(arcSize, arcSpec);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  arch.lines.forEach((line, row) => {
  const chars = Array.from(line);
  const archCenterY = lineY(H * 0.24, row, arch.lines.length, arcSize) + archRadius;
  // The sweep follows the set width so short and long lines keep even spacing.
  const widths = chars.map((ch) => measureGlyphWidth(g, ch, arcSize, arcSpec) + arcSpec.track * arcSize);
  const total = widths.reduce((sum, width) => sum + width, 0);
  let run = -total / 2;
  chars.forEach((ch, i) => {
    const angle = (run + widths[i]! / 2) / archRadius;
    run += widths[i]!;
    const pulse = pc.kAmt > 0 ? Math.sin(pc.time * 4.5 - i * 0.5) * pc.energy * 9 * pc.kAmt : 0;
    const lx = archCenterX + Math.sin(angle) * (archRadius + pulse);
    const ly = archCenterY - Math.cos(angle) * (archRadius + pulse);
    const gw = measureGlyphWidth(g, ch, arcSize, arcSpec);
    const gp: GlyphPos = { ch, cx: 0, cy: 0, w: gw, rot: 0, scale: 1 };
    g.save();
    g.translate(lx, ly); g.rotate(angle * 0.92);
    if (ext.steps > 0) {
      g.fillStyle = accentRed;
      for (let s = ext.steps; s >= 1; s--) {
        const tt = s / ext.steps;
        g.save(); g.translate(ext.x * tt, ext.y * tt);
        renderGlyphOp(g, gp, 'fill', arcSize, arcSpec);
        g.restore();
      }
    }
    g.strokeStyle = accentBlue; g.lineWidth = Math.max(4, arcSize * 0.06); g.lineJoin = 'round';
    renderGlyphOp(g, gp, 'stroke', arcSize, arcSpec);
    g.fillStyle = primaryCol;
    renderGlyphOp(g, gp, 'fill', arcSize, arcSpec);
    g.restore();
  });
  });
  g.restore();
  g.save();
  g.fillStyle = accentBlue;
  g.font = `italic 900 ${Math.round(H * 0.085)}px "Playfair Display", Georgia, serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.translate(W * 0.49, H * 0.46); g.rotate(-0.08);
  g.fillText('FOR', 0, 0);
  g.restore();
  const pillX = W * 0.14; const pillY = H * 0.55; const pillW = W * 0.72; const pillH = H * 0.28; const pillR = pillH / 2;
  g.save();
  g.fillStyle = accentRed;
  drawRoundRectPath(g, pillX - 8, pillY + 9, pillW, pillH, pillR); g.fill();
  g.fillStyle = bgCol;
  drawRoundRectPath(g, pillX, pillY, pillW, pillH, pillR); g.fill();
  g.lineWidth = Math.max(5, W * 0.006); g.strokeStyle = accentRed; g.stroke();
  g.fillStyle = accentBlue;
  g.fillRect(pillX + pillW * 0.12, pillY + pillH * 0.74, pillW * 0.76, H * 0.018);
  const subText = pc.sub || 'Brooklyn';
  const subSpec: FontSpec = { label: 'script', family: '"Lobster Two", "Shrikhand", Georgia, serif', weight: '700', style: 'italic', scale: 1, track: 0 };
  const subSize = fitFontSizeZ(g, subText, pillW * 0.78, pillH * 0.62, H * 0.06, subSpec, 0);
  g.font = fontString(subSize, subSpec, 'italic');
  g.fillStyle = accentBlue; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(subText, pillX + pillW / 2, pillY + pillH * 0.48 + (pc.kAmt > 0 ? Math.sin(pc.time * 3) * pc.energy * 5 * pc.kAmt : 0));
  g.restore();
  g.save();
  g.translate(W * 0.075, H * 0.84); g.rotate(-0.18);
  g.fillStyle = accentRed;
  drawRoundRectPath(g, -22, -55, 44, 110, 22); g.fill();
  g.strokeStyle = bgCol; g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, -40);
  for (let y = -32; y <= 38; y += 16) g.quadraticCurveTo(y % 32 === 0 ? 12 : -12, y - 8, 0, y);
  g.stroke();
  g.restore();
  drawScreenprintTexture(g, W, H, 0.02);
}

function renderManhattan(g: C, W: number, H: number, c: Colorway, pc: PosterCtx): void {
  const bgCol = c.bg;
  const primaryCol = c.id === 'classic' ? '#f8f6f0' : c.primary;
  const goldCol = c.id === 'deco' || c.id === 'classic' ? '#ffb200' : c.alt;
  const redCol = c.shadow;
  const barTextCol = '#0c13a0';
  g.fillStyle = bgCol; g.fillRect(0, 0, W, H);
  g.save();
  g.fillStyle = redCol;
  g.beginPath();
  g.moveTo(0, H * 0.82); g.lineTo(0, H * 0.72); g.lineTo(W * 0.08, H * 0.68);
  g.lineTo(W * 0.08, H * 0.60); g.lineTo(W * 0.24, H * 0.60); g.lineTo(W * 0.30, H * 0.82);
  g.closePath(); g.fill();
  g.beginPath();
  g.moveTo(W, H * 0.82); g.lineTo(W, H * 0.56); g.lineTo(W * 0.84, H * 0.56);
  g.lineTo(W * 0.76, H * 0.50); g.lineTo(W * 0.72, H * 0.62); g.lineTo(W * 0.64, H * 0.82);
  g.closePath(); g.fill();
  g.restore();
  g.save();
  const apexX = W * 0.50; const apexY = H * 0.265; const baseY = H * 0.82; const halfBaseW = W * 0.22;
  const bLift = pc.kAmt > 0 ? pc.energy * 8 * pc.kAmt : 0;
  g.fillStyle = goldCol;
  g.beginPath();
  g.moveTo(apexX - W * 0.045, apexY + H * 0.03 - bLift);
  g.quadraticCurveTo(apexX, apexY - H * 0.025 - bLift, apexX + W * 0.045, apexY + H * 0.03 - bLift);
  g.lineTo(apexX + halfBaseW, baseY);
  g.lineTo(apexX - halfBaseW, baseY);
  g.closePath(); g.fill();
  g.strokeStyle = bgCol; g.lineWidth = Math.max(2, W * 0.004);
  g.beginPath(); g.moveTo(apexX, apexY - H * 0.005 - bLift); g.lineTo(apexX, baseY); g.stroke();
  g.fillStyle = bgCol;
  const floors = 14;
  for (let f = 1; f < floors; f++) {
    const t = f / floors;
    const fy = apexY + (baseY - apexY) * t - bLift * (1 - t);
    const rowHalfW = W * 0.038 + (halfBaseW - W * 0.038) * t;
    const cols = Math.min(7, Math.max(2, Math.floor(2 + t * 5)));
    const winW = Math.max(4, rowHalfW * 0.14);
    const winH = Math.max(6, ((baseY - apexY) / floors) * 0.52);
    for (let col = 0; col < cols; col++) {
      const ct = (col + 0.6) / (cols + 0.3);
      drawRoundRectPath(g, apexX - rowHalfW * ct - winW / 2, fy, winW, winH, winW * 0.35); g.fill();
      drawRoundRectPath(g, apexX + rowHalfW * ct - winW / 2, fy, winW, winH, winW * 0.35); g.fill();
    }
  }
  g.restore();
  const title = pc.title;
  const hSpec = fontSpecOf(pc.state);
  const block = fitBlock(g, title, W * 0.86, H * 0.36, H * 0.145, hSpec);
  const hSize = block.size;
  g.save();
  g.strokeStyle = primaryCol; g.lineWidth = Math.max(3, W * 0.008); g.lineCap = 'round';
  if (block.lines.length > 1) g.globalAlpha = 0;
  g.beginPath();
  g.moveTo(W * 0.14, H * 0.19);
  g.bezierCurveTo(W * 0.22, H * 0.23, W * 0.29, H * 0.26, W * 0.38, H * 0.21);
  g.stroke();
  g.beginPath();
  g.moveTo(W * 0.86, H * 0.175);
  g.bezierCurveTo(W * 0.88, H * 0.25, W * 0.96, H * 0.29, W * 0.97, H * 0.24);
  g.stroke();
  g.restore();
  drawBlock(g, block, W * 0.50, Math.max(H * 0.145, H * 0.04 + (block.lines.length * hSize * 1.14) / 2), {
    fill: primaryCol, shadowColor: redCol, depth: hSize * 0.055,
    energy: pc.energy, time: pc.time, kineticAmt: pc.kAmt,
  }, pc.state);
  g.fillStyle = goldCol;
  g.fillRect(0, H * 0.815, W, H * 0.185);
  g.save();
  g.fillStyle = barTextCol; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${Math.round(H * 0.038)}px "Fraunces", Georgia, serif`;
  g.fillText('FOR', W / 2, H * 0.858);
  const subText = (pc.sub || 'Manhattan').toUpperCase();
  const subSize = fitFontSizeZ(g, subText, W * 0.88, H * 0.088, H * 0.04, fontSpecOf(pc.state));
  g.font = fontString(subSize, fontSpecOf(pc.state));
  g.fillText(subText, W / 2, H * 0.935);
  g.restore();
  drawScreenprintTexture(g, W, H, 0.02);
}

function renderQueens(g: C, W: number, H: number, c: Colorway, pc: PosterCtx): void {
  const bgCol = c.id === 'classic' ? '#ffb200' : c.bg;
  const primaryCol = c.id === 'classic' ? '#f8f6f0' : c.primary;
  const trussCol = c.id === 'classic' ? '#0c13a0' : c.alt === '#f8f6f0' ? '#0c13a0' : c.alt;
  const stripeCol = c.id === 'classic' ? '#e23314' : c.shadow;
  g.fillStyle = bgCol; g.fillRect(0, 0, W, H);
  g.save();
  g.strokeStyle = trussCol; g.lineWidth = Math.max(2, W * 0.0022);
  const cloudShift = pc.kAmt > 0 ? Math.sin(pc.time * 0.9) * 14 * pc.kAmt : 0;
  drawCloud(g, W * 0.16 + cloudShift, H * 0.18, W * 0.09);
  drawCloud(g, W * 0.43 - cloudShift * 0.7, H * 0.16, W * 0.065);
  g.restore();
  g.save();
  g.strokeStyle = trussCol; g.lineWidth = Math.max(1.8, W * 0.0024);
  const cols = 14;
  const leftX = -W * 0.02; const rightX = W * 1.02;
  const topLeftY = H * 0.44; const topRightY = H * 0.18;
  const botLeftY = H * 0.86; const botRightY = H * 0.74;
  g.beginPath();
  g.moveTo(leftX, topLeftY); g.lineTo(rightX, topRightY);
  g.moveTo(leftX, botLeftY); g.lineTo(rightX, botRightY);
  g.stroke();
  for (let i = 0; i <= cols; i++) {
    const t = i / cols;
    const x = leftX + (rightX - leftX) * t;
    const ty = topLeftY + (topRightY - topLeftY) * t;
    const by = botLeftY + (botRightY - botLeftY) * t;
    g.beginPath(); g.moveTo(x, ty); g.lineTo(x, by); g.stroke();
    if (i < cols) {
      const nt = (i + 1) / cols;
      const nx = leftX + (rightX - leftX) * nt;
      const nty = topLeftY + (topRightY - topLeftY) * nt;
      const nby = botLeftY + (botRightY - botLeftY) * nt;
      g.globalAlpha = 0.65;
      g.beginPath();
      g.moveTo(x, ty); g.lineTo(nx, nby);
      g.moveTo(x, by); g.lineTo(nx, nty);
      g.stroke();
      g.globalAlpha = 1;
    }
  }
  g.restore();
  g.save();
  g.fillStyle = stripeCol;
  g.beginPath();
  g.moveTo(0, H * 0.84); g.lineTo(W, H * 0.77); g.lineTo(W, H); g.lineTo(0, H);
  g.closePath(); g.fill();
  g.restore();
  const title = pc.title;
  const skewY = -0.11 + (pc.kAmt > 0 ? Math.sin(pc.time * 2.5) * pc.energy * 0.03 * pc.kAmt : 0);
  g.save();
  g.translate(W * 0.50, H * 0.44);
  g.transform(1, skewY, 0, 1.08, 0, 0);
  const qSpec = fontSpecOf(pc.state);
  const block = fitBlock(g, title, W * 0.86, H * 0.38, H * 0.34, qSpec);
  const qSize = block.size;
  drawBlock(g, block, 0, -H * 0.07, {
    fill: primaryCol, shadowColor: trussCol, outlineColor: trussCol,
    outlineWidth: Math.max(5, qSize * 0.045), depth: qSize * 0.082,
    energy: pc.energy, time: pc.time, kineticAmt: pc.kAmt,
  }, pc.state);
  g.restore();
  const subText = (pc.sub || 'QUEENS').toUpperCase();
  const label = subText.startsWith('FOR ') ? subText : `FOR ${subText}`;
  g.save();
  g.fillStyle = trussCol;
  const lSize = fitFontSizeZ(g, label, W * 0.70, H * 0.095, H * 0.05, FONTS.bricolage!);
  g.font = `800 ${Math.round(lSize)}px "Bricolage Grotesque", "Inter", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, W * 0.46, H * 0.715);
  g.restore();
  drawScreenprintTexture(g, W, H, 0.02);
}

function renderStaten(g: C, W: number, H: number, c: Colorway, pc: PosterCtx): void {
  const skyCol = c.id === 'classic' ? '#e23314' : c.bg;
  const waterCol = c.id === 'staten' ? '#0c13a0' : c.id === 'classic' ? '#0c13a0' : c.shadow;
  const ferryCol = c.id === 'queens' ? '#0c13a0' : '#ffb200';
  const titleCol = c.primary === '#ffb200' && skyCol === '#e23314' ? '#f8f6f0' : c.primary;
  g.fillStyle = skyCol; g.fillRect(0, 0, W, H);
  g.save();
  g.fillStyle = waterCol;
  g.beginPath();
  g.moveTo(0, H * 0.48); g.lineTo(W * 0.12, H * 0.48); g.lineTo(W * 0.12, H * 0.38);
  g.lineTo(W * 0.24, H * 0.38); g.lineTo(W * 0.24, H * 0.46); g.lineTo(W * 0.78, H * 0.46);
  g.lineTo(W * 0.85, H * 0.42); g.lineTo(W * 0.855, H * 0.24); g.lineTo(W * 0.868, H * 0.24);
  g.lineTo(W * 0.875, H * 0.42); g.lineTo(W, H * 0.44); g.lineTo(W, H); g.lineTo(0, H);
  g.closePath(); g.fill();
  g.restore();
  g.fillStyle = waterCol; g.fillRect(0, H * 0.62, W, H * 0.38);
  g.save();
  g.strokeStyle = ferryCol; g.lineWidth = Math.max(2.5, H * 0.006); g.lineCap = 'round';
  const wDrift = pc.kAmt > 0 ? Math.sin(pc.time * 2.1) * 18 * pc.kAmt : 0;
  for (let r = 0; r < 4; r++) {
    const wy = H * (0.76 + r * 0.06);
    g.globalAlpha = 0.9 - r * 0.14;
    g.beginPath();
    g.moveTo(W * (0.04 + r * 0.06) + wDrift, wy);
    g.quadraticCurveTo(W * 0.30, wy - 16, W * 0.56 + wDrift * 0.5, wy + 4);
    g.quadraticCurveTo(W * 0.78, wy + 18, W * 0.96, wy - 6);
    g.stroke();
  }
  g.restore();
  const bob = pc.kAmt > 0 ? Math.sin(pc.time * 2.8) * (4 + pc.energy * 10) * pc.kAmt : 0;
  g.save();
  g.translate(0, bob);
  g.fillStyle = ferryCol;
  g.beginPath();
  g.moveTo(W * 0.04, H * 0.76); g.lineTo(W * 0.92, H * 0.70);
  g.lineTo(W * 0.94, H * 0.60); g.lineTo(W * 0.04, H * 0.64);
  g.closePath(); g.fill();
  g.fillStyle = ferryCol;
  g.fillRect(W * 0.06, H * 0.50, W * 0.78, H * 0.15);
  g.fillRect(W * 0.18, H * 0.43, W * 0.52, H * 0.08);
  g.fillRect(W * 0.36, H * 0.37, W * 0.16, H * 0.07);
  g.strokeStyle = skyCol; g.lineWidth = Math.max(5, H * 0.015);
  g.beginPath(); g.moveTo(W * 0.03, H * 0.73); g.lineTo(W * 0.93, H * 0.67); g.stroke();
  g.fillStyle = waterCol;
  for (let i = 0; i < 18; i++) {
    const wx = W * 0.07 + i * (W * 0.042);
    g.fillRect(wx, H * 0.675 - i * 0.9, W * 0.025, H * 0.026);
  }
  const subText = pc.sub || 'Staten Island';
  g.save();
  g.fillStyle = waterCol; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `italic 800 ${Math.round(H * 0.044)}px "Playfair Display", Georgia, serif`;
  g.fillText('FOR', W * 0.46, H * 0.465);
  const ferrySubSpec: FontSpec = { label: 'script', family: '"Lobster Two", "Playfair Display", Georgia, serif', weight: '700', style: 'italic', scale: 1, track: 0 };
  const fSubSize = fitFontSizeZ(g, subText, W * 0.64, H * 0.115, H * 0.05, ferrySubSpec, 0);
  g.font = fontString(fSubSize, ferrySubSpec, 'italic');
  g.fillText(subText, W * 0.46, H * 0.565);
  g.restore();
  g.restore();
  const title = pc.title;
  const block = fitBlock(g, title, W * 0.88, H * 0.32, H * 0.25, fontSpecOf(pc.state));
  const sSize = block.size;
  drawBlock(g, block, W * 0.50, H * 0.19, {
    fill: titleCol, shadowColor: waterCol, depth: sSize * 0.078,
    energy: pc.energy, time: pc.time, kineticAmt: pc.kAmt,
  }, pc.state);
  drawScreenprintTexture(g, W, H, 0.02);
}

function renderBronx(g: C, W: number, H: number, c: Colorway, pc: PosterCtx): void {
  g.fillStyle = c.bg; g.fillRect(0, 0, W, H);
  const title = pc.title;
  const anton = FONTS.anton!;
  const block = fitBlock(g, title, W * 0.88, H * 0.29, H * 0.20, anton);
  const topSize = block.size;
  drawBlock(g, block, W * 0.50, H * 0.165, {
    fill: c.alt, shadowColor: c.shadow, fontSpec: anton, depth: topSize * 0.06,
    energy: pc.energy, time: pc.time, kineticAmt: pc.kAmt * 0.6,
  }, pc.state);
  g.save();
  g.translate(W * 0.50, H * 0.355); g.rotate(-0.08);
  g.fillStyle = c.shadow;
  g.font = `italic 800 ${Math.round(H * 0.056)}px "Inter", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('FOR THE', 0, 0);
  g.restore();
  const heroSub = (pc.sub || 'BRONX').toUpperCase();
  const bSize = fitFontSizeZ(g, heroSub, W * 0.86, H * 0.42, H * 0.13, anton);
  drawExtrudedText(g, heroSub, W * 0.50, H * 0.64, bSize, {
    fill: c.primary, shadowColor: c.shadow, fontSpec: anton, depth: bSize * 0.07,
    energy: pc.energy, time: pc.time + 0.3, kineticAmt: pc.kAmt,
  }, pc.state);
  g.save();
  g.fillStyle = c.shadow;
  const bounce = pc.kAmt > 0 ? Math.abs(Math.sin(pc.time * 3.5)) * pc.energy * 10 * pc.kAmt : 0;
  g.beginPath();
  g.arc(W * 0.44, H * 0.72 - bounce, H * 0.09, Math.PI, 0);
  g.lineTo(W * 0.53, H * 0.88); g.lineTo(W * 0.49, H * 0.88); g.lineTo(W * 0.49, H * 0.80);
  g.lineTo(W * 0.40, H * 0.80); g.lineTo(W * 0.40, H * 0.88); g.lineTo(W * 0.35, H * 0.88);
  g.closePath(); g.fill();
  g.strokeStyle = c.shadow; g.lineWidth = Math.max(8, W * 0.012); g.lineCap = 'round';
  g.beginPath();
  g.moveTo(W * 0.37, H * 0.69 - bounce);
  g.quadraticCurveTo(W * 0.30, H * 0.71 - bounce, W * 0.32, H * 0.61 - bounce);
  g.stroke();
  g.fillRect(W * 0.87, H * 0.42, W * 0.032, H * 0.46);
  g.beginPath(); g.ellipse(W * 0.85, H * 0.41, W * 0.035, H * 0.022, -0.3, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(W * 0.72, H * 0.80 - bounce * 0.5, W * 0.026, H * 0.078, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = c.primary; g.globalAlpha = 0.28;
  g.fillRect(0, H * 0.90, W, H * 0.10);
  g.restore();
  drawScreenprintTexture(g, W, H, 0.024);
}

/* ------------------------------------------------------------------ registry */

type PosterFn = (g: C, W: number, H: number, c: Colorway, pc: PosterCtx) => void;

interface PosterDef {
  id: string; name: string; description: string; defaultColorway: string; defaultSub: string;
  fontStack: string; render: PosterFn;
}

const POSTERS: PosterDef[] = [
  {
    id: 'zohran-specimen', name: 'Zohran Specimen',
    description: 'Classic campaign specimen: hard-extruded hero wordmark under a New York eyebrow with rule and credit, screenprint finish.',
    defaultColorway: 'classic', defaultSub: 'New York',
    fontStack: '"Fraunces", Georgia, serif',
    render: renderSpecimenHero,
  },
  {
    id: 'zohran-az', name: 'Zohran A–Z Sheet',
    description: 'Full specimen sheet: alphabet rows in the vectorised Zohran glyphs beside the tilted borough lockups.',
    defaultColorway: 'classic', defaultSub: 'New York',
    fontStack: '"Fraunces", "Bricolage Grotesque", Georgia, serif',
    render: renderSpecimenAZ,
  },
  {
    id: 'zohran-brooklyn', name: 'Zohran Brooklyn',
    description: 'Coney Island arch poster: carnival stripes, Cyclone wires, spinning Wonder Wheel and the script subline in a pill banner.',
    defaultColorway: 'classic', defaultSub: 'Brooklyn',
    fontStack: '"Fraunces", "Lobster Two", "Playfair Display", Georgia, serif',
    render: renderBrooklyn,
  },
  {
    id: 'zohran-manhattan', name: 'Zohran Manhattan',
    description: 'Art-deco Flatiron poster: vermilion skyline, gold bevelled tower with arched windows and the FOR bar in gold.',
    defaultColorway: 'deco', defaultSub: 'Manhattan',
    fontStack: '"Fraunces", Georgia, serif',
    render: renderManhattan,
  },
  {
    id: 'zohran-queens', name: 'Zohran Queens',
    description: 'Queensboro truss perspective poster: drifting outlined clouds, X-braced bridge and the slanted FOR QUEENS headline.',
    defaultColorway: 'queens', defaultSub: 'QUEENS',
    fontStack: '"Fraunces", "Bricolage Grotesque", Georgia, serif',
    render: renderQueens,
  },
  {
    id: 'zohran-staten', name: 'Zohran Staten Ferry',
    description: 'Staten Island ferry poster: red sky, blue bay with gold waves, bobbing ferry with script subline and hero headline.',
    defaultColorway: 'staten', defaultSub: 'Staten Island',
    fontStack: '"Fraunces", "Lobster Two", Georgia, serif',
    render: renderStaten,
  },
  {
    id: 'zohran-bronx', name: 'Zohran Bronx',
    description: 'Bronx zoo poster: Anton block headlines over bouncing elephant, giraffe and penguin silhouettes.',
    defaultColorway: 'staten', defaultSub: 'BRONX',
    fontStack: '"Anton", sans-serif',
    render: renderBronx,
  },
];

const CAMPAIGN_CONTROLS = (colorwayDefault: string, subDefault: string): ControlDefinition[] => [
  { key: 'colorway', label: 'Colourway', type: 'select', default: colorwayDefault, options: [
    ...(colorwayDefault === 'auto' ? [{ value: 'auto', label: 'Each slide\u2019s own' }] : []),
    ...COLORWAYS.map((c) => ({ value: c.id, label: c.name })),
  ], group: 'Campaign' },
  { key: 'fontKey', label: 'Typeface', type: 'select', default: 'zohran_vec', options: Object.entries(FONTS).map(([value, f]) => ({ value, label: f.label })), group: 'Campaign' },
  { key: 'shadow', label: 'Extrusion', type: 'select', default: 'dl', options: [
    { value: 'dl', label: 'Down-left' }, { value: 'dr', label: 'Down-right' }, { value: 'flat', label: 'Flat + outline' },
  ], group: 'Campaign' },
  { key: 'warmth', label: 'Hand-painted warmth', type: 'switch', default: true, group: 'Campaign' },
  { key: 'kinetic', label: 'Kinetic', type: 'select', default: 'calm', options: [
    { value: 'off', label: 'Off' }, { value: 'calm', label: 'Calm' }, { value: 'on', label: 'On' },
  ], group: 'Campaign' },
  { key: 'subText', label: 'Sub-line', type: 'text', default: subDefault, group: 'Campaign' },
];

function drawPoster(frame: LyricFrame, def: PosterDef, text: string): void {
  const { ctx: g, width: W, height: H, config: cfg } = frame;
  const chosen = readString(cfg, 'colorway', 'auto');
  const cwId = chosen === 'auto' ? def.defaultColorway : chosen;
  const shadowRaw = readString(cfg, 'shadow', 'dl');
  const shadow: EngineState['shadow'] = shadowRaw === 'dr' || shadowRaw === 'flat' ? shadowRaw : 'dl';
  const kinetic = readString(cfg, 'kinetic', 'calm');
  const kAmt = frame.reduceMotion ? 0 : kinetic === 'on' ? 1.0 : kinetic === 'calm' ? 0.42 : 0;
  const energy = frame.reduceMotion ? 0 : clamp(frame.audio.bass * 0.7 + frame.audio.beat * 0.45 + frame.audio.level * 0.2, 0, 1);
  const time = frame.reduceMotion ? 0 : frame.time;
  const title = (text.trim() || 'ZOHRAN').toUpperCase();
  const state: EngineState & { colorwayId: string } = {
    shadow, warmth: readBoolean(cfg, 'warmth', true), fontKey: readString(cfg, 'fontKey', 'zohran_vec'), colorwayId: cwId,
  };
  const sub = readString(cfg, 'subText', '').trim() || def.defaultSub;
  def.render(g, W, H, colorway(cwId), { title, sub, time, energy, kAmt, state });
}

/** The original single posters: hidden from the catalogue, kept so saved projects still open. */
function makeRenderer(def: PosterDef): LyricRenderer {
  const controls = CAMPAIGN_CONTROLS(def.defaultColorway, def.defaultSub);
  return {
    kind: 'lyric',
    id: def.id,
    hidden: true,
    name: def.name,
    description: def.description,
    category: 'Typography',
    fontStack: def.fontStack,
    previewCycle: 5,
    controls,
    defaultConfig: configFromControls(controls),
    draw(frame: LyricFrame) {
      if (frame.width <= 0 || frame.height <= 0) return;
      drawPoster(frame, def, frame.line.text || frame.line.nextText);
    },
  };
}

const PUSH_MS = 450;

/** Which slide a lyric line lands on. */
function slideFor(index: number, linesPerSlide: number): number {
  return Math.floor(Math.max(0, index) / linesPerSlide) % POSTERS.length;
}

const MAMDANISTAN_CONTROLS: ControlDefinition[] = [
  { key: 'slide', label: 'Slide', type: 'select', default: 'slideshow', options: [
    { value: 'slideshow', label: 'Slideshow' },
    ...POSTERS.map((def) => ({ value: def.id, label: def.name.replace('Zohran ', '') })),
  ], group: 'Slideshow' },
  { key: 'linesPerSlide', label: 'Lyric lines per slide', type: 'select', default: '1', options: [
    { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '4', label: '4' },
  ], group: 'Slideshow' },
  { key: 'transition', label: 'Transition', type: 'select', default: 'push', options: [
    { value: 'push', label: 'Slide across' }, { value: 'cut', label: 'Cut' },
  ], group: 'Slideshow' },
  ...CAMPAIGN_CONTROLS('auto', ''),
];

const mamdanistan: LyricRenderer = {
  kind: 'lyric',
  id: 'mamdanistan',
  name: 'Mamdanistan',
  description: 'A campaign-poster slideshow: each lyric takes the next slide, from the specimen hero through the boroughs.',
  category: 'Typography',
  fontStack: '"Fraunces", "Anton", "Playfair Display", "Lobster Two", "Bricolage Grotesque", "Yeseva One", "Rozha One", "Shrikhand", serif',
  previewCycle: 4,
  controls: MAMDANISTAN_CONTROLS,
  defaultConfig: configFromControls(MAMDANISTAN_CONTROLS),
  draw(frame: LyricFrame) {
    const { ctx: g, width: W, height: H, config: cfg, line } = frame;
    if (W <= 0 || H <= 0) return;
    const per = Number(readString(cfg, 'linesPerSlide', '1')) || 1;
    const pinned = POSTERS.find((def) => def.id === readString(cfg, 'slide', 'slideshow'));
    const current = pinned ?? POSTERS[slideFor(line.index, per)]!;
    const text = line.text || line.nextText;
    const elapsed = frame.time * 1000 - line.startMs;
    const changed = !pinned && line.index > 0 && slideFor(line.index, per) !== slideFor(line.index - 1, per);
    const pushing = changed && !frame.reduceMotion && readString(cfg, 'transition', 'push') === 'push'
      && elapsed >= 0 && elapsed < PUSH_MS;
    if (!pushing) {
      drawPoster(frame, current, text);
      softVignette(g, W, H, 0.1);
      return;
    }
    const eased = 1 - (1 - elapsed / PUSH_MS) ** 3;
    const panel = (offset: number, def: PosterDef, words: string) => {
      g.save();
      g.translate(offset, 0);
      g.beginPath();
      g.rect(0, 0, W, H);
      g.clip();
      drawPoster(frame, def, words);
      g.restore();
    };
    panel(-W * eased, POSTERS[slideFor(line.index - 1, per)]!, line.previousText);
    panel(W * (1 - eased), current, text);
    softVignette(g, W, H, 0.1);
  },
};

export const ZOHRAN_EFFECTS: LyricRenderer[] = [mamdanistan, ...POSTERS.map(makeRenderer)];
