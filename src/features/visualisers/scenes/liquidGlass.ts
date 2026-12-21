import type { FrameBase } from '@/engine/contracts';
import { bindQuad, compile, drawGL, locations } from '../gl';
import { makeEffect } from '../visualiser';
import { FRAGMENT } from '../shaders/liquidGlass';

const STYLES: Record<string, number> = { surface: 0, ripple: 1, droplets: 2 };

function logoCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const backdrop = ctx.createLinearGradient(0, 0, 1024, 1024);
  backdrop.addColorStop(0, '#160d1b');
  backdrop.addColorStop(0.42, '#3b1226');
  backdrop.addColorStop(0.62, '#18213f');
  backdrop.addColorStop(1, '#06080f');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, 1024, 1024);
  const glow = ctx.createRadialGradient(620, 350, 0, 620, 350, 620);
  glow.addColorStop(0, 'rgba(124,180,255,0.28)');
  glow.addColorStop(0.55, 'rgba(255,90,150,0.1)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.save();
  ctx.translate(512, 520);
  ctx.rotate(-0.035);
  ctx.font = '900 250px Inter, ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f7f9ff';
  ctx.shadowColor = 'rgba(120,180,255,0.55)';
  ctx.shadowBlur = 48;
  ctx.fillText('KEFE', -10, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(360, 490);
  ctx.fillStyle = '#7adfc7';
  ctx.beginPath();
  ctx.moveTo(0, -36);
  ctx.lineTo(34, 22);
  ctx.lineTo(-34, 22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  return canvas;
}

export const liquidGlass = (() => {
  let program: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  let loc: Record<string, WebGLUniformLocation | null> = {};
  let texture: WebGLTexture | null = null;

  return makeEffect({
    id: 'liquid-glass',
    name: 'Liquid Glass',
    description: 'Refracting glass flows with lens-like distortions over the KEFE mark.',
    category: 'Glass & Lens',
    controls: [
      {
        key: 'style',
        label: 'Mode',
        type: 'select',
        default: 'surface',
        options: [
          { value: 'surface', label: 'Liquid Surface' },
          { value: 'ripple', label: 'Bass Ripple' },
          { value: 'droplets', label: 'Speaker Droplets' },
        ],
      },
      { key: 'reactivity', label: 'Audio reactivity', type: 'slider', min: 0, max: 3, step: 0.05, default: 1.2, format: (v: number) => `${v.toFixed(2)}×` },
    ],
    draw(frame: FrameBase) {
      return drawGL(frame, (gl, width, height) => {
        if (!program) {
          program = compile(gl, FRAGMENT, 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}');
          if (!program) return;
          buffer = bindQuad(gl, program);
          loc = locations(gl, program, ['img', 'res', 'src', 'time', 'bass', 'mid', 'treble', 'react', 'opacity', 'style']);
          const source = logoCanvas();
          if (source) {
            texture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
          }
        }
        if (!program) return;
        gl.useProgram(program);
        if (buffer) gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        if (loc.img) gl.uniform1i(loc.img, 0);
        if (loc.res) gl.uniform2f(loc.res, width, height);
        if (loc.src) gl.uniform2f(loc.src, 1024, 1024);
        if (loc.time) gl.uniform1f(loc.time, frame.time);
        if (loc.bass) gl.uniform1f(loc.bass, frame.audio.bass);
        if (loc.mid) gl.uniform1f(loc.mid, frame.audio.mid);
        if (loc.treble) gl.uniform1f(loc.treble, frame.audio.treble);
        if (loc.react) gl.uniform1f(loc.react, typeof frame.config.reactivity === 'number' ? frame.config.reactivity : 1.2);
        if (loc.opacity) gl.uniform1f(loc.opacity, 1);
        if (loc.style) gl.uniform1f(loc.style, STYLES[typeof frame.config.style === 'string' ? frame.config.style : 'surface'] ?? 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
    },
  });
})();
