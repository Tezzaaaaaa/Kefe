import type { LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber } from '@/engine/contracts';
import { withAlpha } from '@/engine/text';
import {
  clamp,
  hash,
  lineBaseline,
  makeEffect,
  setFont,
  type Scene,
} from './runtime';

type Scratch = {
  paint: HTMLCanvasElement;
  paintCtx: CanvasRenderingContext2D;
  mask: HTMLCanvasElement;
  maskCtx: CanvasRenderingContext2D;
};
let scratch: Scratch | null = null;

function getScratch(width: number, height: number): Scratch | null {
  if (!scratch) {
    const paint = document.createElement('canvas');
    const paintCtx = paint.getContext('2d');
    const mask = document.createElement('canvas');
    const maskCtx = mask.getContext('2d');
    if (!paintCtx || !maskCtx) return null;
    scratch = { paint, paintCtx, mask, maskCtx };
  }
  if (scratch.paint.width !== width || scratch.paint.height !== height) {
    scratch.paint.width = scratch.mask.width = width;
    scratch.paint.height = scratch.mask.height = height;
  }
  return scratch;
}

function drawRoughLettering(scene: Scene, line: string, baseline: number, lineIndex: number, texture: number): number {
  const { ctx, width, sizePx } = scene;
  const chars = Array.from(line);
  const widths = chars.map((char) => ctx.measureText(char).width);
  const gap = sizePx * 0.012;
  const total = widths.reduce((sum, value) => sum + value, 0) + gap * Math.max(0, chars.length - 1);
  let cursor = (width - total) / 2;

  chars.forEach((char, index) => {
    const charWidth = widths[index] ?? sizePx * 0.5;
    const seed = char.charCodeAt(0) * 19.7 + index * 83.1 + lineIndex * 241.3;
    const rotation = (hash(seed) - 0.5) * 0.075;
    const scaleX = 0.94 + hash(seed + 4) * 0.12;
    const scaleY = 0.94 + hash(seed + 8) * 0.12;
    const driftY = (hash(seed + 12) - 0.5) * sizePx * 0.075;
    const x = cursor + charWidth / 2;
    ctx.save();
    ctx.translate(x, baseline + driftY);
    ctx.rotate(rotation);
    ctx.scale(scaleX, scaleY);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Build each character from overlapping paint passes, not a clean font fill.
    ctx.globalAlpha *= 0.35;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = sizePx * (0.105 + hash(seed + 15) * 0.035);
    ctx.strokeText(char, sizePx * 0.008, sizePx * 0.012);
    ctx.globalAlpha *= 2.1;
    ctx.fillStyle = '#f7f6f2';
    ctx.fillText(char, 0, 0);
    ctx.strokeStyle = '#f7f6f2';
    ctx.lineWidth = sizePx * 0.045;
    ctx.strokeText(char, 0, 0);

    // Fine parallel dry-brush streaks follow the direction of the painted stroke.
    if (texture > 0.05 && char.trim()) {
      ctx.globalAlpha *= 0.22 + texture * 0.38;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = Math.max(0.65, sizePx * 0.004);
      const streaks = Math.round(5 + texture * 10);
      for (let streak = 0; streak < streaks; streak += 1) {
        const sy = -sizePx * (0.78 - hash(seed + streak * 3.1) * 0.62);
        const sx = (hash(seed + streak * 5.7) - 0.5) * charWidth * 0.72;
        const length = charWidth * (0.12 + hash(seed + streak * 7.9) * 0.34);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + length, sy + sizePx * (hash(seed + streak * 9.2) - 0.5) * 0.035);
        ctx.stroke();
      }
    }
    ctx.restore();
    cursor += charWidth + gap;
  });
  return total;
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
    const surface = getScratch(width, height);

    ctx.save();
    ctx.globalAlpha *= pulse;
    setFont(scene);

    // A compact top line and a larger lower line reproduce the reference's
    // hand-composed poster hierarchy when the lyric has two lines.
    lines.forEach((line, index) => {
      const baseline = lineBaseline(scene, index);
      const topLineScale = lines.length === 2 && index === 0 ? 0.72 : 1;
      ctx.save();
      if (topLineScale !== 1) {
        ctx.translate(width / 2, baseline - sizePx * 0.2);
        ctx.scale(topLineScale, topLineScale);
        ctx.translate(-width / 2, -(baseline - sizePx * 0.2));
      }
      const textWidth = drawRoughLettering(scene, line, baseline, index, texture);
      ctx.restore();

      // A clipped dry-grain pass removes fine fragments from the glyph edges.
      if (surface && texture > 0) {
        const { paint, paintCtx, mask, maskCtx } = surface;
        paintCtx.clearRect(0, 0, width, height);
        maskCtx.clearRect(0, 0, width, height);
        maskCtx.font = ctx.font;
        maskCtx.textAlign = 'center';
        maskCtx.textBaseline = 'alphabetic';
        maskCtx.fillStyle = '#fff';
        maskCtx.fillText(line, width / 2, baseline);
        paintCtx.save();
        paintCtx.globalAlpha = 0.28 + texture * 0.52;
        for (let i = 0; i < Math.round(width * height / 720); i += 1) {
          const seed = i * 17.31 + index * 193.7;
          const x = width / 2 - textWidth * 0.56 + hash(seed + 2) * textWidth * 1.12;
          const y = baseline - sizePx * 0.88 + hash(seed + 4) * sizePx * 1.02;
          const length = sizePx * (0.008 + hash(seed + 6) * 0.07);
          paintCtx.fillStyle = i % 3 === 0 ? 'rgba(0,0,0,0.9)' : 'rgba(255,255,255,0.7)';
          paintCtx.fillRect(x, y, length, Math.max(0.6, sizePx * 0.004));
        }
        paintCtx.globalCompositeOperation = 'destination-in';
        paintCtx.drawImage(mask, 0, 0);
        paintCtx.restore();
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha *= texture;
        ctx.drawImage(paint, 0, 0);
        ctx.restore();
      }
    });

    if (readBoolean(scene.frame.config, 'underline', true) && lines.length) {
      const baseline = lineBaseline(scene, lines.length - 1);
      const lastWidth = ctx.measureText(lines[lines.length - 1]!).width;
      const startX = width / 2 - lastWidth * 0.44;
      const endX = width / 2 + lastWidth * 0.49;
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
