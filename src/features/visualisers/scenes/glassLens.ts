import type { FrameBase } from '@/engine/contracts';
import { bindQuad, compile, drawGL, locations } from '../gl';
import { FRAGMENT } from '../shaders/glassLens';
import { kefeBackdrop } from '../kefeBackdrop';
import { makeEffect } from '../visualiser';

const MODES = ['Prism facets', 'Fluted reeds', 'Grid flat', 'Satin crystal', 'Zigzag', 'Waves'];
const MODE_IDS = ['prism', 'fluted', 'grid', 'satin', 'zigzag', 'waves'];
const DEFAULTS: Record<'cellSize' | 'relief' | 'depth' | 'angle' | 'dispersion' | 'sheen' | 'grain', number> = {
  cellSize: 79,
  relief: 130,
  depth: 152,
  angle: 110,
  dispersion: 54,
  sheen: 32,
  grain: 68,
};
const FLUTED: Partial<Record<'cellSize' | 'relief' | 'depth' | 'angle' | 'dispersion' | 'sheen' | 'grain', number>> = {
  cellSize: 34,
  relief: 150,
  depth: 160,
  angle: 0,
  dispersion: 40,
  sheen: 60,
};

let fallback: HTMLCanvasElement | null = null;
let probe: HTMLCanvasElement | null = null;

/** The KEFE mark sits behind the glass when the project has nothing else on stage. */
function fallbackSource(): HTMLCanvasElement | null {
  if (fallback) return fallback;
  fallback = kefeBackdrop(1024, 576);
  return fallback;
}

function isDark(canvas: HTMLCanvasElement): boolean {
  if (!probe) {
    probe = document.createElement('canvas');
    probe.width = 12;
    probe.height = 8;
  }
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(canvas, 0, 0, 12, 8);
  const data = ctx.getImageData(0, 0, 12, 8).data;
  let total = 0;
  for (let i = 0; i < data.length; i += 4) total += (data[i]! + data[i + 1]! + data[i + 2]!) / 3;
  return total / (data.length / 4) < 10;
}

function source(frame: FrameBase): HTMLCanvasElement | null {
  const canvas = frame.ctx.canvas as HTMLCanvasElement;
  if (canvas && canvas.width > 1 && canvas.height > 1 && !isDark(canvas)) return canvas;
  return fallbackSource();
}

let program: WebGLProgram | null = null;
let buffer: WebGLBuffer | null = null;
let texture: WebGLTexture | null = null;
let loc: Record<string, WebGLUniformLocation | null> = {};

export const glassLens = makeEffect({
  id: 'glass-lens',
  name: 'Glass Lens',
  description: 'Reeded and faceted glass refracting the stage behind the type.',
  category: 'Glass & Lens',
  controls: [
    {
      key: 'mode',
      label: 'Facet style',
      type: 'select',
      default: 'fluted',
      options: MODES.map((label, index) => ({ value: MODE_IDS[index] ?? 'fluted', label })),
    },
    { key: 'cellSize', label: 'Cell size', type: 'slider', min: 10, max: 300, step: 1, default: FLUTED.cellSize ?? DEFAULTS.cellSize },
    { key: 'relief', label: 'Relief', type: 'slider', min: 0, max: 300, step: 1, default: FLUTED.relief ?? DEFAULTS.relief },
    { key: 'depth', label: 'Depth', type: 'slider', min: 0, max: 200, step: 1, default: FLUTED.depth ?? DEFAULTS.depth },
    { key: 'angle', label: 'Angle', type: 'slider', min: 0, max: 360, step: 1, default: FLUTED.angle ?? DEFAULTS.angle },
    { key: 'dispersion', label: 'Dispersion', type: 'slider', min: 0, max: 200, step: 1, default: FLUTED.dispersion ?? DEFAULTS.dispersion },
    { key: 'sheen', label: 'Sheen', type: 'slider', min: 0, max: 200, step: 1, default: FLUTED.sheen ?? DEFAULTS.sheen },
    { key: 'grain', label: 'Micro texture', type: 'slider', min: 0, max: 200, step: 1, default: DEFAULTS.grain },
  ],
  draw(frame) {
    const config = { ...this.defaultConfig, ...frame.config };
    const match = MODE_IDS.indexOf(String(config.mode ?? 'fluted'));
    const mode = match >= 0 ? match : 1;
    const p = mode === 1 ? { ...DEFAULTS, ...FLUTED } : DEFAULTS;
    const value = (key: keyof typeof DEFAULTS) => {
      const raw = frame.config[key];
      return typeof raw === 'number' && Number.isFinite(raw) ? raw : p[key];
    };
    const uni = (name: string) => loc[name] ?? null;
    const time = frame.time * 0.85;
    const sourceCanvas = source(frame);
    drawGL(frame, (gl, width, height) => {
      if (!program) {
        program = compile(gl, FRAGMENT, 'attribute vec2 a_pos;varying vec2 v_uv;void main(){v_uv=a_pos*.5+.5;gl_Position=vec4(a_pos,0.,1.);}');
        if (!program) return;
        buffer = bindQuad(gl, program);
        const pos = gl.getAttribLocation(program, 'a_pos');
        if (pos >= 0) {
          gl.enableVertexAttribArray(pos);
          gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
        }
        loc = locations(gl, program, ['uImg', 'uRes', 'uSiz', 'uMod', 'uCel', 'uRel', 'uDep', 'uAng', 'uDis', 'uShe', 'uGrn', 'uTim', 'uMot']);
      }
      if (!program) return;
      if (!texture) texture = gl.createTexture();
      if (!sourceCanvas || !texture) return;
      gl.useProgram(program);
      if (buffer) gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas as HTMLCanvasElement);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(uni('uImg'), 0);
      gl.uniform2f(uni('uRes'), width, height);
      gl.uniform2f(uni('uSiz'), width, height);
      gl.uniform1i(uni('uMod'), mode);
      const audio = frame.audio;
      const energy = audio.level;
      const kick = audio.beat;
      gl.uniform1f(uni('uCel'), value('cellSize'));
      gl.uniform1f(uni('uRel'), value('relief') * (1 + audio.bass * 0.55 + kick * 0.35));
      gl.uniform1f(uni('uDep'), value('depth') * (1 + audio.bass * 0.4));
      gl.uniform1f(uni('uAng'), value('angle') + audio.mid * 22 + kick * 10);
      gl.uniform1f(uni('uDis'), value('dispersion') * (1 + audio.treble * 1.1 + kick * 0.5));
      gl.uniform1f(uni('uShe'), value('sheen') * (1 + audio.mid * 1.2));
      gl.uniform1f(uni('uGrn'), value('grain'));
      gl.uniform1f(uni('uTim'), time + energy * 0.6);
      gl.uniform1f(uni('uMot'), 1 + energy * 0.9);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
  },
});
