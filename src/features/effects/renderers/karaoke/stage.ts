/**
 * Shared stage furniture for the karaoke treatments: scrim and halo, the
 * timing rail, instrumental countdowns, upcoming-line previews, backing
 * (harmony) vocals and singer badges.
 *
 * The helpers are deliberately quiet. They give every treatment the same
 * reading cues — what has been sung, what is being sung, what comes next —
 * without competing with the treatment's own motion.
 */
import type { LayerConfig } from '@/domain/project';
import type { LyricFrame } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { drawTrackedText, fontSpec, withAlpha } from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';
import { alignmentX, drawAccentHalo, drawStageScrim, roundRectPath } from '../../shared';
import type { KaraokeEnv } from './timing';
import { choose } from './timing';

/* ------------------------------------------------------- per-treatment config */

export interface StageConfig {
  offsetMs: number;
  countdown: boolean;
  countdownWindow: number;
  upcoming: boolean;
  progress: boolean;
  intensity: number;
  sustain: number;
}

export function readStageConfig(config: LayerConfig): StageConfig {
  return {
    offsetMs: readNumber(config, 'offsetMs', 0),
    countdown: readBoolean(config, 'countdown', true),
    countdownWindow: readNumber(config, 'countdownWindow', 4000),
    upcoming: readBoolean(config, 'upcoming', true),
    progress: readBoolean(config, 'progress', true),
    intensity: readNumber(config, 'intensity', 0.7),
    sustain: readNumber(config, 'sustain', 0.6),
  };
}

export interface FinishOptions {
  scrim: number;
  halo: boolean;
  /** 0..1 animation intensity, passed to the halo. */
  intensity: number;
  rail: boolean;
  countdown: boolean;
  countdownWindow: number;
  upcomingCount: number;
  harmony: { source: 'inline' | 'next' | 'previous'; colour: string; label?: string } | null;
}

/** Scrim, halo, timing rail, countdown, harmony part and upcoming preview. */
export function finishStage(frame: LyricFrame, env: KaraokeEnv, options: FinishOptions): void {
  drawKaraokeStage(frame, env, {
    scrim: options.scrim,
    halo: options.halo,
    haloStrength: 0.05 + options.intensity * 0.06,
  });
  if (options.rail) drawTimingRail(frame, env, env.accent);
  if (options.countdown) drawCountdown(frame, env, options.countdownWindow);
  let offset = 0;
  if (options.harmony) {
    offset = drawHarmony(frame, env, options.harmony);
  }
  if (options.upcomingCount > 0) drawUpcomingPreview(frame, env, options.upcomingCount, offset);
}

export function harmonySourceOf(config: LayerConfig): 'inline' | 'next' | 'previous' {
  return choose(config, 'harmonySource', { inline: 1, next: 1, previous: 1 }, 'inline');
}

export function harmonyColourOf(config: LayerConfig, fallback: string): string {
  return readString(config, 'harmonyColour', fallback);
}

export const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

export function easeOutCubic(value: number): number {
  const t = clamp01(value);
  return 1 - (1 - t) ** 3;
}

export function easeInOutCubic(value: number): number {
  const t = clamp01(value);
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
}

/** A damped spring, used for the premium row handoffs. */
export function springProgress(time: number, frequency: number, decay: number): number {
  if (time <= 0) return 0;
  const damped = Math.sqrt(Math.max(0.0001, frequency * frequency - decay * decay));
  const envelope = Math.exp(-decay * time);
  const position = envelope * (Math.cos(damped * time) + (decay / damped) * Math.sin(damped * time));
  return clamp01(1 - position);
}

/* ------------------------------------------------------------------- stage */

export interface StageOptions {
  /** 0..1 strength of the scrim that lifts the type off the plate. */
  scrim?: number;
  halo?: boolean;
  /** Multiplies the halo; treatments pass their intensity here. */
  haloStrength?: number;
}

export function drawKaraokeStage(frame: LyricFrame, env: KaraokeEnv, options: StageOptions = {}): void {
  if (options.scrim && options.scrim > 0.001) drawStageScrim(frame, options.scrim, 0.4);
  if (options.halo) {
    drawAccentHalo(
      frame,
      env.layout.anchor,
      frame.width * 0.42,
      env.accent,
      (options.haloStrength ?? 0.06) + frame.audio.level * 0.05,
    );
  }
}

/* -------------------------------------------------------------- timing rail */

/**
 * A hairline rail along the bottom with a tick at every word boundary. It is
 * the honest synchronisation readout: the filled part is the line, the ticks
 * are the word clock the treatment is using.
 */
export function drawTimingRail(frame: LyricFrame, env: KaraokeEnv, accent: string): void {
  const { ctx, width, height } = frame;
  const margin = width * 0.08;
  const y = height - Math.max(18, height * 0.035);
  const left = margin;
  const right = width - margin;
  const span = Math.max(1, env.lineEndMs - env.lineStartMs);
  const toX = (ms: number): number => left + ((ms - env.lineStartMs) / span) * (right - left);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = withAlpha(env.color, 0.16);
  ctx.lineWidth = Math.max(1, height * 0.0022);
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.stroke();

  // Word ticks, so a missing or synthetic word clock is visible at a glance.
  ctx.strokeStyle = withAlpha(env.color, 0.34);
  ctx.lineWidth = Math.max(1, height * 0.0018);
  const tick = Math.max(2.5, height * 0.006);
  for (const word of env.words) {
    const x = toX(word.startMs);
    if (x < left - 1 || x > right + 1) continue;
    ctx.beginPath();
    ctx.moveTo(x, y - tick / 2);
    ctx.lineTo(x, y + tick / 2);
    ctx.stroke();
  }

  const head = clamp01((env.t - env.lineStartMs) / span);
  if (head > 0.001) {
    const track = ctx.createLinearGradient(left, 0, right, 0);
    track.addColorStop(0, withAlpha(accent, 0.9));
    track.addColorStop(1, withAlpha(env.color, 0.8));
    ctx.strokeStyle = track;
    ctx.lineWidth = Math.max(1.2, height * 0.003);
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left + (right - left) * head, y);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = height * 0.008;
    ctx.beginPath();
    ctx.arc(left + (right - left) * head, y, Math.max(1.6, height * 0.004), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* --------------------------------------------------------------- countdown */

/**
 * Instrumental countdown. It appears once the current vocal has finished (or
 * from the top of the piece) and counts down to the next one, so a singer
 * coming in after a break can see the gap closing.
 */
export function drawCountdown(frame: LyricFrame, env: KaraokeEnv, windowMs: number): void {
  const { ctx, width, height } = frame;
  const nextText = env.line.nextText ?? '';
  if (!nextText.trim()) return;
  const nextStart = env.line.nextStartMs ?? 0;
  if (!env.upcoming) {
    const currentEnd = env.line.lineEndMs ?? env.line.endMs;
    if (env.t < currentEnd) return;
  }
  const remaining = nextStart - env.t;
  if (remaining <= 0 || remaining > windowMs) return;

  const size = env.layout.sizePx;
  const radius = Math.max(12, Math.min(size * 0.34, Math.min(width, height) * 0.05));
  const x = frame.typography.align === 'right' ? width * 0.1 : width * 0.9;
  const y = env.layout.anchor;
  const progress = clamp01(1 - remaining / Math.max(1, windowMs));

  ctx.save();
  ctx.strokeStyle = withAlpha(env.color, 0.18);
  ctx.lineWidth = Math.max(1.2, radius * 0.12);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = env.accent;
  ctx.shadowColor = env.accent;
  ctx.shadowBlur = radius * 0.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
  ctx.stroke();
  ctx.shadowBlur = 0;

  const seconds = Math.max(1, Math.ceil(remaining / 1000));
  ctx.fillStyle = withAlpha(env.color, 0.9);
  ctx.font = fontSpec(radius * 0.92, 600, env.layout.stack);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(seconds), x, y + radius * 0.04);

  ctx.fillStyle = withAlpha(env.color, 0.5);
  ctx.font = fontSpec(Math.max(8, radius * 0.34), 600, env.layout.stack);
  ctx.textBaseline = 'top';
  ctx.fillText('NEXT', x, y + radius * 1.15);
  ctx.restore();
}

/* --------------------------------------------------------- upcoming preview */

/**
 * The coming vocal lines, set small and low under the active line. Returns the
 * height they occupied so a harmony line can sit above them.
 */
export function drawUpcomingPreview(
  frame: LyricFrame,
  env: KaraokeEnv,
  count: number,
  offsetY = 0,
  colour?: string,
): number {
  const { ctx } = frame;
  const paint = colour ?? env.color;
  const source = env.line.nextLines ?? (env.line.nextText ? [env.line.nextText] : []);
  const lines = (env.upcoming ? source.slice(1) : source).filter((text) => text.trim().length > 0);
  if (lines.length === 0 || count <= 0) return 0;

  const size = env.layout.sizePx * 0.58;
  const weight = nearestWeight(frame.typography.familyId, frame.typography.weight);
  const x = alignmentX(frame.typography.align, frame.width);
  const top = env.layout.anchor + env.layout.layout.totalHeight / 2 + env.layout.sizePx * 0.85 + offsetY;
  const gap = size * 1.18;
  const shown = Math.min(count, lines.length);

  ctx.save();
  ctx.font = fontSpec(size, weight, env.layout.stack);
  ctx.textBaseline = 'alphabetic';
  const trackingPx = size * frame.typography.tracking;
  for (let index = 0; index < shown; index += 1) {
    const text = lines[index]!;
    const alpha = 0.3 * (1 - index / Math.max(1, shown));
    drawTrackedText(
      ctx,
      text,
      x,
      top + gap * (index + 0.5) + size * 0.34,
      trackingPx,
      frame.typography.align,
      withAlpha(paint, alpha),
    );
  }
  ctx.restore();
  return shown > 0 ? gap * shown + size * 0.4 : 0;
}

/* ----------------------------------------------------------------- harmony */

export interface InlineHarmony {
  lead: string;
  harmony: string | null;
}

/** Split a line such as `Hold the light (hold it higher)` into lead + harmony. */
export function splitInlineHarmony(text: string): InlineHarmony {
  const match = text.match(/\(([^)]*)\)/);
  if (!match || match.index === undefined) return { lead: text, harmony: null };
  const harmony = match[1]?.trim() ?? '';
  if (!harmony) return { lead: text, harmony: null };
  const lead = `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`
    .replace(/\s+/g, ' ')
    .trim();
  return { lead, harmony };
}

/**
 * Backing vocals. `inline` reads a parenthesised part out of the line itself;
 * `next` and `previous` borrow a neighbouring row as the second voice.
 * Returns the height the part occupied (0 when there is none).
 */
export function drawHarmony(
  frame: LyricFrame,
  env: KaraokeEnv,
  options: { source: 'inline' | 'next' | 'previous'; colour: string; label?: string },
): number {
  let text: string | null = null;
  if (options.source === 'inline') {
    const lineText = frame.line.text.trim() || (frame.line.upcoming ? frame.line.nextText : '');
    text = splitInlineHarmony(lineText).harmony;
  } else if (options.source === 'next') text = frame.line.nextText || null;
  else text = frame.line.previousText || null;
  if (!text || !text.trim()) return 0;

  const { ctx, width } = frame;
  const size = env.layout.sizePx * 0.5;
  const weight = nearestWeight(frame.typography.familyId, frame.typography.weight);
  const x = alignmentX(frame.typography.align, width);
  const y = env.layout.anchor + env.layout.layout.totalHeight / 2 + env.layout.sizePx * 0.9;
  const label = options.label ?? 'BACKING';

  ctx.save();
  ctx.font = fontSpec(size, weight, env.layout.stack);
  ctx.textBaseline = 'alphabetic';
  drawTrackedText(
    ctx,
    `${label}  ·  ${text}`,
    x,
    y,
    size * frame.typography.tracking,
    frame.typography.align,
    withAlpha(options.colour, 0.72),
  );
  ctx.restore();
  return size * 1.4;
}

/* ------------------------------------------------------------ singer badges */

export interface SingerTag {
  text: string;
  singer: 'A' | 'B' | null;
}

/** Read a `[A] …` / `B: …` duet tag off the front of a line. */
export function parseSingerTag(text: string): SingerTag {
  const match = /^\s*\[([AB])\]\s*/i.exec(text) ?? /^\s*([AB])\s*[.:]\s*/.exec(text);
  if (!match) return { text, singer: null };
  const singer = match[1]!.toUpperCase() === 'B' ? 'B' : 'A';
  return { text: text.slice(match[0].length), singer };
}

/** A small pill naming the singer, in that singer's colour. */
export function drawSingerBadge(
  frame: LyricFrame,
  env: KaraokeEnv,
  x: number,
  y: number,
  label: string,
  colour: string,
  anchor: 'left' | 'right' = 'left',
): void {
  const { ctx } = frame;
  const size = Math.max(9, env.layout.sizePx * 0.24);
  ctx.save();
  ctx.font = fontSpec(size, 600, env.layout.stack);
  const width = ctx.measureText(label).width + size * 1.5;
  const left = anchor === 'left' ? x : x - width;
  const top = y - size * 1.7;
  ctx.fillStyle = withAlpha(colour, 0.12);
  ctx.strokeStyle = withAlpha(colour, 0.65);
  ctx.lineWidth = Math.max(1, size * 0.08);
  roundRectPath(ctx, left, top, width, size * 1.7, size * 0.85);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = withAlpha(colour, 0.95);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, left + size * 0.75, top + size * 0.86);
  ctx.restore();
}

/* -------------------------------------------------------------- duet voices */

export interface DuetVoices {
  a: string;
  b: string;
  labelA: string;
  labelB: string;
}

export const DUET_MODES = { alternate: 'Alternate lines', tags: 'Singer tags', harmony: 'Lead + backing' } as const;
export type DuetMode = keyof typeof DUET_MODES;

export function duetModeOf(config: Record<string, string | number | boolean>): DuetMode {
  return choose(config, 'duetMode', DUET_MODES, 'alternate');
}
