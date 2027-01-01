/**
 * GSAP treatments.
 *
 * Unlike the poster treatments these paint no stage of their own, so they sit on
 * whatever background, footage or visualiser the project uses. Each plays once
 * per line: it enters, holds the finished line, and leaves before the next one.
 */
import type { LayerConfig } from '@/domain/project';
import {
  configFromControls,
  readBoolean,
  readNumber,
  type ControlDefinition,
  type ControlOption,
  type LyricFrame,
  type LyricRenderer,
} from '@/engine/contracts';
import { withAlpha } from '@/engine/text';
import { hashNoise } from '../../shared';
import { bounceEase, choreograph, delays, easing, fitSpans, type Order, type Spans } from './timeline';
import {
  castShadow,
  clearShadow,
  clipToBand,
  drawUnit,
  layoutType,
  SHADOW_REACH,
  type Pose,
  type Split,
  type TypeBlock,
  type TypeUnit,
} from './type';

/* ------------------------------------------------------------------ plumbing */

interface Cue {
  frame: LyricFrame;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  config: LayerConfig;
  /** Seconds into the line, held inside its length. */
  time: number;
  /** Length of the line in seconds. */
  total: number;
  color: string;
  accent: string;
  /** Onset pulse, 0..1, already scaled by the beat control. */
  beat: number;
}

type Place = Omit<Pose, 'alpha'>;
const HOME: Place = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
const REST: Pose = { ...HOME, alpha: 1 };

const seconds = (value: number): string => `${value.toFixed(1)} s`;
const mix = (from: number, to: number, amount: number): number => from + (to - from) * amount;

/** Shared by every duration slider; see `fitSpans`. */
const SHORTENED = 'Shortens by itself on quick lines.';

const ORDERS: Record<Order, string> = {
  start: 'First to last',
  end: 'Last to first',
  center: 'Centre out',
  edges: 'Edges in',
  random: 'Shuffled',
};

function options<Key extends string>(labels: Record<Key, string>): ControlOption[] {
  return (Object.entries(labels) as [Key, string][]).map(([value, label]) => ({ value, label }));
}

/** Read a select value, falling back when a saved project holds an unknown one. */
function choose<Key extends string>(
  config: LayerConfig,
  key: string,
  choices: Record<Key, unknown>,
  fallback: NoInfer<Key>,
): Key {
  const value = config[key];
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(choices, value) ? (value as Key) : fallback;
}

const beatControl: ControlDefinition = {
  key: 'beat',
  label: 'Beat response',
  type: 'slider',
  min: 0,
  max: 1,
  step: 0.05,
  default: 0.4,
};

/** Reduced motion replaces every choreography with one gentle fade in place. */
function playStill(cue: Cue): void {
  const block = layoutType(cue.frame, 'lines');
  if (!block) return;
  const { timeline, parts } = choreograph(`still|${cue.total.toFixed(3)}`, (tl) => {
    const line = { alpha: 0 };
    const spans = fitSpans(cue.total, 0.4, 0.3);
    tl.to(line, { alpha: 1, duration: spans.enter, ease: 'sine.out' }, 0);
    tl.to(line, { alpha: 0, duration: spans.exit, ease: 'sine.in' }, spans.exitAt);
    return line;
  });
  timeline.time(cue.time, true);
  castShadow(cue.frame, block.size);
  for (const unit of block.units) drawUnit(cue.ctx, block.size, unit, { ...REST, alpha: parts.alpha }, cue.color);
}

function treatment(definition: {
  id: string;
  name: string;
  description: string;
  controls: ControlDefinition[];
  /** Catalogue thumbnail loop length; showcase timing only, never the effect. */
  previewCycle?: number;
  play: (cue: Cue) => void;
}): LyricRenderer {
  const { play, ...rest } = definition;
  return {
    kind: 'lyric',
    category: 'Typography',
    ...rest,
    defaultConfig: configFromControls(definition.controls),
    draw(frame) {
      const { ctx, line, typography } = frame;
      if (line.upcoming || line.text.trim().length === 0) return;
      const total = Math.max(0.05, (line.endMs - line.startMs) / 1000);
      const cue: Cue = {
        frame,
        ctx,
        width: frame.width,
        height: frame.height,
        config: frame.config,
        time: Math.max(0, Math.min(total, frame.time - line.startMs / 1000)),
        total,
        color: typography.color,
        accent: typography.accentColor,
        beat: Math.max(0, Math.min(1, frame.audio.beat)) * readNumber(frame.config, 'beat', 0.4),
      };
      ctx.save();
      if (frame.reduceMotion) playStill(cue);
      else play(cue);
      ctx.restore();
    },
  };
}

/** Swell the whole block a little on each onset. */
function swell(cue: Cue, block: TypeBlock, amount = 0.06): void {
  if (cue.beat <= 0.001) return;
  const x = (block.left + block.right) / 2;
  const y = (block.top + block.bottom) / 2;
  const scale = 1 + cue.beat * amount;
  cue.ctx.translate(x, y);
  cue.ctx.scale(scale, scale);
  cue.ctx.translate(-x, -y);
}

/** Seconds between two ghosts of a trail, on a line that is not rushed. */
const GHOST_GAP = 0.035;

/**
 * Draw earlier moments of the line behind the current one, faintest first. The
 * trail fades as the line runs out, so none of it hangs over into the next.
 */
function drawTrail(cue: Cue, spans: Spans, ghosts: number, strength: number, drawAt: (at: number, opacity: number) => void): void {
  const gap = GHOST_GAP * spans.pace;
  const reach = ghosts * gap;
  // At rest the ghosts would sit unseen behind the type.
  if (ghosts === 0 || (cue.time > spans.enter + reach && cue.time < spans.exitAt)) return;
  const fade = Math.min(1, (cue.total - cue.time) / reach);
  for (let ghost = ghosts; ghost >= 1; ghost -= 1) drawAt(cue.time - ghost * gap, strength * fade * (1 - ghost / (ghosts + 1)));
}

/** Everything a build reads, joined into a cache key. */
const keyOf = (...values: (string | number | boolean)[]): string =>
  values.map((value) => (typeof value === 'number' ? value.toFixed(3) : String(value))).join('|');

/* -------------------------------------------------------------- choreography */

const SPLITS: Record<Split, string> = { letters: 'Letters', words: 'Words', lines: 'Rows' };

type Move = 'rise' | 'drop' | 'slide' | 'grow' | 'punch' | 'stand' | 'turn';
const MOVE_LABELS: Record<Move, string> = {
  rise: 'Rise',
  drop: 'Drop',
  slide: 'Slide',
  grow: 'Grow',
  punch: 'Punch in',
  stand: 'Stand up',
  turn: 'Turn',
};
/** Starting pose, in em for x and y. */
const MOVES: Record<Move, Partial<Place>> = {
  rise: { y: 1.35 },
  drop: { y: -1.35 },
  slide: { x: 2.8 },
  grow: { scaleX: 0, scaleY: 0 },
  punch: { scaleX: 2.8, scaleY: 2.8 },
  stand: { rotation: -88 },
  turn: { scaleX: 0 },
};

type Ease = 'expo' | 'power' | 'back' | 'elastic' | 'bounce' | 'steps';
const EASE_LABELS: Record<Ease, string> = {
  expo: 'Expo, fast then soft',
  power: 'Power, smooth',
  back: 'Back, overshoots',
  elastic: 'Elastic, springs',
  bounce: 'Bounce, lands hard',
  steps: 'Steps, stop motion',
};
const EASES: Record<Ease, string> = {
  expo: 'expo.out',
  power: 'power3.out',
  back: 'back.out(1.9)',
  elastic: 'elastic.out(1, 0.45)',
  bounce: 'bounce.out',
  steps: 'steps(6)',
};

type Exit = 'none' | 'lift' | 'fall' | 'slide' | 'shrink' | 'fade';
const EXIT_LABELS: Record<Exit, string> = {
  none: 'Stay on screen',
  lift: 'Lift away',
  fall: 'Fall away',
  slide: 'Slide off',
  shrink: 'Shrink',
  fade: 'Fade',
};
const EXITS: Record<Exit, Partial<Place>> = {
  none: {},
  lift: { y: -1.35 },
  fall: { y: 1.5, rotation: 18 },
  slide: { x: -2.8 },
  shrink: { scaleX: 0, scaleY: 0 },
  fade: {},
};

const choreography = treatment({
  id: 'gsap-choreography',
  name: 'Choreography',
  description: 'Your own entrance and exit: choose the split, move, ease and order, timed to each lyric line.',
  previewCycle: 3.2,
  controls: [
    { key: 'split', label: 'Split into', type: 'select', default: 'letters', options: options(SPLITS), group: 'Enter' },
    { key: 'move', label: 'Move', type: 'select', default: 'rise', options: options(MOVE_LABELS), group: 'Enter' },
    { key: 'ease', label: 'Ease', type: 'select', default: 'back', options: options(EASE_LABELS), group: 'Enter' },
    { key: 'order', label: 'Order', type: 'select', default: 'start', options: options(ORDERS), group: 'Enter' },
    { key: 'enter', label: 'Entrance', type: 'slider', min: 0.2, max: 3, step: 0.1, default: 1.2, format: seconds, hint: SHORTENED, group: 'Enter' },
    { key: 'stagger', label: 'Stagger', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.7, hint: 'How far apart the pieces start.', group: 'Enter' },
    { key: 'travel', label: 'Travel', type: 'slider', min: 0.25, max: 3, step: 0.05, default: 1, format: (value) => `${Math.round(value * 100)}%`, group: 'Enter' },
    { key: 'mask', label: 'Mask each row', type: 'switch', default: true, hint: 'Type appears from behind its own row.', group: 'Enter' },
    { key: 'exit', label: 'Exit', type: 'select', default: 'lift', options: options(EXIT_LABELS), group: 'Exit' },
    { key: 'lead', label: 'Accent lead-in', type: 'switch', default: true, hint: 'Pieces arrive in the accent colour.', group: 'Finish' },
    { key: 'echo', label: 'Echoes', type: 'slider', min: 0, max: 8, step: 1, default: 0, group: 'Finish' },
    { ...beatControl, group: 'Finish' },
  ],
  play(cue) {
    const { ctx, config, time, total, color, accent } = cue;
    const split = choose(config, 'split', SPLITS, 'letters');
    const block = layoutType(cue.frame, split);
    if (!block) return;

    const move = choose(config, 'move', MOVE_LABELS, 'rise');
    const ease = choose(config, 'ease', EASES, 'back');
    const order = choose(config, 'order', ORDERS, 'start');
    const exit = choose(config, 'exit', EXITS, 'lift');
    const travel = readNumber(config, 'travel', 1);
    const mask = readBoolean(config, 'mask', true);
    const lead = readBoolean(config, 'lead', true);
    const stagger = readNumber(config, 'stagger', 0.7);
    const enter = readNumber(config, 'enter', 1.2);
    const spans = fitSpans(total, enter, exit === 'none' ? 0 : 0.35 + enter * 0.2);
    const count = block.units.length;

    const key = keyOf('choreography', count, total, enter, stagger, travel, move, ease, order, exit, mask, lead, color, accent);
    const { timeline, parts } = choreograph(key, (tl) => {
      const pieces = block.units.map(() => ({ ...REST, fill: color }));
      const scaled = (pose: Partial<Place>): Partial<Place> => ({
        ...pose,
        ...(pose.x === undefined ? {} : { x: pose.x * travel }),
        ...(pose.y === undefined ? {} : { y: pose.y * travel }),
      });

      const spread = spans.enter * 0.75 * stagger;
      const each = spans.enter - spread;
      const start = delays(count, spread, order);
      tl.fromTo(pieces, { ...HOME, ...scaled(MOVES[move]) }, { ...HOME, duration: each, ease: EASES[ease], stagger: start }, 0);
      // A separate, quicker fade: springy eases would flicker the opacity.
      tl.fromTo(pieces, { alpha: 0 }, { alpha: 1, duration: each * (mask ? 0.12 : 0.4), ease: 'none', stagger: start }, 0);
      if (lead) {
        tl.fromTo(pieces, { fill: accent }, { fill: color, duration: each * 0.6, ease: 'power1.inOut', stagger: start }, each * 0.4);
      }

      if (exit !== 'none') {
        const leave = spans.exit * 0.6;
        const stop = delays(count, spans.exit - leave, order);
        tl.to(pieces, { ...scaled(EXITS[exit]), duration: leave, ease: 'power2.in', stagger: stop }, spans.exitAt);
        tl.to(pieces, { alpha: 0, duration: leave * 0.6, ease: 'none', stagger: stop }, spans.exitAt + leave * 0.4);
      }
      return pieces;
    });

    const pivot = move === 'stand' ? 0 : 0.36;
    const drawAt = (at: number, opacity: number, fill?: string) => {
      timeline.time(Math.max(0, at), true);
      block.units.forEach((unit, index) => {
        const piece = parts[index]!;
        const pose = { ...piece, x: piece.x * block.size, y: piece.y * block.size, alpha: piece.alpha * opacity };
        ctx.save();
        if (mask) {
          const away = Math.hypot(piece.x, piece.y) + Math.abs(piece.rotation) / 90 + Math.abs(piece.scaleX - 1) + Math.abs(piece.scaleY - 1);
          clipToBand(ctx, cue.width, block.rows[unit.row]!, block.size, away);
        }
        drawUnit(ctx, block.size, unit, pose, fill ?? piece.fill, pivot);
        ctx.restore();
      });
    };

    swell(cue, block);
    drawTrail(cue, spans, Math.round(readNumber(config, 'echo', 0)), 0.42, (at, opacity) => drawAt(at, opacity, accent));
    castShadow(cue.frame, block.size);
    drawAt(time, 1);
  },
});

/* --------------------------------------------------------------- flight path */

interface Point {
  x: number;
  y: number;
}

type Route = 'swoop' | 'loop' | 'wave';
const ROUTES: Record<Route, string> = { swoop: 'Swoop', loop: 'Loop the loop', wave: 'Wave' };

/**
 * A cubic path (anchor, handle, handle, anchor, …) from off stage to the
 * letter's own slot at 0,0, travelling right to left. x is in `reach` units and
 * y in stage heights. Every route arrives level, so letters land upright.
 */
function route(kind: Route, reach: number): Point[] {
  const at = (x: number, y: number): Point => ({ x: x * reach, y });
  if (kind === 'wave') {
    return [
      at(1, -0.05), at(0.92, -0.05), at(0.88, -0.2), at(0.78, -0.2),
      at(0.66, -0.2), at(0.64, 0.17), at(0.52, 0.17),
      at(0.41, 0.17), at(0.39, -0.12), at(0.28, -0.12),
      at(0.17, -0.12), at(0.13, 0), at(0, 0),
    ];
  }
  if (kind === 'loop') {
    // Four quarter arcs; 0.552 is the usual handle length for a circle.
    const across = 0.16;
    const radius = across * reach;
    const bend = 0.552;
    const centre = 0.24;
    return [
      at(1, 0.12), at(0.72, 0.12), at(centre + 0.2, 0), at(centre, 0),
      at(centre - across * bend, 0), at(centre - across, -radius * (1 - bend)), at(centre - across, -radius),
      at(centre - across, -radius * (1 + bend)), at(centre - across * bend, -radius * 2), at(centre, -radius * 2),
      at(centre + across * bend, -radius * 2), at(centre + across, -radius * (1 + bend)), at(centre + across, -radius),
      at(centre + across, -radius * (1 - bend)), at(centre + across * bend, 0), at(centre, 0),
      at(centre * 0.66, 0), at(centre * 0.33, 0), at(0, 0),
    ];
  }
  return [
    at(1, -0.42), at(0.82, -0.42), at(0.72, 0.36), at(0.46, 0.34),
    at(0.26, 0.325), at(0.2, 0), at(0, 0),
  ];
}

const flightPath = treatment({
  id: 'gsap-flight-path',
  name: 'Flight Path',
  description: 'Letters bank along a curved path in single file, land in the line, then fly on.',
  previewCycle: 4,
  controls: [
    { key: 'route', label: 'Path', type: 'select', default: 'swoop', options: options(ROUTES) },
    { key: 'side', label: 'Arrive from', type: 'select', default: 'right', options: options({ right: 'Right', left: 'Left' }) },
    { key: 'flight', label: 'Flight time', type: 'slider', min: 0.8, max: 3.5, step: 0.1, default: 1.9, format: seconds, hint: SHORTENED },
    { key: 'trail', label: 'Trail', type: 'slider', min: 0, max: 10, step: 1, default: 6 },
    beatControl,
  ],
  play(cue) {
    const { ctx, config, time, total, width, height, color, accent } = cue;
    const block = layoutType(cue.frame, 'letters');
    if (!block) return;
    const kind = choose(config, 'route', ROUTES, 'swoop');
    const side = choose(config, 'side', { right: 1, left: 1 }, 'right');
    const spans = fitSpans(total, readNumber(config, 'flight', 1.9), 0.9);
    const count = block.units.length;
    // Just far enough, in stage heights, that every letter starts and ends off
    // stage. Rounded because the cache key is.
    const fromRight = Math.round(((width - block.left + block.size) / height) * 1000) / 1000;
    const fromLeft = Math.round(((block.right + block.size) / height) * 1000) / 1000;
    const [arrive, depart] = side === 'right' ? [fromRight, fromLeft] : [fromLeft, fromRight];

    const { timeline, parts } = choreograph(keyOf('flight', count, total, spans.enter, arrive, depart, kind, side, color, accent), (tl) => {
      const letters = block.units.map(() => ({ x: 0, y: 0, rotation: 0, scale: 1, fill: accent }));
      const mirror = side === 'right' ? 1 : -1;
      // Heading left, the path's own angle is 180°; turn letters back upright.
      const autoRotate = side === 'right' ? 180 : true;
      const facing = (points: Point[]) => points.map((point) => ({ x: point.x * mirror, y: point.y }));
      // The slot nearest the far side fills first, so nothing flies through type
      // that has already landed.
      const order: Order = side === 'right' ? 'start' : 'end';

      const spread = spans.enter * 0.42;
      const flight = spans.enter - spread;
      const start = delays(count, spread, order);
      tl.to(letters, { motionPath: { path: facing(route(kind, arrive)), type: 'cubic', autoRotate }, duration: flight, ease: 'power1.out', stagger: start }, 0);
      tl.fromTo(letters, { scale: 0.45 }, { scale: 1, duration: flight, ease: 'power1.in', stagger: start }, 0);
      tl.fromTo(letters, { fill: accent }, { fill: color, duration: flight * 0.3, ease: 'none', stagger: start }, flight * 0.7);

      const leave = spans.exit * 0.65;
      const away = [{ x: 0, y: 0 }, { x: -0.22 * depart, y: 0 }, { x: -0.5 * depart, y: -0.08 }, { x: -depart, y: -0.55 }];
      tl.to(letters, { motionPath: { path: facing(away), type: 'cubic', autoRotate }, duration: leave, ease: 'power2.in', stagger: delays(count, spans.exit - leave, order) }, spans.exitAt);
      return letters;
    });

    const drawAt = (at: number, opacity: number, fill?: string) => {
      timeline.time(Math.max(0, at), true);
      block.units.forEach((unit, index) => {
        const letter = parts[index]!;
        const pose = {
          x: letter.x * height,
          y: letter.y * height,
          rotation: letter.rotation,
          scaleX: letter.scale,
          scaleY: letter.scale,
          alpha: opacity,
        };
        drawUnit(ctx, block.size, unit, pose, fill ?? letter.fill);
      });
    };

    swell(cue, block);
    drawTrail(cue, spans, Math.round(readNumber(config, 'trail', 6)), 0.34, (at, opacity) => drawAt(at, opacity, accent));
    castShadow(cue.frame, block.size);
    drawAt(time, 1);
  },
});

/* ---------------------------------------------------------------- trampoline */

const trampoline = treatment({
  id: 'gsap-trampoline',
  name: 'Trampoline',
  description: 'Letters drop onto a taut string that sinks and rings under every landing, then flings them off.',
  previewCycle: 3.6,
  controls: [
    { key: 'drop', label: 'Drop time', type: 'slider', min: 0.8, max: 3.5, step: 0.1, default: 1.8, format: seconds, hint: SHORTENED },
    { key: 'bounce', label: 'Bounciness', type: 'slider', min: 0.1, max: 0.9, step: 0.05, default: 0.6 },
    { key: 'squash', label: 'Squash', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.6 },
    { key: 'order', label: 'Order', type: 'select', default: 'start', options: options(ORDERS) },
    { key: 'string', label: 'Show string', type: 'switch', default: true },
    beatControl,
  ],
  play(cue) {
    const { ctx, config, time, total, color, accent } = cue;
    const block = layoutType(cue.frame, 'letters');
    if (!block) return;
    const order = choose(config, 'order', ORDERS, 'start');
    const bounce = readNumber(config, 'bounce', 0.6);
    const squash = readNumber(config, 'squash', 0.6) * 0.5;
    const spans = fitSpans(total, readNumber(config, 'drop', 1.8), 0.7);
    const count = block.units.length;

    const { timeline, parts } = choreograph(keyOf('trampoline', count, total, spans.enter, bounce, order, color, accent), (tl) => {
      // `height` is 0 on the string and 1 above the frame. `press` is how hard
      // the letter is flattened; it goes negative while it stretches in the air.
      const letters = block.units.map(() => ({ height: 1, press: 0, fill: color }));
      const string = { reach: 0 };
      const ease = bounceEase(bounce);
      const spread = spans.enter * 0.45;
      const fall = spans.enter - spread;
      const start = delays(count, spread, order);
      tl.fromTo(string, { reach: 0 }, { reach: 1, duration: Math.min(0.5, spans.enter * 0.4), ease: 'expo.out' }, 0);
      tl.fromTo(letters, { height: 1 }, { height: 0, duration: fall, ease: ease.drop, stagger: start }, 0);
      tl.fromTo(letters, { press: 0 }, { press: 1, duration: fall, ease: ease.squash, stagger: start }, 0);
      tl.fromTo(letters, { fill: accent }, { fill: color, duration: fall * 0.5, ease: 'power1.in', stagger: start }, fall * 0.3);

      const wind = spans.exit * 0.3;
      const fling = spans.exit * 0.45;
      const stop = delays(count, spans.exit - wind - fling, order);
      tl.to(letters, { press: 1.15, duration: wind, ease: 'power2.out', stagger: stop }, spans.exitAt);
      tl.to(letters, { press: -0.5, duration: fling * 0.4, ease: 'power2.out', stagger: stop }, spans.exitAt + wind);
      tl.to(letters, { height: 1.1, duration: fling, ease: 'power1.in', stagger: stop }, spans.exitAt + wind);
      tl.to(string, { reach: 0, duration: fling * 0.8, ease: 'expo.in' }, spans.total - fling * 0.8);
      return { letters, string };
    });
    timeline.time(time, true);

    /** How far row `row`'s string has sunk at `x`, in pixels. */
    const sink = (row: number, x: number): number => {
      const { left, right } = block.rows[row]!;
      let depth = 0;
      block.units.forEach((unit, index) => {
        if (unit.row !== row) return;
        const letter = parts.letters[index]!;
        const load = Math.max(0, letter.press) * Math.max(0, 1 - letter.height * 6);
        const distance = (x - unit.x) / (block.size * 0.6);
        depth += load * Math.exp(-distance * distance);
      });
      const along = Math.max(0, Math.min(1, (x - left) / Math.max(1, right - left)));
      const ring = Math.sin(along * Math.PI) * Math.sin(cue.frame.time * 34 + along * 5) * cue.beat * 0.09;
      return (Math.min(1.6, depth) * 0.2 + ring) * block.size;
    };

    if (readBoolean(config, 'string', true) && parts.string.reach > 0.002) {
      const weight = Math.max(1.5, block.size * 0.05);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      block.rows.forEach((row, index) => {
        const middle = (row.left + row.right) / 2;
        const half = ((row.right - row.left) / 2 + block.size * 0.35) * parts.string.reach;
        const steps = 64;
        ctx.beginPath();
        for (let step = 0; step <= steps; step += 1) {
          const x = middle - half + (step / steps) * half * 2;
          const y = row.baseline + block.size * 0.09 + sink(index, x);
          if (step === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        // A dark rim, not a blurred shadow: Chromium 158 can skip clearing the
        // next frame after a straight round-capped stroke with a blurred shadow.
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = weight * 2;
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.lineWidth = weight;
        ctx.stroke();
      });
      ctx.restore();
    }

    castShadow(cue.frame, block.size);
    block.units.forEach((unit, index) => {
      const letter = parts.letters[index]!;
      const press = letter.press + (letter.height < 0.01 ? cue.beat * 0.35 : 0);
      const pose = {
        ...REST,
        y: -letter.height * (unit.baseline + block.size * 0.4) + sink(unit.row, unit.x),
        scaleX: 1 + press * squash * 0.8,
        scaleY: 1 - press * squash,
      };
      drawUnit(ctx, block.size, unit, pose, letter.fill, 0);
    });
  },
});

/* -------------------------------------------------------------------- reflow */

interface StackedWord {
  x: number;
  baseline: number;
  scale: number;
  row: number;
  /** Position within its row. */
  place: number;
  top: number;
  bottom: number;
}

/** Break the words into at most `count` rows of roughly equal length. */
function breakRows(words: TypeUnit[], count: number): TypeUnit[][] {
  if (words.length <= count) return words.map((word) => [word]);
  const full = words.reduce((sum, word) => sum + word.width, 0);
  const rows: TypeUnit[][] = [];
  let covered = 0;
  let last = -1;
  for (const word of words) {
    const row = Math.min(count - 1, Math.floor(((covered + word.width / 2) / full) * count));
    if (row !== last) rows.push([]);
    rows[rows.length - 1]!.push(word);
    last = row;
    covered += word.width;
  }
  return rows;
}

/** Arrange the words as a poster block, with its rows stretched to one width. */
function stackWords(cue: Cue, block: TypeBlock, wantedRows: number): StackedWord[] {
  const { ctx, width, height } = cue;
  const words = block.units;
  const gap = block.size * 0.26;
  const portrait = width < height;
  const target = width * (portrait ? 0.86 : 0.7);
  const limit = height * (portrait ? 0.62 : 0.8);
  const between = Math.min(width, height) * 0.03;
  const natural = (row: TypeUnit[]) => row.reduce((sum, word) => sum + word.width, 0) + gap * (row.length - 1);
  const fill = (row: TypeUnit[]) => target / Math.max(1, natural(row));

  // A long line would hardly grow in a few rows, so give it more of them.
  let rows = breakRows(words, wantedRows);
  for (let count = wantedRows + 1; count <= 6 && Math.min(...rows.map(fill)) < 1.6; count += 1) rows = breakRows(words, count);
  // A one-letter row stretched to full width would dwarf the rest.
  const largest = Math.min(...rows.map(fill)) * 1.9;

  const measured = rows.map((row) => {
    const ink = ctx.measureText(row.map((word) => word.glyphs.map((glyph) => glyph.text).join('')).join(' '));
    return {
      row,
      scale: Math.min(largest, fill(row)),
      ascent: ink.actualBoundingBoxAscent || block.size * 0.74,
      descent: Math.max(0, ink.actualBoundingBoxDescent || 0),
    };
  });
  const tall = measured.reduce((sum, { scale, ascent, descent }) => sum + (ascent + descent) * scale, 0);
  const shrink = Math.min(1, (limit - between * (rows.length - 1)) / Math.max(1, tall));

  const placed: StackedWord[] = [];
  let top = (height - (tall * shrink + between * (rows.length - 1))) / 2;
  measured.forEach(({ row, ascent, descent, scale: raw }, index) => {
    const scale = raw * shrink;
    const bottom = top + (ascent + descent) * scale;
    let cursor = width / 2 - (natural(row) * scale) / 2;
    row.forEach((word, place) => {
      placed.push({
        x: cursor + (word.width * scale) / 2,
        baseline: top + ascent * scale,
        scale,
        row: index,
        place,
        top,
        bottom,
      });
      cursor += (word.width + gap) * scale;
    });
    top = bottom + between;
  });
  return placed;
}

const reflow = treatment({
  id: 'gsap-reflow',
  name: 'Reflow',
  description: 'Each line lands as an oversized type block, then its words fly down into the finished line.',
  previewCycle: 4,
  controls: [
    { key: 'block', label: 'Block time', type: 'slider', min: 0, max: 2.5, step: 0.1, default: 0.5, format: seconds, hint: 'How long the big block holds.' },
    { key: 'flow', label: 'Reflow time', type: 'slider', min: 0.4, max: 2, step: 0.1, default: 1, format: seconds, hint: SHORTENED },
    { key: 'rows', label: 'Block rows', type: 'slider', min: 1, max: 5, step: 1, default: 3, hint: 'Long lines take more.' },
    { key: 'alternate', label: 'Accent every other row', type: 'switch', default: true },
    beatControl,
  ],
  play(cue) {
    const { ctx, config, time, total, width, color, accent } = cue;
    const block = layoutType(cue.frame, 'words');
    if (!block) return;
    const stack = stackWords(cue, block, Math.max(1, Math.round(readNumber(config, 'rows', 3))));
    const alternate = readBoolean(config, 'alternate', true);
    const rowCount = (stack[stack.length - 1]?.row ?? 0) + 1;
    const hold = readNumber(config, 'block', 0.5);
    const flow = readNumber(config, 'flow', 1);
    const land = 0.65 + (rowCount - 1) * 0.12;
    const spans = fitSpans(total, land + hold + flow, 0.5);
    const count = stack.length;

    const shape = stack.map((word) => word.row).join('');
    const { timeline, parts } = choreograph(keyOf('reflow', shape, total, hold, flow, alternate, color, accent), (tl) => {
      const { pace } = spans;
      const words = stack.map((word) => ({ below: 1, flow: 0, out: 0, fill: alternate && word.row % 2 === 1 ? accent : color }));
      const start = (index: number) => (stack[index]!.row * 0.12 + stack[index]!.place * 0.05) * pace;
      tl.fromTo(words, { below: 1 }, { below: 0, duration: 0.65 * pace, ease: 'expo.out', stagger: start }, 0);

      const flowAt = (land + hold) * pace;
      const move = flow * 0.75 * pace;
      const order = delays(count, flow * pace - move, 'start');
      tl.fromTo(words, { flow: 0 }, { flow: 1, duration: move, ease: 'expo.inOut', stagger: order }, flowAt);
      tl.to(words, { fill: color, duration: move, ease: 'power2.in', stagger: order }, flowAt);

      const leave = spans.exit * 0.65;
      tl.fromTo(words, { out: 0 }, { out: 1, duration: leave, ease: 'power3.in', stagger: delays(count, spans.exit - leave, 'start') }, spans.exitAt);
      return words;
    });
    timeline.time(time, true);

    swell(cue, block);
    castShadow(cue.frame, block.size);
    block.units.forEach((unit, index) => {
      const word = parts[index]!;
      const big = stack[index]!;
      if (word.below >= 0.999 || word.out >= 0.999) return;
      ctx.save();
      let y = mix(big.baseline, unit.baseline, word.flow);
      if (word.flow === 0) {
        // Rise from behind the row's own bottom edge.
        clipToBand(ctx, width, big, block.size, word.below);
        y += word.below * (big.bottom - big.top) * 1.08;
      } else if (word.out > 0) {
        const row = block.rows[unit.row]!;
        clipToBand(ctx, width, row, block.size, word.out);
        y += word.out * (row.bottom - row.top) * 1.05;
      }
      // Scaling geometrically keeps the shrink even to the eye.
      const scale = big.scale ** (1 - word.flow);
      drawUnit(ctx, block.size, unit, { ...REST, x: mix(big.x, unit.x, word.flow) - unit.x, y: y - unit.baseline, scaleX: scale, scaleY: scale }, word.fill, 0);
      ctx.restore();
    });
  },
});

/* -------------------------------------------------------------------- mosaic */

const easeOut = easing('power2.out');
const easeIn = easing('power2.in');

/** How far `time` is through a stretch of `duration`, 0..1. */
const within = (time: number, start: number, duration: number): number => Math.max(0, Math.min(1, (time - start) / duration));

const mosaic = treatment({
  id: 'gsap-mosaic',
  name: 'Mosaic',
  description: 'A ripple of accent tiles crosses the line and leaves the type behind it, then takes it away again.',
  previewCycle: 3.2,
  controls: [
    { key: 'tile', label: 'Tile size', type: 'slider', min: 0.2, max: 1.4, step: 0.05, default: 0.42, format: (value) => `${value.toFixed(2)} em` },
    { key: 'order', label: 'Ripple from', type: 'select', default: 'center', options: options({ center: 'Centre', edges: 'Edges', start: 'Top left', end: 'Bottom right', random: 'Everywhere' }) },
    { key: 'ripple', label: 'Ripple time', type: 'slider', min: 0.4, max: 3, step: 0.1, default: 1.3, format: seconds, hint: SHORTENED },
    { key: 'exit', label: 'Cover up to leave', type: 'switch', default: true },
    { ...beatControl, label: 'Beat tiles', hint: 'Tiles light up behind the type on each onset.' },
  ],
  play(cue) {
    const { ctx, config, time, total, color, accent } = cue;
    const block = layoutType(cue.frame, 'lines');
    if (!block) return;
    const order = choose(config, 'order', ORDERS, 'center');
    const leaves = readBoolean(config, 'exit', true);
    const ripple = readNumber(config, 'ripple', 1.3);
    const spans = fitSpans(total, ripple, leaves ? Math.min(0.9, ripple * 0.7) : 0);

    const pad = block.size * 0.3;
    const left = block.left - pad;
    const top = block.rows[0]!.top;
    const wide = block.right - block.left + pad * 2;
    const high = block.rows[block.rows.length - 1]!.bottom - top;
    const cell = Math.max(block.size * 0.15, block.size * readNumber(config, 'tile', 0.42));
    const columns = Math.max(1, Math.min(56, Math.round(wide / cell)));
    const lanes = Math.max(1, Math.min(18, Math.round(high / cell)));
    const tileWidth = wide / columns;
    const tileHeight = high / lanes;
    const count = columns * lanes;

    // A tween for every tile would be thousands on a long line, so tiles take
    // GSAP's grid stagger and eases without going through a timeline.
    const pass = (span: number, at: number) => {
      const flip = span * 0.24;
      const delay = delays(count, span - flip * 2, order, [lanes, columns]);
      return (index: number) => {
        const start = at + delay(index);
        return { cover: easeOut(within(time, start, flip)), clear: easeIn(within(time, start + flip, flip)) };
      };
    };
    const arrive = pass(spans.enter, 0);
    const leave = leaves ? pass(spans.exit, spans.exitAt) : () => ({ cover: 0, clear: 0 });
    const tiles = Array.from({ length: count }, (_, index) => {
      const { cover: coverAgain, clear: clearAgain } = leave(index);
      return { ...arrive(index), coverAgain, clearAgain };
    });

    const each = (visit: (tile: (typeof tiles)[number], x: number, y: number, index: number) => void) => {
      tiles.forEach((tile, index) => {
        visit(tile, left + (index % columns) * tileWidth, top + Math.floor(index / columns) * tileHeight, index);
      });
    };

    // Beat tiles: a few cells behind the type, reshuffled twice a second.
    if (cue.beat > 0.01) {
      const shuffle = Math.floor(cue.frame.time * 2) * 131;
      ctx.fillStyle = withAlpha(accent, Math.min(0.85, cue.beat * 1.2));
      each((tile, x, y, index) => {
        if (tile.clear < 1 || tile.coverAgain > 0 || hashNoise(index * 3 + shuffle) < 0.9) return;
        ctx.fillRect(x, y, tileWidth, tileHeight);
      });
    }

    // The type shows only through cells a tile has already passed over.
    const uncovered = tiles.filter((tile) => tile.cover >= 0.999 && tile.coverAgain <= 0.999).length;
    if (uncovered > 0) {
      ctx.save();
      if (uncovered < count) {
        ctx.beginPath();
        const reach = block.size * SHADOW_REACH;
        each((tile, x, y, index) => {
          if (tile.cover < 0.999 || tile.coverAgain > 0.999) return;
          // A hair of overlap hides the seams between cells. Cells on the rim
          // reach further out, so they do not cut into the shadow.
          const before = index % columns === 0 ? reach : 0.6;
          const after = index % columns === columns - 1 ? reach : 0.6;
          const above = index < columns ? reach : 0.6;
          const below = index >= count - columns ? reach : 0.6;
          ctx.rect(x - before, y - above, tileWidth + before + after, tileHeight + above + below);
        });
        ctx.clip();
      }
      castShadow(cue.frame, block.size);
      for (const unit of block.units) drawUnit(ctx, block.size, unit, REST, color);
      ctx.restore();
    }

    clearShadow(ctx);
    each((tile, x, y, index) => {
      const size = Math.max(tile.cover * (1 - tile.clear), tile.coverAgain * (1 - tile.clearAgain));
      if (size <= 0.01) return;
      ctx.fillStyle = hashNoise(index + 9) > 0.86 ? color : accent;
      const w = tileWidth * size + (size > 0.98 ? 0.8 : 0);
      const h = tileHeight * size + (size > 0.98 ? 0.8 : 0);
      ctx.fillRect(x + (tileWidth - w) / 2, y + (tileHeight - h) / 2, w, h);
    });
  },
});

/* ------------------------------------------------------------------- blowout */

const BLAST = 1.1;

const blowout = treatment({
  id: 'gsap-blowout',
  name: 'Blowout',
  description: 'The line assembles like an explosion in reverse, holds, then blows apart and falls away.',
  previewCycle: 3.4,
  controls: [
    { key: 'force', label: 'Force', type: 'slider', min: 0.2, max: 1, step: 0.05, default: 0.6 },
    { key: 'weight', label: 'Gravity', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.5 },
    { key: 'debris', label: 'Debris', type: 'slider', min: 0, max: 90, step: 5, default: 45 },
    { key: 'rewind', label: 'Assemble in reverse', type: 'switch', default: true, hint: 'Off, the line fades up instead.' },
    beatControl,
  ],
  play(cue) {
    const { ctx, config, time, total, width, height, color, accent } = cue;
    const block = layoutType(cue.frame, 'letters');
    if (!block) return;
    const force = readNumber(config, 'force', 0.6);
    const weight = readNumber(config, 'weight', 0.5);
    const rewind = readBoolean(config, 'rewind', true);
    const pieces = Math.round(readNumber(config, 'debris', 45));
    const spans = fitSpans(total, 1.1, 0.95);
    const count = block.units.length;

    // The blast itself, in stage heights. It only ever runs forwards here…
    const blast = choreograph(keyOf('blast', count, pieces, force, weight), (tl) => {
      const letters = block.units.map(() => ({ x: 0, y: 0, rotation: 0, alpha: 1 }));
      const debris = Array.from({ length: pieces }, () => ({ x: 0, y: 0, rotation: 0, alpha: 1 }));
      const gravity = 0.4 + weight * 5;
      letters.forEach((letter, index) => {
        const across = count > 1 ? (index / (count - 1)) * 2 - 1 : 0;
        const angle = -90 + across * 78 + (hashNoise(index + 3) - 0.5) * 44;
        const velocity = (0.9 + hashNoise(index + 17) * 1.1) * (0.5 + force);
        tl.to(letter, { physics2D: { velocity, angle, gravity }, rotation: (hashNoise(index + 31) - 0.5) * 760, duration: BLAST, ease: 'none' }, 0);
      });
      debris.forEach((chip, index) => {
        const angle = -90 + (hashNoise(index + 101) - 0.5) * 300;
        const velocity = (0.5 + hashNoise(index + 211) * 2.2) * (0.5 + force);
        tl.to(chip, { physics2D: { velocity, angle, gravity }, rotation: (hashNoise(index + 307) - 0.5) * 1400, duration: BLAST, ease: 'none' }, 0);
      });
      tl.to([...letters, ...debris], { alpha: 0, duration: BLAST * 0.35, ease: 'power1.in' }, BLAST * 0.65);
      return { letters, debris };
    });

    // …and this timeline drives its playhead: rewound on the way in, then lit.
    const fuse = choreograph(keyOf('fuse', total, rewind), (tl) => {
      const state = { blast: rewind ? 1 : 0, alpha: rewind ? 1 : 0, squeeze: 1 };
      if (rewind) tl.to(state, { blast: 0, duration: spans.enter, ease: 'power2.out' }, 0);
      else tl.to(state, { alpha: 1, duration: spans.enter * 0.5, ease: 'sine.out' }, 0);
      tl.to(state, { squeeze: 0.93, duration: spans.exit * 0.16, ease: 'power2.in' }, spans.exitAt);
      tl.to(state, { squeeze: 1.05, duration: spans.exit * 0.06, ease: 'none' }, spans.exitAt + spans.exit * 0.16);
      tl.to(state, { blast: 1, duration: spans.exit * 0.8, ease: 'none' }, spans.exitAt + spans.exit * 0.2);
      return state;
    });
    fuse.timeline.time(time, true);
    blast.timeline.progress(fuse.parts.blast, true);

    const middleX = (block.left + block.right) / 2;
    const middleY = (block.top + block.bottom) / 2;
    ctx.translate(middleX, middleY);
    ctx.scale(fuse.parts.squeeze, fuse.parts.squeeze);
    ctx.translate(-middleX, -middleY);
    swell(cue, block);

    // Debris is hidden inside the type at rest, so skip it until the blast moves.
    if (fuse.parts.blast > 0.001) {
      ctx.save();
      blast.parts.debris.forEach((chip, index) => {
        const size = block.size * (0.05 + hashNoise(index + 401) * 0.13);
        const x = mix(block.left, block.right, hashNoise(index + 503)) + chip.x * height;
        const y = middleY + chip.y * height;
        if (x < -size || x > width + size) return;
        ctx.save();
        ctx.globalAlpha *= chip.alpha * fuse.parts.alpha;
        ctx.translate(x, y);
        ctx.rotate((chip.rotation * Math.PI) / 180);
        ctx.fillStyle = index % 4 === 0 ? color : accent;
        ctx.fillRect(-size / 2, -size / 3, size, size * 0.66);
        ctx.restore();
      });
      ctx.restore();
    }

    castShadow(cue.frame, block.size);
    block.units.forEach((unit, index) => {
      const letter = blast.parts.letters[index]!;
      const pose = { ...REST, x: letter.x * height, y: letter.y * height, rotation: letter.rotation, alpha: letter.alpha * fuse.parts.alpha };
      drawUnit(ctx, block.size, unit, pose, color);
    });
  },
});

export const GSAP_EFFECTS: LyricRenderer[] = [choreography, flightPath, trampoline, reflow, mosaic, blowout];
