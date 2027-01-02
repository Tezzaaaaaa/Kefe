/**
 * Frame builders for catalogue previews.
 *
 * These use the real renderers with a clearly-labelled demo line and an idle
 * signal. They are previews, not exports.
 */
import type { TypographySettings } from '@/domain/project';
import type { AudioBands, BackgroundRenderer, LyricRenderer, VisualiserRenderer } from '@/engine/contracts';
import type { LyricView } from '@/engine/contracts';
import { defaultTypography } from '@/domain/project';
import { ensureStackLoaded, fontStackFor } from '@/features/typography/fonts';
import { applyStageFinish } from '@/engine/finish';
import { drawKineticMotion, getMotionSurface, type KineticMotionDefinition } from '@/engine/motions';
import { SPECIMEN_FIT } from './effectCatalogueMeta';

const DEMO_LINE = 'Hold the light';
const DEMO_NEXT = 'until it answers';
/** Prior lines the demo stage shows stack-aware treatments, as on a real pad. */
const DEMO_HISTORY = ['a note in the margin', 'some static hum', 'the room goes quiet', 'and the tape runs on'].map((text, index) => ({
  text,
  startMs: index * -2000,
  endMs: (index + 1) * -2000,
}));

function demoBands(time: number): AudioBands {
  const pulse = 0.35 + 0.35 * Math.sin(time * 2.2);
  const spectrum = Array.from({ length: 32 }, (_, index) => {
    const shape = Math.sin((index / 32) * Math.PI);
    return Math.max(0, shape * (0.25 + pulse * 0.55) * (0.6 + 0.4 * Math.sin(time * 1.7 + index * 0.5)));
  });
  return {
    level: 0.2 + pulse * 0.2,
    bass: 0.25 + pulse * 0.3,
    mid: 0.15 + pulse * 0.2,
    treble: 0.1 + pulse * 0.1,
    beat: Math.max(0, Math.sin(time * 3.1)) ** 8,
    spectrum,
    wave: Array.from({ length: 128 }, (_, index) => {
      const carrier = Math.sin(index * 0.17 + time * 2.4) * 0.62 + Math.sin(index * 0.43 - time * 1.3) * 0.24;
      const envelope = 0.55 + 0.45 * Math.sin((index / 128) * Math.PI);
      return 0.5 + carrier * envelope * (0.1 + pulse * 0.16);
    }),
  };
}

function demoLine(time: number, cycle: number, text: string = DEMO_LINE): LyricView {
  const progress = (time % cycle) / cycle;
  return {
    text,
    previousText: 'Static hum',
    nextText: DEMO_NEXT,
    history: DEMO_HISTORY,
    index: 1,
    progress,
    startMs: 0,
    endMs: cycle * 1000,
    hasLyrics: true,
    upcoming: false,
  };
}


/* ------------------------------------------------ premium preview showpieces */

/**
 * Bespoke catalogue presentations for treatments that paint no stage of their
 * own and read as flat type on the generic demo backdrop. Each showpiece
 * layers a thematic, animated stage behind the untouched effect, presents it
 * in poster typography with a showcase line, and loops on the effect's own
 * `previewCycle`. Nothing here changes how the effect behaves in a project:
 * the renderer still receives the same frame shape, only with this
 * presentation's typography, line and backdrop behind it.
 */
interface PreviewShowpiece {
  /** Showcase lyric line, sized and coloured to flatter the motion. */
  line: string;
  /** Thumbnail loop length; mirrors the renderer's `previewCycle`. */
  cycle: number;
  typography: Partial<TypographySettings>;
  /** Animated premium stage, painted after the clean demo backdrop. */
  backdrop?: (ctx: CanvasRenderingContext2D, width: number, height: number, time: number) => void;
  /**
   * Foreground frame graphics painted after the effect itself. For
   * treatments that paint their own full stage (a backdrop behind them would
   * be covered), the premium presentation lives in the margins instead.
   */
  overlay?: (ctx: CanvasRenderingContext2D, width: number, height: number, time: number) => void;
}

/** Deterministic 0..1 hash so preview frames never shimmer between visits. */
function showHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Soft radial glow pool. */
function showGlow(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, colour: string): void {
  const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  gradient.addColorStop(0, colour);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Drifting, twinkling motes rising through the frame (deterministic). */
function showParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  count: number,
  colours: string[],
  speed: number,
): void {
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const drift = showHash(i * 3 + 1) * height - time * speed * (0.4 + showHash(i * 5 + 2));
    const y = ((drift % height) + height) % height;
    const x = showHash(i * 7 + 3) * width + Math.sin(time * 0.6 + i * 1.7) * 5;
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * (0.8 + showHash(i * 11)) + i * 2.3));
    ctx.globalAlpha = (0.1 + 0.5 * twinkle * showHash(i * 13 + 4));
    ctx.fillStyle = colours[i % colours.length]!;
    ctx.beginPath();
    ctx.arc(x, y, 0.7 + showHash(i * 17 + 6) * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Rotating sunburst wedges behind the type. */
function showRays(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  count: number,
  rotation: number,
  colourA: string,
  colourB: string,
): void {
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const a0 = rotation + (i / count) * Math.PI * 2;
    const a1 = rotation + ((i + 1) / count) * Math.PI * 2;
    ctx.fillStyle = i % 2 === 0 ? colourA : colourB;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** A fading spotlight cone from an apex to a pool on the stage. */
function showSpotlight(
  ctx: CanvasRenderingContext2D,
  apexX: number,
  apexY: number,
  baseX: number,
  baseY: number,
  halfWidth: number,
  colour: string,
): void {
  const gradient = ctx.createLinearGradient(apexX, apexY, baseX, baseY);
  gradient.addColorStop(0, colour);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(apexX, apexY);
  ctx.lineTo(baseX - halfWidth, baseY);
  ctx.lineTo(baseX + halfWidth, baseY);
  ctx.closePath();
  ctx.fill();
}

/** Fading halftone dot fields in opposite corners. */
function showHalftone(ctx: CanvasRenderingContext2D, width: number, height: number, colour: string): void {
  const spacing = Math.max(13, width * 0.034);
  ctx.save();
  ctx.fillStyle = colour;
  for (let gy = 0; gy < height / spacing; gy += 1) {
    for (let gx = 0; gx < width / spacing; gx += 1) {
      const x = gx * spacing + spacing / 2;
      const y = gy * spacing + spacing / 2;
      const inTopLeft = x < width * 0.3 && y < height * 0.42;
      const inBottomRight = x > width * 0.7 && y > height * 0.58;
      if (!inTopLeft && !inBottomRight) continue;
      const fade = inTopLeft
        ? 1 - (x / (width * 0.3) + y / (height * 0.42)) / 2
        : 1 - ((width - x) / (width * 0.3) + (height - y) / (height * 0.42)) / 2;
      ctx.globalAlpha = Math.max(0, fade) * 0.55;
      ctx.beginPath();
      ctx.arc(x, y, 0.9 + fade * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Choreography: a premiere stage — crossing spotlights over a lit floor. */
function choreographyBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  showGlow(ctx, w * (0.3 + 0.05 * Math.sin(time * 0.4)), h * 0.45, w * 0.42, 'rgba(139,92,246,0.20)');
  showGlow(ctx, w * (0.72 + 0.05 * Math.cos(time * 0.33)), h * 0.5, w * 0.36, 'rgba(245,158,11,0.13)');
  ctx.restore();
  showSpotlight(ctx, w * 0.16, -h * 0.05, w * 0.5, h * 0.72, w * 0.17, 'rgba(196,181,253,0.13)');
  showSpotlight(ctx, w * 0.84, -h * 0.05, w * 0.52, h * 0.72, w * 0.14, 'rgba(252,211,77,0.09)');
  // Lit stage floor.
  ctx.save();
  ctx.fillStyle = 'rgba(167,139,250,0.10)';
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.74, w * 0.34, h * 0.045, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(196,181,253,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.74, w * 0.34, h * 0.045, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  showParticles(ctx, w, h, time, 42, ['#ddd6fe', '#fde68a', '#ffffff'], 10);
}

/** Flight Path: night sky with a dotted swoop route and comets along it. */
function flightPathBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  showGlow(ctx, w * 0.5, h * 0.42, w * 0.5, 'rgba(56,189,248,0.13)');
  showGlow(ctx, w * 0.2, h * 0.7, w * 0.3, 'rgba(99,102,241,0.16)');
  ctx.restore();
  showParticles(ctx, w, h, time, 85, ['#ffffff', '#bae6fd', '#c7d2fe'], 3);
  // The dotted route the letters will fly, echoed as a stage graphic.
  const p0 = { x: -w * 0.04, y: h * 0.8 };
  const p1 = { x: w * 0.32, y: h * 0.08 };
  const p2 = { x: w * 0.66, y: h * 0.94 };
  const p3 = { x: w * 1.04, y: h * 0.22 };
  ctx.save();
  const route = ctx.createLinearGradient(0, 0, w, 0);
  route.addColorStop(0, 'rgba(56,189,248,0)');
  route.addColorStop(0.25, 'rgba(56,189,248,0.4)');
  route.addColorStop(0.75, 'rgba(167,139,250,0.3)');
  route.addColorStop(1, 'rgba(167,139,250,0)');
  ctx.strokeStyle = route;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([0.5, 9]);
  ctx.lineDashOffset = -time * 26;
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Comets travelling the same curve.
  for (let k = 0; k < 3; k += 1) {
    const u = (time * 0.14 + k / 3) % 1;
    const v = 1 - u;
    const x = v ** 3 * p0.x + 3 * v * v * u * p1.x + 3 * v * u * u * p2.x + u ** 3 * p3.x;
    const y = v ** 3 * p0.y + 3 * v * v * u * p1.y + 3 * v * u * u * p2.y + u ** 3 * p3.y;
    showGlow(ctx, x, y, Math.max(9, w * 0.02), k % 2 === 0 ? 'rgba(125,211,252,0.55)' : 'rgba(196,181,253,0.5)');
  }
  ctx.restore();
}

/** Trampoline: arena spotlight over a glowing spring-bed platform. */
function trampolineBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  showGlow(ctx, w * 0.5, h * 0.42, w * 0.44, 'rgba(251,113,133,0.15)');
  showGlow(ctx, w * 0.78, h * 0.3, w * 0.26, 'rgba(251,146,60,0.10)');
  ctx.restore();
  showSpotlight(ctx, w / 2, -h * 0.06, w / 2, h * 0.74, w * 0.3, 'rgba(254,205,211,0.11)');
  // The spring bed the letters land on.
  const cx = w / 2;
  const cy = h * 0.72;
  const rx = w * 0.31;
  const ry = h * 0.055;
  ctx.save();
  ctx.fillStyle = 'rgba(251,113,133,0.08)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(251,113,133,0.22)';
  ctx.lineWidth = 1;
  for (let i = -6; i <= 6; i += 1) {
    const dx = (i / 6) * rx * 0.88;
    const dy = ry * 0.8 * Math.sqrt(Math.max(0, 1 - (dx / rx) ** 2));
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy - dy);
    ctx.lineTo(cx + dx, cy + dy);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(253,164,175,0.65)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  showParticles(ctx, w, h, time, 46, ['#fecdd3', '#fed7aa', '#ffffff'], 13);
}

/** Reflow: stacked poster sheets behind the oversized type block. */
function reflowBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  showGlow(ctx, w * 0.36, h * 0.4, w * 0.4, 'rgba(45,212,191,0.14)');
  showGlow(ctx, w * 0.72, h * 0.62, w * 0.34, 'rgba(250,204,21,0.10)');
  ctx.restore();
  const sheets: Array<[number, string, string]> = [
    [-0.045, 'rgba(45,212,191,0.05)', 'rgba(45,212,191,0.30)'],
    [0.032, 'rgba(250,204,21,0.04)', 'rgba(250,204,21,0.24)'],
    [-0.014, 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0.16)'],
  ];
  ctx.save();
  sheets.forEach(([angle, fill, edge], index) => {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(angle + Math.sin(time * 0.3 + index * 2) * 0.004);
    const sw = w * (0.6 + index * 0.035);
    const sh = h * (0.52 + index * 0.05);
    ctx.fillStyle = fill;
    ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  });
  ctx.restore();
  showHalftone(ctx, w, h, '#99f6e4');
  showParticles(ctx, w, h, time, 30, ['#ccfbf1', '#fef08a', '#ffffff'], 8);
}

/** Mosaic: a faint tile wall with tiles lighting up behind the type. */
function mosaicBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  showGlow(ctx, w * 0.5, h * 0.48, w * 0.46, 'rgba(167,139,250,0.16)');
  showGlow(ctx, w * 0.18, h * 0.25, w * 0.28, 'rgba(34,211,238,0.08)');
  ctx.restore();
  const cell = Math.max(16, w / 27);
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const bucket = Math.floor(time * 1.4);
  ctx.save();
  ctx.strokeStyle = 'rgba(196,181,253,0.09)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 0; c <= cols; c += 1) {
    ctx.moveTo(c * cell, 0);
    ctx.lineTo(c * cell, h);
  }
  for (let r = 0; r <= rows; r += 1) {
    ctx.moveTo(0, r * cell);
    ctx.lineTo(w, r * cell);
  }
  ctx.stroke();
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const spark = showHash(c * 31 + r * 17 + bucket * 101);
      if (spark < 0.86) continue;
      ctx.fillStyle = (c + r) % 3 === 0 ? 'rgba(34,211,238,0.16)' : 'rgba(167,139,250,0.20)';
      ctx.fillRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2);
    }
  }
  ctx.restore();
  showParticles(ctx, w, h, time, 26, ['#ddd6fe', '#a5f3fc', '#ffffff'], 7);
}

/** Blowout: detonation rays, shockwave rings and rising embers. */
function blowoutBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  const cx = w / 2;
  const cy = h * 0.5;
  showRays(ctx, cx, cy, Math.hypot(w, h) * 0.55, 24, time * 0.04, 'rgba(255,92,51,0.055)', 'rgba(255,92,51,0.018)');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const pulse = 0.16 + 0.05 * Math.sin(time * 3.2);
  showGlow(ctx, cx, cy, w * 0.42, `rgba(255,92,51,${pulse.toFixed(3)})`);
  showGlow(ctx, cx, cy, w * 0.2, 'rgba(251,191,36,0.14)');
  ctx.restore();
  // Expanding shockwave rings.
  ctx.save();
  for (let k = 0; k < 2; k += 1) {
    const reach = w * 0.46;
    const r = ((time * w * 0.09 + k * reach * 0.5) % reach) + 4;
    ctx.strokeStyle = `rgba(254,215,170,${((1 - r / reach) * 0.28).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  showParticles(ctx, w, h, time, 55, ['#fdba74', '#fde68a', '#fecaca'], 22);
}

/** Kinetic Pop: pop-art starburst, halftone corners and confetti motes. */
function kineticPopBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  showRays(ctx, w / 2, h * 0.5, Math.hypot(w, h) * 0.52, 28, -time * 0.07, 'rgba(236,72,153,0.05)', 'rgba(250,204,21,0.028)');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  showGlow(ctx, w * 0.42, h * 0.44, w * 0.38, 'rgba(236,72,153,0.16)');
  showGlow(ctx, w * 0.66, h * 0.58, w * 0.3, 'rgba(250,204,21,0.10)');
  ctx.restore();
  showHalftone(ctx, w, h, '#f9a8d4');
  showParticles(ctx, w, h, time, 44, ['#f9a8d4', '#fde68a', '#ffffff', '#93c5fd'], 15);
}


/** Corner brackets for the tech-frame overlays, optionally misregistered. */
function showCorners(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  inset: number,
  len: number,
  colour: string,
  lineWidth: number,
  offX = 0,
  offY = 0,
): void {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  for (const [cx, cy, dx, dy] of [
    [inset, inset, 1, 1],
    [width - inset, inset, -1, 1],
    [inset, height - inset, 1, -1],
    [width - inset, height - inset, -1, -1],
  ] as const) {
    ctx.moveTo(cx + offX + dx * len, cy + offY);
    ctx.lineTo(cx + offX, cy + offY);
    ctx.lineTo(cx + offX, cy + offY + dy * len);
  }
  ctx.stroke();
  ctx.restore();
}

/** Cyber HUD: futuristic console frame — double brackets, ruler ticks, animated level meters and a rotating reticle. */
function cyberHudOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  const inset = Math.max(10, w * 0.028);
  const len = Math.min(w, h) * 0.075;
  showCorners(ctx, w, h, inset, len, 'rgba(251,191,36,0.85)', 2);
  showCorners(ctx, w, h, inset + 5, len * 0.7, 'rgba(34,211,238,0.35)', 1);
  ctx.save();
  // Ruler ticks along the top and bottom edges.
  ctx.lineWidth = 1;
  const step = Math.max(13, w * 0.024);
  let tickIndex = 0;
  for (let x = inset + len; x <= w - inset - len; x += step, tickIndex += 1) {
    const tall = tickIndex % 5 === 0;
    const tickLen = tall ? 9 : 5;
    ctx.strokeStyle = tall ? 'rgba(251,191,36,0.5)' : 'rgba(251,191,36,0.28)';
    ctx.beginPath();
    ctx.moveTo(x, inset);
    ctx.lineTo(x, inset + tickLen);
    ctx.moveTo(x, h - inset);
    ctx.lineTo(x, h - inset - tickLen);
    ctx.stroke();
  }
  // Segmented level meters down both sides, breathing with the demo signal.
  const meter = (x: number, phase: number, on: string, off: string) => {
    const segs = 12;
    const y0 = h * 0.3;
    const stepY = (h * 0.4) / segs;
    const level = Math.round(6 + 3 * Math.sin(time * 1.6 + phase) + 2 * Math.sin(time * 4.1 + phase * 2));
    for (let i = 0; i < segs; i += 1) {
      ctx.fillStyle = i < level ? on : off;
      ctx.fillRect(x, y0 + i * stepY, 5, stepY * 0.52);
    }
  };
  meter(w * 0.035, 0, 'rgba(251,191,36,0.85)', 'rgba(251,191,36,0.14)');
  meter(w * 0.965 - 5, 2.2, 'rgba(34,211,238,0.85)', 'rgba(34,211,238,0.14)');
  // Reticle dead ahead above the plate, its dashed ring slowly turning.
  ctx.save();
  ctx.translate(w / 2, h * 0.17);
  const rr = Math.min(w, h) * 0.032;
  ctx.strokeStyle = 'rgba(34,211,238,0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, rr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([4, 6]);
  ctx.lineDashOffset = -time * 20;
  ctx.beginPath();
  ctx.arc(0, 0, rr * 1.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    ctx.moveTo(dx * rr * 1.15, dy * rr * 1.15);
    ctx.lineTo(dx * rr * 1.65, dy * rr * 1.65);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(34,211,238,0.8)';
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
  ctx.restore();
}

/** Slice: misregistered RGB corner brackets, crackling pixel blocks and edge slice bars. */
function sliceOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  const inset = Math.max(11, w * 0.03);
  const len = Math.min(w, h) * 0.075;
  showCorners(ctx, w, h, inset, len, 'rgba(255,255,255,0.75)', 2, 0, 0);
  showCorners(ctx, w, h, inset, len, 'rgba(0,255,240,0.5)', 1.5, 3, -2);
  showCorners(ctx, w, h, inset, len, 'rgba(255,0,76,0.5)', 1.5, -3, 2);
  const bucket = Math.floor(time * 8);
  ctx.save();
  // Alternating cyan/magenta ruler ticks along the top edge.
  ctx.lineWidth = 1;
  const step = Math.max(13, w * 0.024);
  let tickIndex = 0;
  for (let x = inset + len; x <= w - inset - len; x += step, tickIndex += 1) {
    ctx.strokeStyle = tickIndex % 2 === 0 ? 'rgba(0,255,240,0.4)' : 'rgba(255,0,76,0.4)';
    const tickLen = tickIndex % 5 === 0 ? 9 : 5;
    ctx.beginPath();
    ctx.moveTo(x, inset);
    ctx.lineTo(x, inset + tickLen);
    ctx.stroke();
  }
  // Pixel blocks crackling in the margins, kept mostly clear of the type band.
  const colours = ['#00fff0', '#ff004c', '#f5f5f5'];
  for (let i = 0; i < 36; i += 1) {
    const x = showHash(i * 13 + bucket * 7) * w;
    const y = showHash(i * 29 + bucket * 11) * h;
    if (y > h * 0.3 && y < h * 0.7 && showHash(i * 3 + bucket) > 0.3) continue;
    const size = 2 + showHash(i * 7 + bucket) * 6;
    ctx.globalAlpha = 0.2 + showHash(i * 17 + bucket * 3) * 0.5;
    ctx.fillStyle = colours[i % colours.length]!;
    ctx.fillRect(x, y, size, size * (0.4 + showHash(i * 19 + bucket) * 0.9));
  }
  ctx.globalAlpha = 1;
  // Short slice bars firing in from the left and right edges.
  for (let k = 0; k < 6; k += 1) {
    const fromLeft = k % 2 === 0;
    const y = showHash(k * 17 + bucket * 3) * h;
    const barLen = 18 + showHash(k * 23 + bucket) * 64;
    const x = fromLeft ? 6 : w - 6 - barLen;
    ctx.fillStyle = fromLeft ? 'rgba(0,255,240,0.65)' : 'rgba(255,0,76,0.65)';
    ctx.fillRect(x, y, barLen, 2 + showHash(k * 31 + bucket) * 2);
  }
  ctx.restore();
}

const PREVIEW_SHOWPIECES: Record<string, PreviewShowpiece> = {
  'gsap-choreography': {
    line: 'Make it move',
    cycle: 3.2,
    typography: {
      familyId: 'bricolage-grotesque', weight: 700, sizePct: 10.5, color: '#ffffff', accentColor: '#f59e0b',
      tracking: 0.01, shadow: true, casing: 'upper',
    },
    backdrop: choreographyBackdrop,
  },
  'gsap-flight-path': {
    line: 'Take flight',
    cycle: 4,
    typography: {
      familyId: 'space-grotesk', weight: 700, sizePct: 11, color: '#f0f9ff', accentColor: '#38bdf8',
      tracking: 0.03, shadow: true, casing: 'upper',
    },
    backdrop: flightPathBackdrop,
  },
  'gsap-trampoline': {
    line: 'Bounce back',
    cycle: 3.6,
    typography: {
      familyId: 'poetsen-one', weight: 400, sizePct: 10.5, color: '#ffffff', accentColor: '#fb7185',
      tracking: 0.01, shadow: true, casing: 'upper',
    },
    backdrop: trampolineBackdrop,
  },
  'gsap-reflow': {
    line: 'Hold the light',
    cycle: 4,
    typography: {
      familyId: 'anton', weight: 400, sizePct: 9, color: '#ffffff', accentColor: '#facc15',
      tracking: 0.02, shadow: true, casing: 'upper', lineHeight: 1.02,
    },
    backdrop: reflowBackdrop,
  },
  'gsap-mosaic': {
    line: 'In pieces',
    cycle: 3.2,
    typography: {
      familyId: 'jetbrains-mono', weight: 700, sizePct: 10, color: '#ffffff', accentColor: '#a78bfa',
      tracking: 0.02, shadow: true, casing: 'upper',
    },
    backdrop: mosaicBackdrop,
  },
  'gsap-blowout': {
    line: 'Big bang',
    cycle: 3.4,
    typography: {
      familyId: 'bebas-neue', weight: 400, sizePct: 13, color: '#ffffff', accentColor: '#ff5c33',
      tracking: 0.04, shadow: true, casing: 'upper',
    },
    backdrop: blowoutBackdrop,
  },
  'kinetic-pop': {
    line: 'Make it pop',
    cycle: 2.6,
    typography: {
      familyId: 'mattone', weight: 900, sizePct: 11, color: '#ffffff', accentColor: '#ec4899',
      tracking: 0.01, shadow: true, casing: 'upper',
    },
    backdrop: kineticPopBackdrop,
  },
  'cyber-hud': {
    line: 'System online',
    cycle: 4,
    typography: { accentColor: '#f59e0b' },
    overlay: cyberHudOverlay,
  },
  'slice': {
    line: 'Data breach',
    cycle: 3.6,
    typography: { accentColor: '#22d3ee' },
    overlay: sliceOverlay,
  },
};

/**
 * Sample copy shown on a preview. Every field is optional: an omitted field
 * keeps the default (the treatment's showcase line, M83 and MIDNIGHT CITY),
 * and an empty string hides that line.
 */
export interface PreviewSample {
  line?: string;
  title?: string;
  artist?: string;
}

export function effectPreviewFrame(
  renderer: LyricRenderer,
  time: number,
  typography: TypographySettings = defaultTypography(),
  sample: PreviewSample = {},
) {
  const projectStack = fontStackFor(typography.familyId);
  const showpiece = PREVIEW_SHOWPIECES[renderer.id];
  const fit = SPECIMEN_FIT[renderer.id] ?? 1;
  const baseTypography = showpiece ? { ...typography, ...showpiece.typography } : typography;
  const previewTypography = fit === 1 ? baseTypography : { ...baseTypography, sizePct: baseTypography.sizePct * fit };
  const previewStack = showpiece ? fontStackFor(previewTypography.familyId) : projectStack;
  const sampleLine = sample.line?.trim() ? sample.line.trim() : undefined;
  const lineText = sampleLine ?? showpiece?.line;
  const artist = sample.artist ?? 'M83';
  const title = sample.title ?? 'MIDNIGHT CITY';
  ensureStackLoaded(renderer.fontStack ?? previewStack);
  return (ctx: CanvasRenderingContext2D, width: number, height: number, cycleTime: number) => {
    // The demo stage: a posh, period-quiet backdrop for treatments that paint
    // no stage of their own — deep ink, a whisper of warm sheen and a hairline
    // frame, kept faint enough to never outweigh the lyric type itself.
    const bg = ctx.createRadialGradient(width * 0.38, height * 0.3, 0, width * 0.5, height * 0.5, Math.hypot(width, height) * 0.72);
    bg.addColorStop(0, '#191b22');
    bg.addColorStop(0.55, '#101218');
    bg.addColorStop(1, '#0a0b0f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    const inset = Math.max(6, Math.round(width * 0.022));
    ctx.strokeStyle = 'rgba(201,164,92,0.16)';
    ctx.lineWidth = Math.max(1, Math.round(width * 0.0016));
    ctx.strokeRect(inset + 0.5, inset + 0.5, width - inset * 2 - 1, height - inset * 2 - 1);
    // Corner ticks: a nod to period print framing, deliberately quiet.
    const tick = Math.round(width * 0.014);
    ctx.strokeStyle = 'rgba(201,164,92,0.3)';
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of [
      [inset, inset, 1, 1],
      [width - inset, inset, -1, 1],
      [inset, height - inset, 1, -1],
      [width - inset, height - inset, -1, -1],
    ] as const) {
      ctx.moveTo(cx, cy + dy * tick);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * tick, cy);
    }
    ctx.stroke();
    const sheen = ctx.createRadialGradient(width * 0.2, height * 0.08, 0, width * 0.2, height * 0.08, width * 0.55);
    sheen.addColorStop(0, 'rgba(232,210,160,0.07)');
    sheen.addColorStop(1, 'rgba(232,210,160,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);
    showpiece?.backdrop?.(ctx, width, height, cycleTime);
    renderer.draw({
      ctx,
      width,
      height,
      time: cycleTime + time,
      duration: 8,
      audio: demoBands(cycleTime),
      config: renderer.defaultConfig,
      typography: previewTypography,
      fontStack: previewStack,
      video: null,
      reduceMotion: false,
      line: demoLine(cycleTime + time, showpiece?.cycle ?? renderer.previewCycle ?? 4, lineText),
    });
    showpiece?.overlay?.(ctx, width, height, cycleTime);
    if (!renderer.openingCard) {
      // Every treatment preview is presented as a real song card, not an anonymous lyric demo.
      // Keep the track identity separate from the animated lyric renderer so every style
      // demonstrates how it sits within a complete music-video composition.
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = Math.max(4, width * 0.008);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = `600 ${Math.max(10, width * 0.018)}px ui-sans-serif, system-ui, sans-serif`;
      // Apple's rows fill the upper frame, so its card sits in the lower-left corner.
      // Apple's rows fill the upper frame, so its card sits lower left. Vintage
      // Bundle's header rule takes the top edge, so its card drops below it.
      const lowerCard = renderer.id === 'apple';
      const badgeY = lowerCard ? height * 0.8 : renderer.id === 'vintage-bundle' ? height * 0.14 : height * 0.075;
      if (artist) ctx.fillText(artist, width * 0.055, badgeY);
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.font = `500 ${Math.max(9, width * 0.014)}px ui-sans-serif, system-ui, sans-serif`;
      if (title) ctx.fillText(title.toUpperCase(), width * 0.055, badgeY + height * 0.05);
      ctx.restore();
      }
    const audio = demoBands(cycleTime);
    applyStageFinish(ctx, {
      width,
      height,
      time: cycleTime + time,
      reduceMotion: false,
      accent: previewTypography.accentColor,
      level: audio.level,
    });
  };
}

/**
 * Live preview of a kinetic motion layered over a base treatment: the
 * treatment's catalogue frame is rendered to the motion surface and drawn
 * back through the motion, exactly as the scene composites it in a project.
 */
export function motionPreviewFrame(
  renderer: LyricRenderer,
  motion: KineticMotionDefinition,
  typography: TypographySettings = defaultTypography(),
) {
  const base = effectPreviewFrame(renderer, 0, typography);
  const cycle = renderer.previewCycle ?? 4;
  return (ctx: CanvasRenderingContext2D, width: number, height: number, cycleTime: number) => {
    const surface = getMotionSurface(width, height);
    if (!surface) {
      base(ctx, width, height, cycleTime);
      return;
    }
    surface.ctx.setTransform(1, 0, 0, 1, 0, 0);
    surface.ctx.globalAlpha = 1;
    surface.ctx.globalCompositeOperation = 'source-over';
    surface.ctx.clearRect(0, 0, width, height);
    base(surface.ctx, width, height, cycleTime);
    drawKineticMotion(
      ctx,
      surface.canvas,
      motion,
      {
        elapsed: cycleTime,
        progress: cycle > 0 ? (cycleTime % cycle) / cycle : 0,
        audio: demoBands(cycleTime),
        reduceMotion: false,
        config: {},
      },
      width,
      height,
    );
  };
}

export function backgroundPreviewFrame(renderer: BackgroundRenderer, time = 0) {
  return (ctx: CanvasRenderingContext2D, width: number, height: number, cycleTime: number) => {
    renderer.draw({
      ctx,
      width,
      height,
      time: cycleTime + time,
      duration: 10,
      audio: demoBands(cycleTime),
      config: renderer.defaultConfig,
      typography: defaultTypography(),
      fontStack: fontStackFor(defaultTypography().familyId),
      video: null,
      reduceMotion: false,
    });
    applyStageFinish(ctx, {
      width,
      height,
      time: cycleTime,
      reduceMotion: false,
      accent: defaultTypography().accentColor,
      level: demoBands(cycleTime).level,
    });
  };
}

export function visualiserPreviewFrame(renderer: VisualiserRenderer, time = 0) {
  return (ctx: CanvasRenderingContext2D, width: number, height: number, cycleTime: number) => {
    renderer.draw({
      ctx,
      width,
      height,
      time: cycleTime + time,
      duration: 10,
      audio: demoBands(cycleTime),
      config: renderer.defaultConfig,
      typography: defaultTypography(),
      fontStack: fontStackFor(defaultTypography().familyId),
      video: null,
      reduceMotion: false,
    });
    applyStageFinish(ctx, {
      width,
      height,
      time: cycleTime,
      reduceMotion: false,
      accent: defaultTypography().accentColor,
      level: demoBands(cycleTime).level,
    });
  };
}
