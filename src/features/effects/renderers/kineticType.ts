/**
 * KineticType lyric treatments — ported faithfully from the attached
 * `KineticType___golden_hour.html` reference.
 *
 * Replaces four existing lyric treatment slots while preserving their IDs so
 * saved projects and catalogue ordering continue to resolve:
 *  - `chains`          → Golden Hour (crumpled amber paper, bounce-pop type)
 *  - `type-pair`       → Hatch Sign (diagonal hatched sign-painter slant)
 *  - `anamorphic`      → Insomnyacs (risograph slate paper, barcode, sticker type)
 *  - `chromatic-split` → Verdia (fiesta confetti, two-tone zigzag glyphs, 3D shadow)
 */
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { mixHex, shadeHex, softVignette } from '../premiumFinish';
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/* --------------------------------- fonts ---------------------------------- */
const FONT_MAP = {
  bricolage: '"Bricolage Grotesque", "Fredoka", "Syne", "Arial Rounded MT Bold", "Trebuchet MS", sans-serif',
  oswald: '"Oswald", "Anton", "Barlow Condensed", "Impact", "Arial Narrow", sans-serif',
  luckiest: '"Luckiest Guy", "Bungee", "Arial Black", "Impact", sans-serif',
  rye: '"Rye", "Kavoon", "Bungee Shade", "Rockwell", "Georgia", serif',
} as const;

const PRESET_FONTS = {
  golden: { weight: '800', family: FONT_MAP.bricolage },
  hatch: { weight: '700', family: FONT_MAP.oswald },
  insomnyacs: { weight: '400', family: FONT_MAP.luckiest },
  verdia: { weight: '400', family: FONT_MAP.rye },
} as const;

/* -------------------------------- colorways ------------------------------- */
const GOLDEN_COLORWAYS = [
  { id: 'amber', name: 'Amber', c1: '#ff8c24', c2: '#ff740d', c3: '#ff5f00', ink: '#ffffff' },
  { id: 'sunset', name: 'Sunset', c1: '#ff6a00', c2: '#f44700', c3: '#d93800', ink: '#ffffff' },
] as const;

const HATCH_COLORWAYS = [
  { id: 'navy', name: 'Navy', bg: '#0c2436', ink: '#f7f5f0', shadow: '#e85d22', stroke: '#f7f5f0', hatch: 'rgba(12,36,54,0.68)', dark: true },
  { id: 'cream', name: 'Buffalo', bg: '#f3efe6', ink: '#1f587d', shadow: '#e85d22', stroke: '#1f587d', hatch: 'rgba(243,239,230,0.62)', dark: false },
] as const;

const INSOM_COLORWAYS = [
  { id: 'riso', name: 'Riso Blue', bg: '#3f6096', ink: '#e84a2a', backing: '#f8f8f5', bar: '#0e0f12' },
  { id: 'noir', name: 'Noir Red', bg: '#1c1e24', ink: '#ff5733', backing: '#f7f5f0', bar: '#07080a' },
] as const;

const VERDIA_COLORWAYS = [
  { id: 'fiesta', name: 'Fiesta', bg: '#fcf8ee', top: '#f7b519', bot: '#f2294e', inline: '#fcf8ee', shadow: '#0f4d20', dark: false },
  { id: 'emerald', name: 'Verde', bg: '#0f4d20', top: '#f7b519', bot: '#f2294e', inline: '#0f4d20', shadow: '#fcf8ee', dark: true },
] as const;

/* -------------------------------- utilities ------------------------------- */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function getDisplayLines(text: string, w: number, h: number): string[] {
  const clean = text.trim();
  if (!clean) return ['golden hour'];
  const words = clean.split(/\s+/);
  const isPortrait = h > w * 1.1;
  if (words.length >= 2 && (clean.length > 10 || isPortrait)) {
    if (words.length === 2) return [words[0]!, words[1]!];
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
  }
  return [clean];
}

function resolveFont(frame: LyricFrame, preset: keyof typeof PRESET_FONTS) {
  const pf = PRESET_FONTS[preset];
  const useProjectFont = Boolean(frame.config.useProjectFont);
  if (useProjectFont && frame.fontStack) {
    return { weight: pf.weight, family: frame.fontStack };
  }
  return pf;
}

function beatValues(frame: LyricFrame) {
  const bpm = clamp(num(frame.config.bpm, 116), 60, 180);
  const beatPhase = (frame.time * (bpm / 60)) % 1;
  const audioKick = clamp(frame.audio.beat * 0.9 + frame.audio.bass * 0.45, 0, 1);
  const bounceNorm = clamp(num(frame.config.bounce, 90), 0, 140) / 100;
  const enterAge = frame.line.hasLyrics
    ? Math.max(0, (frame.line.progress * Math.max(100, frame.line.endMs - frame.line.startMs)) / 1000)
    : frame.time % 3;
  return { beatPhase, kick: audioKick, bounceNorm, enterAge };
}

/* ----------------------------- procedural assets -------------------------- */
interface BarcodeBar {
  xFrac: number;
  w: number;
  hFrac: number;
  phase: number;
  amp: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  type: 'curl' | 'dot';
  color: string;
  size: number;
  angle: number;
  speed: number;
  phase: number;
}

const barcodeBars: BarcodeBar[] = (() => {
  const rngB = mulberry32(20491);
  const list: BarcodeBar[] = [];
  for (let i = 0; i < 42; i++) {
    list.push({
      xFrac: 0.08 + (i / 41) * 0.84,
      w: rngB() > 0.65 ? 9 + rngB() * 9 : 2.5 + rngB() * 5,
      hFrac: 0.64 + rngB() * 0.22,
      phase: rngB() * Math.PI * 2,
      amp: 0.04 + rngB() * 0.09,
    });
  }
  return list;
})();

const confettiList: ConfettiPiece[] = (() => {
  const rngC = mulberry32(55109);
  const colors = ['#f2294e', '#f7b519', '#0f7a38', '#149e96', '#ff6e2a'];
  const list: ConfettiPiece[] = [];
  for (let i = 0; i < 32; i++) {
    list.push({
      x: rngC(),
      y: rngC(),
      type: rngC() > 0.42 ? 'curl' : 'dot',
      color: colors[Math.floor(rngC() * colors.length)]!,
      size: 6 + rngC() * 11,
      angle: rngC() * Math.PI * 2,
      speed: 0.4 + rngC() * 1.1,
      phase: rngC() * Math.PI * 2,
    });
  }
  return list;
})();

/* ----------------------------- canvas caches ------------------------------ */
let paperCache: HTMLCanvasElement | null = null;
let paperCacheKey = '';
let hatchBgCache: HTMLCanvasElement | null = null;
let hatchBgKey = '';
const hatchPatternCache = new Map<string, CanvasPattern | null>();
let risoBgCache: HTMLCanvasElement | null = null;
let risoBgKey = '';
let verdiaGlyphCanvas: HTMLCanvasElement | null = null;

function getPaperBackdrop(w: number, h: number, cw: (typeof GOLDEN_COLORWAYS)[number]): HTMLCanvasElement {
  const key = `${w}x${h}:${cw.id}`;
  if (paperCache && paperCacheKey === key) return paperCache;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const rng = mulberry32(884210);

  const base = g.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, cw.c1);
  base.addColorStop(0.45, cw.c2);
  base.addColorStop(1, cw.c3);
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  const sunGlow = g.createRadialGradient(w * 0.36, h * 0.28, w * 0.05, w * 0.45, h * 0.42, Math.max(w, h) * 0.82);
  sunGlow.addColorStop(0, 'rgba(255, 224, 150, 0.26)');
  sunGlow.addColorStop(0.5, 'rgba(255, 165, 65, 0.08)');
  sunGlow.addColorStop(1, 'rgba(130, 32, 0, 0.24)');
  g.fillStyle = sunGlow;
  g.fillRect(0, 0, w, h);

  for (let i = 0; i < 30; i++) {
    const x1 = rng() * w;
    const y1 = rng() * h;
    const angle = rng() * Math.PI * 2;
    const len = Math.max(w, h) * (0.30 + rng() * 0.65);
    const x2 = x1 + Math.cos(angle) * len;
    const y2 = y1 + Math.sin(angle) * len;
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const spread = 18 + rng() * 58;
    const grad = g.createLinearGradient(x1 - nx * spread, y1 - ny * spread, x1 + nx * spread, y1 + ny * spread);
    const s = 0.05 + rng() * 0.12;
    grad.addColorStop(0, 'rgba(110,28,0,0)');
    grad.addColorStop(0.42, `rgba(110,28,0,${s.toFixed(3)})`);
    grad.addColorStop(0.50, `rgba(255,212,130,${(s * 1.05).toFixed(3)})`);
    grad.addColorStop(0.58, `rgba(255,222,155,${(s * 0.55).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255,222,155,0)');
    g.save();
    g.strokeStyle = grad;
    g.lineWidth = spread * 1.45;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x1, y1);
    g.quadraticCurveTo(
      (x1 + x2) * 0.5 + nx * (rng() - 0.5) * 42,
      (y1 + y2) * 0.5 + ny * (rng() - 0.5) * 42,
      x2,
      y2,
    );
    g.stroke();
    g.restore();
  }

  for (let i = 0; i < 42; i++) {
    const px = rng() * w;
    const py = rng() * h;
    const a = rng() * Math.PI * 2;
    const l = 38 + rng() * Math.max(w, h) * 0.28;
    const cx = px + Math.cos(a) * l * 0.5 + (rng() - 0.5) * 24;
    const cy = py + Math.sin(a) * l * 0.5 + (rng() - 0.5) * 24;
    const ex = px + Math.cos(a) * l;
    const ey = py + Math.sin(a) * l;
    g.strokeStyle = `rgba(105,24,0,${(0.07 + rng() * 0.14).toFixed(3)})`;
    g.lineWidth = 0.8 + rng() * 1.3;
    g.beginPath();
    g.moveTo(px, py);
    g.quadraticCurveTo(cx, cy, ex, ey);
    g.stroke();
    g.strokeStyle = `rgba(255,225,160,${(0.08 + rng() * 0.15).toFixed(3)})`;
    g.lineWidth = 0.7 + rng() * 1.1;
    g.beginPath();
    g.moveTo(px + 1.1, py + 1.1);
    g.quadraticCurveTo(cx + 1.1, cy + 1.1, ex + 1.1, ey + 1.1);
    g.stroke();
  }

  const step = 2;
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const n = (rng() - 0.5) * 18;
      const idx = (y * w + x) * 4;
      for (let dy = 0; dy < step && y + dy < h; dy++) {
        for (let dx = 0; dx < step && x + dx < w; dx++) {
          const p = idx + (dy * w + dx) * 4;
          d[p] = Math.max(0, Math.min(255, (d[p] ?? 0) + n));
          d[p + 1] = Math.max(0, Math.min(255, (d[p + 1] ?? 0) + n * 0.82));
          d[p + 2] = Math.max(0, Math.min(255, (d[p + 2] ?? 0) + n * 0.55));
        }
      }
    }
  }
  g.putImageData(img, 0, 0);

  paperCache = c;
  paperCacheKey = key;
  return c;
}

function getHatchBackdrop(w: number, h: number, cw: (typeof HATCH_COLORWAYS)[number]): HTMLCanvasElement {
  const key = `${w}x${h}:${cw.id}`;
  if (hatchBgCache && hatchBgKey === key) return hatchBgCache;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const rng = mulberry32(441902);

  g.fillStyle = cw.bg;
  g.fillRect(0, 0, w, h);

  if (cw.dark) {
    const v = g.createRadialGradient(w * 0.5, h * 0.48, w * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    v.addColorStop(0, 'rgba(30, 82, 114, 0.25)');
    v.addColorStop(1, 'rgba(4, 14, 24, 0.45)');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);

    const glyphs = ['A', 'E', 'B', 'G', '&', '@', 'S', 'R', 'M', 'N', 'P'];
    g.save();
    g.fillStyle = 'rgba(255, 255, 255, 0.028)';
    g.strokeStyle = 'rgba(255, 255, 255, 0.025)';
    g.lineWidth = 2;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < 16; i++) {
      const ch = glyphs[i % glyphs.length]!;
      const sz = 68 + rng() * 90;
      g.save();
      g.translate(rng() * w, rng() * h);
      g.rotate((rng() - 0.5) * 0.45);
      g.font = `900 ${sz}px ${FONT_MAP.oswald}`;
      if (i % 2 === 0) g.fillText(ch, 0, 0);
      else g.strokeText(ch, 0, 0);
      g.restore();
    }
    g.restore();
  } else {
    for (let i = 0; i < 900; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 0.6 + rng() * 1.3;
      g.fillStyle = rng() > 0.5
        ? `rgba(110, 96, 78, ${(0.05 + rng() * 0.09).toFixed(3)})`
        : `rgba(255, 255, 255, ${(0.20 + rng() * 0.25).toFixed(3)})`;
      g.fillRect(x, y, r, r);
    }
  }

  hatchBgCache = c;
  hatchBgKey = key;
  return c;
}

function getHatchPattern(ctx: CanvasRenderingContext2D, color: string, spacing: number, lineW: number): CanvasPattern | null {
  const key = `${color}:${spacing}:${lineW}`;
  if (hatchPatternCache.has(key)) return hatchPatternCache.get(key) ?? null;

  const p = document.createElement('canvas');
  p.width = spacing * 4;
  p.height = spacing * 4;
  const g = p.getContext('2d')!;
  g.strokeStyle = color;
  g.lineWidth = lineW;
  g.lineCap = 'square';
  for (let i = -p.height; i < p.width + p.height; i += spacing) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i - p.height, p.height);
    g.stroke();
  }
  g.fillStyle = color;
  const rng = mulberry32(713);
  for (let i = 0; i < 14; i++) g.fillRect(rng() * p.width, rng() * p.height, 1.3, 1.3);

  const pat = ctx.createPattern(p, 'repeat');
  hatchPatternCache.set(key, pat);
  return pat;
}

function getRisoBackdrop(w: number, h: number, cw: (typeof INSOM_COLORWAYS)[number]): HTMLCanvasElement {
  const key = `${w}x${h}:${cw.id}`;
  if (risoBgCache && risoBgKey === key) return risoBgCache;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const rng = mulberry32(31942);

  g.fillStyle = cw.bg;
  g.fillRect(0, 0, w, h);

  const v = g.createRadialGradient(w * 0.5, h * 0.5, w * 0.12, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  v.addColorStop(0, 'rgba(255,255,255,0.06)');
  v.addColorStop(1, 'rgba(10,14,28,0.22)');
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);

  const step = 2;
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const n = (rng() - 0.5) * 28;
      const idx = (y * w + x) * 4;
      for (let dy = 0; dy < step && y + dy < h; dy++) {
        for (let dx = 0; dx < step && x + dx < w; dx++) {
          const p = idx + (dy * w + dx) * 4;
          d[p] = Math.max(0, Math.min(255, (d[p] ?? 0) + n));
          d[p + 1] = Math.max(0, Math.min(255, (d[p + 1] ?? 0) + n));
          d[p + 2] = Math.max(0, Math.min(255, (d[p + 2] ?? 0) + n));
        }
      }
    }
  }
  g.putImageData(img, 0, 0);

  g.fillStyle = cw.bar;
  const tickW = Math.max(18, w * 0.044);
  const tickH = Math.max(4, h * 0.0085);
  const tickStep = Math.max(13, h * 0.025);
  for (let y = 8; y < h - 6; y += tickStep) {
    g.fillRect(0, y, tickW, tickH);
    g.fillRect(w - tickW, y, tickW, tickH);
  }

  risoBgCache = c;
  risoBgKey = key;
  return c;
}

/* ----------------------------- shared controls ---------------------------- */
function commonControls(colorwayOptions: { value: string; label: string }[]): ControlDefinition[] {
  return [
    { key: 'colorway', label: 'Colorway', type: 'select', default: colorwayOptions[0]!.value, options: colorwayOptions },
    { key: 'bpm', label: 'Tempo (BPM)', type: 'slider', min: 60, max: 180, step: 1, default: 116, format: (v) => `${Math.round(v)} BPM` },
    { key: 'bounce', label: 'Bounce', type: 'slider', min: 0, max: 140, step: 1, default: 90, format: (v) => `${Math.round(v)}%` },
    { key: 'useProjectFont', label: 'Use project font', type: 'switch', default: false },
  ];
}

/* ============================================================================
 * 1. GOLDEN HOUR (replaces `chains`)
 * ========================================================================== */
const goldenHour: LyricRenderer = {
  kind: 'lyric',
  id: 'chains',
  name: 'Golden Hour',
  description: 'Bounce-pop rounded type over warm amber crumpled paper.',
  category: 'Editorial',
  previewCycle: 3.2,
  controls: commonControls(GOLDEN_COLORWAYS.map((c) => ({ value: c.id, label: c.name }))),
  defaultConfig: { colorway: 'amber', bpm: 116, bounce: 90, useProjectFont: false },
  draw(frame) {
    const { ctx: g, width: w, height: h, time } = frame;
    if (!frame.line.hasLyrics || !frame.line.text.trim()) return;

    const cw = GOLDEN_COLORWAYS.find((c) => c.id === frame.config.colorway) ?? GOLDEN_COLORWAYS[0]!;
    const { beatPhase, kick, bounceNorm, enterAge } = beatValues(frame);

    g.save();
    g.drawImage(getPaperBackdrop(w, h, cw), 0, 0, w, h);

    const shimmer = 0.025 + 0.025 * Math.sin(time * 1.35) + kick * 0.05;
    g.fillStyle = `rgba(255, 228, 165, ${shimmer.toFixed(3)})`;
    g.fillRect(0, 0, w, h);

    const lines = getDisplayLines(frame.line.text, w, h);
    // Keep a clear margin so the bounce-pop never crowds the frame edge.
    const maxLineW = w * 0.74;
    const maxTotalH = h * 0.56;
    let fontSize = Math.min(w * 0.24, h * 0.26);

    const pf = resolveFont(frame, 'golden');
    g.font = `${pf.weight} ${fontSize}px ${pf.family}`;
    let widest = 0;
    for (const ln of lines) {
      const chars = Array.from(ln);
      let lw = 0;
      const tr = -fontSize * 0.032;
      for (let i = 0; i < chars.length; i++) lw += g.measureText(chars[i]!).width + (i < chars.length - 1 ? tr : 0);
      if (lw > widest) widest = lw;
    }
    if (widest > maxLineW && widest > 0) fontSize *= maxLineW / widest;
    if (lines.length * fontSize * 0.96 > maxTotalH) fontSize *= maxTotalH / (lines.length * fontSize * 0.96);
    fontSize = Math.max(38, fontSize);

    const lh = fontSize * 0.98;
    const tr = -fontSize * 0.032;
    const beatPop = Math.pow(Math.max(0, Math.cos(beatPhase * Math.PI * 2)), 3);

    g.font = `${pf.weight} ${fontSize}px ${pf.family}`;
    g.textBaseline = 'alphabetic';
    g.textAlign = 'center';

    const startCenterY = h * 0.50 - ((lines.length - 1) * lh) * 0.5 + fontSize * 0.34;
    let globalIdx = 0;

    for (let li = 0; li < lines.length; li++) {
      const chars = Array.from(lines[li]!);
      const widths = chars.map((ch) => g.measureText(ch).width);
      const sumW = widths.reduce((a, b) => a + b, 0) + tr * Math.max(0, chars.length - 1);
      let cursorX = (w - sumW) * 0.5;
      const baselineY = startCenterY + li * lh;

      for (let ci = 0; ci < chars.length; ci++) {
        const ch = chars[ci]!;
        const cwGlyph = widths[ci]!;
        const cx = cursorX + cwGlyph * 0.5;
        const idx = globalIdx++;

        const enterP = Math.max(0, Math.min(1, (enterAge - idx * 0.042) / 0.44));
        const pop = easeOutBack(enterP);
        const wave = Math.sin(beatPhase * Math.PI * 2 - idx * 0.55);
        const hop = ((idx % 2 === 0) ? -0.028 : 0.032) * fontSize * Math.min(1.15, bounceNorm);
        const dy = hop + (wave * 17 - (beatPop + kick * 0.78) * 18) * bounceNorm;
        const dir = (idx % 2 === 0) ? -1 : 1;
        const rot = (dir * (2.5 + (idx % 3) * 0.7) * Math.PI / 180) * Math.min(1.25, 0.35 + bounceNorm * 0.65)
          + Math.sin(beatPhase * Math.PI + idx * 1.15) * 0.055 * bounceNorm;
        const bScale = (0.86 + 0.14 * pop) + (beatPop + kick * 0.65) * 0.085 * bounceNorm;
        const sx = bScale * (1 - wave * 0.04 * bounceNorm);
        const sy = bScale * (1 + wave * 0.065 * bounceNorm);

        if (ch !== ' ') {
          g.save();
          g.globalAlpha = Math.min(1, enterP * 2.4);
          g.translate(cx, baselineY + dy);
          g.rotate(rot);
          g.scale(sx, sy);
          g.shadowColor = 'rgba(135, 34, 0, 0.22)';
          g.shadowBlur = fontSize * 0.07;
          g.shadowOffsetY = fontSize * 0.032;
          g.lineJoin = 'round';
          g.lineCap = 'round';
          g.strokeStyle = cw.ink;
          g.lineWidth = Math.max(1.8, fontSize * 0.036);
          g.strokeText(ch, 0, 0);
          const inkGrad = g.createLinearGradient(0, -fontSize * 0.72, 0, fontSize * 0.28);
          inkGrad.addColorStop(0, '#ffffff');
          inkGrad.addColorStop(0.55, cw.ink);
          inkGrad.addColorStop(1, mixHex(cw.ink, '#ffcf8a', 0.55));
          g.fillStyle = inkGrad;
          g.fillText(ch, 0, 0);
          g.restore();
        }
        cursorX += cwGlyph + tr;
      }
    }
    softVignette(g, w, h, 0.08);
    g.restore();
  },
};

/* ============================================================================
 * 2. HATCH SIGN (replaces `type-pair`)
 * ========================================================================== */
const hatchSign: LyricRenderer = {
  kind: 'lyric',
  id: 'type-pair',
  name: 'Hatch Sign',
  description: 'Slanted sign-painter type with diagonal hatch fill and extruded shadow.',
  category: 'Editorial',
  previewCycle: 3.0,
  controls: commonControls(HATCH_COLORWAYS.map((c) => ({ value: c.id, label: c.name }))),
  defaultConfig: { colorway: 'navy', bpm: 116, bounce: 90, useProjectFont: false },
  draw(frame) {
    const { ctx: g, width: w, height: h } = frame;
    if (!frame.line.hasLyrics || !frame.line.text.trim()) return;

    const cw = HATCH_COLORWAYS.find((c) => c.id === frame.config.colorway) ?? HATCH_COLORWAYS[0]!;
    const { beatPhase, kick, bounceNorm, enterAge } = beatValues(frame);

    g.save();
    g.drawImage(getHatchBackdrop(w, h, cw), 0, 0, w, h);

    const lines = getDisplayLines(frame.line.text.toUpperCase(), w, h);
    const popIn = easeOutBack(Math.min(1, enterAge / 0.38));
    const beatPop = Math.pow(Math.max(0, Math.cos(beatPhase * Math.PI * 2)), 4);

    const maxW = w * 0.84;
    const maxH = h * 0.64;
    let fontSize = Math.min(w * 0.28, h * 0.32);

    const pf = resolveFont(frame, 'hatch');
    g.font = `${pf.weight} ${fontSize}px ${pf.family}`;
    let widest = 0;
    for (const ln of lines) {
      const lw = g.measureText(ln).width;
      if (lw > widest) widest = lw;
    }
    if (widest > maxW && widest > 0) fontSize *= maxW / widest;
    if (lines.length * fontSize * 0.96 > maxH) fontSize *= maxH / (lines.length * fontSize * 0.96);
    fontSize = Math.max(40, fontSize);

    const lh = fontSize * 0.96;
    const centerY = h * 0.50 - ((lines.length - 1) * lh) * 0.5 + fontSize * 0.34;

    const impact = (beatPop * 0.85 + kick * 0.9) * bounceNorm;
    const liftY = -impact * 10;
    const shadowDepth = Math.round(Math.max(7, fontSize * 0.095) * (1 + impact * 0.45));
    const scalePop = (0.90 + 0.10 * popIn) + impact * 0.05;

    const hatchInside = getHatchPattern(g, cw.hatch, 6, 1.8);
    const shadowHatch = getHatchPattern(g, cw.shadow, 5, 2.5);

    g.translate(w * 0.5, h * 0.5 + liftY);
    g.transform(1, 0, -Math.tan(8 * Math.PI / 180), 1, 0, 0);
    g.scale(scalePop, scalePop);
    g.translate(-w * 0.5, -h * 0.5);

    g.font = `${pf.weight} ${fontSize}px ${pf.family}`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.lineJoin = 'round';

    for (let li = 0; li < lines.length; li++) {
      const txt = lines[li]!;
      const y = centerY + li * lh;

      g.save();
      if (shadowHatch) g.fillStyle = shadowHatch;
      else g.fillStyle = cw.shadow;
      for (let d = shadowDepth; d >= 2; d -= 2) g.fillText(txt, w * 0.5 + d, y + d * 0.85);
      g.restore();

      const faceGrad = g.createLinearGradient(0, y - fontSize * 0.75, 0, y + fontSize * 0.25);
      faceGrad.addColorStop(0, shadeHex(cw.ink, 0.05));
      faceGrad.addColorStop(0.6, cw.ink);
      faceGrad.addColorStop(1, shadeHex(cw.ink, -0.14));
      g.fillStyle = faceGrad;
      g.fillText(txt, w * 0.5, y);
      if (hatchInside) {
        g.fillStyle = hatchInside;
        g.fillText(txt, w * 0.5, y);
      }
      g.strokeStyle = cw.stroke;
      g.lineWidth = Math.max(2, fontSize * 0.022);
      g.strokeText(txt, w * 0.5, y);

      if (cw.dark) {
        g.strokeStyle = cw.bg;
        g.lineWidth = Math.max(1, fontSize * 0.008);
        g.strokeText(txt, w * 0.5, y);
      }
    }
    g.restore();
  },
};

/* ============================================================================
 * 3. INSOMNYACS (replaces `anamorphic`)
 * ========================================================================== */
const insomnyacs: LyricRenderer = {
  kind: 'lyric',
  id: 'anamorphic',
  name: 'Insomnyacs',
  description: 'Risograph slate paper with reactive barcode stripes and offset sticker type.',
  category: 'Typography',
  previewCycle: 3.0,
  controls: commonControls(INSOM_COLORWAYS.map((c) => ({ value: c.id, label: c.name }))),
  defaultConfig: { colorway: 'riso', bpm: 116, bounce: 90, useProjectFont: false },
  draw(frame) {
    const { ctx: g, width: w, height: h } = frame;
    if (!frame.line.hasLyrics || !frame.line.text.trim()) return;

    const cw = INSOM_COLORWAYS.find((c) => c.id === frame.config.colorway) ?? INSOM_COLORWAYS[0]!;
    const { beatPhase, kick, bounceNorm, enterAge } = beatValues(frame);
    const beatPop = Math.pow(Math.max(0, Math.cos(beatPhase * Math.PI * 2)), 3);

    g.save();
    g.drawImage(getRisoBackdrop(w, h, cw), 0, 0, w, h);

    g.save();
    g.fillStyle = cw.bar;
    for (const bar of barcodeBars) {
      const pulse = Math.sin(beatPhase * Math.PI * 2 + bar.phase) * bar.amp * bounceNorm
        + kick * 0.09 * bounceNorm;
      const bh = h * Math.max(0.28, Math.min(0.92, bar.hFrac + pulse));
      const by = (h - bh) * 0.5;
      const bx = bar.xFrac * w - bar.w * 0.5;
      g.fillRect(bx, by, bar.w, bh);
    }
    g.restore();

    const lines = getDisplayLines(frame.line.text.toUpperCase(), w, h);
    const maxW = w * 0.80;
    const maxH = h * 0.58;
    let fontSize = Math.min(w * 0.22, h * 0.25);

    const pf = resolveFont(frame, 'insomnyacs');
    g.font = `${pf.weight} ${fontSize}px ${pf.family}`;
    let widest = 0;
    const tr = -fontSize * 0.03;
    for (const ln of lines) {
      const chars = Array.from(ln);
      let lw = 0;
      for (let i = 0; i < chars.length; i++) lw += g.measureText(chars[i]!).width + (i < chars.length - 1 ? tr : 0);
      if (lw > widest) widest = lw;
    }
    if (widest > maxW && widest > 0) fontSize *= maxW / widest;
    if (lines.length * fontSize * 1.02 > maxH) fontSize *= maxH / (lines.length * fontSize * 1.02);
    fontSize = Math.max(36, fontSize);

    const lh = fontSize * 1.0;
    const tracking = -fontSize * 0.025;
    const startY = h * 0.50 - ((lines.length - 1) * lh) * 0.5 + fontSize * 0.34;
    const backingOff = Math.max(5, fontSize * 0.078);

    g.font = `${pf.weight} ${fontSize}px ${pf.family}`;
    g.textBaseline = 'alphabetic';
    g.textAlign = 'center';
    g.lineJoin = 'round';
    g.lineCap = 'round';

    let globalIdx = 0;
    for (let li = 0; li < lines.length; li++) {
      const chars = Array.from(lines[li]!);
      const widths = chars.map((ch) => g.measureText(ch).width);
      const sumW = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
      let cursorX = (w - sumW) * 0.5;
      const baseY = startY + li * lh;

      for (let ci = 0; ci < chars.length; ci++) {
        const ch = chars[ci]!;
        const cwG = widths[ci]!;
        const cx = cursorX + cwG * 0.5;
        const idx = globalIdx++;

        const enterP = Math.max(0, Math.min(1, (enterAge - idx * 0.036) / 0.34));
        const pop = easeOutBack(enterP);
        const dir = (idx % 2 === 0) ? -1 : 1;
        const quirkY = dir * fontSize * 0.052 + (((idx * 7) % 3) - 1) * 4;
        const beatHop = (Math.sin(beatPhase * Math.PI * 2 + idx * 1.3) * 10 - (beatPop + kick * 0.75) * 14) * bounceNorm;
        const jitterRot = (dir * (3.2 + (idx % 3) * 0.9) + Math.sin(beatPhase * Math.PI * 2 + idx * 2.1) * 3.2 * bounceNorm) * (Math.PI / 180);
        const scale = (0.82 + 0.18 * pop) + (beatPop + kick * 0.6) * 0.07 * bounceNorm;
        const jitX = 0.94 + ((idx * 37) % 13) * 0.01;
        const jitY = 1.06 - ((idx * 29) % 13) * 0.01;

        if (ch !== ' ') {
          g.save();
          g.globalAlpha = Math.min(1, enterP * 2.8);
          g.translate(cx, baseY + quirkY + beatHop);
          g.rotate(jitterRot);
          g.scale(scale * jitX, scale * jitY);

          g.shadowColor = 'rgba(10,10,14,0.28)';
          g.shadowBlur = fontSize * 0.06;
          g.shadowOffsetY = fontSize * 0.02;
          g.fillStyle = cw.backing;
          g.strokeStyle = cw.backing;
          g.lineWidth = Math.max(4, fontSize * 0.085);
          for (let d = backingOff; d >= 2; d -= 2) g.fillText(ch, d, d * 0.55);
          g.strokeText(ch, 0, 0);
          g.shadowBlur = 0;
          g.shadowOffsetY = 0;

          g.strokeStyle = '#111111';
          g.lineWidth = Math.max(2, fontSize * 0.032);
          g.strokeText(ch, 0, 0);

          g.fillStyle = cw.ink;
          g.fillText(ch, 0, 0);
          g.restore();
        }
        cursorX += cwG + tracking;
      }
    }
    g.restore();
  },
};

/* ============================================================================
 * 4. VERDIA (replaces `chromatic-split`)
 * ========================================================================== */
function renderVerdiaChar(
  targetCtx: CanvasRenderingContext2D,
  ch: string,
  x: number,
  y: number,
  fontSize: number,
  cw: (typeof VERDIA_COLORWAYS)[number],
  pf: { weight: string; family: string },
) {
  if (!verdiaGlyphCanvas) verdiaGlyphCanvas = document.createElement('canvas');
  const pad = Math.ceil(fontSize * 0.45);
  const box = Math.ceil(fontSize * 1.4 + pad);
  if (verdiaGlyphCanvas.width !== box || verdiaGlyphCanvas.height !== box) {
    verdiaGlyphCanvas.width = box;
    verdiaGlyphCanvas.height = box;
  }
  const vg = verdiaGlyphCanvas.getContext('2d')!;
  vg.clearRect(0, 0, box, box);

  const cx = box * 0.5;
  const by = box * 0.74;

  vg.font = `${pf.weight} ${fontSize}px ${pf.family}`;
  vg.textAlign = 'center';
  vg.textBaseline = 'alphabetic';
  vg.fillStyle = cw.top;
  vg.fillText(ch, cx, by);

  const midY = by - fontSize * 0.34;
  const zig = Math.max(4, fontSize * 0.045);
  vg.save();
  vg.globalCompositeOperation = 'source-atop';
  vg.fillStyle = cw.bot;
  vg.beginPath();
  vg.moveTo(0, midY);
  for (let zx = 0; zx <= box + zig * 2; zx += zig * 2) {
    vg.lineTo(zx + zig, midY - zig * 0.9);
    vg.lineTo(zx + zig * 2, midY + zig * 0.35);
  }
  vg.lineTo(box, box);
  vg.lineTo(0, box);
  vg.closePath();
  vg.fill();

  const dStep = Math.max(12, fontSize * 0.14);
  const dSize = Math.max(2.6, fontSize * 0.032);
  vg.fillStyle = cw.inline;
  for (let dx = dStep * 0.5; dx < box; dx += dStep) {
    const dy = midY - dSize * 1.1;
    vg.beginPath();
    vg.moveTo(dx, dy - dSize);
    vg.lineTo(dx + dSize * 0.85, dy);
    vg.lineTo(dx, dy + dSize);
    vg.lineTo(dx - dSize * 0.85, dy);
    vg.closePath();
    vg.fill();
  }
  const sheen = vg.createLinearGradient(0, by - fontSize * 0.8, 0, by + fontSize * 0.2);
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.10)');
  vg.fillStyle = sheen;
  vg.fillRect(0, 0, box, box);
  vg.restore();

  targetCtx.drawImage(verdiaGlyphCanvas, x - cx, y - by);
}

const verdia: LyricRenderer = {
  kind: 'lyric',
  id: 'chromatic-split',
  name: 'Verdia',
  description: 'Fiesta confetti with two-tone zigzag split glyphs and chunky 3D shadow.',
  category: 'Typography',
  previewCycle: 3.2,
  controls: commonControls(VERDIA_COLORWAYS.map((c) => ({ value: c.id, label: c.name }))),
  defaultConfig: { colorway: 'fiesta', bpm: 116, bounce: 90, useProjectFont: false },
  draw(frame) {
    const { ctx: g, width: w, height: h, time } = frame;
    if (!frame.line.hasLyrics || !frame.line.text.trim()) return;

    const cw = VERDIA_COLORWAYS.find((c) => c.id === frame.config.colorway) ?? VERDIA_COLORWAYS[0]!;
    const { beatPhase, kick, bounceNorm, enterAge } = beatValues(frame);
    const beatPop = Math.pow(Math.max(0, Math.cos(beatPhase * Math.PI * 2)), 3);

    g.save();
    g.fillStyle = cw.bg;
    g.fillRect(0, 0, w, h);

    const vig = g.createRadialGradient(w * 0.5, h * 0.48, w * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, cw.dark ? 'rgba(255,220,120,0.06)' : 'rgba(255,255,255,0.22)');
    vig.addColorStop(1, cw.dark ? 'rgba(0,0,0,0.26)' : 'rgba(190,170,130,0.16)');
    g.fillStyle = vig;
    g.fillRect(0, 0, w, h);

    // Floating fiesta confetti around the edges
    g.save();
    for (const c of confettiList) {
      const driftY = Math.sin(time * c.speed + c.phase) * 14 * Math.max(0.35, bounceNorm);
      const driftX = Math.cos(time * c.speed * 0.7 + c.phase) * 8 * Math.max(0.35, bounceNorm);
      const px = c.x * w + driftX;
      const py = c.y * h + driftY;
      if (px > w * 0.16 && px < w * 0.84 && py > h * 0.22 && py < h * 0.78) continue;

      const s = c.size * (1 + kick * 0.25 * bounceNorm);
      g.save();
      g.translate(px, py);
      g.rotate(c.angle + Math.sin(time * 0.9 + c.phase) * 0.35);
      if (c.type === 'dot') {
        g.fillStyle = c.color;
        g.beginPath();
        g.arc(0, 0, s * 0.34, 0, Math.PI * 2);
        g.fill();
      } else {
        g.strokeStyle = c.color;
        g.lineWidth = Math.max(2.5, s * 0.24);
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-s * 0.65, -s * 0.25);
        g.bezierCurveTo(-s * 0.2, s * 0.65, s * 0.2, -s * 0.75, s * 0.7, s * 0.2);
        g.stroke();
      }
      g.restore();
    }
    g.restore();

    const lines = getDisplayLines(frame.line.text.toUpperCase(), w, h);
    const maxW = w * 0.82;
    const maxH = h * 0.62;
    let fontSize = Math.min(w * 0.25, h * 0.28);

    const pf = resolveFont(frame, 'verdia');
    g.font = `${pf.weight} ${fontSize}px ${pf.family}`;
    let widest = 0;
    const tr = -fontSize * 0.015;
    for (const ln of lines) {
      const chars = Array.from(ln);
      let lw = 0;
      for (let i = 0; i < chars.length; i++) lw += g.measureText(chars[i]!).width + (i < chars.length - 1 ? tr : 0);
      if (lw > widest) widest = lw;
    }
    if (widest > maxW && widest > 0) fontSize *= maxW / widest;
    if (lines.length * fontSize * 1.05 > maxH) fontSize *= maxH / (lines.length * fontSize * 1.05);
    fontSize = Math.max(36, fontSize);

    const lh = fontSize * 1.04;
    const tracking = -fontSize * 0.01;
    const startY = h * 0.50 - ((lines.length - 1) * lh) * 0.5 + fontSize * 0.34;
    const shadowDepth = Math.round(Math.max(6, fontSize * 0.088));

    g.font = `${pf.weight} ${fontSize}px ${pf.family}`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.lineJoin = 'round';

    let globalIdx = 0;
    for (let li = 0; li < lines.length; li++) {
      const chars = Array.from(lines[li]!);
      const widths = chars.map((ch) => g.measureText(ch).width);
      const sumW = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
      let cursorX = (w - sumW) * 0.5;
      const baseY = startY + li * lh;

      for (let ci = 0; ci < chars.length; ci++) {
        const ch = chars[ci]!;
        const cwG = widths[ci]!;
        const cx = cursorX + cwG * 0.5;
        const idx = globalIdx++;

        const enterP = Math.max(0, Math.min(1, (enterAge - idx * 0.045) / 0.42));
        const pop = easeOutBack(enterP);
        const wave = Math.sin(beatPhase * Math.PI * 2 - idx * 0.62);
        const dy = (wave * 15 - (beatPop + kick * 0.7) * 16) * bounceNorm;
        const rot = Math.sin(beatPhase * Math.PI + idx * 0.9) * 0.045 * bounceNorm;
        const scale = (0.86 + 0.14 * pop) + (beatPop + kick * 0.55) * 0.065 * bounceNorm;

        if (ch !== ' ') {
          g.save();
          g.globalAlpha = Math.min(1, enterP * 2.5);
          g.translate(cx, baseY + dy);
          g.rotate(rot);
          g.scale(scale, scale);

          g.fillStyle = cw.shadow;
          g.strokeStyle = cw.shadow;
          g.lineWidth = Math.max(3, fontSize * 0.055);
          for (let d = shadowDepth; d >= 2; d -= 2) {
            g.fillText(ch, d * 0.78, d * 0.95);
            g.strokeText(ch, d * 0.78, d * 0.95);
          }

          g.strokeStyle = cw.inline;
          g.lineWidth = Math.max(2.5, fontSize * 0.044);
          g.strokeText(ch, 0, 0);

          renderVerdiaChar(g, ch, 0, 0, fontSize, cw, pf);

          g.restore();
        }
        cursorX += cwG + tracking;
      }
    }
    g.restore();
  },
};

export { goldenHour, hatchSign, insomnyacs, verdia };
