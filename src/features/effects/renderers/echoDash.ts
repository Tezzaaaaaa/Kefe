/**
 * Echo Dash: each line shoots across the frame and lands softly, dragging a
 * white, yellow, pink and violet echo of itself behind.
 *
 * The echo is the line redrawn where it was a few milliseconds earlier, so the
 * trail stretches with speed and folds away as the words settle. Each lyric
 * line gets a stable travel direction (across, up, down or diagonal), with the
 * echo always trailing behind the moving text. Easing and ramp were measured from a GIF.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { drawTrackedText, fontSpec, measureTracked } from '@/engine/text';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { prepareLine } from '../shared';
import { hairlineFrame, paperTooth, radialPool } from '../premiumFinish';

const STACK = '"Jost", Futura, "Century Gothic", sans-serif';
/** Longest crossing, in seconds. Short lines cross faster. */
const TRAVEL_SECONDS = 2;
/** Space kept at either side, as a share of the frame width. */
const MARGIN = 0.073;
/** Extra letter spacing, in ems. */
const TRACKING = 0.1;

/** Echo colour by age, in milliseconds behind the lead at full travel time. */
const RAMP: [number, number, number, number, number][] = [
  [0, 255, 255, 255, 1],
  [10, 255, 253, 170, 1],
  [22, 254, 244, 15, 1],
  [40, 253, 160, 66, 1],
  [66, 246, 69, 143, 1],
  [90, 207, 38, 172, 1],
  [125, 141, 14, 184, 1],
  [145, 107, 8, 171, 1],
  [185, 74, 11, 131, 0.95],
  [225, 46, 15, 84, 0.85],
  [300, 30, 18, 48, 0],
];

export function echoColour(ms: number): string {
  const age = Math.min(ms, RAMP[RAMP.length - 1]![0]);
  const next = Math.max(1, RAMP.findIndex((stop) => stop[0] >= age));
  const a = RAMP[next - 1]!;
  const b = RAMP[next]!;
  const t = Math.max(0, Math.min(1, (age - a[0]) / (b[0] - a[0])));
  const [r, g, blue] = [1, 2, 3].map((i) => Math.round(a[i]! + (b[i]! - a[i]!) * t));
  return `rgba(${r},${g},${blue},${(a[4] + (b[4] - a[4]) * t).toFixed(3)})`;
}

/** cubic-bezier(0.34, 0, 0, 1): a short wind-up, a dash and a long glide. */
export function dashEase(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 24; i += 1) {
    const s = (low + high) / 2;
    if (3 * (1 - s) * (1 - s) * s * 0.34 + s * s * s < x) low = s;
    else high = s;
  }
  const s = (low + high) / 2;
  return 3 * (1 - s) * s * s + s * s * s;
}

/** Heading of each dash as [x, y] signs. */
export const DASH_DIRECTIONS: Record<string, [number, number]> = {
  right: [1, 0],
  left: [-1, 0],
  down: [0, 1],
  up: [0, -1],
  'down-right': [1, 1],
  'up-left': [-1, -1],
  'down-left': [-1, 1],
  'up-right': [1, -1],
};

/** "Mixed" walks all eight headings, never repeating one back to back. */
export function dashHeading(choice: string, lineIndex: number): [number, number] {
  const fixed = DASH_DIRECTIONS[choice];
  if (fixed) return fixed;
  const all = Object.values(DASH_DIRECTIONS);
  return all[(Math.max(0, lineIndex) * 3) % all.length]!;
}

export const ECHO_DASH_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'echo-dash',
  name: 'Echo Dash',
  description: 'Bold geometric caps that dash across, up, down or diagonally with a warm colour echo trailing behind.',
  category: 'Typography',
  fontStack: STACK,
  previewCycle: 4,
  controls: [
    { key: 'backdrop', label: 'Backdrop', type: 'select', default: 'black', options: [{ value: 'black', label: 'Charcoal' }, { value: 'overlay', label: 'Over background' }] },
    { key: 'direction', label: 'Direction', type: 'select', default: 'mixed', options: [
      { value: 'mixed', label: 'Mixed (every way)' },
      { value: 'right', label: 'Left to right' },
      { value: 'left', label: 'Right to left' },
      { value: 'down', label: 'Top to bottom' },
      { value: 'up', label: 'Bottom to top' },
      { value: 'down-right', label: 'Diagonal down right' },
      { value: 'down-left', label: 'Diagonal down left' },
      { value: 'up-right', label: 'Diagonal up right' },
      { value: 'up-left', label: 'Diagonal up left' },
    ] },
    { key: 'travel', label: 'Travel time', type: 'slider', min: 0.6, max: 3, step: 0.1, default: TRAVEL_SECONDS, format: (v: number) => `${v.toFixed(1)}s` },
    { key: 'trail', label: 'Trail length', type: 'slider', min: 0, max: 2.5, step: 0.05, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { backdrop: 'black', direction: 'mixed', travel: TRAVEL_SECONDS, trail: 1 },
  draw(frame) {
    const { ctx, width, height, typography, reduceMotion, line } = frame;
    ensureStackLoaded(STACK);
    const charcoal = readString(frame.config, 'backdrop', 'black') === 'black';
    if (charcoal) {
      radialPool(ctx, width, height, [[0, '#262626'], [0.55, '#171717'], [1, '#0c0c0c']], 0.5, 0.44, 0.85);
      paperTooth(ctx, width, height, 3, 700, 0.05, '255,255,255');
    }

    // Wrapped narrower than the frame so there is always room to travel.
    const prepared = prepareLine(
      { ...frame, typography: { ...typography, casing: 'upper', weight: 700 } },
      { maxWidthFraction: 0.5, maxLines: 4, sizeMultiplier: 2, fontStack: STACK },
    );
    if (!prepared.visible) return;

    const { layout } = prepared;
    const measure = (size: number) => {
      ctx.font = fontSpec(size, 700, STACK);
      return Math.max(1, ...layout.lines.map((text) => measureTracked(ctx, text, size * TRACKING).width));
    };
    const [dx, dy] = dashHeading(readString(frame.config, 'direction', 'mixed'), line.index);
    // Vertical dashes need a shorter block so there is height left to cross.
    const fit = Math.min(1, (width * 0.6) / measure(layout.sizePx), (height * (dy ? 0.5 : 0.8)) / (layout.sizePx * 1.05 * layout.lines.length));
    const size = layout.sizePx * fit;
    const block = measure(size);
    const step = size * 1.05;
    const top = Math.max(height * 0.08, Math.min(height * 0.92 - step * layout.lines.length, prepared.anchor - (step * layout.lines.length) / 2));

    const travel = Math.max(0.5, Math.min(readNumber(frame.config, 'travel', TRAVEL_SECONDS), prepared.lineDuration * 0.85));
    // A heading with no sideways part stays centred; one with no vertical part
    // stays on the typography anchor. Otherwise it crosses margin to margin.
    const along = (sign: number, low: number, high: number, rest: number, eased: number) =>
      (sign === 0 ? rest : low + (high - low) * (sign > 0 ? eased : 1 - eased));
    const left = width * MARGIN;
    const right = Math.max(left, width - left - block);
    const upper = height * 0.08;
    const lower = Math.max(upper, height * 0.92 - step * layout.lines.length);
    const positionAt = (elapsed: number): [number, number] => {
      const eased = reduceMotion ? 1 : dashEase(elapsed / travel);
      return [along(dx, left, right, (width - block) / 2, eased), along(dy, upper, lower, top, eased)];
    };
    const apart = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const drawAt = ([x, y]: [number, number], colour: string) => {
      layout.lines.forEach((text, index) => {
        drawTrackedText(ctx, text, x, y + step * index + size * 0.87, size * TRACKING, 'left', colour);
      });
    };

    ctx.save();
    ctx.font = fontSpec(size, 700, STACK);
    ctx.globalAlpha *= Math.max(0, Math.min(1, prepared.remaining / 0.15));
    const lead = positionAt(prepared.elapsed);
    // Ages scale with the crossing, so quick lines keep the same trail shape.
    const stretch = readNumber(frame.config, 'trail', 1) * (travel / TRAVEL_SECONDS);
    const last = RAMP[RAMP.length - 1]![0];
    let drawn = lead;
    const echoes: [[number, number], number][] = [];
    for (let age = 3; age < last; age += 4) {
      const at = positionAt(prepared.elapsed - (age * stretch) / 1000);
      if (apart(at, drawn) < 0.75) continue;
      drawn = at;
      echoes.push([at, age]);
    }
    // At speed the lead turns translucent and the newest echoes warm to
    // yellow, standing in for motion blur.
    const smear = Math.min(1, apart(lead, positionAt(prepared.elapsed - 0.035)) / (size * 0.5));
    for (let i = echoes.length - 1; i >= 0; i -= 1) drawAt(echoes[i]![0], echoColour(echoes[i]![1] + smear * 16));
    ctx.globalAlpha *= 1 - smear * 0.8;
    drawAt(lead, '#ffffff');
    ctx.restore();
    if (charcoal) hairlineFrame(ctx, width, height, 'rgba(255,255,255,0.08)');
  },
};
