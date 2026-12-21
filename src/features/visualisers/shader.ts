import type { AudioBands, FrameBase, VisualiserRenderer } from '@/engine/contracts';
import { readNumber } from '@/engine/contracts';
import { bindQuad, compile, drawGL, locations } from './gl';

export type UniformLocations<U extends readonly string[]> = { [K in U[number]]: WebGLUniformLocation };

export interface ShaderDrawContext<U extends readonly string[] = readonly string[]> {
  gl: WebGLRenderingContext;
  loc: UniformLocations<U>;
  config: Record<string, number | string | boolean>;
  time: number;
  audio: AudioBands;
  width: number;
  height: number;
}

export interface ShaderSceneOptions<U extends readonly string[] = readonly string[]> {
  id: string;
  name: string;
  description: string;
  category: string;
  fragment: string;
  uniforms: U;
  controls: VisualiserRenderer['controls'];
  defaults: Record<string, number | string | boolean>;
  opacity?: number;
  draw: (context: ShaderDrawContext<U>) => void;
  fallback?: (frame: FrameBase) => void;
}

/** A single-fragment-shader scene on the shared GL stage. */
export function shaderScene<const U extends readonly string[]>(options: ShaderSceneOptions<U>): VisualiserRenderer {
  let program: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  let loc = {} as UniformLocations<U>;
  const config = { ...options.defaults };
  const controls = [
    {
      key: 'speed',
      label: 'Speed',
      type: 'slider' as const,
      min: 0.2,
      max: 2,
      step: 0.05,
      default: 1,
      format: (value: number) => `${value.toFixed(2)}×`,
    },
    {
      key: 'intensity',
      label: 'Intensity',
      type: 'slider' as const,
      min: 0.2,
      max: 2,
      step: 0.05,
      default: 1,
      format: (value: number) => `${value.toFixed(2)}×`,
    },
    ...options.controls,
  ];
  const defaultConfig: Record<string, number | string | boolean> = {};
  for (const control of controls) defaultConfig[control.key] = control.default;
  for (const [key, value] of Object.entries(options.defaults)) defaultConfig[key] = value;

  return {
    kind: 'visualiser',
    id: options.id,
    name: options.name,
    description: options.description,
    category: options.category,
    controls,
    defaultConfig,
    draw(frame) {
      const ok = drawGL(
        frame,
        (gl, width, height) => {
          if (!program) {
            program = compile(gl, options.fragment);
            if (!program) return;
            buffer = bindQuad(gl, program);
            loc = locations(gl, program, options.uniforms) as unknown as UniformLocations<U>;
          }
          gl.useProgram(program);
          if (buffer) gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          const merged = { ...config, ...frame.config };
          options.draw({
            gl,
            loc,
            config: merged,
            time: frame.time * readNumber(frame.config, 'speed', 1),
            audio: frame.audio,
            width,
            height,
          });
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        options.opacity ?? 1,
      );
      if (!ok) options.fallback?.(frame);
    },
  };
}

export function n(config: Record<string, number | string | boolean>, key: string, fallback: number): number {
  const value = config[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
