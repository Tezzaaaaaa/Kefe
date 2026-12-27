/**
 * Canvas text helpers shared by every lyric renderer.
 *
 * Letter tracking is applied manually (rather than with the newer
 * `ctx.letterSpacing`) so spacing is identical across browsers, including
 * engines used for recording.
 */
import type { LayerConfig, LyricLine, TypographySettings } from '@/domain/project';
import { readNumber, type LyricView } from './contracts';

export function applyCasing(text: string, casing: TypographySettings['casing']): string {
  switch (casing) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text.replace(/\w\S*/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
    default:
      return text;
  }
}

export function fontSpec(sizePx: number, weight: number, stack: string): string {
  return `${weight} ${sizePx}px ${stack}`;
}

export interface TrackedMeasurement {
  width: number;
  glyphs: string[];
}

export function measureTracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  trackingPx: number,
): TrackedMeasurement {
  const glyphs = Array.from(text);
  let width = 0;
  for (const glyph of glyphs) width += ctx.measureText(glyph).width + trackingPx;
  if (glyphs.length > 0) width -= trackingPx;
  return { width: Math.max(0, width), glyphs };
}

export type TextAlign = 'left' | 'center' | 'right';

export function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  trackingPx: number,
  align: TextAlign,
  fill: string,
  baseline: CanvasTextBaseline = 'alphabetic',
): number {
  const { width, glyphs } = measureTracked(ctx, text, trackingPx);
  let cursor = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  ctx.textAlign = 'left';
  ctx.textBaseline = baseline;
  ctx.fillStyle = fill;
  for (const glyph of glyphs) {
    ctx.fillText(glyph, cursor, y);
    cursor += ctx.measureText(glyph).width + trackingPx;
  }
  return width;
}

/** Greedy word wrap using tracked measurement. */
export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  trackingPx: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0] ?? '';
  for (let i = 1; i < words.length; i += 1) {
    const word = words[i] ?? '';
    const candidate = `${current} ${word}`;
    if (measureTracked(ctx, candidate, trackingPx).width <= maxWidth) current = candidate;
    else {
      lines.push(current);
      current = word;
    }
  }
  lines.push(current);
  return lines;
}

/** Block layout used by most lyric treatments. */
export interface TextBlockLayout {
  lines: string[];
  sizePx: number;
  lineHeightPx: number;
  totalHeight: number;
  trackingPx: number;
}

export function layoutTextBlock(options: {
  ctx: CanvasRenderingContext2D;
  text: string;
  maxWidth: number;
  height: number;
  stack: string;
  weight: number;
  sizePct: number;
  lineHeight: number;
  tracking: number;
  maxLines?: number;
}): TextBlockLayout {
  const { ctx, text, maxWidth, height, stack, weight, sizePct, lineHeight, tracking } = options;
  const maxLines = options.maxLines ?? 4;
  let sizePx = (sizePct / 100) * height;
  ctx.font = fontSpec(sizePx, weight, stack);
  let trackingPx = tracking * sizePx;
  let lines = wrapText(ctx, text, maxWidth, trackingPx);

  // Shrink to fit when the line count exceeds the treatment's capacity.
  let guard = 0;
  while (lines.length > maxLines && sizePx > 12 && guard < 24) {
    sizePx *= 0.9;
    trackingPx = tracking * sizePx;
    ctx.font = fontSpec(sizePx, weight, stack);
    lines = wrapText(ctx, text, maxWidth, trackingPx);
    guard += 1;
  }
  if (lines.length > maxLines) lines = lines.slice(0, maxLines);

  const lineHeightPx = sizePx * lineHeight;
  return {
    lines,
    sizePx,
    lineHeightPx,
    trackingPx,
    totalHeight: lineHeightPx * lines.length,
  };
}

/** Vertical anchor for the typography `position` setting. */
export function anchorY(position: TypographySettings['position'], height: number): number {
  if (position === 'upper') return height * 0.3;
  if (position === 'lower') return height * 0.72;
  return height * 0.5;
}

/** Hex/rgb colour with modified alpha. Falls back to the input on parse failure. */
export function withAlpha(color: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  if (color.startsWith('#') && (color.length === 7 || color.length === 4)) {
    const hex = color.length === 4 ? `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}` : color;
    const r = Number.parseInt(hex.slice(1, 3), 16);
    const g = Number.parseInt(hex.slice(3, 5), 16);
    const b = Number.parseInt(hex.slice(5, 7), 16);
    if ([r, g, b].every((channel) => Number.isFinite(channel))) {
      return `rgba(${r}, ${g}, ${b}, ${clamped})`;
    }
  }
  if (color.startsWith('rgb(')) return color.replace('rgb(', 'rgba(').replace(')', `, ${clamped})`);
  return color;
}

/** Stored config key for the words-on-screen slider. */
export const VISIBLE_WORDS_KEY = 'visibleWords';
/** Words shown at once when a saved project has no slider value yet. */
export const DEFAULT_VISIBLE_WORDS = 40;
/** Most words the slider offers at once. */
export const MAX_VISIBLE_WORDS = 40;

/** Clamped whole-word count stored on an effect config (1..MAX_VISIBLE_WORDS). */
export function visibleWordCount(config: LayerConfig): number {
  const raw = readNumber(config, VISIBLE_WORDS_KEY, DEFAULT_VISIBLE_WORDS);
  return Math.max(1, Math.min(MAX_VISIBLE_WORDS, Math.round(raw)));
}

/** Select a moving window of words from the active lyric line. */
export function limitVisibleWords(text: string, requestedCount: number, progress: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const count = Math.max(
    1,
    Math.min(words.length, Math.round(Number.isFinite(requestedCount) ? requestedCount : DEFAULT_VISIBLE_WORDS)),
  );
  if (count >= words.length) return text;
  const clampedProgress = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const lastStart = words.length - count;
  const start = Math.min(lastStart, Math.floor(clampedProgress * (lastStart + 1)));
  return words.slice(start, start + count).join(' ');
}

/** How many past lines a treatment may inspect through `LyricView.history`. */
const HISTORY_WINDOW = 8;

/** Resolve which line is showing and how far through it playback is. */
export function resolveLyricView(
  lines: LyricLine[],
  offsetMs: number,
  timeMs: number,
  durationMs: number,
): LyricView {
  const empty: LyricView = {
    text: '',
    previousText: '',
    nextText: lines[0]?.text ?? '',
    index: -1,
    progress: 0,
    startMs: 0,
    endMs: 0,
    hasLyrics: lines.length > 0,
    upcoming: true,
    history: [],
    previousLines: [],
    nextLines: lines.slice(0, 5).map((entry) => entry.text),
    nextStartMs: (lines[0]?.startMs ?? 0) + offsetMs,
  };
  if (lines.length === 0) return empty;

  const starts = lines.map((line) => line.startMs + offsetMs);
  let index = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (timeMs >= (starts[i] ?? 0)) index = i;
    else break;
  }
  if (index === -1) {
    return { ...empty, nextText: lines[0]?.text ?? '', nextStartMs: starts[0] ?? 0 };
  }

  const start = starts[index] ?? 0;
  const previousLine = lines[index - 1];
  const nextLine = lines[index + 1];
  const naturalEnd = nextLine ? (starts[index + 1] ?? start + 4000) : start + 4000;
  const end = durationMs > start ? Math.min(naturalEnd, Math.max(start + 250, durationMs)) : naturalEnd;
  const currentWordEndMs = lines[index]?.words?.at(-1)?.endMs;
  const previousWordEndMs = previousLine?.words?.at(-1)?.endMs;
  const lineEndMs = currentWordEndMs !== undefined ? currentWordEndMs + offsetMs : end;
  const previousEndMs = previousWordEndMs !== undefined ? previousWordEndMs + offsetMs : start;
  const span = Math.max(1, end - start);
  const progress = Math.max(0, Math.min(1, (timeMs - start) / span));

  const firstHistory = Math.max(0, index - HISTORY_WINDOW);
  const history = lines.slice(firstHistory, index).map((entry, offset) => ({
    text: entry.text,
    startMs: entry.startMs + offsetMs,
    endMs: (lines[firstHistory + offset + 1]?.startMs ?? entry.startMs + 4000) + offsetMs,
  }));

  return {
    text: lines[index]?.text ?? '',
    previousText: lines[index - 1]?.text ?? '',
    nextText: nextLine?.text ?? '',
    history,
    previousLines: lines.slice(Math.max(0, index - 5), index).reverse().map((entry) => entry.text),
    nextLines: lines.slice(index + 1, index + 6).map((entry) => entry.text),
    wordProgress: lines[index]?.words?.map((word) => Math.max(0, Math.min(1, (timeMs - (word.startMs + offsetMs)) / Math.max(1, word.endMs - word.startMs)))),
    wordElapsedMs: lines[index]?.words?.map((word) => timeMs - (word.startMs + offsetMs)),
    wordDurationMs: lines[index]?.words?.map((word) => Math.max(0, word.endMs - word.startMs)),
    wordTexts: lines[index]?.words?.map((word) => word.text),
    previousEndMs,
    lineEndMs,
    nextStartMs: starts[index + 1] ?? lineEndMs,
    index,
    progress,
    startMs: start,
    endMs: end,
    hasLyrics: true,
    upcoming: false,
  };
}
