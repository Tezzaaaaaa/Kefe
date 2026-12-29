/**
 * Word- and syllable-level timing for the karaoke treatments.
 *
 * Enhanced LRC carries per-word (or per-syllable) timestamps, which arrive on
 * `LyricView` as `wordTexts` / `wordElapsedMs` / `wordDurationMs`. Plain LRC
 * only knows where a line starts, so every treatment gets the same fallback:
 * words are laid out on the line and the line's span is shared out by the
 * length of each word. Either way a treatment can highlight, fill or bounce
 * across the line in time with the vocals.
 *
 * Everything here is a pure function of the frame, so preview, scrubbing,
 * posters, thumbnails and the recorded export all agree.
 */
import type { LayerConfig, TypographySettings } from '@/domain/project';
import type { ControlDefinition, LyricFrame, LyricView } from '@/engine/contracts';
import { readNumber } from '@/engine/contracts';
import {
  anchorY,
  applyCasing,
  drawTrackedText,
  fontSpec,
  layoutTextBlock,
  measureTracked,
  withAlpha,
  type TextBlockLayout,
} from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';
import { alignmentX } from '../../shared';

export type WordState = 'sung' | 'active' | 'upcoming';

export interface PlacedWord {
  /** Display text of the word, after the project's casing. */
  text: string;
  /** Index of the wrapped row the word sits on. */
  row: number;
  /** Left edge of the word's ink. */
  x: number;
  centerX: number;
  width: number;
  baseline: number;
  /** Absolute composition time, global offset applied, in milliseconds. */
  startMs: number;
  endMs: number;
  /** 0..1 through the word. */
  progress: number;
  state: WordState;
  /** Running word index across the whole line. */
  index: number;
}

export interface PlacedSyllable {
  text: string;
  wordIndex: number;
  row: number;
  x: number;
  centerX: number;
  width: number;
  baseline: number;
  startMs: number;
  endMs: number;
  progress: number;
  state: WordState;
}

export interface KaraokeLayout {
  text: string;
  layout: TextBlockLayout;
  anchor: number;
  stack: string;
  sizePx: number;
  weight: number;
  trackingPx: number;
  /** Seconds since the (possibly upcoming) line started; negative before it. */
  elapsed: number;
  remaining: number;
}

export interface KaraokeTiming {
  words: PlacedWord[];
  syllables: PlacedSyllable[];
  /** True when the word clock came from the lyric file rather than a guess. */
  timed: boolean;
  lineStartMs: number;
  lineEndMs: number;
  /** True while playback sits before the first vocal. */
  upcoming: boolean;
  layout: KaraokeLayout;
}

export interface KaraokeEnv extends KaraokeTiming {
  frame: LyricFrame;
  ctx: CanvasRenderingContext2D;
  config: LayerConfig;
  typography: TypographySettings;
  line: LyricView;
  /** Playhead in milliseconds, including this treatment's sync offset. */
  t: number;
  color: string;
  accent: string;
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

/** Read a select value, falling back when a saved project holds an unknown one. */
export function choose<Key extends string>(
  config: LayerConfig,
  key: string,
  choices: Record<Key, unknown>,
  fallback: NoInfer<Key>,
): Key {
  const value = config[key];
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(choices, value)
    ? (value as Key)
    : fallback;
}

/* ------------------------------------------------------------- syllable split */

const DIGRAPHS = new Set([
  'ch', 'sh', 'th', 'ph', 'wh', 'gh', 'ng', 'qu', 'kn', 'wr', 'gn', 'rh',
  'sch', 'scr', 'shr', 'spl', 'spr', 'str', 'thr', 'pt', 'ps',
]);

const isVowelChar = (char: string): boolean => /[aeiou]/.test(char.toLowerCase());
const isVowelAt = (char: string, index: number): boolean =>
  isVowelChar(char) || (char.toLowerCase() === 'y' && index > 0);

/**
 * Split one word into syllable-sized pieces. This is a pronunciation-free
 * heuristic (vowel groups, consonant clusters, silent final `e`) — good enough
 * to pace rapid vocals, and it always reassembles to the original word.
 */
export function splitSyllables(word: string): string[] {
  if (word.length <= 2) return [word];
  const chars = Array.from(word);
  const groups: { start: number; end: number }[] = [];
  let i = 0;
  while (i < chars.length) {
    if (isVowelAt(chars[i]!, i)) {
      let end = i;
      while (end + 1 < chars.length && isVowelAt(chars[end + 1]!, end + 1)) end += 1;
      groups.push({ start: i, end });
      i = end + 1;
    } else {
      i += 1;
    }
  }
  if (groups.length <= 1) return [word];

  // A final lone `e` after a single consonant is usually silent: "name",
  // "fire", "home". Drop it so the word does not gain a phantom syllable.
  const last = groups[groups.length - 1]!;
  if (
    last.start === last.end &&
    chars[last.start]?.toLowerCase() === 'e' &&
    last.end === chars.length - 1
  ) {
    const previous = groups[groups.length - 2];
    if (previous && last.start - previous.end <= 2) groups.pop();
  }
  if (groups.length <= 1) return [word];

  const cuts: number[] = [];
  for (let group = 0; group < groups.length - 1; group += 1) {
    const gapStart = groups[group]!.end + 1;
    const gapEnd = groups[group + 1]!.start;
    const count = gapEnd - gapStart;
    if (count <= 0) {
      cuts.push(gapStart);
      continue;
    }
    const cluster = chars.slice(gapStart, gapEnd).join('').toLowerCase();
    const opensDigraph = DIGRAPHS.has(cluster.slice(0, 2)) || DIGRAPHS.has(cluster.slice(0, 3));
    const closesDigraph = DIGRAPHS.has(cluster.slice(-2)) || DIGRAPHS.has(cluster.slice(-3));
    let cut: number;
    if (count === 1) cut = gapStart + 1;
    else if (closesDigraph && !opensDigraph) cut = gapEnd - 2;
    else if (opensDigraph) cut = gapStart + 2;
    else cut = gapStart + 1;
    cuts.push(Math.max(gapStart, Math.min(gapEnd, cut)));
  }

  const pieces: string[] = [];
  let start = 0;
  for (const cut of cuts) {
    pieces.push(chars.slice(start, cut).join(''));
    start = cut;
  }
  pieces.push(chars.slice(start).join(''));
  return pieces.filter((piece) => piece.length > 0);
}

/* ------------------------------------------------------------------ layout */

export interface KaraokeLayoutOptions {
  maxWidthFraction?: number;
  maxLines?: number;
  sizeMultiplier?: number;
  /** Override the line text (used for singer tags, harmony and previews). */
  text?: string;
  /** Set false when an override has its own synthetic clock. */
  wordTiming?: boolean;
  /** Additional letter spacing in em, laid out before word measurement. */
  trackingBoost?: number;
}

/**
 * Lay the active line out exactly as `drawBlock` would, then measure every word
 * into its slot. Wrapping only breaks on spaces, so the wrapped rows and the
 * word slots stay in step.
 */
export function layoutKaraoke(
  frame: LyricFrame,
  options: KaraokeLayoutOptions = {},
): KaraokeLayout | null {
  const { ctx, width, height, typography, time } = frame;
  const source = options.text ?? (frame.line.text.trim() || (frame.line.upcoming ? frame.line.nextText : ''));
  if (!source.trim()) return null;
  const stack = frame.fontStack;
  const weight = nearestWeight(typography.familyId, typography.weight);
  const sizePct = typography.sizePct * (options.sizeMultiplier ?? 1);
  const text = applyCasing(source, typography.casing);
  const layout = layoutTextBlock({
    ctx,
    text,
    maxWidth: width * (options.maxWidthFraction ?? 0.86),
    height,
    stack,
    weight,
    sizePct,
    lineHeight: typography.lineHeight,
    tracking: typography.tracking + (options.trackingBoost ?? 0),
    maxLines: options.maxLines ?? 3,
  });
  if (layout.lines.length === 0) return null;
  const line = frame.line;
  const upcoming = line.upcoming || line.text.trim().length === 0;
  const startMs = upcoming ? (line.nextStartMs ?? 0) : line.startMs;
  const endMs = upcoming
    ? startMs + Math.max(2000, line.endMs - line.startMs || 4000)
    : (line.lineEndMs ?? line.endMs);
  return {
    text,
    layout,
    anchor: anchorY(typography.position, height),
    stack,
    sizePx: layout.sizePx,
    weight,
    trackingPx: layout.trackingPx,
    elapsed: time - startMs / 1000,
    remaining: endMs / 1000 - time,
  };
}

interface TimedSegment {
  text: string;
  startMs: number;
  endMs: number;
}

/** Whitespace and casing are not meaningful when matching timed segments. */
function normalizeTimingText(text: string): string {
  // Singer tags are metadata, not lyric glyphs. Accept both `[A] word` and
  // `A: word` forms when matching an enhanced-LRC clock to a cleaned line.
  return text
    .replace(/^\s*(?:\[[AB]\]|[AB]\s*[.:])\s*/i, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

/** Count user-perceived glyphs rather than UTF-16 code units. */
function timingLength(text: string): number {
  return Array.from(text).length;
}

/**
 * Read the source clock without assuming one segment per displayed word.
 * Enhanced LRC may mark syllables, so a line can contain more timed segments
 * than whitespace-delimited words.
 */
function readTimedSegments(line: LyricView, t: number): TimedSegment[] | null {
  const texts = line.wordTexts;
  const elapsed = line.wordElapsedMs;
  const durations = line.wordDurationMs;
  if (!texts || !elapsed || !durations || texts.length === 0) return null;
  if (texts.length !== elapsed.length || texts.length !== durations.length) return null;
  const segments: TimedSegment[] = [];
  for (let index = 0; index < texts.length; index += 1) {
    const text = texts[index];
    const elapsedMs = elapsed[index];
    const duration = durations[index];
    if (typeof text !== 'string' || typeof elapsedMs !== 'number' || typeof duration !== 'number') return null;
    if (!Number.isFinite(elapsedMs) || !Number.isFinite(duration) || duration < 0) return null;
    if (!normalizeTimingText(text)) continue;
    const startMs = t - elapsedMs;
    segments.push({ text: text.trim(), startMs, endMs: startMs + Math.max(1, duration) });
  }
  return segments.length > 0 ? segments : null;
}

/**
 * Match source segments to displayed words by their visible characters. This
 * accepts both ordinary word timestamps and syllable timestamps (`Hel` + `lo`)
 * while rejecting a clock that does not describe this line at all.
 */
function alignTimedSegments(
  drafts: { text: string }[],
  segments: TimedSegment[],
): TimedSegment[][] | null {
  let segmentIndex = 0;
  const aligned: TimedSegment[][] = [];
  for (const draft of drafts) {
    const target = normalizeTimingText(draft.text);
    const targetLength = timingLength(target);
    let matched = '';
    const parts: TimedSegment[] = [];
    while (timingLength(matched) < targetLength && segmentIndex < segments.length) {
      const segment = segments[segmentIndex]!;
      segmentIndex += 1;
      parts.push(segment);
      matched += normalizeTimingText(segment.text);
      if (timingLength(matched) > targetLength) return null;
    }
    if (matched !== target) return null;
    aligned.push(parts);
  }
  return segmentIndex === segments.length ? aligned : null;
}

/** Split the display word at source-segment boundaries, preserving its casing. */
function timedDisplayPieces(word: string, parts: TimedSegment[]): string[] | null {
  if (parts.length <= 1) return [word];
  const chars = Array.from(word);
  let cursor = 0;
  const pieces: string[] = [];
  for (const part of parts) {
    const count = timingLength(normalizeTimingText(part.text));
    if (count <= 0) return null;
    const piece = chars.slice(cursor, cursor + count).join('');
    if (!piece) return null;
    pieces.push(piece);
    cursor += count;
  }
  return cursor === chars.length && pieces.join('') === word ? pieces : null;
}

/**
 * Build the word and syllable clocks for the active line.
 *
 * `offsetMs` is this treatment's own sync correction: a positive value moves
 * the playhead later, so lyrics appear to start earlier relative to the audio.
 */
export function karaokeTiming(
  frame: LyricFrame,
  options: KaraokeLayoutOptions & { offsetMs?: number; syllables?: boolean } = {},
): KaraokeTiming | null {
  const { ctx, typography, line, time } = frame;
  const layout = layoutKaraoke(frame, options);
  if (!layout) return null;
  const { layout: textLayout } = layout;
  const offsetMs = options.offsetMs ?? readNumber(frame.config, 'offsetMs', 0);
  const t = time * 1000 + offsetMs;

  ctx.font = fontSpec(textLayout.sizePx, layout.weight, layout.stack);
  const anchorX = alignmentX(typography.align, frame.width);
  const top = layout.anchor - textLayout.totalHeight / 2;
  const spaceWidth = ctx.measureText(' ').width + textLayout.trackingPx;

  interface Draft {
    text: string;
    row: number;
    x: number;
    width: number;
    baseline: number;
  }
  const drafts: Draft[] = [];
  textLayout.lines.forEach((rowText, row) => {
    const measured = measureTracked(ctx, rowText, textLayout.trackingPx);
    const left =
      typography.align === 'center'
        ? anchorX - measured.width / 2
        : typography.align === 'right'
          ? anchorX - measured.width
          : anchorX;
    const baseline = top + textLayout.lineHeightPx * (row + 0.5) + textLayout.sizePx * 0.34;
    let cursor = left;
    for (const word of rowText.split(' ')) {
      if (!word) continue;
      const width = measureTracked(ctx, word, textLayout.trackingPx).width;
      drafts.push({ text: word, row, x: cursor, width, baseline });
      cursor += width + spaceWidth;
    }
  });
  if (drafts.length === 0) return null;

  const upcoming = line.upcoming || line.text.trim().length === 0;
  const lineStartMs = upcoming ? (line.nextStartMs ?? 0) : line.startMs;
  const lineEndMs = upcoming
    ? lineStartMs + Math.max(2000, line.endMs - line.startMs || 4000)
    : (line.lineEndMs ?? line.endMs);
  // Transition springs use the same corrected playhead as the word clock.
  layout.elapsed = (t - lineStartMs) / 1000;
  layout.remaining = (lineEndMs - t) / 1000;

  // Source timestamps are composition times. The treatment offset moves the
  // playhead (below), rather than moving the source clock a second time.
  const sourceSegments = options.wordTiming !== false && !upcoming
    ? readTimedSegments(line, time * 1000)
    : null;
  const aligned = sourceSegments ? alignTimedSegments(drafts, sourceSegments) : null;
  const timed = aligned !== null;
  const weights = drafts.map((draft) => Math.max(1, Array.from(draft.text).length));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const fallbackSpan = Math.max(1, lineEndMs - lineStartMs);
  let fallbackCursor = lineStartMs;

  const words: PlacedWord[] = drafts.map((draft, index) => {
    let startMs: number;
    let endMs: number;
    if (aligned) {
      const parts = aligned[index] ?? [];
      startMs = parts[0]?.startMs ?? lineStartMs;
      endMs = parts.at(-1)?.endMs ?? startMs + 1;
    } else {
      const duration = (fallbackSpan * (weights[index] ?? 1)) / totalWeight;
      startMs = fallbackCursor;
      endMs = startMs + duration;
      fallbackCursor = endMs;
    }
    const duration = Math.max(1, endMs - startMs);
    const progress = clamp01((t - startMs) / duration);
    return {
      ...draft,
      centerX: draft.x + draft.width / 2,
      startMs,
      endMs,
      progress,
      state: progress >= 1 ? 'sung' : progress > 0 ? 'active' : 'upcoming',
      index,
    };
  });

  const syllables: PlacedSyllable[] = [];
  if (options.syllables !== false) {
    words.forEach((word) => {
      const sourceParts = aligned?.[word.index] ?? null;
      const displayPieces = sourceParts && sourceParts.length > 1
        ? timedDisplayPieces(word.text, sourceParts)
        : null;
      const useSourceTiming = displayPieces !== null && sourceParts !== null && displayPieces.length === sourceParts.length;
      const pieces = useSourceTiming && displayPieces ? displayPieces : splitSyllables(word.text);

      if (pieces.length <= 1) {
        syllables.push({
          text: pieces[0] ?? word.text,
          wordIndex: word.index,
          row: word.row,
          x: word.x,
          centerX: word.centerX,
          width: word.width,
          baseline: word.baseline,
          startMs: word.startMs,
          endMs: word.endMs,
          progress: word.progress,
          state: word.state,
        });
        return;
      }

      const pieceWeights = pieces.map((piece) => Math.max(1, Array.from(piece).length));
      const pieceTotal = pieceWeights.reduce((sum, weight) => sum + weight, 0);
      const wordSpan = Math.max(1, word.endMs - word.startMs);
      let cursor = word.startMs;
      let x = word.x;
      pieces.forEach((piece, pieceIndex) => {
        const fallbackDuration = (wordSpan * (pieceWeights[pieceIndex] ?? 1)) / pieceTotal;
        const startMs = useSourceTiming ? sourceParts?.[pieceIndex]?.startMs ?? cursor : cursor;
        const endMs = useSourceTiming ? sourceParts?.[pieceIndex]?.endMs ?? startMs + fallbackDuration : startMs + fallbackDuration;
        if (!useSourceTiming) cursor = endMs;
        const duration = Math.max(1, endMs - startMs);
        const width = measureTracked(ctx, piece, textLayout.trackingPx).width;
        const progress = clamp01((t - startMs) / duration);
        syllables.push({
          text: piece,
          wordIndex: word.index,
          row: word.row,
          x,
          centerX: x + width / 2,
          width,
          baseline: word.baseline,
          startMs,
          endMs,
          progress,
          state: progress >= 1 ? 'sung' : progress > 0 ? 'active' : 'upcoming',
        });
        // Tracking belongs between syllables as it does between glyphs, so
        // the pieces still add up to the word's measured width.
        x += width + (pieceIndex < pieces.length - 1 ? textLayout.trackingPx : 0);
      });
    });
  }

  return {
    words,
    syllables,
    timed,
    lineStartMs,
    lineEndMs,
    upcoming,
    layout,
  };
}

/** Convenience: layout plus the resolved playhead and palette. */
export function karaokeEnv(
  frame: LyricFrame,
  options: KaraokeLayoutOptions & { offsetMs?: number; syllables?: boolean } = {},
): KaraokeEnv | null {
  const offsetMs = options.offsetMs ?? readNumber(frame.config, 'offsetMs', 0);
  const timing = karaokeTiming(frame, { ...options, offsetMs });
  if (!timing) return null;
  return {
    ...timing,
    frame,
    ctx: frame.ctx,
    config: frame.config,
    typography: frame.typography,
    line: frame.line,
    t: frame.time * 1000 + offsetMs,
    color: frame.typography.color,
    accent: frame.typography.accentColor,
  };
}

/* --------------------------------------------------------------- word paint */

/** The geometry `drawWord` needs; both words and syllables satisfy it. */
export interface WordLike {
  text: string;
  row: number;
  x: number;
  centerX: number;
  width: number;
  baseline: number;
}

export interface WordPaint {
  fill: string;
  alpha?: number;
  glow?: { colour: string; blur: number };
  scale?: number;
  offsetX?: number;
  offsetY?: number;
  rotate?: number;
}

/** Draw one word, transformed about its own centre like the GSAP units. */
export function drawWord(
  env: KaraokeEnv,
  word: WordLike,
  paint: WordPaint,
  pivot = 0.36,
): void {
  const { ctx, layout } = env;
  const alpha = paint.alpha ?? 1;
  if (alpha <= 0.004) return;
  const scale = paint.scale ?? 1;
  const lift = layout.sizePx * pivot;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(word.centerX + (paint.offsetX ?? 0), word.baseline - lift + (paint.offsetY ?? 0));
  if (paint.rotate) ctx.rotate(paint.rotate);
  ctx.scale(scale, scale);
  ctx.translate(-word.centerX, -(word.baseline - lift));
  ctx.font = fontSpec(layout.sizePx, layout.weight, layout.stack);
  if (paint.glow) {
    ctx.shadowColor = paint.glow.colour;
    ctx.shadowBlur = paint.glow.blur;
  }
  ctx.fillStyle = paint.fill;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  drawTrackedText(ctx, word.text, word.x, word.baseline, layout.trackingPx, 'left', paint.fill);
  ctx.restore();
}

/**
 * Paint the sung part of a word through a left-to-right clip, with a soft
 * leading edge. `fillWidth` is in pixels from the word's left edge.
 */
export function drawWordFill(
  env: KaraokeEnv,
  word: WordLike,
  fillWidth: number,
  fill: string,
  featherRatio = 0.18,
  glow?: { colour: string; blur: number },
): void {
  const { ctx, layout } = env;
  const width = Math.max(0, Math.min(word.width, fillWidth));
  if (width <= 0.5) return;
  const feather = Math.min(width * 0.9, Math.max(1, word.width * featherRatio));
  ctx.save();
  ctx.beginPath();
  ctx.rect(word.x - 1, word.baseline - layout.sizePx * 1.25, width + 1, layout.sizePx * 1.9);
  ctx.clip();
  ctx.font = fontSpec(layout.sizePx, layout.weight, layout.stack);
  if (glow) {
    ctx.shadowColor = glow.colour;
    ctx.shadowBlur = glow.blur;
  }
  const gradient = ctx.createLinearGradient(word.x, 0, word.x + width, 0);
  gradient.addColorStop(0, fill);
  gradient.addColorStop(Math.max(0, Math.min(1, (width - feather) / Math.max(1, width))), fill);
  gradient.addColorStop(1, withAlpha(fill, 0.55));
  ctx.fillStyle = gradient;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  drawTrackedText(ctx, word.text, word.x, word.baseline, layout.trackingPx, 'left', gradient as unknown as string);
  ctx.restore();
}

/** Ghost pass: the whole line at low alpha, so the reader can look ahead. */
export function drawWordGhost(env: KaraokeEnv, alpha: number): void {
  if (alpha <= 0.004) return;
  for (const word of env.words) {
    drawWord(env, word, { fill: env.color, alpha });
  }
}

/* ----------------------------------------------------------- shared controls */

const ms = (value: number): string => `${value > 0 ? '+' : ''}${Math.round(value)} ms`;

export const SYNC_CONTROL: ControlDefinition = {
  key: 'offsetMs',
  label: 'Sync offset',
  type: 'slider',
  min: -2000,
  max: 2000,
  step: 10,
  default: 0,
  format: ms,
  hint: 'Shifts this treatment’s word clock to correct the synchronisation.',
  group: 'Sync',
};

export const COUNTDOWN_CONTROL: ControlDefinition = {
  key: 'countdown',
  label: 'Instrumental countdown',
  type: 'switch',
  default: true,
  hint: 'Counts down to the next vocal during instrumentals.',
  group: 'Stage',
};

export const COUNTDOWN_WINDOW_CONTROL: ControlDefinition = {
  key: 'countdownWindow',
  label: 'Countdown window',
  type: 'slider',
  min: 1000,
  max: 8000,
  step: 250,
  default: 4000,
  format: (value: number) => `${(value / 1000).toFixed(1)} s`,
  group: 'Stage',
};

export const UPCOMING_CONTROL: ControlDefinition = {
  key: 'upcoming',
  label: 'Preview next lines',
  type: 'switch',
  default: true,
  hint: 'Shows the coming vocal lines at a lower emphasis.',
  group: 'Stage',
};

export const PROGRESS_CONTROL: ControlDefinition = {
  key: 'progress',
  label: 'Timing rail',
  type: 'switch',
  default: true,
  hint: 'A hairline rail with a tick for every word.',
  group: 'Stage',
};

export const INTENSITY_CONTROL: ControlDefinition = {
  key: 'intensity',
  label: 'Animation intensity',
  type: 'slider',
  min: 0,
  max: 1,
  step: 0.01,
  default: 0.7,
  format: (value: number) => `${Math.round(value * 100)}%`,
  group: 'Motion',
};

export const SUSTAIN_CONTROL: ControlDefinition = {
  key: 'sustain',
  label: 'Sustained notes',
  type: 'slider',
  min: 0,
  max: 1,
  step: 0.01,
  default: 0.6,
  format: (value: number) => `${Math.round(value * 100)}%`,
  hint: 'How strongly long notes are emphasised.',
  group: 'Motion',
};

export const HARMONY_CONTROL: ControlDefinition = {
  key: 'harmony',
  label: 'Backing vocals',
  type: 'switch',
  default: false,
  hint: 'Shows the harmony part in a second colour.',
  group: 'Voices',
};

export const HARMONY_SOURCE_CONTROL: ControlDefinition = {
  key: 'harmonySource',
  label: 'Harmony source',
  type: 'select',
  default: 'inline',
  options: [
    { value: 'inline', label: 'Parentheses in the line' },
    { value: 'next', label: 'Next line' },
    { value: 'previous', label: 'Previous line' },
  ],
  group: 'Voices',
};

export const HARMONY_COLOUR_CONTROL: ControlDefinition = {
  key: 'harmonyColour',
  label: 'Harmony colour',
  type: 'color',
  default: '#7dd3fc',
  group: 'Voices',
};
