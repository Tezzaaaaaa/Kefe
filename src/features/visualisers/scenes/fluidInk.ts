import type { FrameBase } from '@/engine/contracts';
import { makeEffect } from '../visualiser';
import { fluidInkSim, INK_PRESETS, INK_PALETTE_NAMES, type InkPreset } from '../fluidInkSim';

type RGB = [number, number, number];

const PALETTES: Record<string, RGB[]> = {
  lagoon: [
    [64, 224, 208],
    [32, 120, 220],
    [240, 245, 255],
    [22, 44, 96],
  ],
  ember: [
    [255, 138, 76],
    [232, 54, 64],
    [255, 226, 168],
    [86, 20, 40],
  ],
  orchid: [
    [210, 122, 255],
    [255, 86, 170],
    [255, 236, 248],
    [48, 10, 78],
  ],
};

const BLOBS = 90;

const rgba = (colour: RGB, alpha: number) => `rgba(${colour[0]},${colour[1]},${colour[2]},${alpha})`;

const STYLE_OPTIONS = Object.keys(INK_PRESETS).map((value) => ({
  value,
  label: value
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' '),
}));
const PALETTE_OPTIONS = [{ value: 'preset', label: 'Preset palette' }].concat(
  INK_PALETTE_NAMES.map((name, index) => ({ value: String(index), label: name })),
);

/** CPU ink painter used only when the browser cannot run the float solver. */
function paintFallback(frame: FrameBase): void {
  const { ctx, width, height, time, audio, config } = frame;
  const palette = PALETTES[config.palette as string] ?? PALETTES.lagoon!;
  const density = Number(config.density ?? 1);
  const flow = Number(config.flow ?? 1);
  const bleed = Number(config.bleed ?? 0.55);

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, 'rgb(5, 8, 16)');
  base.addColorStop(0.55, 'rgb(8, 12, 26)');
  base.addColorStop(1, 'rgb(3, 5, 10)');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  ctx.globalCompositeOperation = 'lighter';
  const t = time * flow;
  const count = Math.round(BLOBS * density);
  for (let i = 0; i < count; i += 1) {
    const seed = i * 1.6180339;
    const drift = 0.22 + (i % 5) * 0.07;
    const x = width * (0.5 + 0.42 * Math.sin(t * drift + seed * 2.3) * Math.cos(seed * 0.7 + t * 0.11));
    const y = height * (0.5 + 0.42 * Math.cos(t * drift * 0.9 + seed * 1.7) * Math.sin(seed * 1.3 - t * 0.09));
    const radius = Math.min(width, height) * (0.05 + 0.16 * (0.5 + 0.5 * Math.sin(seed * 3.1 + t * 0.4))) * (1 + audio.bass * 0.35);
    const colour = palette[i % palette.length]!;
    const pulse = 0.05 + 0.09 * (0.5 + 0.5 * Math.sin(seed + t * 0.9 + audio.level * 3));
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, rgba(colour, Math.min(0.5, pulse * 1.3)));
    grad.addColorStop(0.4, rgba(colour, pulse * 0.75));
    grad.addColorStop(1, rgba(colour, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  ctx.globalCompositeOperation = 'screen';
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i += 1) {
    const seed = i * 2.399;
    ctx.beginPath();
    const colour = palette[(i + 1) % palette.length]!;
    ctx.strokeStyle = rgba(colour, 0.06 + bleed * 0.05);
    ctx.lineWidth = 1 + (i % 3);
    for (let step = 0; step <= 40; step += 1) {
      const u = step / 40;
      const x = width * (u * 1.1 - 0.05);
      const wave = Math.sin(u * 6.2 + t * 0.8 + seed) * 0.11 + Math.sin(u * 13.7 - t * 0.5 + seed * 0.6) * 0.035;
      const y = height * (0.5 + wave);
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.globalCompositeOperation = 'source-over';
  const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.25, width / 2, height / 2, Math.max(width, height) * 0.8);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function presetFor(style: string, config: Record<string, number | string | boolean>): InkPreset {
  const base = INK_PRESETS[style] ?? INK_PRESETS['ink-bloom']!;
  const factor = (key: string) => {
    const value = config[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : 1;
  };
  const palette = String(config.palette ?? 'preset');
  const index = palette === 'preset' ? base.pal : Number.parseInt(palette, 10);
  return {
    swirl: base.swirl * factor('swirl'),
    react: base.react * factor('reaction'),
    bloom: Math.min(1.5, base.bloom * factor('bloom')),
    density: base.density,
    pal: Number.isFinite(index) ? index : base.pal,
  };
}

export const fluidInk = makeEffect({
  id: 'fluid-ink',
  name: 'Fluid Ink',
  description: 'Ink-in-water marbling with vortex and liquid-chrome modes, simulated on the GPU.',
  category: 'Fluid & Ink',
  controls: [
    { key: 'style', label: 'Mode', type: 'select', default: 'ink-bloom', options: STYLE_OPTIONS },
    { key: 'palette', label: 'Palette', type: 'select', default: 'preset', options: PALETTE_OPTIONS },
    { key: 'swirl', label: 'Swirl', type: 'slider', min: 0.2, max: 2.2, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'reaction', label: 'Audio reaction', type: 'slider', min: 0.2, max: 2.2, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'bloom', label: 'Bloom', type: 'slider', min: 0.2, max: 1.8, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'persistence', label: 'Persistence', type: 'slider', min: 0.97, max: 0.9995, step: 0.0005, default: 0.994, format: (v: number) => `${(v * 100).toFixed(2)}%` },
  ],
  draw(frame) {
    const preset = presetFor(String(frame.config.style ?? 'ink-bloom'), frame.config);
    const persistence = frame.config.persistence;
    if (typeof persistence === 'number' && Number.isFinite(persistence)) preset.density = persistence;
    const sim = fluidInkSim();
    if (sim) {
      const rendered = sim.render(frame.width, frame.height, frame.time, frame.audio, preset);
      if (rendered) {
        frame.ctx.drawImage(sim.canvas, 0, 0, frame.width, frame.height);
        return;
      }
    }
    paintFallback(frame);
  },
});
