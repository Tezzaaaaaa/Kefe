import type { LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber } from '@/engine/contracts';
import { withAlpha } from '@/engine/text';
import {
  clamp,
  hash,
  lineBaseline,
  lineWidth,
  makeEffect,
  setFont,
  type Scene,
} from './runtime';

type Scratch = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; mask: HTMLCanvasElement; maskCtx: CanvasRenderingContext2D };
let scratch: Scratch | null = null;

function textureCanvas(width: number, height: number): Scratch | null {
  if (!scratch) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const mask = document.createElement('canvas');
    const maskCtx = mask.getContext('2d');
    if (!ctx || !maskCtx) return null;
    scratch = { canvas, ctx, mask, maskCtx };
  }
  if (scratch.canvas.width !== width || scratch.canvas.height !== height) {
    scratch.canvas.width = scratch.mask.width = width;
    scratch.canvas.height = scratch.mask.height = height;
  }
  return scratch;
}

/** Dry-brush lettering: irregular ink edges, bristle gaps and a hand-painted swash. */
export const DRY_BRUSH_EFFECT: LyricRenderer = makeEffect({
  id: 'dry-brush',
  name: 'Dry Brush',
  category: 'Handwriting & Ink',
  description: 'Expressive, hand-painted white lettering with rough bristle texture, uneven brush-built edges and a sweeping painted underline on deep black.',
  font: '"Risaltyp", "Marker Felt", "Permanent Marker", "Comic Sans MS", cursive',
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
    { key: 'texture', label: 'Dry-bristle texture', type: 'slider', min: 0.35, max: 1, step: 0.05, default: 0.82, group: 'Brushwork' },
    { key: 'flicker', label: 'Ink flicker', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.45, group: 'Motion' },
  ],
  draw(scene: Scene) {
    const { ctx, width, height, lines, sizePx, elapsed, reduced } = scene;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);

    const flicker = readNumber(scene.frame.config, 'flicker', 0.45);
    // The reference flashes between bright and slightly muted frames; keep the
    // lettering locked in place so the texture, not the layout, carries the motion.
    const pulse = reduced ? 1 : 1 - flicker * (0.11 + 0.09 * (0.5 + 0.5 * Math.sin(elapsed * 14.28)));
    const texture = readNumber(scene.frame.config, 'texture', 0.82);
    const ink = '#f5f4f0';

    setFont(scene);
    ctx.save();
    ctx.globalAlpha *= pulse;

    // A few offset paint passes give the glyphs a hand-loaded, uneven edge
    // instead of the clean contour of ordinary typesetting.
    lines.forEach((line, index) => {
      const baseline = lineBaseline(scene, index);
      const x = width / 2;
      ctx.save();
      ctx.translate(x, baseline);
      ctx.rotate(Math.sin(index * 7.3 + line.length) * 0.012);
      ctx.translate(-x, -baseline);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(2, sizePx * 0.055);
      ctx.globalAlpha *= 0.22;
      ctx.strokeText(line, x + sizePx * 0.012, baseline + sizePx * 0.012);
      ctx.globalAlpha *= 1.9;
      ctx.fillStyle = ink;
      ctx.fillText(line, x, baseline);
      ctx.restore();
    });

    // Sparse, short bristle skips are clipped to the actual letterforms.
    const surface = textureCanvas(width, height);
    if (surface && texture > 0) {
      const { canvas, ctx: grain, mask, maskCtx } = surface;
      grain.clearRect(0, 0, width, height);
      maskCtx.clearRect(0, 0, width, height);
      maskCtx.font = ctx.font;
      maskCtx.textAlign = 'center';
      maskCtx.textBaseline = 'alphabetic';
      maskCtx.fillStyle = '#fff';
      lines.forEach((line, index) => maskCtx.fillText(line, width / 2, lineBaseline(scene, index)));
      grain.save();
      grain.globalAlpha = 0.18 + texture * 0.5;
      const top = scene.anchor - scene.lineHeightPx * lines.length * 0.62;
      const bottom = scene.anchor + scene.lineHeightPx * lines.length * 0.48;
      for (let i = 0; i < Math.round(width * height / 950); i += 1) {
        const x = hash(i * 13.17 + 2) * width;
        const y = top + hash(i * 29.31 + 8) * Math.max(1, bottom - top);
        const length = sizePx * (0.012 + hash(i * 41.9) * 0.09);
        grain.fillStyle = i % 4 === 0 ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.7)';
        grain.fillRect(x, y, length, Math.max(0.7, sizePx * 0.006));
      }
      grain.globalCompositeOperation = 'destination-in';
      grain.drawImage(mask, 0, 0);
      grain.restore();
      ctx.save();
      ctx.globalAlpha *= texture;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(canvas, 0, 0);
      ctx.restore();
    }

    if (readBoolean(scene.frame.config, 'underline', true) && lines.length) {
      const last = lines.length - 1;
      const baseline = lineBaseline(scene, last);
      const textWidth = lineWidth(scene, lines[last]!);
      const startX = width / 2 - textWidth * 0.43;
      const endX = width / 2 + textWidth * 0.48;
      const y = baseline + sizePx * 0.26;
      const reveal = reduced ? 1 : clamp((scene.t - 0.22) / 0.62);
      if (reveal > 0) {
        ctx.save();
        ctx.globalAlpha *= pulse * reveal;
        ctx.strokeStyle = ink;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = sizePx * 0.14;
        ctx.beginPath();
        ctx.moveTo(startX, y - sizePx * 0.02);
        ctx.quadraticCurveTo(width / 2 - textWidth * 0.02, y + sizePx * 0.48, endX, y + sizePx * 0.13);
        ctx.stroke();
        ctx.strokeStyle = withAlpha('#fff', 0.56);
        ctx.lineWidth = sizePx * 0.022;
        ctx.beginPath();
        ctx.moveTo(startX + sizePx * 0.08, y - sizePx * 0.04);
        ctx.quadraticCurveTo(width / 2, y + sizePx * 0.39, endX - sizePx * 0.06, y + sizePx * 0.1);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  },
});
