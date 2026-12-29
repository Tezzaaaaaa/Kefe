/** Core lyric treatments: Apple, Dots and Clean Minimal. */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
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
  roundRectPath,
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

interface DotMask {
  points: { x: number; y: number; value: number }[];
  width: number;
  height: number;
  sizePx: number;
}

const maskCache = new Map<string, DotMask>();

function getDotMask(frame: LyricFrame, text: string, sizePx: number, weight: number): DotMask | null {
  const key = `${text}|${Math.round(sizePx)}|${weight}|${frame.typography.familyId}`;
  const cached = maskCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  if (!measureCtx) return null;
  measureCtx.font = fontSpec(sizePx, weight, frame.fontStack);
  const metrics = measureTracked(measureCtx, text, frame.typography.tracking * sizePx);
  const cell = Math.max(3, Math.round(sizePx / 16));
  const padding = cell * 2;
  const canvasWidth = Math.ceil(metrics.width) + padding * 2;
  const canvasHeight = Math.ceil(sizePx * 1.3) + padding * 2;
  if (canvasWidth <= 0 || canvasHeight <= 0) return null;
  measureCanvas.width = Math.min(canvasWidth, 8192);
  measureCanvas.height = Math.min(canvasHeight, 4096);
  measureCtx.clearRect(0, 0, measureCanvas.width, measureCanvas.height);
  measureCtx.font = fontSpec(sizePx, weight, frame.fontStack);
  measureCtx.fillStyle = '#ffffff';
  measureCtx.textBaseline = 'middle';
  measureCtx.fillText(text, padding, measureCanvas.height / 2);
  const image = measureCtx.getImageData(0, 0, measureCanvas.width, measureCanvas.height);
  const points: DotMask['points'] = [];
  for (let y = 0; y < measureCanvas.height; y += cell) {
    for (let x = 0; x < measureCanvas.width; x += cell) {
      const index = (y * measureCanvas.width + x) * 4 + 3;
      const alpha = image.data[index] ?? 0;
      if (alpha > 90) {
        points.push({ x, y, value: alpha / 255 });
      }
    }
  }
  const mask: DotMask = {
    points,
    width: measureCanvas.width,
    height: measureCanvas.height,
    sizePx,
  };
  if (maskCache.size > 6) {
    const firstKey = maskCache.keys().next().value;
    if (firstKey) maskCache.delete(firstKey);
  }
  maskCache.set(key, mask);
  return mask;
}

const dots: LyricRenderer = {
  kind: 'lyric',
  id: 'dots',
  name: 'Dots',
  description: 'Lyrics constructed from a luminous dot matrix that reveals left to right and reacts to the mix.',
  category: 'Neon & Light',
  controls: [
    { key: 'density', label: 'Grid density', type: 'slider', min: 6, max: 26, step: 1, default: 16, format: (v: number) => `${Math.round(v)}` },
    { key: 'square', label: 'Square dots', type: 'switch', default: false },
    { key: 'reactivity', label: 'Audio response', type: 'slider', min: 0, max: 1.5, step: 0.01, default: 0.7, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'fill', label: 'Fill density', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 0.75, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { density: 16, square: false, reactivity: 0.7, fill: 0.75 },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.86, maxLines: 2 });
    if (!prepared.visible) return;
    const { ctx, width, height, typography, line, audio } = frame;
    const density = Math.round(readNumber(frame.config, 'density', 16));
    const sizePx = (typography.sizePct / 100) * height;
    const weight = nearestWeight(typography.familyId, typography.weight);
    const text = typography.casing === 'upper' ? line.text.toUpperCase() : line.text;
    const scaledSize = Math.max(18, sizePx * (density / 16) * 0.9);
    const mask = getDotMask(frame, text, scaledSize, weight);
    if (!mask || mask.points.length === 0) return;

    const scale = Math.min(1, (width * 0.86) / mask.width, (height * 0.34) / mask.height);
    const originX = width / 2 - (mask.width * scale) / 2;
    const anchor = prepared.anchor;
    const originY = anchor - (mask.height * scale) / 2;
    const cell = Math.max(3, scaledSize / 16) * scale;
    const radius = cell * 0.42 * Math.max(0.35, readNumber(frame.config, 'fill', 0.75));
    const square = readBoolean(frame.config, 'square', false);
    const reactivity = readNumber(frame.config, 'reactivity', 0.7);
    const reveal = Math.min(1, line.progress * 1.15 + 0.03);
    const fadeOut = Math.max(0, Math.min(1, prepared.remaining / 0.3));
    const pulse = 1 + audio.bass * reactivity * 0.85;

    ctx.save();
    drawAccentHalo(frame, anchor, width * 0.4, typography.accentColor, 0.06 + audio.level * 0.06);
    drawFrameMarks(frame, typography.color, 0.12);
    for (let pass = 0; pass < 2; pass += 1) {
      ctx.globalAlpha = fadeOut * (pass === 0 ? 0.5 : 1);
      ctx.globalCompositeOperation = pass === 0 ? 'lighter' : 'source-over';
      ctx.shadowColor = withAlpha(typography.accentColor, 0.8);
      ctx.shadowBlur = pass === 0 ? cell * 2.2 : 0;
      mask.points.forEach((point, index) => {
        const nx = point.x / mask.width;
        const threshold = nx * 1.18;
        if (reveal < threshold) return;
        const localReveal = easeOutCubic((reveal - threshold) / 0.25);
        const wave = Math.sin(nx * 8 + frame.time * 2.2) * 0.5 + 0.5;
        const band = Math.min(audio.spectrum.length - 1, Math.floor(nx * audio.spectrum.length));
        const bandEnergy = (audio.spectrum[band] ?? 0) * reactivity;
        const r = radius * (0.55 + point.value * 0.65) * (0.7 + localReveal * 0.3) * (1 + (wave * 0.22 + bandEnergy * 0.55 + audio.beat * 0.25) * reactivity);
        const x = originX + point.x * scale;
        const y = originY + point.y * scale - (1 - localReveal) * cell * 2.4 * Math.sin(nx * 5.2);
        const accent = index % 9 === 0 || (bandEnergy > 0.55 && index % 3 === 0);
        ctx.fillStyle = withAlpha(accent ? typography.accentColor : typography.color, 0.55 + point.value * 0.45);
        if (square) {
          roundRectPath(ctx, x - r, y - r, r * 2, r * 2, r * 0.35);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(x, y, r * pulse, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
    ctx.restore();
  },
};

/* --------------------------------------------------------- clean minimal */

const cleanMinimal: LyricRenderer = {
  kind: 'lyric',
  id: 'clean-minimal',
  name: 'Clean Minimal',
  description: 'Restrained title-card typography with hairline rules, an index and a restrained accent.',
  category: 'Editorial',
  controls: [
    { key: 'rules', label: 'Hairline rules', type: 'switch', default: true },
    { key: 'index', label: 'Line index', type: 'switch', default: true },
    { key: 'progress', label: 'Timeline rule', type: 'switch', default: true },
    { key: 'trackingBoost', label: 'Extra tracking', type: 'slider', min: 0, max: 0.3, step: 0.005, default: 0.08, format: (v: number) => `${v.toFixed(3)}em` },
    { key: 'accentDot', label: 'Accent dot', type: 'switch', default: true },
  ],
  defaultConfig: { rules: true, index: true, progress: true, trackingBoost: 0.08, accentDot: true },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.76, maxLines: 3, alignWidthFraction: 0.84 });
    if (!prepared.visible) return;
    const { ctx, width, height, typography, line } = frame;
    const rules = readBoolean(frame.config, 'rules', true);
    const showIndex = readBoolean(frame.config, 'index', true);
    const progress = readBoolean(frame.config, 'progress', true);
    const accentDot = readBoolean(frame.config, 'accentDot', true);
    const trackingBoost = readNumber(frame.config, 'trackingBoost', 0.08);
    const fadeIn = easeInOutCubic(prepared.elapsed / 0.5);
    const fadeOut = Math.max(0, Math.min(1, prepared.remaining / 0.35));
    const alpha = fadeIn * fadeOut;
    const margin = width * 0.08;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = withAlpha(typography.color, 0.28);
    ctx.lineWidth = Math.max(1, width * 0.0009);
    drawAccentHalo(frame, prepared.anchor, width * 0.34, typography.accentColor, 0.035 + frame.audio.level * 0.04);

    const upperRuleY = prepared.anchor - prepared.layout.totalHeight / 2 - prepared.layout.sizePx * 0.85;
    const lowerRuleY = prepared.anchor + prepared.layout.totalHeight / 2 + prepared.layout.sizePx * 0.7;
    const ruleHalf = ((width - margin * 2) / 2) * Math.max(0.02, fadeIn);

    if (rules) {
      ctx.beginPath();
      ctx.moveTo(width / 2 - ruleHalf, upperRuleY);
      ctx.lineTo(width / 2 + ruleHalf, upperRuleY);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(width / 2 - ruleHalf, lowerRuleY);
      ctx.lineTo(width / 2 + ruleHalf, lowerRuleY);
      ctx.stroke();
      ctx.strokeStyle = withAlpha(typography.accentColor, 0.55);
      ctx.beginPath();
      ctx.moveTo(margin, upperRuleY);
      ctx.lineTo(margin + (width - margin * 2) * 0.14, upperRuleY);
      ctx.stroke();
    }

    if (showIndex) {
      ctx.font = fontSpec(prepared.layout.sizePx * 0.2, 500, frame.fontStack);
      const indexLabel = String(Math.max(1, line.index + 1)).padStart(2, '0');
      drawTrackedText(ctx, indexLabel, margin, upperRuleY - prepared.layout.sizePx * 0.22, prepared.layout.sizePx * 0.02, 'left', withAlpha(typography.color, 0.6));
      drawTrackedText(
        ctx,
        'KEFE STUDIO',
        width - margin,
        upperRuleY - prepared.layout.sizePx * 0.22,
        prepared.layout.sizePx * 0.02,
        'right',
        withAlpha(typography.color, 0.36),
      );
    }

    if (accentDot) {
      ctx.fillStyle = typography.accentColor;
      ctx.beginPath();
      ctx.arc(margin - prepared.layout.sizePx * 0.32, lowerRuleY, prepared.layout.sizePx * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw the block with the extra tracking applied by re-laying it out.
    const adjusted = {
      ...prepared,
      layout: {
        ...prepared.layout,
        trackingPx: prepared.layout.trackingPx + trackingBoost * prepared.layout.sizePx,
      },
    };
    drawBlock(frame, adjusted, { fill: typography.color, alpha });

    if (progress && frame.duration > 0) {
      const trackY = height - margin * 0.55;
      const amount = Math.min(1, frame.time / frame.duration);
      const endX = margin + (width - margin * 2) * amount;
      ctx.strokeStyle = withAlpha(typography.color, 0.16);
      ctx.beginPath();
      ctx.moveTo(margin, trackY);
      ctx.lineTo(width - margin, trackY);
      ctx.stroke();
      const track = ctx.createLinearGradient(margin, 0, width - margin, 0);
      track.addColorStop(0, withAlpha(typography.accentColor, 0.85));
      track.addColorStop(1, withAlpha(typography.color, 0.75));
      ctx.strokeStyle = track;
      ctx.beginPath();
      ctx.moveTo(margin, trackY);
      ctx.lineTo(endX, trackY);
      ctx.stroke();
      ctx.fillStyle = typography.accentColor;
      ctx.shadowColor = typography.accentColor;
      ctx.shadowBlur = prepared.layout.sizePx * 0.18;
      ctx.beginPath();
      ctx.arc(endX, trackY, Math.max(1.5, width * 0.0025), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  },
};

export const CORE_EFFECTS: LyricRenderer[] = [apple, dots, cleanMinimal];
