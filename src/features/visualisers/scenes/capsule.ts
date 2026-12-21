import { drawGL } from '../gl';
import { makeEffect } from '../visualiser';

const VS = `attribute vec3 a_pos;attribute float a_lum;
uniform mat4 u_mvp;varying float v_lum;varying float v_depth;
void main(){vec4 c=u_mvp*vec4(a_pos,1.0);gl_Position=c;v_lum=a_lum;v_depth=c.w;}`;
const FS = `precision highp float;
varying float v_lum;varying float v_depth;
void main(){float a=clamp(1.0-v_depth*.07,0.05,1.0);gl_FragColor=vec4(mix(vec3(.05,.75,.68),vec3(.75,1.,.96),v_lum)*a,a*.9);}`;

function perspective(angle: number, aspect: number): Float32Array {
  const f = 1.55;
  const near = 0.1;
  const far = 40;
  const persp = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const view = [ca, 0, -sa, 0, 0, 1, 0, 0, sa, 0, ca, 0, 0, 0, -4.6, 1];
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += persp[k * 4 + r]! * view[c * 4 + k]!;
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

const GRID = 72;
const SPAN = 6.4;

export const capsule = makeEffect({
  id: 'capsule',
  name: 'Capsule',
  description: 'A cyan wireframe shell rising and falling with the spectrum.',
  category: 'Light & Spectrum',
  controls: [
    { key: 'relief', label: 'Relief', type: 'slider', min: 0.2, max: 2, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'detail', label: 'Wire detail', type: 'slider', min: 24, max: 72, step: 4, default: 60, format: (v: number) => `${Math.round(v)} rows` },
  ],
  draw(frame) {
    let program: WebGLProgram | null = null;
    let buffer: WebGLBuffer | null = null;
    const time = frame.time;
    const relief = Number(frame.config.relief ?? 1);
    const rows = Math.round(Number(frame.config.detail ?? 60) / 4) * 4;
    const audio = frame.audio;
    drawGL(frame, (gl, width, height) => {
      if (!program) {
        const make = (type: number, source: string) => {
          const shader = gl.createShader(type)!;
          gl.shaderSource(shader, source);
          gl.compileShader(shader);
          return shader;
        };
        const next = gl.createProgram()!;
        gl.attachShader(next, make(gl.VERTEX_SHADER, VS));
        gl.attachShader(next, make(gl.FRAGMENT_SHADER, FS));
        gl.linkProgram(next);
        program = next;
        buffer = gl.createBuffer();
      }
      const step = SPAN / (GRID - 1);
      const heightAt = (x: number, z: number) => {
        const ripple = Math.sin(x * 2.6 + time * 0.9) * Math.cos(z * 2.1 - time * 0.7);
        const swell = Math.sin(x * 1.2 - time * 0.5) + Math.cos(z * 1.6 + time * 0.4);
        const envelope = Math.exp(-(x * x + z * z) * 0.32);
        return (ripple * 0.5 + swell * 0.3) * envelope * (0.5 + audio.mid * 1.6) * relief;
      };
      const verts: number[] = [];
      const push = (x: number, z: number) => {
        const y = heightAt(x, z);
        verts.push(x, y, z, Math.min(1, Math.max(0, y * 0.9 + 0.45)));
      };
      for (let row = 0; row < rows; row += 1) {
        const z = -SPAN / 2 + (row * SPAN) / (rows - 1);
        for (let col = 0; col < GRID - 1; col += 1) {
          const x0 = -SPAN / 2 + col * step;
          push(x0, z);
          push(x0 + step, z);
        }
      }
      for (let col = 0; col < GRID; col += 1) {
        const x = -SPAN / 2 + col * step;
        for (let row = 0; row < rows - 1; row += 1) {
          const z0 = -SPAN / 2 + (row * SPAN) / (rows - 1);
          push(x, z0);
          push(x, z0 + SPAN / (rows - 1));
        }
      }
      const data = new Float32Array(verts);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      const pos = gl.getAttribLocation(program, 'a_pos');
      const lum = gl.getAttribLocation(program, 'a_lum');
      gl.enableVertexAttribArray(pos);
      gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(lum);
      gl.vertexAttribPointer(lum, 1, gl.FLOAT, false, 16, 12);
      gl.uniformMatrix4fv(gl.getUniformLocation(program, 'u_mvp'), false, perspective(0.22 + Math.sin(time * 0.18) * 0.06, width / height));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.drawArrays(gl.LINES, 0, data.length / 4);
      gl.disable(gl.BLEND);
    });
  },
});
