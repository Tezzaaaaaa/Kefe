/**
 * Apple Music-inspired scrolling lyric treatment, informed by the row layout,
 * focus contrast and handoff timing in LyricsFlow's player-core reference.
 *
 * Timed lyrics use a continuous left-to-right fill; ordinary LRC remains
 * line-synced. The renderer is deterministic at any composition timestamp.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { fontSpec, measureTracked, withAlpha } from '@/engine/text';

const APPLE_SYSTEM_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, Helvetica, sans-serif';
const LINE_HEIGHT = 1.1818181818;
const ACTIVE_ALPHA = 0.85;
const UPCOMING_ALPHA = 0.3;
const INACTIVE_ALPHA = 0.175;
const WORD_FADE_HEIGHT = 0.4;
const ROW_STAGGER_SECONDS = 0.05;
const OPACITY_SPRING = { frequency: 10, decay: 5 };

interface SpringParameters {
  frequency: number;
  decay: number;
}

function lineSpringParams(gapMs: number): SpringParameters {
  const blend = Math.max(0, Math.min(1, (gapMs - 200) / 550));
  const response = 0.48 + 0.27 * blend;
  const frequency = (2 * Math.PI) / response;
  const dampingRatio = 0.9 - 0.12 * blend;
  return { frequency, decay: dampingRatio * frequency };
}

function springPosition(time: number, frequency: number, decay: number): number {
  if (time <= 0) return 1;
  const dampedFrequency = Math.sqrt(Math.max(0.0001, frequency * frequency - decay * decay));
  const envelope = Math.exp(-decay * time);
  return envelope * (
    Math.cos(dampedFrequency * time) + (decay / dampedFrequency) * Math.sin(dampedFrequency * time)
  );
}

function springProgress(time: number, spring: SpringParameters): number {
  return Math.max(0, Math.min(1, 1 - springPosition(time, spring.frequency, spring.decay)));
}

function sustainedWordProgress(time: number, response: number): number {
  if (time <= 0) return 0;
  const phase = (2 * Math.PI * time) / Math.max(0.001, response);
  return 1 - (1 + phase) * Math.exp(-phase);
}

function syllableProgress(time: number): number {
  if (time <= 0) return 0;
  if (time >= 2) return 1;
  return 1 - springPosition(time, Math.sqrt(14), 3.5);
}

function wordRiseOffset(elapsedMs: number): number {
  if (elapsedMs <= 0) return 0;
  if (elapsedMs >= 2000) return -3;
  return -3 * syllableProgress(elapsedMs / 1000);
}

function blurEase(time: number): number {
  const progress = Math.max(0, Math.min(1, time / 0.12));
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i += 1) {
    const t = (low + high) / 2;
    const inverse = 1 - t;
    const x = 3 * inverse * inverse * t * 0.33 + 3 * inverse * t * t * 0.2 + t * t * t;
    if (x < progress) low = t;
    else high = t;
  }
  const t = (low + high) / 2;
  return 3 * (1 - t) * t * t * 0.1 + t * t * t;
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string | CanvasGradient,
): void {
  const { glyphs } = measureTracked(ctx, text, 0);
  ctx.fillStyle = fill;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let cursor = x;
  for (const glyph of glyphs) {
    ctx.fillText(glyph, cursor, y);
    cursor += ctx.measureText(glyph).width;
  }
}

function drawAppleLine(
  frame: LyricFrame,
  text: string,
  centerY: number,
  size: number,
  opacity: number,
  blur: number,
  scale: number,
  active = false,
): void {
  const { ctx, width, typography } = frame;
  if (!text) return;

  ctx.save();
  ctx.font = fontSpec(size, 700, APPLE_SYSTEM_STACK);
  const left = width * 0.01 + size * 0.7;
  const maxWidth = Math.max(1, width - left * 2);
  const measured = measureTracked(ctx, text, 0).width;
  const fit = Math.min(1, maxWidth / Math.max(1, measured));
  ctx.translate(left, centerY);
  ctx.scale(scale * fit, scale * fit);
  ctx.globalAlpha = opacity;
  ctx.filter = blur > 0 ? `blur(${blur}px)` : 'none';

  const baseline = size * 0.36;
  const wordProgress = frame.line.wordProgress;
  const wordTexts = frame.line.wordTexts;
  const wordElapsedMs = frame.line.wordElapsedMs ?? [];
  const wordDurationMs = frame.line.wordDurationMs ?? [];
  if (active && wordProgress?.length && wordTexts?.length === wordProgress.length) {
    // Timed words lift on their own spring. Sustained short Latin words also
    // receive a restrained glow while their independent fill advances.
    const dimRatio = Math.min(opacity, UPCOMING_ALPHA) / Math.max(0.001, opacity);
    let cursor = 0;
    const feather = size * LINE_HEIGHT * WORD_FADE_HEIGHT;
    ctx.filter = 'none';
    wordTexts.forEach((segment, index) => {
      const segmentWidth = measureTracked(ctx, segment, 0).width;
      const elapsedMs = (wordElapsedMs[index] ?? 0) + 100;
      const durationMs = wordDurationMs[index] ?? 0;
      const elapsedSec = elapsedMs / 1000;
      const durationSec = durationMs / 1000;
      const rise = wordRiseOffset(elapsedMs);
      const progress = durationMs > 0
        ? Math.max(0, Math.min(1, elapsedMs / durationMs))
        : Math.max(0, Math.min(1, wordProgress[index] ?? 0));
      const glyphCount = Array.from(segment).filter((glyph) => glyph.trim().length > 0).length;
      const latin = segment.toLowerCase() !== segment.toUpperCase();
      const ramp = durationSec >= 1 && latin && glyphCount >= 2 && glyphCount <= 7
        ? Math.min(2, durationSec) - 1
        : 0;
      const response = Math.min(3, Math.max(0.001, durationSec));
      const glow = ramp > 0
        ? 0.4 * ramp * Math.max(0, sustainedWordProgress(elapsedSec, response) - syllableProgress(elapsedSec - durationSec))
        : 0;
      ctx.globalAlpha = opacity;
      drawTrackedText(ctx, segment, cursor, baseline + rise, withAlpha(typography.color, dimRatio));
      if (glow > 0.001) {
        ctx.save();
        ctx.shadowColor = withAlpha(typography.color, glow);
        ctx.shadowBlur = size * 0.22 * glow;
        drawTrackedText(ctx, segment, cursor, baseline + rise, withAlpha(typography.color, dimRatio));
        ctx.restore();
      }
      ctx.globalAlpha = opacity;
      if (progress >= 1) {
        drawTrackedText(ctx, segment, cursor, baseline + rise, typography.color);
      } else if (progress > 0) {
        const revealWidth = segmentWidth * progress;
        const featherStart = Math.max(0, revealWidth - feather);
        const gradient = ctx.createLinearGradient(cursor, 0, cursor + revealWidth, 0);
        gradient.addColorStop(0, typography.color);
        gradient.addColorStop(Math.min(1, featherStart / Math.max(0.001, revealWidth)), typography.color);
        gradient.addColorStop(1, withAlpha(typography.color, dimRatio));
        ctx.save();
        ctx.beginPath();
        ctx.rect(cursor, -size, revealWidth, size * 1.6);
        ctx.clip();
        drawTrackedText(ctx, segment, cursor, baseline + rise, gradient);
        ctx.restore();
      }
      cursor += segmentWidth;
    });
  } else {
    ctx.filter = 'none';
    ctx.globalAlpha = opacity;
    drawTrackedText(ctx, text, 0, baseline, typography.color);
  }
  ctx.restore();
}

export const APPLE_MUSIC_LYRICS_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'apple',
  name: 'Apple',
  description: 'Apple Music-inspired scrolling lyric rows with spring handoffs, progressive blur and timed word fill.',
  category: 'Editorial',
  controls: [],
  defaultConfig: {},
  fontStack: APPLE_SYSTEM_STACK,
  draw(frame) {
    const { width, height, line, time, reduceMotion } = frame;
    if (!line.hasLyrics) return;

    // LyricsFlow uses a 7cqw type scale bounded by 1.85rem and 3.5rem.
    const size = Math.max(29.6, Math.min(width * 0.07, 56));
    const rowPitch = size * (LINE_HEIGHT + 0.56) + Math.max(14, Math.min(size * 0.45, 32));
    const focusY = height * 0.3815;
    const previousLines = line.previousLines ?? (line.previousText ? [line.previousText] : []);
    const nextLines = line.nextLines ?? (line.nextText ? [line.nextText] : []);

    // Before the first timestamp the first upcoming row occupies the focus
    // position, just as the player keeps its first lyric anchored in place.
    if (line.index < 0) {
      nextLines.slice(0, 5).forEach((text, index) => {
        const distance = index;
        const blur = Math.min(6, (distance + 0.75) * 1.25);
        drawAppleLine(frame, text, focusY + rowPitch * distance, size,
          INACTIVE_ALPHA, blur, 1);
      });
      return;
    }

    const elapsed = Math.max(0, time - line.startMs / 1000);
    const gapMs = Math.max(0, line.startMs - (line.previousEndMs ?? line.startMs));
    const spring = lineSpringParams(gapMs);
    const handoff = (delay: number) => reduceMotion || line.index === 0
      ? 1
      : springProgress(elapsed - delay, spring);
    const opacityProgress = reduceMotion || line.index === 0
      ? 1
      : springProgress(elapsed, OPACITY_SPRING);
    const blurProgress = reduceMotion ? 1 : blurEase(elapsed);
    const activeOpacity = INACTIVE_ALPHA + (ACTIVE_ALPHA - INACTIVE_ALPHA) * opacityProgress;
    const previousOpacity = ACTIVE_ALPHA + (INACTIVE_ALPHA - ACTIVE_ALPHA) * opacityProgress;

    previousLines.slice(0, 5).forEach((text, index) => {
      const distance = index + 1;
      const progress = handoff((previousLines.length - distance) * ROW_STAGGER_SECONDS);
      const targetBlur = Math.min(6, (distance + 0.75) * 1.25);
      const startBlur = distance === 1 ? 0 : Math.min(6, (distance - 0.25) * 1.25);
      const blur = startBlur + (targetBlur - startBlur) * blurProgress;
      drawAppleLine(frame, text,
        focusY - rowPitch * (distance - 1 + progress), size,
        distance === 1 ? previousOpacity : INACTIVE_ALPHA, blur, 1);
    });

    const activeStartBlur = line.index === 0 ? 0.9375 : 2.1875;
    drawAppleLine(frame, line.text,
      focusY + rowPitch * (1 - handoff(previousLines.length * ROW_STAGGER_SECONDS)),
      size, activeOpacity, activeStartBlur * (1 - blurProgress), 1, true);

    nextLines.slice(0, 5).forEach((text, index) => {
      const distance = index + 1;
      const progress = handoff((previousLines.length + distance) * ROW_STAGGER_SECONDS);
      const targetBlur = Math.min(6, (distance + 0.75) * 1.25);
      const startBlur = Math.min(6, (distance + 1.75) * 1.25);
      const blur = startBlur + (targetBlur - startBlur) * blurProgress;
      drawAppleLine(frame, text,
        focusY + rowPitch * (distance + 1 - progress), size,
        INACTIVE_ALPHA, blur, 1);
    });
  },
};
