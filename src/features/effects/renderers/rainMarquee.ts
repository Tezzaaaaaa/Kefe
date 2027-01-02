/** Rain Marquee — mixed vintage display lettering over a rain-streaked plate. */
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber, readString } from '@/engine/contracts';
import { fontSpec } from '@/engine/text';
import {
  clamp,
  drawGrain,
  drawSmallText,
  drawVignette,
  hash,
  layoutReferenceText,
  lineTime,
  motionTime,
  paintPlate,
  rgba,
  percentControl,
  selectControl,
  switchControl,
} from './referenceSuiteShared';

interface RainPalette {
  id: string;
  label: string;
  cream: string;
  script: string;
  fill: string;
  fillAlt: string;
  shadow: string;
  bulb: string;
  glow: string;
  tint: string;
  vignette: string;
}

const PALETTES: RainPalette[] = [
  { id: 'crimson', label: 'Crimson Rain', cream: '#f6ebd1', script: '#f8eed6', fill: '#7d120f', fillAlt: '#3b1716', shadow: '#240606', bulb: '#fff8e7', glow: '#fff0c8', tint: 'rgba(180,32,18,0.04)', vignette: 'rgba(16,4,4,0.36)' },
  { id: 'midnight', label: 'Midnight Noir', cream: '#eef2f6', script: '#dbe6f2', fill: '#12233d', fillAlt: '#1c2430', shadow: '#070b14', bulb: '#ffffff', glow: '#badcff', tint: 'rgba(16,36,78,0.42)', vignette: 'rgba(5,10,20,0.48)' },
  { id: 'amber', label: 'Amber Marquee', cream: '#fdf1d4', script: '#fbe6b8', fill: '#612c09', fillAlt: '#362010', shadow: '#1b0b04', bulb: '#fff6dc', glow: '#ffce76', tint: 'rgba(150,82,14,0.16)', vignette: 'rgba(24,12,4,0.40)' },
  { id: 'sage', label: 'Sage Bistro', cream: '#f3f0e0', script: '#ebe7d1', fill: '#1d3a2f', fillAlt: '#222e2a', shadow: '#0b1713', bulb: '#f7f5e8', glow: '#d8eed6', tint: 'rgba(24,62,46,0.36)', vignette: 'rgba(8,18,14,0.42)' },
];

const HERO_FONT = '"Bitter", "Chunk Five", Rockwell, Georgia, serif';
const SCRIPT_FONT = '"Spectral", "Playfair Display", Georgia, serif';

function drawRain(frame: LyricFrame, palette: RainPalette, front: boolean, time: number): void {
  const { ctx, width, height } = frame;
  const density = Math.round(readNumber(frame.config, 'rainDensity', 42));
  const speed = readNumber(frame.config, 'rainSpeed', 1);
  const react = readNumber(frame.config, 'audioReact', 0.65);
  const count = frame.reduceMotion ? Math.min(density, 18) : density;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i += 1) {
    if ((hash(i * 43 + 3) > 0.5) !== front) continue;
    const x = hash(i * 61 + 7) * width + Math.sin(time * 0.2 + i) * width * 0.006;
    const length = height * (0.025 + hash(i * 71) * 0.055);
    const cycle = height * 1.25;
    const y = ((hash(i * 79 + 2) * cycle + time * height * (0.14 + hash(i * 83) * 0.2) * speed) % cycle) - height * 0.12;
    const alpha = clamp(0.18 + hash(i * 89) * 0.38 + frame.audio.level * react * 0.3);
    const gradient = ctx.createLinearGradient(x, y, x, y + length);
    gradient.addColorStop(0, rgba(palette.cream, 0));
    gradient.addColorStop(0.35, rgba(palette.cream, alpha * 0.65));
    gradient.addColorStop(1, rgba(palette.cream, alpha));
    ctx.strokeStyle = gradient;
    ctx.lineWidth = Math.max(0.55, width * (0.0007 + hash(i * 97) * 0.0014));
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - width * 0.002, y + length);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBulbs(ctx: CanvasRenderingContext2D, charWidth: number, fontSize: number, palette: RainPalette, pulse: number, seed: number, time: number): void {
  const radius = Math.max(1.5, fontSize * 0.023);
  const points: Array<[number, number]> = [
    [-charWidth * 0.18, -fontSize * 0.22],
    [0, -fontSize * 0.26],
    [charWidth * 0.18, -fontSize * 0.2],
    [-charWidth * 0.16, 0],
    [charWidth * 0.14, fontSize * 0.04],
    [-charWidth * 0.12, fontSize * 0.22],
    [charWidth * 0.12, fontSize * 0.24],
  ];
  ctx.save();
  ctx.fillStyle = palette.bulb;
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = Math.max(3, fontSize * 0.08) * (0.65 + pulse * 0.35);
  points.forEach(([x, y], index) => {
    const twinkle = frameTwinkle(time, seed, index);
    ctx.globalAlpha = clamp(0.5 + twinkle * 0.5 + pulse * 0.25);
    ctx.beginPath();
    ctx.arc(x, y, radius * (0.85 + twinkle * 0.2), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function frameTwinkle(time: number, seed: number, index: number): number {
  return (Math.sin(time * 2 + seed * 1.3 + index * 1.7) * 0.5 + 0.5) * 0.65 + 0.25;
}

function drawHero(frame: LyricFrame, text: string, centerX: number, centerY: number, maxWidth: number, size: number, palette: RainPalette, variant: number): void {
  const { ctx } = frame;
  const extrusion = readNumber(frame.config, 'extrusion', 1);
  const pulse = frame.audio.bass * readNumber(frame.config, 'audioReact', 0.65) * (frame.reduceMotion ? 0.2 : 1);
  const time = motionTime(frame);
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate((variant % 2 ? 1 : -1) * 0.018);
  ctx.scale(1 + pulse * 0.032, 1 + pulse * 0.032);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = fontSpec(size, 900, HERO_FONT);
  const chars = Array.from(text.toUpperCase());
  const tracking = size * 0.03;
  const widths = chars.map((char) => ctx.measureText(char).width);
  const totalWidth = widths.reduce((sum, width) => sum + width, 0) + tracking * Math.max(0, chars.length - 1);
  const fit = totalWidth > maxWidth ? maxWidth / totalWidth : 1;
  ctx.scale(fit, fit);
  ctx.font = fontSpec(size, 900, HERO_FONT);
  let cursor = -(widths.reduce((sum, width) => sum + width, 0) + tracking * Math.max(0, chars.length - 1)) / 2;

  chars.forEach((char, index) => {
    const charWidth = widths[index] ?? 0;
    const x = cursor + charWidth / 2;
    cursor += charWidth + tracking;
    if (char === ' ') return;
    ctx.save();
    ctx.translate(x, 0);
    ctx.rotate((index % 2 ? 1 : -1) * (variant % 2 === 0 ? 0.022 : 0.055));
    const microY = (index % 3 === 1 ? -1 : 1) * size * 0.012 * (1 + pulse * 2);
    ctx.translate(0, microY);

    // Dimensional hard extrusion, followed by the enamel face and cream rim.
    for (let layer = Math.max(1, Math.round(8 * extrusion)); layer >= 1; layer -= 1) {
      const offset = layer * size * 0.0085 * extrusion;
      ctx.fillStyle = layer % 2 ? palette.fillAlt : palette.shadow;
      ctx.fillText(char, offset * 0.65, offset);
    }
    ctx.fillStyle = variant % 3 === 2 ? palette.fillAlt : palette.fill;
    ctx.fillText(char, 0, 0);
    ctx.strokeStyle = 'rgba(246,235,209,0.35)';
    ctx.lineWidth = Math.max(1, size * 0.016);
    ctx.strokeText(char, 0, 0);

    if (readBoolean(frame.config, 'marqueeDots', true)) {
      drawBulbs(ctx, charWidth, size, palette, pulse, index, time);
    } else if (variant % 3 === 2) {
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = palette.cream;
      ctx.lineWidth = Math.max(1.1, size * 0.02);
      ctx.beginPath();
      ctx.moveTo(-charWidth * 0.2, -size * 0.28);
      ctx.lineTo(-charWidth * 0.12, -size * 0.14);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  });
  ctx.restore();
}

function drawRainMarquee(frame: LyricFrame): void {
  const { ctx, width, height } = frame;
  const palette = PALETTES.find((entry) => entry.id === readString(frame.config, 'palette', 'crimson')) ?? PALETTES[0]!;
  const time = motionTime(frame);
  const pulse = frame.audio.bass * readNumber(frame.config, 'audioReact', 0.65);
  paintPlate(frame, 'rain-plate', ['#68100d', '#b62614', '#2a2b2f'], {
    zoom: 1.04,
    time,
    filter: palette.id === 'midnight' ? 'saturate(0.18) hue-rotate(195deg) brightness(0.84)' : palette.id === 'sage' ? 'saturate(0.28) hue-rotate(120deg) brightness(0.88)' : 'none',
  });
  ctx.fillStyle = palette.tint;
  ctx.fillRect(0, 0, width, height);
  if (pulse > 0.01) {
    const glow = ctx.createRadialGradient(width * 0.45, height * 0.48, width * 0.05, width * 0.45, height * 0.48, width * 0.58);
    glow.addColorStop(0, `rgba(255,224,178,${pulse * 0.14})`);
    glow.addColorStop(1, 'rgba(255,224,178,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }
  drawRain(frame, palette, false, time);

  const layout = layoutReferenceText(frame, {
    maxWidthFraction: 0.8,
    maxLines: 5,
    sizeMultiplier: 1.18,
    stack: HERO_FONT,
    weight: 900,
    anchor: height * 0.51,
    lineHeight: 1.12,
    preserveLines: true,
  });
  const enter = frame.reduceMotion ? 1 : clamp(lineTime(frame) / 0.55);
  if (layout.lines.length) {
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.translate(0, (1 - enter) * height * 0.045);
    layout.lines.forEach((text, index) => {
      const y = layout.anchor + (index - (layout.lines.length - 1) / 2) * layout.lineHeightPx;
      // Short words become bold marquee heroes; longer phrases alternate with
      // a script row, closely following the supplied mixed-type engine.
      if (text.length <= 12 && text.trim().split(/\s+/).length <= 3) {
        drawHero(frame, text, width * 0.485, y, width * 0.8, layout.sizePx, palette, index);
      } else {
        ctx.save();
        ctx.translate(width * 0.485, y);
        ctx.rotate(index % 2 ? 0.014 : -0.018);
        let size = layout.sizePx * 0.52;
        ctx.font = `italic 600 ${size}px ${SCRIPT_FONT}`;
        const measured = ctx.measureText(text).width;
        if (measured > width * 0.72) {
          size *= (width * 0.72) / measured;
          ctx.font = `italic 600 ${size}px ${SCRIPT_FONT}`;
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(18,4,4,0.45)';
        ctx.fillText(text, size * 0.05, size * 0.06);
        ctx.fillStyle = palette.script;
        ctx.shadowColor = 'rgba(24,4,4,0.45)';
        ctx.shadowBlur = size * 0.12;
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
    });
    ctx.restore();
  }
  drawRain(frame, palette, true, time);
  drawSmallText(ctx, 'RAIN  /  KEFE MARQUEE', width * 0.5, height * 0.94, Math.max(8, height * 0.014), palette.cream, {
    weight: 700,
    stack: HERO_FONT,
    tracking: height * 0.002,
    alpha: 0.62,
  });
  drawGrain(ctx, width, height, readNumber(frame.config, 'filmGrain', 0.22), time, 47, frame.reduceMotion);
  drawVignette(ctx, width, height, 0.34);
  ctx.save();
  ctx.fillStyle = palette.vignette;
  ctx.globalAlpha = 0.12;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

const controls: ControlDefinition[] = [
  selectControl('palette', 'Marquee palette', 'crimson', PALETTES.map((palette) => ({ value: palette.id, label: palette.label }))),
  percentControl('extrusion', '3D extrusion', 1, 0, 1.8),
  percentControl('audioReact', 'Audio reactivity', 0.65),
  {
    key: 'rainDensity', label: 'Rain density', type: 'slider', min: 0, max: 120, step: 1, default: 42,
    format: (value: number) => `${Math.round(value)} drops`,
  },
  {
    key: 'rainSpeed', label: 'Rain speed', type: 'slider', min: 0.1, max: 2.5, step: 0.05, default: 1,
    format: (value: number) => `${value.toFixed(2)}×`,
  },
  percentControl('filmGrain', 'Film grain', 0.22),
  percentControl('scale', 'Type scale', 1, 0.65, 1.35),
  switchControl('marqueeDots', 'Letter bulbs', true),
];

export const RAIN_MARQUEE_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'rain',
  name: 'Rain Marquee',
  description: 'Mixed slab and script typography with dimensional marquee bulbs over falling rain.',
  category: 'Editorial',
  controls,
  defaultConfig: configFromControls(controls),
  previewCycle: 5,
  wordSync: true,
  fontStack: HERO_FONT,
  draw: drawRainMarquee,
};
