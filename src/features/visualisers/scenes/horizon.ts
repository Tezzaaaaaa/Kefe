import { shaderScene } from '../shader';
import { FRAGMENT } from '../shaders/horizon';

export const horizon = shaderScene({
  id: 'horizon',
  name: 'Horizon',
  description: 'Split-horizon mirror of sun-glow over a still sea.',
  category: 'Rings & Ripples',
  fragment: FRAGMENT,
  uniforms: ['u_resolution', 'u_time', 'u_bass', 'u_mid', 'u_high', 'u_static', 'u_grain'],
  defaults: {},
  controls: [
    { key: 'grain', label: 'Film grain', type: 'switch', default: true },
  ],
  draw({ gl, loc, config, time, audio, width, height }) {
    gl.uniform2f(loc.u_resolution, width, height);
    gl.uniform1f(loc.u_time, time);
    gl.uniform1f(loc.u_bass, audio.bass);
    gl.uniform1f(loc.u_mid, audio.mid);
    gl.uniform1f(loc.u_high, audio.treble);
    gl.uniform1f(loc.u_static, 0);
    gl.uniform1f(loc.u_grain, config.grain === false ? 0 : 1);
  },
});
