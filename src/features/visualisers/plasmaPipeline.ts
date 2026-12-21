import {
  BLUR_FRAGMENT,
  COMPOSITE_FRAGMENT,
  DOWN_FRAGMENT,
  EYE_FRAGMENT,
  QUAD_VERTEX,
  WAVE_FRAGMENT,
} from './plasmaShaders';

type Uniforms = Map<string, WebGLUniformLocation | null>;

interface ProgramInfo {
  program: WebGLProgram;
  attrib: number;
  uniforms: Uniforms;
}

interface Target {
  fb: WebGLFramebuffer | null;
  tex: WebGLTexture | null;
  w: number;
  h: number;
}

export interface PlasmaUniforms {
  time: number;
  hue: number;
  sat: number;
  lum: number;
  bass: number;
  mid: number;
  treble: number;
  energy: number;
  beat: number;
  sens: number;
  glow: number;
  idle: number;
}

export interface PlasmaAudioPack {
  /** 64 RGBA texels; R carries the log-spaced spectrum. */
  spec: Uint8Array;
  /** 512 RGBA texels; G = left, B = right time-domain data packed around 0.5. */
  wave: Uint8Array;
}

function compile(gl: WebGLRenderingContext, type: number, source: string, label: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error(`${label}: could not create shader`);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? 'unknown error';
    gl.deleteShader(shader);
    throw new Error(`${label}: ${log}`);
  }
  return shader;
}

function link(
  gl: WebGLRenderingContext,
  vertex: WebGLShader,
  fragment: WebGLShader,
  label: string,
): ProgramInfo {
  const program = gl.createProgram();
  if (!program) throw new Error(`${label}: could not create program`);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? 'unknown error';
    gl.deleteProgram(program);
    throw new Error(`${label}: ${log}`);
  }
  return {
    program,
    attrib: gl.getAttribLocation(program, 'aPos'),
    uniforms: new Map<string, WebGLUniformLocation | null>(),
  };
}

/**
 * Software-hosted WebGL pipeline for the reference plasma scene.
 *
 * The shaders, render targets, bloom passes and composite are those of the
 * supplied demo (`visualiser-suite.html`); only the audio source and control
 * bindings are Studio's.
 */
export class PlasmaPipeline {
  readonly canvas: HTMLCanvasElement;
  readonly ok: boolean;

  private readonly gl: WebGLRenderingContext;
  private readonly quad: WebGLBuffer | null;
  private readonly specTex: WebGLTexture | null;
  private readonly waveTex: WebGLTexture | null;
  private readonly specData = new Uint8Array(64 * 4);
  private readonly waveData = new Uint8Array(512 * 4);
  private readonly programs: Record<'eye' | 'wave' | 'down' | 'blur' | 'comp', ProgramInfo>;
  private targets: { scene?: Target; bloomA?: Target; bloomB?: Target } = {};
  private glow = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl =
      (canvas.getContext('webgl', {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      }) as WebGLRenderingContext | null) ??
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (!gl) {
      this.ok = false;
      this.gl = null as unknown as WebGLRenderingContext;
      this.quad = null;
      this.specTex = null;
      this.waveTex = null;
      this.programs = null as unknown as PlasmaPipeline['programs'];
      return;
    }

    this.gl = gl;
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.specTex = this.makeDataTexture(64);
    this.waveTex = this.makeDataTexture(512);

    const vertexShader = compile(gl, gl.VERTEX_SHADER, QUAD_VERTEX, 'quad.vert');
    const build = (fragment: string, label: string) => {
      const v = compile(gl, gl.VERTEX_SHADER, QUAD_VERTEX, `${label}.vert`);
      const f = compile(gl, gl.FRAGMENT_SHADER, fragment, `${label}.frag`);
      return link(gl, v, f, label);
    };
    try {
      this.programs = {
        eye: build(EYE_FRAGMENT, 'eye'),
        wave: build(WAVE_FRAGMENT, 'wave'),
        down: build(DOWN_FRAGMENT, 'down'),
        blur: build(BLUR_FRAGMENT, 'blur'),
        comp: build(COMPOSITE_FRAGMENT, 'comp'),
      };
      gl.deleteShader(vertexShader);
      this.ok = true;
    } catch (error) {
      this.ok = false;
      this.programs = null as unknown as PlasmaPipeline['programs'];
      if (import.meta.env.DEV) console.warn('[plasma] shader setup failed', error);
    }
  }

  private makeDataTexture(width: number): WebGLTexture | null {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(width * 4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private makeTarget(width: number, height: number): Target {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fb, tex: texture, w: width, h: height };
  }

  resize(width: number, height: number) {
    if (!this.ok) return;
    const w = Math.max(2, Math.round(width));
    const h = Math.max(2, Math.round(height));
    if (this.canvas.width === w && this.canvas.height === h && this.targets.scene) return;
    this.canvas.width = w;
    this.canvas.height = h;
    const { gl } = this;
    for (const key of ['scene', 'bloomA', 'bloomB'] as const) {
      const target = this.targets[key];
      if (target) {
        gl.deleteFramebuffer(target.fb);
        gl.deleteTexture(target.tex);
      }
    }
    this.targets = {
      scene: this.makeTarget(w, h),
      bloomA: this.makeTarget(Math.max(2, w >> 2), Math.max(2, h >> 2)),
      bloomB: this.makeTarget(Math.max(2, w >> 2), Math.max(2, h >> 2)),
    };
  }

  private uniform(program: ProgramInfo, name: string): WebGLUniformLocation | null {
    if (!program.uniforms.has(name)) {
      program.uniforms.set(name, this.gl.getUniformLocation(program.program, name));
    }
    return program.uniforms.get(name) ?? null;
  }

  private bindQuad(program: ProgramInfo) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    if (program.attrib >= 0) {
      gl.enableVertexAttribArray(program.attrib);
      gl.vertexAttribPointer(program.attrib, 2, gl.FLOAT, false, 0, 0);
    }
  }

  private bindTexture(unit: number, texture: WebGLTexture | null) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  private uploadAudio(pack: PlasmaAudioPack) {
    const { gl } = this;
    this.specData.set(pack.spec.subarray(0, this.specData.length));
    gl.bindTexture(gl.TEXTURE_2D, this.specTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.specData);
    this.waveData.set(pack.wave.subarray(0, this.waveData.length));
    gl.bindTexture(gl.TEXTURE_2D, this.waveTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.waveData);
  }

  draw(mode: 'eye' | 'wave', uniforms: PlasmaUniforms, pack: PlasmaAudioPack) {
    if (!this.ok || !this.targets.scene || !this.targets.bloomA || !this.targets.bloomB) return;
    const { gl } = this;
    this.uploadAudio(pack);
    this.glow = uniforms.glow;

    const scene = this.targets.scene;
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fb);
    gl.viewport(0, 0, scene.w, scene.h);
    const program = this.programs[mode];
    gl.useProgram(program.program);
    this.bindQuad(program);
    this.bindTexture(0, this.specTex);
    this.bindTexture(1, this.waveTex);
    gl.uniform1i(this.uniform(program, 'uSpec'), 0);
    gl.uniform1i(this.uniform(program, 'uWave'), 1);
    gl.uniform2f(this.uniform(program, 'uRes'), scene.w, scene.h);
    gl.uniform1f(this.uniform(program, 'uTime'), uniforms.time);
    gl.uniform1f(this.uniform(program, 'uHue'), uniforms.hue);
    gl.uniform1f(this.uniform(program, 'uSat'), uniforms.sat);
    gl.uniform1f(this.uniform(program, 'uLum'), uniforms.lum);
    gl.uniform1f(this.uniform(program, 'uBass'), uniforms.bass);
    gl.uniform1f(this.uniform(program, 'uMid'), uniforms.mid);
    gl.uniform1f(this.uniform(program, 'uTreble'), uniforms.treble);
    gl.uniform1f(this.uniform(program, 'uEnergy'), uniforms.energy);
    gl.uniform1f(this.uniform(program, 'uBeat'), uniforms.beat);
    gl.uniform1f(this.uniform(program, 'uSens'), uniforms.sens);
    gl.uniform1f(this.uniform(program, 'uGlow'), uniforms.glow);
    gl.uniform1f(this.uniform(program, 'uIdle'), uniforms.idle);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    const bloomA = this.targets.bloomA;
    const bloomB = this.targets.bloomB;

    gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fb);
    gl.viewport(0, 0, bloomA.w, bloomA.h);
    gl.useProgram(this.programs.down.program);
    this.bindQuad(this.programs.down);
    this.bindTexture(0, scene.tex);
    gl.uniform1i(this.uniform(this.programs.down, 'uTex'), 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    const blur = this.programs.blur;
    gl.useProgram(blur.program);
    this.bindQuad(blur);
    for (let pass = 0; pass < 2; pass += 1) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomB.fb);
      gl.viewport(0, 0, bloomB.w, bloomB.h);
      this.bindTexture(0, bloomA.tex);
      gl.uniform1i(this.uniform(blur, 'uTex'), 0);
      gl.uniform2f(this.uniform(blur, 'uDir'), (1.4 + pass) / bloomA.w, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fb);
      gl.viewport(0, 0, bloomA.w, bloomA.h);
      this.bindTexture(0, bloomB.tex);
      gl.uniform1i(this.uniform(blur, 'uTex'), 0);
      gl.uniform2f(this.uniform(blur, 'uDir'), 0, (1.4 + pass) / bloomA.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, scene.w, scene.h);
    const composite = this.programs.comp;
    gl.useProgram(composite.program);
    this.bindQuad(composite);
    this.bindTexture(0, scene.tex);
    this.bindTexture(1, bloomA.tex);
    gl.uniform1i(this.uniform(composite, 'uScene'), 0);
    gl.uniform1i(this.uniform(composite, 'uBloom'), 1);
    gl.uniform1f(this.uniform(composite, 'uGlow'), this.glow);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

let shared: PlasmaPipeline | null = null;

export function packPlasmaAudio(audio: { spectrum: number[]; wave: number[]; level: number }): PlasmaAudioPack {
  const spec = new Uint8Array(64 * 4);
  for (let index = 0; index < 64; index += 1) {
    const source = audio.spectrum.length === 0 ? 0 : audio.spectrum[Math.floor((index / 64) * audio.spectrum.length)] ?? 0;
    spec[index * 4] = Math.round(Math.max(0, Math.min(1, source)) * 255);
    spec[index * 4 + 3] = 255;
  }
  const wave = new Uint8Array(512 * 4);
  for (let index = 0; index < 512; index += 1) {
    const source =
      audio.wave.length === 0 ? 0.5 : audio.wave[Math.floor((index / 512) * audio.wave.length)] ?? 0.5;
    const value = Math.round(Math.max(0, Math.min(1, source)) * 255);
    wave[index * 4 + 1] = value;
    wave[index * 4 + 2] = value;
    wave[index * 4 + 3] = 255;
  }
  return { spec, wave };
}

/**
 * Render the reference plasma shader into `ctx`, or report that WebGL is not
 * available so the caller can keep the canvas fallback.
 */
export function drawPlasmaShader(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
  mode: 'eye' | 'wave',
  frame: {
    time: number;
    audio: { level: number; bass: number; mid: number; treble: number; beat: number; spectrum: number[]; wave: number[] };
    sens: number;
    hueSpeed: number;
    glow: number;
    reduceMotion: boolean;
  },
): boolean {
  if (typeof document === 'undefined') return false;
  try {
    if (!shared) {
      shared = new PlasmaPipeline(document.createElement('canvas'));
    }
    if (!shared.ok || typeof shared.draw !== 'function') return false;
    const maxWidth = 1920;
    const scale = Math.min(1, maxWidth / Math.max(1, width));
    shared.resize(Math.round(width * scale), Math.round(height * scale));
    const audio = frame.audio;
    const idle = audio.level < 0.004 ? 1 : 0;
    shared.draw(
      mode,
      {
        time: frame.reduceMotion ? 0 : frame.time,
        hue: (0.17 + frame.time * frame.hueSpeed * 0.03) % 1,
        sat: 1,
        lum: 1,
        bass: audio.bass,
        mid: audio.mid,
        treble: audio.treble,
        energy: audio.level,
        beat: audio.beat,
        sens: frame.sens,
        glow: frame.glow,
        idle,
      },
      packPlasmaAudio(audio),
    );
    ctx.drawImage(shared.canvas, 0, 0, width, height);
    return true;
  } catch (error) {
    if (import.meta.env.DEV) console.warn('[plasma] WebGL render failed, using canvas fallback', error);
    return false;
  }
}
