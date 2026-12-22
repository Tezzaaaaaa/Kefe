/**
 * Fluid Ink — GPU stable-fluids simulation.
 *
 * Ported from the reference studio's `FluidInk` engine: a half-float
 * stable-fluids solver (splat → vorticity → divergence → Jacobi pressure →
 * gradient subtract → advection) rendered as dye, with the same palettes,
 * presets and bloom pass as the source.
 */

type RGB = [number, number, number];

interface Fbo {
  t: WebGLTexture;
  f: WebGLFramebuffer;
  w: number;
  h: number;
  tx: [number, number];
}

interface DoubleFbo {
  r: Fbo;
  w: Fbo;
  tx: [number, number];
  swap(): void;
}

interface Program {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

const PALETTES: { name: string; c: RGB[] }[] = [
  ['Aurora', ['#06121e', '#1d6570', '#5de0bd', '#c4ffb0', '#9b7bff', '#f4c9ff']],
  ['Ocean', ['#020b20', '#064a79', '#087fbd', '#28d6d0', '#9cf7ed', '#e9ffff']],
  ['Ember', ['#16050b', '#6d102b', '#d52c43', '#ff6b35', '#ffc05b', '#fff1b0']],
  ['Violet', ['#10051d', '#45156e', '#8737c8', '#d05be8', '#ff9bd8', '#ffe8fb']],
  ['Neon', ['#030814', '#173bff', '#00c8ff', '#00f5a0', '#f5ff4b', '#ff4ecb']],
  ['Mono', ['#030303', '#24242a', '#50505a', '#858591', '#c7c7d0', '#ffffff']],
].map(([name, colours]) => ({ name: name as string, c: (colours as string[]).map(hex) }));

function hex(value: string): RGB {
  const n = parseInt(value.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export interface InkPreset {
  swirl: number;
  react: number;
  density: number;
  bloom: number;
  pal: number;
}

export const INK_PRESETS: Record<string, InkPreset> = {
  'ink-bloom': { swirl: 1.3, react: 1.7, density: 0.994, bloom: 0.7, pal: 0 },
  vortex: { swirl: 2.3, react: 1.5, density: 0.991, bloom: 0.85, pal: 3 },
  marbling: { swirl: 0.8, react: 1.2, density: 0.998, bloom: 0.35, pal: 1 },
  'liquid-chrome': { swirl: 1.1, react: 2, density: 0.993, bloom: 1.1, pal: 5 },
  'deep-ocean': { swirl: 1.5, react: 1.4, density: 0.997, bloom: 0.5, pal: 1 },
  kaleidoscope: { swirl: 2, react: 2.4, density: 0.99, bloom: 0.75, pal: 4 },
};

export const INK_PALETTE_NAMES = PALETTES.map((palette) => palette.name);

const VS =
  '#version 300 es\nprecision highp float;layout(location=0) in vec2 p;uniform vec2 texel;out vec2 vUv,vL,vR,vT,vB;' +
  'void main(){vUv=p*.5+.5;vL=vUv-vec2(texel.x,0.);vR=vUv+vec2(texel.x,0.);vT=vUv-vec2(0.,texel.y);vB=vUv+vec2(0.,texel.y);gl_Position=vec4(p,0.,1.);}';
const HD = '#version 300 es\nprecision highp float;precision highp sampler2D;in vec2 vUv,vL,vR,vT,vB;out vec4 o;';

const FRAGMENTS: Record<string, string> = {
  splat:
    HD +
    'uniform sampler2D uTarget;uniform float aspect,radius;uniform vec3 color;uniform vec2 point;void main(){vec2 p=vUv-point;p.x*=aspect;o=vec4(texture(uTarget,vUv).xyz+exp(-dot(p,p)/radius)*color,1.);}',
  adv:
    HD +
    'uniform sampler2D uVelocity,uSource;uniform vec2 texel;uniform float dt,diss;void main(){vec2 c=vUv-dt*texture(uVelocity,vUv).xy*texel;o=texture(uSource,c)/(1.+diss*dt);o.a=1.;}',
  div:
    HD +
    'uniform sampler2D uVelocity;void main(){float L=texture(uVelocity,vL).x,R=texture(uVelocity,vR).x,T=texture(uVelocity,vT).y,B=texture(uVelocity,vB).y;vec2 C=texture(uVelocity,vUv).xy;if(vL.x<0.)L=-C.x;if(vR.x>1.)R=-C.x;if(vT.y>1.)T=-C.y;if(vB.y<0.)B=-C.y;o=vec4(.5*(R-L+T-B),0.,0.,1.);}',
  curl:
    HD +
    'uniform sampler2D uVelocity;void main(){float L=texture(uVelocity,vL).y,R=texture(uVelocity,vR).y,T=texture(uVelocity,vT).x,B=texture(uVelocity,vB).x;o=vec4(.5*(R-L-T+B),0.,0.,1.);}',
  vort:
    HD +
    'uniform sampler2D uVelocity,uCurl;uniform float curl,dt;void main(){float L=texture(uCurl,vL).x,R=texture(uCurl,vR).x,T=texture(uCurl,vT).x,B=texture(uCurl,vB).x,C=texture(uCurl,vUv).x;vec2 f=.5*vec2(abs(T)-abs(B),abs(R)-abs(L));f/=length(f)+.0001;f*=curl*C;f.y*=-1.;vec2 v=texture(uVelocity,vUv).xy+f*dt;o=vec4(clamp(v,-1000.,1000.),0.,1.);}',
  pres:
    HD +
    'uniform sampler2D uPressure,uDivergence;void main(){float L=texture(uPressure,vL).x,R=texture(uPressure,vR).x,T=texture(uPressure,vT).x,B=texture(uPressure,vB).x;float d=texture(uDivergence,vUv).x;o=vec4((L+R+B+T-d)*.25,0.,0.,1.);}',
  grad:
    HD +
    'uniform sampler2D uPressure,uVelocity;void main(){float L=texture(uPressure,vL).x,R=texture(uPressure,vR).x,T=texture(uPressure,vT).x,B=texture(uPressure,vB).x;vec2 v=texture(uVelocity,vUv).xy-vec2(R-L,T-B);o=vec4(v,0.,1.);}',
  clear: HD + 'uniform sampler2D uTexture;uniform float value;void main(){o=value*texture(uTexture,vUv);}',
  disp:
    HD +
    'uniform sampler2D uTex;uniform vec2 texel;uniform float bloom,mirror;uniform vec3 bg;void main(){vec2 uv=vUv;if(mirror>.5)uv.x=.5-abs(uv.x-.5);vec3 c=texture(uTex,uv).rgb;vec3 g=vec3(0.);float s=0.;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){float w=exp(-float(i*i+j*j)*.28);g+=w*texture(uTex,uv+vec2(float(i),float(j))*texel*5.).rgb;s+=w;}g/=s;c+=g*bloom*.9;c=vec3(1.)-exp(-c*1.55);float lum=max(c.r,max(c.g,c.b));c+=pow(lum,2.4)*bloom*.12;vec2 q=vUv-.5;float vg=1.-dot(q,q)*.55;o=vec4(mix(bg,c,1.)*vg,1.);}',
};

let failed = false;

function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program | null {
  const make = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('[fluid ink shader]', gl.getShaderInfoLog(shader));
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
  gl.bindAttribLocation(program, 0, 'p');
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('[fluid ink program]', gl.getProgramInfoLog(program));
    return null;
  }
  const u: Record<string, WebGLUniformLocation | null> = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i += 1) {
    const active = gl.getActiveUniform(program, i);
    if (active) u[active.name] = gl.getUniformLocation(program, active.name);
  }
  return { p: program, u };
}

function doubleFbo(first: Fbo, second: Fbo): DoubleFbo {
  let read = first;
  let write = second;
  return {
    get r() {
      return read;
    },
    get w() {
      return write;
    },
    tx: read.tx,
    swap() {
      const swap = read;
      read = write;
      write = swap;
    },
  };
}

export class FluidInkSim {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: Record<string, Program | null> = {};
  private velocity: DoubleFbo | null = null;
  private dye: DoubleFbo | null = null;
  private divergence: Fbo | null = null;
  private curl: Fbo | null = null;
  private pressure: DoubleFbo | null = null;
  private width = 2;
  private height = 2;
  private lastTime = -1;
  private clock = 0;
  private kickPrev = 0;
  private seed = 0;
  private ready = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 2;
    this.canvas.height = 2;
    try {
      this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    } catch {
      this.gl = null;
    }
  }

  /** True once the solver's float render targets are available. */
  get available(): boolean {
    return this.ready;
  }

  private fbo(width: number, height: number, filter: number): Fbo | null {
    const gl = this.gl;
    if (!gl) return null;
    const t = gl.createTexture();
    const f = gl.createFramebuffer();
    if (!t || !f) return null;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteFramebuffer(f);
      gl.deleteTexture(t);
      return null;
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, f, w: width, h: height, tx: [1 / width, 1 / height] };
  }

  private build(): boolean {
    if (this.ready) return true;
    if (failed || !this.gl) return false;
    const gl = this.gl;
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
      failed = true;
      return false;
    }
    gl.getExtension('OES_texture_float_linear');
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const [name, source] of Object.entries(FRAGMENTS)) {
      const compiled = compile(gl, VS, source);
      if (!compiled) {
        failed = true;
        return false;
      }
      this.program[name] = compiled;
    }
    this.ready = true;
    return true;
  }

  /** (Re)allocate the simulation and dye targets for a display size. */
  resize(width: number, height: number): void {
    if (!this.build() || !this.gl) return;
    const gl = this.gl;
    const scale = Math.min(1, Math.sqrt(1_600_000 / Math.max(1, width * height)));
    const outW = Math.max(2, Math.round(width * scale));
    const outH = Math.max(2, Math.round(height * scale));
    if (this.canvas.width === outW && this.canvas.height === outH && this.velocity) return;
    this.canvas.width = outW;
    this.canvas.height = outH;
    this.width = outW;
    this.height = outH;

    const aspect = outW / outH;
    const sim: [number, number] = aspect >= 1 ? [Math.round(128 * aspect), 128] : [128, Math.round(128 / aspect)];
    const dye: [number, number] = aspect >= 1 ? [Math.round(640 * aspect), 640] : [640, Math.round(640 / aspect)];
    const dyeW = Math.min(dye[0], 1280);
    const dyeH = Math.min(dye[1], 1280);

    const simW = sim[0]!, simH = sim[1]!;
    const velA = this.fbo(simW, simH, gl.LINEAR);
    const velB = this.fbo(simW, simH, gl.LINEAR);
    const dyeA = this.fbo(dyeW, dyeH, gl.LINEAR);
    const dyeB = this.fbo(dyeW, dyeH, gl.LINEAR);
    const pressureA = this.fbo(simW, simH, gl.NEAREST);
    const pressureB = this.fbo(simW, simH, gl.NEAREST);
    const divergence = this.fbo(simW, simH, gl.NEAREST);
    const curl = this.fbo(simW, simH, gl.NEAREST);
    if (!velA || !velB || !dyeA || !dyeB || !pressureA || !pressureB || !divergence || !curl) return;

    this.velocity = doubleFbo(velA, velB);
    this.dye = doubleFbo(dyeA, dyeB);
    this.pressure = doubleFbo(pressureA, pressureB);
    this.divergence = divergence;
    this.curl = curl;
  }

  private blit(gl: WebGL2RenderingContext, target: Fbo | null): void {
    if (target) {
      gl.viewport(0, 0, target.w, target.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.f);
    } else {
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private use(gl: WebGL2RenderingContext, key: string, texel?: [number, number]): Record<string, WebGLUniformLocation | null> {
    const program = this.program[key];
    if (!program) return {};
    gl.useProgram(program.p);
    if (texel && program.u.texel) gl.uniform2f(program.u.texel, texel[0], texel[1]);
    return program.u;
  }

  private bind(gl: WebGL2RenderingContext, loc: WebGLUniformLocation | null | undefined, texture: WebGLTexture, unit: number): void {
    if (!loc) return;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(loc, unit);
  }

  private splat(x: number, y: number, dx: number, dy: number, colour: RGB, radius: number): void {
    const gl = this.gl;
    const velocity = this.velocity;
    const dye = this.dye;
    if (!gl || !velocity || !dye) return;
    let u = this.use(gl, 'splat', velocity.tx);
    this.bind(gl, u.uTarget, velocity.r.t, 0);
    if (u.aspect) gl.uniform1f(u.aspect, this.width / this.height);
    if (u.point) gl.uniform2f(u.point, x, y);
    if (u.color) gl.uniform3f(u.color, dx, dy, 0);
    if (u.radius) gl.uniform1f(u.radius, radius);
    this.blit(gl, velocity.w);
    velocity.swap();

    u = this.use(gl, 'splat', dye.tx);
    this.bind(gl, u.uTarget, dye.r.t, 0);
    if (u.color) gl.uniform3f(u.color, colour[0], colour[1], colour[2]);
    this.blit(gl, dye.w);
    dye.swap();
  }

  private step(dt: number, swirl: number, density: number): void {
    const gl = this.gl;
    const velocity = this.velocity;
    const dye = this.dye;
    const pressure = this.pressure;
    if (!gl || !velocity || !dye || !pressure || !this.curl || !this.divergence) return;

    let u = this.use(gl, 'curl', velocity.tx);
    this.bind(gl, u.uVelocity, velocity.r.t, 0);
    this.blit(gl, this.curl);

    u = this.use(gl, 'vort', velocity.tx);
    this.bind(gl, u.uVelocity, velocity.r.t, 0);
    this.bind(gl, u.uCurl, this.curl.t, 1);
    if (u.curl) gl.uniform1f(u.curl, 14 * swirl);
    if (u.dt) gl.uniform1f(u.dt, dt);
    this.blit(gl, velocity.w);
    velocity.swap();

    u = this.use(gl, 'div', velocity.tx);
    this.bind(gl, u.uVelocity, velocity.r.t, 0);
    this.blit(gl, this.divergence);

    u = this.use(gl, 'clear', velocity.tx);
    this.bind(gl, u.uTexture, pressure.r.t, 0);
    if (u.value) gl.uniform1f(u.value, 0.8);
    this.blit(gl, pressure.w);
    pressure.swap();

    u = this.use(gl, 'pres', velocity.tx);
    this.bind(gl, u.uDivergence, this.divergence.t, 0);
    for (let i = 0; i < 18; i += 1) {
      this.bind(gl, u.uPressure, pressure.r.t, 1);
      this.blit(gl, pressure.w);
      pressure.swap();
    }

    u = this.use(gl, 'grad', velocity.tx);
    this.bind(gl, u.uPressure, pressure.r.t, 0);
    this.bind(gl, u.uVelocity, velocity.r.t, 1);
    this.blit(gl, velocity.w);
    velocity.swap();

    u = this.use(gl, 'adv', velocity.tx);
    this.bind(gl, u.uVelocity, velocity.r.t, 0);
    this.bind(gl, u.uSource, velocity.r.t, 0);
    if (u.dt) gl.uniform1f(u.dt, dt);
    if (u.diss) gl.uniform1f(u.diss, 0.35);
    this.blit(gl, velocity.w);
    velocity.swap();

    u = this.use(gl, 'adv', dye.tx);
    this.bind(gl, u.uVelocity, velocity.r.t, 0);
    this.bind(gl, u.uSource, dye.r.t, 1);
    if (u.dt) gl.uniform1f(u.dt, dt);
    if (u.diss) gl.uniform1f(u.diss, (1 - density) * 58);
    this.blit(gl, dye.w);
    dye.swap();
  }

  private emit(dt: number, bass: number, mid: number, high: number, energy: number, kick: number, preset: InkPreset, palette: RGB[]): void {
    const t = this.clock;
    const phase = t * 0.08;
    const tr = (t * 0.08) % 1;
    const pulse = 0.14 + energy * preset.react * 0.55;
    const force = preset.swirl * (0.12 + energy * preset.react * 0.42) * 900;
    const x1 = tr * 1.24 - 0.12;
    const y1 = 0.18 + 0.64 * (0.5 + 0.5 * Math.sin(phase * 1.7));
    const x2 = (1 - tr) * 1.24 - 0.12;
    const y2 = 0.2 + 0.62 * (0.5 + 0.5 * Math.sin(phase * 1.25 + 2.1));
    const x3 = 0.16 + 0.68 * (0.5 + 0.5 * Math.sin(phase * 1.15 + 4.2));
    const y3 = tr * 1.24 - 0.12;
    const k = Math.min(1, dt * 60);
    const scale = (colour: RGB, amount: number): RGB => [colour[0] * amount * 2.4, colour[1] * amount * 2.4, colour[2] * amount * 2.4];

    this.splat(
      x1,
      y1,
      (Math.cos(phase * 0.8) * force + bass * preset.react * 800) * k,
      Math.sin(phase * 0.7) * force * k,
      scale(palette[2]!, 0.16 + pulse * 0.16),
      0.0016,
    );
    this.splat(
      x2,
      y2,
      Math.sin(phase * 0.65) * force * k,
      (Math.cos(phase * 0.55) * force + mid * preset.react * 500) * k,
      scale(palette[4]!, 0.13 + pulse * 0.12),
      0.0014,
    );
    if (high > 0.04 || Math.sin(phase * 1.8) > 0.72) {
      this.splat(
        x3,
        y3,
        Math.cos(phase) * force * 0.55 * k,
        Math.sin(phase * 1.1) * force * 0.55 * k,
        scale(palette[3]!, 0.07 + high * preset.react * 0.14),
        0.0009,
      );
    }
    if (kick > 0.35 && kick > this.kickPrev + 0.05) {
      this.seed = (this.seed * 9301 + 49297) % 233280;
      const r = this.seed / 233280;
      const angle = r * 6.283;
      const cx = 0.5 + 0.3 * Math.cos(angle * 3.1);
      const cy = 0.5 + 0.3 * Math.sin(angle * 2.3);
      for (let i = 0; i < 3; i += 1) {
        const a = angle + i * 2.094;
        this.splat(
          cx,
          cy,
          Math.cos(a) * kick * preset.react * 700,
          Math.sin(a) * kick * preset.react * 700,
          scale(palette[(i % 3) + 2]!, kick * 0.5),
          0.002,
        );
      }
    }
    this.kickPrev = kick;
  }

  /**
   * Advance and draw one frame. Returns false when the browser cannot run the
   * half-float solver, so the caller can fall back to the 2D ink painter.
   */
  render(width: number, height: number, time: number, audio: { bass: number; mid: number; treble: number; level: number; beat: number }, preset: InkPreset): boolean {
    if (!this.build() || !this.gl) return false;
    this.resize(width, height);
    if (!this.velocity || !this.dye) return false;

    let dt = this.lastTime < 0 ? 0 : Math.min(0.033, Math.max(0, time - this.lastTime));
    if (time < this.lastTime || time - this.lastTime > 0.5) dt = 0;
    this.lastTime = time;
    if (dt > 0) this.clock += dt;

    if (dt > 0) {
      this.emit(dt, audio.bass, audio.mid, audio.treble, audio.level, audio.beat, preset, PALETTES[Math.round(preset.pal) % PALETTES.length]!.c);
      this.step(dt, preset.swirl, preset.density);
    }

    const gl = this.gl;
    const u = this.use(gl, 'disp', this.dye.tx);
    this.bind(gl, u.uTex, this.dye.r.t, 0);
    if (u.bloom) gl.uniform1f(u.bloom, preset.bloom);
    if (u.mirror) gl.uniform1f(u.mirror, 0);
    const background = PALETTES[Math.round(preset.pal) % PALETTES.length]!.c[0]!;
    if (u.bg) gl.uniform3f(u.bg, background[0] * 0.6, background[1] * 0.6, background[2] * 0.6);
    this.blit(gl, null);
    return true;
  }
}

let shared: FluidInkSim | null = null;

/** Shared solver instance; the stage is GL-heavy so one per page is plenty. */
export function fluidInkSim(): FluidInkSim | null {
  if (failed) return null;
  if (!shared) shared = new FluidInkSim();
  return shared;
}
