import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FrameBase } from '@/engine/contracts';
import { SILENT_BANDS } from '@/engine/contracts';
import { drawMojiWebGL, splitMojiGlyphs } from '@/features/visualisers/mojiGL';
import { createMockContext } from './helpers/canvas';

const originalGetContext = HTMLCanvasElement.prototype.getContext;

function makeWebGL() {
  const drawArrays = vi.fn();
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
    ARRAY_BUFFER: 5, STREAM_DRAW: 6, FLOAT: 7, TEXTURE_2D: 8,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 9, RGBA: 10, UNSIGNED_BYTE: 11,
    TEXTURE_MIN_FILTER: 12, TEXTURE_MAG_FILTER: 13, LINEAR: 14,
    TEXTURE_WRAP_S: 15, TEXTURE_WRAP_T: 16, CLAMP_TO_EDGE: 17,
    BLEND: 18, SRC_ALPHA: 19, ONE_MINUS_SRC_ALPHA: 20, DEPTH_TEST: 21,
    COLOR_BUFFER_BIT: 22, TEXTURE0: 23, TRIANGLES: 24,
    createShader: () => ({}), shaderSource: () => undefined, compileShader: () => undefined,
    getShaderParameter: () => true, getShaderInfoLog: () => '', deleteShader: () => undefined,
    createProgram: () => ({}), attachShader: () => undefined, linkProgram: () => undefined,
    getProgramParameter: () => true, getProgramInfoLog: () => '', deleteProgram: () => undefined,
    createBuffer: () => ({}), getAttribLocation: (_program: unknown, name: string) => name === 'aPosition' ? 0 : 1,
    getUniformLocation: () => ({}), viewport: () => undefined, disable: () => undefined,
    clearColor: () => undefined, clear: () => undefined, useProgram: () => undefined,
    enable: () => undefined, blendFunc: () => undefined, bindBuffer: () => undefined,
    bufferData: () => undefined, enableVertexAttribArray: () => undefined,
    vertexAttribPointer: () => undefined, uniform1f: () => undefined, uniform3f: () => undefined,
    activeTexture: () => undefined, bindTexture: () => undefined, uniform1i: () => undefined,
    pixelStorei: () => undefined, texImage2D: () => undefined, texParameteri: () => undefined,
    createTexture: () => ({}), deleteTexture: () => undefined, flush: () => undefined,
    drawArrays,
  } as unknown as WebGLRenderingContext;
  return { gl, drawArrays };
}

function makeFrame(ctx: CanvasRenderingContext2D): FrameBase {
  return {
    ctx,
    width: 1280,
    height: 720,
    time: 1.5,
    duration: 12,
    audio: SILENT_BANDS,
    config: {
      word: 'FA‘ASAMOA',
      baseColor: '#f7f3ee',
      accentColor: '#e5484d',
      depth: 10,
      bounce: 1,
      wobble: 0.7,
      spacing: 1,
      glow: 0.35,
      tilt: 0.18,
      camera: 1,
    },
    typography: {} as FrameBase['typography'],
    fontStack: 'Inter, sans-serif',
    video: null,
    reduceMotion: false,
  };
}

describe('Moji Dance WebGL renderer', () => {
  it('keeps Samoan macrons and combining marks together as one glyph', () => {
    const decomposedMacron = `A${String.fromCharCode(0x0304)}`;
    expect(splitMojiGlyphs(`FA‘ASAMOA ā ${decomposedMacron}`)).toEqual([
      'F', 'A', '‘', 'A', 'S', 'A', 'M', 'O', 'A', ' ', 'ā', ' ', decomposedMacron,
    ]);
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
  });

  it('renders layered 3D glyphs into the shared transparent scene surface', () => {
    const { gl, drawArrays } = makeWebGL();
    HTMLCanvasElement.prototype.getContext = ((contextId: string) => {
      if (contextId === 'webgl' || contextId === 'experimental-webgl') return gl;
      if (contextId === '2d') return createMockContext();
      return null;
    }) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    const ctx = createMockContext();
    const drawImage = vi.fn();
    ctx.drawImage = drawImage;
    expect(drawMojiWebGL(makeFrame(ctx))).toBe(true);
    expect(drawArrays).toHaveBeenCalled();
    expect(drawImage).toHaveBeenCalled();
  });
});
