import { n, shaderScene } from '../shader';
import { HOURGLASS_FRAGMENT, MOIRE_FRAGMENT } from '../shaders/hourglass';

type Rgb = readonly [number, number, number];

/**
 * The four palettes from the reference: a neon violet bloom, ice blues, ember
 * oranges and a monochrome ramp.
 */
export const HOURGLASS_PALETTES: Record<string, readonly [Rgb, Rgb, Rgb, Rgb]> = {
  'Neon bloom': [
    [0.2, 0, 0.55],
    [0.42, 0, 1],
    [1, 0.16, 0.8],
    [1, 0.38, 0.31],
  ],
  Ice: [
    [0, 0.1, 0.4],
    [0, 0.45, 1],
    [0.2, 0.9, 1],
    [0.9, 1, 1],
  ],
  Ember: [
    [0.35, 0, 0.05],
    [0.8, 0.05, 0.05],
    [1, 0.5, 0.05],
    [1, 0.9, 0.5],
  ],
  Monochrome: [
    [0.12, 0.12, 0.12],
    [0.38, 0.38, 0.38],
    [0.72, 0.72, 0.72],
    [1, 1, 1],
  ],
};

const PALETTE_OPTIONS = Object.keys(HOURGLASS_PALETTES).map((name) => ({ value: name, label: name }));

const HOURGLASS_UNIFORMS = [
  'uRes',
  'uT',
  'uBass',
  'uMid',
  'uTreb',
  'uLvl',
  'uWidth',
  'uGlow',
  'uCurl',
  'uDetail',
  'uBands',
  'uFlow',
  'uPh',
  'uHue',
  'uPunch',
  'uGain',
  'C0',
  'C1',
  'C2',
  'C3',
] as const;

const palette = (config: Record<string, number | string | boolean>) => {
  const name = typeof config.palette === 'string' ? config.palette : 'Neon bloom';
  return HOURGLASS_PALETTES[name] ?? HOURGLASS_PALETTES['Neon bloom']!;
};

export const hourglassBloom = shaderScene({
  id: 'hourglass-bloom',
  name: 'Hourglass Bloom',
  description:
    'The reference bloom: mirrored violet, magenta and coral petals pinching to a bright vertical seam, breathing with bass, mids and treble.',
  category: 'Gradients',
  fragment: HOURGLASS_FRAGMENT,
  uniforms: HOURGLASS_UNIFORMS,
  defaults: { palette: 'Neon bloom' },
  controls: [
    { key: 'palette', label: 'Palette', type: 'select', default: 'Neon bloom', options: PALETTE_OPTIONS },
    { key: 'width', label: 'Petal width', type: 'slider', min: 0.5, max: 1.8, step: 0.01, default: 1, format: (v: number) => v.toFixed(2) },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'curl', label: 'Curl', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: (v: number) => v.toFixed(2) },
    { key: 'detail', label: 'Fibre detail', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: (v: number) => v.toFixed(2) },
    { key: 'bands', label: 'Gradient bands', type: 'slider', min: 1, max: 8, step: 0.1, default: 3, format: (v: number) => v.toFixed(1) },
    { key: 'flow', label: 'Endless flow', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.75, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'hue', label: 'Hue shift', type: 'slider', min: -180, max: 180, step: 1, default: 0, format: (v: number) => `${Math.round(v)}°` },
    { key: 'punch', label: 'Beat punch', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: (v: number) => v.toFixed(2) },
  ],
  draw({ gl, loc, config, time, audio, width, height }) {
    const colours = palette(config);
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform1f(loc.uT, time);
    gl.uniform1f(loc.uBass, Math.min(audio.bass, 1.2));
    gl.uniform1f(loc.uMid, Math.min(audio.mid, 1.2));
    gl.uniform1f(loc.uTreb, Math.min(audio.treble, 1.2));
    gl.uniform1f(loc.uLvl, Math.min(audio.level, 1.1));
    gl.uniform1f(loc.uWidth, n(config, 'width', 1));
    gl.uniform1f(loc.uGlow, n(config, 'glow', 0.35));
    gl.uniform1f(loc.uCurl, n(config, 'curl', 1));
    gl.uniform1f(loc.uDetail, n(config, 'detail', 1));
    gl.uniform1f(loc.uBands, n(config, 'bands', 3));
    gl.uniform1f(loc.uFlow, n(config, 'flow', 0.75));
    gl.uniform1f(loc.uPh, ((time * 0.12 + audio.bass * 0.06) % 1 + 1) % 1);
    gl.uniform1f(loc.uHue, n(config, 'hue', 0));
    gl.uniform1f(loc.uPunch, n(config, 'punch', 1));
    gl.uniform1f(loc.uGain, n(config, 'intensity', 1));
    gl.uniform3fv(loc.C0, new Float32Array(colours[0]));
    gl.uniform3fv(loc.C1, new Float32Array(colours[1]));
    gl.uniform3fv(loc.C2, new Float32Array(colours[2]));
    gl.uniform3fv(loc.C3, new Float32Array(colours[3]));
  },
});

const MOIRE_UNIFORMS = [
  'uRes',
  'uT',
  'uBass',
  'uMid',
  'uTreb',
  'uLvl',
  'uK',
  'uHue',
  'uPh',
  'uSpread',
  'uGain',
] as const;

export const moireDisc = shaderScene({
  id: 'moire-disc',
  name: 'Moiré Disc',
  description:
    'The reference optical disc: interference rings quantised into a 24-step pixel stipple, tinted cyan, violet and green.',
  category: 'Light & Spectrum',
  fragment: MOIRE_FRAGMENT,
  uniforms: MOIRE_UNIFORMS,
  defaults: {},
  controls: [
    { key: 'density', label: 'Line density', type: 'slider', min: 2, max: 20, step: 0.1, default: 12, format: (v: number) => v.toFixed(1) },
    { key: 'spread', label: 'Focus spread', type: 'slider', min: 0.6, max: 1.4, step: 0.01, default: 1, format: (v: number) => v.toFixed(2) },
    { key: 'hue', label: 'Hue shift', type: 'slider', min: -180, max: 180, step: 1, default: 0, format: (v: number) => `${Math.round(v)}°` },
    { key: 'punch', label: 'Beat punch', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: (v: number) => v.toFixed(2) },
  ],
  draw({ gl, loc, config, time, audio, width, height }) {
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform1f(loc.uT, time);
    gl.uniform1f(loc.uBass, Math.min(audio.bass, 1.2));
    gl.uniform1f(loc.uMid, Math.min(audio.mid, 1.2));
    gl.uniform1f(loc.uTreb, Math.min(audio.treble, 1.2));
    gl.uniform1f(loc.uLvl, Math.min(audio.level, 1.1));
    gl.uniform1f(loc.uK, n(config, 'density', 12) * (1 + 0.04 * Math.min(audio.bass, 1) * n(config, 'punch', 1)));
    gl.uniform1f(loc.uHue, n(config, 'hue', 0));
    gl.uniform1f(loc.uPh, (time * 0.08) % 1);
    gl.uniform1f(loc.uSpread, n(config, 'spread', 1));
    gl.uniform1f(loc.uGain, n(config, 'intensity', 1));
  },
});
