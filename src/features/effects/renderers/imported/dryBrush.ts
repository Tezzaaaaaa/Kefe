import type { LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber } from '@/engine/contracts';
import {
  clamp,
  hash,
  lineBaseline,
  makeEffect,
  setFont,
  type Scene,
} from './runtime';

type Point = readonly [number, number];
type BrushGlyph = { width: number; strokes: readonly (readonly Point[])[] };

// Hand-built uppercase skeletons. Coordinates are normalised to a 1 × 1 brush cell.
const BRUSH_GLYPHS: Record<string, BrushGlyph> = {
  A: { width: 0.78, strokes: [[[0.04, 0.98], [0.43, 0.05], [0.77, 0.96]], [[0.18, 0.62], [0.62, 0.57]]] },
  B: { width: 0.72, strokes: [[[0.08, 0.98], [0.08, 0.05]], [[0.08, 0.07], [0.42, 0.06], [0.66, 0.2], [0.65, 0.38], [0.48, 0.49], [0.1, 0.51]], [[0.12, 0.51], [0.48, 0.5], [0.69, 0.66], [0.66, 0.85], [0.45, 0.97], [0.08, 0.97]]] },
  C: { width: 0.76, strokes: [[[0.7, 0.16], [0.5, 0.05], [0.25, 0.1], [0.08, 0.31], [0.06, 0.69], [0.25, 0.91], [0.52, 0.97], [0.73, 0.84]]] },
  D: { width: 0.8, strokes: [[[0.08, 0.97], [0.08, 0.06]], [[0.08, 0.06], [0.4, 0.06], [0.66, 0.22], [0.75, 0.49], [0.67, 0.76], [0.43, 0.95], [0.08, 0.97]]] },
  E: { width: 0.68, strokes: [[[0.61, 0.07], [0.1, 0.1], [0.08, 0.96], [0.65, 0.91]], [[0.1, 0.51], [0.52, 0.49]]] },
  F: { width: 0.67, strokes: [[[0.1, 0.98], [0.1, 0.08], [0.64, 0.05]], [[0.11, 0.5], [0.53, 0.48]]] },
  G: { width: 0.82, strokes: [[[0.72, 0.17], [0.51, 0.05], [0.27, 0.1], [0.08, 0.32], [0.07, 0.7], [0.28, 0.92], [0.58, 0.96], [0.77, 0.8], [0.76, 0.55], [0.48, 0.55]]] },
  H: { width: 0.78, strokes: [[[0.09, 0.06], [0.08, 0.97]], [[0.7, 0.05], [0.68, 0.96]], [[0.1, 0.51], [0.68, 0.49]]] },
  I: { width: 0.3, strokes: [[[0.15, 0.06], [0.15, 0.96]]] },
  J: { width: 0.66, strokes: [[[0.57, 0.06], [0.57, 0.72], [0.48, 0.91], [0.26, 0.98], [0.08, 0.86]]] },
  K: { width: 0.76, strokes: [[[0.1, 0.05], [0.08, 0.97]], [[0.68, 0.07], [0.12, 0.54], [0.73, 0.96]]] },
  L: { width: 0.65, strokes: [[[0.1, 0.06], [0.08, 0.96], [0.61, 0.92]]] },
  M: { width: 0.98, strokes: [[[0.08, 0.97], [0.12, 0.06], [0.49, 0.65], [0.85, 0.05], [0.91, 0.96]]] },
  N: { width: 0.84, strokes: [[[0.08, 0.97], [0.1, 0.06], [0.75, 0.95], [0.78, 0.05]]] },
  O: { width: 0.82, strokes: [[[0.42, 0.05], [0.18, 0.13], [0.06, 0.38], [0.09, 0.72], [0.29, 0.94], [0.56, 0.95], [0.76, 0.72], [0.78, 0.35], [0.61, 0.1], [0.42, 0.05]]] },
  P: { width: 0.73, strokes: [[[0.09, 0.98], [0.1, 0.06]], [[0.1, 0.07], [0.45, 0.06], [0.68, 0.21], [0.66, 0.4], [0.46, 0.52], [0.1, 0.51]]] },
  Q: { width: 0.84, strokes: [[[0.42, 0.05], [0.18, 0.13], [0.06, 0.38], [0.09, 0.72], [0.29, 0.94], [0.56, 0.95], [0.76, 0.72], [0.78, 0.35], [0.61, 0.1], [0.42, 0.05]], [[0.5, 0.72], [0.84, 1.02]]] },
  R: { width: 0.76, strokes: [[[0.09, 0.98], [0.1, 0.06]], [[0.1, 0.07], [0.44, 0.06], [0.67, 0.2], [0.65, 0.4], [0.45, 0.52], [0.1, 0.51]], [[0.39, 0.52], [0.72, 0.97]]] },
  S: { width: 0.72, strokes: [[[0.65, 0.13], [0.45, 0.04], [0.2, 0.13], [0.09, 0.31], [0.2, 0.47], [0.52, 0.55], [0.66, 0.72], [0.56, 0.9], [0.31, 0.97], [0.08, 0.86]]] },
  T: { width: 0.78, strokes: [[[0.04, 0.1], [0.74, 0.06]], [[0.4, 0.08], [0.38, 0.97]]] },
  U: { width: 0.8, strokes: [[[0.09, 0.06], [0.1, 0.7], [0.25, 0.92], [0.52, 0.97], [0.73, 0.8], [0.74, 0.06]]] },
  V: { width: 0.8, strokes: [[[0.05, 0.06], [0.4, 0.97], [0.76, 0.05]]] },
  W: { width: 1.04, strokes: [[[0.05, 0.06], [0.22, 0.96], [0.51, 0.38], [0.79, 0.96], [0.99, 0.05]]] },
  X: { width: 0.78, strokes: [[[0.08, 0.06], [0.72, 0.96]], [[0.7, 0.06], [0.08, 0.96]]] },
  Y: { width: 0.78, strokes: [[[0.06, 0.06], [0.4, 0.49], [0.73, 0.05]], [[0.4, 0.49], [0.39, 0.97]]] },
  Z: { width: 0.74, strokes: [[[0.08, 0.08], [0.67, 0.06], [0.09, 0.94], [0.69, 0.91]]] },
  '!': { width: 0.28, strokes: [[[0.14, 0.05], [0.12, 0.68]], [[0.12, 0.92], [0.12, 0.94]]] },
  '?': { width: 0.65, strokes: [[[0.08, 0.22], [0.2, 0.07], [0.45, 0.06], [0.62, 0.22], [0.56, 0.39], [0.34, 0.55], [0.32, 0.69]], [[0.31, 0.92], [0.31, 0.94]]] },
  '.': { width: 0.24, strokes: [[[0.1, 0.92], [0.12, 0.94]]] },
  ',': { width: 0.25, strokes: [[[0.14, 0.89], [0.08, 1.03]]] },
  "'": { width: 0.24, strokes: [[[0.12, 0.05], [0.08, 0.25]]] },
  '-': { width: 0.48, strokes: [[[0.06, 0.55], [0.42, 0.52]]] },
  ':': { width: 0.24, strokes: [[[0.12, 0.34], [0.13, 0.36]], [[0.12, 0.88], [0.13, 0.9]]] },
  ';': { width: 0.25, strokes: [[[0.12, 0.34], [0.13, 0.36]], [[0.14, 0.84], [0.08, 1.02]]] },
  '0': { width: 0.82, strokes: [[[0.42, 0.05], [0.19, 0.12], [0.07, 0.39], [0.1, 0.73], [0.3, 0.94], [0.57, 0.95], [0.76, 0.7], [0.77, 0.34], [0.61, 0.1], [0.42, 0.05]]] },
  '1': { width: 0.48, strokes: [[[0.08, 0.25], [0.3, 0.06], [0.3, 0.96]]] },
  '2': { width: 0.76, strokes: [[[0.08, 0.23], [0.2, 0.07], [0.48, 0.05], [0.68, 0.2], [0.64, 0.4], [0.08, 0.94], [0.69, 0.92]]] },
  '3': { width: 0.76, strokes: [[[0.1, 0.12], [0.4, 0.05], [0.66, 0.2], [0.48, 0.48], [0.3, 0.51]], [[0.42, 0.5], [0.67, 0.68], [0.62, 0.87], [0.37, 0.97], [0.08, 0.88]]] },
  '4': { width: 0.8, strokes: [[[0.55, 0.97], [0.55, 0.05], [0.06, 0.66], [0.74, 0.64]]] },
  '5': { width: 0.75, strokes: [[[0.65, 0.07], [0.16, 0.08], [0.12, 0.48], [0.44, 0.46], [0.66, 0.63], [0.62, 0.85], [0.4, 0.97], [0.09, 0.87]]] },
  '6': { width: 0.78, strokes: [[[0.62, 0.08], [0.35, 0.08], [0.12, 0.39], [0.09, 0.75], [0.3, 0.95], [0.57, 0.92], [0.7, 0.7], [0.58, 0.51], [0.29, 0.5], [0.1, 0.64]]] },
  '7': { width: 0.75, strokes: [[[0.08, 0.08], [0.68, 0.06], [0.28, 0.97]]] },
  '8': { width: 0.8, strokes: [[[0.4, 0.5], [0.17, 0.37], [0.17, 0.16], [0.4, 0.05], [0.63, 0.17], [0.62, 0.37], [0.4, 0.5], [0.16, 0.65], [0.18, 0.85], [0.4, 0.97], [0.64, 0.84], [0.62, 0.64], [0.4, 0.5]]] },
  '9': { width: 0.78, strokes: [[[0.64, 0.49], [0.44, 0.56], [0.19, 0.48], [0.1, 0.27], [0.22, 0.08], [0.5, 0.06], [0.68, 0.29], [0.65, 0.65], [0.39, 0.95]]] },
};

function traceBrushStroke(ctx: CanvasRenderingContext2D, points: readonly Point[], scale: number, offsetX = 0, offsetY = 0): void {
  if (points.length < 2) return;
  const point = (p: Point): Point => [p[0] * scale + offsetX, p[1] * scale + offsetY];
  const first = point(points[0]!);
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  if (points.length === 2) {
    const last = point(points[1]!);
    ctx.lineTo(last[0], last[1]);
    return;
  }
  for (let i = 1; i < points.length - 1; i += 1) {
    const current = point(points[i]!);
    const next = point(points[i + 1]!);
    const midpoint: Point = [(current[0] + next[0]) / 2, (current[1] + next[1]) / 2];
    ctx.quadraticCurveTo(current[0], current[1], midpoint[0], midpoint[1]);
  }
  const last = point(points[points.length - 1]!);
  ctx.lineTo(last[0], last[1]);
}

function drawRoughLettering(scene: Scene, line: string, baseline: number, lineIndex: number, texture: number): number {
  const { ctx, width, sizePx } = scene;
  const glyphs = Array.from(line).map((char) => {
    const glyph = BRUSH_GLYPHS[char];
    return { char, glyph, width: glyph ? glyph.width * sizePx : ctx.measureText(char).width };
  });
  const gap = sizePx * 0.095;
  const total = glyphs.reduce((sum, item) => sum + item.width, 0) + gap * Math.max(0, glyphs.length - 1);
  const fitScale = Math.min(1, (width * 0.86) / Math.max(1, total));
  let cursor = (width - total) / 2;
  ctx.save();
  ctx.translate(width / 2, baseline - sizePx * 0.9);
  ctx.scale(fitScale, 1);
  ctx.translate(-width / 2, -(baseline - sizePx * 0.9));

  glyphs.forEach(({ char, glyph, width: glyphWidth }, index) => {
    const seed = char.charCodeAt(0) * 19.7 + index * 83.1 + lineIndex * 241.3;
    const rotation = (hash(seed) - 0.5) * 0.085;
    const scaleX = 0.94 + hash(seed + 4) * 0.12;
    const scaleY = 0.94 + hash(seed + 8) * 0.12;
    const driftY = (hash(seed + 12) - 0.5) * sizePx * 0.075;
    const x = cursor + glyphWidth / 2;
    ctx.save();
    ctx.translate(x, baseline + driftY - sizePx * 0.9);
    ctx.rotate(rotation);
    ctx.scale(scaleX, scaleY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (glyph) {
      glyph.strokes.forEach((points, strokeIndex) => {
        const strokeWidth = sizePx * (0.105 + hash(seed + strokeIndex * 11) * 0.045);
        ctx.save();
        ctx.strokeStyle = '#f7f6f2';
        ctx.lineWidth = strokeWidth;
        ctx.globalAlpha *= strokeIndex === 0 ? 1 : 0.94;
        const unsettled = points.map(([px, py], pointIndex): Point => [
          px + (hash(seed + pointIndex * 7.1 + strokeIndex * 31) - 0.5) * 0.018,
          py + (hash(seed + pointIndex * 9.3 + strokeIndex * 37) - 0.5) * 0.018,
        ]);
        traceBrushStroke(ctx, unsettled, sizePx);
        ctx.stroke();
        // Offset feather passes soften the geometric skeleton into loaded, uneven paint.
        ctx.save();
        ctx.globalAlpha *= 0.2 + texture * 0.14;
        ctx.lineWidth = strokeWidth * (0.58 + hash(seed + strokeIndex * 23) * 0.2);
        ctx.lineCap = 'butt';
        traceBrushStroke(ctx, unsettled, sizePx, sizePx * 0.018, -sizePx * 0.012);
        ctx.stroke();
        ctx.restore();
        ctx.restore();

        // Bristle channels sit inside the broad painted stroke.
        ctx.save();
        ctx.globalAlpha *= 0.22 + texture * 0.28;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = Math.max(0.55, sizePx * 0.006);
        for (let strand = 0; strand < Math.round(2 + texture * 5); strand += 1) {
          const offset = (strand - 2) * strokeWidth * 0.11;
          traceBrushStroke(ctx, points, sizePx, offset, offset * 0.22);
          ctx.stroke();
        }
        ctx.restore();

        // Broken dark hairline skips expose the black canvas through the wet paint.
        if (texture > 0.12) {
          ctx.save();
          ctx.globalAlpha *= texture * 0.5;
          ctx.strokeStyle = '#000';
          ctx.lineCap = 'round';
          for (let segment = 0; segment < points.length - 1; segment += 1) {
            const [ax, ay] = points[segment]!;
            const [bx, by] = points[segment + 1]!;
            const dx = (bx - ax) * sizePx;
            const dy = (by - ay) * sizePx;
            const length = Math.hypot(dx, dy);
            const nx = length > 0 ? -dy / length : 0;
            const ny = length > 0 ? dx / length : 1;
            for (let scratchIndex = 0; scratchIndex < 3; scratchIndex += 1) {
              const scratchSeed = seed + segment * 53 + scratchIndex * 17;
              const along = 0.18 + hash(scratchSeed) * 0.62;
              const offset = (hash(scratchSeed + 3) - 0.5) * strokeWidth * 0.72;
              const scratchLength = Math.min(length * 0.34, sizePx * (0.025 + hash(scratchSeed + 7) * 0.09));
              const sx = ax * sizePx + dx * along + nx * offset;
              const sy = ay * sizePx + dy * along + ny * offset;
              ctx.lineWidth = Math.max(0.65, sizePx * (0.004 + hash(scratchSeed + 11) * 0.009));
              ctx.beginPath();
              ctx.moveTo(sx, sy);
              ctx.lineTo(sx + (dx / Math.max(1, length)) * scratchLength, sy + (dy / Math.max(1, length)) * scratchLength);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      });
    } else {
      ctx.font = scene.ctx.font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#f7f6f2';
      ctx.fillText(char, 0, sizePx * 0.9);
    }
    ctx.restore();
    cursor += glyphWidth + gap;
  });
  ctx.restore();
  return total * fitScale;
}

function drawBrushSwash(ctx: CanvasRenderingContext2D, startX: number, endX: number, y: number, thickness: number, progress: number): void {
  if (progress <= 0) return;
  const end = startX + (endX - startX) * clamp(progress);
  const span = end - startX;
  const steps = Math.max(8, Math.ceil(span / 5));
  const top: Array<[number, number]> = [];
  const bottom: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = startX + span * t;
    const centreY = y + Math.sin(t * Math.PI) * thickness * 1.45 - t * thickness * 0.12;
    const taper = Math.sin(Math.PI * Math.min(1, t * 1.2)) ** 0.48;
    const wobble = Math.sin(t * 31) * thickness * 0.035;
    const half = Math.max(0.7, thickness * (0.5 + 0.5 * taper) * 0.5);
    top.push([x, centreY - half + wobble]);
    bottom.push([x, centreY + half + wobble]);
  }
  ctx.beginPath();
  ctx.moveTo(top[0]![0], top[0]![1]);
  for (const point of top.slice(1)) ctx.lineTo(point[0], point[1]);
  for (const point of bottom.reverse()) ctx.lineTo(point[0], point[1]);
  ctx.closePath();
  ctx.fill();
  // Hairline channels and bristle tails make the swash read as loaded paint.
  ctx.save();
  ctx.globalAlpha *= 0.48;
  ctx.lineWidth = Math.max(0.7, thickness * 0.035);
  ctx.strokeStyle = '#fff';
  for (let i = 0; i < 5; i += 1) {
    const offset = (i - 2) * thickness * 0.13;
    ctx.beginPath();
    ctx.moveTo(startX + thickness * 0.12, y + offset);
    ctx.quadraticCurveTo((startX + end) / 2, y + thickness * (1.2 + offset / thickness), end - thickness * 0.06, y + thickness * 0.12 + offset * 0.3);
    ctx.stroke();
  }
  ctx.restore();
}

/** Hand-painted lettering with individually unsettled glyphs and a real brush-built swash. */
export const DRY_BRUSH_EFFECT: LyricRenderer = makeEffect({
  id: 'dry-brush',
  name: 'Dry Brush',
  category: 'Handwriting & Ink',
  description: 'Expressive white dry-brush lettering with individually irregular glyphs, bristle streaks, rough painted edges and a sweeping brush-built underline on black.',
  font: '"Risaltyp", "Permanent Marker", "Marker Felt", cursive',
  weight: 700,
  casing: 'upper',
  size: 0.27,
  maxWidth: 0.86,
  maxLines: 3,
  lineHeight: 0.98,
  tracking: -0.015,
  duration: 4.4,
  controls: [
    { key: 'underline', label: 'Painted underline', type: 'switch', default: true, group: 'Brushwork' },
    { key: 'texture', label: 'Dry-bristle texture', type: 'slider', min: 0.35, max: 1, step: 0.05, default: 0.9, group: 'Brushwork' },
    { key: 'flicker', label: 'Ink flicker', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.45, group: 'Motion' },
  ],
  draw(scene: Scene) {
    const { ctx, width, height, lines, sizePx, elapsed, reduced } = scene;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);

    const flicker = readNumber(scene.frame.config, 'flicker', 0.45);
    const pulse = reduced ? 1 : 1 - flicker * (0.11 + 0.09 * (0.5 + 0.5 * Math.sin(elapsed * 14.28)));
    const texture = readNumber(scene.frame.config, 'texture', 0.9);
    const ink = '#f7f6f2';

    ctx.save();
    ctx.globalAlpha *= pulse;
    setFont(scene);

    // A compact top line and a larger lower line reproduce the reference's
    // hand-composed poster hierarchy when the lyric has two lines.
    let lastLineWidth = 0;
    lines.forEach((line, index) => {
      const baseline = lineBaseline(scene, index);
      const topLineScale = lines.length === 2 && index === 0 ? 0.72 : 1;
      ctx.save();
      if (topLineScale !== 1) {
        ctx.translate(width / 2, baseline - sizePx * 0.2);
        ctx.scale(topLineScale, topLineScale);
        ctx.translate(-width / 2, -(baseline - sizePx * 0.2));
      }
      const paintedWidth = drawRoughLettering(scene, line, baseline, index, texture);
      if (index === lines.length - 1) lastLineWidth = paintedWidth;
      ctx.restore();
    });

    if (readBoolean(scene.frame.config, 'underline', true) && lines.length) {
      const baseline = lineBaseline(scene, lines.length - 1);
      const startX = width / 2 - lastLineWidth * 0.44;
      const endX = width / 2 + lastLineWidth * 0.49;
      const y = baseline + sizePx * 0.27;
      const reveal = reduced ? 1 : clamp((scene.t - 0.18) / 0.56);
      ctx.save();
      ctx.globalAlpha *= pulse * reveal;
      ctx.fillStyle = ink;
      drawBrushSwash(ctx, startX, endX, y, sizePx * 0.2, reveal);
      ctx.restore();
    }
    ctx.restore();
  },
});
