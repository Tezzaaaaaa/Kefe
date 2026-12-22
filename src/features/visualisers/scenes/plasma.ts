import type { AudioBands } from '@/engine/contracts';
import { makeAudioTexture } from '../gl';
import { shaderScene, n } from '../shader';
import { EyeFS, WaveFS } from '../shaders/plasma';

const SPEC_BINS = 64;
const WAVE_SAMPLES = 512;

/** 64x1 RGBA log-band energy texture (`R` = band, as the reference shader expects). */
function specBytes(audio: AudioBands): Uint8Array {
  const bytes = new Uint8Array(SPEC_BINS * 4);
  const source = audio.spectrum;
  for (let i = 0; i < SPEC_BINS; i += 1) {
    const at = (i / (SPEC_BINS - 1)) * (source.length - 1);
    const low = Math.floor(at);
    const high = Math.min(source.length - 1, low + 1);
    const mix = at - low;
    const value = (source[low] ?? 0) * (1 - mix) + (source[high] ?? 0) * mix;
    const level = Math.max(0, Math.min(1, value));
    bytes[i * 4] = Math.round(level * 255);
    bytes[i * 4 + 3] = 255;
  }
  return bytes;
}

/** 512x1 RGBA waveform texture (`G` = left, `B` = right, both 0..1). */
function waveBytes(audio: AudioBands): Uint8Array {
  const bytes = new Uint8Array(WAVE_SAMPLES * 4);
  const source = audio.wave;
  for (let i = 0; i < WAVE_SAMPLES; i += 1) {
    const at = (i / WAVE_SAMPLES) * source.length;
    const sample = source[Math.floor(at)] ?? 0.5;
    // A small offset between the channels keeps the braid from collapsing when
    // the source is mono.
    const right = source[Math.floor((at + 7) % source.length)] ?? sample;
    bytes[i * 4] = 0;
    bytes[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, sample)) * 255);
    bytes[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, right)) * 255);
    bytes[i * 4 + 3] = 255;
  }
  return bytes;
}

let specTexture: WebGLTexture | null = null;
let waveTexture: WebGLTexture | null = null;

function upload(gl: WebGLRenderingContext, texture: WebGLTexture, bytes: Uint8Array, width: number): void {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
}

function ensureTextures(gl: WebGLRenderingContext): void {
  if (!specTexture) specTexture = makeAudioTexture(gl);
  if (!waveTexture) waveTexture = makeAudioTexture(gl);
}

function bindAudioTextures(gl: WebGLRenderingContext, audio: AudioBands, loc: Record<string, WebGLUniformLocation>): void {
  ensureTextures(gl);
  if (specTexture) {
    gl.activeTexture(gl.TEXTURE1);
    upload(gl, specTexture, specBytes(audio), SPEC_BINS);
    if (loc.uSpec) gl.uniform1i(loc.uSpec, 1);
  }
  if (waveTexture) {
    gl.activeTexture(gl.TEXTURE2);
    upload(gl, waveTexture, waveBytes(audio), WAVE_SAMPLES);
    if (loc.uWave) gl.uniform1i(loc.uWave, 2);
  }
}

/** Master colour / reactivity controls shared by both plasma modes. */
const PLASMA_CONTROLS = [
  {
    key: 'hue',
    label: 'Hue',
    type: 'slider' as const,
    min: 0,
    max: 360,
    step: 1,
    default: 196,
    format: (value: number) => `${Math.round(value)}°`,
  },
  {
    key: 'sensitivity',
    label: 'Audio sensitivity',
    type: 'slider' as const,
    min: 0.2,
    max: 3,
    step: 0.05,
    default: 1,
    format: (value: number) => `${value.toFixed(2)}×`,
  },
  {
    key: 'glow',
    label: 'Glow',
    type: 'slider' as const,
    min: 0,
    max: 2.5,
    step: 0.05,
    default: 1,
    format: (value: number) => `${value.toFixed(2)}×`,
  },
];

function setMaster(
  gl: WebGLRenderingContext,
  loc: Record<string, WebGLUniformLocation>,
  config: Record<string, number | string | boolean>,
  time: number,
  audio: AudioBands,
): void {
  const hue = n(config, 'hue', 196) / 360 + time * (1 / 190);
  const sat = 0.86 + 0.1 * Math.sin(time * 0.21);
  const lum = 0.8 + 0.08 * Math.sin(time * 0.17 + 1.1);
  if (loc.uHue) gl.uniform1f(loc.uHue, hue - Math.floor(hue));
  if (loc.uSat) gl.uniform1f(loc.uSat, sat);
  if (loc.uLum) gl.uniform1f(loc.uLum, lum);
  if (loc.uBass) gl.uniform1f(loc.uBass, audio.bass);
  if (loc.uMid) gl.uniform1f(loc.uMid, audio.mid);
  if (loc.uTreble) gl.uniform1f(loc.uTreble, audio.treble);
  if (loc.uEnergy) gl.uniform1f(loc.uEnergy, audio.level);
  if (loc.uBeat) gl.uniform1f(loc.uBeat, audio.beat);
  if (loc.uSens) gl.uniform1f(loc.uSens, n(config, 'sensitivity', 1) * n(config, 'intensity', 1));
  if (loc.uGlow) gl.uniform1f(loc.uGlow, n(config, 'glow', 1) * n(config, 'intensity', 1));
  if (loc.uIdle) gl.uniform1f(loc.uIdle, audio.level < 0.02 ? 1 : 0);
}

const EYE_UNIFORMS = [
  'uRes',
  'uTime',
  'uHue',
  'uSat',
  'uLum',
  'uBass',
  'uMid',
  'uTreble',
  'uEnergy',
  'uBeat',
  'uSens',
  'uGlow',
  'uIdle',
  'uSpec',
  'uWave',
] as const;
const WAVE_UNIFORMS = [...EYE_UNIFORMS] as const;

export const plasmaEye = shaderScene({
  id: 'plasma-eye',
  name: 'Plasma Eye',
  description: 'A white-hot iris with chromatic, beat-driven rays.',
  category: 'Light & Spectrum',
  fragment: EyeFS,
  uniforms: EYE_UNIFORMS,
  defaults: {},
  controls: PLASMA_CONTROLS,
  draw({ gl, loc, config, time, audio, width, height }) {
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform1f(loc.uTime, time);
    setMaster(gl, loc, config, time, audio);
    bindAudioTextures(gl, audio, loc);
  },
});

export const plasmaWave = shaderScene({
  id: 'plasma-wave',
  name: 'Energy Wave',
  description: 'A braided stereo waveform in a shifting spectrum.',
  category: 'Light & Spectrum',
  fragment: WaveFS,
  uniforms: WAVE_UNIFORMS,
  defaults: {},
  controls: PLASMA_CONTROLS,
  draw({ gl, loc, config, time, audio, width, height }) {
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform1f(loc.uTime, time);
    setMaster(gl, loc, config, time, audio);
    bindAudioTextures(gl, audio, loc);
  },
});
