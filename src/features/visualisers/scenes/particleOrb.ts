import { drawGL } from '../gl';
import { makeEffect } from '../visualiser';

const VS = `attribute vec3 a_pos;attribute vec3 a_col;attribute float a_size;
uniform mat3 u_rot;uniform float u_zoom;uniform float u_px;
varying vec3 v_col;varying float v_alpha;
void main(){
  vec3 p=u_rot*a_pos;
  float persp=1.6/(1.6-p.z*0.42);
  gl_Position=vec4(p.xy*persp*u_zoom,p.z*0.5,1.0);
  gl_PointSize=max(1.0,a_size*persp*u_px);
  v_col=a_col;
  v_alpha=mix(0.5,1.0,smoothstep(-0.9,0.8,p.z));
}`;

const FS = `precision highp float;
varying vec3 v_col;varying float v_alpha;
void main(){
  vec2 d=gl_PointCoord-0.5;
  float r=length(d);
  if(r>0.5)discard;
  float core=exp(-r*r*22.0);
  float halo=exp(-r*r*6.0)*0.5;
  float glow=core+halo;
  gl_FragColor=vec4(v_col*glow,v_alpha*glow);
}`;

const PALETTE = [
  [1.0, 0.86, 0.36],
  [1.0, 0.62, 0.1],
  [1.0, 0.96, 0.82],
  [0.78, 1.0, 0.32],
  [0.98, 0.74, 0.2],
] as const;

export const particleOrb = makeEffect({
  id: 'particle-orb',
  name: 'Particle Orb',
  description: 'Sixty-five hundred drifting sprites forming a spinning gold sphere.',
  category: 'Particles',
  controls: [
    { key: 'spin', label: 'Spin', type: 'slider', min: 0, max: 3, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'tilt', label: 'Tilt', type: 'slider', min: -0.8, max: 0.8, step: 0.01, default: 0.18, format: (v: number) => `${v.toFixed(2)}` },
    { key: 'size', label: 'Particle size', type: 'slider', min: 0.4, max: 2.5, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
  ],
  draw(frame) {
    let program: WebGLProgram | null = null;
    let buffer: WebGLBuffer | null = null;
    let count = 0;
    const time = frame.time;
    const spin = Number(frame.config.spin ?? 1);
    const tilt = Number(frame.config.tilt ?? 0.18);
    const size = Number(frame.config.size ?? 1);
    const glow = Number(frame.config.glow ?? 1);
    const energy = frame.audio.level;
    const beat = frame.audio.beat;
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
        const total = 6500;
        const data = new Float32Array(total * 7);
        const golden = Math.PI * (3 - Math.sqrt(5));
        for (let i = 0; i < total; i += 1) {
          const y = 1 - (i / (total - 1)) * 2;
          const radius = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = golden * i;
          const jitter = 1 + (Math.random() - 0.5) * 0.06;
          data[i * 7] = Math.cos(theta) * radius * jitter;
          data[i * 7 + 1] = y * jitter;
          data[i * 7 + 2] = Math.sin(theta) * radius * jitter;
          const swatch = PALETTE[Math.floor(Math.random() * PALETTE.length)]!;
          const shade = 0.72 + Math.random() * 0.5;
          data[i * 7 + 3] = Math.min(1, swatch[0] * shade);
          data[i * 7 + 4] = Math.min(1, swatch[1] * shade);
          data[i * 7 + 5] = Math.min(1, swatch[2] * shade);
          data[i * 7 + 6] = 1.1 + Math.random() * 1.6;
        }
        buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        count = total;
      }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      const attrs: [string, number, number][] = [['a_pos', 3, 0], ['a_col', 3, 3], ['a_size', 1, 6]];
      for (const [name, size_, offset] of attrs) {
        const at = gl.getAttribLocation(program, name);
        if (at < 0) continue;
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size_, gl.FLOAT, false, 7 * 4, offset * 4);
      }
      const angle = time * 0.22 * spin;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const rot = new Float32Array([ca, 0, -sa, st * sa, ct, st * ca, ct * sa, -st, ct * ca]);
      gl.uniformMatrix3fv(gl.getUniformLocation(program, 'u_rot'), false, rot);
      gl.uniform1f(gl.getUniformLocation(program, 'u_zoom'), 1.14 + energy * 0.05 + beat * 0.02);
      gl.uniform1f(gl.getUniformLocation(program, 'u_px'), Math.min(width, height) * 0.0042 * size * glow * (1 + beat * 0.22));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, count);
      gl.disable(gl.BLEND);
    });
  },
});
