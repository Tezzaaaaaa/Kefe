/**
 * Kinetic 5 — five kinetic lyric engines from the Kinetic studio, rebuilt
 * natively: ROLLIN' (WebGL2 barrel shader with a 16-slot synced-lyric atlas,
 * Canvas2D slice fallback), HELLO (neon-red phosphor smear type), BOOM
 * (swirling ink streaks, hollow-every-third word and a 4-edge ticker),
 * STIPPLE (920-dot variable-radius field with spring burst and kick ripple)
 * and CUB (charcoal aerosol spray-paint with boiling mist). All motion is
 * derived deterministically from the composition clock and audio bands.
 */
import type { ControlDefinition, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { clampNum as clamp, mulberry32, surface } from './strokeEngine';
import { KINETIC_FRAG_SRC, KINETIC_VERT_SRC } from './kinetic5Shader';

const FONT_BARREL = '"Archivo Black", "Unbounded", "Arial Black", Impact, sans-serif';
const FONT_CONDENSED = '"Anton", "Oswald", "Bebas Neue", Impact, "Arial Narrow", sans-serif';
const FONT_ROUNDED = '"Fredoka", "Nunito", "Rubik", "Arial Rounded MT Bold", sans-serif';

const TEX_W = 2048;
const TEX_H = 384;
const ATLAS_SLOTS = 16;
const ATLAS_SLOT_H = 192;

interface KineticCtx {
  time: number;
  speed: number;
  bulge: number;
  rows: number;
  tilt: number;
  invert: boolean;
  altRows: boolean;
  bandGap: number;
  barrelWidth: number;
  barrelHeight: number;
  beatPulse: number;
  mid: number;
  treble: number;
  phase: number;
  autoSync: boolean;
  lyricsCues: { lead: string }[];
  activeCueIdx: number;
  helloPrevWord: string;
  helloTrans: number;
  boomPrevWord: string;
  boomTrans: number;
  boomPrevBaseWordIdx: number;
  stippleRippleAge: number;
  stippleAge: number;
}

let leadCanvasEl: HTMLCanvasElement | null = null;
let bgCanvasEl: HTMLCanvasElement | null = null;
let atlasCanvasEl: HTMLCanvasElement | null = null;
let atlasSlotTmpEl: HTMLCanvasElement | null = null;
function leadCanvas(): HTMLCanvasElement {
  if (!leadCanvasEl) leadCanvasEl = surface(TEX_W, TEX_H);
  return leadCanvasEl;
}
function bgCanvas(): HTMLCanvasElement {
  if (!bgCanvasEl) bgCanvasEl = surface(TEX_W, TEX_H);
  return bgCanvasEl;
}
function atlasCanvas(): HTMLCanvasElement {
  if (!atlasCanvasEl) atlasCanvasEl = surface(1536, ATLAS_SLOTS * ATLAS_SLOT_H);
  return atlasCanvasEl;
}
function atlasSlotTmp(): HTMLCanvasElement {
  if (!atlasSlotTmpEl) atlasSlotTmpEl = surface(1536, ATLAS_SLOT_H);
  return atlasSlotTmpEl;
}

let stippleMaskCanvasEl: HTMLCanvasElement | null = null;
function stippleMaskCanvas(): HTMLCanvasElement {
  if (!stippleMaskCanvasEl) stippleMaskCanvasEl = surface(640, 360);
  return stippleMaskCanvasEl;
}
function stippleMaskCtx(): CanvasRenderingContext2D {
  return stippleMaskCanvas().getContext('2d')!;
}

let cubCanvasEl: HTMLCanvasElement | null = null;
function cubCanvas(): HTMLCanvasElement {
  if (!cubCanvasEl) cubCanvasEl = surface(640, 360);
  return cubCanvasEl;
}
function cubCtx(): CanvasRenderingContext2D {
  return cubCanvas().getContext('2d')!;
}

interface StippleDot {
  nx: number;
  ny: number;
  x: number;
  y: number;
  r: number;
  phase: number;
  freq: number;
  amp: number;
}
let stippleWordCache = '';
let stippleFontCache = '';
let stippleDots: StippleDot[] = [];
let cubCacheKey = '';

interface SwirlStreak {
  angle: number;
  rad: number;
  len: number;
  speed: number;
  w: number;
  jitter: number;
  dash: number[];
}
const rngBoom = mulberry32(91042);
const swirlStreaks: SwirlStreak[] = [];
for (let i = 0; i < 290; i++) {
  swirlStreaks.push({
    angle: (i / 290) * Math.PI * 2 + (rngBoom() - 0.5) * 0.35,
    rad: 0.16 + rngBoom() * 0.85,
    len: 0.035 + rngBoom() * 0.11,
    speed: (0.24 + rngBoom() * 0.58) * (i % 2 === 0 ? 1 : -1),
    w: 0.65 + rngBoom() * 1.45,
    jitter: rngBoom() * Math.PI * 2,
    dash: rngBoom() > 0.45 ? [2, 3, 7, 4] : [10, 4, 2, 5],
  });
}

interface MistPuff {
  ox: number;
  oy: number;
  r: number;
  phase: number;
  spd: number;
}
const rngMist = mulberry32(5521);
const mistPuffs: MistPuff[] = [];
for (let i = 0; i < 95; i++) {
  mistPuffs.push({
    ox: (rngMist() - 0.5) * 0.72,
    oy: (rngMist() - 0.5) * 0.46,
    r: 0.7 + rngMist() * 1.8,
    phase: rngMist() * Math.PI * 2,
    spd: 1.5 + rngMist() * 3.0,
  });
}

function drawChunkyLyricBand(ctx: CanvasRenderingContext2D, rawText: string, isBgVocal: boolean): void {
      const w = ctx.canvas.width;
      const h = ctx.canvas.height;
      ctx.clearRect(0, 0, w, h);

      let text = (rawText || '').trim().toUpperCase();
      if (!text) text = isBgVocal ? "(KEEP ROLLIN')" : "ROLLIN'";

      const padX = Math.round(w * 0.014);
      const targetW = w - padX * 2;
      const safeH = h * 0.87;

      ctx.save();
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2.0;

      const baseFontPx = 280;
      const strokeFactor = (isBgVocal ? 0.016 : 0.028);
      const trackingPx = isBgVocal ? 14 : 16;
      const chars = Array.from(text);

      ctx.font = `900 ${baseFontPx}px ${FONT_BARREL}`;

      const glyphData = chars.map((ch) => {
        const m = ctx.measureText(ch);
        const adv = Math.max(m.width, ch === ' ' ? baseFontPx * 0.28 : baseFontPx * 0.18);
        return { ch, adv };
      });

      let rawTotalW = 0;
      for (let i = 0; i < glyphData.length; i++) {
        const isQuote = glyphData[i]!.ch === "'" || glyphData[i]!.ch === "’";
        rawTotalW += glyphData[i]!.adv * (isQuote ? 0.78 : 1.0);
        if (i < glyphData.length - 1) rawTotalW += trackingPx;
      }

      const testM = ctx.measureText('H');
      const capH = (testM.actualBoundingBoxAscent || baseFontPx * 0.72) + (testM.actualBoundingBoxDescent || 0);
      const scaleY = safeH / Math.max(capH, 1);
      const scaleX = targetW / Math.max(rawTotalW, 1);
      const clampedScaleX = Math.max(scaleY * 0.74, Math.min(scaleX, scaleY * 1.95));
      const finalWidthPx = rawTotalW * clampedScaleX;

      const sw = baseFontPx * strokeFactor;
      ctx.lineWidth = sw;

      const ascent = testM.actualBoundingBoxAscent || baseFontPx * 0.72;
      ctx.translate((w - finalWidthPx) * 0.5, h * 0.5 + (ascent * scaleY) * 0.48);
      ctx.scale(clampedScaleX, scaleY);

      let cursorX = 0;
      for (let i = 0; i < glyphData.length; i++) {
        const { ch, adv } = glyphData[i]!;
        const isQuote = ch === "'" || ch === "’";

        if (isQuote) {
          ctx.save();
          ctx.translate(cursorX + 4, -baseFontPx * 0.04);
          ctx.scale(1.24, 1.08);
          if (sw > 0.5) {
            ctx.lineWidth = sw * 1.3;
            ctx.strokeText(ch, 0, 0);
          }
          ctx.fillText(ch, 0, 0);
          ctx.restore();
          cursorX += adv * 0.78 + trackingPx;
        } else {
          if (sw > 0.5) ctx.strokeText(ch, cursorX, 0);
          ctx.fillText(ch, cursorX, 0);

          if (ch === 'O') {
            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            const ocx = cursorX + adv * 0.5;
            const ocy = -ascent * 0.5;
            const r = Math.max(baseFontPx * 0.052, 10);
            ctx.beginPath();
            ctx.ellipse(ocx, ocy, r * 0.88, r * 1.02, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          cursorX += adv + trackingPx;
        }
      }
      ctx.restore();
    
}

function computePerspectiveScale(z: number, bulge: number): number {
      if (bulge <= 0.72) {
        const t = bulge / 0.72;
        const invD = 0.455 * t;
        return (1.0 - invD) / Math.max(1.0 - invD * z, 0.08);
      }
      const t = (bulge - 0.72) / 0.28;
      const invD = 0.455;
      const dScale = (1.0 - invD) / Math.max(1.0 - invD * z, 0.08);
      const sphereScale = 1.0 + (z - 1.0) * 0.88;
      const s = t * t * (3 - 2 * t);
      return dScale + (sphereScale - dScale) * s;
    
}

function renderRollinBarrel2D(ctx: CanvasRenderingContext2D, K: KineticCtx, width: number, height: number): void {
      ctx.save();
      {
        ctx.fillStyle = K.invert ? '#ffffff' : '#000000';
        ctx.fillRect(0, 0, width, height);
      }
      ctx.translate(width * 0.5, height * 0.5);
      ctx.rotate((K.tilt * Math.PI) / 180);

      const swell = K.beatPulse;
      const halfH = height * 0.5 * K.barrelHeight * (1.0 + swell * 0.06);
      const halfW = halfH * 0.81 * (K.barrelWidth / 0.625) * (1.0 + swell * 0.08);

      const slices = 130;
      for (let i = 0; i < slices; i++) {
        const t0 = -1 + (2 * i) / slices;
        const t1 = -1 + (2 * (i + 1)) / slices;
        const tm = (t0 + t1) * 0.5;
        const y0 = t0 * halfH;
        const y1 = t1 * halfH;
        const sh = Math.max(1, y1 - y0 + 0.6);

        const z = Math.sqrt(Math.max(0, 1 - tm * tm));
        const pScale = computePerspectiveScale(z, K.bulge);
        const rowW = halfW * 2 * pScale;

        const theta = Math.asin(Math.max(-0.9999, Math.min(0.9999, tm)));
        const vTotal = (theta / Math.PI + 0.5) * K.rows + K.phase;
        const rowIdx = Math.floor(vTotal);
        const rowFrac = vTotal - rowIdx;

        const halfGap = K.bandGap * 0.5;
        if (rowFrac < halfGap || rowFrac > 1 - halfGap) continue;

        const texV = (rowFrac - halfGap) / Math.max(1 - K.bandGap, 0.01);
        const srcCanvas = K.altRows && Math.abs(rowIdx) % 2 === 1 ? bgCanvas() : leadCanvas();
        const srcY = Math.max(0, Math.min(TEX_H - 2, Math.floor((1 - texV) * TEX_H)));

        ctx.filter = K.invert ? 'invert(1)' : 'none';
        ctx.drawImage(srcCanvas, 0, srcY, TEX_W, 2, -rowW * 0.5, y0, rowW, sh);
      }
      ctx.filter = 'none';
      ctx.restore();
    
}

function splitIntoPosterLines(text: string, maxSingleChars: number): string[][] {
      const words = (text || '').trim().toUpperCase().split(/\s+/).filter(Boolean);
      if (!words.length) return [['']];
      const joined = words.join(' ');
      if (words.length === 1 || joined.length <= maxSingleChars) {
        return [words];
      }
      // Balance 2 stacked lines by character length
      let bestSplit = 1;
      let bestDiff = Infinity;
      for (let i = 1; i < words.length; i++) {
        const l1 = words.slice(0, i).join(' ').length;
        const l2 = words.slice(i).join(' ').length;
        const diff = Math.abs(l1 - l2);
        if (diff < bestDiff) { bestDiff = diff; bestSplit = i; }
      }
      return [words.slice(0, bestSplit), words.slice(bestSplit)];
    
}

function drawHelloWordLayer(ctx: CanvasRenderingContext2D, K: KineticCtx, textStr: string, cx: number, cy: number, w: number, h: number, alphaMult: number, extraSmear: number, settleScale: number): void {
      if (!textStr || alphaMult <= 0.01) return;
      const t = K.time;
      const beat = K.beatPulse;
      const mid = K.mid;
      const treble = K.treble;
      const coreColor = '#ff111c';

      const linesWords = splitIntoPosterLines(textStr, 7);
      const lines = linesWords.map((ws) => ws.join(' '));
      const isTwoLine = lines.length === 2;

      const fontSize = Math.round(h * (isTwoLine ? 0.44 : 0.86));
      ctx.font = `400 ${fontSize}px ${FONT_CONDENSED}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      const tightGap = fontSize * 0.022;
      const measureLine = (lineStr: string) => {
        const chs = Array.from(lineStr);
        const ws = chs.map((ch) => ch === ' ' ? fontSize * 0.22 : Math.max(ctx.measureText(ch).width, fontSize * 0.18));
        const tot = ws.reduce((a, b) => a + b, 0) + tightGap * Math.max(0, chs.length - 1);
        return { chs, ws, tot };
      };
      const measuredLines = lines.map(measureLine);
      const widest = Math.max(...measuredLines.map((m) => m.tot), 40);

      // Strict safe-area bounding box: <= 82% W x <= 74% H
      const safeW = w * 0.80;
      const safeH = h * (isTwoLine ? 0.36 : 0.72);
      const scaleX = Math.min(1.42, safeW / widest) * (1.0 + beat * 0.032) * settleScale;
      const scaleY = Math.min(1.35, safeH / (fontSize * 0.78)) * (1.0 + beat * 0.055) * settleScale;
      const lineLead = fontSize * 0.86;

      ctx.save();
      ctx.translate(cx, cy + h * 0.025);
      ctx.rotate((K.tilt * Math.PI) / 180);

      const drawPacked = (ox: number) => {
        const startY = -((measuredLines.length - 1) * lineLead) * 0.5;
        for (let li = 0; li < measuredLines.length; li++) {
          const m = measuredLines[li]!;
          let curX = -m.tot * 0.5 + ox;
          const ly = startY + li * lineLead;
          for (let i = 0; i < m.chs.length; i++) {
            if (m.chs[i]! !== ' ') ctx.fillText(m.chs[i]!, curX, ly);
            curX += m.ws[i]! + tightGap;
          }
        }
      };

      const smearPx = (w * 0.008 + beat * w * 0.022 + mid * w * 0.012 + extraSmear * w * 0.045) * (0.4 + K.bulge * 0.9);
      const taps = 6;
      for (let i = taps; i >= 1; i--) {
        const frac = i / taps;
        ctx.save();
        ctx.translate((i % 2 === 0 ? 1 : -1) * smearPx * frac, 0);
        ctx.scale(scaleX, scaleY);
        ctx.fillStyle = coreColor;
        ctx.globalAlpha = alphaMult * (1.0 - frac) * 0.22 * (0.65 + beat * 0.85);
        drawPacked(0);
        ctx.restore();
      }

      const flicker = 0.92 + 0.08 * Math.sin(t * 27.0) * Math.min(1, treble + beat * 0.7);
      ctx.save();
      ctx.scale(scaleX, scaleY);
      ctx.globalAlpha = alphaMult * flicker;
      ctx.fillStyle = coreColor;
      ctx.shadowColor = '#e60012';
      ctx.shadowBlur = Math.max(12, h * (0.056 + beat * 0.05 + mid * 0.03));
      drawPacked(0);
      ctx.shadowBlur = Math.max(4, h * 0.018);
      drawPacked(0);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff111c';
      drawPacked(0);
      ctx.restore();
      ctx.restore();
    
}

function renderHelloEffect(ctx: CanvasRenderingContext2D, K: KineticCtx, x: number, y: number, w: number, h: number, word: string): void {
      const text = (word || 'HELLO').trim().toUpperCase() || 'HELLO';
      const inv = K.invert;

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      {
        ctx.fillStyle = inv ? '#ffffff' : '#000000';
        ctx.fillRect(x, y, w, h);
      }

      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const glowGrad = ctx.createRadialGradient(cx, cy, h * 0.04, cx, cy, Math.max(w, h) * 0.50);
      glowGrad.addColorStop(0, inv ? 'rgba(220, 0, 18, 0.20)' : 'rgba(255, 17, 28, 0.24)');
      glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glowGrad;
      ctx.fillRect(x, y, w, h);

      // Quick ~160ms neon-phosphor smear cross-transition
      const tr = Math.max(0, Math.min(1, K.helloTrans));
      if (tr < 0.99 && K.helloPrevWord) {
        const easeOut = 1.0 - Math.pow(1.0 - tr, 3);
        drawHelloWordLayer(ctx, K, K.helloPrevWord, cx, cy, w, h, 1.0 - easeOut, easeOut * 1.15, 1.0 + easeOut * 0.04);
        drawHelloWordLayer(ctx, K, text, cx, cy, w, h, easeOut, (1.0 - easeOut) * 0.55, 1.06 - easeOut * 0.06);
      } else {
        drawHelloWordLayer(ctx, K, text, cx, cy, w, h, 1.0, 0.0, 1.0);
      }

      ctx.restore();
    
}

function renderBoomEffect(ctx: CanvasRenderingContext2D, K: KineticCtx, x: number, y: number, w: number, h: number, word: string, tickerRaw: string): void {
      const text = (word || 'BOOM').trim().toUpperCase() || 'BOOM';
      const ticker = ((tickerRaw || '').trim() || 'PRESS PLAY ON REPEAT').toUpperCase();
      const inv = K.invert;
      const t = K.time;
      const beat = K.beatPulse;
      const mid = K.mid;

      const bgCol = inv ? '#ffffff' : '#000000';
      const fgCol = inv ? '#000000' : '#ffffff';

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      {
        ctx.fillStyle = bgCol;
        ctx.fillRect(x, y, w, h);
      }

      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const maxR = Math.hypot(w, h) * 0.54;

      // Crisp distressed swirling white-on-black broken ink lines (NOT foggy clouds!)
      ctx.save();
      ctx.strokeStyle = fgCol;
      const flowSpeed = (0.32 + K.speed * 0.88) * (1.0 + beat * 1.4 + mid * 0.45);
      for (let i = 0; i < swirlStreaks.length; i++) {
        const sp = swirlStreaks[i]!;
        const a = sp.angle + t * sp.speed * flowSpeed * 0.42 + Math.sin(t * 0.65 + sp.jitter) * 0.28;
        const rNorm = sp.rad + Math.sin(t * 0.85 + sp.jitter) * 0.032;
        const rx = rNorm * maxR * 1.06;
        const ry = rNorm * maxR * 0.66;

        const px = cx + Math.cos(a) * rx;
        const py = cy + Math.sin(a) * ry;
        const a2 = a + sp.len * (0.8 + beat * 0.45);
        const px2 = cx + Math.cos(a2) * rx;
        const py2 = cy + Math.sin(a2) * ry;

        ctx.globalAlpha = 0.55 + (i % 4) * 0.14;
        ctx.lineWidth = Math.max(0.6, sp.w * (h / 560));
        ctx.setLineDash(sp.dash);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(
          (px + px2) * 0.5 + Math.sin(a * 3 + t * 0.9) * 11,
          (py + py2) * 0.5 + Math.cos(a * 3 - t * 0.9) * 11,
          px2,
          py2
        );
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      const drawBoomLayer = (layerWord: string, layerBaseIdx: number, alphaMult: number, impactScale: number): void => {
        if (!layerWord || alphaMult <= 0.01) return;
        ctx.save();
        ctx.globalAlpha = alphaMult;

        const linesWords = splitIntoPosterLines(layerWord, 7);
        const isTwoLine = linesWords.length === 2;
        const totalWordsInChunk = linesWords.reduce((a, ws) => a + ws.length, 0);

        const fontSize = Math.round(h * (isTwoLine ? 0.41 : 0.80));
        ctx.font = `400 ${fontSize}px ${FONT_CONDENSED}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        const spaceW = fontSize * 0.22;
        const measuredLines = linesWords.map((ws) => {
          const wWidths = ws.map((wStr) => Math.max(ctx.measureText(wStr).width, fontSize * 0.22));
          const tot = wWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, ws.length - 1);
          return { ws, wWidths, tot };
        });
        const widest = Math.max(...measuredLines.map((m) => m.tot), 40);

        // Strict safe-area bounding box well inside the 4-edge rotating ticker margins!
        const safeW = w * 0.72;
        const safeH = h * (isTwoLine ? 0.31 : 0.58);
        const scaleX = Math.min(1.42, safeW / widest);
        const thump = (1.0 + beat * 0.085) * impactScale;
        const scaleY = Math.min(1.30, safeH / (fontSize * 0.76));
        const lineLead = fontSize * 0.90;

        ctx.translate(cx, cy + h * 0.02);
        ctx.rotate((K.tilt * Math.PI) / 180);
        ctx.scale(scaleX * thump, scaleY * thump);

        ctx.fillStyle = fgCol;
        ctx.strokeStyle = fgCol;
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2.0;
        ctx.lineWidth = Math.max(3.0, fontSize * 0.042);

        const startY = -((measuredLines.length - 1) * lineLead) * 0.5;
        let localWordIdx = 0;
        for (let li = 0; li < measuredLines.length; li++) {
          const m = measuredLines[li]!;
          let curX = -m.tot * 0.5;
          const ly = startY + li * lineLead;
          for (let wi = 0; wi < m.ws.length; wi++) {
            const globalIdx = layerBaseIdx + localWordIdx;
            const isHollow = (totalWordsInChunk > 1 || (K.autoSync && K.lyricsCues.length > 1))
                          && ((globalIdx + 1) % 3 === 0);
            if (isHollow) ctx.strokeText(m.ws[wi]!, curX, ly);
            else ctx.fillText(m.ws[wi]!, curX, ly);
            curX += m.wWidths[wi]! + spaceW;
            localWordIdx++;
          }
        }
        ctx.restore();
      };

      let baseWordIdx = 0;
      if (K.autoSync && K.activeCueIdx > 0 && K.lyricsCues.length) {
        for (let ci = 0; ci < K.activeCueIdx; ci++) {
          baseWordIdx += (K.lyricsCues[ci]!.lead || '').trim().split(/\s+/).filter(Boolean).length;
        }
      }

      // Fast ~180ms punch-fade & ink-dissolve transition (1.10x -> 1.0x impact settle!)
      const btr = Math.max(0, Math.min(1, K.boomTrans));
      if (btr < 0.99 && K.boomPrevWord) {
        const easeOut = 1.0 - Math.pow(1.0 - btr, 3);
        drawBoomLayer(K.boomPrevWord, K.boomPrevBaseWordIdx, 1.0 - easeOut, 1.0 + easeOut * 0.08);
        drawBoomLayer(text, baseWordIdx, easeOut, 1.10 - easeOut * 0.10);
      } else {
        drawBoomLayer(text, baseWordIdx, 1.0, 1.0);
      }

      // Razor-sharp small white ticker text running flush along all 4 edges
      const pad = Math.max(15, Math.round(Math.min(w, h) * 0.044));
      const tickerSize = Math.max(8, Math.round(Math.min(w, h) * 0.028));
      const scrollShift = (t * (44 + K.speed * 62));
      const unit = `${ticker}   •   `;
      const repeatStr = unit.repeat(8);

      ctx.save();
      ctx.fillStyle = fgCol;
      ctx.font = `900 ${tickerSize}px ${FONT_BARREL}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const drawEdge = (ex: number, ey: number, rot: number, span: number) => {
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.rect(-span * 0.45, -tickerSize, span * 0.9, tickerSize * 2);
        ctx.clip();
        const unitW = ctx.measureText(unit).width || 220;
        const off = scrollShift % unitW;
        ctx.fillText(repeatStr, -off + unitW * 0.5, 0);
        ctx.restore();
      };

      drawEdge(cx, y + pad, 0, w);                  // Top normal L->R
      drawEdge(x + w - pad, cy, Math.PI * 0.5, h);  // Right +90°
      drawEdge(cx, y + h - pad, Math.PI, w);        // Bottom upside-down
      drawEdge(x + pad, cy, -Math.PI * 0.5, h);     // Left -90°

      ctx.restore();
      ctx.restore();
    
}

function buildStippleField(word: string): void {
      const cleanWord = (word || 'A').trim().toUpperCase() || 'A';
      if (cleanWord === stippleWordCache && FONT_BARREL === stippleFontCache && stippleDots.length > 0) return;
      stippleWordCache = cleanWord;
      stippleFontCache = FONT_BARREL;

      const mw = stippleMaskCanvas().width;
      const mh = stippleMaskCanvas().height;
      stippleMaskCtx().clearRect(0, 0, mw, mh);
      stippleMaskCtx().fillStyle = '#ffffff';
      stippleMaskCtx().textAlign = 'center';
      stippleMaskCtx().textBaseline = 'middle';

      const words = cleanWord.split(/\s+/).filter(Boolean);
      let lines = [cleanWord];
      if (cleanWord.length > 8 && words.length >= 2) {
        const mid = Math.ceil(words.length * 0.5);
        lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
      }
      const baseSize = lines.length === 1 ? 280 : 148;
      stippleMaskCtx().font = `900 ${baseSize}px ${FONT_BARREL}`;
      const widest = Math.max(...lines.map((l) => stippleMaskCtx().measureText(l).width), 40);
      const fitScale = Math.min(1.0, (mw * 0.82) / widest);
      const finalPx = Math.max(46, Math.round(baseSize * fitScale));
      stippleMaskCtx().font = `900 ${finalPx}px ${FONT_BARREL}`;
      const lineH = finalPx * 0.98;
      const startY = mh * 0.52 - ((lines.length - 1) * lineH) * 0.5;
      lines.forEach((l, idx) => stippleMaskCtx().fillText(l, mw * 0.5, startY + idx * lineH));

      const img = stippleMaskCtx().getImageData(0, 0, mw, mh).data;
      const rng = mulberry32(cleanWord.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 17));
      const isInside = (px: number, py: number) => {
        const ix = Math.floor(px);
        const iy = Math.floor(py);
        if (ix < 0 || ix >= mw || iy < 0 || iy >= mh) return false;
        return img[(iy * mw + ix) * 4 + 3]! > 180;
      };

      // Crisp high-density organic packed circles right up to sharp glyph edges
      const dots = [];
      const maxDots = 920;
      const passes = [
        { count: 165, rMin: 6.8, rMax: 11.4, overlap: 0.66 },
        { count: 340, rMin: 3.4, rMax: 6.6,  overlap: 0.60 },
        { count: 415, rMin: 1.5, rMax: 3.3,  overlap: 0.52 }
      ];

      for (const p of passes) {
        let tries = 0, added = 0;
        while (added < p.count && tries < p.count * 32 && dots.length < maxDots) {
          tries++;
          const px = rng() * mw;
          const py = rng() * mh;
          if (!isInside(px, py)) continue;
          const r = p.rMin + rng() * (p.rMax - p.rMin);

          // Check border clearance on 4 cardinal points so counter hole (like inside A) stays razor-sharp!
          if (r > 5.0) {
            const probe = r * 0.62;
            if (!isInside(px - probe, py) || !isInside(px + probe, py) ||
                !isInside(px, py - probe) || !isInside(px, py + probe)) {
              continue;
            }
          }

          let crowded = false;
          for (let j = 0; j < dots.length; j++) {
            const d = dots[j]!;
            const dx = px - d.nx * mw;
            const dy = py - d.ny * mh;
            const minDist = (r + d.r) * p.overlap;
            if (dx * dx + dy * dy < minDist * minDist) {
              crowded = true;
              break;
            }
          }
          if (crowded) continue;

          // Start scattered outward slightly for energetic entry burst on new word
          const ang = Math.atan2(py - mh * 0.5, px - mw * 0.5) + (rng() - 0.5) * 0.4;
          const burst = 0.06 + rng() * 0.12;
          dots.push({
            nx: px / mw,
            ny: py / mh,
            x: px / mw + Math.cos(ang) * burst,
            y: py / mh + Math.sin(ang) * burst,
            vx: Math.cos(ang) * burst * 2.4,
            vy: Math.sin(ang) * burst * 2.4,
            r,
            phase: rng() * Math.PI * 2,
            freq: 1.6 + rng() * 3.8,
            amp: 0.28 + rng() * 0.95
          });
          added++;
        }
      }
      stippleDots = dots;
    
}

function renderStippleEffect(ctx: CanvasRenderingContext2D, K: KineticCtx, x: number, y: number, w: number, h: number, word: string): void {
      buildStippleField(word);

      const inv = K.invert;
      const t = K.time;
      const beat = K.beatPulse;
      const mid = K.mid;
      const treble = K.treble;

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      {
        ctx.fillStyle = inv ? '#ffffff' : '#000000';
        ctx.fillRect(x, y, w, h);
      }

      const scaleUnit = Math.min(w / 640, h / 360) * 0.96;
      const drawW = 640 * scaleUnit;
      const drawH = 360 * scaleUnit;
      const ox = x + (w - drawW) * 0.5;
      const oy = y + (h - drawH) * 0.5;

      ctx.translate(x + w * 0.5, y + h * 0.5);
      ctx.rotate((K.tilt * Math.PI) / 180);
      ctx.translate(-(x + w * 0.5), -(y + h * 0.5));

      ctx.fillStyle = inv ? '#000000' : '#ffffff';

      const boil = (0.35 + K.speed * 1.05) * (1.0 + beat * 1.1 + treble * 0.65);
      const rippleR = K.stippleRippleAge * 1.35; // expanding wave radius across glyph
      const settle = Math.exp(-K.stippleAge * 6);

      ctx.beginPath();
      for (let i = 0; i < stippleDots.length; i++) {
        const d = stippleDots[i]!;
        const jx = Math.sin(t * d.freq * boil + d.phase) * d.amp * (1.0 + beat * 1.2) * scaleUnit;
        const jy = Math.cos(t * (d.freq * 0.91) * boil + d.phase * 1.3) * d.amp * (1.0 + beat * 1.2) * scaleUnit;
        const px = ox + (d.nx + (d.x - d.nx) * settle) * drawW + jx;
        const py = oy + (d.ny + (d.y - d.ny) * settle) * drawH + jy;

        // Punchy kick-driven outward radius-swell ripple wave
        const distFromCenter = Math.hypot(d.nx - 0.5, d.ny - 0.5);
        const waveBand = Math.exp(-Math.pow((distFromCenter - rippleR) / 0.16, 2)) * (K.stippleRippleAge < 0.85 ? (1.0 - K.stippleRippleAge / 0.85) : 0);
        const radPulse = 0.90 + 0.16 * Math.sin(t * (d.freq * 0.65) + d.phase);
        const pr = Math.max(0.85, d.r * scaleUnit * radPulse * (1.0 + beat * 0.12 + mid * 0.08 + waveBand * 0.42));
        ctx.moveTo(px + pr, py);
        ctx.arc(px, py, pr, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    
}

function buildCubSprayTexture(word: string, invert: boolean): void {
      const cleanWord = (word || 'CUB').trim().toUpperCase() || 'CUB';
      const key = `${cleanWord}|${invert ? 1 : 0}|${FONT_ROUNDED}`;
      if (key === cubCacheKey) return;
      cubCacheKey = key;

      const W = cubCanvas().width;
      const H = cubCanvas().height;

      // Step 1: Draw ultra-chunky rounded tubular monoline glyph mask
      const mask = surface(2, 2);
      mask.width = W;
      mask.height = H;
      const mctx = mask.getContext('2d')!;
      mctx.clearRect(0, 0, W, H);
      mctx.fillStyle = '#000000';
      mctx.strokeStyle = '#000000';
      mctx.lineJoin = 'round';
      mctx.lineCap = 'round';
      mctx.textAlign = 'center';
      mctx.textBaseline = 'middle';

      const words = cleanWord.split(/\s+/).filter(Boolean);
      let lines = [cleanWord];
      if (cleanWord.length > 9 && words.length >= 2) {
        const mid = Math.ceil(words.length * 0.5);
        lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
      }
      const baseSize = lines.length === 1 ? 215 : 132;
      mctx.font = `700 ${baseSize}px ${FONT_ROUNDED}`;
      const widest = Math.max(...lines.map((l) => mctx.measureText(l).width), 40);
      const fitScale = Math.min(1.14, (W * 0.72) / widest);
      const finalPx = Math.max(48, Math.round(baseSize * fitScale));
      mctx.font = `700 ${finalPx}px ${FONT_ROUNDED}`;
      mctx.lineWidth = Math.max(3.5, finalPx * 0.052);
      const lineH = finalPx * 1.02;
      const startY = H * 0.52 - ((lines.length - 1) * lineH) * 0.5;
      lines.forEach((l, idx) => {
        mctx.strokeText(l, W * 0.5, startY + idx * lineH);
        mctx.fillText(l, W * 0.5, startY + idx * lineH);
      });

      // Step 2: Compose silky multi-layer feathered airbrush mist (zero harsh speckles!)
      cubCtx().clearRect(0, 0, W, H);

      const inkRgb = invert ? '244, 244, 246' : '29, 27, 30';
      const tintColor = (rgb: string, alpha: number) => `rgba(${rgb}, ${alpha})`;

      // Subtle washed-out atmospheric overspray veil softly melting word into wall
      const veil = cubCtx().createRadialGradient(W * 0.5, H * 0.5, H * 0.08, W * 0.5, H * 0.5, W * 0.46);
      veil.addColorStop(0, tintColor(inkRgb, invert ? 0.14 : 0.075));
      veil.addColorStop(0.6, tintColor(inkRgb, invert ? 0.05 : 0.025));
      veil.addColorStop(1, tintColor(inkRgb, 0.0));
      cubCtx().fillStyle = veil;
      cubCtx().fillRect(0, 0, W, H);

      // Create clean tinted copy of mask for silky blur layers
      const tinted = surface(2, 2);
      tinted.width = W;
      tinted.height = H;
      const tctx = tinted.getContext('2d')!;
      tctx.drawImage(mask, 0, 0);
      tctx.globalCompositeOperation = 'source-in';
      const coreGrad = tctx.createLinearGradient(0, H * 0.24, 0, H * 0.78);
      if (invert) {
        coreGrad.addColorStop(0, '#dcdce2');
        coreGrad.addColorStop(0.55, '#f0f0f4');
        coreGrad.addColorStop(1, '#ffffff');
      } else {
        coreGrad.addColorStop(0, '#363338'); // slightly washed matte top
        coreGrad.addColorStop(0.55, '#211f23');
        coreGrad.addColorStop(1, '#19171a'); // grounded velvet charcoal base
      }
      tctx.fillStyle = coreGrad;
      tctx.fillRect(0, 0, W, H);
      tctx.globalCompositeOperation = 'source-over';

      // Seamless layered Gaussian airbrush bloom (wide soft -> medium -> tight feather -> velvety core)
      cubCtx().save();
      cubCtx().filter = 'blur(22px)';
      cubCtx().globalAlpha = 0.26;
      cubCtx().drawImage(tinted, 0, 0);

      cubCtx().filter = 'blur(11px)';
      cubCtx().globalAlpha = 0.34;
      cubCtx().drawImage(tinted, 0, 0);

      cubCtx().filter = 'blur(4.5px)';
      cubCtx().globalAlpha = 0.56;
      cubCtx().drawImage(tinted, 0, 0);

      cubCtx().filter = 'blur(1.4px)';
      cubCtx().globalAlpha = 0.88;
      cubCtx().drawImage(tinted, 0, 0);
      cubCtx().restore();

      // Step 3: Ultra-fine velvety micro-grain overlay (barely perceptible silkiness, never harsh dots!)
      const img = cubCtx().getImageData(0, 0, W, H);
      const d = img.data;
      const rng = mulberry32(cleanWord.split('').reduce((a, c) => a * 37 + c.charCodeAt(0), 4219));
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3]!;
        if (a < 6) continue;
        // Gentle +/- 12 alpha micro-mist texture for authentic airbrush tooth
        const jitter = (rng() - 0.5) * (a > 180 ? 22 : 34);
        d[i + 3] = Math.max(0, Math.min(255, Math.round(a + jitter)));
      }
      cubCtx().putImageData(img, 0, 0);
    
}

function renderCubEffect(ctx: CanvasRenderingContext2D, K: KineticCtx, x: number, y: number, w: number, h: number, word: string): void {
      const inv = K.invert;
      const t = K.time;
      const beat = K.beatPulse;
      buildCubSprayTexture(word, inv);

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      // Gallery-white #ffffff background (pitch-black #0a0a0c when inverted!)
      {
        ctx.fillStyle = inv ? '#0a0a0c' : '#ffffff';
        ctx.fillRect(x, y, w, h);
      }

      const scaleUnit = Math.min(w / 640, h / 360) * (0.94 + beat * 0.035);
      const drawW = 640 * scaleUnit;
      const drawH = 360 * scaleUnit;
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;

      ctx.translate(cx, cy);
      ctx.rotate((K.tilt * Math.PI) / 180);

      // Beat-reactive aerosol bloom pass
      if (beat > 0.08) {
        ctx.save();
        ctx.globalAlpha = beat * 0.22;
        const swell = 1.0 + beat * 0.032;
        ctx.drawImage(cubCanvas(), -drawW * 0.5 * swell, -drawH * 0.5 * swell, drawW * swell, drawH * swell);
        ctx.restore();
      }

      // Core crisp granular spray-paint buffer
      ctx.drawImage(cubCanvas(), -drawW * 0.5, -drawH * 0.5, drawW, drawH);

      // Live boiling peripheral micro-mist specks synced to beat
      ctx.fillStyle = inv ? '#f4f4f6' : '#1d1a1e';
      const mistBoost = 1.0 + beat * 1.4;
      for (let i = 0; i < mistPuffs.length; i++) {
        const p = mistPuffs[i]!;
        const mx = p.ox * drawW + Math.sin(t * p.spd + p.phase) * 3.5 * scaleUnit * mistBoost;
        const my = p.oy * drawH + Math.cos(t * p.spd * 0.8 + p.phase) * 3.0 * scaleUnit * mistBoost;
        ctx.globalAlpha = (0.045 + 0.045 * Math.sin(t * 2.2 + p.phase)) * (0.75 + beat * 0.8);
        const mr = p.r * scaleUnit * (0.85 + beat * 0.35);
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1.0;

      ctx.restore();
    
}

/** ROLLIN' WebGL2 engine (guarded; the Canvas2D slice barrel is the fallback). */
interface RollinGLState {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
  texLead: WebGLTexture | null;
  texBg: WebGLTexture | null;
  texAtlas: WebGLTexture | null;
  leadKey: string;
  atlasKey: string;
}

let rollinGL: RollinGLState | null = null;
let rollinGLFailed = false;
let band2dKey = '';

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createTex(gl: WebGL2RenderingContext, srcCanvas: HTMLCanvasElement): WebGLTexture | null {
  const t = gl.createTexture();
  if (!t) return null;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}

function updateTex(gl: WebGL2RenderingContext, tex: WebGLTexture | null, srcCanvas: HTMLCanvasElement): void {
  if (!tex) return;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
  gl.generateMipmap(gl.TEXTURE_2D);
}

function ensureRollinGL(w: number, h: number): RollinGLState | null {
  if (rollinGLFailed) return null;
  const cw = Math.max(2, Math.round(w));
  const ch = Math.max(2, Math.round(h));
  if (rollinGL) {
    if (rollinGL.canvas.width !== cw || rollinGL.canvas.height !== ch) {
      rollinGL.canvas.width = cw;
      rollinGL.canvas.height = ch;
    }
    return rollinGL;
  }
  try {
    const canvas = surface(cw, ch);
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      rollinGLFailed = true;
      return null;
    }
    const vs = compileShader(gl, gl.VERTEX_SHADER, KINETIC_VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, KINETIC_FRAG_SRC);
    const program = gl.createProgram();
    if (!vs || !fs || !program) {
      rollinGLFailed = true;
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      rollinGLFailed = true;
      return null;
    }
    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const names = [
      'uTexLead', 'uTexBg', 'uTexAtlas', 'uAtlasMode', 'uAtlasSlots', 'uResolution', 'uPhase',
      'uRows', 'uBulge', 'uTilt', 'uInvert', 'uBandGap', 'uBarrelW', 'uBarrelH', 'uAltRows',
      'uHasBgImage', 'uBeatSwell',
    ];
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const n of names) uniforms[n] = gl.getUniformLocation(program, n);

    const texLead = createTex(gl, leadCanvas());
    const texBg = createTex(gl, bgCanvas());
    const texAtlas = createTex(gl, atlasCanvas());
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texLead);
    gl.uniform1i(uniforms.uTexLead!, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texBg);
    gl.uniform1i(uniforms.uTexBg!, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, texAtlas);
    gl.uniform1i(uniforms.uTexAtlas!, 2);
    gl.uniform1f(uniforms.uAtlasSlots!, ATLAS_SLOTS);

    rollinGL = { canvas, gl, program, uniforms, texLead, texBg, texAtlas, leadKey: '', atlasKey: '' };
    return rollinGL;
  } catch {
    rollinGLFailed = true;
    return null;
  }
}

function buildAtlasCanvas(seq: string[]): void {
  const tmp = atlasSlotTmp();
  const tctx = tmp.getContext('2d')!;
  const actx = atlasCanvas().getContext('2d')!;
  for (let i = 0; i < ATLAS_SLOTS; i++) {
    drawChunkyLyricBand(tctx, seq[i] ?? seq[8] ?? '', false);
    actx.drawImage(tmp, 0, i * ATLAS_SLOT_H);
  }
}

function drawRollin(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  K: KineticCtx,
  text: string,
  bgVocal: string,
  previousLines: string[],
  nextLines: string[],
  lineProgress: number,
): void {
  const seq: string[] = new Array<string>(ATLAS_SLOTS).fill(text);
  let hasNeighbors = false;
  nextLines.slice(0, 7).forEach((t, i) => {
    seq[9 + i] = t;
    hasNeighbors = true;
  });
  previousLines.slice(0, 8).forEach((t, i) => {
    seq[7 - i] = t;
    hasNeighbors = true;
  });
  const atlasMode = hasNeighbors;
  const leadKey = `${text}|${bgVocal}`;
  const atlasKey = atlasMode ? seq.join('|') : '';

  const glState = ensureRollinGL(w, h);
  if (glState && glState.leadKey !== leadKey) {
    drawChunkyLyricBand(leadCanvas().getContext('2d')!, text, false);
    drawChunkyLyricBand(bgCanvas().getContext('2d')!, bgVocal || "(KEEP ROLLIN')", true);
    updateTex(glState.gl, glState.texLead, leadCanvas());
    updateTex(glState.gl, glState.texBg, bgCanvas());
    glState.leadKey = leadKey;
  }
  if (glState && atlasMode && glState.atlasKey !== atlasKey) {
    buildAtlasCanvas(seq);
    updateTex(glState.gl, glState.texAtlas, atlasCanvas());
    glState.atlasKey = atlasKey;
  }

  if (!glState) {
    // The 2D barrel shares the band canvases with the GL path.
    if (band2dKey !== leadKey) {
      drawChunkyLyricBand(leadCanvas().getContext('2d')!, text, false);
      drawChunkyLyricBand(bgCanvas().getContext('2d')!, bgVocal || "(KEEP ROLLIN')", true);
      band2dKey = leadKey;
    }
    renderRollinBarrel2D(ctx, K, w, h);
    return;
  }

  const gl = glState.gl;
  gl.viewport(0, 0, glState.canvas.width, glState.canvas.height);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(glState.program);
  if (glState.uniforms.uResolution) gl.uniform2f(glState.uniforms.uResolution, glState.canvas.width, glState.canvas.height);
  let stepRoll = 0;
  if (atlasMode && lineProgress > 0.78) {
    const u = (lineProgress - 0.78) / 0.22;
    stepRoll = u * u * (3.0 - 2.0 * u);
  }
  const effectivePhase = atlasMode ? 0.5 - stepRoll : K.phase;
  const u = glState.uniforms;
  if (u.uAtlasMode) gl.uniform1f(u.uAtlasMode, atlasMode ? 1 : 0);
  if (u.uPhase) gl.uniform1f(u.uPhase, effectivePhase);
  if (u.uRows) gl.uniform1f(u.uRows, K.rows);
  if (u.uBulge) gl.uniform1f(u.uBulge, K.bulge);
  if (u.uTilt) gl.uniform1f(u.uTilt, (K.tilt * Math.PI) / 180);
  if (u.uInvert) gl.uniform1f(u.uInvert, K.invert ? 1 : 0);
  if (u.uBandGap) gl.uniform1f(u.uBandGap, K.bandGap);
  if (u.uBarrelW) gl.uniform1f(u.uBarrelW, K.barrelWidth);
  if (u.uBarrelH) gl.uniform1f(u.uBarrelH, K.barrelHeight);
  if (u.uAltRows) gl.uniform1f(u.uAltRows, K.altRows ? 1 : 0);
  if (u.uHasBgImage) gl.uniform1f(u.uHasBgImage, 0);
  if (u.uBeatSwell) gl.uniform1f(u.uBeatSwell, K.beatPulse);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  ctx.drawImage(glState.canvas, 0, 0, w, h);
}

function wordCount(s: string): number {
  return (s || '').trim().split(/\s+/).filter(Boolean).length;
}

type KineticKind = 'rollin' | 'hello' | 'boom' | 'stipple' | 'cub';

interface KineticKindDef {
  kind: KineticKind;
  name: string;
  description: string;
  font: string;
  previewCycle: number;
}

const KINETIC_KINDS: KineticKindDef[] = [
  {
    kind: 'rollin', name: "Kinetic Rollin'", font: FONT_BARREL, previewCycle: 8,
    description: 'The 3D barrel: chunky lyric rows wrap a WebGL2 cylinder (Canvas2D fallback), step-rolling so the sung line locks at the bright equator while neighbouring lines fade toward the poles.',
  },
  {
    kind: 'hello', name: 'Kinetic Hello', font: FONT_CONDENSED, previewCycle: 6,
    description: 'Razor-tight neon-red phosphor type with a six-tap smear, treble flicker and a fast crossfade between lines.',
  },
  {
    kind: 'boom', name: 'Kinetic Boom', font: FONT_CONDENSED, previewCycle: 6,
    description: 'Distressed white ink streaks swirl behind condensed type — every third word hollow — framed by a four-edge scrolling ticker.',
  },
  {
    kind: 'stipple', name: 'Kinetic Stipple', font: FONT_BARREL, previewCycle: 6,
    description: 'Up to 920 variable-radius white dots pack the glyph, bursting outward on each new line and springing back with a kick-driven ripple wave.',
  },
  {
    kind: 'cub', name: 'Kinetic Cub', font: FONT_ROUNDED, previewCycle: 6,
    description: 'Chunky rounded letters sprayed in charcoal aerosol: layered Gaussian mist, velvety micro-grain and boiling overspray specks.',
  },
];

function kineticControls(kind: KineticKind): ControlDefinition[] {
  const tilt: ControlDefinition = { key: 'tilt', label: 'Tilt', type: 'slider', min: -28, max: 28, step: 0.5, default: 0, group: 'Motion' };
  const size: ControlDefinition = { key: 'size', label: 'Size', type: 'slider', min: 0.55, max: 1.45, step: 0.01, default: 1, group: 'Type' };
  const beat: ControlDefinition = { key: 'beat', label: 'Audio beat', type: 'switch', default: true, group: 'Motion' };
  const invert: ControlDefinition = { key: 'invert', label: 'Invert', type: 'switch', default: false, group: 'Stage' };
  const speed: ControlDefinition = { key: 'speed', label: 'Scroll speed', type: 'slider', min: 0, max: 2.5, step: 0.05, default: 0.55, group: 'Motion' };
  switch (kind) {
    case 'rollin':
      return [
        { key: 'bgVocal', label: 'BG vocal (even rows)', type: 'text', default: '', group: 'Artwork' },
        speed,
        { key: 'bulge', label: 'Barrel bulge', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.56, group: 'Motion' },
        { key: 'rows', label: 'Barrel rows', type: 'slider', min: 6, max: 20, step: 1, default: 12, group: 'Motion' },
        tilt, size, beat, invert,
      ];
    case 'hello':
      return [
        { key: 'smear', label: 'Phosphor smear', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.56, group: 'Motion' },
        tilt, size, beat, invert,
      ];
    case 'boom':
      return [
        { key: 'bgVocal', label: 'Ticker text', type: 'text', default: '', group: 'Artwork' },
        speed, tilt, size, beat, invert,
      ];
    case 'stipple':
      return [speed, tilt, size, beat, invert];
    case 'cub':
      return [tilt, size, beat, invert];
  }
}

function makeKineticEffect(def: KineticKindDef): LyricRenderer {
  const controls = kineticControls(def.kind);
  return {
    kind: 'lyric',
    id: `kinetic-${def.kind}`,
    name: def.name,
    description: def.description,
    category: 'Typography',
    previewCycle: def.previewCycle,
    wordSync: true,
    fontStack: def.font,
    controls,
    defaultConfig: configFromControls(controls),
    draw(frame) {
      const { ctx, width: w, height: h } = frame;
      const text = (frame.line.text || '').trim();
      if (!text || frame.line.upcoming) return;
      ensureStackLoaded(FONT_BARREL);
      ensureStackLoaded(FONT_CONDENSED);
      ensureStackLoaded(FONT_ROUNDED);

      const inv = readBoolean(frame.config, 'invert', false);
      const speedV = readNumber(frame.config, 'speed', 0.55);
      const beatOn = readBoolean(frame.config, 'beat', true) && !frame.reduceMotion;
      const beatPulse = beatOn ? clamp(frame.audio.beat * 0.8 + frame.audio.bass * 0.35, 0, 1) : 0;
      const tAbs = frame.reduceMotion ? 0 : frame.time;
      const elapsedLine = frame.reduceMotion ? 9 : Math.max(0, frame.time - frame.line.startMs / 1000);
      const prevText = (frame.line.previousText || '').trim();
      const historyTexts = (frame.line.history ?? []).map((row) => row.text);
      const lyricsCues = [...historyTexts, text].map((lead) => ({ lead }));
      const baseWords = historyTexts.reduce((sum, t) => sum + wordCount(t), 0);

      const K: KineticCtx = {
        time: tAbs * (0.45 + speedV * 0.85),
        speed: speedV,
        bulge: def.kind === 'hello' ? readNumber(frame.config, 'smear', 0.56) : readNumber(frame.config, 'bulge', 0.56),
        rows: readNumber(frame.config, 'rows', 12),
        tilt: readNumber(frame.config, 'tilt', 0),
        invert: inv,
        altRows: false,
        bandGap: 0.082,
        barrelWidth: 0.625,
        barrelHeight: 0.96,
        beatPulse,
        mid: frame.audio.mid,
        treble: frame.audio.treble,
        phase: tAbs * speedV,
        autoSync: true,
        lyricsCues,
        activeCueIdx: historyTexts.length,
        helloPrevWord: prevText.toUpperCase(),
        helloTrans: clamp(elapsedLine / 0.16, 0, 1),
        boomPrevWord: prevText.toUpperCase(),
        boomTrans: clamp(elapsedLine / 0.18, 0, 1),
        boomPrevBaseWordIdx: Math.max(0, baseWords - wordCount(prevText)),
        stippleRippleAge: elapsedLine,
        stippleAge: elapsedLine,
      };
      const bgVocal = readString(frame.config, 'bgVocal', '');
      const size = readNumber(frame.config, 'size', 1);

      ctx.save();
      ctx.fillStyle = def.kind === 'cub' ? (inv ? '#0a0a0c' : '#ffffff') : inv ? '#ffffff' : '#000000';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(size, size);
      ctx.translate(-w * 0.5, -h * 0.5);
      switch (def.kind) {
        case 'hello':
          renderHelloEffect(ctx, K, 0, 0, w, h, text);
          break;
        case 'boom':
          renderBoomEffect(ctx, K, 0, 0, w, h, text, bgVocal);
          break;
        case 'stipple':
          renderStippleEffect(ctx, K, 0, 0, w, h, text);
          break;
        case 'cub':
          renderCubEffect(ctx, K, 0, 0, w, h, text);
          break;
        case 'rollin':
        default:
          drawRollin(
            ctx, w, h, K, text, bgVocal,
            frame.line.previousLines ?? [],
            frame.line.nextLines ?? [],
            frame.line.progress ?? 0,
          );
          break;
      }
      ctx.restore();
    },
  };
}

/** The five Kinetic studio engines as standalone lyric effects. */
export const KINETIC_5_EFFECTS: LyricRenderer[] = KINETIC_KINDS.map(makeKineticEffect);
