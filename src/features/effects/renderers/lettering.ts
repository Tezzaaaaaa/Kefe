/**
 * Hand-lettering and neon-tube geometry.
 *
 * The stroke tables and drawing rules here are transcribed from the supplied
 * references rather than approximated with a font:
 *
 * - `FH_GLYPHS` is the Freehand demo's hand-authored centre-line alphabet
 *   (A-Z, 0-9, punctuation, both arrows), each stroke flagged smooth or
 *   polyline. The layout/reveal/grain maths below mirrors that demo's own
 *   `makeLetter`, `layoutType` and `drawType`.
 * - `NEON_GLYPHS` is the Neon 3D demo's single-line neon alphabet. The demo
 *   turns those points into `THREE.CatmullRomCurve3` + `TubeGeometry`; here the
 *   same curves are sampled and drawn as additive tubes in 2D, because the
 *   original is a three.js/WebGL scene and this project has no WebGL runtime.
 *
 * Keeping the tables out of the renderer files makes both engines testable and
 * keeps `signature.ts` about composition rather than data.
 */

export type Point = [number, number];

export interface FreehandStroke {
  pts: Point[];
  len: number;
  w: number;
  j: [number, number, number, number];
}

export interface FreehandLetter {
  strokes: FreehandStroke[];
  total: number;
  w: number;
  rot: number;
  sx: number;
  sy: number;
  dy: number;
  seed: number;
  x: number;
  y: number;
  dur: number;
  start: number;
}

export interface FreehandLayout {
  items: FreehandLetter[];
  width: number;
  height: number;
  end: number;
}

export interface NeonCurve {
  pts: Point[];
  cumulative: number[];
  len: number;
}

export interface NeonLayout {
  curves: NeonCurve[];
  width: number;
  height: number;
}

export const FH_GLYPHS: Record<string, { w: number; s: { p: [number, number][]; s?: number }[] }> = {
  "0": { w: 0.8, s: [    { p: [[0.373853,0.0915602],[0.46876,0.100915],[0.55675,0.150418],[0.62897,0.235089],[0.678155,0.346411],[0.699358,0.473185],[0.690444,0.602656],[0.652312,0.7218],[0.588796,0.81863],[0.506287,0.883405],[0.413086,0.90961],[0.318568,0.894607],[0.232242,0.839905],[0.162793,0.751009],[0.117208,0.636861],[0.100071,0.508944],[0.113109,0.380128],[0.155008,0.26337],[0.221553,0.170419],[0.306051,0.110623],[0.4,0.09]], s: 1 },  ] },
  "1": { w: 0.5, s: [    { p: [[0.04,0.26],[0.3,0.08],[0.3,0.94]] },  ] },
  "2": { w: 0.78, s: [    { p: [[0.1,0.26],[0.28,0.09],[0.52,0.1],[0.66,0.3],[0.4,0.6],[0.08,0.93]], s: 1 },    { p: [[0.08,0.93],[0.74,0.92]] },  ] },
  "3": { w: 0.76, s: [    { p: [[0.1,0.16],[0.4,0.07],[0.64,0.22],[0.4,0.46],[0.66,0.68],[0.54,0.92],[0.1,0.9]], s: 1 },  ] },
  "4": { w: 0.8, s: [    { p: [[0.6,0.94],[0.6,0.08],[0.06,0.66],[0.78,0.66]] },  ] },
  "5": { w: 0.76, s: [    { p: [[0.68,0.1],[0.2,0.1],[0.14,0.46]] },    { p: [[0.14,0.46],[0.5,0.4],[0.68,0.64],[0.54,0.9],[0.1,0.88]], s: 1 },  ] },
  "6": { w: 0.78, s: [    { p: [[0.62,0.1],[0.3,0.2],[0.14,0.5],[0.14,0.76],[0.3,0.92],[0.54,0.9],[0.66,0.7],[0.5,0.52],[0.16,0.6]], s: 1 },  ] },
  "7": { w: 0.76, s: [    { p: [[0.06,0.1],[0.72,0.1],[0.34,0.95]] },  ] },
  "8": { w: 0.78, s: [    { p: [[0.4,0.5],[0.14,0.34],[0.24,0.1],[0.54,0.1],[0.64,0.34],[0.4,0.5],[0.12,0.7],[0.2,0.92],[0.56,0.93],[0.68,0.7],[0.4,0.5]], s: 1 },  ] },
  "9": { w: 0.78, s: [    { p: [[0.64,0.4],[0.3,0.5],[0.14,0.3],[0.28,0.1],[0.54,0.1],[0.66,0.35],[0.62,0.7],[0.4,0.92],[0.1,0.88]], s: 1 },  ] },
  "A": { w: 0.92, s: [    { p: [[0.12,0.93],[0.2,0.1],[0.72,0.1],[0.8,0.93]] },    { p: [[0,0.56],[0.9,0.5]] },  ] },
  "B": { w: 0.8, s: [    { p: [[0.15,0.07],[0.13,0.94]] },    { p: [[0.1,0.1],[0.58,0.1],[0.7,0.27],[0.56,0.49],[0.12,0.5]] },    { p: [[0.1,0.5],[0.64,0.5],[0.76,0.71],[0.62,0.93],[0.1,0.93]] },  ] },
  "C": { w: 0.78, s: [    { p: [[0.72,0.2],[0.5,0.08],[0.26,0.1],[0.1,0.32],[0.1,0.7],[0.28,0.9],[0.54,0.93],[0.72,0.8]], s: 1 },  ] },
  "D": { w: 0.84, s: [    { p: [[0.15,0.07],[0.14,0.94]] },    { p: [[0.08,0.1],[0.5,0.1],[0.72,0.3],[0.74,0.7],[0.52,0.92],[0.08,0.93]], s: 1 },  ] },
  "E": { w: 0.76, s: [    { p: [[0.16,0.08],[0.14,0.94]] },    { p: [[0.02,0.1],[0.74,0.08]] },    { p: [[0.02,0.5],[0.64,0.5]] },    { p: [[0.02,0.93],[0.76,0.9]] },  ] },
  "F": { w: 0.74, s: [    { p: [[0.18,0.08],[0.16,0.94]] },    { p: [[0.02,0.1],[0.74,0.08]] },    { p: [[-0.04,0.52],[0.64,0.5]] },  ] },
  "G": { w: 0.84, s: [    { p: [[0.74,0.2],[0.5,0.08],[0.26,0.1],[0.1,0.32],[0.1,0.7],[0.28,0.9],[0.58,0.93],[0.76,0.76]], s: 1 },    { p: [[0.76,0.76],[0.76,0.55],[0.46,0.55]] },  ] },
  "H": { w: 0.84, s: [    { p: [[0.15,0.08],[0.14,0.94]] },    { p: [[0.68,0.08],[0.67,0.94]] },    { p: [[0.06,0.5],[0.78,0.48]] },  ] },
  "I": { w: 0.42, s: [    { p: [[0.2,0.08],[0.19,0.94]] },  ] },
  "J": { w: 0.66, s: [    { p: [[0.52,0.08],[0.52,0.68],[0.42,0.9],[0.2,0.93],[0.08,0.78]], s: 1 },  ] },
  "K": { w: 0.84, s: [    { p: [[0.15,0.07],[0.14,0.94]] },    { p: [[0.72,0.1],[0.14,0.56]] },    { p: [[0.3,0.44],[0.78,0.95]] },  ] },
  "L": { w: 0.7, s: [    { p: [[0.15,0.07],[0.14,0.93],[0.7,0.9]] },  ] },
  "M": { w: 1.08, s: [    { p: [[0.12,0.94],[0.1,0.1],[0.54,0.72],[0.94,0.1],[0.94,0.94]] },  ] },
  "N": { w: 0.86, s: [    { p: [[0.14,0.94],[0.14,0.1],[0.68,0.92],[0.68,0.08]] },  ] },
  "O": { w: 0.9, s: [    { p: [[0.38096,0.0962288],[0.491722,0.0947718],[0.596995,0.136326],[0.685604,0.21648],[0.748145,0.326727],[0.777979,0.455365],[0.771941,0.58874],[0.73067,0.712697],[0.658548,0.814078],[0.563229,0.882123],[0.454831,0.90961],[0.344858,0.89362],[0.244984,0.835852],[0.165809,0.742437],[0.115736,0.623289],[0.100081,0.491056],[0.120505,0.359772],[0.174839,0.243371],[0.257318,0.15421],[0.359187,0.10175],[0.469633,0.0915602]], s: 1 },  ] },
  "P": { w: 0.78, s: [    { p: [[0.15,0.07],[0.14,0.94]] },    { p: [[0.08,0.1],[0.56,0.08],[0.7,0.27],[0.58,0.5],[0.1,0.5]] },  ] },
  "Q": { w: 0.92, s: [    { p: [[0.38096,0.0962288],[0.491722,0.0947718],[0.596995,0.136326],[0.685604,0.21648],[0.748145,0.326727],[0.777979,0.455365],[0.771941,0.58874],[0.73067,0.712697],[0.658548,0.814078],[0.563229,0.882123],[0.454831,0.90961],[0.344858,0.89362],[0.244984,0.835852],[0.165809,0.742437],[0.115736,0.623289],[0.100081,0.491056],[0.120505,0.359772],[0.174839,0.243371],[0.257318,0.15421],[0.359187,0.10175],[0.469633,0.0915602]], s: 1 },    { p: [[0.5,0.68],[0.84,0.99]] },  ] },
  "R": { w: 0.86, s: [    { p: [[0.15,0.07],[0.14,0.94]] },    { p: [[0.08,0.1],[0.58,0.08],[0.72,0.27],[0.58,0.5],[0.1,0.5]] },    { p: [[0.34,0.5],[0.8,0.96]] },  ] },
  "S": { w: 0.76, s: [    { p: [[0.66,0.18],[0.42,0.08],[0.2,0.2],[0.22,0.4],[0.5,0.5],[0.64,0.68],[0.52,0.9],[0.22,0.93],[0.08,0.78]], s: 1 },  ] },
  "T": { w: 0.78, s: [    { p: [[0,0.1],[0.78,0.08]] },    { p: [[0.4,0.08],[0.38,0.95]] },  ] },
  "U": { w: 0.84, s: [    { p: [[0.15,0.08],[0.15,0.68],[0.3,0.9],[0.54,0.93],[0.68,0.68],[0.68,0.08]], s: 1 },  ] },
  "V": { w: 0.84, s: [    { p: [[0.06,0.08],[0.4,0.94],[0.8,0.08]] },  ] },
  "W": { w: 1.18, s: [    { p: [[0.04,0.08],[0.26,0.94],[0.56,0.28],[0.84,0.94],[1.08,0.08]] },  ] },
  "X": { w: 0.84, s: [    { p: [[0.1,0.08],[0.74,0.94]] },    { p: [[0.76,0.08],[0.1,0.94]] },  ] },
  "Y": { w: 0.84, s: [    { p: [[0.06,0.08],[0.4,0.52]] },    { p: [[0.76,0.08],[0.42,0.5],[0.38,0.8],[0.44,0.98]], s: 1 },  ] },
  "Z": { w: 0.8, s: [    { p: [[0.06,0.1],[0.72,0.1],[0.1,0.92],[0.76,0.92]] },  ] },
  ".": { w: 0.32, s: [    { p: [[0.14,0.91],[0.15,0.94]] },  ] },
  ",": { w: 0.34, s: [    { p: [[0.2,0.84],[0.12,1.06]] },  ] },
  "'": { w: 0.3, s: [    { p: [[0.14,0.06],[0.1,0.3]] },  ] },
  "\"": { w: 0.5, s: [    { p: [[0.12,0.06],[0.1,0.3]] },    { p: [[0.34,0.06],[0.32,0.3]] },  ] },
  "!": { w: 0.36, s: [    { p: [[0.16,0.07],[0.15,0.62]] },    { p: [[0.15,0.91],[0.16,0.94]] },  ] },
  "?": { w: 0.72, s: [    { p: [[0.08,0.24],[0.26,0.08],[0.5,0.1],[0.62,0.28],[0.4,0.5],[0.34,0.64]], s: 1 },    { p: [[0.34,0.91],[0.35,0.94]] },  ] },
  "-": { w: 0.56, s: [    { p: [[0.04,0.52],[0.5,0.5]] },  ] },
  ":": { w: 0.32, s: [    { p: [[0.14,0.33],[0.15,0.36]] },    { p: [[0.14,0.84],[0.15,0.87]] },  ] },
  ";": { w: 0.34, s: [    { p: [[0.16,0.33],[0.17,0.36]] },    { p: [[0.2,0.82],[0.12,1.04]] },  ] },
  "/": { w: 0.6, s: [    { p: [[0.5,0.06],[0.1,0.95]] },  ] },
  "&": { w: 0.92, s: [    { p: [[0.8,0.94],[0.28,0.42],[0.2,0.22],[0.38,0.08],[0.58,0.2],[0.46,0.42],[0.12,0.7],[0.2,0.92],[0.5,0.93],[0.74,0.62]], s: 1 },  ] },
  "(": { w: 0.4, s: [    { p: [[0.34,0.04],[0.14,0.35],[0.14,0.7],[0.34,0.99]], s: 1 },  ] },
  ")": { w: 0.4, s: [    { p: [[0.08,0.04],[0.28,0.35],[0.28,0.7],[0.08,0.99]], s: 1 },  ] },
  "\u2192": { w: 1.7, s: [    { p: [[0,0.5],[1.55,0.46]] },    { p: [[1.12,0.1],[1.62,0.48],[1.1,0.88]] },  ] },
  "\u2190": { w: 1.7, s: [    { p: [[1.7,0.5],[0.15,0.46]] },    { p: [[0.58,0.1],[0.08,0.48],[0.6,0.88]] },  ] },
};

export const NEON_GLYPHS: Record<string, [number, number][][]> = {
  "0": [[[0.5,0],[0.22,0],[0.08,0.2],[0.08,1.04],[0.25,1.25],[0.75,1.25],[0.92,1.04],[0.92,0.2],[0.76,0],[0.5,0]]],
  "1": [[[0.22,1.02],[0.5,1.25],[0.5,0]]],
  "2": [[[0.12,1.02],[0.3,1.25],[0.72,1.25],[0.9,1.05],[0.9,0.86],[0.1,0],[0.92,0]]],
  "3": [[[0.12,1.12],[0.32,1.25],[0.7,1.25],[0.9,1.08],[0.66,0.66],[0.88,0.48],[0.88,0.18],[0.68,0],[0.28,0],[0.1,0.14]]],
  "4": [[[0.72,0],[0.72,1.25],[0.08,0.38],[0.94,0.38]]],
  "5": [[[0.88,1.25],[0.18,1.25],[0.14,0.68],[0.68,0.68],[0.9,0.48],[0.9,0.18],[0.7,0],[0.28,0],[0.1,0.16]]],
  "6": [[[0.82,1.18],[0.62,1.25],[0.3,1.25],[0.1,0.98],[0.1,0.2],[0.3,0],[0.7,0],[0.9,0.2],[0.9,0.48],[0.7,0.68],[0.12,0.68]]],
  "7": [[[0.08,1.25],[0.92,1.25],[0.38,0]]],
  "8": [[[0.5,0.65],[0.22,0.65],[0.1,0.82],[0.1,1.08],[0.28,1.25],[0.72,1.25],[0.9,1.08],[0.9,0.82],[0.72,0.65],[0.28,0.65],[0.1,0.45],[0.1,0.18],[0.28,0],[0.72,0],[0.9,0.18],[0.9,0.45],[0.72,0.65]]],
  "9": [[[0.88,0.58],[0.3,0.58],[0.1,0.78],[0.1,1.05],[0.3,1.25],[0.7,1.25],[0.9,1.05],[0.9,0.25],[0.7,0],[0.38,0]]],
  "A": [[[0.05,0],[0.5,1.25],[0.95,0]],[[0.24,0.48],[0.76,0.48]]],
  "B": [[[0.12,0],[0.12,1.25],[0.62,1.25],[0.84,1.12],[0.84,0.91],[0.66,0.68],[0.12,0.68]],[[0.12,0.68],[0.67,0.68],[0.88,0.48],[0.88,0.22],[0.68,0],[0.12,0]]],
  "C": [[[0.88,1.08],[0.68,1.25],[0.34,1.25],[0.12,1.04],[0.08,0.22],[0.3,0],[0.68,0],[0.9,0.18]]],
  "D": [[[0.12,0],[0.12,1.25],[0.48,1.25],[0.82,1.02],[0.9,0.68],[0.82,0.25],[0.5,0],[0.12,0]]],
  "E": [[[0.86,1.25],[0.12,1.25],[0.12,0],[0.88,0]],[[0.12,0.64],[0.72,0.64]]],
  "F": [[[0.12,0],[0.12,1.25],[0.88,1.25]],[[0.12,0.66],[0.72,0.66]]],
  "G": [[[0.88,1.05],[0.7,1.25],[0.32,1.25],[0.1,1.02],[0.1,0.23],[0.32,0],[0.7,0],[0.9,0.2],[0.9,0.58],[0.58,0.58]]],
  "H": [[[0.1,0],[0.1,1.25]],[[0.9,0],[0.9,1.25]],[[0.1,0.64],[0.9,0.64]]],
  "I": [[[0.5,0],[0.5,1.25]]],
  "J": [[[0.88,1.25],[0.88,0.2],[0.68,0],[0.32,0],[0.12,0.2]]],
  "K": [[[0.12,0],[0.12,1.25]],[[0.88,1.25],[0.12,0.62],[0.9,0]]],
  "L": [[[0.12,1.25],[0.12,0],[0.88,0]]],
  "M": [[[0.08,0],[0.08,1.25],[0.5,0.62],[0.92,1.25],[0.92,0]]],
  "N": [[[0.1,0],[0.1,1.25],[0.9,0],[0.9,1.25]]],
  "O": [[[0.5,0],[0.22,0],[0.08,0.2],[0.08,1.04],[0.25,1.25],[0.75,1.25],[0.92,1.04],[0.92,0.2],[0.76,0],[0.5,0]]],
  "P": [[[0.12,0],[0.12,1.25],[0.68,1.25],[0.9,1.05],[0.9,0.82],[0.7,0.65],[0.12,0.65]]],
  "Q": [[[0.5,0],[0.22,0],[0.08,0.2],[0.08,1.04],[0.25,1.25],[0.75,1.25],[0.92,1.04],[0.92,0.2],[0.76,0],[0.5,0]],[[0.62,0.28],[0.98,-0.08]]],
  "R": [[[0.12,0],[0.12,1.25],[0.68,1.25],[0.9,1.05],[0.9,0.82],[0.7,0.65],[0.12,0.65]],[[0.56,0.65],[0.92,0]]],
  "S": [[[0.88,1.08],[0.7,1.25],[0.3,1.25],[0.1,1.08],[0.1,0.82],[0.3,0.66],[0.7,0.59],[0.9,0.42],[0.9,0.18],[0.7,0],[0.28,0],[0.1,0.16]]],
  "T": [[[0.06,1.25],[0.94,1.25]],[[0.5,1.25],[0.5,0]]],
  "U": [[[0.1,1.25],[0.1,0.22],[0.3,0],[0.7,0],[0.9,0.22],[0.9,1.25]]],
  "V": [[[0.08,1.25],[0.5,0],[0.92,1.25]]],
  "W": [[[0.04,1.25],[0.24,0],[0.5,0.7],[0.76,0],[0.96,1.25]]],
  "X": [[[0.1,1.25],[0.9,0]],[[0.9,1.25],[0.1,0]]],
  "Y": [[[0.08,1.25],[0.5,0.66],[0.92,1.25]],[[0.5,0.66],[0.5,0]]],
  "Z": [[[0.1,1.25],[0.9,1.25],[0.1,0],[0.9,0]]],
  "!": [[[0.5,1.25],[0.5,0.35]],[[0.5,0.04],[0.5,0.02]]],
  "?": [[[0.15,1.02],[0.32,1.25],[0.7,1.25],[0.88,1.05],[0.88,0.86],[0.5,0.55],[0.5,0.34]],[[0.5,0.04],[0.5,0.02]]],
  "-": [[[0.2,0.55],[0.8,0.55]]],
  ".": [[[0.5,0.03],[0.5,0.02]]],
  ",": [[[0.5,0.08],[0.43,-0.12]]],
  ":": [[[0.5,0.82],[0.5,0.8]],[[0.5,0.05],[0.5,0.03]]],
  "'": [[[0.5,1.25],[0.45,1.02]]],
  "\"": [[[0.35,1.25],[0.3,1.02]],[[0.7,1.25],[0.65,1.02]]],
  "&": [[[0.82,0],[0.2,0.85],[0.2,1.12],[0.38,1.25],[0.58,1.15],[0.58,0.98],[0.2,0.45],[0.2,0.18],[0.4,0],[0.7,0],[0.9,0.2]]],
  "/": [[[0.12,0],[0.88,1.25]]],
  "+": [[[0.5,0.2],[0.5,1]],[[0.12,0.6],[0.88,0.6]]],
};

/* ------------------------------------------------------------------ helpers */

/** Deterministic 32-bit PRNG, matching the reference's mulberry-style `rng`. */
export function seededRandom(seed: number): () => number {
  let value = seed | 0;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Catmull-Rom sampling of a hand-drawn stroke, exactly as the reference does. */
export function catmullRomSamples(points: Point[], samples = 8): Point[] {
  if (points.length < 2) return [...points];
  const out: Point[] = [];
  const q: Point[] = [points[0]!, ...points, points[points.length - 1]!];
  for (let i = 1; i < q.length - 2; i += 1) {
    const a = q[i - 1]!;
    const b = q[i]!;
    const c = q[i + 1]!;
    const d = q[i + 2]!;
    for (let k = 0; k < samples; k += 1) {
      const t = k / samples;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 *
          (2 * b[0] + (-a[0] + c[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (-a[0] + 3 * b[0] - 3 * c[0] + d[0]) * t3),
        0.5 *
          (2 * b[1] + (-a[1] + c[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (-a[1] + 3 * b[1] - 3 * c[1] + d[1]) * t3),
      ]);
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

/**
 * Centripetal Catmull-Rom sampling (alpha = 0.5), matching the
 * `CatmullRomCurve3(..., 'centripetal')` used by the neon demo. Unlike the
 * uniform form it never loops or overshoots between close control points, which
 * is what keeps neon glyphs legible at tube thickness.
 */
export function catmullRomCentripetal(points: Point[], samples = 12): Point[] {
  if (points.length < 2) return [...points];
  const alpha = 0.5;
  const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const knot = (a: Point, b: Point) => Math.pow(Math.max(distance(a, b), 1e-5), alpha);
  const out: Point[] = [];
  const q: Point[] = [points[0]!, ...points, points[points.length - 1]!];
  for (let i = 1; i < q.length - 2; i += 1) {
    const p0 = q[i - 1]!;
    const p1 = q[i]!;
    const p2 = q[i + 1]!;
    const p3 = q[i + 2]!;
    const t0 = 0;
    const t1 = t0 + knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    for (let k = 0; k < samples; k += 1) {
      const t = t1 + ((t2 - t1) * k) / samples;
      const blend = (a: Point, b: Point, ta: number, tb: number): Point => {
        const span = tb - ta || 1e-5;
        const u = (t - ta) / span;
        return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      };
      const a1 = blend(p0, p1, t0, t1);
      const a2 = blend(p1, p2, t1, t2);
      const a3 = blend(p2, p3, t2, t3);
      const b1 = blend(a1, a2, t0, t2);
      const b2 = blend(a2, a3, t1, t3);
      out.push(blend(b1, b2, t1, t2));
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

/** Resample a polyline at a fixed spacing, as the reference's `resample`. */
export function resample(points: Point[], spacing: number): Point[] {
  if (points.length === 0) return [];
  const out: Point[] = [points[0]!];
  let carry = 0;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1]!;
    const [x1, y1] = points[i]!;
    const distance = Math.hypot(x1 - x0, y1 - y0);
    if (!distance) continue;
    let position = 0;
    while (carry + (distance - position) >= spacing) {
      position += spacing - carry;
      carry = 0;
      out.push([x0 + ((x1 - x0) * position) / distance, y0 + ((y1 - y0) * position) / distance]);
    }
    carry += distance - position;
  }
  const last = points[points.length - 1]!;
  const tail = out[out.length - 1]!;
  if (Math.hypot(last[0] - tail[0], last[1] - tail[1]) > 0.004) out.push(last);
  return out;
}

function pathLength(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]);
  }
  return total;
}

/**
 * Fixed per-frame wobble table. The reference builds a 4096-entry random table
 * once so the ink shimmers without the strokes crawling.
 */
const WOBBLE = new Float32Array(4096);
{
  const random = seededRandom(0x5f3759df);
  for (let i = 0; i < WOBBLE.length; i += 1) WOBBLE[i] = random() - 0.5;
}

/* ------------------------------------------------------------------ freehand */

function makeLetter(ch: string, random: () => number): FreehandLetter | null {
  const glyph = FH_GLYPHS[ch];
  if (!glyph) return null;
  const strokes: FreehandStroke[] = [];
  let total = 0;
  for (const stroke of glyph.s) {
    let pts: Point[] = stroke.p.map(([x, y]) => [x + (random() - 0.5) * 0.028, y + (random() - 0.5) * 0.028]);
    if (stroke.s) pts = catmullRomSamples(pts);
    if (!stroke.s && pts.length > 1) {
      const extend = (a: Point, b: Point, amount: number): Point => {
        const dx = a[0] - b[0];
        const dy = a[1] - b[1];
        const distance = Math.hypot(dx, dy) || 1;
        return [a[0] + (dx / distance) * amount, a[1] + (dy / distance) * amount];
      };
      pts[0] = extend(pts[0]!, pts[1]!, random() * 0.05);
      pts[pts.length - 1] = extend(pts[pts.length - 1]!, pts[pts.length - 2]!, random() * 0.05);
    }
    const resampled = resample(pts, 0.03);
    const len = Math.max(pathLength(resampled), 0.04);
    strokes.push({
      pts: resampled,
      len,
      w: 0.15 * (0.92 + random() * 0.16),
      j: [(random() - 0.5) * 0.014, (random() - 0.5) * 0.014, (random() - 0.5) * 0.014, (random() - 0.5) * 0.014],
    });
    total += len;
  }
  return {
    strokes,
    total,
    w: glyph.w,
    rot: (random() - 0.5) * 0.1,
    sx: 0.9 + random() * 0.2,
    sy: 0.93 + random() * 0.2,
    dy: (random() - 0.5) * 0.09,
    seed: Math.floor(random() * 4000),
    x: 0,
    y: 0,
    dur: 0,
    start: 0,
  };
}

/**
 * Lay out uppercase hand-lettering in the reference's em-square units.
 *
 * Line height 1.2, word gap 0.3, letter advance `w * 1.06` with a little
 * wobble, 0.33 indent per leading space, write-on start times staggered to 55%
 * of each letter's draw duration, and a 170 ms beat between lines.
 */
export function layoutFreehand(lines: string[]): FreehandLayout {
  const items: FreehandLetter[] = [];
  let maxWidth = 0;
  let clock = 0;

  lines.forEach((raw, lineIndex) => {
    const y0 = lineIndex * 1.2;
    if (!raw.trim()) return;
    const indent = (raw.match(/^ */)?.[0].length ?? 0) * 0.33;
    let text = raw.trim();
    let lead: string | null = null;
    let trail: string | null = null;
    if (/^(->|<-)/.test(text)) {
      lead = text.slice(0, 2) === '->' ? '→' : '←';
      text = text.slice(2).trim();
    }
    if (/(->|<-)$/.test(text)) {
      trail = text.slice(-2) === '->' ? '→' : '←';
      text = text.slice(0, -2).trim();
    }

    const random = seededRandom(lineIndex * 7919 + 31);
    let x = indent;
    const words: string[][] = [];
    if (lead) words.push([lead]);
    text
      .toUpperCase()
      .split(/\s+/)
      .forEach((word) => {
        if (word) words.push(Array.from(word));
      });
    if (trail) words.push([trail]);

    words.forEach((word) => {
      word.forEach((ch) => {
        const letter = makeLetter(ch, random);
        if (!letter) return;
        letter.x = x;
        letter.y = y0 + letter.dy;
        letter.dur = ch === '→' || ch === '←' ? 380 : 90 + letter.total * 58;
        letter.start = clock;
        clock += letter.dur * 0.55;
        x += letter.w * 1.06 + (random() - 0.5) * 0.03;
        items.push(letter);
      });
      x += 0.3;
    });
    maxWidth = Math.max(maxWidth, x - 0.3);
    clock += 170;
  });

  const end = items.length ? Math.max(...items.map((item) => item.start + item.dur)) : 0;
  return { items, width: Math.max(maxWidth, 1), height: Math.max(lines.length * 1.2, 1.2), end };
}

let grain: HTMLCanvasElement | null = null;
let handLayer: HTMLCanvasElement | null = null;

/** 256px crayon-grain tile: sparse alpha dots plus a hundred scratches. */
function grainTile(): HTMLCanvasElement {
  if (grain) return grain;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const image = ctx.createImageData(256, 256);
    for (let i = 0; i < image.data.length; i += 4) {
      const value = Math.random();
      image.data[i + 3] = value < 0.045 ? 255 : value < 0.08 ? 120 : 0;
    }
    ctx.putImageData(image, 0, 0);
    ctx.strokeStyle = 'rgba(0,0,0,.4)';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 120; i += 1) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const length = 8 + Math.random() * 36;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + length, y + (Math.random() - 0.5) * 3);
      ctx.stroke();
    }
  }
  grain = canvas;
  return canvas;
}

function scratchLayer(width: number, height: number): CanvasRenderingContext2D | null {
  if (!handLayer) handLayer = document.createElement('canvas');
  if (handLayer.width !== width || handLayer.height !== height) {
    handLayer.width = width;
    handLayer.height = height;
  }
  return handLayer.getContext('2d');
}

export interface FreehandDrawOptions {
  /** Pixels per em-square unit. */
  scale: number;
  originX: number;
  originY: number;
  /** Playhead in milliseconds (already paced by the caller). */
  clock: number;
  ink: string;
  /** 0 = clean marker, 1 = the reference's wobble. */
  wobble: number;
  /** 0 = no grain, 1 = full crayon grain. */
  grain: number;
  alpha: number;
  reveal: boolean;
  /** Frame index used to cycle the grain offsets every 125 ms. */
  grainFrame: number;
}

/**
 * Draw a laid-out hand-lettered block.
 *
 * Every stroke is drawn three times (full, 90%, 80% width) with its own
 * two-axis offset, and each sample gets a fixed noise wobble. The whole block is
 * rendered to a transparent layer first so the crayon grain can be knocked out
 * with `destination-out` without erasing the composition behind the lyric.
 */
export function drawFreehand(
  ctx: CanvasRenderingContext2D,
  layout: FreehandLayout,
  options: FreehandDrawOptions,
): void {
  const { scale, originX, originY, clock, ink, alpha } = options;
  if (alpha <= 0.002 || layout.items.length === 0) return;

  const width = Math.max(2, Math.round(ctx.canvas.width));
  const height = Math.max(2, Math.round(ctx.canvas.height));
  const layer = options.grain > 0.01 ? scratchLayer(width, height) : null;
  const target = layer ?? ctx;

  target.save();
  if (layer) {
    layer.setTransform(1, 0, 0, 1, 0, 0);
    layer.clearRect(0, 0, width, height);
    layer.globalAlpha = 1;
  } else {
    target.globalAlpha *= alpha;
  }
  target.setTransform(scale, 0, 0, scale, originX, originY);
  target.strokeStyle = ink;
  target.lineJoin = 'miter';
  target.miterLimit = 2.5;
  target.lineCap = 'square';

  const wobble = Math.max(0, options.wobble);
  const grainFrame = ((options.grainFrame % 3) + 3) % 3;

  for (const letter of layout.items) {
    let progress = options.reveal ? (clock - letter.start) / Math.max(1, letter.dur) : 1;
    if (progress <= 0) continue;
    progress = Math.min(1, progress);
    progress = 1 - Math.pow(1 - progress, 1.6);

    target.save();
    target.translate(letter.x + letter.w / 2, letter.y + 0.5);
    target.rotate(letter.rot);
    target.scale(letter.sx, letter.sy);
    target.translate(-letter.w / 2, -0.5);

    let remaining = progress * letter.total;
    for (const stroke of letter.strokes) {
      if (remaining <= 0) break;
      const fraction = Math.min(1, remaining / stroke.len);
      remaining -= stroke.len;
      const count = Math.max(2, Math.ceil(fraction * (stroke.pts.length - 1)) + 1);
      const last = Math.min(count, stroke.pts.length);
      for (let pass = 0; pass < 3; pass += 1) {
        target.lineWidth = stroke.w * (pass === 0 ? 1 : pass === 1 ? 0.9 : 0.8);
        const offsetX = pass ? stroke.j[(pass - 1) * 2] ?? 0 : 0;
        const offsetY = pass ? stroke.j[(pass - 1) * 2 + 1] ?? 0 : 0;
        target.beginPath();
        for (let i = 0; i < last; i += 1) {
          const point = stroke.pts[i]!;
          const nx = WOBBLE[(letter.seed + i * 7 + grainFrame * 131 + pass * 57) & 4095] ?? 0;
          const ny = WOBBLE[(letter.seed + i * 11 + grainFrame * 89 + pass * 31) & 4095] ?? 0;
          const x = point[0] + offsetX + nx * 0.012 * wobble;
          const y = point[1] + offsetY + ny * 0.012 * wobble;
          if (i === 0) target.moveTo(x, y);
          else target.lineTo(x, y);
        }
        target.stroke();
      }
    }
    target.restore();
  }

  if (layer) {
    layer.setTransform(1, 0, 0, 1, 0, 0);
    if (options.grain > 0.01) {
      layer.globalCompositeOperation = 'destination-out';
      const pattern = layer.createPattern(grainTile(), 'repeat');
      if (pattern) {
        try {
          const dx = ([0, 97, -61] as const)[grainFrame] ?? 0;
          const dy = ([0, -43, 88] as const)[grainFrame] ?? 0;
          pattern.setTransform(new DOMMatrix().translate(dx, dy));
        } catch {
          // Older browsers cannot offset a pattern; the tile still applies.
        }
        layer.globalAlpha = Math.min(1, options.grain);
        layer.fillStyle = pattern;
        layer.fillRect(0, 0, width, height);
      }
      layer.globalCompositeOperation = 'source-over';
      layer.globalAlpha = 1;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha *= alpha;
    ctx.drawImage(layer.canvas, 0, 0);
    ctx.restore();
  }
  target.restore();
}

/* ---------------------------------------------------------------------- neon */

/** Sample the neon alphabet's centre lines into tube paths, in world units. */
export function layoutNeon(text: string): NeonLayout {
  const chars = Array.from((text || '').toUpperCase());
  const width = Math.max(1, chars.reduce((sum, ch) => sum + (ch === ' ' ? 0.68 : 1.05), 0));
  const curves: NeonCurve[] = [];
  let cursor = 0;
  for (const ch of chars) {
    if (ch === ' ') {
      cursor += 0.68;
      continue;
    }
    const paths = NEON_GLYPHS[ch] ?? NEON_GLYPHS['?'];
    if (!paths) continue;
    for (const path of paths) {
      // The source alphabet is authored for three.js's y-up world. Canvas y
      // grows downward, so flip the cell before centring it.
      const points = path.map(([x, y]) => [cursor + x - width / 2, 1.25 - y - 0.62] as Point);
      if (points.length < 2) continue;
      const pts = catmullRomCentripetal(points, 12);
      const cumulative: number[] = [0];
      for (let i = 1; i < pts.length; i += 1) {
        cumulative.push(cumulative[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
      }
      curves.push({ pts, cumulative, len: Math.max(cumulative[cumulative.length - 1] ?? 0, 0.001) });
    }
    cursor += 1.05;
  }
  const scale = Math.min(8.4 / width, 2.6 / 1.35);
  for (const curve of curves) {
    curve.pts = curve.pts.map(([x, y]) => [x * scale, y * scale] as Point);
    curve.cumulative = curve.cumulative.map((value) => value * scale);
    curve.len *= scale;
  }
  return { curves, width: width * scale, height: 1.35 * scale };
}

const NEON_PALETTE: [number, number, number][] = [
  [255, 49, 220],
  [255, 101, 238],
  [242, 11, 208],
  [255, 138, 245],
  [255, 49, 220],
];

function mixPalette(position: number, boost: number): [number, number, number] {
  const wrapped = ((position % 1) + 1) % 1;
  const scaled = wrapped * (NEON_PALETTE.length - 1);
  const index = Math.min(NEON_PALETTE.length - 2, Math.floor(scaled));
  const from = NEON_PALETTE[index]!;
  const to = NEON_PALETTE[index + 1]!;
  const t = scaled - index;
  return [
    Math.min(255, (from[0] + (to[0] - from[0]) * t) * boost),
    Math.min(255, (from[1] + (to[1] - from[1]) * t) * boost),
    Math.min(255, (from[2] + (to[2] - from[2]) * t) * boost),
  ];
}

function rgba(colour: [number, number, number], alpha: number): string {
  return `rgba(${Math.round(colour[0])},${Math.round(colour[1])},${Math.round(colour[2])},${alpha})`;
}

function partialCurve(curve: NeonCurve, fraction: number): { pts: Point[]; lengths: number[] } {
  const target = curve.len * Math.max(0, Math.min(1, fraction));
  const pts: Point[] = [curve.pts[0]!];
  const lengths: number[] = [0];
  for (let i = 1; i < curve.pts.length; i += 1) {
    const previous = curve.cumulative[i - 1]!;
    const next = curve.cumulative[i]!;
    if (next <= target) {
      pts.push(curve.pts[i]!);
      lengths.push(next);
    } else {
      const span = next - previous;
      if (span <= 0) break;
      const t = (target - previous) / span;
      const [x0, y0] = curve.pts[i - 1]!;
      const [x1, y1] = curve.pts[i]!;
      pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
      lengths.push(target);
      break;
    }
  }
  return { pts, lengths };
}

export interface NeonDrawOptions {
  /** Pixels per world unit. */
  scale: number;
  originX: number;
  originY: number;
  /** Tube radius in world units (the demo's `.06`–`.28`, default `.15`). */
  radius: number;
  /** 0–2, matching the demo's bloom fader. */
  glow: number;
  /** Colour drift cycles per second. */
  drift: number;
  time: number;
  reveal: number;
  alpha: number;
  tilt: number;
}

/**
 * Draw the neon alphabet as additive tubes: a wide bloom, a colour-cycling
 * outer tube and a near-white core. The tube colour is a palette driven by the
 * normalised arclength `u`, exactly like the demo's `colorGeometry`.
 */
export function drawNeon(
  ctx: CanvasRenderingContext2D,
  layout: NeonLayout,
  options: NeonDrawOptions,
): void {
  if (options.alpha <= 0.002) return;
  const { scale, originX, originY } = options;
  // Tube radius is a world-space value in the demo. On a long line the demo's
  // uniform width fit shrinks the glyph cell until that radius would swallow
  // the counters, so clamp it to a legible fraction of the cell.
  const radiusPx = Math.max(0.5, Math.min(options.radius * scale, layout.height * scale * 0.085));
  const phase = ((options.time * options.drift) % 1 + 1) % 1;
  const reveal = Math.max(0, Math.min(1, options.reveal));

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= options.alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.translate(originX, originY);
  ctx.rotate(options.tilt * 0.6 * Math.cos(options.time * 0.5));
  ctx.transform(1, 0, options.tilt * Math.sin(options.time * 0.7) * 0.5, 1, 0, 0);
  ctx.translate(-originX, -originY);

  for (const curve of layout.curves) {
    if (reveal <= 0) break;
    const { pts, lengths } = partialCurve(curve, reveal);
    if (pts.length < 2) continue;

    // Bloom: one wide stroke carrying the whole visible path.
    ctx.save();
    ctx.shadowColor = 'rgba(255,32,220,0.9)';
    ctx.shadowBlur = Math.max(0, radiusPx * 2.6 * options.glow);
    ctx.strokeStyle = 'rgba(255,49,220,0.16)';
    ctx.lineWidth = radiusPx * 2.6;
    ctx.beginPath();
    pts.forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(originX + x * scale, originY + y * scale);
      else ctx.lineTo(originX + x * scale, originY + y * scale);
    });
    ctx.stroke();
    ctx.restore();

    // The tube is drawn in short arclength bands so the palette can travel
    // along it; bands share their end point, which keeps the tube continuous.
    const bands = Math.max(1, Math.min(36, Math.round(curve.len / 0.22)));
    const per = (pts.length - 1) / bands;
    for (let band = 0; band < bands; band += 1) {
      const from = Math.floor(band * per);
      const to = Math.min(pts.length - 1, Math.ceil((band + 1) * per));
      if (to <= from) continue;
      const u = ((lengths[from]! + lengths[to]!) / 2 / curve.len + phase) % 1;
      const colour = mixPalette(u, 1.05);
      ctx.strokeStyle = rgba(colour, 0.52);
      ctx.lineWidth = radiusPx * 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(originX + pts[from]![0] * scale, originY + pts[from]![1] * scale);
      for (let i = from + 1; i <= to; i += 1) ctx.lineTo(originX + pts[i]![0] * scale, originY + pts[i]![1] * scale);
      ctx.stroke();
    }

    // Hot core: narrower, brighter and slightly whiter than the tube.
    for (let band = 0; band < bands; band += 1) {
      const from = Math.floor(band * per);
      const to = Math.min(pts.length - 1, Math.ceil((band + 1) * per));
      if (to <= from) continue;
      const u = ((lengths[from]! + lengths[to]!) / 2 / curve.len + phase) % 1;
      const colour = mixPalette(u, 1.9);
      ctx.strokeStyle = rgba(colour, 0.9);
      ctx.lineWidth = Math.max(1, radiusPx * 0.55);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(originX + pts[from]![0] * scale, originY + pts[from]![1] * scale);
      for (let i = from + 1; i <= to; i += 1) ctx.lineTo(originX + pts[i]![0] * scale, originY + pts[i]![1] * scale);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,235,255,0.22)';
    ctx.lineWidth = Math.max(0.7, radiusPx * 0.18);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(originX + pts[0]![0] * scale, originY + pts[0]![1] * scale);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(originX + pts[i]![0] * scale, originY + pts[i]![1] * scale);
    ctx.stroke();
  }
  ctx.restore();
}
