import { shaderScene, n } from '../shader';
import { FRAGMENT as FILAMENT } from '../shaders/filamentFlow';
import { FRAGMENT as DOTS } from '../shaders/gradientDots';

export const filamentFlow = shaderScene({
  id: 'filament-flow',
  name: 'Filament Flow',
  description: 'Light filaments tracing curl-noise currents across the frame.',
  category: 'Fluid & Ink',
  fragment: FILAMENT,
  uniforms: ['R', 'T', 'B', 'M', 'H', 'D'],
  defaults: { detail: 0.5 },
  controls: [
    { key: 'detail', label: 'Detail', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.5, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'gain', label: 'Audio gain', type: 'slider', min: 0.5, max: 3, step: 0.05, default: 1.5, format: (v: number) => `${v.toFixed(2)}×` },
  ],
  draw({ gl, loc, config, time, audio, width, height }) {
    const gain = n(config, 'gain', 1.5);
    const bass = Math.pow(audio.bass, 1.4) * gain;
    const mid = audio.mid * gain * 1.3;
    const high = audio.treble * gain * 2;
    gl.uniform2f(loc.R, width, height);
    gl.uniform1f(loc.T, time * (1 + bass * 0.6));
    gl.uniform1f(loc.B, bass);
    gl.uniform1f(loc.M, mid);
    gl.uniform1f(loc.H, high);
    gl.uniform1f(loc.D, 1.2 + n(config, 'detail', 0.5) * 3.4);
  },
});

export const gradientDots = shaderScene({
  id: 'gradient-dots',
  name: 'Gradient Dots',
  description: 'Dot-matrix gradient field pulsing to the spectrum.',
  category: 'Gradients',
  fragment: DOTS,
  uniforms: ['R', 'T', 'B', 'M', 'H', 'D'],
  defaults: { detail: 0.5 },
  controls: [
    { key: 'detail', label: 'Dot size', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.5, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'gain', label: 'Audio gain', type: 'slider', min: 0.5, max: 3, step: 0.05, default: 1.5, format: (v: number) => `${v.toFixed(2)}×` },
  ],
  draw({ gl, loc, config, time, audio, width, height }) {
    const gain = n(config, 'gain', 1.5);
    const bass = Math.pow(audio.bass, 1.4) * gain;
    const mid = audio.mid * gain * 1.3;
    const high = audio.treble * gain * 2;
    gl.uniform2f(loc.R, width, height);
    gl.uniform1f(loc.T, time * (1 + bass * 0.6));
    gl.uniform1f(loc.B, bass);
    gl.uniform1f(loc.M, mid);
    gl.uniform1f(loc.H, high);
    gl.uniform1f(loc.D, (6 + n(config, 'detail', 0.5) * 16) * 2);
  },
});
