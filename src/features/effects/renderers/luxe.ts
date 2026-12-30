/**
 * Atelier kit shared by the script treatments: gold-leaf lettering, drawn
 * flourishes, engraved frames, velvet stages and drifting gold dust. All
 * Canvas2D and deterministic, so preview and export match.
 */
type C = CanvasRenderingContext2D;

export interface Metal { hi: string; light: string; mid: string; deep: string; shade: string; }

export const METALS = {
  gold: { hi: '#fffdf0', light: '#f8e3a1', mid: '#d9ac52', deep: '#9a6a22', shade: '#3b2405' },
  rose: { hi: '#fff6f2', light: '#f8cdbd', mid: '#d8937e', deep: '#96533f', shade: '#3a160f' },
  platinum: { hi: '#ffffff', light: '#e9eef6', mid: '#b4bfd0', deep: '#6d7890', shade: '#1d2333' },
  champagne: { hi: '#fffef8', light: '#f5ead0', mid: '#d6c49a', deep: '#9b8860', shade: '#372e18' },
} satisfies Record<string, Metal>;

export type MetalId = keyof typeof METALS;
export const metalFor = (id: string): Metal => METALS[id as MetalId] ?? METALS.gold;

const unit = (v: number) => Math.max(0, Math.min(1, v));
const rand = (n: number) => { const v = Math.sin(n * 91.345 + 17.13) * 43758.5453; return v - Math.floor(v); };

const layers: HTMLCanvasElement[] = [];
function layer(index: number, w: number, h: number): C | null {
  let canvas = layers[index];
  if (!canvas) { canvas = document.createElement('canvas'); layers[index] = canvas; }
  const pw = Math.max(1, Math.round(w)); const ph = Math.max(1, Math.round(h));
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, pw, ph);
  return ctx;
}

/** Ask the browser for a face before the canvas needs it. */
export function ensureFace(spec: string): void {
  if (typeof document !== 'undefined') void document.fonts?.load(spec).catch(() => undefined);
}

/**
 * Paints `paint` (any opaque lettering, in stage coordinates) as bevelled
 * metal leaf: depth, soft shadow, banded foil, lit and shaded edges and a
 * travelling sheen clipped to the glyphs.
 */
export function gilt(
  ctx: C, width: number, height: number, size: number,
  box: { top: number; bottom: number }, metal: Metal, time: number,
  paint: (g: C) => void,
  lines = 1,
): void {
  const mask = layer(0, width, height); const face = layer(1, width, height); const edge = layer(2, width, height);
  if (!mask || !face || !edge) { paint(ctx); return; }
  paint(mask);
  const d = Math.max(1, size * 0.012);

  // Flat silhouette in the shade colour, used for the extruded depth.
  edge.drawImage(mask.canvas, 0, 0);
  edge.globalCompositeOperation = 'source-in';
  edge.fillStyle = metal.shade; edge.fillRect(0, 0, width, height);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = size * 0.16; ctx.shadowOffsetY = size * 0.07;
  ctx.drawImage(edge.canvas, 0, d * 3);
  ctx.restore();
  for (let i = 3; i >= 1; i -= 1) ctx.drawImage(edge.canvas, i * d * 0.35, i * d);

  face.drawImage(mask.canvas, 0, 0);
  face.globalCompositeOperation = 'source-in';
  const span = Math.max(1, box.bottom - box.top);
  const foil = face.createLinearGradient(0, box.top, 0, box.bottom);
  // One full run of foil per line, so lower lines are as bright as the first.
  const bands: Array<[number, string]> = [[0, metal.mid], [0.2, metal.hi], [0.45, metal.light], [0.62, metal.mid], [0.7, metal.deep], [0.78, metal.light], [0.9, metal.hi], [1, metal.mid]];
  const count = Math.max(1, lines);
  for (let line = 0; line < count; line += 1) {
    for (const [stop, colour] of bands) foil.addColorStop(Math.min(1, (line + stop) / count), colour);
  }
  if (span <= 1) return;
  face.fillStyle = foil; face.fillRect(0, 0, width, height);

  // Bevel: the rim left after offsetting the mask against itself.
  const rim = (dx: number, dy: number, colour: string, alpha: number) => {
    edge.globalCompositeOperation = 'source-over';
    edge.clearRect(0, 0, width, height);
    edge.drawImage(mask.canvas, 0, 0);
    edge.globalCompositeOperation = 'destination-out';
    edge.drawImage(mask.canvas, dx, dy);
    edge.globalCompositeOperation = 'source-in';
    edge.fillStyle = colour; edge.fillRect(0, 0, width, height);
    face.globalCompositeOperation = 'source-atop';
    face.globalAlpha = alpha;
    face.drawImage(edge.canvas, 0, 0);
    face.globalAlpha = 1;
  };
  rim(d * 0.7, d, '#ffffff', 0.95);
  rim(-d * 0.7, -d, metal.shade, 0.7);

  // Sheen crossing the whole line every few seconds.
  const sweep = ((time * 0.28) % 1.6) - 0.3;
  const x = sweep * width;
  const sheen = face.createLinearGradient(x - size * 0.9, 0, x + size * 0.9, size * 0.6);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.85)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  face.globalCompositeOperation = 'source-atop';
  face.fillStyle = sheen; face.fillRect(0, 0, width, height);
  ctx.drawImage(face.canvas, 0, 0);
}

/** Four-point lens glint. */
export function glint(ctx: C, x: number, y: number, r: number, alpha = 1, colour = '#fffaf0'): void {
  if (alpha <= 0.01 || r <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= unit(alpha);
  const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 0.7);
  halo.addColorStop(0, 'rgba(255,244,214,0.7)'); halo.addColorStop(1, 'rgba(255,244,214,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = colour;
  ctx.beginPath();
  const w = r * 0.07;
  ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x + w, y - w, x + r, y);
  ctx.quadraticCurveTo(x + w, y + w, x, y + r); ctx.quadraticCurveTo(x - w, y + w, x - r, y);
  ctx.quadraticCurveTo(x - w, y - w, x, y - r);
  ctx.fill();
  ctx.restore();
}

/** Slowly rising gold motes with the odd twinkle. */
export function goldDust(ctx: C, w: number, h: number, t: number, metal: Metal, count = 70): void {
  const u = Math.min(w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i += 1) {
    const depth = rand(i * 3.1);
    const x = rand(i) * w + Math.sin(t * 0.4 + i) * u * 0.02;
    const y = ((rand(i * 7.7) - t * (0.008 + depth * 0.018)) % 1 + 1) % 1 * h;
    const twinkle = 0.5 + 0.5 * Math.sin(t * (1 + depth * 2) + i * 2.3);
    ctx.globalAlpha = (0.12 + depth * 0.5) * twinkle;
    ctx.fillStyle = i % 4 === 0 ? metal.hi : metal.mid;
    ctx.beginPath();
    ctx.arc(x, y, u * (0.0007 + depth * 0.0024), 0, Math.PI * 2);
    ctx.fill();
    if (i % 17 === 0) glint(ctx, x, y, u * 0.018, twinkle * 0.8);
  }
  ctx.restore();
}

function foilStroke(ctx: C, x0: number, x1: number, metal: Metal): CanvasGradient {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, metal.deep); g.addColorStop(0.25, metal.light); g.addColorStop(0.5, metal.hi);
  g.addColorStop(0.75, metal.light); g.addColorStop(1, metal.deep);
  return g;
}

/** Mirrored calligraphic scrollwork with a centre jewel, drawn on from the middle. */
export function flourish(ctx: C, cx: number, y: number, span: number, progress: number, metal: Metal): void {
  const p = unit(progress);
  if (p <= 0.001 || span <= 0) return;
  const half = span / 2;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = span * 0.012; ctx.shadowOffsetY = span * 0.004;
  ctx.strokeStyle = foilStroke(ctx, cx - half, cx + half, metal);
  for (const side of [-1, 1]) {
    const px = (v: number) => cx + side * v * half;
    const py = (v: number) => y + v * span;
    const strands: Array<[number, () => void, number]> = [
      [0.006, () => { ctx.moveTo(px(0.06), py(0)); ctx.bezierCurveTo(px(0.3), py(-0.045), px(0.5), py(0.04), px(0.76), py(0)); ctx.bezierCurveTo(px(0.93), py(-0.028), px(0.99), py(-0.004), px(0.93), py(0.014)); ctx.bezierCurveTo(px(0.87), py(0.028), px(0.83), py(0.002), px(0.89), py(-0.004)); }, span * 1.1],
      [0.0028, () => { ctx.moveTo(px(0.08), py(0.012)); ctx.bezierCurveTo(px(0.26), py(0.055), px(0.46), py(-0.02), px(0.62), py(0.018)); ctx.bezierCurveTo(px(0.7), py(0.036), px(0.58), py(0.05), px(0.56), py(0.028)); }, span],
    ];
    for (const [weight, path, length] of strands) {
      ctx.lineWidth = Math.max(0.8, span * weight);
      ctx.setLineDash([length * p, length * 2]);
      ctx.beginPath(); path(); ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  const r = span * 0.018 * unit(p * 2);
  ctx.fillStyle = metal.light;
  ctx.beginPath();
  ctx.moveTo(cx, y - r * 1.4); ctx.lineTo(cx + r, y); ctx.lineTo(cx, y + r * 1.4); ctx.lineTo(cx - r, y);
  ctx.closePath(); ctx.fill();
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + side * r * 2.3, y, r * 0.32, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

/** Double hairline border with engraved corner scrolls. */
export function engravedFrame(ctx: C, w: number, h: number, metal: Metal, alpha = 0.85): void {
  const u = Math.min(w, h);
  const m = u * 0.045;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = foilStroke(ctx, m, w - m, metal);
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, u * 0.0022); ctx.strokeRect(m, m, w - m * 2, h - m * 2);
  ctx.lineWidth = Math.max(0.6, u * 0.0009); ctx.strokeRect(m * 1.32, m * 1.32, w - m * 2.64, h - m * 2.64);
  const s = u * 0.085;
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]] as const) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(sx * s, sy * s);
    ctx.lineWidth = 0.028;
    for (const flip of [false, true]) {
      ctx.save();
      if (flip) ctx.transform(0, 1, 1, 0, 0, 0);
      ctx.beginPath();
      ctx.moveTo(0.16, 0.16);
      ctx.bezierCurveTo(0.5, 0.06, 0.85, 0.12, 1.15, 0.3);
      ctx.bezierCurveTo(1.3, 0.42, 1.12, 0.56, 1.02, 0.45);
      ctx.moveTo(0.34, 0.22);
      ctx.bezierCurveTo(0.56, 0.24, 0.64, 0.42, 0.52, 0.5);
      ctx.bezierCurveTo(0.42, 0.55, 0.38, 0.42, 0.47, 0.4);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = metal.light;
    ctx.beginPath(); ctx.arc(0.26, 0.26, 0.05, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export const VELVETS: Record<string, [string, string, string]> = {
  emerald: ['#1f6a53', '#0b3027', '#030f0c'],
  midnight: ['#2b3d7a', '#111a3d', '#04060f'],
  bordeaux: ['#7a1f38', '#3a0b1a', '#100207'],
  noir: ['#3a342c', '#15120f', '#040303'],
};

/** Deep velvet stage: pooled light, silk folds and a soft spotlight. */
export function velvet(ctx: C, w: number, h: number, t: number, id: string): void {
  const [a, b, c] = VELVETS[id] ?? VELVETS.emerald!;
  const base = ctx.createRadialGradient(w / 2, h * 0.44, 0, w / 2, h * 0.44, Math.max(w, h) * 0.75);
  base.addColorStop(0, a); base.addColorStop(0.55, b); base.addColorStop(1, c);
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  ctx.save();
  for (let i = 0; i < 7; i += 1) {
    const x = ((i + 0.5) / 7) * w + Math.sin(t * 0.22 + i * 1.9) * w * 0.035;
    const fold = ctx.createLinearGradient(x - w * 0.09, 0, x + w * 0.09, h * 0.18);
    fold.addColorStop(0, 'rgba(255,255,255,0)');
    fold.addColorStop(0.5, i % 2 ? 'rgba(255,240,215,0.032)' : 'rgba(0,0,0,0.11)');
    fold.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = fold; ctx.fillRect(0, 0, w, h);
  }
  const spot = ctx.createRadialGradient(w / 2, -h * 0.1, 0, w / 2, -h * 0.1, h * 1.05);
  spot.addColorStop(0, 'rgba(255,236,190,0.2)'); spot.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = spot; ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
