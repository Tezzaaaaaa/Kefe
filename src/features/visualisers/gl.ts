/**
 * Shared WebGL compositor for the imported visualiser suite.
 *
 * The scene catalogue is authored in WebGL, while the project renderer paints
 * on a single Canvas2D stage. One offscreen GL surface is reused by every
 * scene, then blitted into the frame — so previews, scrubbing and recorded
 * export all show the same pixels without spawning a context per thumbnail.
 */
import type { AudioBands, FrameBase } from '@/engine/contracts';

type GL = WebGLRenderingContext;

interface Surface {
  canvas: HTMLCanvasElement;
  gl: GL;
}

let surface: Surface | null = null;

function getSurface(): Surface | null {
  if (surface) return surface;
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const gl = (canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    }) ?? canvas.getContext('experimental-webgl')) as GL | null;
    if (!gl) return null;
    surface = { canvas, gl };
    return surface;
  } catch {
    return null;
  }
}

export const QUAD_VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

export function quad(gl: GL): WebGLBuffer {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  return buffer;
}

export function compile(gl: GL, fragment: string, vertex = QUAD_VS): WebGLProgram | null {
  const make = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('[visualiser shader]', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };
  const vs = make(gl.VERTEX_SHADER, vertex);
  const fs = make(gl.FRAGMENT_SHADER, fragment);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('[visualiser program]', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

export function bindQuad(gl: GL, program: WebGLProgram): WebGLBuffer {
  const buffer = quad(gl);
  const attribute = gl.getAttribLocation(program, 'a');
  if (attribute >= 0) {
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
  }
  return buffer;
}

export function locations(gl: GL, program: WebGLProgram, names: readonly string[]): Record<string, WebGLUniformLocation | null> {
  const result: Record<string, WebGLUniformLocation | null> = {};
  for (const name of names) result[name] = gl.getUniformLocation(program, name);
  return result;
}

/** 128-sample log-spaced spectrum, ready for a LUMINANCE texture. */
export function spectrumBytes(audio: AudioBands, size = 128): Uint8Array {
  const bytes = new Uint8Array(size);
  const source = audio.spectrum;
  for (let i = 0; i < size; i += 1) {
    const at = (i / size) * (source.length - 1);
    const low = Math.floor(at);
    const high = Math.min(source.length - 1, low + 1);
    const mix = at - low;
    const value = (source[low] ?? 0) * (1 - mix) + (source[high] ?? 0) * mix;
    bytes[i] = Math.max(0, Math.min(255, Math.round(value * 255)));
  }
  return bytes;
}

export function audioBytes(audio: AudioBands, size = 128): Uint8Array {
  const bytes = new Uint8Array(size);
  for (let i = 0; i < size; i += 1) {
    const sample = audio.wave[Math.floor((i / size) * audio.wave.length)] ?? 0.5;
    bytes[i] = Math.max(0, Math.min(255, Math.round(sample * 255)));
  }
  return bytes;
}

export function makeAudioTexture(gl: GL): WebGLTexture | null {
  const texture = gl.createTexture();
  if (!texture) return null;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

export function uploadLuminance(gl: GL, texture: WebGLTexture, bytes: Uint8Array, width: number, height = 1): void {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, width, height, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes);
}

/**
 * Render one scene frame into the shared GL surface and blit it onto the
 * project canvas. Returns false when WebGL is unavailable so scenes can show
 * a restrained 2D fallback instead of throwing.
 */
export function drawGL(
  frame: FrameBase,
  render: (gl: GL, width: number, height: number) => void,
  opacity = 1,
  maxWidth = 1920,
  maxHeight = 1080,
  clearColour: [number, number, number, number] = [0, 0, 0, 1],
): boolean {
  const stage = getSurface();
  if (!stage) return false;
  const { gl, canvas } = stage;
  const width = Math.max(2, Math.min(maxWidth, Math.round(frame.width)));
  const height = Math.max(2, Math.min(maxHeight, Math.round(frame.height)));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  try {
    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.clearColor(clearColour[0], clearColour[1], clearColour[2], clearColour[3]);
    gl.clear(gl.COLOR_BUFFER_BIT);
    render(gl, width, height);
    gl.flush();
    frame.ctx.save();
    frame.ctx.globalAlpha *= opacity;
    frame.ctx.drawImage(canvas, 0, 0, frame.width, frame.height);
    frame.ctx.restore();
    return true;
  } catch (error) {
    console.error('[visualiser]', error);
    return false;
  }
}

export function audioLevels(audio: AudioBands): [number, number, number, number] {
  return [audio.bass, audio.mid, audio.treble, audio.level];
}
