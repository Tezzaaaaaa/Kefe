import { shaderScene, n } from '../shader';
import { FRAGMENT } from '../shaders/slowLight';

interface SceneData {
  name: string; swirl: number; warp: number; scale: number; sharp: number; glow: number; grain: number; hue: number;
  orb: number[]; orbCol: number[]; P: number[][]; C: number[][];
}

const SCENES: SceneData[] = [
  { name: 'Ember', swirl: 1.5, warp: 0.24, scale: 1, sharp: 2, glow: 0.5, grain: 1, hue: 30, orb: [0.5, -0.8, 0.7], orbCol: [1, 0.4941, 0.2353], P: [[-0.4, 0.85, 1.7], [0.1, 0.55, 1], [-0.45, -0.1, 1.3], [0.45, -0.25, 1], [0.4, -0.8, 1.2], [-0.1, -0.95, 1]], C: [[0.102, 0.1725, 0.1882], [0.0549, 0.4078, 0.451], [0.3804, 0.2549, 0.2353], [0.8941, 0.1255, 0.1059], [1, 0.4941, 0.2353], [1, 0.4941, 0.2353]] },
  { name: 'Moonrise', swirl: 1.2, warp: 0.2, scale: 1, sharp: 2.1, glow: 0.45, grain: 0.85, hue: 34, orb: [0, 0.15, 0.65], orbCol: [1, 0.6, 0.3], P: [[0, 0.9, 1.9], [-0.35, 0.35, 1], [0.4, 0.2, 1], [0, -0.25, 1.1], [-0.3, -0.8, 1], [0.5, -0.85, 1]], C: [[0.01, 0.01, 0.04], [0.04, 0.16, 0.62], [0.4, 0.78, 0.95], [0.86, 0.8, 0.96], [0.96, 0.7, 0.88], [1, 0.55, 0.25]] },
  { name: 'Dusk Sun', swirl: 1.4, warp: 0.18, scale: 1, sharp: 2, glow: 0.6, grain: 0.6, hue: 32, orb: [0.1, -0.25, 0.6], orbCol: [1, 0.75, 0.3], P: [[0, 0.9, 1], [-0.4, 0.4, 1], [0.35, 0.35, 1], [0.1, -0.05, 1], [0, -0.35, 1.1], [0, -0.95, 1.5]], C: [[0.26, 0.4, 0.78], [0.45, 0.3, 0.7], [0.2, 0.3, 0.7], [0.93, 0.42, 0.68], [1, 0.78, 0.15], [0.12, 0.02, 0.12]] },
  { name: 'Cobalt', swirl: 2.4, warp: 0.22, scale: 1.1, sharp: 1.9, glow: 0, grain: 1.2, hue: 38, orb: [0, 0, 0.6], orbCol: [1, 1, 1], P: [[-0.5, 0.7, 1], [0.45, 0.55, 1], [0, 0.1, 1.5], [-0.35, -0.3, 1], [0.45, -0.5, 1], [-0.1, -0.9, 1]], C: [[0.03, 0.2, 0.68], [0.6, 0.86, 1], [0.02, 0.1, 0.45], [1, 0.95, 0.9], [0.96, 0.42, 0.12], [0.06, 0.32, 0.8]] },
  { name: 'Peach', swirl: 2.2, warp: 0.26, scale: 1, sharp: 2, glow: 0.2, grain: 1.1, hue: 34, orb: [-0.1, 0.05, 0.6], orbCol: [1, 0.7, 0.5], P: [[-0.4, 0.6, 1], [0.35, 0.45, 1], [0, 0, 1.6], [-0.35, -0.5, 1], [0.4, -0.65, 1], [0, 0.95, 1]], C: [[1, 0.52, 0.6], [0.1, 0.62, 0.56], [0.03, 0.09, 0.1], [0.97, 0.3, 0.25], [1, 0.62, 0.1], [0.96, 0.9, 0.75]] },
];

const UNIFORMS = ['uRes', 'uUnit', 'uDpr', 'uT', 'uExp', 'uSwirl', 'uWarp', 'uScale', 'uSharp', 'uGlow', 'uGrain', 'uP', 'uCol', 'uOrb', 'uOrbCol'] as const;

export const slowLight = shaderScene({
  id: 'slow-light',
  name: 'Slow Light',
  description: 'Ultra-slow luminous washes from the KEFE light engine.',
  category: 'Gradients',
  fragment: FRAGMENT,
  uniforms: UNIFORMS,
  opacity: 0.92,
  defaults: { scene: 'Ember' },
  controls: [
    { key: 'scene', label: 'Scene', type: 'select', default: 'Ember', options: SCENES.map((scene) => ({ value: scene.name, label: scene.name })) },
    { key: 'grain', label: 'Film grain', type: 'slider', min: 0, max: 1.6, step: 0.05, default: 1, format: (v: number) => v.toFixed(2) + '×' },
    { key: 'reactivity', label: 'Audio reactivity', type: 'slider', min: 0, max: 3, step: 0.05, default: 1.8, format: (v: number) => v.toFixed(2) + '×' },
  ],
  draw({ gl, loc, config, time, audio, width, height }) {
    const name = typeof config.scene === 'string' ? config.scene : 'Ember';
    const scene = SCENES.find((item) => item.name === name) ?? SCENES[0]!;
    const react = n(config, 'reactivity', 1.8);
    const grain = n(config, 'grain', 1);
    const bass = audio.bass, low = audio.mid, mid = audio.mid, level = audio.level;
    const unit = Math.min(width, height) * (width < height ? 1 : 0.85);
    const aspect = Math.max(1, width / unit);
    const t = time;
    const points = new Float32Array(18);
    const colours = new Float32Array(18);
    for (let i = 0; i < 6; i += 1) {
      const base = scene.P[i]!;
      const amp = 0.2 + 0.05 * (i % 3);
      const band = [bass, low, mid, audio.treble][i % 4] ?? 0;
      points[i * 3] = (base[0]! + amp * Math.sin(t * (0.1 + 0.031 * i) + i * 1.7) * (1 + 0.5 * react * bass)) * aspect;
      points[i * 3 + 1] = base[1]! + amp * 1.25 * Math.cos(t * (0.08 + 0.027 * i) + i * 2.3) * (1 + 0.5 * react * bass);
      points[i * 3 + 2] = base[2]! * (1 + react * 0.6 * (band - 0.4));
      const c = scene.C[i]!;
      colours[i * 3] = c[0]!;
      colours[i * 3 + 1] = c[1]!;
      colours[i * 3 + 2] = c[2]!;
    }
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform1f(loc.uUnit, unit);
    gl.uniform1f(loc.uDpr, 1);
    gl.uniform1f(loc.uT, t);
    gl.uniform1f(loc.uExp, 1 + react * 0.06 * (level - 0.4));
    gl.uniform1f(loc.uSwirl, scene.swirl * (1 + react * 0.6 * (low - 0.3)));
    gl.uniform1f(loc.uWarp, Math.max(0, scene.warp * (1 + react * 0.6 * (bass - 0.35))));
    gl.uniform1f(loc.uScale, scene.scale);
    gl.uniform1f(loc.uSharp, scene.sharp);
    gl.uniform1f(loc.uGlow, scene.glow * 0.75 * (0.8 + react * 0.5 * level));
    gl.uniform1f(loc.uGrain, scene.grain * grain);
    gl.uniform3fv(loc.uP, points);
    gl.uniform3fv(loc.uCol, colours);
    gl.uniform3f(loc.uOrb, (scene.orb[0]! + 0.05 * Math.sin(t * 0.07)) * aspect, scene.orb[1]! + 0.04 * Math.cos(t * 0.06), scene.orb[2]! * (1 + react * 0.25 * (level - 0.4)));
    gl.uniform3f(loc.uOrbCol, scene.orbCol[0]!, scene.orbCol[1]!, scene.orbCol[2]!);
  },
});
