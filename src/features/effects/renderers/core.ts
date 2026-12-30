/** Core lyric treatments: Apple and Clean Minimal. */
import type { LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber } from '@/engine/contracts';
import { drawTrackedText, fontSpec, measureTracked, withAlpha } from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';
import {
  alignmentX,
  drawAccentHalo,
  drawBlock,
  drawFrameMarks,
  drawStageScrim,
  easeInOutCubic,
  easeOutCubic,
  prepareLine,
} from '../shared';

const apple: LyricRenderer = {
  kind: 'lyric',
  id: 'apple',
  name: 'Apple',
  description: 'Focused-line typography with a soft entrance, context lines and optional karaoke fill.',
  category: 'Editorial',
  controls: [
    { key: 'karaoke', label: 'Karaoke fill', type: 'switch', default: true, hint: 'Reveals the accent colour across the line as it is sung.' },
    { key: 'context', label: 'Context lines', type: 'switch', default: true },
    { key: 'contextOpacity', label: 'Context opacity', type: 'slider', min: 0, max: 0.8, step: 0.01, default: 0.3, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'entrance', label: 'Entrance drift', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'dim', label: 'Dim backdrop', type: 'slider', min: 0, max: 0.7, step: 0.01, default: 0.12, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { karaoke: true, context: true, contextOpacity: 0.3, entrance: 0.35, dim: 0.12 },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.8, maxLines: 3 });
    if (!prepared.visible) return;
    const { ctx, width, height, typography, line, audio } = frame;
    const karaoke = readBoolean(frame.config, 'karaoke', true);
    const context = readBoolean(frame.config, 'context', true);
    const contextOpacity = readNumber(frame.config, 'contextOpacity', 0.3);
    const entrance = readNumber(frame.config, 'entrance', 0.35);
    const dim = readNumber(frame.config, 'dim', 0.12);

    const fadeIn = easeOutCubic(prepared.elapsed / 0.42);
    const fadeOut = Math.max(0, Math.min(1, prepared.remaining / 0.32));
    const alpha = fadeIn * fadeOut;
    const drift = (1 - fadeIn) * prepared.layout.sizePx * entrance;

    if (dim > 0) {
      drawStageScrim(frame, dim * 1.6 + 0.06, 0.36);
    }
    drawAccentHalo(
      frame,
      prepared.anchor,
      width * 0.42,
      typography.accentColor,
      0.05 + audio.level * 0.07,
    );
    drawFrameMarks(frame, typography.color, 0.14);

    ctx.save();
    ctx.globalAlpha = 1;

    // A quiet broadcast-style slug gives the title card a finished frame.
    const metaSize = Math.max(7, prepared.layout.sizePx * 0.17);
    ctx.font = `500 ${metaSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = withAlpha(typography.color, 0.34);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('KEFE / STUDIO', width * 0.055, height * 0.055);
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.max(1, line.index + 1)).padStart(2, '0'), width * 0.945, height * 0.055);

    if (context) {
      const gap = prepared.layout.sizePx * 1.9;
      const x = alignmentX(typography.align, width);
      if (line.previousText) {
        drawTrackedText(
          ctx,
          typography.casing === 'upper' ? line.previousText.toUpperCase() : line.previousText,
          x,
          prepared.anchor - prepared.layout.totalHeight / 2 - gap,
          prepared.layout.trackingPx * 0.9,
          typography.align,
          withAlpha(typography.color, contextOpacity),
          'middle',
        );
      }
      if (line.nextText) {
        drawTrackedText(
          ctx,
          typography.casing === 'upper' ? line.nextText.toUpperCase() : line.nextText,
          x,
          prepared.anchor + prepared.layout.totalHeight / 2 + gap,
          prepared.layout.trackingPx * 0.9,
          typography.align,
          withAlpha(typography.color, contextOpacity * 0.8),
          'middle',
        );
      }
    }

    drawBlock(frame, prepared, {
      fill: typography.color,
      alpha,
      offsetY: drift,
      scale: 1 + audio.bass * 0.012,
    });

    if (karaoke && line.progress > 0) {
      // Draw the accent fill through a progressive clip, line by line, so
      // tracked multi-line text highlights in reading order.
      const layout = prepared.layout;
      const top = prepared.anchor + drift - layout.totalHeight / 2;
      const x = alignmentX(typography.align, width);
      let consumed = 0;
      const totalWidth = layout.lines.reduce((sum, text) => {
        ctx.font = fontSpec(layout.sizePx, nearestWeight(typography.familyId, typography.weight), frame.fontStack);
        return sum + measureTracked(ctx, text, layout.trackingPx).width;
      }, 0);
      const revealWidth = totalWidth * Math.min(1, line.progress * 1.04);

      if (totalWidth > 0) layout.lines.forEach((textLine, index) => {
        ctx.font = fontSpec(layout.sizePx, nearestWeight(typography.familyId, typography.weight), frame.fontStack);
        const widthOfLine = measureTracked(ctx, textLine, layout.trackingPx).width;
        const lineStart = consumed;
        const visible = Math.max(0, Math.min(widthOfLine, revealWidth - lineStart));
        consumed += widthOfLine;
        if (visible <= 0.5) return;
        const left = typography.align === 'center' ? x - widthOfLine / 2 : typography.align === 'right' ? x - widthOfLine : x;
        ctx.save();
        ctx.beginPath();
        ctx.rect(left - 2, top, visible + 2, layout.totalHeight);
        ctx.clip();
        ctx.globalAlpha = alpha;
        drawTrackedText(
          ctx,
          textLine,
          x,
          top + layout.lineHeightPx * (index + 0.5) + layout.sizePx * 0.34,
          layout.trackingPx,
          typography.align,
          typography.accentColor,
        );
        ctx.restore();
      });

      // The reveal gets a hairline of its own: a precise, physical progress cue.
      const underlineY = top + layout.totalHeight + prepared.layout.sizePx * 0.12;
      const underlineLeft = typography.align === 'center' ? x - totalWidth / 2 : typography.align === 'right' ? x - totalWidth : x;
      ctx.save();
      ctx.globalAlpha = alpha * 0.75;
      ctx.strokeStyle = withAlpha(typography.accentColor, 0.3);
      ctx.lineWidth = Math.max(1, prepared.layout.sizePx * 0.008);
      ctx.beginPath();
      ctx.moveTo(underlineLeft, underlineY);
      ctx.lineTo(underlineLeft + totalWidth, underlineY);
      ctx.stroke();
      ctx.strokeStyle = typography.accentColor;
      ctx.shadowColor = typography.accentColor;
      ctx.shadowBlur = prepared.layout.sizePx * 0.12;
      ctx.beginPath();
      ctx.moveTo(underlineLeft, underlineY);
      ctx.lineTo(underlineLeft + revealWidth, underlineY);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  },
};

/* ------------------------------------------------------------------- dots */



export const CORE_EFFECTS: LyricRenderer[] = [apple, cleanMinimal];
