/**
 * Margin Note — a marker-pen note that writes itself over the footage.
 *
 * Rebuilt from a supplied reference clip: a small monospaced sleeve line stays
 * pinned in the top corner while each lyric is hand-written below it in a thin
 * warm-white marker. Lines accumulate down the frame like notes on a pad, each
 * one wiped in from left to right by a soft pen head, and retired notes break
 * up into dust instead of fading.
 *
 * Everything here is Canvas2D. The pen head is a soft horizontal alpha mask on
 * a reusable offscreen layer, the dust is a thresholded noise tile painted with
 * `destination-out`, and both are keyed to the frame clock, so the editor, the
 * catalogue thumbnails, posters and the recorded export agree frame for frame.
 */
import {
  readNumber,
  readString,
  type ControlDefinition,
  type LyricFrame,
  type LyricRenderer,
  type LyricView,
} from '@/engine/contracts';
import { anchorY, drawTrackedText, fontSpec, measureTracked, withAlpha, wrapText } from '@/engine/text';
import { hashNoise } from '../../shared';
import { engravedFrame, flourish, glint, METALS } from '../luxe';

/**
 * Thin marker hand of the reference note: tall ascenders, a small x-height and
 * a light liner. Waiting for the Sunrise is the closest public face; Caveat and
 * the system script stacks keep the note legible offline.
 */
const HAND_STACK =
  '"Waiting for the Sunrise", "Caveat", "Bradley Hand", "Segoe Script", cursive';
const CAPTION_STACK = '"JetBrains Mono", "Space Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

const INK = '#f5f2ec';
const CAPTION_INK = '#6b5434';
const PAPER_INK = '#1b2140';
/** Steps in the dust tile set: one tile per eighth of the ink removed. */
const DUST_STEPS = 8;
/** Rows a single lyric may wrap to before it is squeezed instead. */
const MAX_ROWS_PER_NOTE = 2;
const MAX_DUST_TILES = 64;

/* --------------------------------------------------------------- controls */

const controls: ControlDefinition[] = [
  {
    key: 'caption',
    label: 'Sleeve caption',
    type: 'text',
    default: '01 · your track title',
    hint: 'The small monospaced line pinned in the corner: track number, title, any credit.',
    group: 'Caption',
  },
  {
    key: 'captionCase',
    label: 'Caption case',
    type: 'select',
    default: 'lower',
    options: [
      { value: 'lower', label: 'Lowercase' },
      { value: 'keep', label: 'As typed' },
      { value: 'upper', label: 'Uppercase' },
    ],
    group: 'Caption',
  },
  {
    key: 'captionSize',
    label: 'Caption size',
    type: 'slider',
    min: 0.014,
    max: 0.05,
    step: 0.001,
    default: 0.025,
    format: (value: number) => `${(value * 100).toFixed(1)}% of stage height`,
    group: 'Caption',
  },
  {
    key: 'stationery',
    label: 'Stationery',
    type: 'select',
    default: 'atelier',
    options: [{ value: 'atelier', label: 'Atelier (gilt)' }, { value: 'classic', label: 'Classic desk' }],
    group: 'Handwriting',
  },
  {
    key: 'ink',
    label: 'Marker colour',
    type: 'color',
    default: INK,
    group: 'Handwriting',
  },
  {
    key: 'handSize',
    label: 'Handwriting size',
    type: 'slider',
    min: 0.03,
    max: 0.11,
    step: 0.001,
    default: 0.059,
    format: (value: number) => `${(value * 100).toFixed(1)}% of stage height`,
    group: 'Handwriting',
  },
  {
    key: 'condense',
    label: 'Letter width',
    type: 'slider',
    min: 0.7,
    max: 1.05,
    step: 0.01,
    default: 0.86,
    format: (value: number) => `${Math.round(value * 100)}%`,
    hint: 'The reference hand is narrow for its height; condensing the face matches it.',
    group: 'Handwriting',
  },
  {
    key: 'lineGap',
    label: 'Note spacing',
    type: 'slider',
    min: 0.7,
    max: 1.8,
    step: 0.01,
    default: 1.11,
    format: (value: number) => `${value.toFixed(2)} × letter height`,
    hint: 'The reference sets the rows tight, so ascenders and descenders nearly touch.',
    group: 'Handwriting',
  },
  {
    key: 'slant',
    label: 'Line slant',
    type: 'slider',
    min: -5,
    max: 3,
    step: 0.1,
    default: -1.8,
    format: (value: number) => `${value.toFixed(1)}°`,
    hint: 'Hand-written rows rise to the right; negative values lean that way.',
    group: 'Handwriting',
  },
  {
    key: 'wobble',
    label: 'Hand wobble',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.6,
    group: 'Handwriting',
  },
  {
    key: 'grain',
    label: 'Marker grain',
    type: 'slider',
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.45,
    hint: 'Breaks the ink up so it reads as a nib on footage, not vector type.',
    group: 'Handwriting',
  },
  {
    key: 'writeSpeed',
    label: 'Writing time',
    type: 'slider',
    min: 0.3,
    max: 2.4,
    step: 0.05,
    default: 0.9,
    format: (value: number) => `${value.toFixed(2)} s`,
    group: 'Timing',
  },
  {
    key: 'keepNotes',
    label: 'Notes kept',
    type: 'slider',
    min: 1,
    max: 6,
    step: 1,
    default: 4,
    hint: 'How many notes stack before the oldest is dusted off the top.',
    group: 'Timing',
  },
  {
    key: 'dustTime',
    label: 'Dust away',
    type: 'slider',
    min: 0.3,
    max: 2.5,
    step: 0.05,
    default: 1.15,
    format: (value: number) => `${value.toFixed(2)} s`,
    group: 'Timing',
  },
  {
    key: 'noteWidth',
    label: 'Note width',
    type: 'slider',
    min: 0.18,
    max: 0.7,
    step: 0.005,
    default: 0.3,
    format: (value: number) => `${(value * 100).toFixed(0)}% of stage width`,
    hint: 'How far a note may run before it wraps. The reference pad is a narrow column.',
    group: 'Placement',
  },
  {
    key: 'margin',
    label: 'Left margin',
    type: 'slider',
    min: 0.04,
    max: 0.3,
    step: 0.002,
    default: 0.112,
    format: (value: number) => `${(value * 100).toFixed(1)}% of stage width`,
    group: 'Placement',
  },
];

const defaultConfig: Record<string, number | string | boolean> = {};
for (const control of controls) defaultConfig[control.key] = control.default;

/* ------------------------------------------------------ deterministic noise */

/** Integer hash in 0..1, so the dust is identical on every playthrough. */
function hash01(a: number, b: number): number {
  let value = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
  value = Math.imul(value ^ (value >>> 15), 0x85ebca6b);
  value ^= value >>> 13;
  return (value >>> 0) / 4294967296;
}

const dustTiles = new Map<string, HTMLCanvasElement>();

/**
 * A repeating tile in which `step / DUST_STEPS` of the pixels erase whatever
 * they are painted over. Painting tile `step` with `destination-out` removes
 * exactly that fraction of the ink, as stable speckles.
 */
function dustTile(seed: number, step: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${seed}:${step}`;
  const cached = dustTiles.get(key);
  if (cached) return cached;
  const size = 72;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(size, size);
  const threshold = step / DUST_STEPS;
  for (let index = 0; index < size * size; index += 1) {
    const erase = hash01(seed + 1, index + 17) < threshold;
    const offset = index * 4;
    image.data[offset] = 0;
    image.data[offset + 1] = 0;
    image.data[offset + 2] = 0;
    image.data[offset + 3] = erase ? 255 : 0;
  }
  ctx.putImageData(image, 0, 0);
  if (dustTiles.size > MAX_DUST_TILES) dustTiles.clear();
  dustTiles.set(key, canvas);
  return canvas;
}

/* ------------------------------------------------------------ scratch layer */

interface Scratch {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
}

let scratch: Scratch | null = null;

/** One reusable offscreen layer: each note is masked, then blitted at once. */
function scratchLayer(width: number, height: number): Scratch | null {
  if (typeof document === 'undefined') return null;
  if (!scratch || scratch.width !== width || scratch.height !== height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    scratch = { canvas, ctx, width, height };
  }
  const layer = scratch;
  layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
  layer.ctx.globalAlpha = 1;
  layer.ctx.globalCompositeOperation = 'source-over';
  layer.ctx.clearRect(0, 0, width, height);
  return layer;
}

/* ------------------------------------------------------------------ layout */

interface NoteRow {
  text: string;
  /** Seed for this row's wobble, derived from its note. */
  seed: number;
  /** Measured width in text units, before condensation. */
  width: number;
  /** Horizontal squeeze when even a wrapped row will not fit the column. */
  fit: number;
  /** Progress of the pen head, 0..1. Older rows are already written. */
  written: number;
  /** Dust progress, 0..1. Zero for notes that are staying put. */
  dust: number;
}

interface PlacedRow extends NoteRow {
  slot: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(value: number): number {
  const t = clamp01(value);
  return 1 - (1 - t) ** 3;
}

/**
 * Break one lyric into at most two rows that fit the note column. Blank lines
 * return nothing, so a gap in the lyrics leaves no empty slot.
 */
function noteRows(
  frame: LyricFrame,
  text: string,
  sizePx: number,
  trackingPx: number,
  column: { visual: number; wrap: number },
  condense: number,
  seed: number,
): NoteRow[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const { ctx } = frame;
  ctx.font = fontSpec(sizePx, 400, HAND_STACK);
  let lines = wrapText(ctx, clean, column.wrap, trackingPx);
  if (lines.length > MAX_ROWS_PER_NOTE) {
    const kept = lines.slice(0, MAX_ROWS_PER_NOTE);
    kept[MAX_ROWS_PER_NOTE - 1] = `${kept[MAX_ROWS_PER_NOTE - 1]} ${lines[MAX_ROWS_PER_NOTE]}`;
    lines = kept;
  }
  return lines.map((line, index) => {
    const width = measureTracked(ctx, line, trackingPx).width;
    const rendered = width * condense;
    return {
      text: line,
      seed: seed + index * 7,
      width,
      fit: rendered > column.visual && rendered > 0 ? column.visual / rendered : 1,
      written: 1,
      dust: 0,
    };
  });
}

/* ----------------------------------------------------------------- caption */

function drawCaption(frame: LyricFrame, baseline: number, x: number, sizePx: number): void {
  const { ctx, config } = frame;
  const text = readString(config, 'caption', '01 · your track title').trim();
  if (!text) return;
  const casing = readString(config, 'captionCase', 'lower');
  const cased = casing === 'upper' ? text.toUpperCase() : casing === 'keep' ? text : text.toLowerCase();
  ctx.save();
  ctx.font = fontSpec(sizePx, 400, CAPTION_STACK);
  ctx.shadowColor = 'rgba(255, 252, 244, 0.6)';
  ctx.shadowBlur = sizePx * 0.6;
  ctx.shadowOffsetY = sizePx * 0.06;
  ctx.globalAlpha *= 0.9;
  drawTrackedText(ctx, cased, x, baseline, sizePx * 0.02, 'left', withAlpha(CAPTION_INK, 0.95));
  ctx.restore();
}

/* ------------------------------------------------------------- note stack */

interface CollectedNote {
  text: string;
  current: boolean;
  seed: number;
}

/** The notes on the pad, oldest first, including the line being sung. */
function collectNotes(line: LyricView, keep: number): CollectedNote[] {
  const history = (line.history ?? []).filter((entry) => entry.text.trim().length > 0);
  const notes: CollectedNote[] = history.slice(-(keep + 1)).map((entry, index) => ({
    text: entry.text,
    current: false,
    seed: 1000 + index * 131 + Math.round(entry.startMs / 1000),
  }));
  notes.push({ text: line.text, current: true, seed: 4000 + Math.round(line.startMs / 1000) });
  return notes;
}

/** Seconds into the active line, read from its progress so previews loop. */
function elapsedSeconds(line: LyricView): number {
  const span = Math.max(0.05, (line.endMs - line.startMs) / 1000);
  return clamp01(line.progress) * span;
}

/* ---------------------------------------------------------- desk backdrop */

/**
 * A quiet overhead writing-desk scene: warm timber, a sheet of lightly ruled
 * paper, and a fountain pen resting beside it. The lyric ink is drawn over the
 * paper by the existing note-writing animation.
 */
function drawDeskBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();

  // Full-frame warm timber desktop.
  const wood = ctx.createLinearGradient(0, 0, width, height);
  wood.addColorStop(0, '#806044');
  wood.addColorStop(0.48, '#a27a53');
  wood.addColorStop(1, '#65472f');
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, width, height);

  // Long, understated grain lines.
  for (let i = 0; i < 34; i += 1) {
    const y = (i / 34) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(width * 0.28, y + Math.sin(i * 1.7) * height * 0.012,
      width * 0.7, y - Math.cos(i * 0.9) * height * 0.01, width, y + Math.sin(i) * height * 0.008);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(48, 29, 17, 0.13)' : 'rgba(238, 203, 158, 0.07)';
    ctx.lineWidth = Math.max(1, height * 0.0015);
    ctx.stroke();
  }

  // Paper sheet with a soft lift and a warm, uncoated surface.
  const portrait = height > width * 1.15;
  const paperX = width * 0.065;
  const paperY = height * 0.075;
  const paperW = width * (portrait ? 0.87 : 0.59);
  const paperH = height * 0.85;
  ctx.shadowColor = 'rgba(25, 14, 7, 0.42)';
  ctx.shadowBlur = height * 0.035;
  ctx.shadowOffsetX = width * 0.008;
  ctx.shadowOffsetY = height * 0.014;
  ctx.fillStyle = '#f2eee3';
  ctx.fillRect(paperX, paperY, paperW, paperH);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  // Fine paper edge and subtle ruled lines, kept clear behind the handwriting.
  ctx.strokeStyle = 'rgba(91, 79, 62, 0.18)';
  ctx.lineWidth = Math.max(1, height * 0.001);
  ctx.strokeRect(paperX, paperY, paperW, paperH);
  const ruleStart = paperY + height * 0.105;
  const ruleGap = height * 0.067;
  for (let y = ruleStart; y < paperY + paperH - height * 0.035; y += ruleGap) {
    ctx.beginPath();
    ctx.moveTo(paperX + width * 0.035, y);
    ctx.lineTo(paperX + paperW - width * 0.025, y);
    ctx.strokeStyle = 'rgba(103, 139, 157, 0.17)';
    ctx.stroke();
  }
  // A faint red margin rule gives the sheet its notebook character.
  ctx.beginPath();
  ctx.moveTo(paperX + width * 0.075, paperY + height * 0.025);
  ctx.lineTo(paperX + width * 0.075, paperY + paperH - height * 0.025);
  ctx.strokeStyle = 'rgba(181, 91, 79, 0.28)';
  ctx.stroke();

  // Dark lacquer fountain pen resting diagonally to the right of the page.
  ctx.save();
  // On a tall stage the pen lies across the foot of the page.
  ctx.translate(width * (portrait ? 0.46 : 0.79), height * (portrait ? 0.84 : 0.49));
  ctx.rotate(portrait ? -1.45 : -0.62);
  const penLength = portrait ? width * 0.66 : height * 0.66;
  const penWidth = Math.max(8, Math.min(width, height) * (portrait ? 0.035 : 0.022));
  ctx.shadowColor = 'rgba(25, 14, 7, 0.38)';
  ctx.shadowBlur = height * 0.018;
  ctx.shadowOffsetX = width * 0.006;
  ctx.shadowOffsetY = height * 0.012;
  const barrel = ctx.createLinearGradient(-penWidth, 0, penWidth, 0);
  barrel.addColorStop(0, '#17191b');
  barrel.addColorStop(0.28, '#55585a');
  barrel.addColorStop(0.52, '#202326');
  barrel.addColorStop(1, '#090b0d');
  ctx.fillStyle = barrel;
  ctx.beginPath();
  ctx.roundRect(-penWidth * 0.5, -penLength * 0.39, penWidth, penLength * 0.78, penWidth * 0.45);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#b99a62';
  ctx.fillRect(-penWidth * 0.52, -penLength * 0.25, penWidth * 1.04, height * 0.008);
  ctx.fillRect(-penWidth * 0.52, penLength * 0.22, penWidth * 1.04, height * 0.008);
  // Tapered metal nib.
  ctx.fillStyle = '#c6b58e';
  ctx.beginPath();
  ctx.moveTo(-penWidth * 0.48, penLength * 0.39);
  ctx.lineTo(penWidth * 0.48, penLength * 0.39);
  ctx.lineTo(0, penLength * 0.49);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(51, 44, 32, 0.7)';
  ctx.lineWidth = Math.max(1, height * 0.001);
  ctx.beginPath();
  ctx.moveTo(0, penLength * 0.405);
  ctx.lineTo(0, penLength * 0.485);
  ctx.stroke();
  ctx.restore();

  // Soft vignette to keep the paper as the visual focus.
  const vignette = ctx.createRadialGradient(width * 0.46, height * 0.48, height * 0.18, width * 0.5, height * 0.5, width * 0.78);
  vignette.addColorStop(0, 'rgba(25, 16, 9, 0)');
  vignette.addColorStop(1, 'rgba(25, 16, 9, 0.22)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** Gilt edge, engraved corners, wax seal and gold pen fittings over the desk. */
function drawAtelierDetails(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
  const paperX = width * 0.065;
  const paperY = height * 0.075;
  const portrait = height > width * 1.15;
  const paperW = width * (portrait ? 0.87 : 0.59);
  const paperH = height * 0.85;
  ctx.save();
  ctx.translate(paperX, paperY);
  engravedFrame(ctx, paperW, paperH, METALS.gold, 0.95);
  ctx.restore();

  const r = Math.min(width, height) * 0.062;
  const sx = paperX + paperW - r * 0.25;
  const sy = paperY + paperH - r * 1.6;
  ctx.save();
  ctx.shadowColor = 'rgba(20,6,4,0.5)'; ctx.shadowBlur = r * 0.45; ctx.shadowOffsetY = r * 0.18;
  const wax = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r * 1.15);
  wax.addColorStop(0, '#c2414a'); wax.addColorStop(0.6, '#86141f'); wax.addColorStop(1, '#4a070f');
  ctx.fillStyle = wax;
  ctx.beginPath();
  for (let i = 0; i <= 64; i += 1) {
    const a = (i / 64) * Math.PI * 2;
    const rr = r * (1 + Math.sin(a * 5 + 1) * 0.05 + Math.sin(a * 11) * 0.025);
    ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
  }
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,205,190,0.4)'; ctx.lineWidth = r * 0.07;
  ctx.beginPath(); ctx.arc(sx, sy, r * 0.68, 0, Math.PI * 2); ctx.stroke();
  // A pressed scroll and star, so the seal carries no lettering of its own.
  flourish(ctx, sx, sy + r * 0.24, r * 1.05, 1, METALS.gold);
  glint(ctx, sx, sy - r * 0.14, r * 0.32, 0.95, '#f3d58c');
  ctx.restore();

  // Gold bands, nib and a travelling highlight on the pen.
  ctx.save();
  ctx.translate(width * (portrait ? 0.46 : 0.79), height * (portrait ? 0.84 : 0.49));
  ctx.rotate(portrait ? -1.45 : -0.62);
  const length = portrait ? width * 0.66 : height * 0.66;
  const pen = Math.max(8, Math.min(width, height) * (portrait ? 0.035 : 0.022));
  const metal = ctx.createLinearGradient(-pen * 0.55, 0, pen * 0.55, 0);
  metal.addColorStop(0, '#7a5418'); metal.addColorStop(0.3, '#fff0b8'); metal.addColorStop(0.55, '#c89a42'); metal.addColorStop(1, '#5c3d10');
  ctx.fillStyle = metal;
  for (const [at, depth] of [[-0.39, 0.035], [-0.25, 0.02], [-0.215, 0.006], [0.22, 0.02], [0.34, 0.05]] as const) {
    ctx.fillRect(-pen * 0.54, length * at, pen * 1.08, length * depth);
  }
  ctx.beginPath();
  ctx.moveTo(-pen * 0.44, length * 0.39); ctx.lineTo(pen * 0.44, length * 0.39); ctx.lineTo(0, length * 0.49);
  ctx.fill();
  ctx.strokeStyle = '#4a3108'; ctx.lineWidth = Math.max(1, pen * 0.06);
  ctx.beginPath(); ctx.moveTo(0, length * 0.42); ctx.lineTo(0, length * 0.485); ctx.stroke();
  glint(ctx, -pen * 0.15, -length * 0.3 + ((time * 0.12) % 1) * length * 0.6, pen * 0.9, 0.55);
  ctx.restore();
}

/* -------------------------------------------------------------------- draw */

interface RowDrawOptions {
  x: number;
  baseline: number;
  slant: number;
  sizePx: number;
  trackingPx: number;
  condense: number;
  ink: string;
  grain: number;
  wobble: number;
  layer: Scratch;
  pad: number;
}

function drawRow(frame: LyricFrame, row: PlacedRow, options: RowDrawOptions): void {
  const { ctx } = frame;
  const { sizePx, trackingPx, ink, layer, pad } = options;
  const { canvas, ctx: inkCtx } = layer;
  const layerWidth = layer.width;
  const layerHeight = layer.height;
  const baselineLocal = pad + sizePx * 1.15;

  inkCtx.setTransform(1, 0, 0, 1, 0, 0);
  inkCtx.globalAlpha = 1;
  inkCtx.globalCompositeOperation = 'source-over';
  inkCtx.clearRect(0, 0, layerWidth, layerHeight);
  inkCtx.font = fontSpec(sizePx, 400, HAND_STACK);
  inkCtx.textAlign = 'left';
  inkCtx.textBaseline = 'alphabetic';
  const scale = row.fit * options.condense;
  const space = (trackingPx + measureTracked(inkCtx, ' ', 0).width) * scale;
  const words = row.text.split(' ').filter(Boolean);
  // Two lay-downs of the same nib: the marker in the reference sits heavier
  // than one pass of the face, and the second pass only fattens the edges.
  const paint = (alpha: number, bleed: number, blur: number) => {
    inkCtx.shadowColor = withAlpha(ink, bleed);
    inkCtx.shadowBlur = blur;
    let cursor = pad;
    words.forEach((word, index) => {
      const wordSeed = row.seed * 13 + index * 3.7;
      const dy = (hashNoise(wordSeed) - 0.5) * sizePx * 0.09 * options.wobble;
      const rotation = (hashNoise(wordSeed + 1.7) - 0.5) * 0.012 * options.wobble;
      inkCtx.save();
      inkCtx.translate(cursor, baselineLocal + dy);
      inkCtx.rotate(rotation);
      inkCtx.scale(scale, row.fit);
      drawTrackedText(inkCtx, word, 0, 0, trackingPx, 'left', withAlpha(ink, alpha));
      inkCtx.restore();
      cursor += measureTracked(inkCtx, word, trackingPx).width * scale + space;
    });
  };
  paint(0.9, 0.34, sizePx * 0.05);
  paint(0.34, 0, 0);
  inkCtx.shadowBlur = 0;

  // Marker grain: nib texture, thinned out of the same noise family.
  if (options.grain > 0.01) {
    const tile = dustTile(row.seed + 3, 1);
    const pattern = tile ? inkCtx.createPattern(tile, 'repeat') : null;
    if (pattern) {
      inkCtx.globalCompositeOperation = 'destination-out';
      inkCtx.globalAlpha = options.grain * 0.55;
      inkCtx.fillStyle = pattern;
      inkCtx.fillRect(0, 0, layerWidth, layerHeight);
      inkCtx.globalAlpha = 1;
    }
  }

  // The pen head: a soft vertical cut that sweeps left to right.
  if (row.written < 1) {
    const head = pad + row.width * row.fit * options.condense * row.written;
    const soft = Math.max(1.5, sizePx * 0.22);
    const gradient = inkCtx.createLinearGradient(head - soft, 0, head + soft, 0);
    gradient.addColorStop(0, 'rgba(0,0,0,1)');
    gradient.addColorStop(0.55, 'rgba(0,0,0,0.55)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    inkCtx.globalCompositeOperation = 'destination-in';
    inkCtx.fillStyle = gradient;
    inkCtx.fillRect(0, 0, layerWidth, layerHeight);
  }

  // Dust: stepped noise tiles erase the ink in stable specks.
  if (row.dust > 0) {
    inkCtx.globalCompositeOperation = 'destination-out';
    const scaled = row.dust * DUST_STEPS;
    const step = Math.min(DUST_STEPS, Math.floor(scaled));
    const fraction = clamp01(scaled - step);
    const passes: [number, number][] = [
      [step, 1],
      [step + 1, fraction],
    ];
    for (const [level, alpha] of passes) {
      if (level > DUST_STEPS || alpha <= 0.001) continue;
      const tile = dustTile(row.seed + 5, level);
      const pattern = tile ? inkCtx.createPattern(tile, 'repeat') : null;
      if (!pattern) continue;
      inkCtx.globalAlpha = alpha;
      inkCtx.fillStyle = pattern;
      inkCtx.fillRect(0, 0, layerWidth, layerHeight);
    }
    inkCtx.globalAlpha = 1;
  }

  ctx.save();
  ctx.globalAlpha *= 1 - 0.55 * row.dust;
  ctx.translate(options.x, options.baseline);
  ctx.rotate(options.slant);
  ctx.drawImage(canvas, -pad, -baselineLocal);
  ctx.restore();
}

function draw(frame: LyricFrame): void {
  const { width, height, config, line, typography, reduceMotion } = frame;

  drawDeskBackdrop(frame.ctx, width, height);
  if (readString(config, 'stationery', 'atelier') === 'atelier') {
    drawAtelierDetails(frame.ctx, width, height, reduceMotion ? 0 : frame.time);
  }

  // The default near-white marker vanishes on the cream sheet, so it writes in
  // fountain-pen blue-black unless the user picks a colour of their own.
  const chosen = readString(config, 'ink', INK);
  const ink = chosen.toLowerCase() === INK.toLowerCase() ? PAPER_INK : chosen;
  const atelier = readString(config, 'stationery', 'atelier') === 'atelier';
  // The atelier page fills the sheet with a larger hand.
  const hand = atelier ? 1.45 : 1;
  const margin = readNumber(config, 'margin', 0.112);
  const portrait = height > width * 1.15;
  const stageSize = portrait ? width * 1.25 : height;
  const sizePx = Math.max(6, readNumber(config, 'handSize', 0.059) * stageSize * hand);
  const captionSize = Math.max(5, readNumber(config, 'captionSize', 0.025) * Math.min(height, width * 1.25));
  const lineGap = sizePx * Math.max(0.5, readNumber(config, 'lineGap', 0.97));
  const keep = Math.max(1, Math.min(6, Math.round(readNumber(config, 'keepNotes', 4))));
  const condense = Math.max(0.5, Math.min(1.2, readNumber(config, 'condense', 1.11)));
  const writeTime = Math.max(0.1, readNumber(config, 'writeSpeed', 0.9));
  const dustTime = Math.max(0.1, readNumber(config, 'dustTime', 1.15));
  const slant = (readNumber(config, 'slant', -1.8) * Math.PI) / 180;
  const wobble = reduceMotion ? 0 : clamp01(readNumber(config, 'wobble', 0.6));
  const grain = clamp01(readNumber(config, 'grain', 0.45));
  const trackingPx = sizePx * 0.018;

  const left = width * (atelier ? Math.max(margin, 0.155) : margin);
  const visualColumn = Math.max(
    sizePx * 2,
    width * (portrait ? 0.68 : Math.min(atelier ? 0.48 : 1, Math.max(0.1, readNumber(config, 'noteWidth', 0.3)) * hand)),
  );
  const column = { visual: visualColumn, wrap: visualColumn / condense };
  const stackTop =
    anchorY(typography.position, height) - ((keep - 1) * lineGap) / 2 - lineGap * 0.2;

  // The caption is pinned to the top of a full pad, so it holds still while the
  // pad fills up from the first line.
  if (line.hasLyrics) drawCaption(frame, stackTop - lineGap * 2.35, left, captionSize);
  if (!line.hasLyrics || line.upcoming) return;

  const notes = collectNotes(line, keep);
  const elapsed = elapsedSeconds(line);
  const writeProgress = reduceMotion ? 1 : clamp01(elapsed / writeTime);
  const shown = notes.slice(-(keep + 1));
  // Past capacity the oldest note is dusted off; the rest slide up one row as
  // the newest lands, so the pad scrolls instead of jumping a slot.
  const retiring = notes.length > keep;
  const shift = retiring ? easeOutCubic(writeProgress) : 0;

  // A wrapped line costs two rows, so the pad is budgeted in rows: one spare
  // row for the note that is dusting away, and whole notes dropped from the
  // top once a long line would push the block past it.
  const blocks = shown.map((note) => ({
    note,
    rows: noteRows(frame, note.text, sizePx, trackingPx, column, condense, note.seed),
  }));
  let budget = keep + 1;
  const selected: typeof blocks = [];
  for (let index = blocks.length - 1; index >= 0; index -= 1) {
    const block = blocks[index];
    if (!block || block.rows.length > budget) break;
    budget -= block.rows.length;
    selected.unshift(block);
  }

  const rows: PlacedRow[] = [];
  for (const block of selected) {
    const dust = retiring && block === selected[0] ? clamp01(elapsed / dustTime) : 0;
    for (const row of block.rows) {
      rows.push({
        ...row,
        slot: rows.length - shift,
        written: block.note.current ? writeProgress : 1,
        dust,
      });
    }
  }
  if (rows.length === 0) return;

  const blockRows = Math.min(rows.length, keep);
  const firstBaseline = anchorY(typography.position, height) - ((blockRows - 1) * lineGap) / 2 - lineGap * 0.2;

  const pad = Math.ceil(sizePx * 0.5);
  const layer = scratchLayer(
    Math.ceil(visualColumn) + pad * 2,
    Math.ceil(sizePx * 1.9) + pad * 2,
  );
  if (!layer) return;

  for (const row of rows) {
    const seed = Math.round(row.seed);
    const rowSlant = slant + (hashNoise(seed * 3.1) - 0.5) * 0.012 * wobble;
    const jitterX = (hashNoise(seed * 7.7) - 0.5) * width * 0.014 * wobble;
    const jitterY = (hashNoise(seed * 11.3) - 0.5) * sizePx * 0.12 * wobble;
    const baseline = firstBaseline + row.slot * lineGap + jitterY;
    if (baseline < -lineGap * 1.5 || baseline > height + lineGap) continue;
    drawRow(frame, row, {
      x: left + jitterX,
      baseline,
      slant: rowSlant,
      sizePx,
      trackingPx,
      condense,
      ink,
      grain,
      wobble,
      layer,
      pad,
    });
  }
}

export const MARGIN_NOTE_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'margin-note',
  name: 'Margin Note',
  category: 'Handwriting & Ink',
  description:
    'A sleeve line in the corner and marker-pen lyrics that write themselves on, stack like notes and dust away.',
  controls,
  defaultConfig,
  previewCycle: 3.6,
  fontStack: HAND_STACK,
  draw,
};
