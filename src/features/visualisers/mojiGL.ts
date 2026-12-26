/**
 * Moji Dance WebGL typography renderer.
 * Text is rasterised into glyph textures, then each glyph is animated as a
 * perspective-projected, depth-layered 3D object. The shared GL surface is
 * composited into Kefe's scene canvas, so preview and export use one renderer.
 */
import type { FrameBase } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { drawGL } from './gl';

type GL = WebGLRenderingContext;
interface Glyph { texture: WebGLTexture; width: number; }
interface Pipeline {
  program: WebGLProgram;
  buffer: WebGLBuffer;
  position: number;
  uv: number;
  uniforms: Record<string, WebGLUniformLocation | null>;
  glyphs: Map<string, Glyph>;
}
let pipeline: Pipeline | null = null;

const VS = `
attribute vec3 aPosition;
attribute vec2 aUv;
uniform float uAspect;
uniform float uScale;
uniform float uSquash;
uniform float uX;
uniform float uY;
uniform float uRotX;
uniform float uRotY;
uniform float uRotZ;
uniform float uLayer;
varying vec2 vUv;
varying float vLight;
void main() {
  vec3 p = aPosition;
  float cz = cos(uRotZ), sz = sin(uRotZ);
  float cx = cos(uRotX), sx = sin(uRotX);
  float cy = cos(uRotY), sy = sin(uRotY);
  p.xy = mat2(cz, -sz, sz, cz) * p.xy;
  p.yz = mat2(cx, -sx, sx, cx) * p.yz;
  p.xz = mat2(cy, sy, -sy, cy) * p.xz;
  p.z += uLayer;
  p.xy *= uScale;
  p.y *= uSquash;
  p.x += uX;
  p.y += uY;
  float perspective = 2.8 / (2.8 + p.z);
  gl_Position = vec4(p.x * perspective / uAspect, p.y * perspective, p.z * 0.08, 1.0);
  vUv = aUv;
  vLight = clamp(0.72 + p.z * 0.9 + sin(uRotY) * 0.16, 0.25, 1.15);
}`;
const FS = `
precision mediump float;
uniform sampler2D uGlyph;
uniform vec3 uColor;
uniform float uAlpha;
uniform float uFace;
varying vec2 vUv;
varying float vLight;
void main() {
  float mask = texture2D(uGlyph, vUv).a;
  if (mask < 0.025) discard;
  vec3 face = mix(uColor * vLight, uColor * (0.78 + 0.22 * vUv.y), uFace);
  gl_FragColor = vec4(face, mask * uAlpha);
}`;

function getPipeline(gl: GL): Pipeline | null {
  if (pipeline) return pipeline;
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('[moji] shader compile failed', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };
  const vs = compile(gl.VERTEX_SHADER, VS), fs = compile(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('[moji] program link failed', gl.getProgramInfoLog(program));
    gl.deleteProgram(program); return null;
  }
  const buffer = gl.createBuffer();
  if (!buffer) return null;
  const names = ['uAspect','uScale','uSquash','uX','uY','uRotX','uRotY','uRotZ','uLayer','uGlyph','uColor','uAlpha','uFace'];
  const uniforms: Pipeline['uniforms'] = {};
  for (const name of names) uniforms[name] = gl.getUniformLocation(program, name);
  pipeline = {
    program, buffer,
    position: gl.getAttribLocation(program, 'aPosition'),
    uv: gl.getAttribLocation(program, 'aUv'),
    uniforms, glyphs: new Map(),
  };
  return pipeline;
}

export function splitMojiGlyphs(value: string): string[] {
  const IntlWithSegmenter = Intl as typeof Intl & { Segmenter?: new (locale?: string, options?: { granularity: 'grapheme' }) => { segment(input: string): Iterable<{ segment: string }> } };
  if (IntlWithSegmenter.Segmenter) {
    const segmenter = new IntlWithSegmenter.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(value), (part) => part.segment);
  }
  return value.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [...value];
}

function colour(hex: string): [number, number, number] {
  const raw = hex.replace('#', '');
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const n = Number.parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [0.9, 0.28, 0.3];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function glyphTexture(gl: GL, p: Pipeline, char: string, font: string): Glyph | null {
  const key = font + '|' + char;
  const cached = p.glyphs.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 768;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 768, 768);
  ctx.font = font;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(char, 384, 384, 700);
  const measured = ctx.measureText(char).width;
  const texture = gl.createTexture();
  if (!texture) return null;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const glyph = { texture, width: Math.max(0.25, measured / 768) };
  p.glyphs.set(key, glyph);
  if (p.glyphs.size > 32) {
    const oldest = p.glyphs.entries().next().value as [string, Glyph] | undefined;
    if (oldest) { gl.deleteTexture(oldest[1].texture); p.glyphs.delete(oldest[0]); }
  }
  return glyph;
}

function drawGlyph(gl: GL, p: Pipeline, glyph: Glyph, x: number, y: number,
  scale: number, squash: number, rx: number, ry: number, rz: number, layer: number,
  tint: [number, number, number], alpha: number, face: number, aspect: number) {
  const halfW = glyph.width * 0.5, halfH = 0.5;
  const vertices = new Float32Array([
    -halfW,-halfH,0, 0,1,  halfW,-halfH,0, 1,1, -halfW,halfH,0, 0,0,
    -halfW,halfH,0, 0,0, halfW,-halfH,0, 1,1, halfW,halfH,0, 1,0,
  ]);
  gl.bindBuffer(gl.ARRAY_BUFFER, p.buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STREAM_DRAW);
  gl.enableVertexAttribArray(p.position);
  gl.vertexAttribPointer(p.position, 3, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(p.uv);
  gl.vertexAttribPointer(p.uv, 2, gl.FLOAT, false, 20, 12);
  const u = p.uniforms;
  gl.uniform1f(u.uAspect ?? null, aspect); gl.uniform1f(u.uScale ?? null, scale);
  gl.uniform1f(u.uSquash ?? null, squash);
  gl.uniform1f(u.uX ?? null, x); gl.uniform1f(u.uY ?? null, y);
  gl.uniform1f(u.uRotX ?? null, rx); gl.uniform1f(u.uRotY ?? null, ry); gl.uniform1f(u.uRotZ ?? null, rz);
  gl.uniform1f(u.uLayer ?? null, layer);
  gl.uniform3f(u.uColor ?? null, tint[0], tint[1], tint[2]);
  gl.uniform1f(u.uAlpha ?? null, alpha); gl.uniform1f(u.uFace ?? null, face);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, glyph.texture);
  gl.uniform1i(u.uGlyph ?? null, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

export function drawMojiWebGL(frame: FrameBase): boolean {
  const config = frame.config;
  const text = readString(config, 'word', 'MOJI').trim().slice(0, 12) || 'MOJI';
  const faceColour = colour(readString(config, 'baseColor', '#f7f3ee'));
  const sideColour = colour(readString(config, 'accentColor', '#e5484d'));
  const depth = Math.max(2, Math.min(28, Math.round(readNumber(config, 'depth', 14))));
  const bounce = readNumber(config, 'bounce', 1);
  const wobble = readNumber(config, 'wobble', 0.7);
  const spacing = readNumber(config, 'spacing', 1);
  const glow = readNumber(config, 'glow', 0.35);
  const tilt = readNumber(config, 'tilt', 0.18);
  const camera = readNumber(config, 'camera', 1);
  const fontSize = 560;
  const font = `900 ${fontSize}px ${frame.fontStack || 'Arial, sans-serif'}`;
  const time = frame.reduceMotion ? 0 : frame.time;
  const { audio } = frame;
  let rendered = false;

  rendered = drawGL(frame, (gl, width, height) => {
    const p = getPipeline(gl);
    if (!p) throw new Error('Moji WebGL pipeline unavailable');
    gl.useProgram(p.program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const chars = splitMojiGlyphs(text);
    const glyphs = chars.map((char) => glyphTexture(gl, p, char, font));
    const valid = glyphs.map((glyph) => glyph ?? { texture: null, width: 0.5 });
    const widths = valid.map((glyph) => glyph.width * spacing);
    const total = widths.reduce((sum, value) => sum + value, 0);
    const fit = Math.min(1.8, 1.62 / Math.max(0.01, total));
    const totalFit = total * fit;
    let cursor = -totalFit / 2;
    const aspect = width / Math.max(1, height);
    const energy = Math.min(1, audio.level * 0.55 + audio.bass * 0.65);
    const pulse = audio.beat * bounce;
    const side = sideColour;
    const layers = Math.max(2, Math.min(depth, 24));
    valid.forEach((glyph, index) => {
      if (!glyph.texture) { cursor += widths[index]! * fit; return; }
      const phase = time * (2.4 + index * 0.035) + index * 0.82;
      const band = audio.spectrum[index % Math.max(1, audio.spectrum.length)] ?? 0;
      const lift = frame.reduceMotion ? 0 : Math.sin(phase) * wobble * 0.045 * (0.25 + energy);
      const kick = pulse * 0.06 * (index % 2 ? 0.72 : 1);
      const squash = 1 - Math.min(0.14, (audio.bass * bounce + pulse * 0.4) * 0.11);
      const stretch = 1 + Math.min(0.16, (band * wobble + pulse * 0.5) * 0.12);
      const rx = frame.reduceMotion ? 0 : Math.sin(phase * 0.7) * tilt * 0.5;
      const ry = frame.reduceMotion ? 0 : Math.cos(phase * 0.55) * tilt + (band - 0.25) * tilt * 0.2;
      const rz = frame.reduceMotion ? 0 : Math.sin(phase * 0.8) * wobble * 0.045;
      const x = cursor + (widths[index]! * fit) / 2;
      const y = lift + kick;
      const scale = 1.5 * fit * camera * (1 + energy * 0.025);
      for (let layer = layers; layer >= 1; layer -= 1) {
        const shade = 0.48 + (1 - layer / layers) * 0.36;
        // A tiny diagonal offset exposes the extruded side wall at each depth slice.
        const extrude = layer * 0.0018;
        drawGlyph(gl, p, glyph, x + extrude, y - extrude, scale * stretch, squash, rx, ry, rz,
          layer * 0.014, [side[0] * shade, side[1] * shade, side[2] * shade],
          1, 0, aspect);
      }
      drawGlyph(gl, p, glyph, x, y, scale * stretch, squash, rx, ry, rz,
        (layers + 1) * 0.014, faceColour, 1, 1, aspect);
      cursor += widths[index]! * fit;
    });
    if (glow > 0) {
      // A restrained audio halo is composited by the 2D stage behind the type.
      gl.flush();
    }
  }, 1, 3840, 2160, [0, 0, 0, 0]);
  if (!rendered) return false;

  if (glow > 0) {
    const { ctx, width, height } = frame;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = glow * (0.12 + audio.level * 0.12 + audio.beat * 0.12);
    const radius = Math.min(width, height) * (0.2 + audio.beat * 0.1);
    const halo = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, radius);
    halo.addColorStop(0, readString(config, 'accentColor', '#e5484d'));
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
  return true;
}
