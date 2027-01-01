/**
 * Sculpt 13 — thirteen material lyric artworks, rebuilt natively.
 *
 * Relief (tilted plaster plane carved/embossed per-pixel), Paper (die-cut
 * cardstock flaps), Monolith (razor hairline over slate standing walls),
 * Bevel (SDF chamfer prism), Chalk (hot-pink dry pastel on indigo cotton),
 * Chrome (mirror SDF lettering wrapped in ruby glass ribbons), Y2K Pink
 * (chrome-gel bubble type, orbital rings, stars), Matrix (circular LED dot
 * board), Gloss (translucent rose-glass balloons over blush cumulus),
 * Roll (3D unrolling signal-orange paper scroll), Tunnel (concentric
 * stepped amber glow shells), CRT (pillow-curved red phosphor screen) and
 * VHS (teal tape static with mint-cyan phosphor bloom). The studio's
 * photographic plates are recreated as flat stage colour (plus the live
 * cumulus/cloud and grain work); every renderer is the original procedural
 * Canvas2D engine, driven by the project's audio instead of its demo beat.
 */
import type { ControlDefinition, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { clampNum as clamp, surface } from './strokeEngine';
import { radialPool, shadeHex } from '../../premiumFinish';

interface SculptAudio {
  bass: number;
  mid: number;
  treble: number;
  beatPulse: number;
}

interface SculptLayers {
  base: boolean;
  shadow: boolean;
  hero: boolean;
  fg: boolean;
}

interface ReliefEntry {
  sw: number;
  sh: number;
  alpha: Uint8Array;
  minX: number;
  maxX: number;
}

interface SdfEntry {
  sw: number;
  sh: number;
  sdf: Float32Array;
  alpha: Uint8Array;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
}

interface Drip {
  x: number;
  y: number;
  len: number;
  r: number;
  phase: number;
}

interface GlossEntry extends SdfEntry {
  bubbles: Bubble[];
  drips: Drip[];
}

type SculptCache = ReliefEntry | SdfEntry | GlossEntry;
const matCache = new Map<string, SculptCache>();

/** Per-frame studio state threaded through the material renderers. */
const CUR: { layers: SculptLayers; lineStart: number; cues: RollCue[] } = {
  layers: { base: true, shadow: true, hero: true, fg: true },
  lineStart: 0,
  cues: [],
};

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Flat stage plate standing in for the studio's photographic base plates. */
function plate(
  c: CanvasRenderingContext2D,
  _id: number,
  w: number,
  h: number,
  _inv: boolean,
  fallbackHex: string,
): boolean {
  if (!CUR.layers.base) {
    const sq = Math.max(10, Math.round(Math.min(w, h) * 0.04));
    radialPool(c, w, h, [[0, '#20242e'], [0.6, '#181a20'], [1, '#101218']]);
    c.save();
    c.globalAlpha = 0.45;
    c.fillStyle = '#252832';
    for (let y = 0; y < h; y += sq) {
      for (let x = (Math.floor(y / sq) % 2) * sq; x < w; x += sq * 2) c.fillRect(x, y, sq, sq);
    }
    c.restore();
    return true;
  }
  radialPool(c, w, h, [
    [0, shadeHex(fallbackHex, 0.05)],
    [0.6, fallbackHex],
    [1, shadeHex(fallbackHex, -0.09)],
  ]);
  return false;
}

function makeGrainTex(size: number, alpha: number, warm: boolean): HTMLCanvasElement {
  const c = surface(size, size);
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  const d = img.data;
  let seed = warm ? 918273 : 133742;
  const rnd = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < d.length; i += 4) {
    const v = rnd();
    const lum = Math.floor(v * 255);
    d[i] = warm ? Math.min(255, lum + 10) : lum;
    d[i + 1] = lum;
    d[i + 2] = warm ? Math.max(0, lum - 7) : lum;
    d[i + 3] = Math.floor(alpha * (0.45 + 0.55 * v));
  }
  g.putImageData(img, 0, 0);
  return c;
}

function makeChalkToothTex(size: number): HTMLCanvasElement {
  const c = surface(size, size);
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  const d = img.data;
  let seed = 88421;
  const rnd = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const tooth =
        Math.sin(x * 0.62 + Math.sin(y * 0.21)) * 0.22 +
        Math.cos(y * 0.74 - Math.cos(x * 0.19)) * 0.2 +
        (rnd() - 0.12) * 1.15;
      let alpha = 0;
      if (tooth > 0.34) alpha = 255;
      else if (tooth > 0.12) alpha = Math.floor(((tooth - 0.12) / 0.22) * 235);
      else if (rnd() > 0.86) alpha = 95;
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
      d[i + 3] = alpha;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

let plasterTex: HTMLCanvasElement | null = null;
let filmTex: HTMLCanvasElement | null = null;
let chalkToothTex: HTMLCanvasElement | null = null;
function texPlaster(): HTMLCanvasElement {
  if (!plasterTex) plasterTex = makeGrainTex(192, 16, false);
  return plasterTex;
}
function texFilm(): HTMLCanvasElement {
  if (!filmTex) filmTex = makeGrainTex(256, 40, true);
  return filmTex;
}
function texChalkTooth(): HTMLCanvasElement {
  if (!chalkToothTex) chalkToothTex = makeChalkToothTex(256);
  return chalkToothTex;
}

/**
 * Fast 2D chamfer signed distance field. Negative outside, positive inside,
 * normalised to [-1, +1].
 */
function computeSDF(maskData: Uint8ClampedArray, w: number, h: number, maxDist: number): Float32Array {
  const n = w * h;
  const inside = new Float32Array(n);
  const outside = new Float32Array(n);
  const INF = 1e6;
  for (let i = 0; i < n; i++) {
    if (maskData[i * 4 + 3]! > 115) {
      inside[i] = INF;
      outside[i] = 0;
    } else {
      inside[i] = 0;
      outside[i] = INF;
    }
  }
  const pass = (arr: Float32Array): void => {
    for (let y = 1; y < h - 1; y++) {
      const r = y * w;
      for (let x = 1; x < w - 1; x++) {
        const i = r + x;
        let v = arr[i]!;
        if (v === 0) continue;
        const a = arr[i - 1]! + 1;
        const b = arr[i - w]! + 1;
        const cc = arr[i - w - 1]! + 1.4142;
        const dd = arr[i - w + 1]! + 1.4142;
        if (a < v) v = a;
        if (b < v) v = b;
        if (cc < v) v = cc;
        if (dd < v) v = dd;
        arr[i] = v;
      }
    }
    for (let y = h - 2; y >= 1; y--) {
      const r = y * w;
      for (let x = w - 2; x >= 1; x--) {
        const i = r + x;
        let v = arr[i]!;
        if (v === 0) continue;
        const a = arr[i + 1]! + 1;
        const b = arr[i + w]! + 1;
        const cc = arr[i + w + 1]! + 1.4142;
        const dd = arr[i + w - 1]! + 1.4142;
        if (a < v) v = a;
        if (b < v) v = b;
        if (cc < v) v = cc;
        if (dd < v) v = dd;
        arr[i] = v;
      }
    }
  };
  pass(inside);
  pass(outside);
  const inv = 1 / Math.max(1, maxDist);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = inside[i]! > 0 ? Math.min(1, inside[i]! * inv) : -Math.min(1, outside[i]! * inv);
  }
  return out;
}

function fitLinesToBox(
  c: CanvasRenderingContext2D,
  lines: string[],
  fontStrFn: (s: number) => string,
  maxW: number,
  maxH: number,
  lhFactor: number,
  maxPx: number,
  letterSp = 0,
): number {
  let lo = 10;
  let hi = maxPx;
  let best = 24;
  while (hi - lo > 1) {
    const mid = (lo + hi) * 0.5;
    let ok = mid * lhFactor * lines.length <= maxH;
    if (ok) {
      c.font = fontStrFn(mid);
      if ('letterSpacing' in c) c.letterSpacing = `${letterSp * mid}px`;
      for (let i = 0; i < lines.length; i++) {
        if (c.measureText(lines[i]!).width > maxW) {
          ok = false;
          break;
        }
      }
    }
    if (ok) {
      best = mid;
      lo = mid;
    } else hi = mid;
  }
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  return best;
}

function applyGrain(
  c: CanvasRenderingContext2D,
  tex: HTMLCanvasElement,
  w: number,
  h: number,
  alpha: number,
  ox = 0,
  oy = 0,
): void {
  c.save();
  c.globalAlpha = alpha;
  const pat = c.createPattern(tex, 'repeat');
  if (pat) {
    c.translate(ox, oy);
    c.fillStyle = pat;
    c.fillRect(-ox, -oy, w + Math.abs(ox), h + Math.abs(oy));
  }
  c.restore();
}

function renderRelief(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  let displayLines = lines;
  if (lines.length === 3 && lines[0]!.toUpperCase() === 'THE NEW' && lines[1]!.toUpperCase() === 'DESIGN') {
    displayLines = ['THE', 'NEW', 'DESIGN', lines[2]!];
  }
  const isShortSingle = displayLines.length === 1 && displayLines[0]!.length <= 8;
  const fontStr = (s: number) => `700 ${s}px ${fontFam}`;
  const safeW = w * 0.72, safeH = h * (bgVocal ? 0.70 : 0.78);
  const fs = fitLinesToBox(c, displayLines, fontStr, safeW, safeH, 1.02, h * 0.25, 0.035);
  const lh = fs * 1.02;
  const startY = (h - lh * displayLines.length) * 0.5 + lh * 0.52;
  const rightEdge = Math.min(w * 0.79, w * 0.5 + safeW * 0.41);

  const key = `rel2_${w}_${h}_${displayLines.join('|')}_${fontFam}`;
  let cached = matCache.get(key) as ReliefEntry | undefined;
  if (!cached) {
    const sc = Math.min(0.75, 1100 / Math.max(1, w));
    const sw = Math.max(120, Math.round(w * sc));
    const sh = Math.max(80, Math.round(h * sc));
    const mc = surface(2, 2); mc.width = sw; mc.height = sh;
    const mg = mc.getContext('2d')!;
    mg.scale(sc, sc);
    mg.font = fontStr(fs);
    if ('letterSpacing' in mg) mg.letterSpacing = `${0.035 * fs}px`;
    mg.textBaseline = 'middle';
    mg.textAlign = isShortSingle ? 'center' : 'right';
    mg.fillStyle = '#fff';
    let minX = w, maxX = 0;
    displayLines.forEach((line, i) => {
      const ax = isShortSingle ? w * 0.5 : rightEdge;
      mg.fillText(line, ax, startY + i * lh);
      const mw = mg.measureText(line).width;
      const x0 = isShortSingle ? ax - mw * 0.5 : ax - mw;
      const x1 = isShortSingle ? ax + mw * 0.5 : ax;
      if (x0 < minX) minX = x0;
      if (x1 > maxX) maxX = x1;
    });
    const raw = mg.getImageData(0, 0, sw, sh);
    const alpha = new Uint8Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) alpha[i] = raw.data[i * 4 + 3]!;
    if (matCache.size > 14) matCache.clear();
    cached = { sw, sh, alpha, minX: minX * sc, maxX: maxX * sc };
    matCache.set(key, cached);
  }

  // Background plaster wall
  plate(c, 0, w, h, inv, inv ? '#1c1d20' : '#e8e8e6');

  // Subtle soft directional light across plaster
  const vg = c.createRadialGradient(w * 0.58, h * 0.45, h * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  vg.addColorStop(0, inv ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.34)');
  vg.addColorStop(1, inv ? 'rgba(0,0,0,0.34)' : 'rgba(0,0,0,0.07)');
  c.fillStyle = vg; c.fillRect(0, 0, w, h);

  // Per-pixel continuous diagonal tilted plane relief!
  const { sw, sh, alpha, minX, maxX } = cached;
  const outC = surface(2, 2); outC.width = sw; outC.height = sh;
  const og = outC.getContext('2d')!;
  const out = og.createImageData(sw, sh);
  const d = out.data;

  const span = Math.max(30, maxX - minX);
  const tiltBreath = Math.sin(t * 0.55) * 0.08 + audio.beatPulse * 0.1;
  const maxShift = Math.max(3, Math.round(fs * 0.068 * 0.75));
  const wallR = inv ? 28 : 232, wallG = inv ? 29 : 232, wallB = inv ? 32 : 230;
  const sxDir = 0.76, syDir = 0.65;

  for (let y = 0; y < sh; y++) {
    const row = y * sw;
    for (let x = 0; x < sw; x++) {
      const i = row + x;
      // Continuous tilt plane: -1 (deep recessed left) -> 0 (flush middle) -> +1 (embossed right)
      const u = clamp((x - minX) / span + tiltBreath, 0, 1);
      const tilt = (u - 0.44) * 2.0; // negative left, positive right
      const a = alpha[i]!;

      // Sample shifted positions for real cavity shadow (left) & extruded drop shadow (right)
      let shade = 0;
      if (tilt < -0.04) {
        // Recessed carved cavity into plaster!
        const depth = clamp(-tilt, 0, 1);
        const ox = clamp(x - Math.round(maxShift * depth * sxDir), 0, sw - 1);
        const oy = clamp(y - Math.round(maxShift * depth * syDir), 0, sh - 1);
        const ox2 = clamp(x + Math.round(maxShift * 0.45 * depth * sxDir), 0, sw - 1);
        const oy2 = clamp(y + Math.round(maxShift * 0.45 * depth * syDir), 0, sh - 1);
        if (a > 110) {
          const wallOcc = (255 - alpha[oy * sw + ox]!) / 255;
          const hiOcc = (255 - alpha[oy2 * sw + ox2]!) / 255;
          shade = -wallOcc * depth * (inv ? 22 : 84) + hiOcc * depth * (inv ? 8 : 16) - depth * 6;
        }
      } else if (tilt > 0.04) {
        // Embossed extruded block rising out of plaster!
        const height = clamp(tilt, 0, 1);
        if (a > 110) {
          // Bright lit top gypsum face!
          shade = height * (inv ? 28 : 24);
        } else {
          // Soft cast drop shadow + thin extruded sidewall on down-right side!
          let hit = 0;
          const steps = 6;
          for (let k = 1; k <= steps; k++) {
            const f = k / steps;
            const px = clamp(x - Math.round(maxShift * 1.35 * height * f * sxDir), 0, sw - 1);
            const py = clamp(y - Math.round(maxShift * 1.35 * height * f * syDir), 0, sh - 1);
            if (alpha[py * sw + px]! > 110) hit += (1.15 - f * 0.72);
          }
          if (hit > 0) shade = -(hit / steps) * height * (inv ? 24 : 68);
        }
      }

      if (Math.abs(shade) > 0.4) {
        const oi = i * 4;
        d[oi]   = clamp(Math.round(wallR + shade), 0, 255);
        d[oi+1] = clamp(Math.round(wallG + shade), 0, 255);
        d[oi+2] = clamp(Math.round(wallB + shade * 0.96), 0, 255);
        d[oi+3] = 255;
      }
    }
  }
  og.putImageData(out, 0, 0);
  c.save();
  c.imageSmoothingEnabled = true;
  c.drawImage(outC, 0, 0, w, h);
  c.restore();

  applyGrain(c, texPlaster(), w, h, inv ? 0.24 : 0.42);

  if (bgVocal) {
    c.save();
    c.font = `500 ${Math.max(12, fs * 0.19)}px ${fontFam}`;
    c.textAlign = isShortSingle ? 'center' : 'right';
    c.textBaseline = 'middle';
    c.fillStyle = inv ? 'rgba(255,255,255,0.45)' : 'rgba(110,112,108,0.68)';
    c.fillText(bgVocal.toUpperCase(), isShortSingle ? w * 0.5 : rightEdge, startY + lh * displayLines.length + fs * 0.12);
    c.restore();
  }

}

function renderPaper(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  plate(c, 1, w, h, inv, inv ? '#18191c' : '#e6e6e6');

  const joined = lines.join(' ').trim();
  const isRuthGrid = joined.length === 4 && !joined.includes(' ') && lines.length === 1;
  const flapOsc = 0.85 + 0.15 * Math.sin(t * 1.1) + audio.beatPulse * 0.22;

  const drawCardFlap = (ch: string, cx: number, cy: number, size: number) => {
    c.save();
    c.translate(cx, cy);
    c.font = `800 ${size}px ${fontFam}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const gh = size * 0.72;
    const topY = -gh * 0.5;
    const botY = gh * 0.5;
    const recess = size * 0.088 * flapOsc;

    // 1. Deep dark cutout hole cavity behind the top half of the letter
    const pad = Math.ceil(size * 0.55);
    const hw = Math.ceil(size * 1.15 + pad);
    const hh = Math.ceil(gh + pad);
    const cavC = surface(2, 2); cavC.width = hw; cavC.height = hh;
    const cg = cavC.getContext('2d')!;
    cg.translate(hw * 0.5, hh * 0.5);
    cg.font = `800 ${size}px ${fontFam}`;
    cg.textAlign = 'center';
    cg.textBaseline = 'middle';
    // Cavity top-edge dark cutout silhouette
    cg.fillStyle = inv ? '#040507' : '#3a3d42';
    cg.fillText(ch, 0, -recess * 0.26);
    // Gradient inner cavity walls (deep dark charcoal top -> fades to wall at bottom hinge!)
    cg.globalCompositeOperation = 'source-atop';
    const cvG = cg.createLinearGradient(0, topY - recess * 0.3, 0, botY);
    cvG.addColorStop(0, inv ? 'rgba(0,0,0,0.96)' : 'rgba(42,45,50,0.92)');
    cvG.addColorStop(0.28, inv ? 'rgba(8,10,14,0.85)' : 'rgba(88,92,98,0.72)');
    cvG.addColorStop(0.7, inv ? 'rgba(18,20,24,0.4)' : 'rgba(165,168,172,0.34)');
    cvG.addColorStop(1, 'rgba(200,200,202,0)');
    cg.fillStyle = cvG;
    cg.fillRect(-hw * 0.5, -hh * 0.5, hw, hh);
    // Softly cut out inner bottom where paper hinges out
    c.drawImage(cavC, -hw * 0.5, -hh * 0.5);

    // 2. Soft diffused drop shadow falling down-left beneath the outward-swung bottom flap
    c.save();
    c.shadowColor = inv ? 'rgba(0,0,0,0.82)' : 'rgba(46,48,54,0.38)';
    c.shadowBlur = size * 0.14 * flapOsc;
    c.shadowOffsetX = -size * 0.048 * flapOsc;
    c.shadowOffsetY = size * 0.055 * flapOsc;
    c.fillStyle = inv ? '#2c2e35' : '#f4f4f4';
    c.transform(1.01, 0, -0.012 * flapOsc, 0.96, 0, recess * 0.35);
    c.fillText(ch, 0, 0);
    c.restore();

    // 3. Thick white cardstock letter face tilted outward from bottom hinge
    c.save();
    c.transform(1.018, 0, -0.008 * flapOsc, 0.965, 0, recess * 0.32);
    const fg = c.createLinearGradient(0, topY, 0, botY);
    if (inv) {
      fg.addColorStop(0, '#22242a');
      fg.addColorStop(0.5, '#343740');
      fg.addColorStop(1, '#464a55');
    } else {
      fg.addColorStop(0, '#d8d9db');
      fg.addColorStop(0.32, '#f0f0f0');
      fg.addColorStop(1, '#ffffff');
    }
    c.fillStyle = fg;
    c.fillText(ch, 0, 0);
    // Crisp bright lower cardstock rim
    c.lineWidth = Math.max(0.8, size * 0.006);
    c.strokeStyle = inv ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.95)';
    c.strokeText(ch, 0, 0);
    c.restore();

    c.restore();
  };

  if (isRuthGrid) {
    const size = Math.min(w * 0.25, h * 0.37);
    const colOff = Math.min(w * 0.16, size * 0.84);
    const rowOff = Math.min(h * 0.215, size * 0.62);
    const ch = joined.toUpperCase().split('');
    drawCardFlap(ch[0]!, w * 0.5 - colOff, h * 0.5 - rowOff, size);
    drawCardFlap(ch[1]!, w * 0.5 + colOff, h * 0.5 - rowOff, size);
    drawCardFlap(ch[2]!, w * 0.5 - colOff, h * 0.5 + rowOff, size);
    drawCardFlap(ch[3]!, w * 0.5 + colOff, h * 0.5 + rowOff, size);
  } else {
    const upper = lines.map(l => l.toUpperCase());
    const fontStr = (s: number) => `800 ${s}px ${fontFam}`;
    const fs = fitLinesToBox(c, upper, fontStr, w * 0.82, h * (bgVocal ? 0.60 : 0.72), 1.24, h * 0.34, 0.06);
    const lh = fs * 1.24;
    const startY = (h - lh * upper.length) * 0.5 + lh * 0.5;
    upper.forEach((line, li) => {
      const y = startY + li * lh;
      c.font = fontStr(fs);
      const chars = line.split('');
      const sp = fs * 0.08;
      const ws = chars.map(ch => ch === ' ' ? fs * 0.36 : c.measureText(ch).width);
      const tot = ws.reduce((a, b) => a + b, 0) + sp * Math.max(0, chars.length - 1);
      let cx = (w - tot) * 0.5;
      chars.forEach((ch, ci) => {
        if (ch !== ' ') drawCardFlap(ch, cx + ws[ci]! * 0.5, y, fs);
        cx += ws[ci]! + sp;
      });
    });
  }

  if (bgVocal) {
    c.save();
    c.font = `600 ${Math.max(12, h * 0.032)}px ${fontFam}`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = inv ? 'rgba(255,255,255,0.52)' : 'rgba(60,62,68,0.68)';
    c.fillText(bgVocal.toUpperCase(), w * 0.5, h * 0.9);
    c.restore();
  }
  applyGrain(c, texPlaster(), w, h, inv ? 0.2 : 0.34);

}

function renderMonolith(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  plate(c, 2, w, h, inv, inv ? '#1c1e24' : '#e2e2e0');

  const upper = lines.map(l => l.toUpperCase());
  const fontStr = (s: number) => `300 ${s}px ${fontFam}`;
  const fs = fitLinesToBox(c, upper, fontStr, w * 0.78, h * (bgVocal ? 0.58 : 0.66), 1.18, h * 0.31, 0.14);
  const lh = fs * 1.18;
  const startY = (h - lh * upper.length) * 0.5 + lh * 0.44;

  const ang = 0.88 + Math.sin(t * 0.4) * 0.16; // ~50° low afternoon sun
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const pulse = 1 + audio.beatPulse * 0.25 + audio.bass * 0.16;
  const wallLen = Math.max(20, fs * 0.24) * pulse;
  const mistLen = Math.max(70, fs * 1.45) * pulse;

  const strokeAll = (ox: number, oy: number, lw: number, style: string) => {
    c.font = fontStr(fs);
    if ('letterSpacing' in c) c.letterSpacing = `${0.14 * fs}px`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = lw; c.strokeStyle = style;
    upper.forEach((line, i) => c.strokeText(line, w * 0.5 + ox, startY + i * lh + oy));
    if ('letterSpacing' in c) c.letterSpacing = '0px';
  };

  // 1. Long misty atmospheric shadow cast far down-right
  c.save();
  const mistSteps = 34;
  for (let i = mistSteps; i >= 1; i--) {
    const f = i / mistSteps;
    const d = wallLen + f * mistLen;
    const a = (1 - f) * (1 - f) * (inv ? 0.08 : 0.056);
    strokeAll(dx * d, dy * d, Math.max(1.8, fs * 0.025), inv ? `rgba(5,6,10,${a})` : `rgba(70,74,93,${a})`);
  }
  c.restore();

  // 2. Razor-smooth solid slate-indigo standing walls (high step count = zero banding!)
  c.save();
  const wallSteps = Math.max(36, Math.ceil(wallLen * 1.8));
  for (let i = wallSteps; i >= 1; i--) {
    const f = i / wallSteps;
    const d = f * wallLen;
    const r = inv ? Math.round(140 - f * 82) : Math.round(70 + f * 26);
    const g = inv ? Math.round(148 - f * 82) : Math.round(74 + f * 28);
    const b = inv ? Math.round(172 - f * 78) : Math.round(93 + f * 30);
    strokeAll(dx * d, dy * d, Math.max(1.6, fs * 0.024), `rgba(${r},${g},${b},${inv ? 0.9 : 0.96 - f * 0.2})`);
  }
  c.restore();

  // 3. Crisp ultra-thin pure-white top cap hairline
  c.save();
  strokeAll(0, 0, Math.max(1.6, fs * 0.022), inv ? '#f8fafc' : '#ffffff');
  c.restore();

  if (bgVocal) {
    c.save();
    c.font = `300 ${Math.max(12, fs * 0.2)}px ${fontFam}`;
    if ('letterSpacing' in c) c.letterSpacing = `${0.06 * fs}px`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = inv ? 'rgba(220,224,238,0.55)' : 'rgba(70,74,93,0.72)';
    c.fillText(bgVocal.toUpperCase(), w * 0.5 + dx * 12, startY + lh * upper.length + fs * 0.12);
    c.restore();
  }
  applyGrain(c, texPlaster(), w, h, inv ? 0.22 : 0.42);

}

function renderBevel(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  plate(c, 3, w, h, inv, inv ? '#16171b' : '#f3f3f3');

  const fontStr = (s: number) => `400 ${s}px ${fontFam}`;
  const fs = fitLinesToBox(c, lines, fontStr, w * 0.78, h * (bgVocal ? 0.60 : 0.72), 1.15, h * 0.42, 0.01);
  const lh = fs * 1.15;
  const startY = (h - lh * lines.length) * 0.5 + lh * 0.52;

  const key = `bev2_${w}_${h}_${lines.join('|')}_${fontFam}`;
  let cached = matCache.get(key) as SdfEntry | undefined;
  if (!cached) {
    const sc = Math.min(0.8, 1100 / Math.max(1, w));
    const sw = Math.max(140, Math.round(w * sc));
    const sh = Math.max(90, Math.round(h * sc));
    const mc = surface(2, 2); mc.width = sw; mc.height = sh;
    const mg = mc.getContext('2d')!;
    mg.scale(sc, sc);
    mg.font = fontStr(fs);
    mg.textAlign = 'center'; mg.textBaseline = 'middle';
    mg.fillStyle = '#fff'; mg.strokeStyle = '#fff'; mg.lineJoin = 'round'; mg.lineWidth = Math.max(2, fs * 0.032);
    lines.forEach((line, i) => { mg.strokeText(line, w * 0.5, startY + i * lh); mg.fillText(line, w * 0.5, startY + i * lh); });
    const raw = mg.getImageData(0, 0, sw, sh);
    const maxD = Math.max(7, Math.round(fs * 0.08 * sc));
    const sdf = computeSDF(raw.data, sw, sh, maxD);
    const alpha = new Uint8Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) alpha[i] = raw.data[i * 4 + 3]!;
    if (matCache.size > 14) matCache.clear();
    cached = { sw, sh, sdf, alpha };
    matCache.set(key, cached);
  }

  // Silky feathered multi-pass floating drop shadow down-right
  [
    { blur: fs * 0.14, oy: fs * 0.095, a: inv ? 0.48 : 0.16 },
    { blur: fs * 0.06, oy: fs * 0.055, a: inv ? 0.62 : 0.24 }
  ].forEach(shd => {
    c.save();
    c.shadowColor = inv ? `rgba(0,0,0,${shd.a})` : `rgba(55,58,64,${shd.a})`;
    c.shadowBlur = Math.max(4, shd.blur);
    c.shadowOffsetX = fs * 0.018;
    c.shadowOffsetY = shd.oy + audio.beatPulse * 4;
    c.font = fontStr(fs); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = inv ? '#22242a' : '#f7f7f7';
    lines.forEach((line, i) => c.fillText(line, w * 0.5, startY + i * lh));
    c.restore();
  });

  // Quantized stepped-ridge chamfer normal shading matching reference!
  const { sw, sh, sdf, alpha } = cached;
  const outC = surface(2, 2); outC.width = sw; outC.height = sh;
  const og = outC.getContext('2d')!;
  const out = og.createImageData(sw, sh);
  const d = out.data;

  const lAng = t * 0.72;
  let lx = Math.cos(lAng) * 0.45 - 0.42;
  let ly = -0.68 + Math.sin(lAng * 0.6) * 0.16;
  let lz = 0.68;
  const ll = Math.hypot(lx, ly, lz);
  lx /= ll; ly /= ll; lz /= ll;

  for (let y = 1; y < sh - 1; y++) {
    const r = y * sw;
    for (let x = 1; x < sw - 1; x++) {
      const i = r + x;
      const a = alpha[i]!;
      if (a < 18) continue;
      // Crisp chiseled chamfer clamp + subtle micro-stepped contour ridges
      const cH = (idx: number) => {
        const v = clamp(sdf[idx]!, 0, 0.85);
        return v + Math.sin(v * 18) * 0.008;
      };
      const gx = (cH(i + 1) - cH(i - 1)) * 5.2;
      const gy = (cH(i + sw) - cH(i - sw)) * 5.2;
      let nx = -gx, ny = -gy, nz = 1.0;
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl; ny /= nl; nz /= nl;

      const diff = clamp(nx * lx + ny * ly + nz * lz, 0, 1);
      const hx = lx, hy = ly, hz = lz + 1;
      const spec = Math.pow(clamp((nx * hx + ny * hy + nz * hz) / Math.hypot(hx, hy, hz), 0, 1), 22);
      const ridge = Math.abs(sdf[i]! - 0.85) < 0.08 ? 20 : 0;

      const oi = i * 4;
      if (inv) {
        const v = clamp(Math.round(34 + diff * 150 + spec * 92 + ridge), 0, 255);
        d[oi] = v; d[oi+1] = v + 1; d[oi+2] = Math.min(255, v + 6); d[oi+3] = a;
      } else {
        const v = clamp(Math.round(142 + diff * 108 + spec * 48 + ridge * 0.6), 0, 255);
        d[oi] = v; d[oi+1] = v; d[oi+2] = Math.min(255, v + 2); d[oi+3] = a;
      }
    }
  }
  og.putImageData(out, 0, 0);
  c.drawImage(outC, 0, 0, w, h);

  if (bgVocal) {
    c.save();
    c.font = `500 ${Math.max(12, fs * 0.14)}px 'Inter', sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = inv ? 'rgba(255,255,255,0.48)' : 'rgba(110,115,122,0.72)';
    c.fillText(bgVocal, w * 0.5, startY + lh * lines.length - fs * 0.08);
    c.restore();
  }

}

function renderChalk(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  plate(c, 4, w, h, inv, inv ? '#f3efe8' : '#1e2331');

  const chalk = inv ? '#d91d8c' : '#f052c4';
  const fontStr = (s: number) => `700 ${s}px ${fontFam}`;
  const fs = fitLinesToBox(c, lines, fontStr, w * 0.66, h * (bgVocal ? 0.52 : 0.62), 0.96, h * 0.33, 0);
  const lh = fs * 0.96;
  const startY = (h - lh * lines.length) * 0.5 + lh * 0.5;
  const reveal = clamp(0.42 + Math.max(0, t - CUR.lineStart) * 1.15, 0, 1);

  const chC = surface(2, 2); chC.width = w; chC.height = h;
  const cg = chC.getContext('2d')!;
  cg.save();
  cg.translate(w * 0.5, h * 0.5);
  cg.rotate(-0.19);
  cg.translate(-w * 0.5, -h * 0.5);
  cg.beginPath();
  cg.rect(0, 0, w * (0.06 + 0.94 * reveal), h);
  cg.clip();

  const drawPastelStroke = (x1: number, y1: number, x2: number, y2: number, thick: number, arc: number) => {
    cg.strokeStyle = chalk; cg.lineCap = 'round';
    for (let pass = 0; pass < 4; pass++) {
      cg.beginPath();
      cg.lineWidth = thick * (pass === 0 ? 1.0 : 0.45);
      cg.globalAlpha = pass === 0 ? 0.92 : 0.42;
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const px = x1 + (x2 - x1) * u;
        const py = y1 + (y2 - y1) * u + Math.sin(u * Math.PI) * arc + (pass - 1.5) * thick * 0.22;
        if (i === 0) cg.moveTo(px, py); else cg.lineTo(px, py);
      }
      cg.stroke();
    }
    cg.globalAlpha = 1;
  };

  // Energetic sweeping cross-bar & bold underline swoosh matching reference!
  drawPastelStroke(w * 0.09, startY - fs * 0.08, w * 0.91, startY - fs * 0.2, Math.max(3, fs * 0.056), -fs * 0.04);
  const botY = startY + (lines.length - 1) * lh + fs * 0.47;
  drawPastelStroke(w * 0.25, botY + fs * 0.06, w * 0.85, botY - fs * 0.05, Math.max(4, fs * 0.082), -fs * 0.05);

  cg.font = fontStr(fs); cg.textAlign = 'center'; cg.textBaseline = 'middle';
  cg.fillStyle = chalk;
  lines.forEach((line, i) => {
    const lxOff = (i - (lines.length - 1) * 0.5) * fs * 0.2;
    cg.fillText(line, w * 0.5 + lxOff, startY + i * lh);
  });
  if (bgVocal) {
    cg.font = `700 ${Math.max(14, fs * 0.24)}px 'Caveat', cursive`;
    cg.fillStyle = inv ? 'rgba(30,35,49,0.78)' : 'rgba(255,255,255,0.82)';
    cg.fillText(bgVocal, w * 0.52, botY + fs * 0.34);
  }

  // Carve authentic high-frequency dry-chalk paper tooth right through pigment!
  cg.globalCompositeOperation = 'destination-in';
  const toothPat = cg.createPattern(texChalkTooth(), 'repeat');
  if (toothPat) { cg.fillStyle = toothPat; cg.fillRect(0, 0, w, h); }
  cg.restore();

  // Soft dusty pigment pressure pulse on kicks
  c.save();
  c.shadowColor = inv ? 'rgba(217,29,140,0.22)' : 'rgba(240,82,196,0.42)';
  c.shadowBlur = 10 + audio.beatPulse * 14;
  c.drawImage(chC, 0, 0);
  c.restore();
  c.globalAlpha = 0.88 + audio.beatPulse * 0.12;
  c.drawImage(chC, 0, 0);
  c.globalAlpha = 1;

}

function drawGlassRibbon(c: CanvasRenderingContext2D, w: number, h: number, t: number, isBack: boolean, inv: boolean): void {
  c.save();
  const wave = Math.sin(t * 1.1) * h * 0.022;
  const thick = h * 0.095;
  const pts: { x: number; y: number }[] = [];
  const segs = 56;
  const p0 = isBack ? { x: w * 0.25, y: h * 0.26 + wave } : { x: w * 0.20, y: h * 0.74 - wave };
  const p1 = isBack ? { x: w * 0.40, y: h * 0.08 + wave * 1.3 } : { x: w * 0.36, y: h * 0.94 - wave * 1.3 };
  const p2 = isBack ? { x: w * 0.62, y: h * 0.40 - wave * 0.8 } : { x: w * 0.64, y: h * 0.60 + wave * 0.8 };
  const p3 = isBack ? { x: w * 0.78, y: h * 0.22 + wave } : { x: w * 0.82, y: h * 0.78 - wave };
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, v = 1 - u;
    pts.push({
      x: v*v*v*p0.x + 3*v*v*u*p1.x + 3*v*u*u*p2.x + u*u*u*p3.x,
      y: v*v*v*p0.y + 3*v*v*u*p1.y + 3*v*u*u*p2.y + u*u*u*p3.y
    });
  }
  const trace = (oy = 0) => {
    c.beginPath();
    pts.forEach((p, i) => i === 0 ? c.moveTo(p.x, p.y + oy) : c.lineTo(p.x, p.y + oy));
  };

  c.lineCap = 'butt'; c.lineJoin = 'round';
  c.shadowColor = '#dc142c'; c.shadowBlur = 24;
  trace(0); c.strokeStyle = inv ? 'rgba(185,12,38,0.85)' : 'rgba(220,20,44,0.82)'; c.lineWidth = thick; c.stroke();
  c.shadowBlur = 0;

  // Translucent ruby glass core refraction
  const rg = c.createLinearGradient(w * 0.25, isBack ? h * 0.14 : h * 0.65, w * 0.75, isBack ? h * 0.36 : h * 0.88);
  rg.addColorStop(0, '#4e020d');
  rg.addColorStop(0.26, '#d81533');
  rg.addColorStop(0.5, '#ff4d6a');
  rg.addColorStop(0.76, '#b20a20');
  rg.addColorStop(1, '#3d020b');
  trace(0); c.strokeStyle = rg; c.lineWidth = thick * 0.8; c.stroke();

  // Sharp curved glass crest specular lines
  trace(-thick * 0.24); c.strokeStyle = 'rgba(255,220,226,0.78)'; c.lineWidth = Math.max(1.5, thick * 0.08); c.stroke();
  trace(thick * 0.24); c.strokeStyle = 'rgba(255,70,98,0.9)'; c.lineWidth = Math.max(1.5, thick * 0.09); c.stroke();
  c.restore();

}

function renderChrome(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  plate(c, 5, w, h, inv, inv ? '#ececef' : '#000000');

  drawGlassRibbon(c, w, h, t, true, inv);

  const fontStr = (s: number) => `400 ${s}px ${fontFam}`;
  const fs = fitLinesToBox(c, lines, fontStr, w * 0.78, h * (bgVocal ? 0.56 : 0.64), 1.08, h * 0.42, 0);
  const lh = fs * 1.08;
  const startY = (h - lh * lines.length) * 0.5 + lh * 0.54;

  const key = `chr2_${w}_${h}_${lines.join('|')}_${fontFam}`;
  let cached = matCache.get(key) as SdfEntry | undefined;
  if (!cached) {
    const sc = Math.min(0.8, 1100 / Math.max(1, w));
    const sw = Math.max(140, Math.round(w * sc));
    const sh = Math.max(90, Math.round(h * sc));
    const mc = surface(2, 2); mc.width = sw; mc.height = sh;
    const mg = mc.getContext('2d')!;
    mg.scale(sc, sc);
    mg.translate(w * 0.5, h * 0.5); mg.rotate(-0.09); mg.translate(-w * 0.5, -h * 0.5);
    mg.font = fontStr(fs); mg.textAlign = 'center'; mg.textBaseline = 'middle';
    mg.fillStyle = '#fff'; mg.strokeStyle = '#fff'; mg.lineJoin = 'round'; mg.lineWidth = Math.max(2, fs * 0.036);
    lines.forEach((line, i) => { mg.strokeText(line, w * 0.5, startY + i * lh); mg.fillText(line, w * 0.5, startY + i * lh); });
    const raw = mg.getImageData(0, 0, sw, sh);
    const maxD = Math.max(6, Math.round(fs * 0.055 * sc));
    const sdf = computeSDF(raw.data, sw, sh, maxD);
    const alpha = new Uint8Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) alpha[i] = raw.data[i * 4 + 3]!;
    if (matCache.size > 14) matCache.clear();
    cached = { sw, sh, sdf, alpha };
    matCache.set(key, cached);
  }

  const { sw, sh, sdf, alpha } = cached;
  const outC = surface(2, 2); outC.width = sw; outC.height = sh;
  const og = outC.getContext('2d')!;
  const out = og.createImageData(sw, sh);
  const d = out.data;

  const shift = Math.sin(t * 0.9) * 0.22 + audio.beatPulse * 0.14;
  for (let y = 1; y < sh - 1; y++) {
    const r = y * sw;
    for (let x = 1; x < sw - 1; x++) {
      const i = r + x;
      const a = alpha[i]!;
      if (a < 18) continue;
      const gx = (Math.max(0, sdf[i + 1]!) - Math.max(0, sdf[i - 1]!)) * 4.6;
      const gy = (Math.max(0, sdf[i + sw]!) - Math.max(0, sdf[i - sw]!)) * 4.6;
      let nx = -gx, ny = -gy, nz = 0.84;
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl; ny /= nl; nz /= nl;

      // Sharp horizon-band mirror chrome reflection + ruby lower bounce light!
      const ry = ny + shift;
      let rr, gg, bb;
      if (ry < -0.15) {
        const k = clamp((-ry - 0.15) * 2.5, 0, 1);
        rr = gg = bb = 200 + k * 55;
      } else if (ry < 0.08) {
        // Razor-sharp dark obsidian horizon reflection slicing middle!
        const k = (ry + 0.15) / 0.23;
        const v = 250 * (1 - smoothstep(0.15, 0.55, k)) + 16 * smoothstep(0.15, 0.55, k);
        rr = gg = bb = v;
      } else {
        // Vivid ruby-red ribbon bounce reflection on lower chrome!
        const k = clamp((ry - 0.08) * 2.0, 0, 1);
        rr = 85 + k * 160;
        gg = 70 * (1 - k * 0.78);
        bb = 78 * (1 - k * 0.72);
      }
      const rim = Math.pow(1 - nz, 2.2) * 210;
      const oi = i * 4;
      d[oi]   = clamp(Math.round(rr + rim), 0, 255);
      d[oi+1] = clamp(Math.round(gg + rim), 0, 255);
      d[oi+2] = clamp(Math.round(bb + rim), 0, 255);
      d[oi+3] = a;
    }
  }
  og.putImageData(out, 0, 0);
  c.drawImage(outC, 0, 0, w, h);

  drawGlassRibbon(c, w, h, t, false, inv);

  if (bgVocal) {
    c.save();
    c.font = `600 ${Math.max(12, fs * 0.14)}px 'Inter', sans-serif`;
    c.textAlign = 'center';
    c.fillStyle = inv ? 'rgba(180,16,38,0.82)' : 'rgba(255,145,165,0.88)';
    c.fillText(bgVocal.toUpperCase(), w * 0.5, h * 0.9);
    c.restore();
  }

}

function drawStar5(c: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, innerR: number, rot: number, fill: string, stroke: string, glow: string): void {
  c.save(); c.translate(cx, cy); c.rotate(rot);
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
  c.shadowColor = glow; c.shadowBlur = 16;
  c.fillStyle = fill; c.fill();
  c.shadowBlur = 0;
  c.lineWidth = Math.max(1.8, outerR * 0.085); c.strokeStyle = stroke; c.stroke();
  c.restore();

}

function drawSparkle4(c: CanvasRenderingContext2D, cx: number, cy: number, size: number, alpha: number): void {
  c.save(); c.translate(cx, cy); c.globalAlpha = alpha;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, size * 0.6);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.38, 'rgba(255,205,225,0.68)');
  g.addColorStop(1, 'rgba(255,159,192,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, size * 0.6, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#fff';
  for (let k = 0; k < 2; k++) {
    c.rotate(k * Math.PI * 0.5);
    c.beginPath();
    c.moveTo(0, -size);
    c.quadraticCurveTo(size * 0.055, -size * 0.055, size, 0);
    c.quadraticCurveTo(size * 0.055, size * 0.055, 0, size);
    c.quadraticCurveTo(-size * 0.055, size * 0.055, -size, 0);
    c.quadraticCurveTo(-size * 0.055, -size * 0.055, 0, -size);
    c.fill();
  }
  c.restore();

}

function encodeMatrixLine(str: string) {
  const up = (str || '').toUpperCase();
  const rows = Array.from({ length: 7 }, () => '');
  for (let i = 0; i < up.length; i++) {
    const g = MATRIX_FONT[up[i]!] ?? MATRIX_FONT[' ']!;
    for (let r = 0; r < 7; r++) rows[r] += g[r] + (i < up.length - 1 ? '0' : '');
  }
  return rows;
}

function renderY2KPink(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  plate(c, 6, w, h, inv, inv ? '#f2edf0' : '#292b28');

  const glow = inv ? 'rgba(235,90,150,0.45)' : 'rgba(255,159,192,0.7)';
  const stroke = inv ? '#e14a8e' : '#ff9fc0';
  const inner = inv ? '#f9a8cb' : '#ffdbe8';
  const pulse = 1 + audio.beatPulse * 0.14;

  // Continuous elliptical orbital ring swooshes wrapping around wordmark
  c.save(); c.translate(w * 0.5, h * 0.5);
  c.shadowColor = glow; c.shadowBlur = 16 * pulse;
  c.strokeStyle = stroke; c.lineWidth = Math.max(4.5, h * 0.02);
  c.beginPath(); c.ellipse(0, 0, w * 0.34, h * 0.31, -0.05, Math.PI * 1.13, Math.PI * 1.88); c.stroke();
  c.beginPath(); c.ellipse(0, 0, w * 0.34, h * 0.31, -0.05, Math.PI * 0.13, Math.PI * 0.88); c.stroke();
  c.shadowBlur = 0;
  c.strokeStyle = 'rgba(255,245,250,0.9)'; c.lineWidth = Math.max(1.5, h * 0.005);
  c.beginPath(); c.ellipse(0, 0, w * 0.34, h * 0.31, -0.05, Math.PI * 1.13, Math.PI * 1.88); c.stroke();
  c.beginPath(); c.ellipse(0, 0, w * 0.34, h * 0.31, -0.05, Math.PI * 0.13, Math.PI * 0.88); c.stroke();
  c.restore();

  const lower = lines.map(l => l.toLowerCase());
  const fontStr = (s: number) => `italic 900 ${s}px ${fontFam}`;
  const fs = fitLinesToBox(c, lower, fontStr, w * 0.72, h * (bgVocal ? 0.5 : 0.56), 0.92, h * 0.28, 0.02);
  const lh = fs * 0.92;
  const startY = (h - lh * lower.length) * 0.5 + lh * 0.5;

  c.save();
  c.font = fontStr(fs); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.shadowColor = glow; c.shadowBlur = 20 * pulse;
  lower.forEach((line, i) => {
    const ox = (i - (lower.length - 1) * 0.5) * w * 0.06;
    const y = startY + i * lh;
    // Double chrome-gel bevel border
    c.lineWidth = Math.max(5, fs * 0.09); c.strokeStyle = stroke; c.strokeText(line, w * 0.5 + ox, y);
    const bg = c.createLinearGradient(0, y - fs * 0.5, 0, y + fs * 0.5);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.28, inner); bg.addColorStop(0.68, '#f48fb1'); bg.addColorStop(1, '#ffd0e2');
    c.fillStyle = bg; c.fillText(line, w * 0.5 + ox, y);
  });
  c.shadowBlur = 0;
  c.lineWidth = Math.max(1.2, fs * 0.018); c.strokeStyle = 'rgba(255,255,255,0.92)';
  lower.forEach((line, i) => {
    const ox = (i - (lower.length - 1) * 0.5) * w * 0.06;
    c.strokeText(line, w * 0.5 + ox, startY + i * lh);
  });
  c.restore();

  const bob = Math.sin(t * 1.35) * h * 0.014;
  drawStar5(c, w * 0.80, h * 0.36 + bob, h * 0.095 * pulse, h * 0.042, 0.2 + Math.sin(t * 0.6) * 0.08, inner, '#fff', glow);
  drawStar5(c, w * 0.20, h * 0.62 - bob, h * 0.085 * pulse, h * 0.038, -0.24 - Math.sin(t * 0.5) * 0.08, inner, '#fff', glow);

  const tw1 = 0.58 + 0.42 * Math.sin(t * 3.1);
  const tw2 = 0.58 + 0.42 * Math.sin(t * 2.4 + 1.8);
  const tw3 = 0.58 + 0.42 * Math.sin(t * 3.7 + 3.4);
  drawSparkle4(c, w * 0.16, h * 0.28, h * 0.066 * tw1, tw1);
  drawSparkle4(c, w * 0.84, h * 0.46, h * 0.054 * tw2, tw2);
  drawSparkle4(c, w * 0.72, h * 0.73, h * 0.062 * tw3, tw3);
  drawSparkle4(c, w * 0.30, h * 0.51, h * 0.046 * tw1, tw1 * 0.9);
  drawSparkle4(c, w * 0.56, h * 0.35, h * 0.042 * tw2, tw2 * 0.85);

  if (bgVocal) {
    c.save();
    c.font = `italic 700 ${Math.max(12, h * 0.032)}px 'Inter', sans-serif`;
    c.textAlign = 'center';
    c.fillStyle = inv ? 'rgba(210,55,120,0.8)' : 'rgba(255,215,230,0.86)';
    c.fillText(bgVocal.toLowerCase(), w * 0.5, h * 0.89);
    c.restore();
  }
  applyGrain(c, texFilm(), w, h, inv ? 0.34 : 0.78, Math.floor(Math.sin(t * 7.3) * 18), Math.floor(Math.cos(t * 6.1) * 18));

}

const MATRIX_FONT: Record<string, string[]> = {
  'A':['01110','10001','10001','11111','10001','10001','10001'],'B':['11110','10001','10001','11110','10001','10001','11110'],
  'C':['01111','10000','10000','10000','10000','10000','01111'],'D':['11110','10001','10001','10001','10001','10001','11110'],
  'E':['11111','10000','10000','11110','10000','10000','11111'],'F':['11111','10000','10000','11110','10000','10000','10000'],
  'G':['01111','10000','10000','10111','10001','10001','01110'],'H':['10001','10001','10001','11111','10001','10001','10001'],
  'I':['11111','00100','00100','00100','00100','00100','11111'],'J':['00111','00010','00010','00010','10010','10010','01100'],
  'K':['10001','10010','10100','11000','10100','10010','10001'],'L':['10000','10000','10000','10000','10000','10000','11111'],
  'M':['10001','11011','10101','10101','10001','10001','10001'],'N':['10001','11001','10101','10011','10001','10001','10001'],
  'O':['01110','10001','10001','10001','10001','10001','01110'],'P':['11110','10001','10001','11110','10000','10000','10000'],
  'Q':['01110','10001','10001','10001','10101','10010','01101'],'R':['11110','10001','10001','11110','10100','10010','10001'],
  'S':['01111','10000','10000','01110','00001','00001','11110'],'T':['11111','00100','00100','00100','00100','00100','00100'],
  'U':['10001','10001','10001','10001','10001','10001','01110'],'V':['10001','10001','10001','10001','10001','01010','00100'],
  'W':['10001','10001','10001','10101','10101','11011','10001'],'X':['10001','10001','01010','00100','01010','10001','10001'],
  'Y':['10001','10001','01010','00100','00100','00100','00100'],'Z':['11111','00001','00010','00100','01000','10000','11111'],
  '0':['01110','10011','10101','10101','11001','10001','01110'],'1':['00100','01100','00100','00100','00100','00100','01110'],
  '2':['01110','10001','00001','00110','01000','10000','11111'],'3':['11110','00001','00001','01110','00001','00001','11110'],
  '4':['00010','00110','01010','10010','11111','00010','00010'],'5':['11111','10000','11110','00001','00001','10001','01110'],
  '6':['01110','10000','10000','11110','10001','10001','01110'],'7':['11111','00001','00010','00100','01000','01000','01000'],
  '8':['01110','10001','10001','01110','10001','10001','01110'],'9':['01110','10001','10001','01111','00001','00001','01110'],
  ' ':['000','000','000','000','000','000','000'],'!':['1','1','1','1','1','0','1'],'.':['0','0','0','0','0','0','1'],
  '-':['000','000','000','111','000','000','000'],'/':['00001','00010','00010','00100','01000','01000','10000'],
  '(':['01','10','10','10','10','10','01'],')':['10','01','01','01','01','01','10'],
  ':':['0','1','1','0','1','1','0'],'?':['01110','10001','00010','00100','00100','00000','00100']
};

function renderMatrix(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string): void {
  plate(c, 7, w, h, inv, inv ? '#e8e6e0' : '#0f0f11');

  const padX = w * 0.055, padY = h * 0.085;
  const cols = 45;
  const cell = Math.min((w - padX * 2) / cols, (h - padY * 2) / 23);
  const rows = Math.max(18, Math.floor((h - padY * 2) / cell));
  const ox = (w - cols * cell) * 0.5, oy = (h - rows * cell) * 0.5;
  const rDot = cell * 0.38;

  // Uniform recessed circular unlit LED grid bulbs
  c.fillStyle = inv ? '#d2cfc7' : '#27282c';
  for (let r = 0; r < rows; r++) {
    const cy = oy + (r + 0.5) * cell;
    for (let col = 0; col < cols; col++) {
      c.beginPath(); c.arc(ox + (col + 0.5) * cell, cy, rDot, 0, Math.PI * 2); c.fill();
    }
  }

  const drawDots = (bmp: string[], sRow: number, coreCol: string, rimCol: string, glowCol: string, scroll: boolean) => {
    const bw = bmp[0]!.length;
    const offC = scroll ? Math.floor(cols - ((t * 5.2) % (bw + cols))) : Math.floor((cols - bw) * 0.5);
    c.save();
    c.shadowColor = glowCol; c.shadowBlur = Math.max(5, cell * 0.42 * (1 + audio.beatPulse * 0.45));
    for (let r = 0; r < 7; r++) {
      const gr = sRow + r; if (gr < 0 || gr >= rows) continue;
      const cy = oy + (gr + 0.5) * cell;
      for (let b = 0; b < bw; b++) {
        if (bmp[r]![b] !== '1') continue;
        const gc = offC + b; if (gc < 0 || gc >= cols) continue;
        const cx = ox + (gc + 0.5) * cell;
        const wave = 0.88 + 0.12 * Math.sin(t * 4.5 - gc * 0.3);
        c.globalAlpha = Math.min(1, wave + audio.beatPulse * 0.18);
        c.fillStyle = rimCol;
        c.beginPath(); c.arc(cx, cy, rDot * 1.03, 0, Math.PI * 2); c.fill();
        c.fillStyle = coreCol;
        c.beginPath(); c.arc(cx, cy, rDot * 0.62, 0, Math.PI * 2); c.fill();
      }
    }
    c.restore();
  };

  const mBmp = encodeMatrixLine(lines.join(' '));
  const mainRow = bgVocal ? Math.floor((rows - 16) * 0.5) : Math.floor((rows - 7) * 0.5);
  drawDots(mBmp, mainRow, inv ? '#f59e0b' : '#fef08a', inv ? '#b45309' : '#facc15', inv ? 'rgba(180,83,9,0.32)' : 'rgba(250,204,21,0.78)', mBmp[0]!.length > cols - 2);
  if (bgVocal) {
    const bBmp = encodeMatrixLine(bgVocal);
    drawDots(bBmp, mainRow + 9, '#ffffff', inv ? '#334155' : '#e6e8ec', inv ? 'rgba(51,65,85,0.28)' : 'rgba(230,232,236,0.65)', bBmp[0]!.length > cols - 2);
  }

}

function drawCumulusClouds(c: CanvasRenderingContext2D, w: number, h: number, t: number, inv: boolean): void {
  const sky = c.createLinearGradient(0, 0, 0, h);
  if (inv) { sky.addColorStop(0, '#2a161e'); sky.addColorStop(1, '#1a0e14'); }
  else { sky.addColorStop(0, '#f3eceb'); sky.addColorStop(0.5, '#f6e4e6'); sky.addColorStop(1, '#ece2e1'); }
  c.fillStyle = sky; c.fillRect(0, 0, w, h);

  const drift = Math.sin(t * 0.24) * w * 0.02;
  const masses = [
    { x: 0.24, y: 0.48, r: 0.22 }, { x: 0.38, y: 0.32, r: 0.25 },
    { x: 0.56, y: 0.23, r: 0.28 }, { x: 0.74, y: 0.33, r: 0.26 },
    { x: 0.82, y: 0.50, r: 0.21 }, { x: 0.67, y: 0.63, r: 0.24 },
    { x: 0.48, y: 0.71, r: 0.27 }, { x: 0.31, y: 0.66, r: 0.20 },
    { x: 0.48, y: 0.47, r: 0.28 }, { x: 0.62, y: 0.44, r: 0.24 }
  ];
  masses.forEach((p, idx) => {
    const px = w * p.x + drift * (idx % 2 === 0 ? 1 : -0.65);
    const py = h * p.y + Math.sin(t * 0.32 + idx) * h * 0.011;
    const pr = Math.min(w, h) * p.r * 1.18;
    // Warm taupe-blush underside self-shadow
    const sh = c.createRadialGradient(px + pr * 0.14, py + pr * 0.26, pr * 0.1, px, py + pr * 0.08, pr);
    if (inv) { sh.addColorStop(0, 'rgba(65,30,44,0.65)'); sh.addColorStop(1, 'rgba(26,14,20,0)'); }
    else { sh.addColorStop(0, 'rgba(196,158,166,0.62)'); sh.addColorStop(1, 'rgba(235,212,216,0)'); }
    c.fillStyle = sh; c.beginPath(); c.arc(px, py + pr * 0.06, pr, 0, Math.PI * 2); c.fill();
    // Sunlit ivory-cream crown highlight
    const hi = c.createRadialGradient(px - pr * 0.25, py - pr * 0.28, pr * 0.04, px, py, pr * 0.94);
    if (inv) { hi.addColorStop(0, 'rgba(130,68,88,0.52)'); hi.addColorStop(0.55, 'rgba(78,38,52,0.28)'); hi.addColorStop(1, 'rgba(42,20,28,0)'); }
    else { hi.addColorStop(0, 'rgba(255,252,249,0.96)'); hi.addColorStop(0.45, 'rgba(246,216,220,0.72)'); hi.addColorStop(1, 'rgba(240,204,210,0)'); }
    c.fillStyle = hi; c.beginPath(); c.arc(px, py, pr * 0.95, 0, Math.PI * 2); c.fill();
  });

}

function renderGloss(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  if (!plate(c, 8, w, h, inv, inv ? '#2a161e' : '#f3eceb')) drawCumulusClouds(c, w, h, t, inv);

  const upper = lines.map(l => l.toUpperCase());
  const fontStr = (s: number) => `900 ${s}px ${fontFam}`;
  const fs = fitLinesToBox(c, upper, fontStr, w * 0.78, h * (bgVocal ? 0.56 : 0.64), 1.05, h * 0.36, 0.04);
  const lh = fs * 1.05;
  const startY = (h - lh * upper.length) * 0.5 + lh * 0.48;

  const key = `gls2_${w}_${h}_${upper.join('|')}_${fontFam}`;
  let cached = matCache.get(key) as GlossEntry | undefined;
  if (!cached) {
    const sc = Math.min(0.78, 1100 / Math.max(1, w));
    const sw = Math.max(140, Math.round(w * sc));
    const sh = Math.max(90, Math.round(h * sc));
    const mc = surface(2, 2); mc.width = sw; mc.height = sh;
    const mg = mc.getContext('2d')!;
    mg.scale(sc, sc);
    mg.translate(w * 0.5, h * 0.5); mg.rotate(-0.12); mg.translate(-w * 0.5, -h * 0.5);
    mg.font = fontStr(fs); mg.textAlign = 'center'; mg.textBaseline = 'middle';
    mg.lineJoin = 'round'; mg.lineWidth = fs * 0.088; mg.strokeStyle = '#fff'; mg.fillStyle = '#fff';
    upper.forEach((line, i) => { mg.strokeText(line, w * 0.5, startY + i * lh); mg.fillText(line, w * 0.5, startY + i * lh); });
    const raw = mg.getImageData(0, 0, sw, sh);
    const maxD = Math.max(8, Math.round(fs * 0.145 * sc));
    const sdf = computeSDF(raw.data, sw, sh, maxD);
    const alpha = new Uint8Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) alpha[i] = raw.data[i * 4 + 3]!;

    const bubbles = [], drips = [];
    let seed = 20261;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let k = 0; k < 260 && bubbles.length < 36; k++) {
      const bx = Math.floor(rnd() * sw), by = Math.floor(rnd() * sh);
      if (sdf[by * sw + bx]! > 0.24) bubbles.push({ x: bx / sc, y: by / sc, r: 1.4 + rnd() * (fs * 0.022) });
    }
    for (let col = 0; col < 5; col++) {
      const tx = Math.floor(sw * (0.24 + col * 0.13));
      for (let y = sh - 2; y > sh * 0.2; y--) {
        if (alpha[y * sw + tx]! > 180) {
          drips.push({ x: tx / sc, y: y / sc, len: (0.26 + (col % 3) * 0.17) * fs, r: fs * (0.04 + (col === 1 ? 0.02 : 0)), phase: col * 1.4 });
          break;
        }
      }
    }
    if (matCache.size > 14) matCache.clear();
    cached = { sw, sh, sdf, alpha, bubbles, drips };
    matCache.set(key, cached);
  }

  const { sw, sh, sdf, alpha, bubbles, drips } = cached;
  const outC = surface(2, 2); outC.width = sw; outC.height = sh;
  const og = outC.getContext('2d')!;
  const out = og.createImageData(sw, sh);
  const d = out.data;

  // Beer-Lambert translucent pink glass Fresnel shader + crisp white specular streaks!
  const plump = 1 + Math.sin(t * 1.1) * 0.08 + audio.beatPulse * 0.15;
  const sheen = Math.sin(t * 0.85) * 0.18;
  for (let y = 1; y < sh - 1; y++) {
    const r = y * sw;
    for (let x = 1; x < sw - 1; x++) {
      const i = r + x;
      const a = alpha[i]!; if (a < 18) continue;
      const dome = (idx: number) => { const v = clamp(sdf[idx]!, 0, 1); return Math.sqrt(Math.max(0, 1 - (1 - v) * (1 - v))); };
      const h0 = dome(i);
      const gx = (dome(i + 1) - dome(i - 1)) * 4.2 * plump;
      const gy = (dome(i + sw) - dome(i - sw)) * 4.2 * plump;
      let nx = -gx, ny = -gy, nz = 0.72;
      const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;

      const fresnel = Math.pow(1 - nz, 2.3);
      const spec1 = Math.pow(clamp(nx * (-0.36 + sheen) + ny * -0.70 + nz * 0.62, 0, 1), 36);
      const spec2 = Math.pow(clamp(nx * 0.44 + ny * 0.56 + nz * 0.70, 0, 1), 22) * 0.42;
      const outA = Math.min(246, Math.round(a * (0.44 + fresnel * 0.54 + spec1 * 0.75)));

      const oi = i * 4;
      d[oi]   = clamp(Math.round(236 + (1 - h0) * 14 - fresnel * 26 + (spec1 + spec2) * 255), 0, 255);
      d[oi+1] = clamp(Math.round(108 + h0 * 44 - fresnel * 54 + (spec1 + spec2) * 255), 0, 255);
      d[oi+2] = clamp(Math.round(138 + h0 * 32 - fresnel * 46 + (spec1 + spec2) * 255), 0, 255);
      d[oi+3] = outA;
    }
  }
  og.putImageData(out, 0, 0);

  // Plump hanging translucent pink gloss teardrops
  drips.forEach(dr => {
    const stretch = dr.len * (0.86 + 0.18 * Math.sin(t * 0.9 + dr.phase) + audio.beatPulse * 0.1);
    c.save();
    c.beginPath();
    c.moveTo(dr.x - dr.r * 0.52, dr.y - 4);
    c.quadraticCurveTo(dr.x - dr.r * 0.24, dr.y + stretch * 0.56, dr.x - dr.r, dr.y + stretch);
    c.arc(dr.x, dr.y + stretch, dr.r, Math.PI, 0, true);
    c.quadraticCurveTo(dr.x + dr.r * 0.24, dr.y + stretch * 0.56, dr.x + dr.r * 0.52, dr.y - 4);
    c.closePath();
    const dg = c.createRadialGradient(dr.x - dr.r * 0.3, dr.y + stretch - dr.r * 0.3, dr.r * 0.08, dr.x, dr.y + stretch, dr.r * 1.4);
    dg.addColorStop(0, 'rgba(255,255,255,0.95)');
    dg.addColorStop(0.28, 'rgba(244,126,158,0.58)');
    dg.addColorStop(0.76, 'rgba(218,74,114,0.84)');
    dg.addColorStop(1, 'rgba(182,42,84,0.68)');
    c.fillStyle = dg; c.fill();
    c.strokeStyle = 'rgba(255,235,242,0.82)'; c.lineWidth = 1.1; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.98)';
    c.beginPath(); c.ellipse(dr.x - dr.r * 0.32, dr.y + stretch + dr.r * 0.04, dr.r * 0.15, dr.r * 0.34, -0.28, 0, Math.PI * 2); c.fill();
    c.restore();
  });

  c.save();
  c.shadowColor = 'rgba(205,68,108,0.28)'; c.shadowBlur = 18; c.shadowOffsetY = 10;
  c.drawImage(outC, 0, 0, w, h);
  c.restore();

  // Trapped micro air-bubbles inside the thick letter glass
  c.save();
  bubbles.forEach(b => {
    c.strokeStyle = 'rgba(255,255,255,0.72)'; c.lineWidth = 0.9;
    c.fillStyle = 'rgba(255,235,242,0.22)';
    c.beginPath(); c.arc(b.x, b.y, b.r, 0, Math.PI * 2); c.fill(); c.stroke();
  });
  c.restore();

  if (bgVocal) {
    c.save();
    c.font = `700 ${Math.max(12, h * 0.032)}px 'Inter', sans-serif`;
    c.textAlign = 'center';
    c.fillStyle = inv ? 'rgba(255,205,220,0.85)' : 'rgba(186,66,102,0.78)';
    c.fillText(bgVocal.toUpperCase(), w * 0.5, h * 0.91);
    c.restore();
  }

}

const rollTexCache: { canvas: HTMLCanvasElement | null; key: string } = { canvas: null, key: '' };

interface RollCue { text: string; bg?: string }

function buildRollRibbonTexture(lines: string[], bgVocal: string, inv: boolean, fontFam: string, lrcList: RollCue[]): HTMLCanvasElement {
  const TW = 560, TH = 900;
  const ink = inv ? '#111111' : '#ff7e18';
  const paper = inv ? '#ff8826' : '#141312';
  const inkDim = inv ? 'rgba(17,17,17,0.72)' : 'rgba(255,126,24,0.82)';

  const c = surface(2, 2); c.width = TW; c.height = TH;
  const g = c.getContext('2d')!;
  g.fillStyle = paper; g.fillRect(0, 0, TW, TH);

  const up = (lines && lines.length ? lines : ['WASH', 'YOUR', 'HANDS']).map(x => x.toUpperCase());
  const heroFont = (sz: number) => `700 ${sz}px ${fontFam}`;
  const heroFs = fitLinesToBox(g, up, heroFont, TW * 0.64, TH * 0.31, 0.88, 128, 0.01);
  const heroLh = heroFs * 0.88;
  const heroStartY = TH * 0.40;

  g.save();
  g.fillStyle = ink;
  g.font = heroFont(heroFs);
  g.textAlign = 'left'; g.textBaseline = 'top';
  up.forEach((line, i) => g.fillText(line, 34, heroStartY + i * heroLh));
  g.restore();

  // Right-margin stacked BG Vocal block + hazard diagonal stripe badge
  const bgWords = (bgVocal || 'STOP THE SPREAD').toUpperCase().split(/\s+/).slice(0, 4);
  g.save();
  g.fillStyle = ink;
  g.fillRect(TW - 92, heroStartY - 8, 18, 3);
  g.font = `700 26px ${fontFam}`;
  g.textAlign = 'center'; g.textBaseline = 'top';
  bgWords.forEach((wd, i) => g.fillText(wd, TW - 82, heroStartY + 8 + i * 25));
  g.fillRect(TW - 92, heroStartY + 12 + bgWords.length * 25, 18, 3);

  const bx = TW - 118, by = heroStartY + heroFs * Math.max(1.8, up.length * 0.86) - 24, bw = 72, bh = 86;
  g.save(); g.beginPath(); g.rect(bx, by, bw, bh); g.clip();
  g.fillStyle = ink;
  for (let sx = -bh; sx < bw + bh; sx += 22) {
    g.beginPath(); g.moveTo(bx+sx, by+bh); g.lineTo(bx+sx+11, by+bh); g.lineTo(bx+sx+bh+11, by); g.lineTo(bx+sx+bh, by); g.closePath(); g.fill();
  }
  g.restore();
  g.strokeStyle = inkDim; g.lineWidth = 1.6;
  for (let k = 0; k < 3; k++) g.strokeRect(bx + 14 + k * 14, by + bh + 16, 9, 9);
  g.restore();

  const cues: { t: string; sub: string }[] = (lrcList && lrcList.length >= 3)
    ? lrcList.slice(0, 6).map((x, idx) => ({ t: `0${idx+1} · ${(x.text || '').replace(/\s*\/\s*/g, ' ').toUpperCase()}`, sub: x.bg ? x.bg.toUpperCase() : 'SYNCED LYRIC CUE · LIVE SCROLL' }))
    : [
        { t: 'STEP 01 · KEEP IT FLOWING', sub: 'Unrolling matte-black editorial lyric ribbon in real-time 3D perspective.' },
        { t: 'STEP 02 · FEEL THE PULSE', sub: 'Continuous top drum lighting sweeps cleanly with every bass hit.' },
        { t: 'STEP 03 · STAY ON BEAT', sub: 'Upload any track to auto-sync LRCLIB lines across the cylinder.' },
        { t: 'STEP 04 · TURN IT LOUD', sub: 'Signal-orange end-cap rotates smoothly with scrolling lyrics.' }
      ];
  const drawCue = (y: number, cue: { t: string; sub: string }): void => {
    g.fillStyle = ink; g.font = `700 18px 'Inter', sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText(cue.t.slice(0, 34), 34, y, TW - 68);
    g.fillStyle = inkDim; g.font = `400 12.5px 'Inter', sans-serif`;
    g.fillText(cue.sub.slice(0, 56), 34, y + 24, TW - 68);
    g.fillStyle = inv ? 'rgba(0,0,0,0.16)' : 'rgba(255,126,24,0.16)';
    g.fillRect(34, y + 48, TW - 68, 1);
  };
  drawCue(48, cues[0]!); drawCue(130, cues[1 % cues.length]!);
  drawCue(212, cues[2 % cues.length]!); drawCue(294, cues[3 % cues.length]!);
  drawCue(TH - 165, cues[0]!); drawCue(TH - 84, cues[1 % cues.length]!);
  return c;

}

function renderRoll(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  const bgHex = inv ? '#f4ede4' : '#171614';
  const ink = inv ? '#111111' : '#ff7e18';
  const paperDark = inv ? '#cc6612' : '#0b0a0a';
  plate(c, 9, w, h, inv, bgHex);

  const pad = Math.max(8, Math.round(h * 0.028));
  c.save();
  c.strokeStyle = inv ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.14)';
  c.lineWidth = 1;
  c.strokeRect(pad + 0.5, pad + 0.5, w - pad * 2 - 1, h - pad * 2 - 1);
  c.fillStyle = inv ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.52)';
  c.font = `600 ${Math.max(8, Math.round(h * 0.018))}px 'JetBrains Mono', monospace`;
  c.textBaseline = 'bottom'; c.textAlign = 'left';
  c.fillText('SCULPT 13 // SIGNAL SCROLL', pad + 8, pad + 14);
  c.textAlign = 'right';
  c.fillText('LIVE 3D ROLL', w - pad - 8, pad + 14);
  c.restore();

  const beat = audio.beatPulse;
  const R = Math.min(h * 0.30, w * 0.19) * (1 + beat * 0.018);
  const rx = R * 0.50, ry = R;
  const capCx = w * 0.225, capCy = h * 0.34;
  const sheetW = Math.min(w * 0.54, h * 0.98);
  const sheetLeft = capCx + rx * 0.94;
  const topY = capCy - ry;
  const scrollPhase = (t * 0.11) % 1;

  const rKey = `${lines.join('|')}_${bgVocal}_${inv}_${fontFam}_${CUR.cues.length}`;
  if (rollTexCache.key !== rKey || !rollTexCache.canvas) {
    rollTexCache.key = rKey;
    rollTexCache.canvas = buildRollRibbonTexture(lines, bgVocal, inv, fontFam, CUR.cues);
  }
  const tex = rollTexCache.canvas, TW = tex.width, TH = tex.height;

  if (CUR.layers.shadow) {
    c.save();
    const sg = c.createRadialGradient(sheetLeft + sheetW * 0.5, capCy + ry * 0.9, R * 0.3, sheetLeft + sheetW * 0.5, capCy + ry * 0.8, R * 2.2);
    sg.addColorStop(0, inv ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.62)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg; c.fillRect(0, 0, w, h);
    c.restore();
  }

  if (CUR.layers.hero || CUR.layers.shadow) {
    const hangTop = capCy, hangH = Math.max(40, (h - pad) - hangTop);
    const texScrollY = scrollPhase * TH;
    const drawSlice = (sy: number, sh: number, dx: number, dy: number, dw: number, dh: number, shade: number) => {
      const yW = ((sy % TH) + TH) % TH;
      if (yW + sh <= TH) c.drawImage(tex, 0, yW, TW, sh, dx, dy, dw, dh);
      else {
        const p1 = TH - yW, r1 = p1 / sh;
        c.drawImage(tex, 0, yW, TW, p1, dx, dy, dw, dh * r1);
        c.drawImage(tex, 0, 0, TW, sh - p1, dx, dy + dh * r1, dw, dh * (1 - r1));
      }
      if (shade > 0.01) { c.fillStyle = `rgba(0,0,0,${shade})`; c.fillRect(dx, dy, dw, dh + 0.6); }
    };

    const slantRightY = ry * 0.14, colsFlat = 18;
    for (let k = 0; k < colsFlat; k++) {
      const u0 = k / colsFlat, u1 = (k + 1) / colsFlat;
      const sx = u0 * TW, sw = (u1 - u0) * TW;
      const dx = sheetLeft + u0 * sheetW, dw = (u1 - u0) * sheetW + 0.8;
      const dy = hangTop + u0 * slantRightY, sh = hangH - u0 * slantRightY;
      const texY = texScrollY + TH * 0.25, yW = ((texY % TH) + TH) % TH;
      if (yW + TH * 0.56 <= TH) c.drawImage(tex, sx, yW, sw, TH * 0.56, dx, dy, dw, sh);
      else {
        const p1 = TH - yW, r1 = p1 / (TH * 0.56);
        c.drawImage(tex, sx, yW, sw, p1, dx, dy, dw, sh * r1);
        c.drawImage(tex, sx, 0, sw, TH * 0.56 - p1, dx, dy + sh * r1, dw, sh * (1 - r1));
      }
      c.fillStyle = `rgba(0,0,0,${0.04 + u0 * 0.22})`; c.fillRect(dx, dy, dw, sh);
    }

    const strips = 36, arcTexLen = TH * 0.36;
    for (let st = 0; st < strips; st++) {
      const v0 = st / strips, v1 = (st + 1) / strips;
      const a0 = -Math.PI * 0.88 + v0 * Math.PI * 0.88;
      const a1 = -Math.PI * 0.88 + v1 * Math.PI * 0.88;
      const y0 = capCy + Math.sin(a0) * ry, y1 = capCy + Math.sin(a1) * ry;
      const xOff0 = Math.cos(a0) * rx * 0.32, xOff1 = Math.cos(a1) * rx * 0.32;
      const stripH = Math.max(0.8, y1 - y0);
      const shade = Math.pow(1 - Math.max(0, Math.cos(a0 * 0.5 + 0.55)), 1.6) * 0.58 + (v0 < 0.22 ? (0.22 - v0) * 1.4 : 0);
      if (y1 >= y0) {
        drawSlice(texScrollY + TH * 0.25 - arcTexLen * (1 - v0), Math.max(2, arcTexLen / strips), sheetLeft + xOff0 * 0.15, y0, sheetW - xOff0 * 0.08 + xOff1 * 0.04, stripH + 0.8, Math.min(0.76, Math.max(0, shade)));
      }
    }
  }

  if (CUR.layers.hero) {
    c.save(); c.translate(capCx, capCy);
    c.fillStyle = paperDark; c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); c.fill();
    c.save();
    c.shadowColor = inv ? 'rgba(0,0,0,0.22)' : `rgba(255,126,24,${0.25 + beat * 0.28})`;
    c.shadowBlur = 16 + beat * 12; c.fillStyle = ink;
    c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    c.ellipse(0, 0, rx * 0.44, ry * 0.44, 0, 0, Math.PI * 2, true); c.fill('evenodd');
    c.restore();

    const ringMsg = `${lines.join(' ').toUpperCase()}  •  ${(bgVocal || 'SCULPT 13').toUpperCase()}  •  `;
    const rMid = (rx + rx * 0.44) * 0.5, rMidY = (ry + ry * 0.44) * 0.5;
    const ringRot = scrollPhase * Math.PI * 2;
    c.fillStyle = inv ? '#ffffff' : '#121110';
    c.font = `700 ${Math.max(9, Math.round(ry * 0.145))}px ${fontFam}`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const chars = ringMsg.split('');
    for (let i = 0; i < chars.length; i++) {
      const ang = (i / chars.length) * Math.PI * 2 + ringRot;
      c.save(); c.translate(Math.cos(ang) * rMid, Math.sin(ang) * rMidY);
      c.rotate(Math.atan2(Math.cos(ang) * rMidY, -Math.sin(ang) * rMid));
      c.fillText(chars[i]!, 0, 0); c.restore();
    }
    c.save(); c.beginPath(); c.ellipse(0, 0, rx * 0.43, ry * 0.43, 0, 0, Math.PI * 2); c.clip();
    c.fillStyle = inv ? 'rgba(255,255,255,0.22)' : 'rgba(255,126,24,0.34)';
    c.font = `700 ${Math.max(10, Math.round(ry * 0.2))}px ${fontFam}`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.scale(-0.85, 0.85);
    c.fillText((lines[0] || 'ROLL').toUpperCase().slice(0, 6), 0, -ry * 0.12 + Math.sin(ringRot) * ry * 0.15);
    c.restore();
    c.restore();
  }

  if (CUR.layers.fg) {
    c.save();
    const crest = c.createLinearGradient(sheetLeft, topY, sheetLeft, capCy + ry * 0.15);
    crest.addColorStop(0, 'rgba(255,225,195,0.0)');
    crest.addColorStop(0.45, `rgba(255,205,165,${0.09 + beat * 0.08})`);
    crest.addColorStop(1, 'rgba(255,200,150,0.0)');
    c.fillStyle = crest; c.fillRect(sheetLeft, topY, sheetW, ry * 1.1);
    c.restore();
  }

}

function renderTunnel(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  const beat = audio.beatPulse;
  const isShort = lines.length === 1 && lines[0]!.length <= 3;

  // Base plate
  if (CUR.layers.base) {
    {
      c.fillStyle = inv ? '#f6efe4' : '#000000';
      c.fillRect(0, 0, w, h);
      // Subtle radial warmth deep behind the glyph
      const bgG = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
      bgG.addColorStop(0, inv ? 'rgba(255,140,40,0.12)' : `rgba(255,95,12,${0.08 + beat * 0.06})`);
      bgG.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = bgG;
      c.fillRect(0, 0, w, h);
    }
  }

  const displayLines = (lines && lines.length ? lines : ['18']).map(l => l.toUpperCase());
  const maxW = w * 0.86;
  const maxH = h * (bgVocal ? 0.68 : 0.78);
  const fontStrFn = (sz: number) => `900 ${sz}px ${fontFam}`;
  const letterSp = isShort ? 0.02 : 0.04;
  const fontSize = fitLinesToBox(c, displayLines, fontStrFn, maxW, maxH, 1.02, Math.min(h * 0.78, w * 0.44), letterSp);

  c.font = fontStrFn(fontSize);
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';

  const lh = fontSize * 1.02;
  const totalH = lh * displayLines.length;
  const startY = h * (bgVocal ? 0.46 : 0.5) - totalH * 0.5 + fontSize * 0.76;

  // Collect per-glyph boxes with exact visual centroids
  const glyphs = [];
  for (let li = 0; li < displayLines.length; li++) {
    const line = displayLines[li]!;
    const spPx = letterSp * fontSize;
    // Measure total line width
    let lw = 0;
    const widths = [];
    for (let ci = 0; ci < line.length; ci++) {
      const ch = line[ci]!;
      const cw = c.measureText(ch).width;
      widths.push(cw);
      lw += cw + (ci < line.length - 1 ? spPx : 0);
    }
    let curX = (w - lw) * 0.5;
    const baseY = startY + li * lh;
    for (let ci = 0; ci < line.length; ci++) {
      const ch = line[ci]!;
      const cw = widths[ci]!;
      if (ch !== ' ') {
        const m = c.measureText(ch);
        const asc = m.actualBoundingBoxAscent || fontSize * 0.72;
        const desc = m.actualBoundingBoxDescent || fontSize * 0.06;
        const leftB = m.actualBoundingBoxLeft !== undefined ? m.actualBoundingBoxLeft : 0;
        const rightB = m.actualBoundingBoxRight !== undefined ? m.actualBoundingBoxRight : cw;
        const cx = curX + (rightB - leftB) * 0.5;
        const cy = baseY - (asc - desc) * 0.5;
        glyphs.push({ ch, x: curX, y: baseY, cx, cy, asc, desc, cw });
      }
      curX += cw + spPx;
    }
  }

  // Layer 2: Soft backlit amber halation bloom behind outermost glyphs
  if (CUR.layers.shadow && glyphs.length) {
    c.save();
    c.globalCompositeOperation = inv ? 'multiply' : 'screen';
    c.font = fontStrFn(fontSize);
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    c.shadowColor = `rgba(255, 168, 56, ${0.72 + beat * 0.25})`;
    c.shadowBlur = Math.max(18, fontSize * (0.19 + beat * 0.05));
    c.fillStyle = inv ? 'rgba(255, 120, 20, 0.35)' : 'rgba(255, 195, 90, 0.65)';
    for (const g of glyphs) {
      c.fillText(g.ch, g.x, g.y);
    }
    c.restore();
  }

  // Layer 3: Concentric stepped glow-tunnel shells per glyph
  if (CUR.layers.hero && glyphs.length) {
    const steps = 10;
    const phase = (t * 0.75) % 1;
    const pulse = 1 + beat * 0.045;

    for (const g of glyphs) {
      for (let sIdx = 0; sIdx < steps; sIdx++) {
        const frac = sIdx / (steps - 1); // 0 = outer, 1 = inner
        const ripple = Math.sin((frac * Math.PI * 2.2) - phase * Math.PI * 2) * 0.5 + 0.5;
        const scale = (1.0 - frac * 0.80) * (1 + Math.sin(t * 1.4 + sIdx * 0.45) * 0.012) * (sIdx === 0 ? pulse : 1 + beat * 0.025 * (1 - frac));
        if (scale <= 0.08) continue;

        c.save();
        c.translate(g.cx, g.cy);
        c.scale(scale, scale);
        c.translate(-g.cx, -g.cy);
        c.font = fontStrFn(fontSize);
        c.textBaseline = 'alphabetic';
        c.textAlign = 'left';

        // Deep burnt-espresso step shadow underneath each inner shell
        if (sIdx > 0) {
          c.shadowColor = inv ? 'rgba(70, 20, 0, 0.75)' : 'rgba(38, 6, 2, 0.94)';
          c.shadowBlur = Math.max(8, fontSize * (0.065 + (1 - frac) * 0.03));
          c.shadowOffsetX = 0;
          c.shadowOffsetY = Math.max(2, fontSize * 0.018);
        } else {
          c.shadowColor = 'rgba(255, 224, 140, 0.55)';
          c.shadowBlur = Math.max(8, fontSize * 0.06);
        }

        // Backlit amber/tangerine/espresso radial gradient per step
        const rOuter = Math.max(g.cw, g.asc + g.desc) * 0.72;
        const grad = c.createRadialGradient(g.cx, g.cy - g.asc * 0.1, rOuter * 0.12, g.cx, g.cy, rOuter);
        const rimBoost = 0.85 + ripple * 0.15;
        if (inv) {
          grad.addColorStop(0, `rgb(${Math.round(62 + 25 * frac)}, 16, 4)`);
          grad.addColorStop(0.58, '#c84a0c');
          grad.addColorStop(0.88, '#ff9836');
          grad.addColorStop(1, '#ffe5a3');
        } else if (sIdx === 0) {
          // Bright cream-yellow outer rim transitioning into vibrant tangerine
          grad.addColorStop(0, '#5a1604');
          grad.addColorStop(0.52, '#d84f0d');
          grad.addColorStop(0.84, '#ff9b38');
          grad.addColorStop(1, '#fff6c4');
        } else if (sIdx === steps - 1) {
          // Crisp bright glowing core glyph at the center of the tunnel
          grad.addColorStop(0, '#fff7c8');
          grad.addColorStop(0.65, '#ffbe55');
          grad.addColorStop(1, '#ff7e1c');
        } else {
          const innerR = Math.round((46 + 44 * frac + 20 * ripple) * rimBoost);
          const innerG = Math.round((8 + 18 * frac + 10 * ripple) * rimBoost);
          grad.addColorStop(0, `rgb(${Math.min(255, innerR)}, ${Math.min(255, innerG)}, 3)`);
          grad.addColorStop(0.50, '#df520e');
          grad.addColorStop(0.82, '#ff8e2b');
          grad.addColorStop(1, '#ffeba3');
        }

        c.fillStyle = grad;
        c.fillText(g.ch, g.x, g.y);

        // Crisp thin warm-cream rim highlight on outer edges of each step
        c.shadowColor = 'transparent';
        c.lineWidth = Math.max(0.8, fontSize * (0.011 / Math.max(0.45, scale)));
        c.strokeStyle = sIdx === 0
          ? `rgba(255, 248, 200, ${0.88 + beat * 0.12})`
          : `rgba(255, 228, 150, ${0.28 + 0.28 * ripple + beat * 0.15})`;
        c.strokeText(g.ch, g.x, g.y);
        c.restore();
      }
    }
  }

  // Layer 4: Soft outer warm specular halation glaze
  if (CUR.layers.fg && glyphs.length) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.22 + beat * 0.16;
    c.font = fontStrFn(fontSize);
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    c.fillStyle = '#ffd991';
    c.filter = `blur(${Math.max(4, Math.round(fontSize * 0.045))}px)`;
    for (const g of glyphs) {
      c.fillText(g.ch, g.x, g.y);
    }
    c.restore();
  }

  // Optional BG Vocal whisper below
  if (bgVocal) {
    c.save();
    c.font = `600 ${Math.max(11, Math.round(h * 0.032))}px 'JetBrains Mono', monospace`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = inv ? 'rgba(130, 45, 8, 0.78)' : `rgba(255, 212, 130, ${0.68 + beat * 0.25})`;
    c.fillText(bgVocal.toUpperCase(), w * 0.5, h * 0.90);
    c.restore();
  }

}

function renderCRT(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  const beat = audio.beatPulse;
  const flicker = 0.96 + 0.04 * Math.sin(t * 43.0) * Math.sin(t * 17.3);
  const jitterY = beat > 0.65 ? Math.sin(t * 95.0) * (beat - 0.65) * 4.5 : 0;

  // Layer 1: Pitch-black CRT bezel
  if (CUR.layers.base) {
    {
      c.fillStyle = inv ? '#f2ece9' : '#000000';
      c.fillRect(0, 0, w, h);
    }
  }

  // Pillow-curved CRT screen geometry
  const sw = w * 0.74;
  const sh = h * 0.76;
  const cx = w * 0.5;
  const cy = h * 0.5 + jitterY * 0.4;
  const x0 = cx - sw * 0.5, x1 = cx + sw * 0.5;
  const y0 = cy - sh * 0.5, y1 = cy + sh * 0.5;
  const bulgeX = sw * 0.036;
  const bulgeY = sh * 0.042;
  const r = Math.min(sw, sh) * 0.055;

  function traceCRTPath(ctx: CanvasRenderingContext2D, pad = 0) {
    const lx = x0 - pad, rx = x1 + pad, ty = y0 - pad, by = y1 + pad;
    const bx = bulgeX + pad * 0.06, bgy = bulgeY + pad * 0.06;
    const cr = Math.max(4, r + pad * 0.35);
    ctx.beginPath();
    ctx.moveTo(lx + cr, ty);
    ctx.quadraticCurveTo(cx, ty - bgy, rx - cr, ty);
    ctx.quadraticCurveTo(rx + cr * 0.15, ty + cr * 0.15, rx, ty + cr);
    ctx.quadraticCurveTo(rx + bx, cy, rx, by - cr);
    ctx.quadraticCurveTo(rx + cr * 0.15, by - cr * 0.15, rx - cr, by);
    ctx.quadraticCurveTo(cx, by + bgy, lx + cr, by);
    ctx.quadraticCurveTo(lx - cr * 0.15, by - cr * 0.15, lx, by - cr);
    ctx.quadraticCurveTo(lx - bx, cy, lx, ty + cr);
    ctx.quadraticCurveTo(lx - cr * 0.15, ty + cr * 0.15, lx + cr, ty);
    ctx.closePath();
  }

  // Layer 2: Outer red/magenta halation spilling into the black bezel
  if (CUR.layers.shadow) {
    c.save();
    traceCRTPath(c, 0);
    c.shadowColor = `rgba(255, 28, 36, ${(0.78 + beat * 0.22) * flicker})`;
    c.shadowBlur = Math.max(26, Math.min(w, h) * (0.095 + beat * 0.04));
    c.fillStyle = inv ? '#ff8b9e' : '#ff1f0a';
    c.fill();
    c.restore();
  }

  // Flood the curved CRT screen with orange-red -> hot-magenta phosphor gradient
  c.save();
  traceCRTPath(c, 0);
  c.clip();

  const screenG = c.createLinearGradient(x0, y0, x1, y1);
  if (inv) {
    screenG.addColorStop(0, '#ffe4e0');
    screenG.addColorStop(0.55, '#ffd0da');
    screenG.addColorStop(1, '#ffb5c9');
  } else {
    screenG.addColorStop(0, '#ff2c00');
    screenG.addColorStop(0.52, '#ff2308');
    screenG.addColorStop(0.84, '#ff1233');
    screenG.addColorStop(1, '#ff0a5c');
  }
  c.fillStyle = screenG;
  c.fillRect(x0 - bulgeX - 8, y0 - bulgeY - 8, sw + bulgeX * 2 + 16, sh + bulgeY * 2 + 16);

  // Subtle phosphor hot-spot in center & darker corners
  const radG = c.createRadialGradient(cx - sw * 0.04, cy - sh * 0.04, sw * 0.05, cx, cy, Math.max(sw, sh) * 0.68);
  radG.addColorStop(0, inv ? 'rgba(255,255,255,0.22)' : `rgba(255, 110, 40, ${0.22 + beat * 0.14})`);
  radG.addColorStop(0.75, 'rgba(0,0,0,0)');
  radG.addColorStop(1, inv ? 'rgba(180,20,60,0.18)' : 'rgba(60, 0, 8, 0.34)');
  c.fillStyle = radG;
  c.fillRect(x0 - bulgeX - 8, y0 - bulgeY - 8, sw + bulgeX * 2 + 16, sh + bulgeY * 2 + 16);

  // Layer 3: Dark obsidian/maroon ultra-condensed CRT lettering with ~150ms burn-in crossfade
  if (CUR.layers.hero) {
    const displayLines = (lines && lines.length ? lines : ['ERASE']).map(l => l.toUpperCase());
    const tr = Math.min(1, Math.max(0, (t - CUR.lineStart) / 0.15));
    const trEase = tr * tr * (3 - 2 * tr);

    // Horizontal stretch slightly compressed like the reference GIF's tall condensed ERASE
    const maxW = sw * 0.80;
    const maxH = sh * (bgVocal ? 0.64 : 0.72);
    const crtFont = `'Oswald', 'Bebas Neue', ${fontFam}`;
    const fontStrFn = (sz: number) => `700 ${sz}px ${crtFont}`;
    const fontSize = fitLinesToBox(c, displayLines, fontStrFn, maxW, maxH, 0.94, sh * 0.62, 0.015);
    const lh = fontSize * 0.94;
    const totalH = lh * displayLines.length;
    const baseStartY = cy + jitterY - totalH * 0.5 + fontSize * 0.44;

    c.save();
    c.font = fontStrFn(fontSize);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if ('letterSpacing' in c) c.letterSpacing = `${0.015 * fontSize}px`;
    c.globalAlpha = (0.35 + 0.65 * trEase) * (0.94 + 0.06 * flicker);

    // Subtle CRT barrel zoom swell on beat
    c.translate(cx, cy);
    const sx = 1.0 + beat * 0.015;
    const sy = 1.08 + beat * 0.018;
    c.scale(sx, sy);
    c.translate(-cx, -cy);

    // Soft dark phosphor bleed behind text
    c.shadowColor = inv ? 'rgba(180, 0, 45, 0.45)' : 'rgba(55, 0, 4, 0.88)';
    c.shadowBlur = Math.max(6, fontSize * (0.065 + (1 - trEase) * 0.08));
    c.fillStyle = inv ? '#5e0516' : '#260706';
    displayLines.forEach((line, i) => {
      c.fillText(line, cx, baseStartY + i * lh);
    });

    // Second crisp core pass
    c.shadowColor = 'rgba(255, 25, 10, 0.25)';
    c.shadowBlur = 2.5;
    c.fillStyle = inv ? '#45020e' : '#1b0403';
    displayLines.forEach((line, i) => {
      c.fillText(line, cx, baseStartY + i * lh);
    });
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.restore();

    if (bgVocal) {
      c.save();
      c.font = `600 ${Math.max(10, Math.round(sh * 0.055))}px 'JetBrains Mono', monospace`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = inv ? 'rgba(90, 5, 20, 0.72)' : 'rgba(42, 6, 5, 0.82)';
      c.fillText(bgVocal.toUpperCase(), cx, y1 - sh * 0.11);
      c.restore();
    }
  }

  // Layer 4: Horizontal CRT scanlines, faint rolling refresh band & glass highlight
  if (CUR.layers.fg) {
    c.save();
    const step = Math.max(2, Math.round(sh / 115));
    c.fillStyle = inv ? 'rgba(120,0,20,0.06)' : 'rgba(0,0,0,0.16)';
    for (let yy = y0 - bulgeY; yy < y1 + bulgeY; yy += step * 2) {
      c.fillRect(x0 - bulgeX - 4, yy, sw + bulgeX * 2 + 8, Math.max(1, step * 0.7));
    }
    // Subtle rolling vertical sync bar
    const bandY = y0 - sh * 0.2 + ((t * 0.34) % 1.4) * sh;
    const bandG = c.createLinearGradient(0, bandY - 26, 0, bandY + 26);
    bandG.addColorStop(0, 'rgba(255,255,255,0)');
    bandG.addColorStop(0.5, `rgba(255,190,170,${0.08 + beat * 0.05})`);
    bandG.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = bandG;
    c.fillRect(x0 - bulgeX - 4, bandY - 26, sw + bulgeX * 2 + 8, 52);

    // Glass corner sheen
    const sheenG = c.createLinearGradient(x0, y0, x0 + sw * 0.45, y0 + sh * 0.45);
    sheenG.addColorStop(0, 'rgba(255,255,255,0.12)');
    sheenG.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sheenG;
    c.fillRect(x0 - bulgeX - 4, y0 - bulgeY - 4, sw * 0.55, sh * 0.55);
    c.restore();
  }

  // Subtle crisp dark edge framing the curved glass
  c.restore();
  c.save();
  traceCRTPath(c, 0);
  c.strokeStyle = inv ? 'rgba(120,0,30,0.22)' : 'rgba(255, 65, 50, 0.24)';
  c.lineWidth = 2;
  c.stroke();
  c.restore();

}

function renderVHS(c: CanvasRenderingContext2D, w: number, h: number, t: number, audio: SculptAudio, inv: boolean, lines: string[], bgVocal: string, fontFam: string): void {
  const beat = audio.beatPulse;

  // Layer 1: Extracted real teal-blue VHS analog static noise plate
  if (CUR.layers.base) {
    plate(c, 12, w, h, inv, inv ? '#d9eef2' : '#0b3848');
    // Subtle animated tint pulse
    const vg = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vg.addColorStop(0, inv ? 'rgba(255,255,255,0.08)' : `rgba(38, 175, 195, ${0.08 + beat * 0.08})`);
    vg.addColorStop(1, inv ? 'rgba(20,60,75,0.15)' : 'rgba(4, 18, 26, 0.42)');
    c.fillStyle = vg;
    c.fillRect(0, 0, w, h);
  }

  // Animated horizontal tape-snow static lines & rolling tracking band
  const tick = Math.floor(t * 24);
  const wobble = beat > 0.35 ? Math.sin(t * 38.0) * beat * 5.0 : Math.sin(t * 2.1) * 1.2;
  const displayLines = (lines && lines.length ? lines : ['ONE LAST TIME']).map(l => l.toUpperCase());

  const maxW = w * 0.86;
  const maxH = h * (bgVocal ? 0.52 : 0.62);
  const vhsFont = `'Space Grotesk', 'Inter', ${fontFam}`;
  const fontStrFn = (sz: number) => `800 ${sz}px ${vhsFont}`;
  const letterSp = displayLines.length === 1 && displayLines[0]!.length > 8 ? 0.045 : 0.06;
  const fontSize = fitLinesToBox(c, displayLines, fontStrFn, maxW, maxH, 1.08, Math.min(h * 0.24, w * 0.14), letterSp);
  const lh = fontSize * 1.08;
  const totalH = lh * displayLines.length;
  const startY = h * (bgVocal ? 0.47 : 0.5) - totalH * 0.5 + fontSize * 0.52;

  // Layer 2: Wide cyan-aqua phosphor halation bloom behind lettering
  if (CUR.layers.shadow) {
    c.save();
    c.globalCompositeOperation = inv ? 'multiply' : 'screen';
    c.font = fontStrFn(fontSize);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if ('letterSpacing' in c) c.letterSpacing = `${letterSp * fontSize}px`;

    // Wide atmospheric aqua haze
    c.shadowColor = inv ? 'rgba(0, 120, 130, 0.55)' : `rgba(38, 224, 210, ${0.88 + beat * 0.12})`;
    c.shadowBlur = Math.max(24, fontSize * (0.58 + beat * 0.22));
    c.fillStyle = inv ? 'rgba(0, 145, 145, 0.35)' : 'rgba(65, 240, 220, 0.58)';
    displayLines.forEach((line, i) => {
      c.fillText(line, w * 0.5 + wobble * 0.6, startY + i * lh);
    });

    // Tighter vibrant mint-cyan inner halo
    c.shadowColor = inv ? 'rgba(0, 100, 110, 0.65)' : 'rgba(120, 255, 225, 0.95)';
    c.shadowBlur = Math.max(12, fontSize * 0.26);
    c.fillStyle = inv ? 'rgba(0, 110, 115, 0.45)' : 'rgba(165, 255, 232, 0.72)';
    displayLines.forEach((line, i) => {
      c.fillText(line, w * 0.5 + wobble * 0.6, startY + i * lh);
    });
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.restore();
  }

  // Layer 3: Luminous pale mint-cream lettering + subtle RGB chromatic offset
  if (CUR.layers.hero) {
    const tr = Math.min(1, Math.max(0, (t - CUR.lineStart) / 0.18));
    const trEase = tr * tr * (3 - 2 * tr);

    c.save();
    c.globalAlpha = 0.35 + 0.65 * trEase;
    c.font = fontStrFn(fontSize);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if ('letterSpacing' in c) c.letterSpacing = `${letterSp * fontSize}px`;

    const chroma = 1.6 + beat * 2.8;
    // Red/coral left bleed
    c.globalCompositeOperation = inv ? 'multiply' : 'screen';
    c.fillStyle = inv ? 'rgba(200, 60, 80, 0.26)' : 'rgba(255, 110, 120, 0.34)';
    displayLines.forEach((line, i) => {
      c.fillText(line, w * 0.5 + wobble - chroma, startY + i * lh);
    });
    // Cyan/blue right bleed
    c.fillStyle = inv ? 'rgba(0, 140, 200, 0.28)' : 'rgba(40, 235, 255, 0.44)';
    displayLines.forEach((line, i) => {
      c.fillText(line, w * 0.5 + wobble + chroma, startY + i * lh);
    });

    // Core pale mint-cream phosphor type
    c.globalCompositeOperation = 'source-over';
    c.shadowColor = inv ? 'rgba(0, 80, 90, 0.4)' : 'rgba(180, 255, 235, 0.92)';
    c.shadowBlur = Math.max(4, fontSize * 0.09);
    c.fillStyle = inv ? '#0a3a44' : '#e6ffe8';
    displayLines.forEach((line, i) => {
      c.fillText(line, w * 0.5 + wobble, startY + i * lh);
    });
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.restore();

    if (bgVocal) {
      c.save();
      c.font = `600 ${Math.max(11, Math.round(h * 0.036))}px 'JetBrains Mono', monospace`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.shadowColor = inv ? 'transparent' : 'rgba(43, 224, 210, 0.75)';
      c.shadowBlur = 8;
      c.fillStyle = inv ? 'rgba(10, 65, 75, 0.75)' : 'rgba(205, 255, 236, 0.80)';
      c.fillText(bgVocal.toUpperCase(), w * 0.5 + wobble * 0.4, startY + lh * displayLines.length + fontSize * 0.22);
      c.restore();
    }
  }

  // Layer 4: Analog VHS tape-snow streaks, rolling tracking bar & fine scanlines
  if (CUR.layers.fg) {
    c.save();
    // Scanlines
    const step = Math.max(2, Math.round(h / 160));
    c.fillStyle = inv ? 'rgba(10,45,58,0.05)' : 'rgba(0,12,18,0.18)';
    for (let yy = 0; yy < h; yy += step * 2) {
      c.fillRect(0, yy, w, 1);
    }

    // Rolling VHS tracking shimmer band
    const bandY = ((t * 0.14) % 1.25 - 0.12) * h;
    const bGrad = c.createLinearGradient(0, bandY - 22, 0, bandY + 22);
    bGrad.addColorStop(0, 'rgba(200,255,250,0)');
    bGrad.addColorStop(0.5, `rgba(170,255,245,${0.09 + beat * 0.07})`);
    bGrad.addColorStop(1, 'rgba(200,255,250,0)');
    c.fillStyle = bGrad;
    c.fillRect(0, bandY - 22, w, 44);

    // Deterministic pseudo-random snow dashes
    const nLines = 22;
    c.fillStyle = inv ? 'rgba(10,55,70,0.14)' : 'rgba(195,255,248,0.20)';
    for (let i = 0; i < nLines; i++) {
      const s1 = Math.sin((tick + 1) * 12.9898 + i * 78.233) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin((tick + 7) * 93.989 + i * 19.17) * 24634.6345;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin((tick + 3) * 41.31 + i * 53.71) * 15731.743;
      const r3 = s3 - Math.floor(s3);
      const sy = r1 * h;
      const sx = r2 * w;
      const sw = (0.04 + r3 * 0.14) * w;
      c.fillRect(sx, sy, sw, Math.max(1, h * 0.003));
    }
    c.restore();
  }

}

interface SculptPreset {
  id: number;
  code: string;
  name: string;
  defaultText: string;
  defaultBg: string;
  font: string;
  bg: string;
  bgInv: string;
}

const PRESETS: SculptPreset[] = [
  { id: 0, code: '01', name: 'Relief', defaultText: 'THE NEW / DESIGN / AGE', defaultBg: '', font: '"Montserrat", "Inter", sans-serif', bg: '#e8e8e6', bgInv: '#1c1d20' },
  { id: 1, code: '02', name: 'Paper', defaultText: 'RUTH', defaultBg: '', font: '"Montserrat", "Space Grotesk", sans-serif', bg: '#e6e6e6', bgInv: '#18191c' },
  { id: 2, code: '03', name: 'Monolith', defaultText: 'DONE', defaultBg: '', font: '"Montserrat", "Josefin Sans", sans-serif', bg: '#e2e2e0', bgInv: '#1c1e24' },
  { id: 3, code: '04', name: 'Bevel', defaultText: 'Cool', defaultBg: '', font: '"Pacifico", "Lobster", "Brush Script MT", "Segoe Script", cursive', bg: '#f3f3f3', bgInv: '#16171b' },
  { id: 4, code: '05', name: 'Chalk', defaultText: 'Heart / Breaker', defaultBg: '', font: '"Kaushan Script", "Caveat", cursive', bg: '#1e2331', bgInv: '#f3efe8' },
  { id: 5, code: '06', name: 'Chrome', defaultText: 'Starfall', defaultBg: '', font: '"Great Vibes", "Lobster", "Brush Script MT", "Apple Chancery", cursive', bg: '#000000', bgInv: '#ececef' },
  { id: 6, code: '07', name: 'Y2K Pink', defaultText: 'rare / item', defaultBg: '', font: '"Archivo Black", "Space Grotesk", sans-serif', bg: '#292b28', bgInv: '#f2edf0' },
  { id: 7, code: '08', name: 'Matrix', defaultText: 'LED', defaultBg: 'ON AIR', font: '"JetBrains Mono", monospace', bg: '#0f0f11', bgInv: '#e8e6e0' },
  { id: 8, code: '09', name: 'Gloss', defaultText: 'GLOSS', defaultBg: '', font: '"Archivo Black", "Montserrat", sans-serif', bg: '#f3eceb', bgInv: '#2a161e' },
  { id: 9, code: '10', name: 'Roll', defaultText: 'WASH / YOUR / HANDS', defaultBg: 'STOP THE SPREAD', font: '"Bebas Neue", "Oswald", "Archivo Black", sans-serif', bg: '#171614', bgInv: '#f4ede4' },
  { id: 10, code: '11', name: 'Tunnel', defaultText: '18', defaultBg: '', font: '"Archivo Black", "Montserrat", sans-serif', bg: '#000000', bgInv: '#f6efe4' },
  { id: 11, code: '12', name: 'CRT', defaultText: 'ERASE', defaultBg: '', font: '"Oswald", "Bebas Neue", sans-serif', bg: '#000000', bgInv: '#f2ece9' },
  { id: 12, code: '13', name: 'VHS', defaultText: 'ONE LAST TIME', defaultBg: '', font: '"Space Grotesk", "Inter", sans-serif', bg: '#0b3848', bgInv: '#d9eef2' },
];

function parseLinesAndBg(rawText: string, rawBg: string): { lines: string[]; bg: string } {
  let main = (rawText || '').trim();
  let bg = (rawBg || '').trim();
  const pm = main.match(/\(([^)]+)\)/);
  if (pm) {
    if (!bg) bg = pm[1]!.trim();
    main = main.replace(/\([^)]*\)/g, '').trim();
  }
  if (!main) main = 'LIVE';
  let lines = main.split('/').map((s) => s.trim()).filter(Boolean);
  if (lines.length === 1 && !main.includes('/')) {
    const words = lines[0]!.split(/\s+/).filter(Boolean);
    if (words.length >= 4) {
      const mid = Math.ceil(words.length / 2);
      lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
    }
  }
  return { lines: lines.length ? lines : ['LIVE'], bg };
}

const SCULPT_BLURBS: Record<number, string> = {
  0: 'True continuous diagonal plaster plane: type sinks into carved cavities on the left and rises as embossed gypsum block on the right, under soft studio light.',
  1: 'Die-cut white cardstock letters hinged out of deep dark recesses, with cavity shadows and a crisp lower rim.',
  2: 'Razor-thin white hairline cap over dense slate-indigo standing walls and a long misty cast shadow.',
  3: 'Sculpted white-on-white chamfered prism bevel with stepped-ridge normal shading and a floating drop shadow.',
  4: 'Hot-pink dry pastel script sweeping across heavy indigo cotton paper, carved through with authentic chalk tooth.',
  5: 'Mirror liquid-chrome script in SDF relief, wrapped by translucent ruby-red glass ribbons.',
  6: 'Airbrushed baby-pink chrome-gel bubble type with orbital rings, glow stars and sparkles over film grain.',
  7: 'Crisp circular LED transit board: amber dot-matrix lettering (scrolling when long) and a white BG-vocal row.',
  8: 'Translucent rose-glass balloon lettering with trapped bubbles and hanging drips over backlit blush cumulus clouds.',
  9: 'Matte-black and signal-orange lyric scroll unrolling in 3D from a rotating end-cap drum, fed by neighbouring lines.',
  10: 'Concentric stepped amber glow-tunnel shells per glyph, from a bright cream outer rim down to the glowing core.',
  11: 'Pillow-curved red/magenta phosphor CRT screen: dark condensed type, scanlines, a rolling refresh band and beat flicker.',
  12: 'Analog teal tape static beneath mint-cyan phosphor bloom type with RGB chromatic bleed and tracking snow.',
};

function sculptControls(): ControlDefinition[] {
  return [
    { key: 'bgVocal', label: 'BG vocal', type: 'text', default: '', group: 'Artwork' },
    { key: 'size', label: 'Size', type: 'slider', min: 0.55, max: 1.45, step: 0.01, default: 1, group: 'Type' },
    { key: 'react', label: 'Audio reaction', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.85, group: 'Motion' },
    { key: 'beat', label: 'Audio beat', type: 'switch', default: true, group: 'Motion' },
    { key: 'invert', label: 'Invert palette', type: 'switch', default: false, group: 'Stage' },
    { key: 'layerBase', label: 'Base plate', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerShadow', label: 'Shadow / relief', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerHero', label: 'Hero type', type: 'switch', default: true, group: 'Layers' },
    { key: 'layerFg', label: 'Foreground glaze', type: 'switch', default: true, group: 'Layers' },
  ];
}

function makeSculptEffect(preset: SculptPreset): LyricRenderer {
  const controls = sculptControls();
  return {
    kind: 'lyric',
    id: `sculpt-${preset.name.toLowerCase().replace(/\s+/g, '-')}`,
    name: `Sculpt ${preset.name}`,
    description: SCULPT_BLURBS[preset.id] ?? '',
    category: 'Typography',
    previewCycle: 6,
    wordSync: true,
    fontStack: preset.font,
    controls,
    defaultConfig: configFromControls(controls),
    draw(frame) {
      const { ctx, width: w, height: h } = frame;
      const text = (frame.line.text || '').trim();
      if (!text || frame.line.upcoming) return;
      ensureStackLoaded(preset.font);

      CUR.layers = {
        base: readBoolean(frame.config, 'layerBase', true),
        shadow: readBoolean(frame.config, 'layerShadow', true),
        hero: readBoolean(frame.config, 'layerHero', true),
        fg: readBoolean(frame.config, 'layerFg', true),
      };
      CUR.lineStart = frame.line.startMs / 1000;
      const cues: RollCue[] = [];
      for (const t of [...(frame.line.previousLines ?? [])].reverse()) cues.push({ text: t });
      cues.push({ text });
      for (const t of frame.line.nextLines ?? []) cues.push({ text: t });
      CUR.cues = cues;

      const parsed = parseLinesAndBg(text, readString(frame.config, 'bgVocal', ''));
      const bgVocal = parsed.bg || preset.defaultBg;
      const inv = readBoolean(frame.config, 'invert', false);
      const react = readNumber(frame.config, 'react', 0.85);
      const beatOn = readBoolean(frame.config, 'beat', true) && !frame.reduceMotion;
      const audio: SculptAudio = {
        bass: frame.audio.bass * react,
        mid: frame.audio.mid * react,
        treble: frame.audio.treble * react,
        beatPulse: beatOn ? clamp(frame.audio.beat * 0.8 + frame.audio.bass * 0.35, 0, 1) * react : 0,
      };
      const t = frame.reduceMotion ? 0 : frame.time;
      const size = readNumber(frame.config, 'size', 1);

      ctx.save();
      ctx.fillStyle = inv ? preset.bgInv : preset.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(size, size);
      ctx.translate(-w * 0.5, -h * 0.5);
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      switch (preset.id) {
        case 0: renderRelief(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
        case 1: renderPaper(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
        case 2: renderMonolith(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
        case 3: renderBevel(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
        case 4: renderChalk(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
        case 5: renderChrome(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
        case 6: renderY2KPink(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
        case 7: renderMatrix(ctx, w, h, t, audio, inv, parsed.lines, bgVocal); break;
        case 8: renderGloss(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
        case 9: renderRoll(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
        case 10: renderTunnel(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
        case 11: renderCRT(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
        case 12: renderVHS(ctx, w, h, t, audio, inv, parsed.lines, bgVocal, preset.font); break;
      }
      ctx.restore();
    },
  };
}

/** The thirteen Sculpt material artworks as standalone lyric effects. */
export const SCULPT_EFFECTS: LyricRenderer[] = PRESETS.map(makeSculptEffect);
