/** Classic group — the four original studio experiments. */
import type { LyricRenderer } from '@/engine/contracts';
import {
  charUnits,
  clamp,
  cubicBezier,
  drawLine,
  easeOutBack,
  easeOutCubic,
  hash,
  lineBaseline,
  makeEffect,
  scanlines,
  setFont,
  stage,
  vignette,
  type Scene,
} from './runtime';

const SANS = '"Inter", ui-sans-serif, system-ui, sans-serif';
const MONO = '"Space Mono", ui-monospace, monospace';
const DISPLAY = '"Jost", "Avenir Next", "Helvetica Neue", Arial, sans-serif';

function paperNoise(scene: Scene, alpha = 0.05): void {
  const { ctx, width, height } = scene;
  ctx.save();
  for (let i = 0; i < 2400; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${alpha * hash(i * 5)})`;
    ctx.fillRect(hash(i * 7) * width, hash(i * 11) * height, 1, 1);
  }
  ctx.restore();
}

/* ----------------------------------------------------------- distressed ink */

const distressedInk: LyricRenderer = makeEffect({
  id: 'distressed-ink',
  name: 'Distressed Ink',
  category: 'Textures & Materials',
  description: 'Heavy ink lettering bleeding in from the left through blur, contrast and a soft feather mask.',
  font: SANS,
  weight: 800,
  casing: 'none',
  size: 0.12,
  maxWidth: 0.84,
  lineHeight: 1.12,
  tracking: -0.03,
  duration: 2.4,
  draw(scene) {
    stage(scene, '#0a0a0c');
    paperNoise(scene, 0.04);
    const { ctx, width } = scene;
    scene.lines.forEach((line, lineIndex) => {
      const progress = cubicBezier(0.4, 0, 0.2, 1)(clamp((scene.t - lineIndex * 0.16) / 1.5));
      const y = lineBaseline(scene, lineIndex);
      const lineW = scene.width * 0.85;
      ctx.save();
      ctx.beginPath();
      ctx.rect(width / 2 - lineW / 2, y - scene.sizePx * 1.2, lineW * progress, scene.sizePx * 1.8);
      ctx.clip();
      ctx.filter = `blur(${((1 - progress) * scene.sizePx * 0.12).toFixed(2)}px)`;
      drawLine(scene, line, width / 2, y, { fill: '#f2f0ea', alpha: 0.2 + progress * 0.8 });
      ctx.filter = 'none';
      ctx.restore();
      // Ink bleed halo.
      ctx.save();
      ctx.globalAlpha *= (1 - progress) * 0.25;
      ctx.filter = `blur(${scene.sizePx * 0.18}px)`;
      drawLine(scene, line, width / 2, y, { fill: '#f2f0ea' });
      ctx.restore();
    });
    vignette(scene);
  },
});

/* ----------------------------------------------------------- embossed metal */

const embossedMetal: LyricRenderer = makeEffect({
  id: 'embossed-metal',
  name: 'Embossed Metal',
  category: 'Textures & Materials',
  description: 'Raised silver lettering with a bevelled relief, directional light and fine brushed grain.',
  font: DISPLAY,
  weight: 800,
  casing: 'none',
  size: 0.15,
  maxWidth: 0.82,
  lineHeight: 1.12,
  duration: 2.8,
  draw(scene) {
    const { ctx, width, height } = scene;
    const metal = ctx.createLinearGradient(0, 0, width, height);
    metal.addColorStop(0, '#2a2c30');
    metal.addColorStop(0.45, '#121316');
    metal.addColorStop(1, '#050506');
    ctx.fillStyle = metal;
    ctx.fillRect(0, 0, width, height);
    const light = ctx.createRadialGradient(width * 0.32, height * 0.18, 0, width * 0.32, height * 0.18, width * 0.75);
    light.addColorStop(0, 'rgba(255,255,255,0.12)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, height);

    const appear = easeOutBack(clamp(scene.t / 1.1), 1.2);
    scene.lines.forEach((line, index) => {
      const y = lineBaseline(scene, index);
      const x = width / 2;
      const scale = 0.96 + 0.04 * appear;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.translate(-x, -y);
      // Bevel shadow / highlight.
      drawLine(scene, line, x + scene.sizePx * 0.022, y + scene.sizePx * 0.03, { fill: 'rgba(0,0,0,0.65)' });
      drawLine(scene, line, x - scene.sizePx * 0.018, y - scene.sizePx * 0.022, { fill: 'rgba(255,255,255,0.42)' });
      const face = ctx.createLinearGradient(0, y - scene.sizePx * 0.7, 0, y + scene.sizePx * 0.4);
      face.addColorStop(0, '#f7f8fa');
      face.addColorStop(0.35, '#b9bdc5');
      face.addColorStop(0.52, '#7d838d');
      face.addColorStop(0.7, '#c8ccd3');
      face.addColorStop(1, '#5a606b');
      drawLine(scene, line, x, y, { fill: face as unknown as string });
      ctx.restore();
    });
    paperNoise(scene, 0.07);
    vignette(scene);
  },
});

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
    stage(scene, '#000');
    const { ctx } = scene;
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
      ctx.translate(glitch, 0);
      setFont(scene);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const offset = (1 - ease) * slot;
      const previous = String.fromCharCode(char.text.charCodeAt(0) - 1);
      ctx.globalAlpha *= 0.35 * (1 - ease);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(previous, char.x, char.y - slot + offset);
      ctx.globalAlpha = Math.min(1, local * 2.2);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(char.text, char.x, char.y + offset);
      ctx.globalAlpha = 0.25 * (1 - ease);
      ctx.fillText(String.fromCharCode(char.text.charCodeAt(0) + 1), char.x, char.y + slot + offset);
      ctx.restore();
    });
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
    stage(scene, '#000');
    const { ctx, width } = scene;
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
      drawLine(scene, line, width / 2, y, {
        fill: '#FF545B',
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
    vignette(scene);
  },
});

export const CLASSIC_EFFECTS: LyricRenderer[] = [
  distressedInk,
  embossedMetal,
  wrapSlide,
  letsBoil,
];
