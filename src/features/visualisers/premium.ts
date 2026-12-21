/**
 * Premium paint routines for the classic visualisers.
 *
 * These are deliberately state-free: every detail is derived from the frame
 * time and analyser bands, so previews, scrubbing and recorded export agree
 * exactly and no renderer accumulates hidden history.
 */
import type { FrameBase } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { withAlpha } from '@/engine/text';

interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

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

function noise(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function hexToRgb(hex: string): [number, number, number] {
  const normalised = hex.replace('#', '');
  const full = normalised.length === 3 ? normalised.split('').map((part) => `${part}${part}`).join('') : normalised;
  const value = Number.parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(value)) return [245, 245, 244];
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mix(a: string, b: string, amount: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const t = Math.max(0, Math.min(1, amount));
  return `rgb(${Math.round(ar + (br - ar) * t)},${Math.round(ag + (bg - ag) * t)},${Math.round(ab + (bb - ab) * t)})`;
}

function glowDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colour: string,
  alpha: number,
): void {
  const halo = ctx.createRadialGradient(x, y, 0, x, y, radius * 3.2);
  halo.addColorStop(0, withAlpha(colour, alpha));
  halo.addColorStop(0.4, withAlpha(colour, alpha * 0.42));
  halo.addColorStop(1, withAlpha(colour, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, radius * 3.2, 0, Math.PI * 2);
  ctx.fill();
}

/* ------------------------------------------------------------------ spectrum */

export function drawPremiumSpectrum(frame: FrameBase): void {
  const { ctx, width, height, audio } = frame;
  const region = regionFor(readString(frame.config, 'placement', 'bottom'), width, height, readNumber(frame.config, 'scale', 0.55));
  const count = Math.max(8, Math.round(readNumber(frame.config, 'bars', 40)));
  const sensitivity = readNumber(frame.config, 'sensitivity', 1.2);
  const thickness = readNumber(frame.config, 'thickness', 0.6);
  const mirror = readBoolean(frame.config, 'mirror', true);
  const glow = readNumber(frame.config, 'glow', 0.35);
  const opacity = readNumber(frame.config, 'opacity', 0.85);
  const base = readString(frame.config, 'baseColor', '#f5f5f4');
  const accent = readString(frame.config, 'accentColor', '#e5484d');
  const spectrum = audio.spectrum;
  const gap = region.width / count;
  const barWidth = Math.max(2, gap * Math.min(0.92, thickness));
  const baseline = region.y + region.height * 0.8;
  const plotHeight = region.height * 0.7;
  const reflectionHeight = region.height * 0.2;

  const values: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const normalised = mirror ? Math.abs(i - count / 2) / (count / 2) : i / count;
    const sourceIndex = Math.min(spectrum.length - 1, Math.floor(normalised * spectrum.length));
    values.push(Math.min(1, (spectrum[sourceIndex] ?? 0) * sensitivity));
  }

  ctx.save();
  ctx.globalAlpha = opacity;

  // The analyser casts a soft coloured bloom onto the stage behind the meter.
  const bloom = ctx.createRadialGradient(width * 0.5, baseline, 0, width * 0.5, baseline, region.width * 0.55);
  bloom.addColorStop(0, withAlpha(accent, 0.1 + audio.level * 0.15));
  bloom.addColorStop(0.55, withAlpha(accent, 0.035));
  bloom.addColorStop(1, withAlpha(accent, 0));
  ctx.fillStyle = bloom;
  ctx.fillRect(region.x, region.y - region.height * 0.25, region.width, region.height * 1.5);

  // Fine reticle lines behind the bars.
  ctx.strokeStyle = withAlpha(base, 0.14);
  ctx.lineWidth = Math.max(0.6, width * 0.0006);
  for (let band = 0; band <= 4; band += 1) {
    const y = baseline - (plotHeight * band) / 4;
    ctx.beginPath();
    ctx.moveTo(region.x + region.width * 0.01, y);
    ctx.lineTo(region.x + region.width * 0.99, y);
    ctx.stroke();
  }

  const barGradient = ctx.createLinearGradient(0, baseline, 0, baseline - plotHeight);
  barGradient.addColorStop(0, withAlpha(accent, 0.92));
  barGradient.addColorStop(0.55, withAlpha(mix(accent, base, 0.35), 0.92));
  barGradient.addColorStop(1, withAlpha(base, 0.98));

  for (let pass = 0; pass < 2; pass += 1) {
    const reflection = pass === 1;
    if (reflection) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(region.x, baseline, region.width, reflectionHeight);
      ctx.clip();
      ctx.globalAlpha = opacity * 0.24;
      ctx.translate(0, baseline * 2);
      ctx.scale(1, -1);
    }
    ctx.fillStyle = barGradient;
    ctx.shadowColor = withAlpha(accent, 0.55 * glow);
    ctx.shadowBlur = glow * region.height * 0.32;
    for (let i = 0; i < count; i += 1) {
      const value = values[i] ?? 0;
      const barHeight = Math.max(region.height * 0.012, value * plotHeight);
      const x = region.x + i * gap + (gap - barWidth) / 2;
      const y = baseline - barHeight;
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, Math.min(barWidth * 0.42, 5));
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    if (reflection) ctx.restore();
  }

  // Segmentation + specular peak caps give the meter a physical, hardware feel.
  ctx.shadowBlur = 0;
  for (let i = 0; i < count; i += 1) {
    const value = values[i] ?? 0;
    const barHeight = Math.max(region.height * 0.012, value * plotHeight);
    const x = region.x + i * gap + (gap - barWidth) / 2;
    const y = baseline - barHeight;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let segment = 3; segment < barHeight; segment += 4) {
      ctx.fillRect(x + 1, baseline - segment, barWidth - 2, 1);
    }
    ctx.fillStyle = withAlpha(base, 0.9);
    ctx.shadowColor = withAlpha(accent, 0.8);
    ctx.shadowBlur = barWidth * 0.5;
    ctx.beginPath();
    ctx.roundRect(x, Math.max(region.y, y - 2), barWidth, Math.max(1.4, barWidth * 0.16), 1);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // Mirror axis with end ticks.
  ctx.strokeStyle = withAlpha(base, 0.38);
  ctx.lineWidth = Math.max(1, width * 0.0008);
  ctx.beginPath();
  ctx.moveTo(region.x + region.width * 0.01, baseline + 1);
  ctx.lineTo(region.x + region.width * 0.99, baseline + 1);
  ctx.stroke();
  ctx.fillStyle = withAlpha(accent, 0.9);
  for (const px of [region.x + region.width * 0.01, region.x + region.width * 0.99]) {
    ctx.beginPath();
    ctx.arc(px, baseline + 1, Math.max(1.6, width * 0.0018), 0, Math.PI * 2);
    ctx.fill();
  }

  // The quiet baseline breathes on the kick without adding fake beats.
  if (audio.bass > 0.08) {
    ctx.strokeStyle = withAlpha(accent, 0.3 * audio.bass);
    ctx.lineWidth = Math.max(1, width * 0.0012);
    ctx.beginPath();
    ctx.ellipse(width / 2, baseline, region.width * 0.4, region.height * (0.02 + audio.bass * 0.04), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------------------------------------------------------------- radial arc */

export function drawPremiumRadial(frame: FrameBase): void {
  const { ctx, width, height, audio, time } = frame;
  const base = readString(frame.config, 'baseColor', '#f5f5f4');
  const accent = readString(frame.config, 'accentColor', '#e5484d');
  const scale = readNumber(frame.config, 'scale', 0.5);
  const sensitivity = readNumber(frame.config, 'sensitivity', 1.2);
  const rings = Math.max(1, Math.round(readNumber(frame.config, 'rings', 1)));
  const opacity = readNumber(frame.config, 'opacity', 0.9);
  const speed = readNumber(frame.config, 'rotation', 0.15);
  const rotation = frame.reduceMotion ? 0 : time * speed * 0.5;
  const spectrum = audio.spectrum;
  const points = spectrum.length;
  const cx = width / 2;
  const cy = height / 2;
  const min = Math.min(width, height);
  const baseRadius = min * (0.13 + scale * 0.19);
  const span = min * (0.11 + audio.bass * 0.012);

  ctx.save();
  ctx.globalAlpha = opacity;

  // Wide, low bloom under the instrument.
  const halo = ctx.createRadialGradient(cx, cy, baseRadius * 0.25, cx, cy, baseRadius + span * 2.2);
  halo.addColorStop(0, withAlpha(accent, 0.09 + audio.level * 0.07));
  halo.addColorStop(0.55, withAlpha(accent, 0.025));
  halo.addColorStop(1, withAlpha(accent, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  // The outer minute-track.
  const tickRadius = baseRadius + span * 1.28;
  for (let i = 0; i < 72; i += 1) {
    const angle = (i / 72) * Math.PI * 2 + rotation * 0.4;
    const major = i % 9 === 0;
    const length = min * (major ? 0.018 : 0.008);
    ctx.strokeStyle = withAlpha(base, major ? 0.44 : 0.18);
    ctx.lineWidth = Math.max(1, min * (major ? 0.0024 : 0.0012));
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * tickRadius, cy + Math.sin(angle) * tickRadius);
    ctx.lineTo(cx + Math.cos(angle) * (tickRadius + length), cy + Math.sin(angle) * (tickRadius + length));
    ctx.stroke();
  }

  // Nested analyser arcs.
  for (let ring = 0; ring < rings; ring += 1) {
    const radius = baseRadius + ring * span * 0.42;
    const tone = ring % 2 === 0 ? base : accent;
    for (let i = 0; i < points; i += 1) {
      const value = Math.min(1, (spectrum[i] ?? 0) * sensitivity);
      const angle = (i / points) * Math.PI * 2 + rotation + ring * 0.18;
      const inner = radius + min * 0.016;
      const outer = inner + min * (0.026 + value * 0.1);
      const colour = value > 0.62 ? mix(accent, base, 0.5) : tone;
      ctx.strokeStyle = withAlpha(colour, 0.25 + value * 0.74);
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.6, min * (0.0028 + value * 0.004));
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
    }
  }

  // Dark glass core with a lit rim.
  const coreRadius = baseRadius * (0.9 + audio.beat * 0.035);
  const core = ctx.createRadialGradient(cx, cy - coreRadius * 0.25, 0, cx, cy, coreRadius);
  core.addColorStop(0, withAlpha(accent, 0.22 + audio.bass * 0.18));
  core.addColorStop(0.45, 'rgba(10,10,14,0.88)');
  core.addColorStop(1, 'rgba(4,4,7,0.96)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = withAlpha(base, 0.5);
  ctx.lineWidth = Math.max(1, min * 0.0018);
  ctx.beginPath();
  ctx.arc(cx, cy, coreRadius * 0.985, 0, Math.PI * 2);
  ctx.stroke();

  // Inner hairline ring, an accent satellite, and a beat ring.
  ctx.strokeStyle = withAlpha(accent, 0.34);
  ctx.lineWidth = Math.max(0.8, min * 0.0012);
  ctx.beginPath();
  ctx.arc(cx, cy, coreRadius * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  const satellite = rotation * 1.8;
  const satelliteRadius = coreRadius * 0.84;
  glowDot(ctx, cx + Math.cos(satellite) * satelliteRadius, cy + Math.sin(satellite) * satelliteRadius, min * 0.009, accent, 0.9);
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(cx + Math.cos(satellite) * satelliteRadius, cy + Math.sin(satellite) * satelliteRadius, min * 0.004, 0, Math.PI * 2);
  ctx.fill();

  if (audio.beat > 0.06) {
    ctx.strokeStyle = withAlpha(accent, audio.beat * 0.55);
    ctx.lineWidth = Math.max(1, min * 0.002);
    ctx.beginPath();
    ctx.arc(cx, cy, tickRadius + span * (0.18 + (1 - audio.beat) * 0.2), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/* -------------------------------------------------------------------- lattice */

export function drawPremiumLattice(frame: FrameBase): void {
  const { ctx, width, height, audio, time } = frame;
  const grid = Math.max(6, Math.round(readNumber(frame.config, 'grid', 14)));
  const depth = readNumber(frame.config, 'depth', 1);
  const sensitivity = readNumber(frame.config, 'sensitivity', 1.1);
  const opacity = readNumber(frame.config, 'opacity', 0.7);
  const connect = readBoolean(frame.config, 'lines', true);
  const base = readString(frame.config, 'baseColor', '#e7e7ea');
  const accent = readString(frame.config, 'accentColor', '#9db4ff');
  const travel = frame.reduceMotion ? 0 : time * 0.18;
  const min = Math.min(width, height);
  const cx = width / 2;
  const horizon = height * 0.31;
  const focal = min * 1.3;
  const bass = audio.bass * sensitivity;

  interface Point {
    x: number;
    y: number;
    z: number;
    t: number;
  }
  const points: (Point | null)[] = [];

  for (let row = 0; row < grid; row += 1) {
    const t = row / (grid - 1);
    for (let col = 0; col < grid; col += 1) {
      const gx = (col / (grid - 1) - 0.5) * 2;
      const wave = Math.sin(travel + gx * 2.4 + t * 4.2) * 0.5 + 0.5;
      const lift = Math.sin(travel * 1.4 + gx * 3.1 + t * 6) * 0.5 + 0.5;
      const z = 3.4 - t * 2.45 + Math.sin(gx * 1.7 + t * 2.2 + travel) * 0.22 * depth - bass * lift * 0.3;
      const scale = focal / (focal + z * min * 0.5);
      const spread = width * 0.72 * scale;
      const y = horizon + t * height * 0.56 * (0.28 + 0.72 * scale) - wave * height * 0.02 * depth + (1 - scale) * height * 0.04;
      points.push({ x: cx + gx * spread, y, z, t });
    }
  }

  ctx.save();
  ctx.globalAlpha = opacity;

  // Atmospheric floor wash and horizon.
  const fog = ctx.createLinearGradient(0, horizon - height * 0.12, 0, height);
  fog.addColorStop(0, withAlpha(accent, 0));
  fog.addColorStop(0.42, withAlpha(accent, 0.06 + bass * 0.04));
  fog.addColorStop(1, withAlpha(accent, 0));
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, width, height);
  const horizonGlow = ctx.createLinearGradient(0, 0, width, 0);
  horizonGlow.addColorStop(0, withAlpha(accent, 0));
  horizonGlow.addColorStop(0.5, withAlpha(accent, 0.45));
  horizonGlow.addColorStop(1, withAlpha(accent, 0));
  ctx.strokeStyle = horizonGlow;
  ctx.lineWidth = Math.max(1, min * 0.0018);
  ctx.beginPath();
  ctx.moveTo(width * 0.06, horizon);
  ctx.lineTo(width * 0.94, horizon);
  ctx.stroke();

  const drawLines = (rows: boolean): void => {
    for (let a = 0; a < grid; a += 1) {
      ctx.beginPath();
      let started = false;
      for (let b = 0; b < grid; b += 1) {
        const point = rows ? points[a * grid + b] : points[b * grid + a];
        if (!point) continue;
        if (!started) {
          ctx.moveTo(point.x, point.y);
          started = true;
        } else {
          ctx.lineTo(point.x, point.y);
        }
      }
      ctx.strokeStyle = withAlpha(accent, 0.07 + (rows ? a / grid : 0.6 - a / grid) * 0.12);
      ctx.lineWidth = Math.max(0.5, min * 0.0007);
      ctx.stroke();
    }
  };

  if (connect) {
    drawLines(true);
    drawLines(false);
  }

  points.forEach((point, index) => {
    if (!point) return;
    const value = Math.min(1, (audio.spectrum[index % audio.spectrum.length] ?? 0) * sensitivity);
    const near = 1 - point.z / 3.6;
    const radius = Math.max(0.7, min * 0.0018 * (0.45 + near * 1.4) + value * min * 0.0035);
    const colour = value > 0.45 ? accent : base;
    if (value > 0.55 || near > 0.7) {
      glowDot(ctx, point.x, point.y, radius * 1.2, colour, 0.22 + value * 0.3);
    }
    ctx.fillStyle = withAlpha(colour, 0.35 + near * 0.45);
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Close points get a tiny vertical reflection, grounding the lattice.
    if (near > 0.55) {
      ctx.fillStyle = withAlpha(colour, 0.08);
      ctx.beginPath();
      ctx.arc(point.x, point.y + radius * 4, radius * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.restore();
}

/* ------------------------------------------------------------------ particles */

export function drawPremiumParticles(frame: FrameBase): void {
  const { ctx, width, height, audio, time } = frame;
  const count = Math.max(20, Math.round(readNumber(frame.config, 'count', 90)));
  const spread = readNumber(frame.config, 'spread', 0.9);
  const sensitivity = readNumber(frame.config, 'sensitivity', 1.2);
  const opacity = readNumber(frame.config, 'opacity', 0.8);
  const base = readString(frame.config, 'baseColor', '#f1ede8');
  const accent = readString(frame.config, 'accentColor', '#e0a33b');
  const cx = width / 2;
  const cy = height / 2;
  const min = Math.min(width, height);
  const energy = Math.min(1, (audio.mid * 0.55 + audio.treble * 0.45) * sensitivity);
  const rotation = frame.reduceMotion ? 0 : time * 0.08;
  const radius = min * 0.3 * spread;

  ctx.save();
  ctx.globalAlpha = opacity;

  // Nebula wash and orbital guides.
  const nebula = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.9);
  nebula.addColorStop(0, withAlpha(accent, 0.05 + audio.level * 0.05));
  nebula.addColorStop(0.45, withAlpha(accent, 0.018));
  nebula.addColorStop(1, withAlpha(accent, 0));
  ctx.fillStyle = nebula;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = withAlpha(base, 0.1);
  ctx.lineWidth = Math.max(0.7, min * 0.0008);
  for (let orbit = 0; orbit < 3; orbit += 1) {
    const rx = radius * (1.25 + orbit * 0.23);
    const ry = rx * (0.34 + orbit * 0.035);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, -0.22 + orbit * 0.16, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Fixed, deterministic starfield.
  for (let i = 0; i < 110; i += 1) {
    const x = noise(i * 2.3 + 1) * width;
    const y = noise(i * 4.7 + 9) * height;
    const twinkle = 0.35 + 0.35 * Math.sin(time * (0.5 + noise(i) * 1.2) + i);
    ctx.fillStyle = withAlpha(base, 0.08 + twinkle * 0.22);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.5, min * (0.0007 + noise(i + 3) * 0.0012)), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i += 1) {
    const seed = noise(i * 9.13 + 2);
    const depth = 0.5 + seed * 0.9;
    const angle = seed * Math.PI * 2 + rotation * (0.6 + (i % 5) * 0.12) + time * 0.11;
    const orbit = radius * (0.35 + noise(i * 3.7 + 4) * 0.95) * (1 + energy * 0.1);
    const wobble = Math.sin(time * 0.5 + i * 1.7) * radius * 0.035;
    const x = cx + Math.cos(angle) * orbit * 1.45;
    const y = cy + Math.sin(angle) * orbit * (0.48 + depth * 0.16) + wobble;
    const size = Math.max(1, min * 0.0014 * depth * (0.7 + energy * 0.8));
    const isAccent = i % 7 === 0;
    const colour = isAccent ? accent : base;

    // A short motion trail gives slow drift a sense of exposure.
    const trailAngle = angle - 0.16 - depth * 0.08;
    const trailX = cx + Math.cos(trailAngle) * orbit * 1.45;
    const trailY = cy + Math.sin(trailAngle) * orbit * (0.48 + depth * 0.16) + wobble;
    ctx.strokeStyle = withAlpha(colour, 0.08 + energy * 0.1);
    ctx.lineWidth = size * 0.9;
    ctx.beginPath();
    ctx.moveTo(trailX, trailY);
    ctx.lineTo(x, y);
    ctx.stroke();

    if (isAccent || energy > 0.45) {
      glowDot(ctx, x, y, size, colour, 0.3 + energy * 0.4);
    }
    ctx.fillStyle = withAlpha(colour, 0.4 + seed * 0.35 + energy * 0.2);
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }

  // Core and beat shock.
  glowDot(ctx, cx, cy, min * (0.012 + audio.bass * 0.008), accent, 0.55);
  ctx.fillStyle = withAlpha(base, 0.9);
  ctx.beginPath();
  ctx.arc(cx, cy, min * 0.004, 0, Math.PI * 2);
  ctx.fill();
  if (audio.beat > 0.08) {
    ctx.strokeStyle = withAlpha(accent, audio.beat * 0.4);
    ctx.lineWidth = Math.max(1, min * 0.0018);
    ctx.beginPath();
    ctx.ellipse(cx, cy, radius * (1.1 + (1 - audio.beat) * 0.25), radius * (1.1 + (1 - audio.beat) * 0.25) * 0.36, -0.22, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ waveform */

export function drawPremiumWaveform(frame: FrameBase): void {
  const { ctx, width, height, audio, time } = frame;
  const region = regionFor(readString(frame.config, 'placement', 'bottom'), width, height, 1);
  const sensitivity = readNumber(frame.config, 'sensitivity', 1.2);
  const amplitude = readNumber(frame.config, 'amplitude', 0.45) * sensitivity;
  const opacity = readNumber(frame.config, 'opacity', 0.9);
  const base = readString(frame.config, 'baseColor', '#f5f5f4');
  const accent = readString(frame.config, 'accentColor', '#e5484d');
  const samples = audio.wave.length > 0 ? audio.wave : new Array<number>(128).fill(0.5);
  const mid = region.y + region.height / 2;
  const step = region.width / Math.max(1, samples.length - 1);
  const min = Math.min(width, height);

  ctx.save();
  ctx.globalAlpha = opacity;

  // Scope grid.
  ctx.strokeStyle = withAlpha(base, 0.1);
  ctx.lineWidth = Math.max(0.6, width * 0.0006);
  for (let i = 1; i < 4; i += 1) {
    const y = region.y + (region.height * i) / 4;
    ctx.beginPath();
    ctx.moveTo(region.x, y);
    ctx.lineTo(region.x + region.width, y);
    ctx.stroke();
  }
  for (let i = 1; i < 8; i += 1) {
    const x = region.x + (region.width * i) / 8;
    ctx.beginPath();
    ctx.moveTo(x, region.y);
    ctx.lineTo(x, region.y + region.height);
    ctx.stroke();
  }

  const points: { x: number; y: number }[] = samples.map((sample, index) => ({
    x: region.x + index * step,
    y: mid + (sample * 2 - 1) * region.height * 0.42 * amplitude,
  }));

  const trace = (offset: number, scaleY: number): void => {
    ctx.beginPath();
    points.forEach((point, index) => {
      const y = mid + (point.y - mid) * scaleY + offset;
      if (index === 0) ctx.moveTo(point.x, y);
      else {
        const previous = points[index - 1];
        if (!previous) return;
        const previousY = mid + (previous.y - mid) * scaleY + offset;
        const controlX = (previous.x + point.x) / 2;
        ctx.quadraticCurveTo(previous.x, previousY, controlX, (previousY + y) / 2);
        if (index === points.length - 1) ctx.quadraticCurveTo(point.x, y, point.x, y);
      }
    });
  };

  // Area under the trace.
  trace(0, 1);
  const area = ctx.createLinearGradient(0, region.y, 0, mid);
  area.addColorStop(0, withAlpha(accent, 0.2));
  area.addColorStop(1, withAlpha(accent, 0));
  ctx.save();
  ctx.lineTo(region.x + region.width, mid);
  ctx.lineTo(region.x, mid);
  ctx.closePath();
  ctx.fillStyle = area;
  ctx.fill();
  ctx.restore();

  // Mirror ghost and glow halo.
  ctx.save();
  ctx.globalAlpha *= 0.16;
  trace(region.height * 0.045, 0.55);
  ctx.strokeStyle = withAlpha(accent, 0.8);
  ctx.lineWidth = Math.max(1, width * 0.0014);
  ctx.stroke();
  ctx.restore();

  trace(0, 1);
  ctx.strokeStyle = withAlpha(accent, 0.5);
  ctx.lineWidth = Math.max(4, width * 0.008);
  ctx.shadowColor = withAlpha(accent, 0.9);
  ctx.shadowBlur = min * 0.025;
  ctx.stroke();

  const gradient = ctx.createLinearGradient(region.x, 0, region.x + region.width, 0);
  gradient.addColorStop(0, withAlpha(accent, 0.9));
  gradient.addColorStop(0.35, withAlpha(base, 0.98));
  gradient.addColorStop(0.68, withAlpha(base, 0.98));
  gradient.addColorStop(1, withAlpha(accent, 0.9));
  ctx.strokeStyle = gradient;
  ctx.lineWidth = Math.max(1.4, width * 0.0021);
  ctx.shadowBlur = 0;
  ctx.stroke();

  // Phosphor scan head.
  const head = (frame.reduceMotion ? 0.5 : (time * 0.18) % 1);
  const headIndex = Math.min(points.length - 1, Math.round(head * (points.length - 1)));
  const headPoint = points[headIndex];
  if (headPoint) {
    glowDot(ctx, headPoint.x, headPoint.y, Math.max(1.5, min * 0.006), accent, 0.9);
  }

  // Beat tick on the centre axis.
  if (audio.beat > 0.05) {
    ctx.strokeStyle = withAlpha(accent, 0.25 * audio.beat);
    ctx.lineWidth = Math.max(1, width * 0.001);
    ctx.beginPath();
    ctx.moveTo(region.x, mid);
    ctx.lineTo(region.x + region.width, mid);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------------------------------------------------------------- bloom rings */

export function drawPremiumBloom(frame: FrameBase): void {
  const { ctx, width, height, audio, time } = frame;
  const sensitivity = readNumber(frame.config, 'sensitivity', 1.2);
  const base = readString(frame.config, 'baseColor', '#f5f5f4');
  const accent = readString(frame.config, 'accentColor', '#e5484d');
  const scale = readNumber(frame.config, 'scale', 0.6);
  const thickness = readNumber(frame.config, 'thickness', 1.6);
  const opacity = readNumber(frame.config, 'opacity', 0.8);
  const cx = width / 2;
  const cy = height / 2;
  const min = Math.min(width, height);
  const maxRadius = min * (0.18 + scale * 0.3);
  const weight = Math.max(0.7, thickness * (min / 1920));
  const phase = frame.reduceMotion ? 0 : time;

  ctx.save();
  ctx.globalAlpha = opacity;

  // Restrained halo instead of a full-frame white wash.
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxRadius * 1.55);
  halo.addColorStop(0, withAlpha(accent, 0.055 + audio.level * 0.06 * sensitivity));
  halo.addColorStop(0.5, withAlpha(accent, 0.016));
  halo.addColorStop(1, withAlpha(accent, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  ctx.globalCompositeOperation = 'lighter';

  // Broken orbital rings, each released on its own phase.
  const ringCount = 5;
  for (let ring = 0; ring < ringCount; ring += 1) {
    const local = ((phase / 4.2 + ring / ringCount) % 1 + 1) % 1;
    const radius = maxRadius * (0.22 + local * 0.95);
    const fade = Math.pow(1 - local, 1.6) * (0.4 + audio.beat * 0.55 * sensitivity);
    if (fade <= 0.01) continue;
    const colour = ring % 2 === 0 ? base : accent;
    const spin = phase * (0.05 + ring * 0.018) + ring * 0.8;
    const segments = 3;
    const arc = (Math.PI * 2) / segments;
    ctx.lineCap = 'round';
    for (let segment = 0; segment < segments; segment += 1) {
      const start = spin + segment * arc;
      ctx.strokeStyle = withAlpha(colour, Math.min(0.72, fade));
      ctx.shadowColor = withAlpha(accent, fade);
      ctx.shadowBlur = min * 0.008 * fade;
      ctx.lineWidth = weight * (1.25 - local * 0.65);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, start, start + arc * 0.62);
      ctx.stroke();
    }
  }
  ctx.shadowBlur = 0;

  // Central core: a small lit sphere with a hot specular.
  const coreRadius = maxRadius * 0.2 * (1 + audio.bass * sensitivity * 0.1);
  const core = ctx.createRadialGradient(cx - coreRadius * 0.25, cy - coreRadius * 0.3, 0, cx, cy, coreRadius);
  core.addColorStop(0, withAlpha(base, 0.95));
  core.addColorStop(0.34, withAlpha(accent, 0.8));
  core.addColorStop(0.82, withAlpha(accent, 0.18));
  core.addColorStop(1, withAlpha(accent, 0));
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
  ctx.fill();

  // Orbiting dust.
  for (let i = 0; i < 34; i += 1) {
    const seed = noise(i * 7.1 + 3);
    const angle = frame.reduceMotion ? seed * Math.PI * 2 : seed * Math.PI * 2 + phase * (0.07 + seed * 0.1);
    const orbit = maxRadius * (0.38 + noise(i * 3.4 + 2) * 0.9);
    const size = Math.max(0.6, min * 0.0016 * (0.5 + seed));
    ctx.fillStyle = withAlpha(i % 5 === 0 ? accent : base, 0.1 + seed * 0.35);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(angle) * orbit, cy + Math.sin(angle) * orbit * 0.72, size, 0, Math.PI * 2);
    ctx.fill();
  }

  // Beat flare at the centre.
  if (audio.beat > 0.04) {
    const flare = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxRadius * 0.55);
    flare.addColorStop(0, withAlpha(base, 0.22 * audio.beat));
    flare.addColorStop(1, withAlpha(base, 0));
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(cx, cy, maxRadius * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
