import type { AudioBands, FrameBase } from '@/engine/contracts';
import { drawGL, spectrumBytes, uploadLuminance } from '../gl';
import { makeEffect } from '../visualiser';
import { FractalGlassFS, HaloFS, HarpFS, NovaFS, SilkFS, TideFS, WaveFS } from '../shaders/suite2';

/**
 * Suite 2 — seven of the reference suite's WebGL scenes. Each one shares the
 * same analyser contract: a 128-bin spectrum texture, bass/mid/high envelopes,
 * a beat pulse and slowly rotating phases.
 */
interface Suite2Options {
  id: string;
  name: string;
  description: string;
  category: string;
  fragment: string;
  grain?: number;
  rib?: number;
}

function historyBytes(audio: AudioBands, time: number): Uint8Array {
  const width = 128;
  const rows = 34;
  const bytes = new Uint8Array(width * rows);
  const spectrum = spectrumBytes(audio, width);
  for (let y = 0; y < rows; y += 1) {
    const shift = Math.floor((y / rows) * width);
    const fall = 1 - y / rows;
    for (let x = 0; x < width; x += 1) {
      const value = spectrum[(x + shift) % width] ?? 0;
      const ripple = 0.65 + 0.35 * Math.sin(x * 0.19 + time * 1.7 + y * 0.31);
      bytes[y * width + x] = Math.max(0, Math.min(255, Math.round(value * fall * ripple)));
    }
  }
  return bytes;
}

export function suite2Scene(options: Suite2Options) {
  let program: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  const loc: Record<string, WebGLUniformLocation | null> = {};
  let fft: WebGLTexture | null = null;
  let hist: WebGLTexture | null = null;
  const config = {
    grain: options.grain ?? 1,
    rib: options.rib ?? 15,
    refr: 1,
    strum: 1.8,
    thin: 0.0022,
    decay: 2.6,
  };
  const controls = [
    ...(options.id === 'ribbon-wave'
      ? [{ key: 'rib', label: 'Ribbon width', type: 'slider' as const, min: 8, max: 40, step: 1, default: config.rib, format: (v: number) => `${Math.round(v)} px` }]
      : []),
    { key: 'grain', label: 'Grain', type: 'slider' as const, min: 0, max: 2, step: 0.05, default: config.grain, format: (v: number) => `${v.toFixed(2)}×` },
  ];
  const defaultConfig: Record<string, number | string | boolean> = {};
  for (const control of controls) defaultConfig[control.key] = control.default;

  return makeEffect({
    id: options.id,
    name: options.name,
    description: options.description,
    category: options.category,
    controls,
    defaultConfig,
    draw(frame: FrameBase): boolean {
      return drawGL(frame, (gl, width, height) => {
        if (!program) {
          const make = (type: number, source: string) => {
            const shader = gl.createShader(type)!;
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            return shader;
          };
          const vertex = make(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}');
          const fragment = make(gl.FRAGMENT_SHADER, options.fragment);
          const next = gl.createProgram()!;
          gl.attachShader(next, vertex);
          gl.attachShader(next, fragment);
          gl.linkProgram(next);
          gl.useProgram(next);
          program = next;
          buffer = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
          const a = gl.getAttribLocation(program, 'a');
          gl.enableVertexAttribArray(a);
          gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
          const names = ['uRes', 'uT', 'uBass', 'uMid', 'uHigh', 'uDpr', 'uGrain', 'uCol', 'uRip', 'uKick', 'uPh', 'uBeat', 'uLvl', 'uEnv', 'uSeed', 'uRib', 'uRefr', 'uStrum', 'uThin', 'uDecay', 'uFFT', 'uHist'];
          for (const name of names) loc[name] = gl.getUniformLocation(program, name);
          fft = gl.createTexture();
          hist = gl.createTexture();
          for (const texture of [fft, hist]) {
            if (!texture) continue;
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          }
        }
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        if (fft) uploadLuminance(gl, fft, spectrumBytes(frame.audio, 128), 128);
        if (hist && (options.id === 'tide-layers' || options.id === 'harplight')) {
          uploadLuminance(gl, hist, historyBytes(frame.audio, frame.time), 128, 34);
        }
        gl.activeTexture(gl.TEXTURE0);
        if (fft) gl.bindTexture(gl.TEXTURE_2D, fft);
        gl.activeTexture(gl.TEXTURE1);
        if (hist) gl.bindTexture(gl.TEXTURE_2D, hist);
        gl.activeTexture(gl.TEXTURE0);
        if (loc['uFFT']!) gl.uniform1i(loc['uFFT']!, 0);
        if (loc['uHist']!) gl.uniform1i(loc['uHist']!, 1);

        const t = frame.time;
        const get = (key: string, fallback: number) => (typeof frame.config[key] === 'number' ? (frame.config[key] as number) : fallback);
        const grain = get('grain', config.grain);
        const rib = get('rib', config.rib);
        const bass = Math.min(1.6, frame.audio.bass * (options.id === 'halo-drift' ? 2.2 : 1.8));
        const mid = Math.min(1.6, frame.audio.mid * 1.5);
        const high = Math.min(1.6, frame.audio.treble * 1.5);
        gl.uniform2f(loc['uRes']!, width, height);
        gl.uniform1f(loc['uT']!, t);
        gl.uniform1f(loc['uBass']!, bass);
        gl.uniform1f(loc['uMid']!, mid);
        gl.uniform1f(loc['uHigh']!, high);
        gl.uniform1f(loc['uDpr']!, 1);
        gl.uniform1f(loc['uGrain']!, grain);
        gl.uniform1f(loc['uCol']!, 0.4 + frame.audio.mid * 0.5);
        gl.uniform1f(loc['uRip']!, frame.audio.bass);
        gl.uniform3f(loc['uKick']!, frame.audio.beat * 1.8, frame.audio.beat * 0.8, frame.audio.beat * 1.2);
        gl.uniform3f(loc['uPh']!, t * 0.42, t * 0.29, t * 0.19);
        gl.uniform1f(loc['uBeat']!, Math.min(2, frame.audio.beat * 2));
        gl.uniform1f(loc['uLvl']!, Math.min(1, frame.audio.level * 1.8));
        gl.uniform1f(loc['uEnv']!, Math.min(1, frame.audio.level * 2.2));
        gl.uniform1f(loc['uSeed']!, frame.audio.beat);
        gl.uniform1f(loc['uRib']!, rib);
        gl.uniform1f(loc['uRefr']!, 1);
        gl.uniform1f(loc['uStrum']!, 1.8);
        gl.uniform1f(loc['uThin']!, 0.0022);
        gl.uniform1f(loc['uDecay']!, 2.6);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
    },
  });
}

export const fractalGlass = suite2Scene({
  id: 'fractal-glass',
  name: 'Fractal Glass',
  description: 'Ribbed fractal refractions over a drifting nebula, driven by the low end.',
  category: 'Glass & Lens',
  fragment: FractalGlassFS,
});

export const haloDrift = suite2Scene({
  id: 'halo-drift',
  name: 'Halo Drift',
  description: 'Slow-drifting halo bands over deep colour ramps.',
  category: 'Gradients',
  fragment: HaloFS,
  grain: 0.6,
});

export const silkFold = suite2Scene({
  id: 'silk-fold',
  name: 'Silk Fold',
  description: 'Folded silk ridges catching a slow-moving light.',
  category: 'Fluid & Ink',
  fragment: SilkFS,
});

export const ribbonWave = suite2Scene({
  id: 'ribbon-wave',
  name: 'Ribbon Wave',
  description: 'Folded ribbon waveform with refracted colour stripes.',
  category: 'Light & Spectrum',
  fragment: WaveFS,
  rib: 15,
});

export const harpLight = suite2Scene({
  id: 'harplight',
  name: 'HarpLight',
  description: 'Strummed light strings that pluck with every transient.',
  category: 'Light & Spectrum',
  fragment: HarpFS,
  grain: 0.6,
});

export const novaBurst = suite2Scene({
  id: 'nova-burst',
  name: 'Nova Burst',
  description: 'Stellar nova flares blooming outward on every beat.',
  category: 'Light & Spectrum',
  fragment: NovaFS,
  grain: 0.7,
});

export const tideLayers = suite2Scene({
  id: 'tide-layers',
  name: 'Tide Layers',
  description: 'Layered tides scrolling with the bass, foam of highs.',
  category: 'Fluid & Ink',
  fragment: TideFS,
  grain: 0.5,
});
