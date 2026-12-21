import { shaderScene } from '../shader';
import { OpArtFS, OrbFS, SpikesFS } from '../shaders/greySet';

export const greyOpArt = shaderScene({
  id: 'grey-opart',
  name: 'Radial Op-Art',
  description: 'A lattice of hand-drawn grey rings that flex with the beat.',
  category: 'Gradients',
  fragment: OpArtFS,
  uniforms: ['uRes', 'uT', 'uBass', 'uMid', 'uHigh', 'uDpr'],
  defaults: {},
  controls: [],
  draw({ gl, loc, time, audio, width, height }) {
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform1f(loc.uT, time);
    gl.uniform1f(loc.uBass, audio.bass);
    gl.uniform1f(loc.uMid, audio.mid);
    gl.uniform1f(loc.uHigh, audio.treble);
    gl.uniform1f(loc.uDpr, 1);
  },
});

export const greySpikes = shaderScene({
  id: 'grey-spikes',
  name: 'Spectral Spikes',
  description: 'A radial spectrum burst in hot poster colour.',
  category: 'Light & Spectrum',
  fragment: SpikesFS,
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

export const greyOrb = shaderScene({
  id: 'grey-classic',
  name: 'Grey Orb',
  description: 'A light grey mass of clay, eroded by noise and the low end.',
  category: 'Particles',
  fragment: OrbFS,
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
