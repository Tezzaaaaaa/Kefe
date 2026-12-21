import { shaderScene, n } from '../shader';
import { FRAGMENT } from '../shaders/ethereal';

const FLOWS = [
  { value: 'mesh', label: 'Mesh' },
  { value: 'aurora', label: 'Aurora' },
  { value: 'warp', label: 'Warp' },
  { value: 'panels', label: 'Panels' },
];
const FINISHES = [
  { value: 'clean', label: 'Clean' },
  { value: 'grain', label: 'Grain' },
  { value: 'holo', label: 'Holo' },
  { value: 'prism', label: 'Prism' },
];
const FLOW: Record<string, number> = { mesh: 0, aurora: 1, warp: 2, panels: 3 };
const FINISH: Record<string, number> = { clean: 0, grain: 1, holo: 2, prism: 3 };

export const etherealMorph = shaderScene({
  id: 'ethereal-morph',
  name: 'Ethereal Morph',
  description: 'Swirling mesh-gradient aurora with warped, drifting colour points.',
  category: 'Gradients',
  fragment: FRAGMENT,
  uniforms: ['R', 'T', 'H', 'M', 'F'],
  defaults: { flow: 'mesh', finish: 'clean', hue: 180 },
  controls: [
    { key: 'flow', label: 'Style', type: 'select', default: 'mesh', options: FLOWS },
    { key: 'finish', label: 'Finish', type: 'select', default: 'clean', options: FINISHES },
    { key: 'hue', label: 'Spectrum', type: 'slider', min: 0, max: 360, step: 1, default: 180, format: (v: number) => `H ${Math.round(v)}°` },
  ],
  draw({ gl, loc, config, time, audio, width, height }) {
    const flow = typeof config.flow === 'string' ? FLOW[config.flow] ?? 0 : 0;
    const finish = typeof config.finish === 'string' ? FINISH[config.finish] ?? 0 : 0;
    const t = time * (1 + audio.mid * 0.8 + audio.beat * 0.5);
    gl.uniform2f(loc.R, width, height);
    gl.uniform1f(loc.T, t);
    gl.uniform1f(loc.H, n(config, 'hue', 180) / 360);
    gl.uniform1f(loc.M, flow);
    gl.uniform1f(loc.F, finish);
  },
});
