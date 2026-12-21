/**
 * Audio-reactive visualiser renderers.
 *
 * All renderers read `frame.audio`, which is populated from a real
 * AnalyserNode during playback (or a quiet idle signal when no audio is
 * attached). Nothing here fakes a signal.
 */
import type { VisualiserRenderer } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { withAlpha } from '@/engine/text';

type Region = { x: number; y: number; width: number; height: number };

function regionFor(placement: string, width: number, height: number, scale: number): Region {
  if (placement === 'bottom') {
    const h = height * (0.18 + 0.22 * scale);
    return { x: 0, y: height - h, width, height: h };
  }
  if (placement === 'center') {
    const w = width * (0.3 + 0.4 * scale);
    const h = height * (0.3 + 0.3 * scale);
    return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
  }
  return { x: 0, y: 0, width, height };
}

const placementControl = {
  key: 'placement',
  label: 'Placement',
  type: 'select' as const,
  default: 'bottom',
  options: [
    { value: 'bottom', label: 'Lower third' },
    { value: 'center', label: 'Centred' },
    { value: 'full', label: 'Full stage' },
  ],
};

const scaleControl = {
  key: 'scale',
  label: 'Scale',
  type: 'slider' as const,
  min: 0.2,
  max: 1,
  step: 0.01,
  default: 0.55,
  format: (v: number) => `${Math.round(v * 100)}%`,
};

const sensitivityControl = {
  key: 'sensitivity',
  label: 'Sensitivity',
  type: 'slider' as const,
  min: 0.3,
  max: 2.5,
  step: 0.05,
  default: 1.2,
  format: (v: number) => `${v.toFixed(2)}×`,
};

const opacityControl = {
  key: 'opacity',
  label: 'Opacity',
  type: 'slider' as const,
  min: 0.1,
  max: 1,
  step: 0.01,
  default: 0.85,
  format: (v: number) => `${Math.round(v * 100)}%`,
};

function palette(frame: { config: Record<string, string | number | boolean> }): {
  base: string;
  accent: string;
} {
  return {
    base: readString(frame.config, 'baseColor', '#f5f5f4'),
    accent: readString(frame.config, 'accentColor', '#e5484d'),
  };
}

const spectrumBars: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'spectrum-bars',
  name: 'Spectrum',
  description: 'Mirrored spectrum bars driven by the live frequency analyser.',
  category: 'Classic',
  controls: [
    { key: 'baseColor', label: 'Base', type: 'color', default: '#f5f5f4' },
    { key: 'accentColor', label: 'Accent', type: 'color', default: '#e5484d' },
    {
      key: 'bars',
      label: 'Bars',
      type: 'slider',
      min: 12,
      max: 72,
      step: 2,
      default: 40,
      format: (v: number) => `${Math.round(v)}`,
    },
    { key: 'thickness', label: 'Bar width', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    placementControl,
    scaleControl,
    sensitivityControl,
    opacityControl,
    { key: 'mirror', label: 'Mirror', type: 'switch', default: true },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    baseColor: '#f5f5f4',
    accentColor: '#e5484d',
    bars: 40,
    thickness: 0.6,
    placement: 'bottom',
    scale: 0.55,
    sensitivity: 1.2,
    opacity: 0.85,
    mirror: true,
    glow: 0.35,
  },
  draw(frame) {
    const { ctx, width, height, audio } = frame;
    const region = regionFor(readString(frame.config, 'placement', 'bottom'), width, height, readNumber(frame.config, 'scale', 0.55));
    const count = Math.round(readNumber(frame.config, 'bars', 40));
    const sensitivity = readNumber(frame.config, 'sensitivity', 1.2);
    const thickness = readNumber(frame.config, 'thickness', 0.6);
    const mirror = readBoolean(frame.config, 'mirror', true);
    const glow = readNumber(frame.config, 'glow', 0.35);
    const { base, accent } = palette(frame);
    const spectrum = audio.spectrum;
    const gap = region.width / count;
    const barWidth = Math.max(2, gap * thickness);
    const gradient = ctx.createLinearGradient(0, region.y + region.height, 0, region.y);
    gradient.addColorStop(0, withAlpha(accent, 0.9));
    gradient.addColorStop(1, withAlpha(base, 0.95));

    ctx.save();
    ctx.globalAlpha = readNumber(frame.config, 'opacity', 0.85);
    ctx.fillStyle = gradient;
    if (glow > 0.01) {
      ctx.shadowColor = withAlpha(accent, 0.7);
      ctx.shadowBlur = glow * 26;
    }
    for (let i = 0; i < count; i += 1) {
      const sourceIndex = mirror
        ? Math.min(spectrum.length - 1, Math.floor(Math.abs(i - count / 2) / (count / 2) * spectrum.length))
        : Math.min(spectrum.length - 1, Math.floor((i / count) * spectrum.length));
      const value = Math.min(1, (spectrum[sourceIndex] ?? 0) * sensitivity);
      const barHeight = Math.max(2, value * region.height);
      const x = region.x + i * gap + (gap - barWidth) / 2;
      const y = region.y + region.height - barHeight;
      const radius = Math.min(barWidth / 2, 4);
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, radius);
      ctx.fill();
    }
    ctx.restore();
  },
};

const radialArc: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'radial-arc',
  name: 'Radial Arc',
  description: 'A circular spectrum that breathes with the low end.',
  category: 'Classic',
  controls: [
    { key: 'baseColor', label: 'Base', type: 'color', default: '#f5f5f4' },
    { key: 'accentColor', label: 'Accent', type: 'color', default: '#e5484d' },
    {
      key: 'rings',
      label: 'Rings',
      type: 'slider',
      min: 1,
      max: 3,
      step: 1,
      default: 1,
      format: (v: number) => `${Math.round(v)}`,
    },
    { ...scaleControl, default: 0.5 },
    sensitivityControl,
    { ...opacityControl, default: 0.9 },
    { key: 'rotation', label: 'Rotation', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.15, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    baseColor: '#f5f5f4',
    accentColor: '#e5484d',
    rings: 1,
    scale: 0.5,
    sensitivity: 1.2,
    opacity: 0.9,
    rotation: 0.15,
  },
  draw(frame) {
    const { ctx, width, height, audio, time } = frame;
    const { base, accent } = palette(frame);
    const scale = readNumber(frame.config, 'scale', 0.5);
    const sensitivity = readNumber(frame.config, 'sensitivity', 1.2);
    const rings = Math.round(readNumber(frame.config, 'rings', 1));
    const rotation = frame.reduceMotion ? 0 : time * readNumber(frame.config, 'rotation', 0.15) * 0.5;
    const spectrum = audio.spectrum;
    const points = spectrum.length;
    const cx = width / 2;
    const cy = height / 2;
    const baseRadius = Math.min(width, height) * (0.12 + scale * 0.2);

    ctx.save();
    ctx.globalAlpha = readNumber(frame.config, 'opacity', 0.9);
    ctx.lineCap = 'round';
    for (let ring = 0; ring < rings; ring += 1) {
      const radius = baseRadius + ring * Math.min(width, height) * 0.045;
      const colour = ring % 2 === 0 ? base : accent;
      for (let i = 0; i < points; i += 1) {
        const value = Math.min(1, (spectrum[i] ?? 0) * sensitivity);
        const angle = (i / points) * Math.PI * 2 + rotation + ring * 0.35;
        const inner = radius + Math.min(width, height) * 0.012;
        const outer = radius + Math.min(width, height) * (0.012 + value * 0.12);
        const length = outer - inner;
        ctx.strokeStyle = withAlpha(i % 3 === 0 ? accent : colour, 0.55 + value * 0.45);
        ctx.lineWidth = Math.max(1.5, width * 0.0035);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * (inner + length), cy + Math.sin(angle) * (inner + length));
        ctx.stroke();
      }
    }
    // Central pulse
    const pulse = audio.bass * 0.5 + 0.5;
    const centre = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseRadius * (0.85 + audio.beat * 0.15));
    centre.addColorStop(0, withAlpha(accent, 0.35 * pulse));
    centre.addColorStop(1, withAlpha(accent, 0));
    ctx.fillStyle = centre;
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};

const lattice: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'lattice-drive',
  name: 'Lattice Drive',
  description: 'A projected three-dimensional point lattice whose depth swells with the bass.',
  category: 'Spatial',
  controls: [
    { key: 'baseColor', label: 'Points', type: 'color', default: '#e7e7ea' },
    { key: 'accentColor', label: 'Accent', type: 'color', default: '#9db4ff' },
    {
      key: 'grid',
      label: 'Grid',
      type: 'slider',
      min: 6,
      max: 20,
      step: 1,
      default: 14,
      format: (v: number) => `${Math.round(v)}²`,
    },
    { key: 'depth', label: 'Depth', type: 'slider', min: 0.5, max: 2, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { ...sensitivityControl, default: 1.1 },
    { ...opacityControl, default: 0.7 },
    { key: 'lines', label: 'Connect', type: 'switch', default: true },
  ],
  defaultConfig: {
    baseColor: '#e7e7ea',
    accentColor: '#9db4ff',
    grid: 14,
    depth: 1,
    sensitivity: 1.1,
    opacity: 0.7,
    lines: true,
  },
  draw(frame) {
    const { ctx, width, height, audio, time } = frame;
    const grid = Math.round(readNumber(frame.config, 'grid', 14));
    const depth = readNumber(frame.config, 'depth', 1);
    const sensitivity = readNumber(frame.config, 'sensitivity', 1.1);
    const base = readString(frame.config, 'baseColor', '#e7e7ea');
    const accent = readString(frame.config, 'accentColor', '#9db4ff');
    const connect = readBoolean(frame.config, 'lines', true);
    const travel = frame.reduceMotion ? 0 : time * 0.22;
    const focal = Math.min(width, height) * 1.15;
    const centreX = width / 2;
    const centreY = height / 2;
    const bass = audio.bass * sensitivity;

    const projected: { x: number; y: number; scale: number; depthValue: number }[] = [];
    for (let row = 0; row < grid; row += 1) {
      for (let col = 0; col < grid; col += 1) {
        const gx = (col / (grid - 1) - 0.5) * 2;
        const gy = (row / (grid - 1) - 0.5) * 2;
        const wave = Math.sin(time * 1.1 + (gx + gy) * 2.2) * 0.5 + 0.5;
        const z = 2.4 + Math.sin(gy * 1.4 + travel) * 0.9 * depth + bass * wave * 0.9;
        const scale = focal / (focal + z * Math.min(width, height) * 0.45);
        projected.push({
          x: centreX + gx * width * 0.46 * scale,
          y: centreY + gy * height * 0.42 * scale,
          scale,
          depthValue: wave,
        });
      }
    }

    ctx.save();
    ctx.globalAlpha = readNumber(frame.config, 'opacity', 0.7);
    if (connect) {
      ctx.strokeStyle = withAlpha(accent, 0.14);
      ctx.lineWidth = Math.max(0.6, width * 0.0008);
      for (let row = 0; row < grid; row += 1) {
        ctx.beginPath();
        for (let col = 0; col < grid; col += 1) {
          const point = projected[row * grid + col];
          if (!point) continue;
          if (col === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        }
        ctx.stroke();
      }
      for (let col = 0; col < grid; col += 1) {
        ctx.beginPath();
        for (let row = 0; row < grid; row += 1) {
          const point = projected[row * grid + col];
          if (!point) continue;
          if (row === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        }
        ctx.stroke();
      }
    }
    for (const point of projected) {
      const size = Math.max(0.8, width * 0.0016 * (0.5 + point.scale) * (0.8 + point.depthValue * 0.9));
      ctx.fillStyle = withAlpha(point.depthValue > 0.6 ? accent : base, 0.35 + point.scale * 0.5);
      ctx.beginPath();
      ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};

const particles: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'particle-drift',
  name: 'Particle Drift',
  description: 'Slow orbiting particles that brighten and swell with the mix.',
  category: 'Spatial',
  controls: [
    { key: 'baseColor', label: 'Particles', type: 'color', default: '#f1ede8' },
    { key: 'accentColor', label: 'Accent', type: 'color', default: '#e0a33b' },
    {
      key: 'count',
      label: 'Particles',
      type: 'slider',
      min: 20,
      max: 220,
      step: 10,
      default: 90,
      format: (v: number) => `${Math.round(v)}`,
    },
    { key: 'spread', label: 'Spread', type: 'slider', min: 0.3, max: 1.4, step: 0.01, default: 0.9, format: (v: number) => `${Math.round(v * 100)}%` },
    sensitivityControl,
    { ...opacityControl, default: 0.8 },
  ],
  defaultConfig: {
    baseColor: '#f1ede8',
    accentColor: '#e0a33b',
    count: 90,
    spread: 0.9,
    sensitivity: 1.2,
    opacity: 0.8,
  },
  draw(frame) {
    const { ctx, width, height, audio, time } = frame;
    const count = Math.round(readNumber(frame.config, 'count', 90));
    const spread = readNumber(frame.config, 'spread', 0.9);
    const sensitivity = readNumber(frame.config, 'sensitivity', 1.2);
    const base = readString(frame.config, 'baseColor', '#f1ede8');
    const accent = readString(frame.config, 'accentColor', '#e0a33b');
    const baseRadius = Math.min(width, height) * 0.28 * spread;
    const energy = Math.min(1, (audio.mid * 0.6 + audio.treble * 0.4) * sensitivity);

    ctx.save();
    ctx.globalAlpha = readNumber(frame.config, 'opacity', 0.8);
    const centreX = width / 2;
    const centreY = height / 2;
    for (let i = 0; i < count; i += 1) {
      const seed = i * 12.9898;
      const angle = seed + time * (frame.reduceMotion ? 0.02 : 0.12 + (i % 7) * 0.012);
      const orbit = baseRadius * (0.45 + ((i * 37) % 100) / 100) * (1 + energy * 0.18);
      const wobble = Math.sin(time * 0.7 + i) * height * 0.03;
      const x = centreX + Math.cos(angle) * orbit * 1.35;
      const y = centreY + Math.sin(angle) * orbit * 0.62 + wobble;
      const size = Math.max(1, width * 0.0012 * (0.6 + ((i * 13) % 100) / 60) * (1 + audio.bass * sensitivity));
      ctx.fillStyle = withAlpha(i % 5 === 0 ? accent : base, 0.28 + energy * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};

const waveform: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'waveform-line',
  name: 'Waveform',
  description: 'A time-domain oscilloscope trace of the playing audio.',
  category: 'Classic',
  controls: [
    { key: 'baseColor', label: 'Line', type: 'color', default: '#f5f5f4' },
    { key: 'accentColor', label: 'Accent', type: 'color', default: '#e5484d' },
    { key: 'amplitude', label: 'Amplitude', type: 'slider', min: 0.1, max: 1, step: 0.01, default: 0.45, format: (v: number) => `${Math.round(v * 100)}%` },
    placementControl,
    sensitivityControl,
    { ...opacityControl, default: 0.9 },
  ],
  defaultConfig: {
    baseColor: '#f5f5f4',
    accentColor: '#e5484d',
    amplitude: 0.45,
    placement: 'bottom',
    sensitivity: 1.2,
    opacity: 0.9,
  },
  draw(frame) {
    const { ctx, audio } = frame;
    const region = regionFor(readString(frame.config, 'placement', 'bottom'), frame.width, frame.height, 1);
    const sensitivity = readNumber(frame.config, 'sensitivity', 1.2);
    const amplitude = readNumber(frame.config, 'amplitude', 0.45) * sensitivity;
    const base = readString(frame.config, 'baseColor', '#f5f5f4');
    const accent = readString(frame.config, 'accentColor', '#e5484d');
    const samples = audio.wave.length > 0 ? audio.wave : new Array(128).fill(0.5);
    const mid = region.y + region.height / 2;
    const step = region.width / Math.max(1, samples.length - 1);
    const gradient = ctx.createLinearGradient(region.x, 0, region.x + region.width, 0);
    gradient.addColorStop(0, withAlpha(accent, 0.9));
    gradient.addColorStop(0.5, withAlpha(base, 0.95));
    gradient.addColorStop(1, withAlpha(accent, 0.9));

    ctx.save();
    ctx.globalAlpha = readNumber(frame.config, 'opacity', 0.9);
    ctx.strokeStyle = gradient;
    ctx.lineWidth = Math.max(1.5, frame.width * 0.0022);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    samples.forEach((sample, index) => {
      const x = region.x + index * step;
      const y = mid + (sample * 2 - 1) * region.height * 0.5 * amplitude;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Beat flash baseline
    if (audio.beat > 0.05) {
      ctx.strokeStyle = withAlpha(accent, 0.25 * audio.beat);
      ctx.lineWidth = Math.max(1, frame.width * 0.001);
      ctx.beginPath();
      ctx.moveTo(region.x, mid);
      ctx.lineTo(region.x + region.width, mid);
      ctx.stroke();
    }
    ctx.restore();
  },
};

const bloomRings: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'bloom-rings',
  name: 'Bloom Rings',
  description: 'Concentric rings released on each detected beat, with a slow ambient halo.',
  category: 'Ambient',
  controls: [
    { key: 'baseColor', label: 'Halo', type: 'color', default: '#f5f5f4' },
    { key: 'accentColor', label: 'Ring', type: 'color', default: '#e5484d' },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'thickness', label: 'Weight', type: 'slider', min: 0.5, max: 6, step: 0.1, default: 1.6, format: (v: number) => `${v.toFixed(1)}px` },
    sensitivityControl,
    { ...opacityControl, default: 0.8 },
  ],
  defaultConfig: {
    baseColor: '#f5f5f4',
    accentColor: '#e5484d',
    scale: 0.6,
    thickness: 1.6,
    sensitivity: 1.2,
    opacity: 0.8,
  },
  draw(frame) {
    const { ctx, width, height, audio, time } = frame;
    const sensitivity = readNumber(frame.config, 'sensitivity', 1.2);
    const base = readString(frame.config, 'baseColor', '#f5f5f4');
    const accent = readString(frame.config, 'accentColor', '#e5484d');
    const scale = readNumber(frame.config, 'scale', 0.6);
    const cx = width / 2;
    const cy = height / 2;
    const maxRadius = Math.min(width, height) * (0.2 + scale * 0.3);

    ctx.save();
    ctx.globalAlpha = readNumber(frame.config, 'opacity', 0.8);
    ctx.lineWidth = Math.max(1, readNumber(frame.config, 'thickness', 1.6) * (width / 1920));

    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxRadius * 1.4);
    halo.addColorStop(0, withAlpha(base, 0.08 + audio.level * 0.18 * sensitivity));
    halo.addColorStop(1, withAlpha(base, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, maxRadius * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Rings are derived from beat phase so they stay deterministic for export.
    const phase = frame.reduceMotion ? 0 : time % 2.4;
    for (let ring = 0; ring < 3; ring += 1) {
      const local = (phase + ring * 0.8) % 2.4;
      const progress = local / 2.4;
      const radius = maxRadius * (0.25 + progress * 0.95);
      const alpha = (1 - progress) * (0.22 + audio.beat * 0.5 * sensitivity);
      if (alpha <= 0.005) continue;
      ctx.strokeStyle = withAlpha(ring === 1 ? accent : base, Math.min(0.85, alpha));
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  },
};

// Spectrum bars/radial/wave assume a fixed analyser bin count; notify devs early
// if the engine changes the band array shape.
export const VISUALISER_RENDERERS: VisualiserRenderer[] = [
  spectrumBars,
  radialArc,
  lattice,
  particles,
  waveform,
  bloomRings,
];
