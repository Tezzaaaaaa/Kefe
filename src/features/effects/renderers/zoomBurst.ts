/**
 * Zoom Burst: a tight grotesque word held in the middle, rolling on to the
 * next one, while its neighbours flare out to the frame edges in long streaks.
 *
 * The flare is a slit-scan: each thin slice of the frame samples a row of the
 * neighbouring word, further in and wider the further out it sits, so stems
 * become rays and counters stay dark. Everything follows from time and audio,
 * so exports match the preview.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { applyCasing } from '@/engine/text';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { hashNoise, prepareLine } from '../shared';
import { wordAt } from './jelly';

const STACK = '"Inter", "Archivo Black", Arial, sans-serif';

/** [void, streak, lettering, fringe A, fringe B] */
const TONES = [
  { id: 'violet', name: 'Violet flash', dark: '#0b0220', streak: '#e9e2f8', type: '#fbf8ff', cool: '#4b36d6', warm: '#d98aa8' },
  { id: 'ice', name: 'Ice', dark: '#01101f', streak: '#dcf1fb', type: '#ffffff', cool: '#1668d8', warm: '#63d9c8' },
  { id: 'ember', name: 'Ember', dark: '#1a0402', streak: '#ffe3c4', type: '#fff9f0', cool: '#d3261a', warm: '#ffb02e' },
  { id: 'mono', name: 'Black and white', dark: '#050505', streak: '#e8e8e8', type: '#ffffff', cool: '#6a6a6a', warm: '#a8a8a8' },
];

const buffers: HTMLCanvasElement[] = [];

function buffer(index: number, w: number, h: number): CanvasRenderingContext2D | null {
  const canvas = (buffers[index] ??= document.createElement('canvas'));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
  }
  return ctx;
}

/**
 * One word stretched to a given width, its ends swelling a little as if seen
 * through a wide lens.
 */
function bowedWord(
  ctx: CanvasRenderingContext2D,
  word: string,
  cx: number,
  cy: number,
  width: number,
  capHeight: number,
  bow: number,
): void {
  const em = 100;
  ctx.font = `900 ${em}px ${STACK}`;
  ctx.textBaseline = 'alphabetic';
  const glyphs = Array.from(word);
  const advances = glyphs.map((glyph) => ctx.measureText(glyph).width - em * 0.035);
  const total = advances.reduce((sum, a) => sum + a, 0);
  if (total <= 0) return;
  // Short words may widen, but not without limit.
  const sy = capHeight / (em * 0.73);
  const sx = Math.min(width / total, sy * 1.5);
  let cursor = cx - (total * sx) / 2;
  glyphs.forEach((glyph, i) => {
    const advance = advances[i]! * sx;
    const u = (cursor + advance / 2 - cx) / Math.max(1, (total * sx) / 2);
    ctx.save();
    ctx.translate(cursor, cy);
    ctx.scale(sx, sy * (1 + u * u * bow));
    ctx.fillText(glyph, 0, em * 0.365);
    ctx.restore();
    cursor += advance;
  });
}

/**
 * Pull one neighbouring word out to the frame edge. `side` is -1 above the
 * centre and 1 below. `edge` is the word's edge facing the centre.
 */
function fan(
  out: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  side: -1 | 1,
  start: number,
  edge: number,
  rowHeight: number,
  cx: number,
  spread: number,
  sway: number,
): void {
  const { width, height } = out.canvas;
  const length = side < 0 ? start : height - start;
  for (let d = 0; d < length; d += 2) {
    // Nearest slices read the edge of the letters, far ones their middles.
    const depth = (1 - Math.exp(-d / (height * 0.11))) * rowHeight * 0.64;
    const sy = Math.max(0, Math.min(height - 1, edge + side * depth));
    const scale = 1 + d / spread;
    const lean = sway * (d / height);
    out.drawImage(source, 0, sy, width, 1, cx - cx * scale + lean * width, side < 0 ? start - d - 2 : start + d, width * scale, 2.6);
  }
}

function tinted(source: HTMLCanvasElement, colour: string): HTMLCanvasElement {
  const ctx = buffer(2, source.width, source.height);
  if (!ctx) return source;
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, source.width, source.height);
  return buffers[2]!;
}

export const ZOOM_BURST_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'zoom-burst',
  name: 'Zoom Burst',
  description: 'A crisp word rolls through the middle while its neighbours flare out of the frame in long streaks.',
  category: 'Atmospheric',
  fontStack: STACK,
  previewCycle: 4,
  controls: [
    { key: 'tone', label: 'Colour', type: 'select', default: 'violet', options: TONES.map((t) => ({ value: t.id, label: t.name })) },
    { key: 'focus', label: 'Centre shows', type: 'select', default: 'word', options: [{ value: 'word', label: 'One word at a time' }, { value: 'line', label: 'Whole line' }] },
    { key: 'burst', label: 'Burst length', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.7, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'punch', label: 'Punch', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'grain', label: 'Grain', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.4, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { tone: 'violet', focus: 'word', burst: 0.7, punch: 0.6, grain: 0.4 },
  draw(frame: LyricFrame) {
    const { ctx, width, height, audio, time, reduceMotion, typography } = frame;
    ensureStackLoaded(STACK);
    const tone = TONES.find((t) => t.id === readString(frame.config, 'tone', 'violet')) ?? TONES[0]!;
    ctx.fillStyle = tone.dark;
    ctx.fillRect(0, 0, width, height);
    const prepared = prepareLine(frame, { fontStack: STACK });
    if (!prepared.visible || typeof document === 'undefined') return;

    const text = applyCasing(frame.line.text, typography.casing).toUpperCase();
    const words = text.split(/\s+/).filter(Boolean);
    let main = words.join(' ');
    let above = main;
    let below = main;
    let age = prepared.elapsed;
    if (readString(frame.config, 'focus', 'word') === 'word') {
      const current = wordAt(text, prepared.elapsed, prepared.lineDuration);
      if (!current) return;
      main = current.word;
      above = words[current.index - 1] ?? words[current.index + 1] ?? main;
      below = words[current.index + 1] ?? words[current.index - 1] ?? main;
      age = current.age;
    }

    const punch = readNumber(frame.config, 'punch', 0.6);
    const hit = reduceMotion ? 0 : Math.exp(-Math.max(0, age) * 9) * punch;
    const beat = reduceMotion ? 0 : audio.beat * punch;
    // The new word rolls up into the slot and pushes the old one out.
    const roll = reduceMotion ? 0 : Math.pow(1 - Math.min(1, Math.max(0, age) / 0.22), 3);
    const zoom = 1 + beat * 0.05 + hit * 0.06;
    const burst = readNumber(frame.config, 'burst', 0.7);

    // The streaks are soft by nature, so they are built small and scaled up.
    const small = Math.min(1, 560 / Math.max(width, height));
    const w = Math.max(2, Math.round(width * small));
    const h = Math.max(2, Math.round(height * small));
    const cx = w / 2;
    const cy = h * (prepared.anchor / height);
    const block = w * 0.74 * zoom;
    const cap = Math.min(h * 0.1, w * 0.15) * zoom;
    const rowHeight = cap * 1.3;
    const slot = cap * 1.5;
    const lean = reduceMotion ? 0 : Math.sin(time * 1.3) * 0.025 - hit * 0.03;
    const sway = reduceMotion ? 0 : Math.sin(time * 2.1) * 0.05;
    // Higher burst means a tighter fan: longer, wider rays.
    const spread = h * (0.34 - burst * 0.22) / (1 + hit * 0.8 + beat * 0.3);

    const streaks = buffer(1, w, h);
    if (!streaks) return;
    for (const side of [-1, 1] as const) {
      const source = buffer(0, w, h);
      if (!source) return;
      source.fillStyle = '#fff';
      const middle = h / 2;
      bowedWord(source, side < 0 ? above : below, cx, middle, block, rowHeight, 0.2);
      // Start the rays just behind the centre word, further out while it rolls.
      const start = cy + side * cap * (0.62 + roll * 0.7);
      const edge = middle - side * rowHeight * 0.4;
      fan(streaks, buffers[0]!, side, start, edge, rowHeight, cx, spread, sway);
    }

    ctx.save();
    const fringe = (colour: string, scale: number, alpha: number) => {
      const layer = tinted(buffers[1]!, colour);
      ctx.globalAlpha = alpha;
      ctx.drawImage(layer, width / 2 - (width * scale) / 2, prepared.anchor - prepared.anchor * scale, width * scale, height * scale);
    };
    fringe(tone.cool, 1.035, 0.8);
    fringe(tone.warm, 0.975, 0.55);
    fringe(tone.streak, 1, 1);

    const px = width / w;
    const py = height / h;
    // The outgoing word shares the slot while the roll is under way.
    const stack: [string, number][] = roll > 0.02 ? [[above, (roll - 1) * slot], [main, roll * slot]] : [[main, 0]];

    // A dark keyline lifts the centre lettering off the white rays.
    const pool = buffer(2, w, h);
    if (!pool) return void ctx.restore();
    pool.translate(cx, cy);
    pool.rotate(lean);
    pool.shadowColor = tone.dark;
    pool.shadowBlur = cap * 0.22;
    pool.fillStyle = tone.dark;
    for (const [word, dy] of stack) {
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        bowedWord(pool, word, Math.cos(a) * cap * 0.07, dy + Math.sin(a) * cap * 0.09, block * 1.02, cap, 0.3);
      }
    }
    ctx.globalAlpha = 0.9;
    ctx.drawImage(buffers[2]!, 0, 0, width, height);

    // Full-resolution lettering, with its two colour ghosts.
    const face = (colour: string, dx: number, scale: number, alpha: number, glow: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = colour;
      ctx.shadowColor = colour;
      ctx.shadowBlur = glow;
      ctx.translate(width / 2 + dx, prepared.anchor);
      ctx.rotate(lean);
      ctx.scale(scale, scale);
      for (const [word, dy] of stack) bowedWord(ctx, word, 0, dy * py, block * px, cap * py, 0.3);
      ctx.restore();
    };
    const split = width * (0.005 + hit * 0.02);
    face(tone.cool, -split, 1.012, 0.85, cap * py * 0.14);
    face(tone.warm, split, 0.99, 0.6, cap * py * 0.08);
    face(tone.type, 0, 1, 1, cap * py * 0.16);

    // Lens falloff into the corners.
    ctx.globalAlpha = 1;
    const edge = ctx.createRadialGradient(width / 2, prepared.anchor, Math.min(width, height) * 0.45, width / 2, prepared.anchor, Math.hypot(width, height) * 0.62);
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, width, height);

    const grain = readNumber(frame.config, 'grain', 0.4);
    const unit = Math.max(1, Math.min(width, height) / 540);
    const tick = Math.floor(time * 24);
    for (let i = 0; i < Math.round(grain * 2400); i += 1) {
      ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.2)';
      ctx.fillRect(hashNoise(i + tick * 3.7) * width, hashNoise(i * 1.9 + tick) * height, unit, unit);
    }
    ctx.restore();
  },
};
