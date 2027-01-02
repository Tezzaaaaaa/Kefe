/**
 * Cinema Titles — six editorial title-card lyric treatments.
 *
 * The supplied studio combined photographic plates with a separate poster
 * mode and a karaoke mode. Kefe uses the lyric line as the hero on every card,
 * while retaining each preset's plate, typography, depth and finishing.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber, readString } from '@/engine/contracts';
import {
  clamp,
  drawFrameBorder,
  drawGrain,
  drawReferenceLayout,
  drawSmallText,
  drawVignette,
  easeOutCubic,
  layoutReferenceText,
  lineTime,
  motionTime,
  paintPlate,
  percentControl,
  selectControl,
  switchControl,
  type ReferenceLayout,
} from './referenceSuiteShared';

const MOTION_OPTIONS = [
  { value: 'breathe', label: 'Breathe' },
  { value: 'drift', label: 'Drift' },
  { value: 'reveal', label: 'Reveal' },
  { value: 'pulse', label: 'Beat pulse' },
  { value: 'still', label: 'Still' },
];

type CinemaStyle = 'gothic' | 'cracked' | 'a24' | 'highway' | 'panel' | 'summit';

interface CinemaPreset {
  id: string;
  name: string;
  description: string;
  style: CinemaStyle;
  plate: string;
  fallback: [string, string, string];
  stack: string;
  weight: number;
  depth: number;
  grain: number;
  matte: boolean;
  size: number;
  maxLines: number;
  previewCycle?: number;
}

const PRESETS: CinemaPreset[] = [
  {
    id: 'gothic',
    name: 'Gothic Crest',
    description: 'Cream blackletter title cards over a dusk-lit car hood, with crest shadows and film grain.',
    style: 'gothic',
    plate: 'cinema-gothic',
    fallback: ['#101b19', '#1d2925', '#050807'],
    stack: '"Bagnard", "Risaltyp", "Playfair Display", Georgia, serif',
    weight: 400,
    depth: 0.52,
    grain: 0.24,
    matte: false,
    size: 1.28,
    maxLines: 2,
    previewCycle: 6,
  },
  {
    id: 'cracked',
    name: 'Cracked Slab',
    description: 'Distressed amber slab lettering and hairline cracks over a sunlit garage plate.',
    style: 'cracked',
    plate: 'cinema-cracked',
    fallback: ['#9b5a25', '#d59a45', '#281708'],
    stack: '"Chunk Five", "Bitter", Rockwell, Georgia, serif',
    weight: 400,
    depth: 0.74,
    grain: 0.3,
    matte: false,
    size: 1.12,
    maxLines: 2,
    previewCycle: 6,
  },
  {
    id: 'a24',
    name: 'A24 Wide',
    description: 'Wide butter-cream sans typography, quiet credit pairs and a misty highland cinema matte.',
    style: 'a24',
    plate: 'cinema-a24',
    fallback: ['#a7b5a6', '#d7d7bd', '#26352d'],
    stack: '"Archivo Black", "Bricolage Grotesque", "Inter", sans-serif',
    weight: 400,
    depth: 0.38,
    grain: 0.34,
    matte: true,
    size: 1.02,
    maxLines: 2,
    previewCycle: 6,
  },
  {
    id: 'highway',
    name: 'Highway Title',
    description: 'Razor neo-grotesque highway titles with a clean shadow lift and analog roadside credits.',
    style: 'highway',
    plate: 'cinema-highway',
    fallback: ['#4b4b48', '#a4a29a', '#111315'],
    stack: '"Inter", "Archivo Narrow", Arial, sans-serif',
    weight: 800,
    depth: 0.42,
    grain: 0.22,
    matte: true,
    size: 1.08,
    maxLines: 2,
    previewCycle: 6,
  },
  {
    id: 'panel',
    name: 'Panel Extrude',
    description: 'Editorial serif panels with a solid diagonal 3D extrusion for portrait title cards.',
    style: 'panel',
    plate: 'cinema-panel',
    fallback: ['#6e4928', '#b78a54', '#171311'],
    stack: '"Bodoni Moda", "Playfair Display", Georgia, serif',
    weight: 700,
    depth: 0.68,
    grain: 0.28,
    matte: false,
    size: 1.02,
    maxLines: 4,
    previewCycle: 6,
  },
  {
    id: 'summit',
    name: 'Summit Script',
    description: 'Outlined script and retro serif lettering over a vintage alpine valley archive plate.',
    style: 'summit',
    plate: 'cinema-summit',
    fallback: ['#81918a', '#c5bda0', '#26352d'],
    stack: '"Shrikhand", "Pacifico", "Playfair Display", Georgia, serif',
    weight: 400,
    depth: 0.62,
    grain: 0.56,
    matte: false,
    size: 1.08,
    maxLines: 3,
    previewCycle: 6,
  },
];

function cinemaControls(preset: CinemaPreset) {
  return [
    percentControl('depth', preset.style === 'panel' ? 'Extrude depth' : 'Depth & shadow', preset.depth),
    percentControl('grain', 'Film grain', preset.grain),
    percentControl('drift', 'Plate drift', 0.35),
    percentControl('reactivity', 'Audio reactivity', 0.6),
    percentControl('scale', 'Type scale', 1, 0.65, 1.35),
    selectControl('motion', 'Title motion', 'breathe', MOTION_OPTIONS),
    switchControl('matte', 'Cinema matte', preset.matte),
  ];
}

function entrance(frame: LyricFrame): number {
  if (frame.reduceMotion) return 1;
  return easeOutCubic(lineTime(frame) / 0.72);
}

function exitAlpha(frame: LyricFrame): number {
  if (frame.reduceMotion) return 1;
  return clamp((frame.line.endMs / 1000 - frame.time) / 0.28);
}

function drawCredits(frame: LyricFrame, preset: CinemaPreset, colour: string): void {
  const { ctx, width, height, typography } = frame;
  const small = Math.max(8, Math.min(width, height) * 0.018);
  const stack = '"Inter", ui-sans-serif, sans-serif';
  ctx.save();
  ctx.globalAlpha = 0.72;
  drawSmallText(ctx, 'KEFE  /  CINEMA', width * 0.5, height * 0.105, small, colour, {
    weight: 600,
    stack,
    tracking: small * 0.16,
    maxWidth: width * 0.7,
  });
  if (preset.style === 'a24' || preset.style === 'highway') {
    const left = frame.line.previousText || 'NORTHERN';
    const right = frame.line.nextText || 'OPEN SKIES';
    drawSmallText(ctx, left.toUpperCase(), width * 0.23, height * 0.72, small * 0.72, colour, {
      weight: 600,
      stack,
      tracking: small * 0.08,
      maxWidth: width * 0.32,
    });
    drawSmallText(ctx, right.toUpperCase(), width * 0.77, height * 0.72, small * 0.72, colour, {
      weight: 600,
      stack,
      tracking: small * 0.08,
      maxWidth: width * 0.32,
    });
    drawSmallText(ctx, 'A KEFE ORIGINAL SOUNDTRACK', width * 0.5, height * 0.86, small * 0.62, colour, {
      weight: 500,
      stack,
      tracking: small * 0.12,
      alpha: 0.7,
    });
  } else {
    drawSmallText(ctx, preset.style === 'gothic' ? 'A FILM IN THREE CHAPTERS' : 'MMXXVII  ·  KEFE ARCHIVE', width * 0.5, height * 0.86, small * 0.66, colour, {
      weight: 500,
      stack,
      tracking: small * 0.12,
      alpha: 0.72,
    });
  }
  ctx.restore();
  // Keep the shared typography colour meaningful in the metadata as well.
  if (typography.shadow) drawFrameBorder(ctx, width, height, colour, 0.04, 0.18);
}

function drawCracks(frame: LyricFrame, layout: ReferenceLayout, colour: string): void {
  const { ctx, width, height } = frame;
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(0.7, layout.sizePx * 0.012);
  ctx.globalAlpha = 0.42;
  for (let i = 0; i < 13; i += 1) {
    const x = width * (0.08 + ((i * 37) % 83) / 100);
    const y = height * (0.16 + ((i * 29) % 67) / 100);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + width * 0.035, y + height * 0.018);
    ctx.lineTo(x + width * 0.052, y - height * 0.012);
    ctx.lineTo(x + width * 0.09, y + height * 0.025);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCinemaType(frame: LyricFrame, preset: CinemaPreset, layout: ReferenceLayout, alpha: number): void {
  const { ctx, width, height, typography } = frame;
  const depth = readNumber(frame.config, 'depth', preset.depth);
  const colour = typography.color;
  const accent = typography.accentColor;
  const common = {
    fill: colour,
    alpha,
    stroke: accent,
    lineWidth: Math.max(1, layout.sizePx * 0.018),
    shadow: { colour: 'rgba(0,0,0,0.48)', blur: layout.sizePx * 0.16, y: layout.sizePx * 0.04 },
  };

  if (preset.style === 'gothic') {
    drawCredits(frame, preset, colour);
    drawReferenceLayout(frame, layout, {
      ...common,
      offsetY: (1 - alpha) * height * 0.035,
      scale: 1 + depth * 0.012,
      lineWidth: Math.max(1, layout.sizePx * 0.035),
    });
    drawSmallText(ctx, 'NORTH', width * 0.17, height * 0.64, layout.sizePx * 0.12, colour, { alpha: alpha * 0.7 });
    drawSmallText(ctx, 'COAST', width * 0.83, height * 0.64, layout.sizePx * 0.12, colour, { alpha: alpha * 0.7 });
  } else if (preset.style === 'cracked') {
    for (let layer = 5; layer >= 1; layer -= 1) {
      drawReferenceLayout(frame, layout, {
        ...common,
        fill: accent,
        stroke: accent,
        alpha: alpha * (0.08 + layer * 0.035),
        offsetX: layer * layout.sizePx * 0.025 * depth,
        offsetY: layer * layout.sizePx * 0.025 * depth,
      });
    }
    drawReferenceLayout(frame, layout, { ...common, lineWidth: layout.sizePx * 0.045 });
    drawCracks(frame, layout, accent);
    drawCredits(frame, preset, colour);
  } else if (preset.style === 'a24') {
    drawReferenceLayout(frame, layout, { ...common, stroke: undefined, lineWidth: 0, shadow: undefined });
    drawCredits(frame, preset, colour);
  } else if (preset.style === 'highway') {
    for (let layer = 8; layer >= 1; layer -= 1) {
      drawReferenceLayout(frame, layout, {
        ...common,
        fill: accent,
        stroke: accent,
        alpha: alpha * 0.16,
        offsetX: layer * layout.sizePx * 0.018 * depth,
        offsetY: layer * layout.sizePx * 0.018 * depth,
      });
    }
    drawReferenceLayout(frame, layout, { ...common, stroke: accent, lineWidth: layout.sizePx * 0.025 });
    drawCredits(frame, preset, colour);
  } else if (preset.style === 'panel') {
    const steps = Math.max(2, Math.round(depth * 18));
    for (let layer = steps; layer >= 1; layer -= 1) {
      drawReferenceLayout(frame, layout, {
        ...common,
        fill: accent,
        stroke: accent,
        alpha: alpha * 0.2,
        offsetX: layer * layout.sizePx * 0.035,
        offsetY: layer * layout.sizePx * 0.035,
        shadow: undefined,
      });
    }
    drawReferenceLayout(frame, layout, { ...common, lineWidth: layout.sizePx * 0.04 });
    drawCredits(frame, preset, colour);
  } else {
    const script = frame.line.previousText || 'KEFE';
    ctx.save();
    ctx.translate(width / 2, height * 0.29);
    ctx.rotate(-0.1);
    let scriptSize = layout.sizePx * 0.58;
    ctx.font = `400 ${scriptSize}px "Pacifico", "Yellowtail", "Playfair Display", cursive`;
    const scriptWidth = ctx.measureText(script).width;
    if (scriptWidth > width * 0.82 && scriptWidth > 0) {
      scriptSize *= (width * 0.82) / scriptWidth;
      ctx.font = `400 ${scriptSize}px "Pacifico", "Yellowtail", "Playfair Display", cursive`;
    }
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = accent;
    ctx.lineWidth = layout.sizePx * 0.045;
    ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(script, 0, 0);
    ctx.fillStyle = colour;
    ctx.fillText(script, 0, 0);
    ctx.restore();
    drawReferenceLayout(frame, layout, { ...common, offsetY: layout.sizePx * 0.12 });
    drawCredits(frame, preset, colour);
  }
}

function drawCinema(frame: LyricFrame, preset: CinemaPreset): void {
  const { ctx, width, height } = frame;
  const time = motionTime(frame);
  const drift = readNumber(frame.config, 'drift', 0.35);
  const reactivity = readNumber(frame.config, 'reactivity', 0.6);
  const pulse = (frame.audio.bass * 0.7 + frame.audio.beat * 0.3) * reactivity;
  const zoom = 1 + drift * 0.045 + Math.sin(time * 0.35) * drift * 0.018 + pulse * 0.025;
  const offsetX = Math.sin(time * 0.22) * drift * width * 0.012;
  const offsetY = Math.cos(time * 0.19) * drift * height * 0.01;
  paintPlate(frame, preset.plate, preset.fallback, { zoom, offsetX, offsetY, time });
  drawVignette(ctx, width, height, preset.style === 'summit' ? 0.28 : 0.42);

  const layout = layoutReferenceText(frame, {
    maxWidthFraction: preset.style === 'panel' ? 0.78 : 0.84,
    maxLines: preset.maxLines,
    sizeMultiplier: preset.size,
    stack: preset.stack,
    weight: preset.weight,
    anchor: height * (preset.style === 'panel' ? 0.48 : 0.5),
    preserveLines: preset.style === 'panel',
  });
  const alpha = entrance(frame) * exitAlpha(frame);
  if (layout.lines.length && alpha > 0.001) {
    const motion = frame.reduceMotion ? 'still' : readString(frame.config, 'motion', 'breathe');
    let offsetY = 0;
    let scale = 1;
    if (motion === 'breathe') scale = 1 + Math.sin(time * 1.1) * 0.012 + pulse * 0.025;
    if (motion === 'drift') offsetY = Math.sin(time * 0.7) * height * 0.012;
    if (motion === 'reveal') offsetY = (1 - easeOutCubic(lineTime(frame) / 1.1)) * height * 0.045;
    if (motion === 'pulse') scale = 1 + pulse * 0.07;
    ctx.save();
    ctx.translate(width / 2, height / 2 + offsetY);
    ctx.scale(scale, scale);
    ctx.translate(-width / 2, -height / 2);
    drawCinemaType(frame, preset, layout, alpha);
    ctx.restore();
  }

  drawGrain(ctx, width, height, readNumber(frame.config, 'grain', preset.grain), time, preset.id.length * 31, frame.reduceMotion);
  if (readBoolean(frame.config, 'matte', preset.matte)) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.88)';
    ctx.fillRect(0, 0, width, height * 0.045);
    ctx.fillRect(0, height * 0.955, width, height * 0.045);
    ctx.restore();
  }
  drawFrameBorder(ctx, width, height, '#f5f2dc', 0.025, 0.12);
}

function makeCinemaRenderer(preset: CinemaPreset): LyricRenderer {
  const controls = cinemaControls(preset);
  return {
    kind: 'lyric',
    id: preset.id,
    name: preset.name,
    description: preset.description,
    category: 'Editorial',
    controls,
    defaultConfig: configFromControls(controls),
    previewCycle: preset.previewCycle ?? 6,
    wordSync: true,
    fontStack: preset.stack,
    draw(frame) {
      drawCinema(frame, preset);
    },
  };
}

export const CINEMA_EFFECTS: LyricRenderer[] = PRESETS.map(makeCinemaRenderer);
