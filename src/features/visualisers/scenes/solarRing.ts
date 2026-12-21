import { shaderScene } from '../shader';
import { FRAGMENT } from '../shaders/solarRing';

export const solarRing = shaderScene({
  id: 'ring',
  name: 'Solar Ring',
  description: 'A magenta sun disc with an incandescent orange rim.',
  category: 'Rings & Ripples',
  fragment: FRAGMENT,
  uniforms: ['uRes', 'uT', 'uBass', 'uMid', 'uBeat'],
  defaults: {},
  controls: [],
  draw({ gl, loc, time, audio, width, height }) {
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform1f(loc.uT, time);
    gl.uniform1f(loc.uBass, audio.bass);
    gl.uniform1f(loc.uMid, audio.mid);
    gl.uniform1f(loc.uBeat, audio.beat);
  },
});
