import type { FrameBase } from '@/engine/contracts';
import { bindQuad, compile, drawGL, locations } from '../gl';
import { FRAGMENT } from '../shaders/glassLens';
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

/** A soft stage used when the project has nothing behind the glass yet. */
function fallbackSource(): HTMLCanvasElement {
  if (fallback) return fallback;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 576;
  const ctx = canvas.getContext('2d')!;
  const base = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  base.addColorStop(0, '#0b1f2a');
  base.addColorStop(0.45, '#2a3350');
  base.addColorStop(0.75, '#b0613c');
  base.addColorStop(1, '#f3c98b');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const blobs: [number, number, number, string][] = [
    [0.28, 0.32, 0.3, 'rgba(120, 232, 214, 0.65)'],
    [0.62, 0.62, 0.34, 'rgba(255, 138, 96, 0.55)'],
    [0.82, 0.28, 0.22, 'rgba(255, 238, 190, 0.5)'],
    [0.46, 0.82, 0.26, 'rgba(64, 66, 156, 0.6)'],
  ];
  for (const [x, y, r, colour] of blobs) {
    const glow = ctx.createRadialGradient(x * canvas.width, y * canvas.height, 0, x * canvas.width, y * canvas.height, r * canvas.width);
    glow.addColorStop(0, colour);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const vignette = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.width * 0.1, canvas.width / 2, canvas.height / 2, canvas.width * 0.7);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  fallback = canvas;
  return canvas;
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

function source(frame: FrameBase): CanvasImageSource | null {
  const canvas = frame.ctx.canvas as HTMLCanvasElement;
  if (canvas && canvas.width > 1 && canvas.height > 1) {
    return isDark(canvas) ? fallbackSource() : canvas;
  }
  return fallbackSource();
}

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
    let program: WebGLProgram | null = null;
    let buffer: WebGLBuffer | null = null;
    let texture: WebGLTexture | null = null;
    let loc: Record<string, WebGLUniformLocation | null> = {};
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
        texture = gl.createTexture();
      }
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
