/**
 * Audio-reactive visualiser renderers.
 *
 * All renderers read `frame.audio`, which is populated from a real
 * AnalyserNode during playback (or a quiet idle signal when no audio is
 * attached). Nothing here fakes a signal.
 */
import type { VisualiserRenderer } from '@/engine/contracts';
import { MOJI_VISUALISER } from './moji';
import {
  drawPremiumBloom,
  drawPremiumLattice,
  drawPremiumParticles,
  drawPremiumRadial,
  drawPremiumSpectrum,
  drawPremiumWaveform,
} from './premium';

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
  draw: drawPremiumSpectrum,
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
  draw: drawPremiumRadial,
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
  draw: drawPremiumLattice,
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
  draw: drawPremiumParticles,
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
  draw: drawPremiumWaveform,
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
  draw: drawPremiumBloom,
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
  MOJI_VISUALISER,
];
