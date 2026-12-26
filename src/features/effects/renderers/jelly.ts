/**
 * Jelly: fat glossy 3D letters that drop in, wobble and bounce to the beat.
 *
 * Motion is a pure function of time and audio, so exports match the preview.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { alignmentX, prepareLine } from '../shared';

const STACK = '"Archivo Black", "Anton", Impact, sans-serif';

/** [highlight, body, shade] */
const PALETTES: { id: string; name: string; tones: [string, string, string][] }[] = [
  { id: 'blue', name: 'Blueberry', tones: [['#9fd0ff', '#1f6fe5', '#0b327f']] },
  { id: 'cherry', name: 'Cherry', tones: [['#ffb0b8', '#e5263f', '#7d0a1d']] },
  { id: 'lime', name: 'Lime', tones: [['#eaffa6', '#63c51d', '#24600a']] },
  { id: 'grape', name: 'Grape', tones: [['#dfc0ff', '#8a3ee0', '#3d1374']] },
  {
    id: 'candy',
    name: 'Candy mix',
    tones: [
      ['#9fd0ff', '#1f6fe5', '#0b327f'],
      ['#ffb0b8', '#e5263f', '#7d0a1d'],
      ['#ffe59a', '#f2a30f', '#8a4a00'],
      ['#eaffa6', '#63c51d', '#24600a'],
    ],
  },
];

/** Damped wobble that starts at 1 and settles to 0. */
const wobble = (t: number) => (t <= 0 ? 1 : Math.exp(-t * 5) * Math.cos(t * 17));

function drawLetter(
  frame: LyricFrame,
  glyph: string,
  size: number,
  tones: [string, string, string],
  gloss: number,
): void {
  const { ctx } = frame;
  const [light, body, shade] = tones;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const puff = size * 0.075;

  // Extruded sides, back to front.
  ctx.strokeStyle = shade;
  ctx.fillStyle = shade;
  ctx.lineWidth = puff;
  for (let i = 5; i >= 1; i -= 1) {
    const d = (i / 5) * size * 0.09;
    ctx.strokeText(glyph, d * 0.35, d);
    ctx.fillText(glyph, d * 0.35, d);
  }

  const face = ctx.createLinearGradient(0, -size * 0.78, 0, size * 0.06);
  face.addColorStop(0, light);
  face.addColorStop(0.45, body);
  face.addColorStop(1, shade);
  ctx.strokeStyle = face;
  ctx.fillStyle = face;
  ctx.strokeText(glyph, 0, 0);
  ctx.fillText(glyph, 0, 0);

  // Wet specular: thinner offset passes read as a rounded surface.
  ctx.save();
  ctx.globalAlpha *= 0.3 * gloss;
  ctx.fillStyle = light;
  ctx.fillText(glyph, -size * 0.008, -size * 0.022);
  ctx.restore();
  ctx.fillStyle = face;
  ctx.fillText(glyph, size * 0.006, size * 0.004);
  ctx.save();
  ctx.globalAlpha *= 0.85 * gloss;
  ctx.fillStyle = '#ffffff';
  const half = ctx.measureText(glyph).width / 2;
  ctx.beginPath();
  ctx.ellipse(-half * 0.42, -size * 0.6, size * 0.075, size * 0.035, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-half * 0.55, -size * 0.49, size * 0.017, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export const JELLY_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'jelly',
  name: 'Jelly',
  description: 'Squishy glossy 3D letters that drop in, wobble and bounce to the music.',
  category: 'Kinetic',
  fontStack: STACK,
  controls: [
    { key: 'palette', label: 'Flavour', type: 'select', default: 'blue', options: PALETTES.map((p) => ({ value: p.id, label: p.name })) },
    { key: 'stage', label: 'Stage', type: 'select', default: 'cream', options: [{ value: 'cream', label: 'Cream' }, { value: 'none', label: 'Over background' }] },
    { key: 'squish', label: 'Squish', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.55, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'gloss', label: 'Gloss', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.75, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { palette: 'blue', stage: 'cream', squish: 0.55, gloss: 0.75 },
  draw(frame) {
    const { ctx, width, height, audio, time, reduceMotion, typography } = frame;
    ensureStackLoaded(STACK);
    if (readString(frame.config, 'stage', 'cream') === 'cream') {
      ctx.fillStyle = '#f7f5f0';
      ctx.fillRect(0, 0, width, height);
    }
    const prepared = prepareLine(frame, { maxWidthFraction: 0.74, maxLines: 3, sizeMultiplier: 2.4, fontStack: STACK });
    if (!prepared.visible) return;
    const { layout } = prepared;
    const size = layout.sizePx;
    const squish = readNumber(frame.config, 'squish', 0.55);
    const gloss = readNumber(frame.config, 'gloss', 0.75);
    const tones = (PALETTES.find((p) => p.id === readString(frame.config, 'palette', 'blue')) ?? PALETTES[0]!).tones;
    const top = prepared.anchor - layout.totalHeight / 2;
    const x = alignmentX(typography.align, width);
    const tracking = layout.trackingPx + size * 0.07;

    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, prepared.remaining / 0.2));
    ctx.font = `400 ${size}px ${STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const stagger = Math.min(0.04, (prepared.lineDuration * 0.25) / Math.max(1, prepared.text.length));
    let n = 0;
    layout.lines.forEach((text, row) => {
      const glyphs = Array.from(text);
      const widths = glyphs.map((g) => ctx.measureText(g).width);
      const full = widths.reduce((sum, w) => sum + w + tracking, -tracking);
      // Tracking is widened for the puffy outline, so refit the row.
      const fit = Math.min(1, (width * 0.86) / Math.max(1, full));
      let cursor = typography.align === 'center' ? x - (full * fit) / 2 : typography.align === 'right' ? x - full * fit : x;
      const baseline = top + layout.lineHeightPx * (row + 0.5) + size * 0.34;
      glyphs.forEach((glyph, i) => {
        const w = widths[i]!;
        const centre = cursor + (w / 2) * fit;
        cursor += (w + tracking) * fit;
        if (!glyph.trim()) return;
        const local = prepared.elapsed - n * stagger;
        n += 1;
        if (!reduceMotion && local < 0) return;
        const drop = reduceMotion ? 1 : Math.min(1, local / 0.18);
        const landed = reduceMotion ? 0 : wobble(local - 0.18) * (local > 0.18 ? 1 : 0);
        const groove = reduceMotion ? 0 : Math.sin(time * 7 - n * 0.7);
        const stretch = squish * (landed * -0.4 + audio.beat * 0.22 + groove * (0.03 + audio.bass * 0.09));
        const hop = reduceMotion ? 0 : Math.max(0, groove) * audio.bass * squish * size * 0.16;
        ctx.save();
        ctx.translate(centre, baseline - (1 - drop * drop) * size * 0.4 - hop);
        ctx.rotate(reduceMotion ? 0 : Math.sin(time * 3 + n * 2.1) * 0.06 * squish + landed * 0.12 * (n % 2 ? 1 : -1) * squish);
        const grow = fit * (0.3 + 0.7 * drop);
        ctx.scale(grow * (1 - stretch * 0.7), grow * (1 + stretch));
        drawLetter(frame, glyph, size, tones[(n - 1) % tones.length]!, gloss);
        ctx.restore();
      });
    });
    ctx.restore();
  },
};
