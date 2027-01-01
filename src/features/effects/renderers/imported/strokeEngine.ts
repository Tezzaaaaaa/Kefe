/**
 * Shared stroke engine for the Dry Brush and Kinetic Spray studio effects.
 *
 * Both effects are drawn from hand-built vector skeletons (see
 * `studioGlyphs.ts`) placed in a 1000×1000 world centred on the stage, exactly
 * as the original studios composed them. Dry Brush paints each skeleton as a
 * hog-bristle impasto heightfield — parallel bristle ridges, dry split tails,
 * press-and-lift beads and a height→normal titanium-white shading pass with a
 * soft source-atop overlap shadow. Kinetic Spray progressively sprays the
 * urban stencil skeletons on stroke-by-stroke over a 3.2s cycle with a live
 * aerosol burst at the nozzle tip. Everything is deterministic: all jitter
 * comes from seeded mulberry32 streams keyed by stroke id and seed.
 */
import { BRUSH_GLYPHS, URBAN_GLYPHS } from './studioGlyphs';

export const clampNum = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerpNum = (a: number, b: number, t: number): number => a + (b - a) * t;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function surface(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

export type Pt = [number, number];
export type Seg = [Pt, Pt, Pt, Pt];

export interface Stroke {
  segs: Seg[];
  w0: number;
  w1: number;
  wMid: number;
  startBead: number;
  endBead: number;
  shadow: number;
  tailDry: number;
  ridgeCount: number;
  isDot?: boolean;
  ord?: number;
  id: number;
}

interface Sample {
  x: number;
  y: number;
  t: number;
  s: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
}

function cubicAt(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return [
    mt2 * mt * p0[0] + 3 * mt2 * t * p1[0] + 3 * mt * t2 * p2[0] + t2 * t * p3[0],
    mt2 * mt * p0[1] + 3 * mt2 * t * p1[1] + 3 * mt * t2 * p2[1] + t2 * t * p3[1],
  ];
}

/** Arc-length resample a cubic polyline with smoothed tangents/normals. */
export function samplePolyline(segs: Seg[], stepPx = 1.6): Sample[] {
  const raw: Pt[] = [];
  for (let s = 0; s < segs.length; s += 1) {
    const seg = segs[s]!;
    const rough =
      Math.hypot(seg[3][0] - seg[0][0], seg[3][1] - seg[0][1]) +
      Math.hypot(seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]) * 0.6 +
      Math.hypot(seg[2][0] - seg[1][0], seg[2][1] - seg[1][1]) * 0.6;
    const steps = Math.max(24, Math.ceil(rough / 1.8));
    for (let i = s === 0 ? 0 : 1; i <= steps; i += 1) {
      raw.push(cubicAt(seg[0], seg[1], seg[2], seg[3], i / steps));
    }
  }
  if (raw.length < 2) return [];
  const arc = [0];
  let total = 0;
  for (let i = 1; i < raw.length; i += 1) {
    total += Math.hypot(raw[i]![0] - raw[i - 1]![0], raw[i]![1] - raw[i - 1]![1]);
    arc.push(total);
  }
  if (total < 1) return [];
  const count = Math.max(14, Math.ceil(total / stepPx));
  const samples: Sample[] = [];
  let j = 0;
  for (let i = 0; i <= count; i += 1) {
    const d = (i / count) * total;
    while (j < arc.length - 2 && arc[j + 1]! < d) j += 1;
    const span = Math.max(1e-5, arc[j + 1]! - arc[j]!);
    const frac = clampNum((d - arc[j]!) / span, 0, 1);
    samples.push({
      x: lerpNum(raw[j]![0], raw[j + 1]![0], frac),
      y: lerpNum(raw[j]![1], raw[j + 1]![1], frac),
      t: i / count,
      s: d,
      tx: 1,
      ty: 0,
      nx: 0,
      ny: 1,
    });
  }
  const win = 3;
  for (let i = 0; i < samples.length; i += 1) {
    const prev = samples[Math.max(0, i - win)]!;
    const next = samples[Math.min(samples.length - 1, i + win)]!;
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const smp = samples[i]!;
    smp.tx = dx;
    smp.ty = dy;
    smp.nx = -dy;
    smp.ny = dx;
  }
  return samples;
}

/* ------------------------------------------------------------------ */
/* Dry Brush hero composition and custom text                          */
/* ------------------------------------------------------------------ */

/** Bespoke traced composition used when the lyric is exactly "BE FREE!". */
export function buildBeFreeHeroStrokes(): Stroke[] {
  const S = (
    segs: Seg[],
    w0: number,
    w1: number,
    wMid: number,
    startBead: number,
    endBead: number,
    shadow: number,
    tailDry: number,
    ridgeCount: number,
    id: number,
    isDot = false,
  ): Stroke => ({ segs, w0, w1, wMid, startBead, endBead, shadow, tailDry, ridgeCount, id, isDot });
  return [
    S([[[424, 286], [420, 326], [414, 366], [406, 405]]], 22, 20, 23, 0.72, 0.65, 0.5, 0.38, 24, 1),
    S(
      [
        [[404, 285], [434, 270], [469, 273], [466, 298]],
        [[466, 298], [463, 319], [435, 336], [416, 344]],
      ],
      20, 17, 21, 0.7, 0.52, 0.72, 0.44, 22, 2,
    ),
    S(
      [
        [[422, 340], [458, 325], [478, 338], [472, 366]],
        [[472, 366], [465, 392], [434, 405], [403, 408]],
      ],
      18, 21, 22, 0.5, 0.78, 0.74, 0.4, 24, 3,
    ),
    S([[[498, 284], [496, 317], [493, 350], [492, 378]]], 19, 20, 19, 0.68, 0.62, 0.5, 0.38, 22, 4),
    S([[[490, 284], [514, 277], [536, 273], [556, 273]]], 17, 12, 16, 0.62, 0.25, 0.66, 0.74, 18, 5),
    S([[[494, 326], [514, 320], [532, 316], [547, 315]]], 15, 11, 14, 0.55, 0.22, 0.7, 0.74, 16, 6),
    S([[[489, 374], [515, 381], [541, 376], [563, 358]]], 17, 14, 19, 0.62, 0.38, 0.74, 0.62, 20, 7),
    S([[[250, 486], [250, 540], [256, 602], [268, 658]]], 38, 36, 39, 0.76, 0.78, 0.52, 0.42, 36, 10),
    S([[[230, 486], [274, 462], [326, 434], [372, 408]]], 34, 28, 35, 0.8, 0.78, 0.84, 0.34, 32, 11),
    S([[[250, 574], [279, 566], [307, 558], [330, 552]]], 28, 24, 28, 0.68, 0.75, 0.88, 0.36, 26, 12),
    S([[[352, 468], [352, 526], [356, 594], [362, 658]]], 37, 35, 38, 0.75, 0.78, 0.52, 0.44, 36, 20),
    S(
      [
        [[337, 468], [392, 430], [472, 408], [488, 456]],
        [[488, 456], [496, 492], [442, 540], [368, 568]],
      ],
      35, 31, 39, 0.78, 0.7, 0.84, 0.34, 36, 21,
    ),
    S(
      [
        [[368, 562], [414, 608], [470, 650], [532, 678]],
        [[532, 678], [564, 691], [592, 693], [614, 686]],
      ],
      32, 36, 34, 0.7, 0.9, 0.86, 0.24, 32, 22,
    ),
    S([[[472, 444], [474, 498], [480, 558], [488, 611]]], 36, 36, 38, 0.75, 0.78, 0.52, 0.4, 34, 30),
    S([[[462, 444], [504, 422], [546, 402], [586, 386]]], 32, 29, 34, 0.8, 0.8, 0.84, 0.3, 30, 31),
    S([[[478, 526], [508, 513], [538, 500], [564, 490]]], 28, 25, 29, 0.7, 0.75, 0.86, 0.34, 26, 32),
    S([[[482, 608], [516, 593], [548, 578], [576, 566]]], 31, 29, 33, 0.75, 0.8, 0.86, 0.3, 30, 33),
    S([[[598, 422], [599, 482], [600, 548], [601, 614]]], 38, 43, 39, 0.76, 0.84, 0.52, 0.36, 36, 40),
    S([[[592, 422], [625, 404], [662, 387], [692, 376]]], 34, 30, 36, 0.8, 0.8, 0.86, 0.28, 32, 41),
    S([[[598, 512], [626, 501], [654, 490], [678, 482]]], 31, 27, 33, 0.72, 0.76, 0.88, 0.32, 28, 42),
    S([[[589, 614], [621, 597], [652, 581], [680, 568]]], 35, 31, 37, 0.8, 0.8, 0.88, 0.28, 32, 43),
    S([[[746, 354], [738, 426], [730, 502], [723, 568]]], 45, 28, 39, 0.9, 0.55, 0.58, 0.56, 38, 50),
    S([[[702, 637], [709, 628], [720, 626], [728, 633]]], 38, 36, 40, 0.85, 0.82, 0.65, 0.2, 24, 51, true),
  ];
}

/** Creamy sweeping brush underline, in hero and custom variants. */
export function buildUnderlineStroke(isHero: boolean): Stroke {
  if (isHero) {
    return {
      segs: [
        [[202, 756], [358, 736], [520, 732], [652, 724]],
        [[652, 724], [722, 718], [782, 708], [834, 692]],
      ],
      w0: 28, w1: 11, wMid: 22, startBead: 0.75, endBead: 0.1, shadow: 0.72, tailDry: 0.94, ridgeCount: 28, id: 901,
    };
  }
  return {
    segs: [
      [[148, 772], [336, 744], [556, 728], [756, 712]],
      [[756, 712], [818, 706], [858, 694], [888, 678]],
    ],
    w0: 27, w1: 10, wMid: 22, startBead: 0.75, endBead: 0.08, shadow: 0.7, tailDry: 0.96, ridgeCount: 26, id: 902,
  };
}

function wrapWords(line: string, maxLen: number, hardLimit: number): string[] {
  if (line.length <= hardLimit || !line.includes(' ')) return [line];
  const words = line.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > maxLen) {
      lines.push(cur);
      cur = w;
    } else {
      cur = cur ? `${cur} ${w}` : w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Lay the expressive glyph set out as bouncing, slight-tilted brush strokes. */
export function buildCustomTextStrokes(text: string, tiltFactor: number, seed: number): Stroke[] {
  const rng = mulberry32(seed * 997 + 13);
  const rawLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!rawLines.length) return [];
  const lines: string[] = [];
  for (const line of rawLines) lines.push(...wrapWords(line, 11, 14));

  const letterGap = 19;
  const measured = lines.map((line) => {
    let totalW = 0;
    for (const ch of line) {
      const g = BRUSH_GLYPHS[ch] ?? BRUSH_GLYPHS[ch.toUpperCase()] ?? BRUSH_GLYPHS[' '];
      totalW += (g?.w ?? 42) + letterGap;
    }
    return Math.max(100, totalW - letterGap);
  });
  const maxLineW = Math.max(...measured);
  const lineHeight = 196;
  const totalH = (lines.length - 1) * lineHeight + 140;
  const unitScale = Math.min(820 / maxLineW, 550 / Math.max(150, totalH), 2.38);
  const strokeWidth = clampNum(25.5 * unitScale, 20, 36);

  const strokes: Stroke[] = [];
  const blockStartY = 478 - (totalH * unitScale) * 0.5;
  let idCounter = 100;

  lines.forEach((line, li) => {
    const lineW = measured[li]! * unitScale;
    let cursorX = 500 - lineW * 0.5;
    const baseLineY = blockStartY + li * lineHeight * unitScale;
    const lineTilt = -0.1 * tiltFactor;
    for (let ci = 0; ci < line.length; ci += 1) {
      const ch = line[ci]!;
      const g = BRUSH_GLYPHS[ch] ?? BRUSH_GLYPHS[ch.toUpperCase()] ?? BRUSH_GLYPHS[' '];
      if (!g) {
        cursorX += 42 * unitScale;
        continue;
      }
      const gW = g.w * unitScale;
      const bounceY = (rng() - 0.5) * 24 * tiltFactor * unitScale + (cursorX - 500) * lineTilt;
      const charRot = (rng() - 0.5) * 0.11 * tiltFactor - 0.045 * tiltFactor;
      const charScale = 0.96 + rng() * 0.1;
      const cx = cursorX + gW * 0.5;
      const cy = baseLineY + 70 * unitScale + bounceY;
      const cosR = Math.cos(charRot);
      const sinR = Math.sin(charRot);
      const txPt = (p: readonly [number, number]): Pt => {
        const lx = (p[0] - g.w * 0.5) * unitScale * charScale;
        const ly = (p[1] - 70) * unitScale * charScale;
        return [cx + lx * cosR - ly * sinR, cy + lx * sinR + ly * cosR];
      };
      const groups: { ord: number; segs: Seg[] }[] = [];
      for (const [seg, ord] of g.s) {
        const transformed = seg.map(txPt) as unknown as Seg;
        const last = groups[groups.length - 1];
        if (last && last.ord === ord) {
          const prevEnd = last.segs[last.segs.length - 1]![3];
          const dist = Math.hypot(prevEnd[0] - transformed[0][0], prevEnd[1] - transformed[0][1]);
          if (dist < 18 * unitScale) {
            last.segs.push(transformed);
            continue;
          }
        }
        groups.push({ ord, segs: [transformed] });
      }
      for (const grp of groups) {
        const isDot =
          ((ch === '!' || ch === '?' || ch === 'i' || ch === 'j') && grp.ord >= 1) ||
          (ch === '.' && grp.ord === 0) ||
          ch === ':' ||
          (ch === ';' && grp.ord === 0);
        strokes.push({
          segs: grp.segs,
          w0: isDot ? strokeWidth * 1.05 : strokeWidth * (0.96 + rng() * 0.12),
          w1: isDot ? strokeWidth * 1.02 : strokeWidth * (0.86 + rng() * 0.14),
          wMid: isDot ? strokeWidth * 1.12 : strokeWidth * (0.98 + rng() * 0.12),
          startBead: 0.65 + rng() * 0.2,
          endBead: grp.ord === 0 ? 0.52 + rng() * 0.22 : 0.68 + rng() * 0.2,
          shadow: grp.ord === 0 ? 0.52 : 0.82,
          tailDry: 0.36 + rng() * 0.3,
          ridgeCount: Math.max(18, Math.round(strokeWidth * 0.88)),
          isDot,
          ord: grp.ord,
          id: idCounter++,
        });
      }
      cursorX += gW + letterGap * unitScale;
    }
  });
  return strokes;
}

/* ------------------------------------------------------------------ */
/* Impasto heightfield stroke renderer                                 */
/* ------------------------------------------------------------------ */

interface Bristle {
  u: number;
  hw: number;
  amp: number;
  driftFreq: number;
  driftPhase: number;
  driftAmp: number;
  startCut: number;
  endCut: number;
  gapFreq: number;
  gapPhase: number;
  gapThresh: number;
}

function buildBristleArray(count: number, rng: () => number, dryness: number): Bristle[] {
  const bristles: Bristle[] = [];
  for (let i = 0; i < count; i += 1) {
    const uBase = (i + 0.5) / count - 0.5;
    const edgeFactor = Math.abs(uBase) * 2;
    const jitter = (rng() - 0.5) * (0.42 / count);
    const isBundle = rng() < 0.3;
    bristles.push({
      u: clampNum(uBase + jitter, -0.49, 0.49),
      hw: (isBundle ? 1.08 + rng() * 0.48 : 0.52 + rng() * 0.42) / count,
      amp: (isBundle ? 0.9 + rng() * 0.28 : 0.56 + rng() * 0.42) * (1 - edgeFactor * 0.14),
      driftFreq: 1.2 + rng() * 2.2,
      driftPhase: rng() * Math.PI * 2,
      driftAmp: (rng() - 0.5) * 0.018,
      startCut: edgeFactor * 0.032 * dryness + rng() * 0.022 * dryness,
      endCut: 1 - (edgeFactor * edgeFactor * 0.2 + rng() * 0.14) * dryness,
      gapFreq: 3.8 + rng() * 5.2,
      gapPhase: rng() * Math.PI * 2,
      gapThresh: edgeFactor > 0.58 ? 0.78 - dryness * 0.28 : 0.96 - dryness * 0.14,
    });
  }
  return bristles;
}

export interface ImpastoOptions {
  worldScale: number;
  offsetX: number;
  offsetY: number;
  bristleDepth: number;
  thickness: number;
  dryness: number;
  lightRad: number;
  seed: number;
  invert: boolean;
  shadowCanvas: HTMLCanvasElement;
  shadowCtx: CanvasRenderingContext2D;
  strokeCanvas: HTMLCanvasElement;
  strokeCtx: CanvasRenderingContext2D;
}

export function renderImpastoStroke(mainCtx: CanvasRenderingContext2D, stroke: Stroke, opts: ImpastoOptions): void {
  const { worldScale, offsetX, offsetY, bristleDepth, thickness, dryness, lightRad, seed, invert } = opts;
  const { shadowCanvas, shadowCtx, strokeCanvas, strokeCtx } = opts;
  const scaledSegs = stroke.segs.map((seg) =>
    seg.map((p) => [offsetX + p[0] * worldScale, offsetY + p[1] * worldScale] as Pt),
  ) as Seg[];
  const samples = samplePolyline(scaledSegs, 0.72);
  if (samples.length < 4) return;

  const w0 = stroke.w0 * worldScale * thickness;
  const w1 = stroke.w1 * worldScale * thickness;
  const wMid = stroke.wMid * worldScale * thickness;
  const maxW = Math.max(w0, w1, wMid) * 1.15;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const sp of samples) {
    if (sp.x < minX) minX = sp.x;
    if (sp.y < minY) minY = sp.y;
    if (sp.x > maxX) maxX = sp.x;
    if (sp.y > maxY) maxY = sp.y;
  }
  const pad = Math.ceil(maxW * 0.85 + 14);
  const bx = Math.max(0, Math.floor(minX - pad));
  const by = Math.max(0, Math.floor(minY - pad));
  const bw = Math.min(mainCtx.canvas.width - bx, Math.ceil(maxX - minX + pad * 2));
  const bh = Math.min(mainCtx.canvas.height - by, Math.ceil(maxY - minY + pad * 2));
  if (bw <= 3 || bh <= 3) return;

  const totalPx = bw * bh;
  const hBuf = new Float32Array(totalPx);
  const aBuf = new Float32Array(totalPx);
  const beadBuf = new Float32Array(totalPx);

  const rng = mulberry32(stroke.id * 4099 + seed * 131 + 17);
  const baseRidges = stroke.ridgeCount || Math.max(18, Math.round(maxW * 0.65));
  const ridgeCount = Math.max(14, Math.round(baseRidges * 0.74 * clampNum(thickness, 0.75, 1.3)));
  const strokeDry = clampNum(dryness * (0.52 + stroke.tailDry * 0.82), 0.02, 1);
  const bristles = buildBristleArray(ridgeCount, rng, strokeDry);
  const fineFreq = ridgeCount * 1.65;
  const finePhase = rng() * Math.PI * 2;
  const startBead = stroke.startBead || 0.7;
  const endBead = stroke.endBead || 0.7;

  for (const sp of samples) {
    const t = sp.t;
    const mt = 1 - t;
    let width = mt * mt * w0 + 2 * mt * t * wMid + t * t * w1;
    if (t < 0.05) width *= 0.82 + 0.18 * Math.sin((t / 0.05) * (Math.PI / 2));
    if (t > 0.89) {
      const tailT = (t - 0.89) / 0.11;
      const keep = lerpNum(0.48, 0.9, endBead);
      width *= lerpNum(1, keep, tailT * tailT);
    }
    const stepsAcross = Math.max(10, Math.ceil(width * 2.1));
    const startLip = Math.exp(-((t / 0.05) ** 2)) * startBead * 0.24;
    const endLip = Math.exp(-(((1 - t) / 0.058) ** 2)) * endBead * 0.26;
    const endBeadMask = Math.max(startLip, endLip);
    const pressWave = 0.94 + 0.08 * Math.sin(t * Math.PI * 2.8 + finePhase);

    for (let ai = 0; ai <= stepsAcross; ai += 1) {
      const u = ai / stepsAcross - 0.5;
      const d = u * width;
      const px = sp.x + sp.nx * d - bx;
      const py = sp.y + sp.ny * d - by;
      const x0 = Math.floor(px);
      const y0 = Math.floor(py);
      if (x0 < 1 || x0 >= bw - 2 || y0 < 1 || y0 >= bh - 2) continue;
      const edgeFade = clampNum((0.5 - Math.abs(u)) / 0.06, 0, 1);
      if (edgeFade <= 0.01) continue;

      const approxIdx = Math.floor((u + 0.5) * ridgeCount);
      let ridgeVal = 0;
      let alphaVal = 0;
      for (let bi = Math.max(0, approxIdx - 1); bi <= Math.min(ridgeCount - 1, approxIdx + 1); bi += 1) {
        const br = bristles[bi]!;
        if (t < br.startCut) continue;
        let tailFade = 1;
        if (t > br.endCut - 0.09) {
          tailFade = clampNum((br.endCut - t) / 0.09, 0, 1);
          if (tailFade <= 0.02) continue;
        }
        let drySkip = 1;
        if (strokeDry > 0.3 && t > 0.16 && t < 0.94) {
          const gv = Math.sin(t * br.gapFreq * Math.PI + br.gapPhase) * 0.5 + 0.5;
          if (gv > br.gapThresh) drySkip = clampNum(1 - (gv - br.gapThresh) / 0.22, 0.18, 1);
        }
        const uDrift = br.u + Math.sin(t * br.driftFreq * Math.PI + br.driftPhase) * br.driftAmp;
        const dist = Math.abs(u - uDrift);
        if (dist < br.hw * 1.48) {
          const nd = dist / (br.hw * 1.48);
          const profile = Math.max(0, 1 - nd * nd) ** 1.25;
          const h = profile * br.amp * tailFade * drySkip;
          if (h > ridgeVal) ridgeVal = h;
          const a = clampNum(profile * 2 * tailFade * drySkip, 0, 1);
          if (a > alphaVal) alphaVal = a;
        }
      }
      if (alphaVal <= 0.02) continue;

      const solidFloor = lerpNum(0.72, 0.28, strokeDry * 0.65) * (1 - Math.abs(u) * 0.28);
      const shoulderLip = Math.exp(-(((Math.abs(u) - 0.41) / 0.08) ** 2)) * 0.2;
      const micro = (Math.sin(u * fineFreq * Math.PI * 2 + finePhase) * 0.5 + 0.5) * 0.07;
      const furrowDepth = lerpNum(0.24, 1, bristleDepth);
      const rawH =
        solidFloor * (1 - furrowDepth * 0.44) +
        ridgeVal * (0.62 + furrowDepth * 0.52) +
        micro * furrowDepth +
        shoulderLip +
        endBeadMask * 0.72;
      const finalH = rawH * pressWave * edgeFade;
      const finalA = clampNum(Math.max(alphaVal, solidFloor > 0.34 ? edgeFade * 0.9 : 0) * edgeFade, 0, 1);

      const fx = px - x0;
      const fy = py - y0;
      const i00 = y0 * bw + x0;
      const idxs = [i00, i00 + 1, i00 + bw, i00 + bw + 1];
      const ws = [
        0.78 + 0.22 * (1 - fx) * (1 - fy),
        0.78 + 0.22 * fx * (1 - fy),
        0.78 + 0.22 * (1 - fx) * fy,
        0.78 + 0.22 * fx * fy,
      ];
      for (let k = 0; k < 4; k += 1) {
        const ni = idxs[k]!;
        const nh = finalH * ws[k]!;
        const na = finalA * ws[k]!;
        if (nh > hBuf[ni]!) hBuf[ni] = nh;
        if (na > aBuf[ni]!) aBuf[ni] = na;
        if (endBeadMask > beadBuf[ni]!) beadBuf[ni] = endBeadMask;
      }
    }
  }

  const hTmp = new Float32Array(totalPx);
  for (let pass = 0; pass < 2; pass += 1) {
    for (let y = 1; y < bh - 1; y += 1) {
      const row = y * bw;
      for (let x = 1; x < bw - 1; x += 1) {
        const i = row + x;
        if (aBuf[i]! <= 0.02) continue;
        hTmp[i] = (hBuf[i]! * 4 + hBuf[i - 1]! + hBuf[i + 1]! + hBuf[i - bw]! + hBuf[i + bw]!) * 0.125;
      }
    }
    hBuf.set(hTmp);
  }

  const lx = Math.cos(lightRad);
  const ly = Math.sin(lightRad);
  const lz = 0.8;
  const lLen = Math.hypot(lx, ly, lz);
  const Lx = lx / lLen;
  const Ly = ly / lLen;
  const Lz = lz / lLen;
  const Hx = Lx;
  const Hy = Ly;
  const Hz = Lz + 1;
  const hLen = Math.hypot(Hx, Hy, Hz);
  const NHx = Hx / hLen;
  const NHy = Hy / hLen;
  const NHz = Hz / hLen;

  strokeCanvas.width = bw;
  strokeCanvas.height = bh;
  const img = strokeCtx.createImageData(bw, bh);
  const d = img.data;
  shadowCanvas.width = bw;
  shadowCanvas.height = bh;
  const shImg = shadowCtx.createImageData(bw, bh);
  const sd = shImg.data;
  const normalStrength = 1.65 + bristleDepth * 2.55;

  for (let y = 1; y < bh - 1; y += 1) {
    const row = y * bw;
    for (let x = 1; x < bw - 1; x += 1) {
      const i = row + x;
      const a = aBuf[i]!;
      if (a <= 0.025) continue;
      const h = hBuf[i]!;
      const gx = (hBuf[i + 1]! - hBuf[i - 1]!) * normalStrength;
      const gy = (hBuf[i + bw]! - hBuf[i - bw]!) * normalStrength;
      const nLen = Math.hypot(gx, gy, 1);
      const nx = -gx / nLen;
      const ny = -gy / nLen;
      const nz = 1 / nLen;
      const ndl = nx * Lx + ny * Ly + nz * Lz;
      const diff = clampNum(ndl * 0.48 + 0.52, 0, 1);
      const ndh = clampNum(nx * NHx + ny * NHy + nz * NHz, 0, 1);
      const spec = ndh ** 15 * (0.28 + bristleDepth * 0.22);
      const ao = clampNum(0.42 + h * 0.62, 0.26, 1.08);
      const beadBoost = beadBuf[i]! * 0.34;
      let shade = diff * ao + spec + beadBoost;
      const contrastPow = lerpNum(0.76, 1.18, bristleDepth);
      shade = clampNum(Math.pow(clampNum(shade, 0, 1.25), contrastPow), 0, 1);
      const pi = i * 4;
      if (!invert) {
        const base = lerpNum(48, 255, shade);
        const cool = (1 - shade) * 7;
        d[pi] = Math.round(clampNum(base - cool * 0.5, 0, 255));
        d[pi + 1] = Math.round(clampNum(base - cool * 0.15, 0, 255));
        d[pi + 2] = Math.round(clampNum(base + cool * 0.6, 0, 255));
        d[pi + 3] = Math.round(clampNum(a * 255, 0, 255));
      } else {
        const dark = lerpNum(12, 92, shade * 0.72 + spec * 0.42);
        d[pi] = Math.round(clampNum(dark, 0, 255));
        d[pi + 1] = Math.round(clampNum(dark + 1, 0, 255));
        d[pi + 2] = Math.round(clampNum(dark + 4, 0, 255));
        d[pi + 3] = Math.round(clampNum(a * 255, 0, 255));
      }
      sd[pi] = 0;
      sd[pi + 1] = 0;
      sd[pi + 2] = 0;
      sd[pi + 3] = Math.round(clampNum(a * stroke.shadow * 220, 0, 255));
    }
  }
  strokeCtx.putImageData(img, 0, 0);
  shadowCtx.putImageData(shImg, 0, 0);

  const shadowOffX = -Lx * (4.2 + bristleDepth * 3) * worldScale;
  const shadowOffY = -Ly * (4.2 + bristleDepth * 3) * worldScale;
  mainCtx.save();
  mainCtx.globalCompositeOperation = 'source-atop';
  mainCtx.globalAlpha = invert ? 0.34 : 0.68;
  mainCtx.filter = `blur(${Math.max(1.5, 4.2 * worldScale).toFixed(1)}px)`;
  mainCtx.drawImage(shadowCanvas, bx + shadowOffX, by + shadowOffY);
  mainCtx.restore();

  mainCtx.save();
  mainCtx.globalCompositeOperation = 'source-over';
  mainCtx.drawImage(strokeCanvas, bx, by);
  mainCtx.restore();
}

/* ------------------------------------------------------------------ */
/* Kinetic Spray urban stencil strokes                                 */
/* ------------------------------------------------------------------ */

/** Boxy rounded urban stencil layout; lowercase rides as 0.80× small-caps. */
export function buildUrbanTextStrokes(text: string, tiltFactor: number, seed: number): Stroke[] {
  const rng = mulberry32(seed * 613 + 7);
  const rawLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!rawLines.length) return [];
  const lines: string[] = [];
  for (const line of rawLines) lines.push(...wrapWords(line, 10, 13));

  const gap = 14;
  const measured = lines.map((line) => {
    let tot = 0;
    for (const ch of line) {
      const isLower = ch >= 'a' && ch <= 'z';
      const g = URBAN_GLYPHS[ch.toUpperCase()] ?? URBAN_GLYPHS[' '];
      tot += (g?.w ?? 46) * (isLower ? 0.8 : 1) + gap;
    }
    return Math.max(90, tot - gap);
  });
  const maxW = Math.max(...measured);
  const lineH = 176;
  const totalH = (lines.length - 1) * lineH + 132;
  const unitScale = Math.min(820 / maxW, 560 / Math.max(145, totalH), 2.35);
  const strokeW = clampNum(24 * unitScale, 18, 38);

  const strokes: Stroke[] = [];
  const startY = 500 - (totalH * unitScale) * 0.5;
  let idC = 5000;

  lines.forEach((line, li) => {
    const lw = measured[li]! * unitScale;
    let cx = 500 - lw * 0.5;
    const baseY = startY + li * lineH * unitScale;
    const lineSlant = -0.045 * tiltFactor;
    for (let ci = 0; ci < line.length; ci += 1) {
      const ch = line[ci]!;
      const isLower = ch >= 'a' && ch <= 'z';
      const g = URBAN_GLYPHS[ch.toUpperCase()] ?? URBAN_GLYPHS[' '];
      if (!g) {
        cx += 46 * unitScale;
        continue;
      }
      const cs = isLower ? 0.8 : 1;
      const gw = g.w * cs * unitScale;
      const charYOff = isLower ? 26 * unitScale : 0;
      const bounce = (rng() - 0.5) * 14 * tiltFactor * unitScale + (cx - 500) * lineSlant;
      const rot = (rng() - 0.5) * 0.06 * tiltFactor - 0.03 * tiltFactor;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const pivotX = cx + gw * 0.5;
      const pivotY = baseY + charYOff + 68 * cs * unitScale + bounce;
      const txPt = (p: readonly [number, number]): Pt => {
        const lx = (p[0] - g.w * 0.5) * cs * unitScale;
        const ly = (p[1] - 68) * cs * unitScale;
        return [pivotX + lx * cosR - ly * sinR, pivotY + lx * sinR + ly * cosR];
      };
      for (const [seg, ord] of g.s) {
        const isDot = ch === '.' || ch === ':' || ch === ';' || ((ch === '!' || ch === '?') && ord >= 1);
        strokes.push({
          segs: [seg.map(txPt) as unknown as Seg],
          w0: isDot ? strokeW * 1.12 * cs : strokeW * cs * (0.96 + rng() * 0.08),
          w1: isDot ? strokeW * 1.1 * cs : strokeW * cs * (0.94 + rng() * 0.08),
          wMid: isDot ? strokeW * 1.15 * cs : strokeW * cs,
          startBead: 0.7,
          endBead: 0.7,
          shadow: 0.5,
          tailDry: 0.3,
          ridgeCount: 18,
          isDot,
          ord,
          id: idC++,
        });
      }
      cx += gw + gap * unitScale;
    }
  });
  return strokes;
}

export function renderSprayBurst(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  angle: number,
  wAvg: number,
  fade: number,
  grain: number,
  invert: boolean,
  rng: () => number,
  worldScale: number,
): void {
  const glowRgb = invert ? '16,16,22' : '255,255,255';
  const dotRgb = invert ? '16,16,20' : '246,248,252';
  const burstR = wAvg * (1.25 + fade * 1.15);
  const g = ctx.createRadialGradient(tx, ty, wAvg * 0.08, tx, ty, burstR);
  g.addColorStop(0, `rgba(${glowRgb},${clampNum(0.42 + fade * 0.35, 0, 0.82).toFixed(3)})`);
  g.addColorStop(0.45, `rgba(${glowRgb},${clampNum(0.18 + fade * 0.22, 0, 0.42).toFixed(3)})`);
  g.addColorStop(1, `rgba(${glowRgb},0)`);
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(tx, ty, burstR, 0, Math.PI * 2);
  ctx.fill();
  const flecks = Math.round(65 + grain * 135);
  for (let i = 0; i < flecks; i += 1) {
    const ang = angle + (rng() - 0.5) * 2.55;
    const dist = rng() ** 0.72 * burstR * 1.28;
    const px = tx + Math.cos(ang) * dist;
    const py = ty + Math.sin(ang) * dist;
    const fall = clampNum(1 - dist / (burstR * 1.28), 0, 1);
    const a = clampNum(fall * (0.48 + grain * 0.48) * (0.6 + rng() * 0.4), 0, 0.96);
    const r = Math.max(0.8, (0.9 + rng() * 1.85) * worldScale * 1.2);
    ctx.fillStyle = `rgba(${dotRgb},${a.toFixed(3)})`;
    ctx.fillRect(px - r * 0.5, py - r * 0.5, r, r);
  }
  ctx.restore();
}

export interface SprayOptions {
  text: string;
  tilt: number;
  seed: number;
  invert: boolean;
  fade: number;
  grain: number;
  spread: number;
  weight: number;
}

/**
 * One frame of the 3.2s spray cycle: 0–0.74 sequential stroke reveal,
 * 0.74–0.92 hold, 0.92–1 fade. The caller supplies the phase in seconds.
 */
export function renderKineticSprayLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  phase: number,
  opts: SprayOptions,
): number {
  const minDim = Math.min(w, h);
  const worldScale = minDim / 1000;
  const offsetX = (w - 1000 * worldScale) * 0.5;
  const offsetY = (h - 1000 * worldScale) * 0.5;
  const strokes = buildUrbanTextStrokes(opts.text, opts.tilt, opts.seed);
  const n = strokes.length;
  if (!n) return 0;

  const cycleT = (((phase % 3.2) + 3.2) % 3.2) / 3.2;
  const sprayEnd = 0.74;
  const globalFade = cycleT > 0.92 ? clampNum((1 - cycleT) / 0.08, 0, 1) : 1;
  const inkColor = opts.invert ? '#0e0e12' : '#f5f6f8';
  const dotRgb = opts.invert ? '14,14,18' : '244,246,250';
  const glowRgb = opts.invert ? '18,18,24' : '255,255,255';
  const { fade, grain, spread } = opts;

  ctx.save();
  ctx.globalAlpha = globalFade;

  interface Item {
    st: Stroke;
    smp: Sample[];
    endIdx: number;
    wAvg: number;
    prog: number;
    idx: number;
  }
  const activeItems: Item[] = [];
  let liveBurst: { x: number; y: number; ang: number; wAvg: number; seed: number } | null = null;

  for (let i = 0; i < n; i += 1) {
    const st = strokes[i]!;
    let prog = 1;
    if (cycleT < sprayEnd) {
      const slot = sprayEnd / n;
      prog = clampNum((cycleT - i * slot) / (slot * 1.15), 0, 1);
    }
    if (prog <= 0.005) continue;
    const rng = mulberry32(st.id * 331 + 11);
    const settle = (1 - prog) ** 2;
    const driftAng = (i % 2 === 0 ? -0.55 : 0.45) + (rng() - 0.5) * 0.5;
    const dx = Math.cos(driftAng) * 18 * spread * settle;
    const dy = Math.sin(driftAng) * 14 * spread * settle;
    const scSegs = st.segs.map((seg) =>
      seg.map((p) => [offsetX + (p[0] + dx) * worldScale, offsetY + (p[1] + dy) * worldScale] as Pt),
    ) as Seg[];
    const smp = samplePolyline(scSegs, Math.max(2, 2.8 * worldScale));
    if (smp.length < 2) continue;
    const endIdx = Math.max(1, Math.min(smp.length - 1, Math.round(prog * (smp.length - 1))));
    const wAvg = ((st.w0 + st.w1 + st.wMid) / 3) * worldScale * opts.weight;
    activeItems.push({ st, smp, endIdx, wAvg, prog, idx: i });
    if (prog > 0.02 && prog < 0.995) {
      const tip = smp[endIdx]!;
      liveBurst = {
        x: tip.x,
        y: tip.y,
        ang: Math.atan2(tip.ty, tip.tx),
        wAvg,
        seed: st.id + Math.floor(cycleT * 30),
      };
    }
  }

  if (fade > 0.02 && activeItems.length) {
    const glowCanvas = surface(w, h);
    const gCtx = glowCanvas.getContext('2d');
    if (gCtx) {
      gCtx.lineCap = 'round';
      gCtx.lineJoin = 'round';
      for (const item of activeItems) {
        gCtx.beginPath();
        for (let k = 0; k <= item.endIdx; k += 1) {
          const p = item.smp[k]!;
          if (k === 0) gCtx.moveTo(p.x, p.y);
          else gCtx.lineTo(p.x, p.y);
        }
        gCtx.strokeStyle = `rgba(${glowRgb},${(fade * 0.3).toFixed(3)})`;
        gCtx.lineWidth = item.wAvg * (1.28 + fade * 0.65);
        gCtx.stroke();
      }
      ctx.save();
      ctx.filter = `blur(${Math.max(4, Math.round(12 * fade * worldScale + 2))}px)`;
      ctx.drawImage(glowCanvas, 0, 0);
      ctx.restore();
    }
  }

  if (grain > 0.02) {
    for (const item of activeItems) {
      const rng = mulberry32(item.st.id * 977 + opts.seed);
      const auraR = item.wAvg * (0.5 + fade * 0.92);
      const len = item.endIdx + 1;
      const dots = Math.round(clampNum(len * (14 + grain * 28), 90, 1200));
      const sweepA = phase * 2.1 + item.idx * 1.1;
      const mdx = Math.cos(sweepA) * item.wAvg * (0.2 + fade * 0.36);
      const mdy = Math.sin(sweepA) * item.wAvg * (0.2 + fade * 0.36);
      for (let d = 0; d < dots; d += 1) {
        const sp = item.smp[Math.floor(rng() * len)] ?? item.smp[0]!;
        const rn = rng() ** 0.76;
        const rad = rn * auraR;
        const ang = rng() * Math.PI * 2;
        const pull = 0.2 + 0.8 * rng() ** 1.15;
        const px = sp.x + Math.cos(ang) * rad + mdx * pull;
        const py = sp.y + Math.sin(ang) * rad + mdy * pull;
        const fall = clampNum(1 - rn, 0, 1);
        const alpha = clampNum(fall ** 1.45 * (0.38 + grain * 0.56) * (0.55 + rng() * 0.45), 0, 0.94);
        const sz = Math.max(0.75, (0.78 + rng() * 1.42) * worldScale * 1.3);
        ctx.fillStyle = `rgba(${dotRgb},${alpha.toFixed(3)})`;
        ctx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
      }
    }
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (fade > 0.08) {
    ctx.shadowColor = `rgba(${glowRgb},${(fade * 0.42).toFixed(3)})`;
    ctx.shadowBlur = Math.max(2, 6 * fade * worldScale);
  }
  for (const item of activeItems) {
    ctx.beginPath();
    for (let k = 0; k <= item.endIdx; k += 1) {
      const p = item.smp[k]!;
      if (k === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = item.wAvg * 0.94;
    ctx.stroke();
  }
  ctx.restore();

  if (liveBurst) {
    renderSprayBurst(
      ctx,
      liveBurst.x,
      liveBurst.y,
      liveBurst.ang,
      liveBurst.wAvg,
      fade,
      grain,
      opts.invert,
      mulberry32(liveBurst.seed * 733),
      worldScale,
    );
  }
  ctx.restore();
  return activeItems.length;
}
