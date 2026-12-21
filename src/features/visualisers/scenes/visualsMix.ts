import { shaderScene, n } from '../shader';
import { FRAGMENT } from '../shaders/visualsMix';

const LOOKS = [
  { value: 'dust', label: 'Green Dust' },
  { value: 'darkglass', label: 'Dark Glass' },
  { value: 'satin', label: 'Blue Satin' },
];
const FLOW: Record<string, number> = { dust: 0, darkglass: 1, satin: 2 };
const FINISH: Record<string, number> = { clean: 0, grain: 1, holo: 2, prism: 3 };

export const greenDust = shaderScene({
  id: 'green-dust',
  name: 'Green Dust',
  description: 'Emerald dust nebula — bass-swelling rings, spectral sparkle and shockwaves on the kick.',
  category: 'Gradients',
  fragment: FRAGMENT,
  uniforms: ['R', 'T', 'H', 'M', 'F', 'au', 'uBeat', 'uLvl', 'uSpA', 'uSpB'],
  opacity: 0.85,
  defaults: { look: 'dust', hue: 180, finish: 'clean' },
  controls: [
    { key: 'look', label: 'Look', type: 'select', default: 'dust', options: LOOKS },
    { key: 'hue', label: 'Spectrum tint', type: 'slider', min: 0, max: 360, step: 1, default: 180, format: (v: number) => `${Math.round(v)}°` },
  ],
  draw({ gl, loc, config, time, audio, width, height }) {
    const bass = audio.bass;
    const low = audio.mid;
    const mid = audio.mid;
    const hi = audio.treble;
    const r = n(config, 'intensity', 1);
    const flow = typeof config.look === 'string' ? FLOW[config.look] ?? 0 : 0;
    const finish = typeof config.finish === 'string' ? FINISH[config.finish] ?? 0 : 0;
    const bands = audio.spectrum;
    const band = (at: number) => bands[Math.min(bands.length - 1, Math.floor(at * bands.length))] ?? 0;
    gl.uniform2f(loc.R, width, height);
    gl.uniform1f(loc.T, time + 7);
    gl.uniform1f(loc.H, n(config, 'hue', 180) / 360);
    gl.uniform1f(loc.M, flow);
    gl.uniform1f(loc.F, finish);
    gl.uniform3f(loc.au, Math.min(1.2, bass * r), Math.min(1.2, (mid * 0.6 + low * 0.4) * r), Math.min(1.2, (hi * 0.5 + mid * 0.5) * 2 * r));
    gl.uniform1f(loc.uBeat, Math.min(1, audio.beat * Math.min(1.6, r)));
    gl.uniform1f(loc.uLvl, Math.min(1, ((bass + low + mid + hi) / 4) * r * 1.5));
    gl.uniform4f(loc.uSpA, band(0.08) * r, band(0.18) * r, band(0.3) * r, band(0.42) * r);
    gl.uniform4f(loc.uSpB, band(0.58) * r, band(0.76) * r, band(0.9) * r, 0);
  },
});
