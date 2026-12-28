/** Editorial + cinematic treatments: Chains, Film Grain and Type Pair. */
import type { LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { applyCasing, drawTrackedText, fontSpec, withAlpha } from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';
import {
  drawAccentHalo,
  drawBlock,
  drawFrameMarks,
  drawStageScrim,
  easeInOutCubic,
  easeOutCubic,
  hashNoise,
  prepareLine,
  roundRectPath,
} from '../shared';

const chains: LyricRenderer = {
  kind: 'lyric',
  id: 'chains',
  name: 'Chains',
  description: 'High-impact neon lyric punches with glow, grit and a staggered word entrance.',
  category: 'Neon & Light',
  controls: [
    { key: 'glow', label: 'Glow', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'stagger', label: 'Stagger', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.4, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'bar', label: 'Accent bar', type: 'switch', default: true },
    { key: 'grain', label: 'Grit', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'shake', label: 'Impact shake', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.25, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { glow: 0.6, stagger: 0.4, bar: true, grain: 0.35, shake: 0.25 },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.86, maxLines: 3, sizeMultiplier: 1.35 });
    if (!prepared.visible) return;
    const { ctx, width, height, typography, line, audio } = frame;
    const glow = readNumber(frame.config, 'glow', 0.6);
    const stagger = readNumber(frame.config, 'stagger', 0.4);
    const bar = readBoolean(frame.config, 'bar', true);
    const grain = readNumber(frame.config, 'grain', 0.35);
    const shake = readNumber(frame.config, 'shake', 0.25);
    const size = prepared.layout.sizePx;
    const fadeOut = Math.max(0, Math.min(1, prepared.remaining / 0.22));
    const exit = easeInOutCubic(fadeOut);
    const impact = Math.max(0, 1 - prepared.elapsed / 0.5) * (1 - stagger);
    const jitter = frame.reduceMotion ? 0 : impact * shake * size * 0.03;

    ctx.save();
    ctx.globalAlpha = exit;
    ctx.translate(jitter * (hashNoise(Math.floor(frame.time * 60)) - 0.5), jitter * (hashNoise(Math.floor(frame.time * 60) + 7) - 0.5));

    drawStageScrim(frame, 0.18 + audio.level * 0.04, 0.3);
    drawAccentHalo(frame, prepared.anchor, width * 0.5, typography.accentColor, 0.1 + audio.beat * 0.08);
    drawFrameMarks(frame, typography.color, 0.18);

    if (bar) {
      const barHeight = Math.max(2, size * 0.045);
      const barWidth = width * 0.84;
      const barY = prepared.anchor - prepared.layout.totalHeight / 2 - size * 0.36;
      const gradient = ctx.createLinearGradient(width * 0.08, 0, width * 0.92, 0);
      gradient.addColorStop(0, withAlpha(typography.accentColor, 0));
      gradient.addColorStop(0.15, withAlpha(typography.accentColor, 0.9));
      gradient.addColorStop(0.85, withAlpha(typography.accentColor, 0.9));
      gradient.addColorStop(1, withAlpha(typography.accentColor, 0));
      ctx.fillStyle = gradient;
      ctx.shadowColor = typography.accentColor;
      ctx.shadowBlur = barHeight * 5;
      ctx.fillRect(width * 0.08, barY, barWidth * Math.min(1, prepared.elapsed / 0.35 + 0.05), barHeight);
      ctx.shadowBlur = 0;
      const lowerY = prepared.anchor + prepared.layout.totalHeight / 2 + size * 0.22;
      ctx.fillStyle = withAlpha(typography.accentColor, 0.38);
      ctx.fillRect(width * 0.2, lowerY, barWidth * 0.6, Math.max(1, barHeight * 0.35));
    }

    // Chromatic fringe gives the neon a lens, not just a CSS glow.
    drawBlock(frame, prepared, { fill: withAlpha('#ff2d55', 0.32), offsetX: -size * 0.012, alpha: 0.55 });
    drawBlock(frame, prepared, { fill: withAlpha('#22d3ee', 0.28), offsetX: size * 0.012, alpha: 0.55 });

    // Neon underlay + crisp overlay: real two-pass glow rather than a filter.
    const glowBlur = glow * size * 0.65;
    drawBlock(frame, prepared, {
      fill: withAlpha(typography.accentColor, 0.85),
      alpha: 0.9,
      offsetY: 0,
      glow: glow > 0.02 ? { colour: typography.accentColor, blur: glowBlur } : undefined,
    });
    drawBlock(frame, prepared, {
      fill: typography.color,
      alpha: 0.92,
      scale: 1 + audio.bass * 0.008,
    });
    // A hot edge keeps the tube-like material read at small sizes.
    drawBlock(frame, prepared, {
      fill: withAlpha(typography.color, 0.35),
      alpha: 0.6,
      scale: 1 + audio.bass * 0.008,
      offsetY: -size * 0.006,
    });

    // Per-word accent ticks: a small, deliberate detail tied to line progress.
    const wordCount = prepared.text.split(/\s+/).filter(Boolean).length;
    if (wordCount > 1) {
      const activeWord = Math.min(wordCount - 1, Math.floor(line.progress * wordCount));
      const tickWidth = width * 0.84;
      const startX = width / 2 - tickWidth / 2;
      const slot = tickWidth / wordCount;
      ctx.fillStyle = withAlpha(typography.color, 0.55);
      ctx.fillRect(startX + slot * activeWord + slot * 0.1, prepared.anchor + prepared.layout.totalHeight / 2 + size * 0.42, slot * 0.8, Math.max(1.5, size * 0.025));
    }

    if (grain > 0.01) {
      const seedBase = Math.floor(frame.time * 24);
      for (let i = 0; i < 14 * grain; i += 1) {
        const x = hashNoise(seedBase + i * 3.3) * width;
        const y = hashNoise(seedBase + i * 7.7) * height;
        const length = hashNoise(seedBase + i * 1.7) * width * 0.08;
        ctx.strokeStyle = withAlpha(typography.color, 0.08 + hashNoise(seedBase + i) * 0.12);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + length, y + (hashNoise(seedBase + i * 2) - 0.5) * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  },
};

const filmGrain: LyricRenderer = {
  kind: 'lyric',
  id: 'film-grain',
  name: 'Film Grain',
  description: 'Vintage projected intertitles with gate weave, flicker, dust, scratches and light leaks.',
  category: 'Atmospheric',
  controls: [
    { key: 'letterbox', label: 'Letterbox', type: 'switch', default: true },
    { key: 'flicker', label: 'Flicker', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'dust', label: 'Dust & scratches', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.45, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'weave', label: 'Gate weave', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.4, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'leak', label: 'Light leak', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { letterbox: true, flicker: 0.35, dust: 0.45, weave: 0.4, leak: 0.35 },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.72, maxLines: 3, sizeMultiplier: 0.86 });
    if (!prepared.visible) return;
    const { ctx, width, height, audio } = frame;
    const flicker = readNumber(frame.config, 'flicker', 0.35);
    const dust = readNumber(frame.config, 'dust', 0.45);
    const weave = readNumber(frame.config, 'weave', 0.4);
    const leak = readNumber(frame.config, 'leak', 0.35);
    const letterbox = readBoolean(frame.config, 'letterbox', true);
    const frameSeed = Math.floor(frame.time * 24);

    ctx.save();
    // Gate weave: tiny, unstable frame movement.
    if (weave > 0 && !frame.reduceMotion) {
      const dx = (hashNoise(frameSeed * 1.7) - 0.5) * weave * width * 0.004;
      const dy = (hashNoise(frameSeed * 2.9) - 0.5) * weave * height * 0.004;
      ctx.translate(dx, dy);
    }

    // Warm projected light falloff.
    const light = ctx.createRadialGradient(width * 0.5, height * 0.45, 0, width * 0.5, height * 0.45, Math.max(width, height) * 0.75);
    light.addColorStop(0, 'rgba(255, 244, 224, 0.08)');
    light.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = light;
    ctx.fillRect(-20, -20, width + 40, height + 40);

    const flickerValue = 1 - flicker * (0.25 + hashNoise(frameSeed) * 0.35);
    const fadeIn = easeOutCubic(prepared.elapsed / 0.5);
    const fadeOut = Math.max(0, Math.min(1, prepared.remaining / 0.45));
    ctx.globalAlpha = flickerValue * fadeIn * fadeOut;

    drawBlock(frame, prepared, {
      fill: '#f3ead8',
      alpha: 1,
      glow: { colour: 'rgba(255,240,210,0.5)', blur: prepared.layout.sizePx * 0.18 },
    });

    // A hairline underline under the intertitle.
    ctx.strokeStyle = 'rgba(243,234,216,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(width * 0.3, prepared.anchor + prepared.layout.totalHeight / 2 + prepared.layout.sizePx * 0.6);
    ctx.lineTo(width * 0.7, prepared.anchor + prepared.layout.totalHeight / 2 + prepared.layout.sizePx * 0.6);
    ctx.stroke();

    if (dust > 0.01) {
      for (let i = 0; i < Math.round(10 + dust * 40); i += 1) {
        const x = hashNoise(frameSeed * 3.1 + i * 1.7) * width;
        const y = hashNoise(frameSeed * 5.3 + i * 2.9) * height;
        const size = hashNoise(frameSeed + i) * width * 0.004 + 0.6;
        ctx.fillStyle = `rgba(255,250,240,${0.06 + hashNoise(frameSeed + i * 4.2) * 0.22 * dust})`;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
      }
      // Occasional vertical scratch.
      if (hashNoise(Math.floor(frame.time * 1.4)) > 0.55) {
        const x = hashNoise(Math.floor(frame.time * 1.4) + 4.2) * width;
        ctx.strokeStyle = `rgba(255,255,255,${0.05 + dust * 0.1})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (hashNoise(frameSeed) - 0.5) * 8, height);
        ctx.stroke();
      }
    }

    if (leak > 0.01) {
      const leakX = width * (0.15 + 0.1 * Math.sin(frame.time * 0.25));
      const gradient = ctx.createRadialGradient(leakX, height * 0.2, 0, leakX, height * 0.2, width * 0.55);
      gradient.addColorStop(0, `rgba(255, 170, 90, ${0.16 * leak * (0.7 + audio.level)})`);
      gradient.addColorStop(1, 'rgba(255,170,90,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(-20, -20, width + 40, height + 40);
    }

    ctx.restore();

    if (letterbox) {
      const barHeight = height * 0.075;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, barHeight);
      ctx.fillRect(0, height - barHeight, width, barHeight);
    }
  },
};

const typePair: LyricRenderer = {
  kind: 'lyric',
  id: 'type-pair',
  name: 'Type Pair',
  description: 'A display line paired with an italic line on a printed card. Editorial, warm and physical.',
  category: 'Typography',
  controls: [
    { key: 'paperColor', label: 'Paper', type: 'color', default: '#efe9df' },
    { key: 'inkColor', label: 'Ink', type: 'color', default: '#17140f' },
    { key: 'accentColor', label: 'Accent ink', type: 'color', default: '#b23a2e' },
    {
      key: 'rotation',
      label: 'Card rotation',
      type: 'slider',
      min: -8,
      max: 8,
      step: 0.1,
      default: -1.4,
      format: (v: number) => `${v.toFixed(1)}°`,
    },
    { key: 'pairNext', label: 'Pair next line', type: 'switch', default: true },
    { key: 'texture', label: 'Paper texture', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.4, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    paperColor: '#efe9df',
    inkColor: '#17140f',
    accentColor: '#b23a2e',
    rotation: -1.4,
    pairNext: true,
    texture: 0.4,
  },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.62, maxLines: 2, sizeMultiplier: 0.9 });
    if (!prepared.visible) return;
    const { ctx, width, height, typography, line } = frame;
    const paper = readString(frame.config, 'paperColor', '#efe9df');
    const ink = readString(frame.config, 'inkColor', '#17140f');
    const accent = readString(frame.config, 'accentColor', '#b23a2e');
    const rotation = (readNumber(frame.config, 'rotation', -1.4) * Math.PI) / 180;
    const pairNext = readBoolean(frame.config, 'pairNext', true);
    const texture = readNumber(frame.config, 'texture', 0.4);
    const fadeIn = easeOutCubic(prepared.elapsed / 0.55);
    const fadeOut = Math.max(0, Math.min(1, prepared.remaining / 0.4));
    const alpha = fadeIn * fadeOut;

    const cardWidth = width * 0.72;
    const cardHeight = height * 0.46;
    const cx = width / 2;
    const cy = height / 2;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.translate(0, (1 - fadeIn) * 18);

    // A second, slightly rotated sheet makes the card feel physically stacked.
    ctx.save();
    ctx.rotate((1.4 * Math.PI) / 180);
    ctx.translate(cardWidth * 0.018, cardHeight * 0.024);
    ctx.fillStyle = '#d8cfc0';
    ctx.shadowColor = 'rgba(0,0,0,0.32)';
    ctx.shadowBlur = height * 0.04;
    ctx.shadowOffsetY = height * 0.012;
    roundRectPath(ctx, -cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight, Math.min(4, width * 0.004));
    ctx.fill();
    ctx.restore();

    // Card shadow then card.
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = height * 0.07;
    ctx.shadowOffsetY = height * 0.022;
    ctx.fillStyle = paper;
    roundRectPath(ctx, -cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight, Math.min(4, width * 0.004));
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Paper is a material: a fine inset border, a fold of light and a
    // letterpress edge make the card read as an object rather than a rectangle.
    const fold = ctx.createLinearGradient(-cardWidth / 2, -cardHeight / 2, cardWidth / 2, cardHeight / 2);
    fold.addColorStop(0, 'rgba(255,255,255,0.2)');
    fold.addColorStop(0.35, 'rgba(255,255,255,0)');
    fold.addColorStop(0.72, 'rgba(120,90,60,0.045)');
    fold.addColorStop(1, 'rgba(255,255,255,0.12)');
    ctx.fillStyle = fold;
    roundRectPath(ctx, -cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight, Math.min(4, width * 0.004));
    ctx.fill();
    ctx.strokeStyle = withAlpha(ink, 0.12);
    ctx.lineWidth = 1;
    roundRectPath(
      ctx,
      -cardWidth / 2 + cardWidth * 0.025,
      -cardHeight / 2 + cardHeight * 0.04,
      cardWidth * 0.95,
      cardHeight * 0.92,
      Math.min(2, width * 0.002),
    );
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(0.8, width * 0.0008);
    roundRectPath(ctx, -cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight, Math.min(4, width * 0.004));
    ctx.stroke();

    // Paper grain.
    if (texture > 0.01) {
      const seed = 91;
      for (let i = 0; i < 220 * texture; i += 1) {
        const x = (hashNoise(seed + i * 3.7) - 0.5) * cardWidth;
        const y = (hashNoise(seed + i * 5.1) - 0.5) * cardHeight;
        ctx.fillStyle = withAlpha(ink, 0.02 + hashNoise(seed + i) * 0.05 * texture);
        ctx.fillRect(x, y, 1.2, 1.2);
      }
    }

    // Card content uses its own type geometry rather than the stage anchor.
    const cardX = 0;
    const primarySize = (typography.sizePct / 100) * height * 0.95;
    const weight = nearestWeight(typography.familyId, typography.weight);
    ctx.font = fontSpec(primarySize, weight, frame.fontStack);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lines = prepared.layout.lines.slice(0, 2);
    lines.forEach((textLine, index) => {
      const offset = lines.length === 1 ? -cardHeight * 0.06 : -cardHeight * 0.16 + index * primarySize * 0.9;
      drawTrackedText(
        ctx,
        applyCasing(textLine, typography.casing === 'upper' ? 'upper' : 'none'),
        cardX,
        offset,
        typography.tracking * primarySize,
        'center',
        index === 1 ? withAlpha(ink, 0.82) : ink,
        'middle',
      );
    });

    // A rule and a caption lock the card together.
    ctx.strokeStyle = withAlpha(ink, 0.35);
    ctx.lineWidth = Math.max(1, width * 0.0012);
    ctx.beginPath();
    ctx.moveTo(-cardWidth * 0.3, cardHeight * 0.1);
    ctx.lineTo(cardWidth * 0.3, cardHeight * 0.1);
    ctx.stroke();

    if (pairNext && line.nextText) {
      ctx.save();
      ctx.rotate(-2.6 * (Math.PI / 180));
      const italicSize = primarySize * 0.62;
      ctx.font = `italic ${italicSize}px "Instrument Serif", "Playfair Display", Georgia, serif`;
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const italicLine = line.nextText.length > 46 ? `${line.nextText.slice(0, 45)}…` : line.nextText;
      ctx.fillText(italicLine, cardWidth * 0.06, cardHeight * 0.26);
      ctx.restore();
    }

    ctx.fillStyle = withAlpha(ink, 0.55);
    ctx.font = `500 ${Math.max(9, primarySize * 0.18)}px "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(Math.max(1, line.index + 1)).padStart(2, '0'), -cardWidth / 2 + cardWidth * 0.06, -cardHeight / 2 + cardHeight * 0.09);
    ctx.textAlign = 'right';
    ctx.fillText('KEFE STUDIO', cardWidth / 2 - cardWidth * 0.06, cardHeight / 2 - cardHeight * 0.07);

    // A thin accent rule and edition mark give the footer a designed baseline.
    ctx.strokeStyle = withAlpha(accent, 0.7);
    ctx.lineWidth = Math.max(1, width * 0.0012);
    ctx.beginPath();
    ctx.moveTo(-cardWidth / 2 + cardWidth * 0.06, cardHeight / 2 - cardHeight * 0.135);
    ctx.lineTo(-cardWidth / 2 + cardWidth * 0.3, cardHeight / 2 - cardHeight * 0.135);
    ctx.stroke();

    ctx.restore();
  },
};

import { goldenHour, hatchSign } from './kineticType';
export const EDITORIAL_EFFECTS: LyricRenderer[] = [goldenHour, filmGrain, hatchSign];

