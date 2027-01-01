/**
 * Premium finishing helpers shared by lyric treatments.
 *
 * Small, original utilities for the touches that separate a flat demo render
 * from a finished poster: pooled radial stages instead of flat fills,
 * gradient ink instead of solid fills, deterministic paper tooth, hairline
 * editorial frames and whisper-soft vignettes. Everything is a pure function
 * of the frame geometry, so previews, scrubbing and exports agree.
 */
import { hashNoise } from './shared';

const clamp255 = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));

/** Lighten (amount > 0) or darken (amount < 0) a `#rrggbb` colour. */
export function shadeHex(colour: string, amount: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(colour.trim());
  if (!match) return colour;
  const n = Number.parseInt(match[1]!, 16);
  const t = Math.max(-1, Math.min(1, amount));
  const f = (c: number): number => clamp255(t < 0 ? c * (1 + t) : c + (255 - c) * t);
  const hex = ((1 << 24) + (f((n >> 16) & 255) << 16) + (f((n >> 8) & 255) << 8) + f(n & 255))
    .toString(16)
    .slice(1);
  return `#${hex}`;
}

/** Blend two `#rrggbb` colours; t=0 is a, t=1 is b. */
export function mixHex(from: string, to: string, t: number): string {
  const parse = (c: string): [number, number, number] | null => {
    const match = /^#([0-9a-f]{6})$/i.exec(c.trim());
    if (!match) return null;
    const n = Number.parseInt(match[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const ca = parse(from);
  const cb = parse(to);
  if (!ca || !cb) return from;
  const k = Math.max(0, Math.min(1, t));
  const r = clamp255(ca[0]! + (cb[0]! - ca[0]!) * k);
  const g = clamp255(ca[1]! + (cb[1]! - ca[1]!) * k);
  const b = clamp255(ca[2]! + (cb[2]! - ca[2]!) * k);
  const hex = ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  return `#${hex}`;
}

/** Fill the frame with a radial pool of colour (centre → edges). */
export function radialPool(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stops: [number, string][],
  cx = 0.5,
  cy = 0.45,
  reach = 0.8,
): void {
  const gradient = ctx.createRadialGradient(
    width * cx,
    height * cy,
    0,
    width * cx,
    height * cy,
    Math.max(width, height) * reach,
  );
  for (const [offset, colour] of stops) gradient.addColorStop(offset, colour);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

/** A whisper-soft darkening toward the frame edges. */
export function softVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha: number,
): void {
  if (alpha <= 0.004) return;
  ctx.save();
  const gradient = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.42,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.78,
  );
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, `rgba(0,0,0,${alpha.toFixed(3)})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** A hairline editorial frame inset from the stage edges. */
export function hairlineFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stroke: string,
  insetFraction = 0.032,
): void {
  const inset = Math.max(6, Math.min(width, height) * insetFraction);
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(1, Math.min(width, height) * 0.0022);
  ctx.strokeRect(inset + 0.5, inset + 0.5, width - inset * 2 - 1, height - inset * 2 - 1);
  ctx.restore();
}

/**
 * Deterministic paper tooth: tiny static speckles seeded per call, so print
 * stages read as textured stock rather than flat fills. `rgb` is a bare
 * "r,g,b" triplet whose alpha the speckle hash modulates.
 */
export function paperTooth(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: number,
  count: number,
  maxAlpha: number,
  rgb = '92,72,44',
): void {
  if (count <= 0 || maxAlpha <= 0) return;
  ctx.save();
  const dot = Math.max(1, Math.min(width, height) / 640);
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = `rgba(${rgb},${(hashNoise(i * 1.71 + seed) * maxAlpha).toFixed(3)})`;
    ctx.fillRect(hashNoise(i * 3.13 + seed * 7) * width, hashNoise(i * 5.77 + seed * 13) * height, dot, dot);
  }
  ctx.restore();
}
