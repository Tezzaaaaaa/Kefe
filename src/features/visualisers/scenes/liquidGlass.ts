import type { FrameBase } from '@/engine/contracts';
import { bindQuad, compile, drawGL, locations } from '../gl';
import { makeEffect } from '../visualiser';
import { FRAGMENT } from '../shaders/liquidGlass';
import { backdropRevision, kefeBackdrop } from '../kefeBackdrop';

const STYLES: Record<string, number> = { surface: 0, ripple: 1, droplets: 2 };

export const liquidGlass = (() => {
  let program: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  let loc: Record<string, WebGLUniformLocation | null> = {};
  let texture: WebGLTexture | null = null;
  let textureRevision = -1;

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
      { key: 'reactivity', label: 'Audio reactivity', type: 'slider', min: 0, max: 3, step: 0.05, default: 1.2, format: (v: number) => `${v.toFixed(2)}×`, group: 'Audio response' },
      { key: 'opacity', label: 'Opacity', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%`, group: 'Appearance' },
    ],
    draw(frame: FrameBase) {
      return drawGL(frame, (gl, width, height) => {
        if (!program) {
          program = compile(gl, FRAGMENT, 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}');
          if (!program) return;
          buffer = bindQuad(gl, program);
          loc = locations(gl, program, ['img', 'res', 'src', 'time', 'bass', 'mid', 'treble', 'react', 'opacity', 'style']);
          texture = gl.createTexture();
        }
        if (!program) return;
        gl.useProgram(program);
        if (buffer) gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        const revision = backdropRevision();
        if (texture && revision !== textureRevision) {
          const source = kefeBackdrop(1024, 1024);
          if (source) {
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            textureRevision = revision;
          }
        }
        if (loc.img) gl.uniform1i(loc.img, 0);
        if (loc.res) gl.uniform2f(loc.res, width, height);
        if (loc.src) gl.uniform2f(loc.src, 1024, 1024);
        if (loc.time) gl.uniform1f(loc.time, frame.time);
        if (loc.bass) gl.uniform1f(loc.bass, frame.audio.bass);
        if (loc.mid) gl.uniform1f(loc.mid, frame.audio.mid);
        if (loc.treble) gl.uniform1f(loc.treble, frame.audio.treble);
        if (loc.react) gl.uniform1f(loc.react, typeof frame.config.reactivity === 'number' ? frame.config.reactivity : 1.2);
        if (loc.opacity) gl.uniform1f(loc.opacity, typeof frame.config.opacity === 'number' ? frame.config.opacity : 1);
        if (loc.style) gl.uniform1f(loc.style, STYLES[typeof frame.config.style === 'string' ? frame.config.style : 'surface'] ?? 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
    },
  });
})();
