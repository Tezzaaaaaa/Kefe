/**
 * Dry Brush — hog-bristle impasto lettering on a jet-black (or gallery-white)
 * stage, rebuilt from the upgraded Dry Brush studio engine.
 *
 * Every glyph is a hand-built expressive skeleton painted through the
 * heightfield bristle renderer in `strokeEngine.ts`: parallel furrows, dry
 * split tails, press-and-lift beads and titanium-white crests falling into
 * charcoal valleys, lit from the chosen angle. The lyric "BE FREE!" gets the
 * bespoke traced hero composition; any other line lays out from the full
 * 80-glyph library with per-character bounce and tilt. The optional underline
 * is a creamy dry-tipped sweep. Painting is cached per parameter set, and the
 * demo-beat toggle scales/ tilts the finished layer around the stage centre
 * exactly as the studio composited it.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber } from '@/engine/contracts';
import {
  buildBeFreeHeroStrokes,
  buildCustomTextStrokes,
  buildUnderlineStroke,
  clampNum,
  renderImpastoStroke,
  surface,
  type Stroke,
} from './strokeEngine';
import { radialPool } from '../../premiumFinish';

interface BrushParams {
  text: string;
  tiltBounce: number;
  bristleDepth: number;
  thickness: number;
  dryness: number;
  lightAngle: number;
  seed: number;
  underline: boolean;
  invert: boolean;
}

let cached: { key: string; canvas: HTMLCanvasElement; count: number } | null = null;

function getDryBrushLayer(w: number, h: number, p: BrushParams): { canvas: HTMLCanvasElement; count: number } {
  const key = [
    w,
    h,
    p.text,
    p.bristleDepth.toFixed(2),
    p.thickness.toFixed(2),
    p.dryness.toFixed(2),
    p.tiltBounce.toFixed(2),
    Math.round(p.lightAngle),
    Math.round(p.seed),
    p.underline ? 1 : 0,
    p.invert ? 1 : 0,
  ].join('|');
  if (cached && cached.key === key) return cached;

  const paint = surface(w, h);
  const pCtx = paint.getContext('2d');
  const shadowCanvas = surface(2, 2);
  const shadowCtx = shadowCanvas.getContext('2d');
  const strokeCanvas = surface(2, 2);
  const strokeCtx = strokeCanvas.getContext('2d');
  const temp = surface(w, h);
  const tCtx = temp.getContext('2d');

  if (pCtx && tCtx && shadowCtx && strokeCtx) {
    const minDim = Math.min(w, h);
    const worldScale = minDim / 1000;
    const offsetX = (w - 1000 * worldScale) * 0.5;
    const offsetY = (h - 1000 * worldScale) * 0.5;
    const clean = p.text.trim().toUpperCase().replace(/\s+/g, ' ');
    const isHero = clean === 'BE FREE!';
    const strokes: Stroke[] = isHero
      ? buildBeFreeHeroStrokes()
      : buildCustomTextStrokes(p.text, p.tiltBounce, Math.round(p.seed));
    if (p.underline) strokes.push(buildUnderlineStroke(isHero));

    const opts = {
      worldScale,
      offsetX,
      offsetY,
      bristleDepth: p.bristleDepth,
      thickness: p.thickness,
      dryness: p.dryness,
      lightRad: (p.lightAngle * Math.PI) / 180,
      seed: Math.round(p.seed),
      invert: p.invert,
      shadowCanvas,
      shadowCtx,
      strokeCanvas,
      strokeCtx,
    };
    for (const stroke of strokes) renderImpastoStroke(tCtx, stroke, opts);

    const heroTiltRad = isHero ? (p.tiltBounce - 0.72) * 0.14 : 0;
    pCtx.save();
    if (Math.abs(heroTiltRad) > 0.001) {
      pCtx.translate(w * 0.5, h * 0.5);
      pCtx.rotate(heroTiltRad);
      pCtx.translate(-w * 0.5, -h * 0.5);
    }
    pCtx.drawImage(temp, 0, 0);
    pCtx.restore();
    cached = { key, canvas: paint, count: strokes.length };
    return cached;
  }
  cached = { key, canvas: paint, count: 0 };
  return cached;
}

export const DRY_BRUSH_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'dry-brush',
  name: 'Dry Brush',
  description:
    'Expressive hog-bristle impasto lettering: dry-split bristle furrows, titanium-white crests and a sweeping dry-tipped underline, painted natively from hand-built stroke skeletons on black or gallery white.',
  category: 'Handwriting & Ink',
  previewCycle: 3.2,
  controls: [
    { key: 'bristleDepth', label: 'Bristle depth', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.8, group: 'Impasto' },
    { key: 'thickness', label: 'Paint thickness', type: 'slider', min: 0.55, max: 1.5, step: 0.01, default: 1, group: 'Impasto' },
    { key: 'dryness', label: 'Dryness', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.56, group: 'Impasto' },
    { key: 'lightAngle', label: 'Light angle', type: 'slider', min: 0, max: 360, step: 1, default: 316, group: 'Impasto' },
    { key: 'seed', label: 'Seed', type: 'slider', min: 1, max: 60, step: 1, default: 14, group: 'Impasto' },
    { key: 'underline', label: 'Sweeping underline', type: 'switch', default: false, group: 'Brushwork' },
    { key: 'tiltBounce', label: 'Tilt / bounce', type: 'slider', min: 0, max: 1.2, step: 0.01, default: 0.72, group: 'Motion' },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.55, max: 1.45, step: 0.01, default: 1, group: 'Motion' },
    { key: 'beat', label: 'Demo beat', type: 'switch', default: false, group: 'Motion' },
    { key: 'invert', label: 'Invert (gallery white)', type: 'switch', default: false, group: 'Stage' },
  ],
  defaultConfig: {
    bristleDepth: 0.8,
    thickness: 1,
    dryness: 0.56,
    lightAngle: 316,
    seed: 14,
    underline: false,
    tiltBounce: 0.72,
    scale: 1,
    beat: false,
    invert: false,
  },
  draw(frame) {
    const { ctx, width, height } = frame;
    const text = frame.line.text.trim();
    const invert = readBoolean(frame.config, 'invert', false);
    radialPool(ctx, width, height, invert
      ? [[0, '#ffffff'], [0.55, '#f4f3ef'], [1, '#e7e4dc']]
      : [[0, '#141416'], [0.6, '#050506'], [1, '#000000']]);
    if (!text || frame.line.upcoming) return;

    const params: BrushParams = {
      text: frame.line.text,
      tiltBounce: readNumber(frame.config, 'tiltBounce', 0.72),
      bristleDepth: readNumber(frame.config, 'bristleDepth', 0.8),
      thickness: readNumber(frame.config, 'thickness', 1),
      dryness: readNumber(frame.config, 'dryness', 0.56),
      lightAngle: readNumber(frame.config, 'lightAngle', 316),
      seed: Math.round(readNumber(frame.config, 'seed', 14)),
      underline: readBoolean(frame.config, 'underline', false),
      invert,
    };
    const layer = getDryBrushLayer(width, height, params);
    const beatOn = readBoolean(frame.config, 'beat', false) && !frame.reduceMotion;
    const beatPulse = beatOn ? clampNum(frame.audio.bass * 0.7 + frame.audio.beat * 0.5, 0, 1) : 0;
    const scale = readNumber(frame.config, 'scale', 1);
    const dynamicScale = scale * (1 + beatPulse * 0.055);
    const dynamicRot = beatPulse * 0.018 * (Math.sin(frame.time * 2.94) > 0 ? 1 : -1);
    ctx.save();
    ctx.translate(width * 0.5, height * 0.5);
    ctx.rotate(dynamicRot);
    ctx.scale(dynamicScale, dynamicScale);
    ctx.translate(-width * 0.5, -height * 0.5);
    ctx.drawImage(layer.canvas, 0, 0);
    ctx.restore();
  },
};
