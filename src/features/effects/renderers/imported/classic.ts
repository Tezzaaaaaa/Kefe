/** Classic group — the four original studio experiments. */
import type { LyricRenderer } from '@/engine/contracts';
import {
  charUnits,
  clamp,
  drawLine,
  easeOutBack,
  easeOutCubic,
  hash,
  lineBaseline,
  grain,
  makeEffect,
  scanlines,
  setFont,
  vignette,
} from './runtime';
import { radialPool } from '../../premiumFinish';

const MONO = '"Space Mono", ui-monospace, monospace';






/* --------------------------------------------------------------- wrap slide */

const wrapSlide: LyricRenderer = makeEffect({
  id: 'wrap-slide',
  name: 'Wrap Slide',
  category: 'Typography',
  description: 'Per-letter vertical wrap and slide: characters roll through a slot mask with tiny glitch steps.',
  font: MONO,
  weight: 700,
  casing: 'upper',
  size: 0.12,
  maxWidth: 0.84,
  lineHeight: 1.18,
  tracking: 0.08,
  duration: 2.6,
  draw(scene) {
    const { ctx } = scene;
    radialPool(ctx, scene.width, scene.height, [[0, '#10141c'], [0.55, '#05070a'], [1, '#000000']], 0.5, 0.46, 0.8);
    const chars = charUnits(scene);
    const step = 0.06;
    const slot = scene.sizePx * 1.1;
    chars.forEach((char) => {
      if (char.text === ' ') return;
      const local = clamp((scene.t - char.index * step) / 0.9);
      const ease = easeOutCubic(local);
      const glitch = Math.sin((scene.t + char.index) * 32) * (1 - ease) * scene.sizePx * 0.08;
      ctx.save();
      ctx.beginPath();
      ctx.rect(char.x - char.width, char.y - scene.sizePx * 0.92, char.width * 2, scene.sizePx * 1.08);
      ctx.clip();
      if (local < 0.98) {
        // Faint slot rails the character rolls between.
        ctx.save();
        ctx.globalAlpha = (1 - ease) * 0.35;
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(char.x - char.width, char.y - scene.sizePx * 0.92);
        ctx.lineTo(char.x - char.width, char.y + scene.sizePx * 0.16);
        ctx.moveTo(char.x + char.width, char.y - scene.sizePx * 0.92);
        ctx.lineTo(char.x + char.width, char.y + scene.sizePx * 0.16);
        ctx.stroke();
        ctx.restore();
      }
      ctx.translate(glitch, 0);
      setFont(scene);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const offset = (1 - ease) * slot;
      const previous = String.fromCharCode(char.text.charCodeAt(0) - 1);
      ctx.globalAlpha *= 0.35 * (1 - ease);
      ctx.fillStyle = '#7de6ff';
      ctx.fillText(previous, char.x, char.y - slot + offset);
      ctx.globalAlpha = Math.min(1, local * 2.2);
      const ink = ctx.createLinearGradient(0, char.y - scene.sizePx * 0.95, 0, char.y + scene.sizePx * 0.3);
      ink.addColorStop(0, '#ffffff');
      ink.addColorStop(0.6, '#d7e3ef');
      ink.addColorStop(1, '#8fa5ba');
      ctx.fillStyle = ink;
      ctx.fillText(char.text, char.x, char.y + offset);
      ctx.globalAlpha = 0.25 * (1 - ease);
      ctx.fillStyle = '#ff7ae0';
      ctx.fillText(String.fromCharCode(char.text.charCodeAt(0) + 1), char.x, char.y + slot + offset);
      ctx.restore();
    });
    grain(scene, 800, 0.035);
    vignette(scene);
  },
});

/* --------------------------------------------------------------- let's boil */

const letsBoil: LyricRenderer = makeEffect({
  id: 'lets-boil',
  name: "Let's Boil",
  category: 'Typography',
  description: 'Red rubber-hose lettering that boils with a hand-drawn wobble on a black plate.',
  font: '"Titan One", "Bungee", "Arial Rounded MT Bold", sans-serif',
  weight: 400,
  casing: 'upper',
  size: 0.19,
  maxWidth: 0.8,
  lineHeight: 1.1,
  duration: 4.2,
  draw(scene) {
    const { ctx, width } = scene;
    radialPool(ctx, scene.width, scene.height, [[0, '#20070a'], [0.55, '#0d0305'], [1, '#000000']], 0.5, 0.46, 0.8);
    const pop = easeOutBack(clamp(scene.t / 0.3), 1.6);
    ctx.save();
    ctx.translate(width / 2, scene.anchor);
    ctx.scale(0.6 + pop * 0.4, 0.6 + pop * 0.4);
    ctx.translate(-width / 2, -scene.anchor);

    const tick = Math.floor(scene.t * 10);
    scene.lines.forEach((line, index) => {
      const y = lineBaseline(scene, index);
      // Boiling outline layers.
      for (let layer = 3; layer >= 1; layer -= 1) {
        const wobbleX = (hash(tick * 7 + layer + index) - 0.5) * scene.sizePx * 0.07;
        const wobbleY = (hash(tick * 11 + layer) - 0.5) * scene.sizePx * 0.06;
        drawLine(scene, line, width / 2 + wobbleX, y + wobbleY, {
          fill: layer === 1 ? '#FF545B' : 'rgba(0,0,0,0)',
          stroke: `rgba(255,84,91,${0.3 + layer * 0.2})`,
          lineWidth: scene.sizePx * 0.03 * layer,
        });
      }
      const ink = ctx.createLinearGradient(0, y - scene.sizePx * 0.85, 0, y + scene.sizePx * 0.4);
      ink.addColorStop(0, '#ff848c');
      ink.addColorStop(0.45, '#FF545B');
      ink.addColorStop(1, '#e02b36');
      drawLine(scene, line, width / 2, y, {
        fill: ink,
        stroke: '#120304',
        lineWidth: scene.sizePx * 0.05,
        shadow: { colour: 'rgba(255,84,91,0.35)', blur: scene.sizePx * 0.15 },
      });
      drawLine(scene, line, width / 2, y - scene.sizePx * 0.015, {
        fill: 'rgba(255,255,255,0.18)',
        alpha: 0.45,
      });
    });
    ctx.restore();
    scanlines(scene, 4, 0.08);
    grain(scene, 1100, 0.045);
    vignette(scene);
  },
});

export const CLASSIC_EFFECTS: LyricRenderer[] = [
  wrapSlide,
  letsBoil,
];
