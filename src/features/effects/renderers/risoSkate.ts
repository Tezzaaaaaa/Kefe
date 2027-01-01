/**
 * Riso Skate: two-drum risograph lettering in Risaltyp (gluk, SIL OFL).
 *
 * Motion ("skid and register"): each word skids down the italic slant from the
 * open side, shears past its mark and springs back while the pink and blue plates trail it by different
 * amounts, then lock into register. Beats knock the plates loose; at the end of
 * the line the words skate off last-first and the plates split. Everything is a pure
 * function of time and audio, so exports match the preview.
 *
 * Words are drawn whole so the face keeps its ligatures and contextual alternates.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { alignmentX, hashNoise, prepareLine } from '../shared';
import { paperTooth, shadeHex, softVignette } from '../premiumFinish';

const STACK = '"Risaltyp", "Playfair Display", Georgia, serif';
const PAPER = '#f3ecdc';

const INKS = [
  { id: 'classic', name: 'Fluoro pink + blue', a: '#ff48b0', b: '#0078bf' },
  { id: 'sunset', name: 'Orange + purple', a: '#ff6c2f', b: '#765ba7' },
  { id: 'pool', name: 'Teal + red', a: '#00a5a5', b: '#f15060' },
];

/** Slope of the skid: how far a word rises per unit it travels across. */
const RISE = 0.34;

/** Damped spring from 0 to 1 that overshoots once. */
export function skid(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1.1) return 1;
  return 1 - Math.exp(-7.2 * t) * Math.cos(10.5 * t);
}

const tiles = new Map<string, HTMLCanvasElement | null>();

/** Speckled ink tile: a riso drum never lays down a perfectly solid colour. */
function inkFill(ctx: CanvasRenderingContext2D, colour: string, grain: number): CanvasPattern | string {
  const key = `${colour}|${grain.toFixed(2)}`;
  if (!tiles.has(key)) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 192;
    const t = tile.getContext('2d');
    if (t) {
      t.fillStyle = colour;
      t.fillRect(0, 0, 192, 192);
      t.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 5200 * grain; i += 1) {
        t.globalAlpha = 0.25 + hashNoise(i + 0.3) * 0.65;
        const size = 0.8 + hashNoise(i + 0.7) * 1.6;
        t.fillRect(hashNoise(i) * 192, hashNoise(i + 9.1) * 192, size, size);
      }
    }
    tiles.set(key, t ? tile : null);
  }
  const tile = tiles.get(key);
  return (tile && ctx.createPattern(tile, 'repeat')) || colour;
}

/** Seconds since each word was sung, or a short stagger when the song has no word timing. */
function wordClocks(frame: LyricFrame, count: number, elapsed: number, duration: number): number[] {
  const timed = frame.line.wordElapsedMs;
  if (timed && timed.length === count) return timed.map((ms) => ms / 1000);
  const step = Math.min(0.22, (duration * 0.5) / Math.max(1, count));
  return Array.from({ length: count }, (_, i) => elapsed - i * step);
}

export const RISO_SKATE_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'riso-skate',
  name: 'Riso Skate',
  description: 'Risaltyp italics in two riso inks: words skid in along the slant and snap into register.',
  category: 'Typography',
  fontStack: STACK,
  wordSync: true,
  previewCycle: 3.2,
  controls: [
    { key: 'ink', label: 'Inks', type: 'select', default: 'classic', options: INKS.map((i) => ({ value: i.id, label: i.name })) },
    { key: 'stage', label: 'Stage', type: 'select', default: 'paper', options: [{ value: 'paper', label: 'Riso paper' }, { value: 'clear', label: 'Over background' }] },
    { key: 'skid', label: 'Skid', type: 'slider', min: 0, max: 1.5, step: 0.05, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'offset', label: 'Misregister', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.4, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'grain', label: 'Ink grain', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.5, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { ink: 'classic', stage: 'paper', skid: 1, offset: 0.4, grain: 0.5 },
  draw(frame) {
    const { ctx, width, height, audio, reduceMotion, typography } = frame;
    ensureStackLoaded(STACK);
    const paper = readString(frame.config, 'stage', 'paper') === 'paper';
    if (paper) {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, shadeHex(PAPER, 0.04));
      grad.addColorStop(1, shadeHex(PAPER, -0.06));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      paperTooth(ctx, width, height, 7, Math.round(500 + readNumber(frame.config, 'grain', 0.5) * 1000), 0.055);
    }
    const prepared = prepareLine(frame, { fontStack: STACK, sizeMultiplier: 3.6, maxWidthFraction: 0.78, maxLines: 3 });
    if (!prepared.visible || typeof document === 'undefined') return;
    const rows = prepared.layout.lines.map((line) => line.split(/\s+/).filter(Boolean));
    const total = rows.reduce((sum, row) => sum + row.length, 0);
    if (!total) return;

    const ink = INKS.find((i) => i.id === readString(frame.config, 'ink', 'classic')) ?? INKS[0]!;
    const travel = reduceMotion ? 0 : readNumber(frame.config, 'skid', 1);
    const offset = readNumber(frame.config, 'offset', 0.4);
    const grain = readNumber(frame.config, 'grain', 0.5);
    const clocks = wordClocks(frame, total, prepared.elapsed, prepared.lineDuration);

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // Measure at the laid-out size, then shrink so swashes never clip.
    let size = prepared.layout.sizePx;
    ctx.font = `400 ${size}px ${STACK}`;
    const widest = Math.max(...rows.map((row) => ctx.measureText(row.join(' ')).width));
    size *= Math.min(1, (width * 0.82) / Math.max(1, widest), (height * 0.74) / (rows.length * size * 1.12));
    ctx.font = `400 ${size}px ${STACK}`;
    const space = ctx.measureText(' ').width;
    const rowHeight = size * 1.12;
    const top = prepared.anchor - (rowHeight * rows.length) / 2;
    const x = alignmentX(typography.align, width);
    const faceA = inkFill(ctx, ink.a, grain);
    const faceB = inkFill(ctx, ink.b, grain);
    const exit = reduceMotion ? 0 : Math.max(0, Math.min(1, 1 - prepared.remaining / 0.3));
    const kick = reduceMotion ? 0 : audio.beat * 0.6 + audio.bass * 0.25;

    let n = 0;
    rows.forEach((row, r) => {
      const widths = row.map((word) => ctx.measureText(word).width);
      const full = widths.reduce((sum, w) => sum + w + space, -space);
      let cursor = typography.align === 'center' ? x - full / 2 : typography.align === 'right' ? x - full : x;
      const baseline = top + rowHeight * r + size * 0.84;
      row.forEach((word, w) => {
        const i = n;
        n += 1;
        const wide = widths[w]!;
        const centre = cursor + wide / 2;
        cursor += wide + space;
        const t = clocks[i]!;
        if (!reduceMotion && t <= 0) return;

        const arrive = reduceMotion ? 1 : skid(t);
        // Last word leaves first, so nobody skates through a neighbour.
        const leave = Math.max(0, Math.min(1, exit * 1.6 - ((total - 1 - i) / total) * 0.6)) ** 2;
        const along = (1 - arrive) * size * 1.5 * travel + leave * size * 2.6 * travel;
        const speed = reduceMotion ? 0 : (skid(t + 0.016) - skid(t - 0.016)) / 0.032;
        const shear = Math.max(-0.5, Math.min(0.5, speed * 0.075 * travel + leave * 0.45));
        const alpha = (reduceMotion ? 1 : Math.min(1, t / 0.08)) * (1 - leave);
        // Plates sit apart while the word moves and settle once it stops.
        const loose = reduceMotion ? 0 : Math.exp(-3.6 * t) * 5 + leave * 5;
        const gap = size * offset * (0.075 + loose * 0.07 + kick * 0.045);
        const jitter = hashNoise(i + 2) * Math.PI * 2;

        const plate = (dx: number, dy: number, fill: string | CanvasPattern) => {
          ctx.save();
          ctx.translate(centre + along + dx, baseline - along * RISE + dy);
          ctx.transform(1, 0, -shear, 1, 0, 0);
          ctx.fillStyle = fill;
          ctx.fillText(word, -wide / 2, 0);
          ctx.restore();
        };

        ctx.save();
        ctx.globalAlpha *= alpha;
        // Inks overprint on paper; over footage they stack behind a paper face.
        if (paper) ctx.globalCompositeOperation = 'multiply';
        plate(-gap * (1 + Math.cos(jitter) * 0.3), gap * 0.55, faceB);
        plate(gap * (0.35 + Math.sin(jitter) * 0.2), -gap * 0.3, faceA);
        if (!paper) plate(0, 0, PAPER);
        ctx.restore();
      });
    });
    if (paper) softVignette(ctx, width, height, 0.12);
    ctx.restore();
  },
};
