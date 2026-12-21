import { makeEffect } from '../visualiser';

let grain: HTMLCanvasElement | null = null;
let grainPattern: CanvasPattern | null = null;

function noiseCanvas(size = 256): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = Math.random() * 255;
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export const burntReel = makeEffect({
  id: 'burnt-reel',
  name: 'Burnt Reel',
  description: 'Salvaged black-and-white film: dust, scratches and a burning frame.',
  category: 'Light & Spectrum',
  controls: [
    { key: 'burn', label: 'Burn', type: 'slider', min: 0, max: 1.4, step: 0.02, default: 0.75, format: (v: number) => `${v.toFixed(2)}` },
    { key: 'grain', label: 'Grain', type: 'slider', min: 0, max: 1.6, step: 0.05, default: 0.9, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'scratches', label: 'Scratches', type: 'slider', min: 0, max: 1, step: 0.02, default: 0.6, format: (v: number) => `${v.toFixed(2)}` },
    { key: 'wordmark', label: '“BURN” mark', type: 'switch', default: true },
  ],
  draw(frame) {
    const { ctx, width, height, time, audio, config } = frame;
    if (!grain) grain = noiseCanvas();
    if (!grainPattern) grainPattern = ctx.createPattern(grain, 'repeat');
    const burn = Number(config.burn ?? 0.75) * (1 + audio.bass * 0.12);
    const grainAmount = Number(config.grain ?? 0.9);
    const scratches = Number(config.scratches ?? 0.6) * (1 + audio.treble * 0.5);
    const flicker = 0.92 + Math.sin(time * 7.3) * 0.03 + Math.random() * 0.04;

    ctx.save();
    ctx.fillStyle = '#e7e4df';
    ctx.fillRect(0, 0, width, height);

    // The burn creeps in from the right edge, eating the emulsion into black.
    const burnEdge = width * (0.66 - burn * 0.24 + Math.sin(time * 0.21) * 0.02) + audio.bass * width * 0.01;
    const gradient = ctx.createLinearGradient(burnEdge - width * 0.22, 0, burnEdge + width * 0.1, height);
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(0.45, 'rgba(12,11,10,0.22)');
    gradient.addColorStop(1, 'rgba(0,0,0,0.98)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // Charred blooms along the burn front.
    const blooms = 7;
    for (let i = 0; i < blooms; i += 1) {
      const seed = i * 12.9898;
      const x = burnEdge - width * 0.12 + Math.sin(time * 0.5 + seed) * width * 0.09;
      const y = height * ((i + 0.5) / blooms + Math.sin(time * 0.7 + seed) * 0.06);
      const radius = width * (0.06 + 0.05 * Math.sin(seed) ** 2) * (0.7 + burn * 0.6);
      const blob = ctx.createRadialGradient(x, y, 0, x, y, radius);
      blob.addColorStop(0, `rgba(20,16,14,${0.35 + burn * 0.4})`);
      blob.addColorStop(0.7, 'rgba(30,24,20,0.16)');
      blob.addColorStop(1, 'rgba(30,24,20,0)');
      ctx.fillStyle = blob;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }

    // Emulsion grain.
    if (grainPattern) {
      ctx.save();
      ctx.globalAlpha = 0.24 * grainAmount;
      ctx.globalCompositeOperation = 'overlay';
      const offset = Math.floor(Math.random() * 256);
      ctx.translate(-offset, -offset);
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, width + 256, height + 256);
      ctx.restore();
    }

    // Vertical scratches and dust.
    for (let i = 0; i < 5 + scratches * 8; i += 1) {
      const x = Math.random() * width;
      const alpha = 0.05 + Math.random() * 0.35 * scratches;
      ctx.strokeStyle = Math.random() > 0.35 ? `rgba(255,255,255,${alpha})` : `rgba(10,8,6,${alpha * 0.8})`;
      ctx.lineWidth = Math.random() < 0.8 ? 1 : 2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 6, height * 0.33, x - 5, height * 0.66, x + 2, height);
      ctx.stroke();
    }
    for (let i = 0; i < 40; i += 1) {
      const radius = 0.6 + Math.random() * 2.2;
      ctx.fillStyle = Math.random() > 0.55 ? 'rgba(255,255,255,0.85)' : 'rgba(12,10,8,0.7)';
      ctx.beginPath();
      ctx.arc(Math.random() * width, Math.random() * height, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    if (config.wordmark !== false) {
      const size = Math.min(width, height) * 0.11;
      ctx.font = `500 ${size}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(238,234,226,0.92)';
      ctx.textBaseline = 'middle';
      ctx.fillText('BURN', width * 0.13, height * 0.6);
    }

    // Heavy projector vignette and flicker.
    const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.2, width / 2, height / 2, Math.max(width, height) * 0.78);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(0.6, 'rgba(0,0,0,0.18)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = `rgba(0,0,0,${Math.max(0, 1 - flicker)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  },
});
