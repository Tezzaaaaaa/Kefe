/**
 * Title Sequence — one word per title card, spun in and out with a radial
 * twirl, matched against the supplied reference loop (yellow HEY, black YOU,
 * green, white, cyan).
 *
 * The twirl keyframes are read off the reference at its ~29 fps: a word lands
 * upside down, unwinds in seven frames, sits with a slight hand-set boil and
 * winds off again as the next card cuts in.
 */
import type { ControlDefinition, LyricFrame, LyricRenderer, LyricView } from '@/engine/contracts';
import { configFromControls, readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { clamp, lerp, makeOffscreen, type C } from './studio/y2kShared';
import { paperTooth, shadeHex, softVignette } from '../premiumFinish';

const FACE = '"Bebas Neue"';
const FRAME_MS = 34.5;

const CARDS = [
  { value: 'yellow', label: 'Yellow', paper: '#f9e338', ink: '#222222' },
  { value: 'black', label: 'Black', paper: '#0f0f0e', ink: '#f9e338' },
  { value: 'green', label: 'Green', paper: '#4af980', ink: '#ffffff' },
  { value: 'white', label: 'White', paper: '#ffffff', ink: '#222222' },
  { value: 'cyan', label: 'Cyan', paper: '#4fd8ff', ink: '#ffffff' },
];

/** Cap height of successive cards as a share of the stage's short side. */
const SIZES = [0.215, 0.5, 0.215, 0.22, 0.11];

/* Per reference frame: turn in degrees, radial twist amount and scale. */
const ENTER = {
  turn: [-180, -115, -53, -35, -21, -12, -6, -3, -1, 0],
  twist: [0.05, 0.75, 0.4, 0.3, 0.22, 0.15, 0.1, 0.05, 0, 0],
  scale: [0.82, 0.9, 0.97, 1, 1.02, 1.02, 1.01, 1, 1, 1],
};
/* Read backwards from the cut: index 0 is the last frame of the card. */
const EXIT = {
  turn: [125, 45, 20, 8, 2, 0],
  twist: [0.7, 0.35, 0.2, 0.1, 0.03, 0],
  scale: [0.95, 0.96, 0.93, 0.97, 1, 1],
};

function at(track: number[], frame: number): number {
  const f = clamp(frame, 0, track.length - 1);
  const i = Math.floor(f);
  return lerp(track[i]!, track[Math.min(i + 1, track.length - 1)]!, f - i);
}

export interface TitleWord {
  text: string;
  /** Position in the line. */
  order: number;
  /** Milliseconds since this word took the screen. */
  age: number;
  /** Milliseconds it holds the screen, or Infinity when nothing follows yet. */
  hold: number;
}

/**
 * The word on screen. Word-timed lyrics are followed exactly; line-timed ones
 * share the line between their words, no slower than the reference's cadence.
 */
export function titleWord(line: LyricView, nowMs: number): TitleWord | null {
  const end = line.lineEndMs ?? line.endMs;
  // A pause after the line leaves its last word standing.
  const followed = (line.nextStartMs ?? end) - end < 200 && line.nextText !== '';
  let words = line.text.split(/\s+/).filter(Boolean);
  if (!words.length) return null;

  let starts: number[];
  const timed = line.wordTexts && line.wordElapsedMs && line.wordTexts.length === line.wordElapsedMs.length;
  if (timed && line.wordTexts!.length) {
    words = line.wordTexts!.map((word) => word.trim());
    starts = line.wordElapsedMs!.map((elapsed) => nowMs - elapsed);
  } else {
    const span = Math.max(1, Math.min(end - line.startMs, words.length * 930));
    const weights = words.map((word) => word.length + 3);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let run = 0;
    starts = weights.map((weight) => {
      const start = line.startMs + (run / total) * span;
      run += weight;
      return start;
    });
  }

  let order = 0;
  while (order < words.length - 1 && starts[order + 1]! <= nowMs) order += 1;
  const next = starts[order + 1] ?? (followed ? line.nextStartMs ?? end : Infinity);
  return {
    text: words[order]!,
    order,
    age: Math.max(0, nowMs - starts[order]!),
    hold: next - starts[order]!,
  };
}

/** Draw the word bitmap centred on the origin, each ring turned by its own angle. */
function twirl(g: C, bitmap: HTMLCanvasElement, radius: number, turn: number, twist: number): void {
  if (Math.abs(turn * twist) < 0.02) {
    g.rotate(turn);
    g.drawImage(bitmap, -radius, -radius);
    return;
  }
  const rings = 120;
  for (let i = 0; i < rings; i += 1) {
    const inner = (i / rings) * radius;
    const outer = ((i + 1) / rings) * radius;
    const mid = (inner + outer) / (2 * radius);
    g.save();
    g.beginPath();
    g.arc(0, 0, outer + 0.8, 0, Math.PI * 2);
    if (inner > 0) g.arc(0, 0, inner, Math.PI * 2, 0, true);
    g.clip();
    // The centre leads and the rim trails, which bends the letters into arcs.
    g.rotate(turn * (1 + twist * (1 - 2 * mid)));
    g.drawImage(bitmap, -radius, -radius);
    g.restore();
  }
}

const bitmaps = new Map<string, { canvas: HTMLCanvasElement; radius: number }>();

/** Condensed caps with each letter set slightly off, as if cut by hand. */
function wordBitmap(text: string, capHeight: number, maxWidth: number, ink: string, boil: number) {
  const ready = typeof document === 'undefined' || !document.fonts?.check || document.fonts.check(`40px ${FACE}`);
  const key = [text, Math.round(capHeight), Math.round(maxWidth), ink, boil, ready].join('|');
  const hit = bitmaps.get(key);
  if (hit) return hit;

  const probe = makeOffscreen(8, 8);
  if (!probe) return null;
  const font = (px: number) => `400 ${px}px ${FACE}, "Oswald", "Arial Narrow", sans-serif`;
  probe.ctx.font = font(100);
  const track = 0.035;
  const chars = Array.from(text);
  const advance = chars.reduce((sum, ch) => sum + probe.ctx.measureText(ch).width / 100 + track, -track);
  const px = Math.min(capHeight / 0.7, maxWidth / Math.max(0.01, advance));
  const radius = Math.ceil(Math.hypot(advance * px, px * 0.8) / 2 + px * 0.12);
  const made = makeOffscreen(radius * 2, radius * 2);
  if (!made) return null;
  const g = made.ctx;
  g.font = font(px);
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  // The reference lettering is a touch heavier than the face.
  g.strokeStyle = ink;
  g.lineWidth = px * 0.016;
  let x = radius - (advance * px) / 2;
  chars.forEach((ch, i) => {
    const width = g.measureText(ch).width;
    const jitter = Math.sin((i + 1) * 12.9898 + boil * 4.7);
    g.save();
    g.translate(x + width / 2, radius + px * 0.35 + jitter * px * 0.006);
    g.rotate(jitter * 0.018);
    g.fillText(ch, 0, 0);
    g.strokeText(ch, 0, 0);
    g.restore();
    x += width + track * px;
  });
  const entry = { canvas: made.canvas, radius };
  if (bitmaps.size >= 12) bitmaps.delete(bitmaps.keys().next().value!);
  bitmaps.set(key, entry);
  return entry;
}

const CONTROLS: ControlDefinition[] = [
  { key: 'card', label: 'Card colour', type: 'select', default: 'cycle', options: [
    { value: 'cycle', label: 'Change every word' },
    ...CARDS.map(({ value, label }) => ({ value, label })),
  ] },
  { key: 'size', label: 'Word size', type: 'slider', min: 0.6, max: 1.4, step: 0.05, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
  { key: 'spin', label: 'Spin', type: 'slider', min: 0, max: 1.5, step: 0.05, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
];

export const titleSequence: LyricRenderer = {
  kind: 'lyric',
  id: 'title-sequence',
  name: 'Title Sequence',
  description: 'One word per card: condensed caps that twirl in, boil and wind off over flat colour.',
  category: 'Typography',
  fontStack: FACE,
  previewCycle: 4,
  controls: CONTROLS,
  defaultConfig: configFromControls(CONTROLS),
  draw(frame: LyricFrame) {
    const { ctx: g, width: w, height: h, config, line } = frame;
    if (w <= 0 || h <= 0) return;
    ensureStackLoaded(FACE);
    const word = line.upcoming ? null : titleWord(line, frame.time * 1000);
    const count = Math.max(0, line.index) * 2 + (word?.order ?? 0);
    const card = CARDS.find((c) => c.value === readString(config, 'card', 'cycle')) ?? CARDS[count % CARDS.length]!;
    g.save();
    const paperGrad = g.createLinearGradient(0, 0, 0, h);
    paperGrad.addColorStop(0, shadeHex(card.paper, 0.03));
    paperGrad.addColorStop(1, shadeHex(card.paper, -0.045));
    g.fillStyle = paperGrad;
    g.fillRect(0, 0, w, h);
    // A whisper of paper tooth so the flat card reads as printed stock.
    const seed = Array.from(card.value).reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
    paperTooth(g, w, h, seed, Math.min(1600, Math.round((w * h) / 9000)), 0.04);
    softVignette(g, w, h, 0.07);
    g.restore();
    if (!word) return;

    const text = word.text.toUpperCase();
    const capHeight = Math.min(w, h) * SIZES[count % SIZES.length]! * readNumber(config, 'size', 1);
    const spin = frame.reduceMotion ? 0 : readNumber(config, 'spin', 1);
    // Short words compress the move so it still completes.
    const step = Math.min(FRAME_MS, word.hold / 18);
    const entering = word.age / step;
    const leaving = (word.hold - word.age) / step - 1;
    const exit = leaving < EXIT.turn.length - 1;
    const track = exit ? EXIT : ENTER;
    const frameAt = exit ? leaving : entering;
    // Hand-set boil, held for three reference frames at a time.
    const boil = frame.reduceMotion ? 0 : Math.floor(word.age / (FRAME_MS * 3)) % 3;
    const settled = !exit && entering >= ENTER.turn.length - 1;
    const sway = settled && !frame.reduceMotion ? Math.sin(word.age / 190) * 2.2 : 0;
    const turn = ((at(track.turn, frameAt) * spin + sway) * Math.PI) / 180;
    const scale = frame.reduceMotion ? 1 : lerp(1, at(track.scale, frameAt), Math.min(1, spin));

    const bitmap = wordBitmap(text, capHeight, w * 0.86, card.ink, boil);
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(scale, scale);
    if (bitmap) {
      twirl(g, bitmap.canvas, bitmap.radius, turn, at(track.twist, frameAt));
    } else {
      g.rotate(turn);
      g.fillStyle = card.ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `400 ${capHeight / 0.7}px ${FACE}, sans-serif`;
      g.fillText(text, 0, 0, w * 0.86);
    }
    g.restore();
  },
};
