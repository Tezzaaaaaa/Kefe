/**
 * Echo Dash: each line shoots across the frame and lands softly, dragging a
 * white, yellow, pink and violet echo of itself behind.
 *
 * The echo is the line redrawn where it was a few milliseconds earlier, so the
 * trail stretches with speed and folds away as the words settle. Each lyric
 * line gets a stable, varied travel direction, with the echo always trailing
 * behind the moving text. Easing and ramp were measured from a GIF.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { drawTrackedText, fontSpec, measureTracked } from '@/engine/text';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { prepareLine } from '../shared';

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

export const ECHO_DASH_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'echo-dash',
  name: 'Echo Dash',
  description: 'Bold geometric caps that dash side to side with a warm colour echo trailing behind.',
  category: 'Typography',
  fontStack: STACK,
  previewCycle: 4,
  controls: [
    { key: 'backdrop', label: 'Backdrop', type: 'select', default: 'black', options: [{ value: 'black', label: 'Charcoal' }, { value: 'overlay', label: 'Over background' }] },
    { key: 'travel', label: 'Travel time', type: 'slider', min: 0.6, max: 3, step: 0.1, default: TRAVEL_SECONDS, format: (v: number) => `${v.toFixed(1)}s` },
    { key: 'trail', label: 'Trail length', type: 'slider', min: 0, max: 2.5, step: 0.05, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { backdrop: 'black', travel: TRAVEL_SECONDS, trail: 1 },
  draw(frame) {
    const { ctx, width, height, typography, reduceMotion, line } = frame;
    ensureStackLoaded(STACK);
    if (readString(frame.config, 'backdrop', 'black') === 'black') {
      ctx.fillStyle = '#151515';
      ctx.fillRect(0, 0, width, height);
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
    const fit = Math.min(1, (width * 0.6) / measure(layout.sizePx), (height * 0.8) / (layout.sizePx * 1.05 * layout.lines.length));
    const size = layout.sizePx * fit;
    const block = measure(size);
    const step = size * 1.05;
    const top = Math.max(height * 0.08, Math.min(height * 0.92 - step * layout.lines.length, prepared.anchor - (step * layout.lines.length) / 2));

    const travel = Math.max(0.5, Math.min(readNumber(frame.config, 'travel', TRAVEL_SECONDS), prepared.lineDuration * 0.85));
    // Use a stable integer hash so directions feel varied, but never flicker
    // or change while a line is animating. The echo follows positionAt, so its
    // glow naturally trails on the correct side in either direction.
    const directionHash = Math.imul(line.index + 1, 0x45d9f3b);
    const leftward = ((directionHash >>> 16) & 1) === 1;
    const start = width * MARGIN;
    const distance = Math.max(0, width - start * 2 - block);
    const positionAt = (elapsed: number) => {
      const eased = reduceMotion ? 1 : dashEase(elapsed / travel);
      return start + distance * (leftward ? 1 - eased : eased);
    };
    const drawAt = (x: number, colour: string) => {
      layout.lines.forEach((text, index) => {
        drawTrackedText(ctx, text, x, top + step * index + size * 0.87, size * TRACKING, 'left', colour);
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
    const echoes: [number, number][] = [];
    for (let age = 3; age < last; age += 4) {
      const x = positionAt(prepared.elapsed - (age * stretch) / 1000);
      if (Math.abs(x - drawn) < 0.75) continue;
      drawn = x;
      echoes.push([x, age]);
    }
    // At speed the lead turns translucent and the newest echoes warm to
    // yellow, standing in for motion blur.
    const smear = Math.min(1, Math.abs(lead - positionAt(prepared.elapsed - 0.035)) / (size * 0.5));
    for (let i = echoes.length - 1; i >= 0; i -= 1) drawAt(echoes[i]![0], echoColour(echoes[i]![1] + smear * 16));
    ctx.globalAlpha *= 1 - smear * 0.8;
    drawAt(lead, '#ffffff');
    ctx.restore();
  },
};
