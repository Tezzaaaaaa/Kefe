import type { AudioBands } from '@/engine/contracts';
import { shaderScene, n } from '../shader';
import { FRAGMENT as THIN_FILM } from '../shaders/thinFilm';
import { FRAGMENT as FLUID_AURORA } from '../shaders/fluidAurora';

const BANDS = [0, 2, 5, 9, 15, 23, 34, 47, 64];

function eightBands(audio: AudioBands): Float32Array {
  const out = new Float32Array(8);
  for (let k = 0; k < 8; k += 1) {
    const from = BANDS[k]!;
    const to = BANDS[k + 1]!;
    let sum = 0;
    for (let i = from; i < to; i += 1) sum += audio.spectrum[i] ?? 0;
    out[k] = Math.min(1, Math.pow(Math.max(0, sum / Math.max(1, to - from)) * 1.25, 0.9));
  }
  return out;
}

const FILM_PALETTES: Record<string, number> = { classic: 0, oil: 1, pearl: 2 };

export const thinFilm = shaderScene({
  id: 'thin-film',
  name: 'Thin Film',
  description: 'Oil-slick interference shimmer, phase-driven and prismatic.',
  category: 'Fluid & Ink',
  fragment: THIN_FILM,
  uniforms: ['R', 'T', 'B', 'K', 'Bands', 'Grain', 'Frame', 'Px', 'Pal', 'Bloom', 'Sp'],
  defaults: { palette: 'classic', bands: 3.2, grain: 50 },
  controls: [
    {
      key: 'palette',
      label: 'Palette',
      type: 'select',
      default: 'classic',
      options: [
        { value: 'classic', label: 'Classic' },
        { value: 'oil', label: 'Oil Slick' },
        { value: 'pearl', label: 'Pearl' },
      ],
    },
    { key: 'bands', label: 'Bands', type: 'slider', min: 1.5, max: 9, step: 0.1, default: 3.2, format: (v: number) => v.toFixed(1) },
    { key: 'grain', label: 'Grain', type: 'slider', min: 0, max: 120, step: 1, default: 50, format: (v: number) => String(Math.round(v)) },
  ],
  draw({ gl, loc, config, time, audio, width, height }) {
    const bands = eightBands(audio);
    const react = n(config, 'intensity', 1);
    for (let i = 0; i < 8; i += 1) bands[i] = (bands[i] ?? 0) * react;
    gl.uniform2f(loc.R, width, height);
    gl.uniform1f(loc.T, time * 0.55 + audio.level * 0.4);
    gl.uniform1f(loc.B, audio.bass * react);
    gl.uniform1f(loc.K, audio.beat * react);
    gl.uniform1f(loc.Bands, n(config, 'bands', 3.2));
    gl.uniform1f(loc.Grain, n(config, 'grain', 50));
    gl.uniform1f(loc.Frame, 1);
    gl.uniform1f(loc.Px, Math.max(1, Math.round(height / 300)));
    gl.uniform1f(loc.Pal, FILM_PALETTES[typeof config.palette === 'string' ? config.palette : 'classic'] ?? 0);
    gl.uniform1f(loc.Bloom, 1);
    gl.uniform1fv(loc.Sp, bands);
  },
});

const AURORA_PALETTES: Record<string, number[][]> = {
  solar: [[0.07, 0.04, 0.12], [0.43, 0.07, 0.34], [0.9, 0.15, 0.35], [1, 0.48, 0.12], [1, 0.78, 0.5], [1, 0.95, 0.82]],
  dusk: [[0.02, 0.01, 0.08], [0.17, 0.1, 0.5], [0.55, 0.25, 0.95], [0.94, 0.33, 0.62], [1, 0.7, 0.48], [1, 0.94, 0.84]],
  lagoon: [[0.01, 0.03, 0.07], [0.04, 0.25, 0.45], [0.08, 0.56, 0.85], [0.21, 0.9, 0.75], [0.66, 0.96, 0.82], [0.95, 1, 0.94]],
  emerald: [[0.01, 0.04, 0.05], [0.04, 0.24, 0.19], [0.08, 0.63, 0.42], [0.3, 0.88, 0.58], [0.72, 1, 0.84], [0.95, 1, 0.97]],
};

export const fluidAurora = shaderScene({
  id: 'fluid-aurora',
  name: 'Fluid Aurora',
  description: 'Liquid light field — bass-swell haloes, iridescent contours and film-bloom highlights.',
  category: 'Gradients',
  fragment: FLUID_AURORA,
  uniforms: ['R', 'T', 'Bloom', 'En', 'Bass', 'Hi', 'Kick', 'Sp', 'P0', 'P1', 'P2', 'P3', 'P4', 'P5'],
  defaults: { palette: 'solar', bloom: 0.6 },
  controls: [
    {
      key: 'palette',
      label: 'Palette',
      type: 'select',
      default: 'solar',
      options: [
        { value: 'solar', label: 'Solar' },
        { value: 'dusk', label: 'Dusk' },
        { value: 'lagoon', label: 'Lagoon' },
        { value: 'emerald', label: 'Emerald' },
      ],
    },
    { key: 'bloom', label: 'Bloom / glow', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  draw({ gl, loc, config, time, audio, width, height }) {
    const bands = eightBands(audio);
    const react = n(config, 'intensity', 1);
    for (let i = 0; i < 8; i += 1) bands[i] = (bands[i] ?? 0) * react * 0.9;
    const palette = AURORA_PALETTES[typeof config.palette === 'string' ? config.palette : 'solar'] ?? AURORA_PALETTES.solar!;
    gl.uniform2f(loc.R, width, height);
    gl.uniform1f(loc.T, time * 0.55 + audio.level * 0.9);
    gl.uniform1f(loc.Bloom, n(config, 'bloom', 0.6));
    gl.uniform1f(loc.En, audio.level * react);
    gl.uniform1f(loc.Bass, audio.bass * react);
    gl.uniform1f(loc.Hi, audio.treble * react);
    gl.uniform1f(loc.Kick, audio.beat);
    gl.uniform1fv(loc.Sp, bands);
    ([loc.P0, loc.P1, loc.P2, loc.P3, loc.P4, loc.P5] as WebGLUniformLocation[]).forEach((location, index) => {
      const colour = palette[index]!;
      gl.uniform3f(location, colour[0]!, colour[1]!, colour[2]!);
    });
  },
});
