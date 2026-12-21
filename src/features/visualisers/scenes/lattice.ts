import { drawGL } from '../gl';
import { makeEffect } from '../visualiser';

const POINT_VS = `attribute vec3 a_pos;attribute vec3 a_col;attribute float a_size;
uniform mat4 u_mvp;uniform float u_fade;uniform float u_time;uniform float u_speed;
varying vec3 v_col;varying float v_alpha;
void main(){
  float z=mod(a_pos.z-u_time*u_speed,9.0);
  vec3 pos=vec3(a_pos.xy,z);
  vec4 clip=u_mvp*vec4(pos,1.0);
  gl_Position=clip;
  gl_PointSize=max(1.0,a_size/max(clip.w,0.12));
  v_col=a_col;
  v_alpha=u_fade*clamp(1.4-clip.w*0.06,0.15,1.0);
}`;

const POINT_FS = `precision highp float;
varying vec3 v_col;varying float v_alpha;
void main(){
  vec2 d=gl_PointCoord-0.5;float r=length(d);
  if(r>0.5)discard;
  float a=exp(-r*r*9.0);
  gl_FragColor=vec4(v_col*a,v_alpha*a);
}`;

function projection(angle: number, aspect: number): Float32Array {
  const f = 1.35;
  const near = 0.1;
  const far = 40;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  // perspective * rotationY * translation z -6
  const view = [ca, 0, -sa, 0, 0, 1, 0, 0, sa, 0, ca, 0, 0, 0, -6, 1];
  const persp = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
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

interface LatticeOptions {
  id: string;
  name: string;
  description: string;
  category: string;
  kind: 'tunnel' | 'drive';
  palette: readonly (readonly [number, number, number])[];
  count: number;
}

function latticeScene(options: LatticeOptions) {
  return makeEffect({
    id: options.id,
    name: options.name,
    description: options.description,
    category: options.category,
    controls: [
      { key: 'speed', label: 'Speed', type: 'slider', min: 0.2, max: 2.5, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
      { key: 'density', label: 'Density', type: 'slider', min: 0.3, max: 1, step: 0.02, default: 0.7, format: (v: number) => `${Math.round(v * 100)}%` },
    ],
    draw(frame) {
      let program: WebGLProgram | null = null;
      let buffer: WebGLBuffer | null = null;
      let count = 0;
      const time = frame.time;
      const speed = Number(frame.config.speed ?? 1) * (1 + frame.audio.level * 0.6);
      const density = Number(frame.config.density ?? 0.7);
      drawGL(frame, (gl, width, height) => {
        if (!program) {
          const make = (type: number, source: string) => {
            const shader = gl.createShader(type)!;
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            return shader;
          };
          const next = gl.createProgram()!;
          gl.attachShader(next, make(gl.VERTEX_SHADER, POINT_VS));
          gl.attachShader(next, make(gl.FRAGMENT_SHADER, POINT_FS));
          gl.linkProgram(next);
          program = next;
          const total = options.count;
          const data = new Float32Array(total * 7);
          for (let i = 0; i < total; i += 1) {
            let x: number;
            let y: number;
            let z: number;
            if (options.kind === 'tunnel') {
              const angle = Math.random() * Math.PI * 2;
              const radius = 0.42 + Math.pow(Math.random(), 0.6) * 0.55;
              x = Math.cos(angle) * radius;
              y = Math.sin(angle) * radius;
              z = Math.random() * 9;
            } else {
              x = (Math.random() - 0.5) * 4.2;
              y = (Math.random() - 0.5) * 4.2;
              z = Math.random() * 9;
            }
            const colour = options.palette[Math.floor(Math.random() * options.palette.length)]!;
            const shade = 0.6 + Math.random() * 0.6;
            data[i * 7] = x;
            data[i * 7 + 1] = y;
            data[i * 7 + 2] = z;
            data[i * 7 + 3] = Math.min(1, colour[0] * shade);
            data[i * 7 + 4] = Math.min(1, colour[1] * shade);
            data[i * 7 + 5] = Math.min(1, colour[2] * shade);
            data[i * 7 + 6] = options.kind === 'tunnel' ? 46 + Math.random() * 30 : 26 + Math.random() * 24;
          }
          buffer = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
          count = Math.floor(total * density);
        }
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        const attrs: [string, number, number][] = [['a_pos', 3, 0], ['a_col', 3, 3], ['a_size', 1, 6]];
        for (const [name, size, offset] of attrs) {
          const at = gl.getAttribLocation(program, name);
          if (at < 0) continue;
          gl.enableVertexAttribArray(at);
          gl.vertexAttribPointer(at, size, gl.FLOAT, false, 7 * 4, offset * 4);
        }
        gl.uniformMatrix4fv(gl.getUniformLocation(program, 'u_mvp'), false, projection(time * 0.12 * (options.kind === 'tunnel' ? 1 : 0.4), width / height));
        gl.uniform1f(gl.getUniformLocation(program, 'u_fade'), 0.85 + frame.audio.beat * 0.3);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.uniform1f(gl.getUniformLocation(program, 'u_time'), time);
        gl.uniform1f(gl.getUniformLocation(program, 'u_speed'), speed * (options.kind === 'tunnel' ? 2.4 : 1.6));
        gl.drawArrays(gl.POINTS, 0, count);
        gl.disable(gl.BLEND);
      });
    },
  });
}

const TUNNEL_PALETTE = [
  [1, 0.62, 0.24],
  [1, 0.32, 0.12],
  [1, 0.82, 0.52],
  [0.75, 0.16, 0.1],
] as const;

const DRIVE_PALETTE = [
  [0.96, 0.96, 0.94],
  [0.93, 0.11, 0.11],
  [1, 0.48, 0],
  [1, 0.77, 0],
  [0.09, 0.9, 0.9],
  [1, 0.18, 0.69],
] as const;

export const tunnel = latticeScene({
  id: 'tunnel',
  name: 'Lattice Tunnel',
  description: 'A red-hot lattice corridor rushing past the lens.',
  category: 'Particles',
  kind: 'tunnel',
  palette: TUNNEL_PALETTE,
  count: 3600,
});

export const latticeDrive = latticeScene({
  id: 'drive',
  name: 'Lattice Drive',
  description: 'Flying through a swarm of coloured lattice points.',
  category: 'Particles',
  kind: 'drive',
  palette: DRIVE_PALETTE,
  count: 4200,
});
