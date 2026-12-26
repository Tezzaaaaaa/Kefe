/**
 * Moji Dance — elastic, dimensional typography driven by the real audio analyser.
 * Original Kefe renderer; no iframe, external runtime, or copied Moji assets.
 */
import type { VisualiserRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { withAlpha } from '@/engine/text';
import { drawMojiWebGL, splitMojiGlyphs } from './mojiGL';

export const MOJI_VISUALISER: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'moji-dance',
  name: 'Moji Dance',
  description: 'Elastic 3D typography that bounces, squashes and ripples with the music.',
  category: 'Typography',
  controls: [
    { key: 'word', label: 'Text', type: 'text', default: 'MOJI' },
    { key: 'baseColor', label: 'Face', type: 'color', default: '#f7f3ee' },
    { key: 'accentColor', label: 'Extrusion', type: 'color', default: '#e5484d' },
    { key: 'depth', label: 'Depth', type: 'slider', min: 2, max: 18, step: 1, default: 10, format: (v: number) => `${Math.round(v)}px` },
    { key: 'bounce', label: 'Bounce', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'wobble', label: 'Wobble', type: 'slider', min: 0, max: 1.5, step: 0.05, default: 0.7, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'spacing', label: 'Spacing', type: 'slider', min: 0.75, max: 1.4, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'tilt', label: '3D Motion', type: 'slider', min: 0, max: 0.65, step: 0.01, default: 0.18, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'camera', label: 'Camera', type: 'slider', min: 0.7, max: 1.3, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    word: 'MOJI',
    baseColor: '#f7f3ee',
    accentColor: '#e5484d',
    depth: 10,
    bounce: 1,
    wobble: 0.7,
    spacing: 1,
    glow: 0.35,
    tilt: 0.18,
    camera: 1,
  },
  draw(frame) {
    if (drawMojiWebGL(frame)) return;
    const { ctx, width, height, audio, time, reduceMotion } = frame;
    const rawText = readString(frame.config, 'word', 'MOJI').trim().slice(0, 16);
    const text = rawText || 'MOJI';
    const face = readString(frame.config, 'baseColor', '#f7f3ee');
    const side = readString(frame.config, 'accentColor', '#e5484d');
    const depth = Math.max(1, Math.round(readNumber(frame.config, 'depth', 10) * Math.min(1.5, width / 1200)));
    const bounce = readNumber(frame.config, 'bounce', 1);
    const wobble = readNumber(frame.config, 'wobble', 0.7);
    const spacing = readNumber(frame.config, 'spacing', 1);
    const glow = readNumber(frame.config, 'glow', 0.35);
    const clock = reduceMotion ? 0 : time;
    const min = Math.min(width, height);
    const fontSize = Math.min(height * 0.42, width * 0.145, 300);
    const font = `900 ${fontSize}px ${frame.fontStack || 'sans-serif'}`;
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = font;
    const glyphs = splitMojiGlyphs(text);
    const widths = glyphs.map((char) => {
      const measured = ctx.measureText(char).width;
      return (Number.isFinite(measured) && measured > 0 ? measured : fontSize * 0.62) * spacing;
    });
    const totalWidth = widths.reduce((sum, value) => sum + value, 0);
    const maxWidth = width * 0.88;
    const fit = totalWidth > maxWidth ? maxWidth / totalWidth : 1;
    const scaledSize = fontSize * fit;
    ctx.font = `900 ${scaledSize}px ${frame.fontStack || 'sans-serif'}`;
    const fittedWidths = widths.map((value) => value * fit);
    let cursor = (width - fittedWidths.reduce((sum, value) => sum + value, 0)) / 2;
    const centreY = height * 0.5;
    const energy = Math.min(1, audio.level * 0.55 + audio.bass * 0.45);
    const pulse = audio.beat * bounce;
    const gradient = ctx.createLinearGradient(0, centreY - scaledSize * 0.55, 0, centreY + scaledSize * 0.5);
    gradient.addColorStop(0, face);
    gradient.addColorStop(0.58, face);
    gradient.addColorStop(1, withAlpha(side, 0.96));
    ctx.globalCompositeOperation = 'source-over';

    glyphs.forEach((char, index) => {
      const charWidth = fittedWidths[index] ?? scaledSize * 0.6;
      const centreX = cursor + charWidth / 2;
      const band = audio.spectrum.length ? (audio.spectrum[index % audio.spectrum.length] ?? 0) : 0;
      const phase = clock * (2.2 + index * 0.035) + index * 0.92;
      const lift = reduceMotion ? 0 : Math.sin(phase) * wobble * min * 0.025 * (0.25 + energy) * bounce;
      const kick = pulse * min * 0.035 * (index % 2 === 0 ? 1 : 0.72);
      const squash = 1 - Math.min(0.13, (audio.bass * bounce + pulse * 0.45) * 0.12);
      const stretch = 1 + Math.min(0.18, (band * wobble + pulse * 0.55) * 0.12);
      const tilt = reduceMotion ? 0 : Math.sin(phase * 0.72) * wobble * 0.075;
      const y = centreY - lift - kick;

      ctx.save();
      ctx.translate(centreX, y);
      ctx.rotate(tilt);
      ctx.scale(stretch, squash);
      ctx.translate(-charWidth / 2, 0);

      // Layered side faces create a convincing extruded 3D edge.
      for (let step = depth; step >= 1; step -= 1) {
        ctx.fillStyle = withAlpha(side, 0.96 - (step / depth) * 0.2);
        ctx.fillText(char, step * 0.72, step * 0.72);
      }

      // Soft coloured shadow and glossy front face.
      ctx.shadowColor = withAlpha(side, glow * (0.55 + energy * 0.35));
      ctx.shadowBlur = min * 0.035 * glow;
      ctx.fillStyle = gradient;
      ctx.fillText(char, 0, 0);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = withAlpha('#ffffff', 0.52);
      ctx.lineWidth = Math.max(1, scaledSize * 0.006);
      ctx.strokeText(char, 0, 0);
      ctx.restore();
      cursor += charWidth;
    });

    // A restrained beat halo anchors the letters without obscuring the stage.
    if (audio.beat > 0.04 && !reduceMotion) {
      const radius = min * (0.12 + audio.beat * 0.11);
      const halo = ctx.createRadialGradient(width / 2, centreY, 0, width / 2, centreY, radius);
      halo.addColorStop(0, withAlpha(side, audio.beat * 0.11));
      halo.addColorStop(1, withAlpha(side, 0));
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  },
};
