import { bindQuad, compile, drawGL, locations } from '../gl';
import { shaderScene } from '../shader';
import { makeEffect } from '../visualiser';
import { normalMatrix, modelMatrix, multiply, perspective, sphereMesh, translation, type SphereMesh } from '../sphere';
import { OpArtFS, OrbFS, OrbVS, SpikeFS, SpikeVS } from '../shaders/greySet';

type Variant = 'opart' | 'orb' | 'spikes';

interface Stage {
  program: WebGLProgram;
  positions: WebGLBuffer | null;
  indices: WebGLBuffer | null;
  attribute: number;
  mesh: SphereMesh;
  loc: Record<string, WebGLUniformLocation | null>;
}

const stages = new WeakMap<WebGLRenderingContext, Map<Variant, Stage | null>>();

const UNIFORMS = [
  'modelViewMatrix',
  'projectionMatrix',
  'normalMatrix',
  'uRes',
  'uT',
  'uDpr',
  'uTime',
  'uSub',
  'uLowMid',
  'uHighMid',
  'uTreble',
  'uBeat',
  'uSnare',
  'uHatBurst',
  'uBassPunch',
  'uMidShear',
  'uWaveSculpt',
  'uSpikeGain',
  'uShearPhase',
  'uHoverPoint',
  'uHoverStrength',
  'uDensity',
  'uAperture',
  'uChromatic',
];

function n(config: Record<string, number | string | boolean>, key: string, fallback: number): number {
  const value = config[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Compile one reference material on the shared stage, once. */
function stage(gl: WebGLRenderingContext, variant: Variant): Stage | null {
  let cache = stages.get(gl);
  if (!cache) {
    cache = new Map();
    stages.set(gl, cache);
  }
  const cached = cache.get(variant);
  if (cached !== undefined) return cached;

  if (variant !== 'opart') gl.getExtension('OES_standard_derivatives');
  const vertex = variant === 'spikes' ? SpikeVS : variant === 'orb' ? OrbVS : undefined;
  const fragment = variant === 'spikes' ? SpikeFS : variant === 'orb' ? OrbFS : OpArtFS;
  const program = compile(gl, fragment, vertex);
  if (!program) {
    cache.set(variant, null);
    return null;
  }

  let mesh: SphereMesh = { positions: new Float32Array(0), indices: new Uint16Array(0), count: 0 };
  let positions: WebGLBuffer | null = null;
  let indices: WebGLBuffer | null = null;
  let attribute = -1;

  if (variant === 'opart') {
    positions = bindQuad(gl, program);
  } else {
    mesh = sphereMesh(1.05, 128, 112);
    positions = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positions);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
    attribute = gl.getAttribLocation(program, 'position');
    indices = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  }

  const created: Stage = { program, positions, indices, attribute, mesh, loc: locations(gl, program, UNIFORMS) };
  cache.set(variant, created);
  return created;
}

const SPHERE_CONTROLS = [
  { key: 'speed', label: 'Rotation speed', type: 'slider' as const, min: 0, max: 3, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×`, group: 'Motion' },
  { key: 'density', label: 'Dot density', type: 'slider' as const, min: 60, max: 280, step: 1, default: 155, format: (v: number) => v.toFixed(0), group: 'Surface' },
  { key: 'aperture', label: 'Dot size', type: 'slider' as const, min: 0.08, max: 0.45, step: 0.005, default: 0.285, format: (v: number) => v.toFixed(3), group: 'Surface' },
  { key: 'chromatic', label: 'Chromatic rim', type: 'slider' as const, min: 0, max: 3, step: 0.05, default: 1.25, format: (v: number) => `${v.toFixed(2)}×`, group: 'Surface' },
  { key: 'motion', label: 'Drift', type: 'slider' as const, min: 0, max: 2, step: 0.05, default: 0.6, format: (v: number) => `${v.toFixed(2)}×`, group: 'Motion' },
  { key: 'reactivity', label: 'Audio reactivity', type: 'slider' as const, min: 0, max: 3, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×`, group: 'Audio response' },
];

export const greyOpArt = shaderScene({
  id: 'grey-opart',
  name: 'Radial Op-Art',
  description: 'A lattice of hand-drawn grey rings that flex with the beat.',
  category: 'Gradients',
  fragment: OpArtFS,
  uniforms: ['uRes', 'uT', 'uBass', 'uMid', 'uHigh', 'uDpr'],
  defaults: {},
  controls: [],
  draw({ gl, loc, time, audio, width, height }) {
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform1f(loc.uT, time);
    gl.uniform1f(loc.uBass, audio.bass);
    gl.uniform1f(loc.uMid, audio.mid);
    gl.uniform1f(loc.uHigh, audio.treble);
    gl.uniform1f(loc.uDpr, 1);
  },
});

function createSphereScene(variant: Exclude<Variant, 'opart'>, id: string, name: string, description: string, category: string) {
  return makeEffect({
    id,
    name,
    description,
    category,
    controls: SPHERE_CONTROLS,
    draw(frame) {
      const audio = frame.audio;
      const config = frame.config;
      const react = n(config, 'reactivity', 1);
      const speed = n(config, 'speed', 1);
      const bass = Math.min(1.4, audio.bass * react);
      const mid = Math.min(1.4, audio.mid * react);
      const treble = Math.min(1.4, audio.treble * react);
      const beat = Math.min(1, audio.beat * react);
      const time = frame.time * speed;
      const motion = n(config, 'motion', 0.6);
      const density = n(config, 'density', 155);
      const aperture = n(config, 'aperture', 0.285);
      const chromatic = n(config, 'chromatic', 1.25);
      const bassPunch = variant === 'spikes' ? 1.85 : 1.45;
      const scale = 1 + (bass * 0.06 + beat * 0.065) * bassPunch;

      drawGL(frame, (gl, width, height) => {
        const current = stage(gl, variant);
        if (!current) return;
        gl.useProgram(current.program);
        const loc = current.loc;
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.disable(gl.CULL_FACE);
        gl.clear(gl.DEPTH_BUFFER_BIT);

        const aspect = width / Math.max(1, height);
        const cameraZ = width < 640 ? 4.05 : 3.45;
        const projection = perspective(38, aspect, 0.1, 100);
        const view = translation(0, 0, -cameraZ);
        const yaw = time * 0.35 * motion + Math.sin(time * 1.15) * 0.24;
        const pitch = Math.sin(time * 1.45 + mid * 2) * (0.16 + mid * 0.2) * Math.min(1.6, motion)
          + Math.sin(time * 1.1 + bass * 1.8) * (0.14 + beat * 0.15) * Math.min(1.6, motion);
        const roll = Math.sin(time * 1.05 + mid * 1.8) * 0.12 * motion;
        const model = modelMatrix(scale, pitch, yaw, roll);
        const modelView = multiply(view, model);

        if (loc.modelViewMatrix) gl.uniformMatrix4fv(loc.modelViewMatrix, false, modelView);
        if (loc.projectionMatrix) gl.uniformMatrix4fv(loc.projectionMatrix, false, projection);
        if (loc.normalMatrix) gl.uniformMatrix3fv(loc.normalMatrix, false, normalMatrix(modelView));
        if (loc.uTime) gl.uniform1f(loc.uTime, time);
        if (loc.uSub) gl.uniform1f(loc.uSub, bass);
        if (loc.uLowMid) gl.uniform1f(loc.uLowMid, mid);
        if (loc.uHighMid) gl.uniform1f(loc.uHighMid, mid * 0.55 + treble * 0.45);
        if (loc.uTreble) gl.uniform1f(loc.uTreble, treble);
        if (loc.uBeat) gl.uniform1f(loc.uBeat, beat);
        if (loc.uSnare) gl.uniform1f(loc.uSnare, beat * 0.55);
        if (loc.uHatBurst) gl.uniform1f(loc.uHatBurst, Math.min(1, Math.pow(treble, 1.6)));
        if (loc.uBassPunch) gl.uniform1f(loc.uBassPunch, bassPunch);
        if (loc.uMidShear) gl.uniform1f(loc.uMidShear, variant === 'spikes' ? 1.75 : 1.35);
        if (loc.uWaveSculpt) gl.uniform1f(loc.uWaveSculpt, variant === 'spikes' ? 1.5 : 0.95);
        if (loc.uSpikeGain) gl.uniform1f(loc.uSpikeGain, variant === 'spikes' ? 1.75 : 1.15);
        if (loc.uShearPhase) gl.uniform1f(loc.uShearPhase, time * (0.4 + mid * 2 + beat * 2.3));
        if (loc.uHoverPoint) gl.uniform3f(loc.uHoverPoint, 0, 0, 1);
        if (loc.uHoverStrength) gl.uniform1f(loc.uHoverStrength, 0);
        if (loc.uDensity) gl.uniform1f(loc.uDensity, density);
        if (loc.uAperture) gl.uniform1f(loc.uAperture, aperture);
        if (loc.uChromatic) gl.uniform1f(loc.uChromatic, chromatic);

        if (current.positions) gl.bindBuffer(gl.ARRAY_BUFFER, current.positions);
        if (current.attribute >= 0) {
          gl.enableVertexAttribArray(current.attribute);
          gl.vertexAttribPointer(current.attribute, 3, gl.FLOAT, false, 0, 0);
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, current.indices);
        gl.drawElements(gl.TRIANGLES, current.mesh.count, gl.UNSIGNED_SHORT, 0);
        gl.disable(gl.DEPTH_TEST);
      });
    },
  });
}

export const greySpikes = createSphereScene(
  'spikes',
  'grey-spikes',
  'Spectral Spikes',
  "Grey Orb's sharp, spectral-spike shader variant.",
  'Light & Spectrum',
);

export const greyOrb = createSphereScene(
  'orb',
  'grey-classic',
  'Grey Orb',
  'A 3D halftone sphere sculpted by the audio spectrum.',
  'Particles',
);
