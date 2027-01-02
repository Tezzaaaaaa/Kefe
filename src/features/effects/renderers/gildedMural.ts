/** Gilded Mural — candlelit sanctuary with the ornate lotus-arch frame. */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readNumber, readString } from '@/engine/contracts';
import {
  clamp,
  drawCoverImage,
  drawGrain,
  drawReferenceLayout,
  drawVignette,
  hash,
  layoutReferenceText,
  motionTime,
  paintPlate,
  percentControl,
  referenceImage,
  selectControl,
  type ReferenceLayout,
} from './referenceSuiteShared';

interface MuralPalette {
  id: string;
  label: string;
  frameFilter: string;
  sanctuaryFilter: string;
  portalTint: string;
  candleA: [number, number, number];
  candleB: [number, number, number];
  active: string;
  dim: string;
  sweep: string;
  mote: [number, number, number];
  shimmer: number;
}

const PALETTES: MuralPalette[] = [
  { id: 'siam-crimson', label: 'Siam Crimson', frameFilter: 'none', sanctuaryFilter: 'brightness(0.86) contrast(1.06)', portalTint: 'rgba(14,10,10,0.34)', candleA: [255,192,98], candleB: [216,124,46], active: '#f5e4be', dim: 'rgba(232,208,162,0.62)', sweep: '#fff5d8', mote: [246,214,138], shimmer: 0.44 },
  { id: 'jade-sanctuary', label: 'Jade Sanctuary', frameFilter: 'hue-rotate(152deg) saturate(0.76) brightness(0.92)', sanctuaryFilter: 'hue-rotate(138deg) saturate(0.62) brightness(0.82) contrast(1.06)', portalTint: 'rgba(8,18,15,0.36)', candleA: [228,214,152], candleB: [104,168,132], active: '#e8e4c5', dim: 'rgba(202,214,190,0.58)', sweep: '#f8f6df', mote: [218,232,182], shimmer: 0.34 },
  { id: 'obsidian-gold', label: 'Obsidian Gold', frameFilter: 'grayscale(0.86) brightness(0.74) contrast(1.18)', sanctuaryFilter: 'grayscale(0.90) brightness(0.76) contrast(1.16)', portalTint: 'rgba(8,8,9,0.42)', candleA: [246,202,112], candleB: [168,128,62], active: '#f5dfaa', dim: 'rgba(222,204,166,0.56)', sweep: '#fff5d8', mote: [246,214,140], shimmer: 0.50 },
  { id: 'ivory-fresco', label: 'Ivory Fresco', frameFilter: 'sepia(0.58) brightness(1.08) contrast(0.92) saturate(0.85)', sanctuaryFilter: 'sepia(0.52) brightness(0.82) contrast(0.96)', portalTint: 'rgba(28,20,14,0.42)', candleA: [255,224,164], candleB: [198,152,92], active: '#fbf0d8', dim: 'rgba(240,224,196,0.60)', sweep: '#fffaf0', mote: [252,232,188], shimmer: 0.30 },
];

const FONTS = [
  { id: 'cormorant', label: 'Cormorant Garamond (closest)', stack: '"Bodoni Moda", "Playfair Display", Georgia, serif' },
  { id: 'cinzel', label: 'Cinzel', stack: '"Cinzel", "Bagnard", "Playfair Display", Georgia, serif' },
  { id: 'playfair', label: 'Playfair Display', stack: '"Playfair Display", "Bodoni Moda", Georgia, serif' },
  { id: 'garamond', label: 'EB Garamond (closest)', stack: '"Spectral", "Playfair Display", Georgia, serif' },
  { id: 'georgia', label: 'Georgia', stack: 'Georgia, "Times New Roman", serif' },
];

function layoutFor(frame: LyricFrame, text: string, stack: string, multiplier: number, anchor: number, maxLines = 3): ReferenceLayout {
  return layoutReferenceText({ ...frame, line: { ...frame.line, text } }, {
    maxWidthFraction: 0.23,
    maxLines,
    sizeMultiplier: multiplier,
    stack,
    weight: 500,
    anchor,
    lineHeight: 1.24,
    preserveLines: true,
  });
}

function drawNeighbour(frame: LyricFrame, text: string, stack: string, palette: MuralPalette, y: number, alpha: number, blur: number): void {
  if (!text.trim()) return;
  const layout = layoutFor(frame, text, stack, 0.58, y, 2);
  const { ctx } = frame;
  ctx.save();
  ctx.filter = blur > 0 ? `blur(${blur}px)` : 'none';
  drawReferenceLayout(frame, layout, {
    fill: palette.dim,
    alpha,
    shadow: { colour: 'rgba(0,0,0,0.65)', blur: 4 },
  });
  ctx.restore();
}

function drawMuralLyrics(frame: LyricFrame, palette: MuralPalette, stack: string, enter: number): void {
  const { ctx, width, height } = frame;
  const centerY = height * 0.595;
  const active = layoutFor(frame, frame.line.text, stack, 0.72, centerY, 4);
  if (!active.lines.length || frame.line.upcoming || !frame.line.hasLyrics) return;
  const react = readNumber(frame.config, 'audioReact', 0.76) * (frame.reduceMotion ? 0.2 : 1);
  const bass = frame.audio.bass * react;
  const previous = frame.line.previousText;
  const next = frame.line.nextText;
  const previousLayout = previous ? layoutFor(frame, previous, stack, 0.58, 0, 2) : null;
  const nextLayout = next ? layoutFor(frame, next, stack, 0.58, 0, 2) : null;
  const gap = active.sizePx * 1.45;
  if (previousLayout) {
    const y = centerY - active.totalHeight / 2 - gap - previousLayout.totalHeight / 2;
    if (y > height * 0.34) drawNeighbour(frame, previous, stack, palette, y, 0.34 * enter, 1.3);
  }
  if (nextLayout) {
    const y = centerY + active.totalHeight / 2 + gap + nextLayout.totalHeight / 2;
    if (y < height * 0.88) drawNeighbour(frame, next, stack, palette, y, 0.34 * enter, 1.3);
  }

  const pulse = 1 + bass * 0.022;
  ctx.save();
  ctx.translate(width / 2, centerY);
  ctx.scale(pulse, pulse);
  ctx.translate(-width / 2, -centerY);
  // The dim base pass and the clipped warm sweep reproduce the source's
  // active-line ink density without requiring a second animation clock.
  drawReferenceLayout(frame, active, {
    fill: palette.dim,
    alpha: 0.5 * enter,
    shadow: { colour: 'rgba(0,0,0,0.82)', blur: active.sizePx * 0.38, y: 2 },
  });
  const progress = frame.reduceMotion ? 1 : clamp(frame.line.progress);
  const sweepWidth = width * 0.23 * (0.04 + progress * 0.96);
  ctx.save();
  ctx.beginPath();
  ctx.rect(width / 2 - width * 0.115 - 20, centerY - active.totalHeight, sweepWidth + 20, active.totalHeight * 2 + active.sizePx);
  ctx.clip();
  const gradient = ctx.createLinearGradient(width * 0.38, 0, width * 0.62, 0);
  gradient.addColorStop(0, palette.sweep);
  gradient.addColorStop(0.55, palette.active);
  gradient.addColorStop(1, palette.dim);
  drawReferenceLayout(frame, active, {
    fill: gradient,
    alpha: enter,
    shadow: { colour: 'rgba(0,0,0,0.82)', blur: active.sizePx * 0.38, y: 2 },
  });
  ctx.restore();
  ctx.restore();
}

function drawFallbackArch(frame: LyricFrame, palette: MuralPalette): void {
  const { ctx, width, height } = frame;
  ctx.save();
  ctx.strokeStyle = palette.active;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = Math.max(2, Math.min(width, height) * 0.012);
  ctx.beginPath();
  ctx.moveTo(width * 0.27, height * 0.88);
  ctx.lineTo(width * 0.27, height * 0.42);
  ctx.bezierCurveTo(width * 0.27, height * 0.18, width * 0.73, height * 0.18, width * 0.73, height * 0.42);
  ctx.lineTo(width * 0.73, height * 0.88);
  ctx.stroke();
  ctx.lineWidth = Math.max(1, Math.min(width, height) * 0.003);
  ctx.beginPath();
  ctx.moveTo(width * 0.32, height * 0.86);
  ctx.lineTo(width * 0.32, height * 0.43);
  ctx.bezierCurveTo(width * 0.32, height * 0.25, width * 0.68, height * 0.25, width * 0.68, height * 0.43);
  ctx.lineTo(width * 0.68, height * 0.86);
  ctx.stroke();
  ctx.restore();
}

function drawMural(frame: LyricFrame): void {
  const { ctx, width, height } = frame;
  const palette = PALETTES.find((entry) => entry.id === readString(frame.config, 'palette', 'siam-crimson')) ?? PALETTES[0]!;
  const font = FONTS.find((entry) => entry.id === readString(frame.config, 'font', 'cormorant')) ?? FONTS[0]!;
  const time = motionTime(frame);
  const drift = readNumber(frame.config, 'drift', 0.6) * (frame.reduceMotion ? 0 : 1);
  const candle = readNumber(frame.config, 'candle', 0.7);
  const motes = readNumber(frame.config, 'motes', 0.64);
  const react = readNumber(frame.config, 'audioReact', 0.76) * (frame.reduceMotion ? 0.2 : 1);
  const bass = frame.audio.bass * react;
  const mids = frame.audio.mid * react;
  const highs = frame.audio.treble * react;
  const opening = frame.reduceMotion ? 1 : clamp(frame.time / 1.4);
  const openRem = 1 - opening;
  const sx = Math.sin(time * 0.3) * width * 0.0085 * drift;
  const sy = Math.sin(time * 0.6) * height * 0.0045 * drift;
  const innerScale = 1.032 + openRem * 0.34 + bass * 0.02;
  const outerScale = 1.018 + openRem * 0.44 + bass * 0.008;

  ctx.fillStyle = '#070504';
  ctx.fillRect(0, 0, width, height);
  paintPlate(frame, 'mural-sanctuary', ['#17100d', '#5b3024', '#090807'], {
    zoom: innerScale,
    offsetX: sx,
    offsetY: sy + openRem * height * 0.045,
    time,
    filter: palette.sanctuaryFilter,
  });
  const portal = ctx.createRadialGradient(width * 0.5, height * 0.58, width * 0.02, width * 0.5, height * 0.58, width * 0.24);
  portal.addColorStop(0, palette.portalTint);
  portal.addColorStop(0.75, 'rgba(10,8,7,0.22)');
  portal.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = portal;
  ctx.fillRect(0, 0, width, height);

  if (candle > 0.01) {
    const flicker = frame.reduceMotion ? 1 : 0.89 + 0.07 * Math.sin(time * 4.8) + 0.04 * Math.sin(time * 10.9 + 1.1);
    const strength = candle * flicker * (1 + bass * 0.58);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const [x, y, radius, alpha] of [
      [width * 0.474 + sx, height * 0.575 + sy, Math.min(width, height) * (0.2 + bass * 0.05), 0.28],
      [width * 0.505 + sx, height * 0.78 + sy, Math.min(width, height) * (0.24 + bass * 0.04), 0.18],
    ] as Array<[number, number, number, number]>) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, `rgba(${palette.candleA.join(',')},${Math.min(0.46, alpha * strength)})`);
      glow.addColorStop(0.48, `rgba(${palette.candleB.join(',')},${Math.min(0.24, alpha * strength * 0.45)})`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    ctx.restore();
  }

  drawMuralLyrics(frame, palette, font.stack, opening);

  const frameImage = referenceImage('mural-frame');
  if (frameImage) {
    ctx.save();
    ctx.translate(width / 2 - sx * 0.58, height / 2 - sy * 0.52);
    ctx.scale(outerScale, outerScale);
    ctx.filter = palette.frameFilter;
    drawCoverImage(ctx, frameImage, width, height);
    ctx.restore();
  } else drawFallbackArch(frame, palette);

  const shimmer = referenceImage('mural-shimmer');
  if (shimmer) {
    const alpha = Math.min(0.76, (0.07 + 0.11 * (0.5 - 0.5 * Math.cos(time * 0.45)) + mids * 0.56) * (palette.shimmer / 0.44));
    ctx.save();
    ctx.translate(width / 2 - sx * 0.58, height / 2 - sy * 0.52);
    ctx.scale(outerScale, outerScale);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = alpha;
    drawCoverImage(ctx, shimmer, width, height);
    ctx.restore();
  }

  if (motes > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const count = Math.round(64 * Math.min(1, motes * 1.1));
    for (let i = 0; i < count; i += 1) {
      const x = (hash(i * 31 + 4) + Math.sin(time * (0.2 + hash(i * 37) * 0.4) + i) * 0.012) * width;
      const y = (0.33 + ((hash(i * 41 + 8) * 0.54 - time * (0.008 + hash(i * 43) * 0.012)) % 0.54 + 0.54) % 0.54) * height;
      const radius = Math.max(1, width * 0.0015 * (1 + highs * 0.48));
      const alpha = clamp((0.2 + hash(i * 47) * 0.5) * motes * (1 + highs));
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 3);
      glow.addColorStop(0, `rgba(${palette.mote.join(',')},${alpha})`);
      glow.addColorStop(0.35, `rgba(${palette.mote.join(',')},${alpha * 0.32})`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, radius * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  drawGrain(ctx, width, height, readNumber(frame.config, 'grain', 0.36), time, 61, frame.reduceMotion);
  drawVignette(ctx, width, height, readNumber(frame.config, 'vignette', 0.54) * 0.86);
}

const controls = [
  selectControl('palette', 'Sanctuary palette', 'siam-crimson', PALETTES.map((palette) => ({ value: palette.id, label: palette.label }))),
  selectControl('font', 'Mural typeface', 'cormorant', FONTS.map((font) => ({ value: font.id, label: font.label }))),
  percentControl('candle', 'Candlelight warmth', 0.7),
  percentControl('vignette', 'Vignette', 0.54),
  percentControl('drift', 'Portal drift', 0.6),
  percentControl('motes', 'Gold dust motes', 0.64),
  percentControl('grain', 'Fresco grain', 0.36),
  percentControl('audioReact', 'Audio reactivity', 0.76),
  percentControl('scale', 'Type scale', 1, 0.65, 1.35),
];

export const GILDED_MURAL_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'mural',
  name: 'Gilded Mural',
  description: 'A candlelit lotus-arch sanctuary with gilded serif lyrics, floating dust and audio-reactive shimmer.',
  category: 'Editorial',
  controls,
  defaultConfig: configFromControls(controls),
  previewCycle: 6,
  wordSync: true,
  fontStack: FONTS[0]!.stack,
  draw: drawMural,
};
