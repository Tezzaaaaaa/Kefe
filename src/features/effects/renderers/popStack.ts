/**
 * Pop Stack — kinetic, offset-extrusion comic lettering.
 * A continuous four-beat wave rearranges each glyph while the coloured
 * registration layers stay locked behind the white, ink-outlined face.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { readNumber, readBoolean } from '@/engine/contracts';
import { hairlineFrame, radialPool, shadeHex } from '../premiumFinish';

const PALETTE = ['#2110E8', '#F323A4', '#F20D2E', '#39D9F1'] as const;
const INK = '#08090D';
const PAPER = '#FFFFFF';
const STAGE = '#0848F7';

export const POP_STACK_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'pop-stack',
  name: 'Pop Stack',
  description: 'Oversized comic-book lettering with shifting wave choreography and vivid offset colour extrusion.',
  category: 'Typography',
  fontStack: '"Arial Black", Impact, Haettenschweiler, sans-serif',
  previewCycle: 2.8,
  controls: [
    { key: 'motion', label: 'Motion', type: 'slider', min: 0, max: 1.5, step: 0.05, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'depth', label: 'Colour depth', type: 'slider', min: 2, max: 8, step: 1, default: 5, format: (v: number) => `${Math.round(v)} layers` },
    { key: 'wave', label: 'Wave spacing', type: 'slider', min: 0.45, max: 1.8, step: 0.05, default: 1 },
    { key: 'blueStage', label: 'Blue stage', type: 'switch', default: true, hint: 'Use the saturated electric-blue reference background.' },
  ],
  defaultConfig: { motion: 1, depth: 5, wave: 1, blueStage: true },
  draw(frame) {
    const { ctx, width, height, line, time, audio, reduceMotion } = frame;
    if (line.upcoming || !line.text.trim()) return;

    const motion = reduceMotion ? 0 : readNumber(frame.config, 'motion', 1);
    const depth = Math.max(2, Math.min(8, Math.round(readNumber(frame.config, 'depth', 5))));
    const wave = readNumber(frame.config, 'wave', 1);
    const blueStage = readBoolean(frame.config, 'blueStage', true);
    const elapsed = Math.max(0, time - line.startMs / 1000);
    const phase = elapsed * 2.15 * motion;
    const pulse = 1 + audio.beat * 0.025 * motion + audio.bass * 0.012 * motion;

    ctx.save();
    if (blueStage) {
      // Pooled electric-blue stage with halftone dot fields fading out of the
      // far corners, like a printed comic cover.
      radialPool(ctx, width, height, [[0, '#2b74ff'], [0.55, STAGE], [1, '#042b9e']], 0.5, 0.42, 0.85);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      const dotStep = Math.max(10, width * 0.022);
      for (let gy = dotStep; gy < height; gy += dotStep) {
        for (let gx = dotStep; gx < width; gx += dotStep) {
          const corner = Math.min(gx / (width * 0.24), gy / (height * 0.34), (width - gx) / (width * 0.24), (height - gy) / (height * 0.34));
          if (corner <= 0 || corner >= 1) continue;
          ctx.globalAlpha = corner * 0.1;
          ctx.beginPath();
          ctx.arc(gx, gy, dotStep * 0.16 * corner + 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    const text = line.text.toLocaleUpperCase();
    const size = Math.min(height * 0.19, width * 0.19);
    ctx.font = `italic 900 ${size}px "Arial Black", Impact, Haettenschweiler, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    // Split into grapheme-safe glyphs and scale the whole word to the stage.
    const glyphs = Array.from(text);
    const advances = glyphs.map((glyph) => ctx.measureText(glyph).width);
    const spacing = size * 0.035;
    const naturalWidth = advances.reduce((sum, value) => sum + value, 0) + spacing * Math.max(0, glyphs.length - 1);
    const fit = Math.min(1, width * 0.78 / Math.max(1, naturalWidth));
    const scale = fit * pulse;
    const fittedSize = size * scale;
    ctx.font = `italic 900 ${fittedSize}px "Arial Black", Impact, Haettenschweiler, sans-serif`;
    const fittedAdvances = glyphs.map((glyph) => ctx.measureText(glyph).width);
    const fittedSpacing = spacing * scale;
    const totalWidth = fittedAdvances.reduce((sum, value) => sum + value, 0) + fittedSpacing * Math.max(0, glyphs.length - 1);
    let cursor = width / 2 - totalWidth / 2;
    const baseY = height * 0.5;
    const amplitude = fittedSize * 0.76 * wave;

    glyphs.forEach((glyph, index) => {
      const advance = fittedAdvances[index] ?? fittedSize * 0.6;
      const x = cursor + advance / 2;
      const stagger = index * 1.18;
      const y = baseY + (reduceMotion ? 0 : Math.sin(phase - stagger) * amplitude);
      const tilt = reduceMotion ? 0 : Math.sin(phase - stagger + 0.5) * 5.5 * motion;
      const extrusion = Math.max(2, fittedSize * 0.045);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((tilt * Math.PI) / 180);

      // Hard-edged offset plates: purple, magenta, red, then cyan.
      for (let layer = depth; layer >= 1; layer -= 1) {
        const offset = extrusion * layer;
        const colourIndex = Math.min(PALETTE.length - 1, Math.floor(((depth - layer) / Math.max(1, depth - 1)) * PALETTE.length));
        ctx.lineWidth = Math.max(2, fittedSize * 0.035);
        ctx.strokeStyle = INK;
        const plateColour = PALETTE[colourIndex]!;
        const plate = ctx.createLinearGradient(0, -fittedSize * 0.62, 0, fittedSize * 0.5);
        plate.addColorStop(0, shadeHex(plateColour, 0.16));
        plate.addColorStop(0.55, plateColour);
        plate.addColorStop(1, shadeHex(plateColour, -0.13));
        ctx.fillStyle = plate;
        ctx.strokeText(glyph, offset * 0.18, offset);
        ctx.fillText(glyph, offset * 0.18, offset);
      }

      // White face with a thick black comic-ink contour, lit from above.
      ctx.lineWidth = Math.max(3, fittedSize * 0.055);
      ctx.strokeStyle = INK;
      ctx.strokeText(glyph, 0, 0);
      const face = ctx.createLinearGradient(0, -fittedSize * 0.62, 0, fittedSize * 0.5);
      face.addColorStop(0, '#ffffff');
      face.addColorStop(0.55, PAPER);
      face.addColorStop(1, '#cfdefc');
      ctx.fillStyle = face;
      ctx.fillText(glyph, 0, 0);
      ctx.restore();

      cursor += advance + fittedSpacing;
    });

    if (blueStage) hairlineFrame(ctx, width, height, 'rgba(255,255,255,0.28)');
    ctx.restore();
  },
};
