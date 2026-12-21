/**
 * Visualisers ported from the supplied `visualiser-suite.html` and
 * `Vintage vinyl record player.html` references.
 *
 * The suite's thirty scenes come from a handful of scene engines (plasma, grey
 * orb, op-art, lattice, capsule, solar ring, ethereal presets, turntable). The
 * renderers below implement those engines natively against the Studio audio
 * contract; the Ethereal family exposes its presets as a control rather than as
 * thirty near-duplicate catalogue entries. Nothing here loads an iframe, a
 * shader bundle or an external asset.
 */
import type { VisualiserRenderer } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { withAlpha } from '@/engine/text';
import { hashNoise } from '@/features/effects/shared';
import { drawPlasmaShader } from '@/features/visualisers/plasmaPipeline';

type Config = { config: Record<string, string | number | boolean> };

function colour(frame: Config, key: string, fallback: string): string {
  return readString(frame.config, key, fallback);
}

function spectrumAt(audio: { spectrum: number[] }, index: number): number {
  const length = audio.spectrum.length;
  if (length === 0) return 0;
  return audio.spectrum[Math.max(0, Math.min(length - 1, Math.round(index)))] ?? 0;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function paletteControls(base: string, accent: string) {
  return [
    { key: 'baseColor', label: 'Base', type: 'color' as const, default: base },
    { key: 'accentColor', label: 'Accent', type: 'color' as const, default: accent },
  ];
}

/* --------------------------------------------------------------- plasma eye */

const plasmaEye: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'plasma-eye',
  name: 'Plasma Eye',
  description:
    'The reference plasma disc: rainbow fibre ridges inside a pulsing rim, a lobed black pupil, chromatic outer rays and heavy grain.',
  category: 'Plasma',
  controls: [
    { key: 'sensitivity', label: 'Sensitivity', type: 'slider', min: 0.4, max: 2.2, step: 0.01, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'hue', label: 'Hue speed', type: 'slider', min: 0, max: 2, step: 0.01, default: 0.65, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0.3, max: 1.8, step: 0.01, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
  ],
  defaultConfig: {
    sensitivity: 1,
    hue: 0.65,
    glow: 1,
  },
  draw(frame) {
    const { ctx, width, height, audio, time, reduceMotion } = frame;
    if (
      drawPlasmaShader(ctx, width, height, 'eye', {
        time,
        audio,
        sens: readNumber(frame.config, 'sensitivity', 1),
        hueSpeed: readNumber(frame.config, 'hue', 0.65),
        glow: readNumber(frame.config, 'glow', 1),
        reduceMotion,
      })
    ) {
      return;
    }
    const base = colour(frame, 'baseColor', '#37e6d4');
    const accent = colour(frame, 'accentColor', '#ff4d7d');
    const scale = readNumber(frame.config, 'scale', 1);
    const glow = readNumber(frame.config, 'glow', 1);
    const sensitivity = readNumber(frame.config, 'sensitivity', 1);
    const spin = readNumber(frame.config, 'spin', 1);
    const grain = readNumber(frame.config, 'grain', 0.5);
    const opacity = readNumber(frame.config, 'opacity', 0.95);
    const clock = reduceMotion ? 0 : time;
    const cx = width / 2;
    const cy = height / 2;
    const min = Math.min(width, height);
    const pulse = 1 + 0.055 * audio.bass * sensitivity + 0.07 * audio.beat * sensitivity;
    const radius = min * 0.335 * pulse * scale;

    ctx.save();
    ctx.globalAlpha = opacity;

    // Background: dark tinted field with a vignette.
    const field = ctx.createRadialGradient(cx, cy, 0, cx, cy, min * 0.9);
    field.addColorStop(0, withAlpha(base, 0.16));
    field.addColorStop(0.45, withAlpha(base, 0.05));
    field.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = '#040506';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = withAlpha(base, 0.05);
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = field;
    ctx.fillRect(0, 0, width, height);

    // Outer chromatic rays, drifting slowly and wandering in brightness.
    ctx.globalCompositeOperation = 'lighter';
    const rays = 220;
    for (let index = 0; index < rays; index += 1) {
      const angle = (index / rays) * Math.PI * 2 - clock * 0.04 * spin;
      const noise = hashNoise(index * 2.71 + Math.floor(clock * 3) * 0.37);
      const wander = 0.35 + 0.65 * hashNoise(index * 7.13 + 4.7);
      const length = radius * (0.12 + noise * 0.55) * (0.35 + audio.level * 0.9 + audio.beat * 0.6) * wander;
      const alpha = (0.08 + noise * 0.35) * (0.35 + audio.beat * 0.5);
      const rayColour = index % 5 === 0 ? accent : base;
      const x0 = cx + Math.cos(angle) * radius;
      const y0 = cy + Math.sin(angle) * radius;
      const x1 = cx + Math.cos(angle) * (radius + length);
      const y1 = cy + Math.sin(angle) * (radius + length);
      const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
      gradient.addColorStop(0, withAlpha(rayColour, alpha));
      gradient.addColorStop(0.45, withAlpha(rayColour, alpha * 0.45));
      gradient.addColorStop(1, withAlpha(rayColour, 0));
      ctx.strokeStyle = gradient;
      ctx.lineWidth = Math.max(1, min * 0.0045);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    // Disc body, clipped to the wobbling rim.
    ctx.save();
    ctx.beginPath();
    for (let step = 0; step <= 96; step += 1) {
      const angle = (step / 96) * Math.PI * 2;
      const wobble = Math.sin(angle * 5 + clock * 0.8) * 0.007 + Math.sin(angle * 9 - clock * 0.5) * 0.004;
      const r = radius * (1 + wobble);
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = withAlpha(accent, 0.3);
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // Fibre ridges: broad strands plus fine hairs, counter-drifting.
    ctx.globalCompositeOperation = 'lighter';
    for (let index = 0; index < 560; index += 1) {
      const drift = index % 2 === 0 ? clock * 0.055 : -clock * 0.075;
      const angle = (index / 560) * Math.PI * 2 + drift * spin;
      const noise = hashNoise(index * 3.13 + 9);
      const ridge = Math.pow(Math.max(0, 1 - Math.abs(noise * 2 - 1)), index % 3 === 0 ? 5 : 8);
      const alpha = ridge * (0.12 + 0.4 * audio.treble * sensitivity + 0.08 * audio.level);
      if (alpha < 0.01) continue;
      const inner = radius * (0.14 + noise * 0.1);
      const outer = radius * (0.98 + noise * 0.02);
      const colour = index % 4 === 0 ? base : accent;
      ctx.strokeStyle = withAlpha(colour, alpha * (colour === base ? 1.1 : 0.85));
      ctx.lineWidth = Math.max(1, radius * (0.003 + ridge * 0.012));
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
    }

    // Sparse bright filaments over the fibres.
    for (let index = 0; index < 90; index += 1) {
      const angle = hashNoise(index * 5.7 + 3) * Math.PI * 2 + clock * 0.03 * spin;
      const inner = radius * (0.1 + hashNoise(index * 2.2) * 0.5);
      const outer = radius * (0.55 + hashNoise(index * 3.3) * 0.44);
      const alpha = hashNoise(index * 8.1) * 0.28;
      ctx.strokeStyle = withAlpha(index % 3 === 0 ? '#fff3f8' : base, alpha);
      ctx.lineWidth = Math.max(0.8, radius * 0.0035);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    // Hot glow around the pupil, then the lobed black hole.
    const holeRadius = min * (0.047 + 0.02 * audio.beat * sensitivity + 0.01 * audio.bass);
    const core = ctx.createRadialGradient(cx, cy, holeRadius, cx, cy, radius * 0.55);
    core.addColorStop(0, withAlpha(base, 0.75));
    core.addColorStop(0.4, withAlpha(accent, 0.25));
    core.addColorStop(1, withAlpha(accent, 0));
    ctx.fillStyle = core;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    ctx.beginPath();
    for (let step = 0; step <= 48; step += 1) {
      const angle = (step / 48) * Math.PI * 2;
      const lobes = 1 + 0.12 * Math.sin(angle * 3 + clock * 0.4) + 0.06 * Math.sin(angle * 5 - clock * 0.31);
      const r = holeRadius * lobes;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.restore();

    // White-hot rim, coloured halo and pale boundary outline.
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = withAlpha(accent, 0.9);
    ctx.shadowBlur = radius * 0.35 * glow;
    ctx.strokeStyle = withAlpha('#fffdf7', 0.9);
    ctx.lineWidth = Math.max(1.2, radius * 0.008);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = withAlpha(base, 0.22 * glow);
    ctx.lineWidth = Math.max(2, radius * 0.035);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';

    // Heavy film grain.
    if (grain > 0.01) {
      for (let index = 0; index < 5200; index += 1) {
        const x = hashNoise(index * 1.7 + clock * 13.7) * width;
        const y = hashNoise(index * 2.9 + clock * 7.1) * height;
        const alpha = (hashNoise(index * 4.3 + clock * 3.7) - 0.5) * 0.11 * grain;
        ctx.fillStyle = alpha > 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${-alpha})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.restore();
  },
};

/* -------------------------------------------------------------- energy wave */

const energyWave: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'energy-wave',
  name: 'Energy Wave',
  description:
    'The reference plasma wave: thirty hue-shifted strands inside a bow-tie envelope, fine vertical spikes and a braided white-hot stereo core.',
  category: 'Plasma',
  controls: [
    { key: 'sensitivity', label: 'Sensitivity', type: 'slider', min: 0.4, max: 2.2, step: 0.01, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'hue', label: 'Hue speed', type: 'slider', min: 0, max: 2, step: 0.01, default: 0.65, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0.3, max: 1.8, step: 0.01, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
  ],
  defaultConfig: {
    sensitivity: 1,
    hue: 0.65,
    glow: 1,
  },
  draw(frame) {
    const { ctx, width, height, audio, time, reduceMotion } = frame;
    if (
      drawPlasmaShader(ctx, width, height, 'wave', {
        time,
        audio,
        sens: readNumber(frame.config, 'sensitivity', 1),
        hueSpeed: readNumber(frame.config, 'hue', 0.65),
        glow: readNumber(frame.config, 'glow', 1),
        reduceMotion,
      })
    ) {
      return;
    }
    const base = colour(frame, 'baseColor', '#ff8a3d');
    const accent = colour(frame, 'accentColor', '#ffd166');
    const amplitude = readNumber(frame.config, 'amplitude', 1);
    const spikes = readNumber(frame.config, 'spikes', 1);
    const glow = readNumber(frame.config, 'glow', 1);
    const sensitivity = readNumber(frame.config, 'sensitivity', 1);
    const grain = readNumber(frame.config, 'grain', 0.5);
    const opacity = readNumber(frame.config, 'opacity', 0.95);
    const clock = reduceMotion ? 0 : time;
    const cy = height / 2;
    const min = Math.min(width, height);
    const spectrum = audio.spectrum.length > 0 ? audio.spectrum : [0];
    const sampleSpectrum = (x: number) => {
      const position = clamp01(x) * (spectrum.length - 1);
      const low = Math.floor(position);
      const high = Math.min(spectrum.length - 1, low + 1);
      const mix = position - low;
      return (spectrum[low] ?? 0) * (1 - mix) + (spectrum[high] ?? 0) * mix;
    };
    const envelope = (x: number) => {
      const ex = Math.abs(x * 2 - 1);
      const env = (0.17 + (1 - 0.17) * Math.pow(ex, 1.35)) * (0.75 + 0.3 * audio.level * sensitivity + 0.2 * audio.bass);
      return { ex, env };
    };
    const amplitudeAt = (x: number) => {
      const { env } = envelope(x);
      const spec = sampleSpectrum(x);
      const specCurve = spec * 0.75 + 0.25 * (0.4 + 0.6 * spec);
      return env * (0.3 + 0.16 * audio.mid * sensitivity) * (0.6 + 0.75 * specCurve) * amplitude;
    };
    const wave = audio.wave.length > 0 ? audio.wave : [0.5];

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Thirty plasma strands; every third jumps to the complementary family.
    const strands = 30;
    const columns = 180;
    for (let index = 0; index < strands; index += 1) {
      const phase = index * 1.618;
      const frequency = 19 + index * 3.4;
      const colour = index % 3 === 0 ? base : index % 3 === 1 ? accent : base;
      const weight = 0.45 + 0.55 * Math.sin(index * 2.4);
      ctx.strokeStyle = withAlpha(colour, (0.16 + 0.3 * Math.abs(weight)) * (0.6 + audio.level * 0.8));
      ctx.lineWidth = Math.max(1, min * 0.0018 * (1.2 + weight));
      ctx.beginPath();
      let started = false;
      for (let step = 0; step <= columns; step += 1) {
        const x = step / columns;
        const amp = amplitudeAt(x);
        const wob = hashNoise(step * 1.7 + index * 3.17 + Math.floor(clock * 4) * 0.7) - 0.5;
        const value =
          Math.sin(x * frequency + clock * (1.15 + 0.28 * Math.sin(index)) + phase) * 0.55 +
          Math.sin(x * frequency * 2.15 - clock * 1.65 + phase * 2) * 0.27 +
          wob * 1.65;
        const y = cy + (value * amp * height) / 2;
        if (!started) {
          ctx.moveTo(x * width, y);
          started = true;
        } else {
          ctx.lineTo(x * width, y);
        }
      }
      ctx.stroke();
    }

    // Fine vertical spikes: the hairy plasma texture around the axis.
    if (spikes > 0.01) {
      const spikeColumns = 260;
      for (let step = 0; step <= spikeColumns; step += 1) {
        const x = step / spikeColumns;
        const { env } = envelope(x);
        const amp = amplitudeAt(x);
        const spikeHeight =
          Math.pow(Math.max(0, hashNoise(step * 3.1 + Math.floor(clock * 6) * 0.9) * 0.9 + hashNoise(step * 7.7) * 0.5 - 0.33), 1.55) *
          amp *
          height *
          1.25 *
          spikes *
          (0.7 + 0.6 * audio.treble * sensitivity);
        if (spikeHeight < 1) continue;
        const colour = step % 4 === 0 ? accent : base;
        ctx.strokeStyle = withAlpha(colour, (0.08 + env * 0.3) * 0.7);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x * width, cy - spikeHeight);
        ctx.lineTo(x * width, cy + spikeHeight);
        ctx.stroke();
      }
    }

    // Braided white-hot stereo core, drawn from the wave channel.
    const cscale = height * 0.22 * (0.5 + 0.6 * audio.level) * amplitude;
    const coreColour = withAlpha('#fffdf6', 0.95);
    for (let channel = 0; channel < 2; channel += 1) {
      ctx.strokeStyle = coreColour;
      ctx.lineWidth = Math.max(1.2, min * 0.0035);
      if (glow > 0.01) {
        ctx.shadowColor = withAlpha(accent, 0.8);
        ctx.shadowBlur = min * 0.02 * glow;
      }
      ctx.beginPath();
      for (let step = 0; step <= 96; step += 1) {
        const x = step / 96;
        const sampleIndex = Math.floor(x * (wave.length - 1));
        const shiftedIndex = (sampleIndex + (channel === 0 ? 0 : Math.floor(wave.length / 3))) % wave.length;
        const value = ((wave[shiftedIndex] ?? 0.5) - 0.5) * 2;
        const y = cy + value * cscale * (channel === 0 ? 1 : -1) * 0.8;
        if (step === 0) ctx.moveTo(x * width, y);
        else ctx.lineTo(x * width, y);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    // Faint coloured breath along the axis.
    const haze = ctx.createLinearGradient(0, cy - height * 0.2, 0, cy + height * 0.2);
    haze.addColorStop(0, withAlpha(base, 0));
    haze.addColorStop(0.5, withAlpha(base, 0.16 * glow));
    haze.addColorStop(1, withAlpha(base, 0));
    ctx.fillStyle = haze;
    ctx.fillRect(0, cy - height * 0.2, width, height * 0.4);
    ctx.globalCompositeOperation = 'source-over';

    if (grain > 0.01) {
      for (let index = 0; index < 4200; index += 1) {
        const x = hashNoise(index * 1.7 + clock * 11.3) * width;
        const y = hashNoise(index * 2.9 + clock * 7.1) * height;
        const alpha = (hashNoise(index * 4.3 + clock * 3.7) - 0.5) * 0.09 * grain;
        ctx.fillStyle = alpha > 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${-alpha})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.restore();
  },
};

/* -------------------------------------------------------------- halftone orb */

const halftoneOrb: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'halftone-orb',
  name: 'Halftone Orb',
  description: 'A rotating sphere of halftone dots whose size follows the spectrum.',
  category: 'Object',
  controls: [
    ...paletteControls('#d4d4d8', '#fafafa'),
    { key: 'density', label: 'Grid density', type: 'slider', min: 8, max: 26, step: 1, default: 16, format: (v: number) => `${Math.round(v)}` },
    { key: 'dot', label: 'Dot size', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'spin', label: 'Rotation', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.25, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'sensitivity', label: 'Sensitivity', type: 'slider', min: 0.4, max: 2.4, step: 0.05, default: 1.3, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.3, max: 0.9, step: 0.01, default: 0.62, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'opacity', label: 'Opacity', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 0.9, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    baseColor: '#d4d4d8',
    accentColor: '#fafafa',
    density: 16,
    dot: 0.6,
    spin: 0.25,
    sensitivity: 1.3,
    scale: 0.62,
    opacity: 0.9,
  },
  draw(frame) {
    const { ctx, width, height, audio, time, reduceMotion } = frame;
    const base = colour(frame, 'baseColor', '#d4d4d8');
    const accent = colour(frame, 'accentColor', '#fafafa');
    const density = Math.round(readNumber(frame.config, 'density', 16));
    const dot = readNumber(frame.config, 'dot', 0.6);
    const spin = readNumber(frame.config, 'spin', 0.25);
    const sensitivity = readNumber(frame.config, 'sensitivity', 1.3);
    const scale = readNumber(frame.config, 'scale', 0.62);
    const opacity = readNumber(frame.config, 'opacity', 0.9);
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * (0.12 + scale * 0.46) * (1 + audio.bass * 0.06);
    const rotation = reduceMotion ? 0 : time * spin * 0.9;

    ctx.save();
    ctx.globalAlpha = opacity;

    // Dark sphere body so the far-side dots read as depth, not holes.
    const body = ctx.createRadialGradient(cx - radius * 0.35, cy - radius * 0.4, radius * 0.1, cx, cy, radius);
    body.addColorStop(0, 'rgba(38,40,46,0.9)');
    body.addColorStop(0.75, 'rgba(14,15,18,0.95)');
    body.addColorStop(1, 'rgba(4,4,6,1)');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Orthographic dotted globe: latitude rings, longitude spin, light shading.
    const step = Math.PI / density;
    const light = { x: -0.42, y: -0.58, z: 0.7 };
    for (let latIndex = 1; latIndex < density; latIndex += 1) {
      const lat = -Math.PI / 2 + latIndex * step;
      const ring = Math.cos(lat);
      const y = Math.sin(lat);
      const dotsInRing = Math.max(4, Math.round(density * ring * 2));
      for (let lonIndex = 0; lonIndex < dotsInRing; lonIndex += 1) {
        const lon = (lonIndex / dotsInRing) * Math.PI * 2 + rotation;
        const x = Math.cos(lon) * ring;
        const z = Math.sin(lon) * ring;
        if (z <= 0.02) continue;
        const facing = Math.max(0, x * light.x + y * light.y + z * light.z);
        const shade = 0.18 + facing * 0.82;
        const perspective = 0.78 + z * 0.22;
        const spectrumIndex = clamp01((y + 1) / 2) * 31;
        const value = Math.min(1.4, spectrumAt(audio, spectrumIndex) * sensitivity);
        const size = Math.max(0.6, radius * 0.042 * dot * perspective * (0.62 + shade * 0.55 + value * 0.25));
        const colour = shade > 0.72 ? accent : base;
        ctx.fillStyle = withAlpha(colour, Math.min(1, 0.22 + shade * 0.7 + value * 0.15));
        ctx.beginPath();
        ctx.arc(cx + x * radius, cy + y * radius, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Fine moiré contour lines give the sphere its grainy halftone skin.
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.99, 0, Math.PI * 2);
    ctx.clip();
    const lineGap = Math.max(2, radius * 0.017);
    for (let offset = -radius; offset <= radius; offset += lineGap) {
      const angle = 0.35 + Math.sin(rotation * 0.4) * 0.18;
      const x = cx + Math.cos(angle) * offset;
      const y = cy + Math.sin(angle) * offset;
      ctx.strokeStyle = withAlpha(accent, 0.16);
      ctx.lineWidth = Math.max(0.5, radius * 0.0035);
      ctx.beginPath();
      ctx.moveTo(x - Math.sin(angle) * radius, y + Math.cos(angle) * radius);
      ctx.lineTo(x + Math.sin(angle) * radius, y - Math.cos(angle) * radius);
      ctx.stroke();
    }
    ctx.restore();

    // Limbal rim light and a faint terminator shadow.
    const rim = ctx.createRadialGradient(cx - radius * 0.45, cy - radius * 0.5, radius * 0.2, cx, cy, radius);
    rim.addColorStop(0, withAlpha(accent, 0.1));
    rim.addColorStop(0.82, withAlpha(accent, 0.03));
    rim.addColorStop(1, withAlpha(accent, 0.16));
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};

/* ----------------------------------------------------------- radial op-art */

const radialOpArt: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'radial-opart',
  name: 'Radial Op-Art',
  description: 'A grid of concentric spiral discs that counter-rotate and swell with the mix, in the reference black-and-white op-art style.',
  category: 'Optical',
  controls: [
    { key: 'cells', label: 'Grid', type: 'slider', min: 5, max: 14, step: 1, default: 9, format: (v: number) => `${Math.round(v)} × ${Math.round(v)}` },
    { key: 'rings', label: 'Spiral rings', type: 'slider', min: 3, max: 9, step: 1, default: 5, format: (v: number) => `${Math.round(v)}` },
    { key: 'speed', label: 'Spin', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.2, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'sensitivity', label: 'Sensitivity', type: 'slider', min: 0.4, max: 2.2, step: 0.01, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'invert', label: 'Invert', type: 'switch', default: false },
    { key: 'opacity', label: 'Opacity', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    cells: 9,
    rings: 5,
    speed: 0.2,
    sensitivity: 1,
    invert: false,
    opacity: 1,
  },
  draw(frame) {
    const { ctx, width, height, audio, time, reduceMotion } = frame;
    const cells = Math.round(readNumber(frame.config, 'cells', 9));
    const rings = Math.round(readNumber(frame.config, 'rings', 5));
    const speed = readNumber(frame.config, 'speed', 0.2);
    const sensitivity = readNumber(frame.config, 'sensitivity', 1);
    const invert = readBoolean(frame.config, 'invert', false);
    const opacity = readNumber(frame.config, 'opacity', 1);
    const clock = reduceMotion ? 0 : time;
    const ink = invert ? '#08080a' : '#f5f5f2';

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = invert ? '#f5f5f2' : '#08080a';
    ctx.fillRect(0, 0, width, height);

    const cellW = width / cells;
    const cellH = height / cells;
    const baseRadius = Math.min(cellW, cellH) * 0.43;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let row = 0; row < cells; row += 1) {
      for (let column = 0; column < cells; column += 1) {
        const cx = (column + 0.5) * cellW;
        const cy = (row + 0.5) * cellH;
        const value = spectrumAt(audio, Math.round((column / cells) * 31)) * sensitivity;
        const radius = baseRadius * (0.92 + value * 0.22 + audio.bass * 0.04);
        const direction = (row + column) % 2 === 0 ? 1 : -1;
        const rotation = clock * speed * direction * (0.7 + ((row * 7 + column * 3) % 5) * 0.09);
        const lineWidth = Math.max(1.2, baseRadius * 0.075 * (invert ? 1 : 1));

        // Nested open rings, each rotated a little further, make the spiral eye.
        for (let ring = 0; ring < rings; ring += 1) {
          const t = 1 - ring / (rings + 0.4);
          const r = radius * t;
          const spin = rotation + ring * 0.42 * direction;
          const arc = Math.PI * 1.62 + Math.sin(clock * 0.8 + ring + row * 0.7) * 0.22;
          ctx.strokeStyle = ink;
          ctx.lineWidth = lineWidth;
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(1, r), spin, spin + arc);
          ctx.stroke();
          // A short inner tail gives the reference's hand-drawn spiral weight.
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(0.6, r * 0.72), spin + arc + 0.35, spin + arc + 0.9);
          ctx.stroke();
        }

        // Bright core tick.
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(rotation) * radius * 0.08, cy + Math.sin(rotation) * radius * 0.08, lineWidth * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Print grain.
    for (let index = 0; index < 1600; index += 1) {
      const x = hashNoise(index * 1.7 + clock * 3.1) * width;
      const y = hashNoise(index * 2.9 + clock * 2.3) * height;
      const alpha = (hashNoise(index * 4.3) - 0.5) * 0.07;
      ctx.fillStyle = alpha > 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${-alpha})`;
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.restore();
  },
};

/* --------------------------------------------------------------- solar ring */

const solarRing: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'solar-ring',
  name: 'Solar Ring',
  description: 'The reference grainy sun: a hot yellow-orange disc under a soft crescent shadow, rimmed in light and dusted with film grain.',
  category: 'Object',
  controls: [
    ...paletteControls('#ffd23f', '#ff7a1a'),
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.5, max: 1.3, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'grain', label: 'Grain', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.65, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'sparks', label: 'Sparks', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.45, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'sensitivity', label: 'Sensitivity', type: 'slider', min: 0.4, max: 2.2, step: 0.01, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'opacity', label: 'Opacity', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    baseColor: '#ffd23f',
    accentColor: '#ff7a1a',
    scale: 1,
    grain: 0.65,
    sparks: 0.45,
    sensitivity: 1,
    opacity: 1,
  },
  draw(frame) {
    const { ctx, width, height, audio, time, reduceMotion } = frame;
    const base = colour(frame, 'baseColor', '#ffd23f');
    const accent = colour(frame, 'accentColor', '#ff7a1a');
    const scale = readNumber(frame.config, 'scale', 1);
    const grain = readNumber(frame.config, 'grain', 0.65);
    const sparks = readNumber(frame.config, 'sparks', 0.45);
    const sensitivity = readNumber(frame.config, 'sensitivity', 1);
    const opacity = readNumber(frame.config, 'opacity', 1);
    const clock = reduceMotion ? 0 : time;
    const cx = width / 2;
    const cy = height / 2;
    const min = Math.min(width, height);
    const radius = min * 0.335 * scale * (1 + audio.bass * 0.045 * sensitivity);

    ctx.save();
    ctx.globalAlpha = opacity;

    // Warm black field with a soft spill around the sun.
    ctx.fillStyle = '#1a0e05';
    ctx.fillRect(0, 0, width, height);
    const spill = ctx.createRadialGradient(cx, cy, radius * 0.4, cx, cy, radius * 2.4);
    spill.addColorStop(0, withAlpha(accent, 0.2));
    spill.addColorStop(0.35, withAlpha(accent, 0.06));
    spill.addColorStop(1, withAlpha(accent, 0));
    ctx.fillStyle = spill;
    ctx.fillRect(0, 0, width, height);

    // The sun body: hot core to orange edge.
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    const body = ctx.createRadialGradient(
      cx - radius * 0.22,
      cy - radius * 0.26,
      0,
      cx + radius * 0.1,
      cy + radius * 0.12,
      radius * 1.15,
    );
    body.addColorStop(0, '#fff0a8');
    body.addColorStop(0.35, base);
    body.addColorStop(0.78, accent);
    body.addColorStop(1, '#d94f00');
    ctx.fillStyle = body;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // Crescent shadow: a huge offset circle, softly edged, eats the lower right.
    const shadow = ctx.createRadialGradient(
      cx + radius * 0.95,
      cy + radius * 0.82,
      radius * 0.2,
      cx + radius * 0.95,
      cy + radius * 0.82,
      radius * 2.1,
    );
    shadow.addColorStop(0, 'rgba(5,3,1,0.97)');
    shadow.addColorStop(0.58, 'rgba(5,3,1,0.94)');
    shadow.addColorStop(0.68, 'rgba(8,5,2,0.72)');
    shadow.addColorStop(0.78, 'rgba(10,6,2,0.22)');
    shadow.addColorStop(1, 'rgba(10,6,2,0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // Fine solar granulation.
    for (let index = 0; index < 2600; index += 1) {
      const angle = hashNoise(index * 1.31 + 7) * Math.PI * 2;
      const distance = Math.sqrt(hashNoise(index * 2.17 + 3)) * radius;
      const x = cx + Math.cos(angle) * distance;
      const y = cy + Math.sin(angle) * distance;
      const alpha = (hashNoise(index * 3.7 + clock * 0.15) - 0.4) * 0.16 * (0.4 + grain);
      ctx.fillStyle = alpha > 0 ? `rgba(255,232,150,${alpha})` : `rgba(120,40,0,${-alpha})`;
      ctx.fillRect(x, y, 1.4, 1.4);
    }
    ctx.restore();

    // Rim light on the lit crescent.
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = withAlpha('#ffe9a8', 0.55);
    ctx.lineWidth = Math.max(1.5, radius * 0.02);
    ctx.shadowColor = withAlpha(accent, 0.8);
    ctx.shadowBlur = radius * 0.12;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.985, Math.PI * 0.72, Math.PI * 1.72);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = 'source-over';

    // Sparks drift around the disc on the beat.
    if (sparks > 0.01) {
      for (let index = 0; index < 42; index += 1) {
        const angle = hashNoise(index * 4.7) * Math.PI * 2 + clock * 0.05;
        const distance = radius * (1.05 + hashNoise(index * 2.9) * 0.85);
        const alpha = sparks * (0.15 + hashNoise(index * 6.1) * 0.55) * (0.4 + audio.beat * 1.2);
        const size = Math.max(0.8, min * 0.0025 * (0.5 + hashNoise(index * 8.3)));
        ctx.fillStyle = withAlpha(index % 3 === 0 ? '#fff2c2' : accent, Math.min(1, alpha));
        ctx.beginPath();
        ctx.arc(cx + Math.cos(angle) * distance, cy + Math.sin(angle) * distance, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Heavy film grain over the whole frame.
    if (grain > 0.01) {
      for (let index = 0; index < 7000; index += 1) {
        const x = hashNoise(index * 1.7 + clock * 7.3) * width;
        const y = hashNoise(index * 2.9 + clock * 5.1) * height;
        const alpha = (hashNoise(index * 4.3 + clock * 3.7) - 0.5) * 0.22 * grain;
        ctx.fillStyle = alpha > 0 ? `rgba(255,230,170,${alpha})` : `rgba(0,0,0,${-alpha})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.restore();
  },
};

/* ----------------------------------------------------------------- capsule */

const CAPSULE_PALETTES: { name: string; colours: [string, string] }[] = [
  { name: 'Mint', colours: ['#8bffd6', '#25e0a8'] },
  { name: 'Cobalt', colours: ['#9bc2ff', '#3d6bff'] },
  { name: 'Ember', colours: ['#ffd18a', '#ff6a2b'] },
  { name: 'Ultraviolet', colours: ['#e0a6ff', '#8b5cf6'] },
  { name: 'Ice', colours: ['#e8fbff', '#7dd3fc'] },
];

const capsule: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'capsule',
  name: 'Capsule',
  description: 'The reference poster ribbon: a mint wireframe mesh that stretches with the spectrum over a star-dusted black field.',
  category: 'Object',
  controls: [
    {
      key: 'preset',
      label: 'Preset',
      type: 'select',
      default: 'ribbon',
      options: [
        { value: 'ribbon', label: 'Ribbon' },
        { value: 'circle', label: 'Circle' },
        { value: 'extrude', label: 'Extrude' },
      ],
    },
    {
      key: 'palette',
      label: 'Palette',
      type: 'select',
      default: 'Mint',
      options: CAPSULE_PALETTES.map((entry) => ({ value: entry.name, label: entry.name })),
    },
    { key: 'sensitivity', label: 'Sensitivity', type: 'slider', min: 0.4, max: 2.2, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'flow', label: 'Drift', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'glow', label: 'Flare', type: 'slider', min: 0.2, max: 2, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'warp', label: 'Warp', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'depth', label: 'Depth', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.65, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'opacity', label: 'Opacity', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    preset: 'ribbon',
    palette: 'Mint',
    sensitivity: 1,
    flow: 1,
    glow: 1,
    warp: 1,
    depth: 0.65,
    opacity: 1,
  },
  draw(frame) {
    const { ctx, width, height, audio, time, reduceMotion } = frame;
    const preset = readString(frame.config, 'preset', 'ribbon');
    const paletteName = readString(frame.config, 'palette', 'Mint');
    const palette = CAPSULE_PALETTES.find((entry) => entry.name === paletteName) ?? CAPSULE_PALETTES[0]!;
    const [base, accent] = palette.colours;
    const sensitivity = readNumber(frame.config, 'sensitivity', 1);
    const flow = readNumber(frame.config, 'flow', 1);
    const glow = readNumber(frame.config, 'glow', 1);
    const warp = readNumber(frame.config, 'warp', 1);
    const depth = readNumber(frame.config, 'depth', 0.65);
    const opacity = readNumber(frame.config, 'opacity', 1);
    const clock = reduceMotion ? 0 : time;
    const cx = width / 2;
    const cy = height / 2;
    const min = Math.min(width, height);
    const wave = audio.wave.length > 0 ? audio.wave : [0.5];
    const phase = clock * 0.35 * flow;

    // A smooth sample of the real wave, with a bell-shaped envelope so the
    // ribbon pinches to points at the edges like the reference.
    const sample = (x: number) => {
      const position = clamp01(x) * (wave.length - 1);
      const low = Math.floor(position);
      const high = Math.min(wave.length - 1, low + 1);
      const mix = position - low;
      const value = (wave[low] ?? 0.5) * (1 - mix) + (wave[high] ?? 0.5) * mix;
      const env = Math.exp(-Math.pow((x - 0.5) * 3.1, 2));
      return ((value - 0.5) * 2 * env * (0.42 + audio.bass * 0.5 * sensitivity) + Math.sin(x * 9 + phase * 2.4) * 0.06 * warp);
    };

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = '#020304';
    ctx.fillRect(0, 0, width, height);

    // Star dust.
    for (let index = 0; index < 90; index += 1) {
      const x = hashNoise(index * 2.3 + 1) * width;
      const y = hashNoise(index * 5.1 + 7) * height;
      const alpha = 0.08 + hashNoise(index * 7.7) * 0.35;
      ctx.fillStyle = withAlpha(index % 4 === 0 ? base : '#c8ffe9', alpha);
      ctx.fillRect(x, y, 1, 1);
    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (preset === 'circle') {
      for (let ring = 0; ring < 22; ring += 1) {
        const ringNorm = ring / 21;
        const radius = min * (0.12 + ringNorm * 0.42) * (1 + audio.bass * 0.06);
        ctx.strokeStyle = withAlpha(ring % 3 === 0 ? accent : base, 0.2 + (1 - ringNorm) * 0.45);
        ctx.lineWidth = Math.max(0.8, min * 0.0016);
        if (glow > 0.2) {
          ctx.shadowColor = withAlpha(base, 0.55);
          ctx.shadowBlur = min * 0.012 * glow;
        }
        ctx.beginPath();
        for (let step = 0; step <= 160; step += 1) {
          const angle = (step / 160) * Math.PI * 2;
          const wobble = sample((Math.cos(angle) + 1) / 2) * min * 0.12 * warp;
          const r = radius + wobble;
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r * 0.92;
          if (step === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
      return;
    }

    const rows = preset === 'extrude' ? 26 : 19;
    const rowY = (row: number, x: number) => {
      const rowNorm = row / Math.max(1, rows - 1);
      const shiftX = (rowNorm - 0.5) * depth * min * 0.34;
      const shiftY = (rowNorm - 0.5) * depth * min * 0.2 + Math.sin(rowNorm * 3 + phase) * 4;
      const scaleY = preset === 'extrude' ? 0.35 + rowNorm * 0.9 : 0.55 + rowNorm * 0.8;
      const rowWarp = Math.sin(x * 7.5 + phase * 1.7 + row * 0.9) * 0.055 * warp * (0.35 + rowNorm);
      return {
        x: x * width + shiftX,
        y: cy + (sample(x) + rowWarp) * min * 0.95 * scaleY + shiftY,
      };
    };
    for (let row = 0; row < rows; row += 1) {
      const rowNorm = row / (rows - 1);
      const alpha = preset === 'extrude' ? 0.16 + rowNorm * 0.4 : 0.16 + (1 - Math.abs(rowNorm - 0.5) * 2) * 0.5;
      const colour = row % 3 === 0 ? accent : base;
      ctx.strokeStyle = withAlpha(colour, alpha * 0.55);
      ctx.lineWidth = Math.max(0.8, min * 0.0016);
      if (glow > 0.2) {
        ctx.shadowColor = withAlpha(base, 0.55);
        ctx.shadowBlur = min * 0.012 * glow;
      }
      ctx.beginPath();
      for (let step = 0; step <= 120; step += 1) {
        const point = rowY(row, step / 120);
        if (step === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
    }

    // Cross-mesh: connect adjacent rows so the ribbon reads as a surface.
    if (preset === 'ribbon') {
      ctx.strokeStyle = withAlpha(base, 0.18);
      ctx.lineWidth = Math.max(0.5, min * 0.0011);
      for (let step = 0; step <= 36; step += 1) {
        const x = step / 36;
        ctx.beginPath();
        for (let row = 0; row < rows; row += 1) {
          const point = rowY(row, x);
          if (row === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        }
        ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;

    // Bright core line.
    ctx.strokeStyle = withAlpha('#ffffff', 0.85);
    ctx.lineWidth = Math.max(1.2, min * 0.0026);
    ctx.beginPath();
    for (let step = 0; step <= 160; step += 1) {
      const x = step / 160;
      const py = cy + sample(x) * min * 0.62 * 0.62;
      if (step === 0) ctx.moveTo(x * width, py);
      else ctx.lineTo(x * width, py);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  },
};

/* ------------------------------------------------------------ fluid aurora */

const auroraPresets: Record<
  string,
  { label: string; colours: string[]; bands: number; drift: number; contours: boolean }
> = {
  morph: { label: 'Ethereal Morph', colours: ['#34d399', '#38bdf8', '#c084fc', '#f472b6'], bands: 6, drift: 0.5, contours: false },
  fluid: { label: 'Fluid Aurora', colours: ['#22d3ee', '#818cf8', '#e879f9', '#34d399'], bands: 7, drift: 0.35, contours: true },
  halo: { label: 'Halo Drift', colours: ['#fde68a', '#fca5a5', '#c084fc', '#60a5fa'], bands: 4, drift: 0.2, contours: false },
  slow: { label: 'Slow Light', colours: ['#e0f2fe', '#bae6fd', '#a5b4fc', '#f0abfc'], bands: 3, drift: 0.12, contours: false },
  dust: { label: 'Green Dust', colours: ['#4ade80', '#22c55e', '#a3e635', '#fef08a'], bands: 5, drift: 0.45, contours: false },
  glass: { label: 'Liquid Glass', colours: ['#a5f3fc', '#c7d2fe', '#fbcfe8', '#ffffff'], bands: 5, drift: 0.3, contours: true },
};

const fluidAurora: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'fluid-aurora',
  name: 'Fluid Aurora',
  description: 'Drifting aurora curtains with a mesh wash, travelling bloom points, optional curtain contours and dust.',
  category: 'Ethereal',
  controls: [
    {
      key: 'preset',
      label: 'Scene',
      type: 'select',
      default: 'morph',
      options: Object.entries(auroraPresets).map(([value, preset]) => ({ value, label: preset.label })),
    },
    { key: 'intensity', label: 'Intensity', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 0.7, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'speed', label: 'Drift speed', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.4, max: 1, step: 0.01, default: 0.8, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'sensitivity', label: 'Sensitivity', type: 'slider', min: 0.4, max: 2.4, step: 0.05, default: 1.2, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'opacity', label: 'Opacity', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 0.85, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    preset: 'morph',
    intensity: 0.7,
    speed: 0.35,
    scale: 0.8,
    sensitivity: 1.2,
    opacity: 0.85,
  },
  draw(frame) {
    const { ctx, width, height, audio, time, reduceMotion } = frame;
    const presetId = readString(frame.config, 'preset', 'morph');
    const preset = auroraPresets[presetId] ?? auroraPresets.morph!;
    const intensity = readNumber(frame.config, 'intensity', 0.7);
    const speed = readNumber(frame.config, 'speed', 0.35);
    const scale = readNumber(frame.config, 'scale', 0.8);
    const sensitivity = readNumber(frame.config, 'sensitivity', 1.2);
    const opacity = readNumber(frame.config, 'opacity', 0.85);
    const clock = reduceMotion ? 0 : time * (0.2 + speed);
    const cx = width / 2;
    const cy = height / 2;
    const reach = Math.min(width, height) * (0.45 + scale * 0.4);

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = 'rgba(4,6,10,0.38)';
    ctx.fillRect(0, 0, width, height);

    const colours = preset.colours;
    const bands = Math.max(3, preset.bands);

    if (presetId === 'morph' || presetId === 'slow' || presetId === 'halo') {
      // The reference Ethereal Morph is a smooth mesh gradient: large, soft
      // colour fields drifting over each other, with no drawn edges.
      for (let index = 0; index < 6; index += 1) {
        const angle = clock * 0.12 + index * 1.9;
        const px = cx + Math.cos(angle) * reach * (0.25 + hashNoise(index * 3.1) * 0.45);
        const py = cy + Math.sin(angle * 0.8) * reach * (0.2 + hashNoise(index * 5.7) * 0.4);
        const radius = reach * (0.7 + hashNoise(index * 7.3) * 0.7);
        const wash = ctx.createRadialGradient(px, py, 0, px, py, radius);
        const washColour = colours[index % colours.length] ?? '#34d399';
        wash.addColorStop(0, withAlpha(washColour, 0.55 * intensity));
        wash.addColorStop(0.55, withAlpha(washColour, 0.2 * intensity));
        wash.addColorStop(1, withAlpha(washColour, 0));
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, width, height);
      }
      for (let index = 0; index < 2200; index += 1) {
        const x = hashNoise(index * 1.7 + clock * 2.1) * width;
        const y = hashNoise(index * 2.9 + clock * 1.3) * height;
        const alpha = (hashNoise(index * 4.3) - 0.5) * 0.03;
        ctx.fillStyle = alpha > 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${-alpha})`;
        ctx.fillRect(x, y, 1, 1);
      }
      ctx.restore();
      return;
    }
    const curtainY = (band: number, x: number) => {
      const norm = (band + 0.5) / bands;
      return (
        height * (0.08 + norm * 0.84) +
        Math.sin(x * 0.0042 + clock * preset.drift * 1.6 + band * 1.2) * height * 0.07 +
        Math.sin(x * 0.011 - clock * 0.72 + band * 2.1) * height * 0.035 +
        Math.sin(x * 0.0023 + clock * 0.31 + band) * height * 0.05
      );
    };
    const curtainPath = (band: number, offset: number) => {
      ctx.beginPath();
      for (let step = 0; step <= 64; step += 1) {
        const x = (step / 64) * width;
        const y = curtainY(band, x) + offset;
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    };

    // Soft mesh wash behind the curtains.
    ctx.globalCompositeOperation = 'lighter';
    for (let index = 0; index < 3; index += 1) {
      const wash = ctx.createRadialGradient(
        width * (0.2 + index * 0.3),
        height * (0.3 + (index % 2) * 0.4),
        0,
        width * (0.2 + index * 0.3),
        height * (0.3 + (index % 2) * 0.4),
        reach * 1.4,
      );
      const washColour = colours[index % colours.length] ?? '#34d399';
      wash.addColorStop(0, withAlpha(washColour, 0.16 * intensity));
      wash.addColorStop(1, withAlpha(washColour, 0));
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, width, height);
    }

    // Aurora curtains: broad soft glow, body and bright crest per band.
    for (let band = 0; band < bands; band += 1) {
      const bandColour = colours[band % colours.length] ?? '#34d399';
      const value = spectrumAt(audio, (band / bands) * 31) * sensitivity;
      const breath = 0.75 + audio.bass * 0.45 + value * 0.35;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = withAlpha(bandColour, 0.055 * intensity * breath);
      ctx.lineWidth = height * 0.22;
      curtainPath(band, 0);
      ctx.stroke();
      ctx.strokeStyle = withAlpha(bandColour, 0.11 * intensity * breath);
      ctx.lineWidth = height * 0.1;
      curtainPath(band, 0);
      ctx.stroke();
      ctx.strokeStyle = withAlpha(bandColour, 0.28 * intensity * breath);
      ctx.lineWidth = height * 0.028;
      curtainPath(band, 0);
      ctx.stroke();
      const crest = ctx.createLinearGradient(0, height * 0.1, 0, height * 0.9);
      crest.addColorStop(0, withAlpha('#ffffff', 0.28 * intensity));
      crest.addColorStop(0.5, withAlpha(bandColour, 0.5 * intensity));
      crest.addColorStop(1, withAlpha(bandColour, 0));
      ctx.strokeStyle = crest;
      ctx.lineWidth = Math.max(1.2, height * 0.006);
      curtainPath(band, 0);
      ctx.stroke();
    }

    // Travelling colour points add the liquid bloom.
    const points = Math.max(5, preset.bands);
    for (let index = 0; index < points; index += 1) {
      const angle = (index / points) * Math.PI * 2 + clock * preset.drift;
      const wobble = Math.sin(clock * 0.7 + index * 1.3) * reach * 0.22;
      const distance = reach * (0.28 + hashNoise(index * 4.1) * 0.4) + wobble;
      const px = cx + Math.cos(angle) * distance;
      const py = cy + Math.sin(angle) * distance * 0.7;
      const value = spectrumAt(audio, (index / points) * 31) * sensitivity;
      const radius = reach * (0.24 + hashNoise(index * 2.3) * 0.24) * (0.8 + audio.bass * 0.35 + value * 0.25);
      const gradient = ctx.createRadialGradient(px, py, 0, px, py, Math.max(1, radius));
      const colourValue = colours[index % colours.length] ?? '#34d399';
      gradient.addColorStop(0, withAlpha(colourValue, 0.32 * intensity));
      gradient.addColorStop(0.45, withAlpha(colourValue, 0.1 * intensity));
      gradient.addColorStop(1, withAlpha(colourValue, 0));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1, radius), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';

    if (preset.contours) {
      ctx.lineWidth = Math.max(0.8, Math.min(width, height) * 0.0018);
      for (let band = 0; band < bands; band += 1) {
        ctx.strokeStyle = withAlpha(colours[band % colours.length] ?? '#a5f3fc', 0.2 * intensity);
        for (const offset of [height * 0.03, -height * 0.03]) {
          curtainPath(band, offset);
          ctx.stroke();
        }
      }
    }

    if (presetId === 'dust') {
      for (let index = 0; index < 90; index += 1) {
        const angle = hashNoise(index * 5.7) * Math.PI * 2 + clock * 0.05;
        const distance = reach * (0.1 + hashNoise(index * 3.3) * 0.9);
        ctx.fillStyle = withAlpha(colours[index % colours.length] ?? '#4ade80', 0.18 + hashNoise(index * 9.1) * 0.5);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(angle) * distance, cy + Math.sin(angle) * distance * 0.7, Math.max(0.5, reach * 0.005), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (audio.beat > 0.03) {
      ctx.strokeStyle = withAlpha(colours[1] ?? '#38bdf8', 0.25 * audio.beat * intensity);
      ctx.lineWidth = Math.max(1, reach * 0.01);
      ctx.beginPath();
      ctx.arc(cx, cy, reach * (0.3 + (1 - audio.beat) * 0.4), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* --------------------------------------------------------- vinyl turntable */

const vinyl: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'vinyl-turntable',
  name: 'Vinyl Turntable',
  description: 'A top-down record player: rotating grooves, a coloured label, tonearm and bass wobble.',
  category: 'Object',
  controls: [
    ...paletteControls('#d4d4d8', '#e5484d'),
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.3, max: 0.75, step: 0.01, default: 0.62, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'spin', label: 'Platter spin', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.3, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'tonearm', label: 'Tonearm', type: 'switch', default: true },
    { key: 'wobble', label: 'Bass wobble', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.4, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'opacity', label: 'Opacity', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 0.95, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    baseColor: '#d4d4d8',
    accentColor: '#e5484d',
    scale: 0.62,
    spin: 0.3,
    tonearm: true,
    wobble: 0.4,
    opacity: 0.95,
  },
  draw(frame) {
    const { ctx, width, height, audio, time, reduceMotion } = frame;
    const base = colour(frame, 'baseColor', '#d4d4d8');
    const accent = colour(frame, 'accentColor', '#e5484d');
    const scale = readNumber(frame.config, 'scale', 0.62);
    const spin = reduceMotion ? 0 : time * readNumber(frame.config, 'spin', 0.3) * 0.8;
    const tonearm = readBoolean(frame.config, 'tonearm', true);
    const wobble = readNumber(frame.config, 'wobble', 0.4);
    const opacity = readNumber(frame.config, 'opacity', 0.95);
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * (0.1 + scale * 0.3) * (1 + audio.bass * 0.01 * wobble);

    ctx.save();
    ctx.globalAlpha = opacity;

    // Plinth.
    ctx.fillStyle = withAlpha('#111114', 0.85);
    ctx.beginPath();
    ctx.roundRect(cx - radius * 1.55, cy - radius * 1.42, radius * 3.1, radius * 2.84, radius * 0.08);
    ctx.fill();
    ctx.strokeStyle = withAlpha(base, 0.18);
    ctx.lineWidth = Math.max(1, radius * 0.008);
    ctx.stroke();

    // Platter and vinyl.
    const platter = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.1, cx, cy, radius);
    platter.addColorStop(0, '#2c2c31');
    platter.addColorStop(0.7, '#0d0d10');
    platter.addColorStop(1, '#050506');
    ctx.fillStyle = platter;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Grooves.
    for (let groove = 0; groove < 36; groove += 1) {
      const grooveRadius = radius * (0.42 + (groove / 36) * 0.54);
      const highlight = Math.max(0, Math.cos(spin + groove * 0.45)) * 0.1;
      ctx.strokeStyle = withAlpha(base, 0.05 + highlight + audio.treble * 0.05);
      ctx.lineWidth = Math.max(0.5, radius * 0.0035);
      ctx.beginPath();
      ctx.arc(cx, cy, grooveRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotating label.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spin * 0.35);
    const labelRadius = radius * 0.34;
    const label = ctx.createRadialGradient(0, 0, 0, 0, 0, labelRadius);
    label.addColorStop(0, withAlpha(accent, 0.95));
    label.addColorStop(0.85, withAlpha(accent, 0.8));
    label.addColorStop(1, withAlpha('#111114', 0.9));
    ctx.fillStyle = label;
    ctx.beginPath();
    ctx.arc(0, 0, labelRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = withAlpha(base, 0.35);
    ctx.lineWidth = Math.max(1, radius * 0.006);
    ctx.beginPath();
    ctx.arc(0, 0, labelRadius * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0a0a0c';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.035, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Specular sweep across the record.
    const sheen = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.06)');
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.12)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    if (tonearm) {
      const pivotX = cx + radius * 1.24;
      const pivotY = cy - radius * 1.1;
      const angle = 2.35 + Math.sin(spin * 0.05) * 0.02;
      const armLength = radius * 0.92;
      const tipX = pivotX + Math.cos(angle) * armLength;
      const tipY = pivotY + Math.sin(angle) * armLength;

      ctx.strokeStyle = withAlpha(base, 0.85);
      ctx.lineWidth = Math.max(1.5, radius * 0.014);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      ctx.fillStyle = withAlpha(base, 0.9);
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, radius * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = withAlpha('#111114', 0.9);
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, radius * 0.03, 0, Math.PI * 2);
      ctx.fill();

      // Headshell.
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(angle);
      ctx.fillStyle = withAlpha(base, 0.9);
      ctx.beginPath();
      ctx.roundRect(-radius * 0.05, -radius * 0.045, radius * 0.22, radius * 0.09, radius * 0.02);
      ctx.fill();
      ctx.restore();
    }

    // Beat ripple.
    if (audio.beat > 0.03) {
      ctx.strokeStyle = withAlpha(accent, 0.4 * audio.beat);
      ctx.lineWidth = Math.max(1, radius * 0.01);
      ctx.beginPath();
      ctx.arc(cx, cy, radius * (1.02 + (1 - audio.beat) * 0.12), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* ---------------------------------------------------------------- tunnel */

const latticeTunnel: VisualiserRenderer = {
  kind: 'visualiser',
  id: 'lattice-tunnel',
  name: 'Lattice Tunnel',
  description:
    'A corridor of glowing lattice points flying toward the viewer, with depth fog, palette grading and a bass-driven mouth.',
  category: 'Spatial',
  controls: [
    ...paletteControls('#ffd6cb', '#ff5247'),
    { key: 'rings', label: 'Depth rings', type: 'slider', min: 8, max: 30, step: 1, default: 24, format: (v: number) => `${Math.round(v)}` },
    { key: 'speed', label: 'Flight speed', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'spread', label: 'Corridor width', type: 'slider', min: 0.4, max: 1.4, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'sensitivity', label: 'Sensitivity', type: 'slider', min: 0.4, max: 2.4, step: 0.05, default: 1.3, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'opacity', label: 'Opacity', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 0.95, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    baseColor: '#ffd6cb',
    accentColor: '#ff5247',
    rings: 24,
    speed: 0.35,
    spread: 1,
    sensitivity: 1.3,
    opacity: 0.95,
  },
  draw(frame) {
    const { ctx, width, height, audio, time, reduceMotion } = frame;
    const base = colour(frame, 'baseColor', '#e7e7ea');
    const accent = colour(frame, 'accentColor', '#9db4ff');
    const rings = Math.round(readNumber(frame.config, 'rings', 14));
    const speed = readNumber(frame.config, 'speed', 0.35);
    const spread = readNumber(frame.config, 'spread', 1);
    const sensitivity = readNumber(frame.config, 'sensitivity', 1.3);
    const opacity = readNumber(frame.config, 'opacity', 0.95);
    const clock = reduceMotion ? 0 : time;
    const cx = width / 2;
    const cy = height / 2;
    const min = Math.min(width, height);
    const phase = (clock * (0.25 + speed * 1.4)) % 1;

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';

    // Corners of each depth ring, projected toward the centre.
    const ringScale = (depth: number) => 1 / (0.08 + depth * 1.55);
    for (let ring = 0; ring < rings; ring += 1) {
      const depth = (ring + phase) / rings; // 0 near, 1 far
      const scale = ringScale(depth);
      const halfW = min * 0.42 * spread * scale * 0.55;
      const halfH = min * 0.3 * spread * scale * 0.55;
      const fog = Math.pow(1 - depth, 1.35) * 0.9 + 0.06;
      const grade = Math.pow(1 - depth, 1.1);
      const ringColour = grade > 0.55 ? base : accent;
      const dotSize = Math.max(0.8, min * 0.0038 * (0.4 + grade * 1.6));

      // Perimeter lattice: six points per edge, corners shared.
      const points: Array<[number, number]> = [];
      const perEdge = 12;
      for (let i = 0; i < perEdge; i += 1) points.push([-halfW + (2 * halfW * i) / perEdge, -halfH]);
      for (let i = 0; i < perEdge; i += 1) points.push([halfW, -halfH + (2 * halfH * i) / perEdge]);
      for (let i = 0; i < perEdge; i += 1) points.push([halfW - (2 * halfW * i) / perEdge, halfH]);
      for (let i = 0; i < perEdge; i += 1) points.push([-halfW, halfH - (2 * halfH * i) / perEdge]);

      for (let point = 0; point < points.length; point += 1) {
        const [px, py] = points[point]!;
        const ripple = Math.sin(depth * 14 - clock * 2.2 + point * 0.4) * min * 0.008 * (1 - depth) * (0.4 + audio.bass * sensitivity);
        ctx.fillStyle = withAlpha(ringColour, fog * (0.45 + audio.level * 0.5));
        ctx.beginPath();
        ctx.arc(cx + px + ripple, cy + py + ripple, dotSize, 0, Math.PI * 2);
        ctx.fill();
      }

      // Woven lattice: the ring outline plus radial strands to the next depth.
      if (ring < rings - 1) {
        const nextScale = ringScale((ring + 1 + phase) / rings) / scale;
        ctx.strokeStyle = withAlpha(ringColour, fog * 0.22);
        ctx.lineWidth = Math.max(0.5, min * 0.0009);
        ctx.beginPath();
        for (let point = 0; point < points.length; point += 1) {
          const [px, py] = points[point]!;
          const [nx, ny] = points[(point + 1) % points.length]!;
          ctx.moveTo(cx + px, cy + py);
          ctx.lineTo(cx + nx, cy + ny);
        }
        ctx.stroke();
        ctx.strokeStyle = withAlpha(ringColour, fog * 0.12);
        for (let point = 0; point < points.length; point += 1) {
          const [px, py] = points[point]!;
          ctx.beginPath();
          ctx.moveTo(cx + px, cy + py);
          ctx.lineTo(cx + px * nextScale, cy + py * nextScale);
          ctx.stroke();
        }
      }
    }

    // Glowing mouth at the far end of the corridor.
    const mouth = min * (0.035 + audio.bass * 0.05 * sensitivity);
    const mouthGradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, mouth * 3));
    mouthGradient.addColorStop(0, withAlpha(base, 0.85));
    mouthGradient.addColorStop(0.4, withAlpha(accent, 0.4));
    mouthGradient.addColorStop(1, withAlpha(accent, 0));
    ctx.fillStyle = mouthGradient;
    ctx.fillRect(cx - mouth * 3, cy - mouth * 3, mouth * 6, mouth * 6);
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  },
};

export const SUITE_VISUALISERS: VisualiserRenderer[] = [
  plasmaEye,
  energyWave,
  halftoneOrb,
  radialOpArt,
  solarRing,
  capsule,
  fluidAurora,
  vinyl,
  latticeTunnel,
];
