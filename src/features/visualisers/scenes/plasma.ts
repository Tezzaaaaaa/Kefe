import { shaderScene } from '../shader';
import { EyeFS, WaveFS } from '../shaders/plasma';

export const plasmaEye = shaderScene({
  id: 'plasma-eye',
  name: 'Plasma Eye',
  description: 'A magenta iris ringed with electric green plasma.',
  category: 'Light & Spectrum',
  fragment: EyeFS,
  uniforms: ['uRes', 'uT', 'uBass', 'uMid', 'uHigh', 'uBeat'],
  defaults: {},
  controls: [],
  draw({ gl, loc, time, audio, width, height }) {
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform1f(loc.uT, time);
    gl.uniform1f(loc.uBass, audio.bass);
    gl.uniform1f(loc.uMid, audio.mid);
    gl.uniform1f(loc.uHigh, audio.treble);
    gl.uniform1f(loc.uBeat, audio.beat);
  },
});

export const plasmaWave = shaderScene({
  id: 'plasma-wave',
  name: 'Energy Wave',
  description: 'An oscilloscope trace trailing spectral ghost ribbons.',
  category: 'Light & Spectrum',
  fragment: WaveFS,
  uniforms: ['uRes', 'uT', 'uBass', 'uMid', 'uHigh', 'uBeat', 'uLevel'],
  defaults: {},
  controls: [],
  draw({ gl, loc, time, audio, width, height }) {
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform1f(loc.uT, time);
    gl.uniform1f(loc.uBass, audio.bass);
    gl.uniform1f(loc.uMid, audio.mid);
    gl.uniform1f(loc.uHigh, audio.treble);
    gl.uniform1f(loc.uBeat, audio.beat);
    gl.uniform1f(loc.uLevel, audio.level);
  },
});
