import { shaderScene, n } from '../shader';
import { FRAGMENT } from '../shaders/silkRoad';

const PRESETS = {
  chromatica: { hue: 180, volume: 2.2, warp: 5.2, speed: 0.003, visc: 2.95, tilt: -0.95, rot: 80, scale: 0.45, fov: 0.85, sheen: 2, fog: 1.35, ambient: 0.05, grain: 0, light: 61, mode: 0.9, holo: 3 },
  carrie: { hue: 360, volume: 2.9, warp: 5.4, speed: 0.01, visc: 2.9, tilt: 1.35, rot: 124, scale: 0.2, fov: 1.85, sheen: 2, fog: 0.5, ambient: 0.85, grain: 0.02, light: 102, mode: 3, holo: 5 },
  katara: { hue: 190, volume: 2.5, warp: 4.8, speed: 0.01, visc: 2.2, tilt: 0.5, rot: 120, scale: 0.6, fov: 1.3, sheen: 2, fog: 0.5, ambient: 0.8, grain: 0, light: 180, mode: 1.5, holo: 6 },
  iridizon: { hue: 180, volume: 2.7, warp: 4.8, speed: 0.003, visc: 2.27, tilt: 1.03, rot: 154, scale: 0.85, fov: 0.65, sheen: 1.85, fog: 0.6, ambient: 0.95, grain: 0.02, light: 72, mode: 1, holo: 2 },
  lumina: { hue: 180, volume: 0.5, warp: 4.7, speed: 0.015, visc: 3, tilt: 0.89, rot: 251, scale: 0.2, fov: 0.7, sheen: 1.85, fog: 0, ambient: 0.8, grain: 0.14, light: 160, mode: 1, holo: 1 },
  manuka: { hue: 30, volume: 2.3, warp: 6, speed: 0.005, visc: 3, tilt: 1.75, rot: 98, scale: 0.15, fov: 2, sheen: 1.8, fog: 0.05, ambient: 1, grain: 0, light: 21, mode: 0, holo: 4 },
} as const;

type PaletteId = keyof typeof PRESETS;

export const silkRoad = shaderScene({
  id: 'silk-road',
  name: 'Silk Road',
  description: 'Volumetric paint folds under a raking light with six studio palettes.',
  category: 'Fluid & Ink',
  fragment: FRAGMENT,
  uniforms: ['R', 'T', 'VOLUME', 'WARP', 'HUE', 'VISC', 'TILT', 'ROT', 'SCALE', 'FOV', 'SHEEN', 'FOG', 'AMBIENT', 'GRAIN', 'LIGHT_ANGLE', 'MODE', 'HOLO_TYPE'],
  opacity: 0.85,
  defaults: { palette: 'chromatica' },
  controls: [
    {
      key: 'palette',
      label: 'Palette',
      type: 'select',
      default: 'chromatica',
      options: [
        { value: 'chromatica', label: 'Chromatica' },
        { value: 'carrie', label: 'Carrie' },
        { value: 'katara', label: 'Katara' },
        { value: 'iridizon', label: 'Iridizon' },
        { value: 'lumina', label: 'Lumina' },
        { value: 'manuka', label: 'Manuka' },
      ],
    },
    {
      key: 'reactivity',
      label: 'Audio reactivity',
      type: 'slider',
      min: 0,
      max: 3,
      step: 0.05,
      default: 1.7,
      format: (value: number) => `${value.toFixed(2)}×`,
    },
  ],
  draw({ gl, loc, config, time, audio, width, height }) {
    const id = (typeof config.palette === 'string' && config.palette in PRESETS ? config.palette : 'chromatica') as PaletteId;
    const p = PRESETS[id];
    const react = n(config, 'reactivity', 1.7) * n(config, 'intensity', 1);
    const bass = audio.bass * 0.5 + audio.mid * 0.5;
    const t = time * 10 * p.speed * (1 + react * 0.8 * bass);
    gl.uniform2f(loc.R, width, height);
    gl.uniform1f(loc.T, t);
    gl.uniform1f(loc.VOLUME, p.volume * (1 + react * 0.12 * audio.bass));
    gl.uniform1f(loc.WARP, p.warp);
    gl.uniform1f(loc.HUE, p.hue / 360);
    gl.uniform1f(loc.VISC, p.visc);
    gl.uniform1f(loc.TILT, p.tilt);
    gl.uniform1f(loc.ROT, p.rot);
    gl.uniform1f(loc.SCALE, p.scale);
    gl.uniform1f(loc.FOV, p.fov);
    gl.uniform1f(loc.SHEEN, p.sheen * (1 + react * 0.25 * audio.treble));
    gl.uniform1f(loc.FOG, p.fog);
    gl.uniform1f(loc.AMBIENT, p.ambient);
    gl.uniform1f(loc.GRAIN, p.grain);
    gl.uniform1f(loc.LIGHT_ANGLE, p.light);
    gl.uniform1f(loc.MODE, p.mode);
    gl.uniform1i(loc.HOLO_TYPE, p.holo);
  },
});
