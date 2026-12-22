/** Mock 2D context + media stream helpers for jsdom tests. */
import { vi } from 'vitest';

/** The gradients and patterns that came from a canvas, and so can be painted with. */
const paints = new WeakSet<object>();

function createGradient(): CanvasGradient {
  const stops: string[] = [];
  const gradient = {
    addColorStop: (offset: number, colour: string) => {
      stops.push(`${offset} ${colour}`);
    },
    toString: () => `gradient(${stops.join(', ')})`,
  };
  paints.add(gradient);
  return gradient;
}

export function createMockContext(): CanvasRenderingContext2D {
  const pattern = { setTransform: () => undefined };
  paints.add(pattern);
  const context: Record<string, unknown> = {
    canvas: { width: 640, height: 360 },
    font: '16px sans-serif',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    shadowBlur: 0,
    shadowColor: '',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    textAlign: 'left',
    textBaseline: 'alphabetic',
    filter: 'none',
    save: () => undefined,
    restore: () => undefined,
    beginPath: () => undefined,
    closePath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    arc: () => undefined,
    arcTo: () => undefined,
    ellipse: () => undefined,
    rect: () => undefined,
    roundRect: () => undefined,
    quadraticCurveTo: () => undefined,
    bezierCurveTo: () => undefined,
    fill: () => undefined,
    stroke: () => undefined,
    fillRect: () => undefined,
    strokeRect: () => undefined,
    clearRect: () => undefined,
    clip: () => undefined,
    translate: () => undefined,
    rotate: () => undefined,
    scale: () => undefined,
    transform: () => undefined,
    setTransform: () => undefined,
    resetTransform: () => undefined,
    setLineDash: () => undefined,
    measureText(text: string) {
      const size = Number((String(context.font).match(/(\d+(?:\.\d+)?)px/) ?? [])[1] ?? 16);
      return { width: [...text].length * size * 0.55 };
    },
    fillText: () => undefined,
    strokeText: () => undefined,
    drawImage: () => undefined,
    createLinearGradient: createGradient,
    createRadialGradient: createGradient,
    createConicGradient: createGradient,
    createPattern: () => pattern,
    getImageData: (_x: number, _y: number, width: number, height: number) => ({
      data: new Uint8ClampedArray(Math.max(1, width * height * 4)),
      width,
      height,
    }),
    putImageData: () => undefined,
    createImageData: (width: number, height: number) => ({
      data: new Uint8ClampedArray(Math.max(1, width * height * 4)),
      width,
      height,
    }),
  };
  // Like a browser, silently keep the last paint when given an object that did
  // not come from a canvas.
  for (const key of ['fillStyle', 'strokeStyle']) {
    let paint: unknown = '#000';
    Object.defineProperty(context, key, {
      configurable: true,
      enumerable: true,
      get: () => paint,
      set: (next: unknown) => {
        if (typeof next === 'string' || (typeof next === 'object' && next !== null && paints.has(next))) paint = next;
      },
    });
  }
  return context as unknown as CanvasRenderingContext2D;
}

/** One glyph run as it lands on the stage, after every transform. */
export interface DrawnText {
  text: string;
  x: number;
  y: number;
  /** Radians. */
  rotation: number;
  scale: number;
  alpha: number;
  fill: string;
}

const CONTEXT_STATE = [
  'font',
  'globalAlpha',
  'globalCompositeOperation',
  'fillStyle',
  'strokeStyle',
  'lineWidth',
  'lineCap',
  'lineJoin',
  'shadowBlur',
  'shadowColor',
  'shadowOffsetX',
  'shadowOffsetY',
  'textAlign',
  'textBaseline',
  'filter',
];

/**
 * A mock context that remembers what was drawn. `log` holds every call and
 * assignment in order, for comparing whole frames; `texts` holds where each
 * piece of type landed.
 */
export function createRecordingContext(): { ctx: CanvasRenderingContext2D; log: string[]; texts: DrawnText[] } {
  const target = createMockContext() as unknown as Record<string, unknown>;
  const log: string[] = [];
  const texts: DrawnText[] = [];
  let matrix = [1, 0, 0, 1, 0, 0] as [number, number, number, number, number, number];
  const saved: { matrix: typeof matrix; state: unknown[] }[] = [];

  const multiply = (a: number, b: number, c: number, d: number, e: number, f: number) => {
    const [m0, m1, m2, m3, m4, m5] = matrix;
    matrix = [m0 * a + m2 * b, m1 * a + m3 * b, m0 * c + m2 * d, m1 * c + m3 * d, m0 * e + m2 * f + m4, m1 * e + m3 * f + m5];
  };
  const tracked: Record<string, (...args: never[]) => void> = {
    save: () => saved.push({ matrix, state: CONTEXT_STATE.map((key) => target[key]) }),
    restore: () => {
      const previous = saved.pop();
      if (!previous) return;
      matrix = previous.matrix;
      CONTEXT_STATE.forEach((key, index) => {
        target[key] = previous.state[index];
      });
    },
    translate: (x: number, y: number) => multiply(1, 0, 0, 1, x, y),
    scale: (x: number, y: number) => multiply(x, 0, 0, y, 0, 0),
    rotate: (angle: number) => multiply(Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0),
    fillText: (text: string, x: number, y: number) => {
      const [a, b, c, d, e, f] = matrix;
      texts.push({
        text,
        x: a * x + c * y + e,
        y: b * x + d * y + f,
        rotation: Math.atan2(b, a),
        scale: Math.hypot(a, b),
        alpha: Number(target.globalAlpha),
        fill: String(target.fillStyle),
      });
    },
  };

  const describe = (value: unknown): string => (typeof value === 'number' ? String(Math.round(value * 1e5) / 1e5) : String(value));
  const ctx = new Proxy(target, {
    get(object, key: string) {
      const value = object[key];
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        // Angles are logged by direction: a full turn draws the same picture.
        const noted = key === 'rotate' ? [Math.cos(args[0] as number), Math.sin(args[0] as number)] : args;
        if (key !== 'measureText') log.push(`${key}(${noted.map(describe).join(',')})`);
        tracked[key]?.(...(args as never[]));
        return (value as (...values: unknown[]) => unknown)(...args);
      };
    },
    set(object, key: string, value: unknown) {
      log.push(`${key}=${describe(value)}`);
      object[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, log, texts };
}

export function createFakeTrack(): MediaStreamTrack {
  return {
    stop: vi.fn(),
    clone() {
      return createFakeTrack();
    },
    kind: 'audio',
  } as unknown as MediaStreamTrack;
}

export function createFakeStream(): MediaStream {
  const tracks: MediaStreamTrack[] = [createFakeTrack()];
  return {
    getTracks: () => tracks,
    getVideoTracks: () => tracks,
    getAudioTracks: () => tracks,
    addTrack: (track: MediaStreamTrack) => tracks.push(track),
    removeTrack: () => undefined,
  } as unknown as MediaStream;
}
