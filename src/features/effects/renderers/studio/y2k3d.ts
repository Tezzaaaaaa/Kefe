/**
 * Premium 3D pass for the Y2K emblems. The flat emblem is drawn into a square
 * layer, then a single WebGL shader turns it into a lit solid: perspective
 * turn, extruded side walls, bevelled face, specular gloss / chrome
 * reflections and a soft cast shadow. Returns null without WebGL so the
 * caller can fall back to the flat emblem.
 */
import { drawConcaveStar4 } from './y2kShared';
import type { C } from './y2kShared';

/** Power of two so the layer can be mipmapped for smooth bevels and shadows. */
export const LAYER_SIZE = 1024;
/** Output covers this multiple of the layer, leaving room for depth and tilt. */
export const PAD_3D = 1.25;

export type Finish3D = 'gloss' | 'chrome' | 'candy';
export interface Look3D {
  finish: Finish3D;
  yaw: number; pitch: number;
  depth: number;
  /** Seconds, drives the travelling light sweep. */
  time: number;
  kick: number;
}

const VERT = `attribute vec2 a; varying vec2 p; void main(){ p = a; gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
varying vec2 p;
uniform sampler2D tex;
uniform float yaw, pitch, depth, time, kick, finish;

float inside(vec2 uv){ return step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0); }
vec4 tx(vec2 uv, float bias){ return texture2D(tex, uv, bias) * inside(uv); }
float lum(vec4 c){ return dot(c.rgb, vec3(0.299, 0.587, 0.114)); }
float height(vec2 uv){ return tx(uv, 2.0).a * 0.55 + tx(uv, 3.5).a * 0.45; }

void main(){
  float cy = cos(yaw), sy = sin(yaw), cx = cos(pitch), sx = sin(pitch);
  mat3 rot = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx);
  vec3 cam = vec3(0.0, 0.0, 4.5);
  vec3 ray = vec3(p * ${PAD_3D.toFixed(2)}, 0.0) - cam;
  // Vector * matrix applies the inverse rotation.
  vec3 o = cam * rot;
  vec3 d = ray * rot;
  vec3 light = normalize(vec3(-0.45, 0.7, 0.6)) * rot;
  vec3 view = normalize(-d);
  vec3 halfV = normalize(light + view);

  // Soft cast shadow behind the back face.
  vec2 suv = (o + d * ((-depth - o.z) / d.z)).xy * 0.5 + 0.5;
  float sh = tx(suv + vec2(-0.018, 0.034), 4.5).a * 0.46;
  // Fade out before the layer edge so the blur never ends in a hard line.
  vec2 edge = smoothstep(vec2(0.0), vec2(0.12), min(suv, 1.0 - suv));
  sh *= edge.x * edge.y;
  vec4 col = vec4(vec3(0.03, 0.02, 0.09) * sh, sh);

  // Extruded walls: first layer behind the face that covers this ray.
  for (int i = 1; i <= 28; i++) {
    float k = float(i) / 28.0;
    vec2 uv = (o + d * ((-depth * k - o.z) / d.z)).xy * 0.5 + 0.5;
    vec4 s = tx(uv, 0.0);
    // Fine print stays flat: walls deeper than the glyph would smear it.
    if (s.a > 0.5 && tx(uv, 3.0).a > 0.28) {
      vec3 base = s.rgb / s.a;
      float e = 0.007;
      vec2 n = vec2(tx(uv - vec2(e, 0.0), 1.0).a - tx(uv + vec2(e, 0.0), 1.0).a,
                    tx(uv - vec2(0.0, e), 1.0).a - tx(uv + vec2(0.0, e), 1.0).a);
      vec3 nn = normalize(vec3(n, 0.001));
      float dif = max(dot(nn, light), 0.0);
      vec3 violet = vec3(0.22, 0.08, 0.42);
      vec3 wall = mix(base * 0.62 + violet * 0.3, violet * 0.45, k);
      if (finish > 0.5 && finish < 1.5) {
        float band = 0.5 + 0.5 * sin(k * 9.0 + nn.y * 3.0 + nn.x * 2.0);
        wall = mix(vec3(0.07, 0.08, 0.2), vec3(0.78, 0.84, 0.98), band) * (0.55 + 0.45 * base);
      }
      wall *= 0.55 + 0.7 * dif;
      wall += vec3(1.0, 0.75, 0.95) * pow(dif, 8.0) * 0.35;
      wall += vec3(0.35, 0.9, 1.0) * smoothstep(0.82, 1.0, k) * 0.28;
      col = vec4(wall, 1.0);
      break;
    }
  }

  // Bevelled front face.
  vec2 uv = (o + d * (-o.z / d.z)).xy * 0.5 + 0.5;
  vec4 f = tx(uv, -0.5);
  if (f.a > 0.003) {
    vec3 base = f.rgb / f.a;
    float e = 0.006;
    vec2 l = vec2(-e, 0.0), r = vec2(e, 0.0), b = vec2(0.0, -e), t = vec2(0.0, e);
    // Silhouette bevel plus an emboss on internal colour edges.
    vec2 g = vec2(height(uv + l) - height(uv + r), height(uv + b) - height(uv + t)) * 2.6;
    g += vec2(lum(tx(uv + l, 1.0)) - lum(tx(uv + r, 1.0)), lum(tx(uv + b, 1.0)) - lum(tx(uv + t, 1.0))) * 0.75;
    g += (uv - 0.5) * 0.35;
    vec3 n = normalize(vec3(g, 1.0));
    vec3 wn = normalize(rot * n);
    float dif = max(dot(n, light), 0.0);
    float spec = pow(max(dot(n, halfV), 0.0), finish > 1.5 ? 70.0 : 38.0);
    float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.0);
    vec3 face = base * (0.62 + 0.55 * dif);
    if (finish < 0.5) {
      // Gloss: lacquered face with a soft softbox reflection.
      float box = smoothstep(0.02, 0.16, wn.y + (uv.y - 0.5) * 0.55) * (1.0 - smoothstep(0.24, 0.42, wn.y + (uv.y - 0.5) * 0.55));
      face += box * 0.2;
      face += spec * 0.85;
    } else if (finish < 1.5) {
      // Liquid chrome: sky / horizon / ground environment tinted by the ink.
      float y = wn.y * 1.5 + (uv.y - 0.5) * 2.4 + sin(uv.x * 7.0 + time * 0.8) * 0.12;
      vec3 env = mix(vec3(0.34, 0.16, 0.45), vec3(1.0, 0.72, 0.9), smoothstep(-0.7, -0.08, y));
      env = mix(env, vec3(0.05, 0.07, 0.24), smoothstep(-0.06, 0.02, y));
      env = mix(env, vec3(0.5, 0.82, 1.0), smoothstep(0.04, 0.34, y));
      env = mix(env, vec3(1.0), smoothstep(0.38, 0.75, y));
      // Keep dark ink dark so lettering stays readable.
      face = mix(base * 0.5 + env * 0.16, env * (0.45 + 0.55 * base), smoothstep(0.08, 0.6, lum(vec4(base, 1.0))));
      face += spec * 1.1;
    } else {
      // Candy: saturated, deep, with a hard wet highlight.
      vec3 sat = clamp(mix(vec3(lum(vec4(base, 1.0))), base, 1.45), 0.0, 1.0);
      face = sat * (0.6 + 0.6 * dif) + sat * rim * 0.5;
      face += smoothstep(0.1, 0.22, n.y) * 0.28 + spec * 1.25;
    }
    face += vec3(0.45, 0.85, 1.0) * rim * max(-n.x, 0.0) * 0.7;
    face += vec3(1.0, 0.45, 0.8) * rim * max(n.x, 0.0) * 0.7;
    float sweep = fract(time * 0.22) * 2.6 - 0.8;
    face += exp(-pow((uv.x + uv.y * 0.45 - sweep) * 16.0, 2.0)) * (0.22 + kick * 0.25);
    col = vec4(clamp(face, 0.0, 1.0) * f.a, f.a) + col * (1.0 - f.a);
  }
  gl_FragColor = col;
}`;

interface GLState {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  uniforms: Record<'yaw' | 'pitch' | 'depth' | 'time' | 'kick' | 'finish', WebGLUniformLocation | null>;
}

let state: GLState | null = null;
let unsupported = false;
let layer: { canvas: HTMLCanvasElement; ctx: C } | null = null;

function initGL(): GLState | null {
  if (state && !state.gl.isContextLost()) return state;
  state = null;
  if (unsupported) return null;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) { unsupported = true; return null; }
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { unsupported = true; return null; }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const u = (name: string) => gl.getUniformLocation(program, name);
    state = { canvas, gl, uniforms: { yaw: u('yaw'), pitch: u('pitch'), depth: u('depth'), time: u('time'), kick: u('kick'), finish: u('finish') } };
    return state;
  } catch { unsupported = true; return null; }
}

/** Cleared square layer the flat emblem is drawn into (origin at top-left). */
export function emblemLayer(): { canvas: HTMLCanvasElement; ctx: C } | null {
  if (!initGL()) return null;
  if (!layer) {
    const canvas = document.createElement('canvas');
    canvas.width = LAYER_SIZE; canvas.height = LAYER_SIZE;
    const ctx = canvas.getContext('2d') as C | null;
    if (!ctx) return null;
    layer = { canvas, ctx };
  }
  layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
  layer.ctx.clearRect(0, 0, LAYER_SIZE, LAYER_SIZE);
  return layer;
}

/** Shades the layer into a square canvas of `size` pixels. */
export function shade3D(size: number, look: Look3D): HTMLCanvasElement | null {
  const s = initGL();
  if (!s || !layer) return null;
  const { gl, canvas, uniforms } = s;
  const px = Math.max(128, Math.min(1600, Math.ceil(size / 64) * 64));
  if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
  gl.viewport(0, 0, px, px);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, layer.canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform1f(uniforms.yaw, look.yaw);
  gl.uniform1f(uniforms.pitch, look.pitch);
  gl.uniform1f(uniforms.depth, look.depth);
  gl.uniform1f(uniforms.time, look.time);
  gl.uniform1f(uniforms.kick, look.kick);
  gl.uniform1f(uniforms.finish, look.finish === 'chrome' ? 1 : look.finish === 'candy' ? 2 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return canvas;
}

/** Y2K render-studio set: dusk sky, glow, chrome grid floor and glints. */
export function drawStudioBackdrop(g: C, w: number, h: number, t: number): void {
  const horizon = h * 0.68;
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#17104a'); sky.addColorStop(0.42, '#6f66d9');
  sky.addColorStop(0.72, '#d9b8f4'); sky.addColorStop(1, '#ffe3f2');
  g.fillStyle = sky; g.fillRect(0, 0, w, horizon);
  const glow = g.createRadialGradient(w / 2, h * 0.48, 0, w / 2, h * 0.48, Math.max(w, h) * 0.5);
  glow.addColorStop(0, 'rgba(255,255,255,0.6)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow; g.fillRect(0, 0, w, h);
  const floor = g.createLinearGradient(0, horizon, 0, h);
  floor.addColorStop(0, '#f6c9ee'); floor.addColorStop(0.25, '#7a5fd0'); floor.addColorStop(1, '#140c3c');
  g.fillStyle = floor; g.fillRect(0, horizon, w, h - horizon);
  g.save();
  g.strokeStyle = 'rgba(190,240,255,0.5)';
  g.lineWidth = Math.max(1, Math.min(w, h) * 0.0018);
  g.beginPath();
  for (let i = -10; i <= 10; i++) {
    g.moveTo(w / 2 + i * w * 0.035, horizon);
    g.lineTo(w / 2 + i * w * 0.19, h);
  }
  for (let i = 0; i < 8; i++) {
    const z = (i + ((t * 0.35) % 1)) / 8;
    const y = horizon + (h - horizon) * z * z;
    g.moveTo(0, y); g.lineTo(w, y);
  }
  g.stroke();
  const glints: ReadonlyArray<readonly [number, number, number]> = [
    [0.12, 0.16, 0.030], [0.86, 0.12, 0.022], [0.78, 0.58, 0.016], [0.2, 0.6, 0.012], [0.62, 0.22, 0.010],
  ];
  glints.forEach(([x, y, r], i) => {
    const pulse = 0.65 + 0.35 * Math.sin(t * 2.1 + i * 1.7);
    drawConcaveStar4(g, x * w, y * h, r * Math.min(w, h) * pulse, 0, '#ffffff', null, 0, 0.12);
  });
  g.restore();
}
