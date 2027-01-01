/**
 * LyricFX group — the thirty-four motion / glow / cyber modules from the
 * reference LyricFX grid, rebuilt for the composition canvas.
 */
import { readNumber, type LyricRenderer } from '@/engine/contracts';
import { fontSpec } from '@/engine/text';
import {
  charUnits,
  clamp,
  drawLine,
  drawUnit,
  hash,
  lineBaseline,
  lineWidth,
  makeEffect,
  mixColour,
  roundRect,
  scanlines,
  setFont,
  vignette,
  wordUnits,
  type Scene,
} from './runtime';
import { mulberry32, surface } from './strokeEngine';

const SANS = '"Inter", ui-sans-serif, system-ui, sans-serif';
const DISPLAY = '"Space Grotesk", "Inter", ui-sans-serif, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace';
const CYAN = '#38bdf8';
const PURPLE = '#c084fc';
const PINK = '#f43f5e';
const EMERALD = '#34d399';
const AMBER = '#fbbf24';

function backdrop(scene: Scene, center = '#141a26', edge = '#080b11'): void {
  const gradient = scene.ctx.createRadialGradient(
    scene.width * 0.5,
    scene.height * 0.45,
    0,
    scene.width * 0.5,
    scene.height * 0.45,
    Math.hypot(scene.width, scene.height) * 0.75,
  );
  gradient.addColorStop(0, center);
  gradient.addColorStop(1, edge);
  scene.ctx.fillStyle = gradient;
  scene.ctx.fillRect(0, 0, scene.width, scene.height);
}

function centred(scene: Scene, options: {
  fill?: string | CanvasGradient;
  alpha?: number;
  dy?: number;
  dx?: number;
  scale?: number;
  rotate?: number;
  blur?: number;
  shadow?: { colour: string; blur: number; y?: number };
} = {}): void {
  const scale = options.scale ?? 1;
  const { ctx, width } = scene;
  ctx.save();
  ctx.globalAlpha *= options.alpha ?? 1;
  ctx.translate(width / 2 + (options.dx ?? 0), scene.anchor + (options.dy ?? 0));
  ctx.rotate(options.rotate ?? 0);
  ctx.scale(scale, scale);
  ctx.translate(-width / 2, -scene.anchor);
  if (options.blur && options.blur > 0.1) ctx.filter = `blur(${options.blur.toFixed(2)}px)`;
  scene.lines.forEach((line, index) => {
    drawLine(scene, line, width / 2, lineBaseline(scene, index), {
      fill: options.fill ?? '#fafafa',
      shadow: options.shadow,
    });
  });
  ctx.restore();
}

/* ------------------------------------------------------------ karaoke sweep */

const karaokeSweep: LyricRenderer = makeEffect({
  id: 'karaoke-sweep',
  name: 'Karaoke Sweep',
  category: 'LyricFX',
  description: 'Word-by-word karaoke highlight in white, with a cyan halo on the active word.',
  font: SANS,
  weight: 600,
  casing: 'none',
  size: 0.13,
  maxWidth: 0.82,
  duration: 2.2,
  draw(scene) {
    backdrop(scene);
    const words = wordUnits(scene);
    const active = Math.floor(scene.t / 0.45) % Math.max(1, words.length);
    words.forEach((word) => {
      drawLine(scene, word.text, word.x, word.y, {
        fill: words.indexOf(word) === active ? '#ffffff' : 'rgba(250,250,250,0.2)',
        shadow: words.indexOf(word) === active ? { colour: 'rgba(56,189,248,0.85)', blur: scene.sizePx * 0.42 } : undefined,
      });
    });
    vignette(scene);
  },
});

/* --------------------------------------------------------------- line focus */

const lineFocus: LyricRenderer = makeEffect({
  id: 'line-focus',
  name: 'Line Focus',
  category: 'LyricFX',
  description: 'A single active line in sharp focus while its neighbours recede into the dark.',
  font: SANS,
  weight: 700,
  casing: 'none',
  size: 0.1,
  maxWidth: 0.82,
  lineHeight: 1.5,
  duration: 3,
  draw(scene) {
    backdrop(scene);
    const { width } = scene;
    if (scene.frame.line.previousText) {
      drawLine(scene, scene.frame.line.previousText, width / 2, scene.anchor - scene.sizePx * 1.05, {
        fill: 'rgba(250,250,250,0.25)',
        alpha: 0.9,
      });
    }
    drawLine(scene, scene.lines.join(' '), width / 2, scene.anchor, {
      fill: '#fff',
      shadow: { colour: 'rgba(255,255,255,0.4)', blur: scene.sizePx * 0.3 },
    });
    if (scene.frame.line.nextText) {
      drawLine(scene, scene.frame.line.nextText, width / 2, scene.anchor + scene.sizePx * 1.05, {
        fill: 'rgba(250,250,250,0.25)',
        alpha: 0.7,
      });
    }
    vignette(scene);
  },
});

/* -------------------------------------------------------------- genre theme */

const GENRES: Array<{ label: string; colour: string }> = [
  { label: 'CYBER POP', colour: CYAN },
  { label: 'HEAVY RAP', colour: PINK },
  { label: 'LO-FI CHILL', colour: AMBER },
];

const genreTheme: LyricRenderer = makeEffect({
  id: 'genre-theme',
  name: 'Genre Theme',
  category: 'LyricFX',
  description: 'Genre presets cycle the colour and mood of the line, from cyber pop to lo-fi chill.',
  font: SANS,
  weight: 700,
  casing: 'none',
  size: 0.13,
  maxWidth: 0.8,
  duration: 6.6,
  draw(scene) {
    backdrop(scene);
    const index = Math.floor(scene.t / 2.2) % GENRES.length;
    const genre = GENRES[index] ?? GENRES[0]!;
    const progress = clamp((scene.t % 2.2) / 0.25);
    centred(scene, {
      fill: genre.colour,
      alpha: progress,
      dy: (1 - progress) * scene.sizePx * 0.3,
      shadow: { colour: genre.colour, blur: scene.sizePx * 0.35 },
    });
    setFont(scene, Math.max(8, scene.sizePx * 0.24), 600, MONO);
    scene.ctx.fillStyle = genre.colour;
    scene.ctx.globalAlpha *= 0.7;
    scene.ctx.textAlign = 'center';
    scene.ctx.textBaseline = 'top';
    scene.ctx.fillText(genre.label, scene.width / 2, scene.anchor + scene.sizePx * 1.0);
    scene.ctx.globalAlpha = 1;
    vignette(scene);
  },
});

/* ---------------------------------------------------------- waveform stretch */

const waveformStretch: LyricRenderer = makeEffect({
  id: 'waveform-stretch',
  name: 'Waveform Stretch',
  category: 'LyricFX',
  description: 'Each character stretches vertically on an alternating waveform, shifting into emerald.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.15,
  maxWidth: 0.8,
  duration: 2,
  draw(scene) {
    backdrop(scene);
    const chars = charUnits(scene);
    chars.forEach((char) => {
      const p = (Math.sin(scene.t * ((Math.PI * 2) / 0.8) + char.index * 0.6) + 1) / 2;
      drawUnit(scene, char, { scaleY: 0.7 + p * 0.6 }, () => {
        drawLine(scene, char.text, 0, 0, { fill: mixColour('#fafafa', EMERALD, p * 0.7) });
      });
    });
    vignette(scene);
  },
});




/* ------------------------------------------------------------- zero gravity */

const zeroGravity: LyricRenderer = makeEffect({
  id: 'zero-gravity',
  name: 'Zero Gravity',
  category: 'LyricFX',
  description: 'Weightless vertical drift with a cyan-to-violet colour breath.',
  font: SANS,
  weight: 500,
  casing: 'none',
  size: 0.13,
  maxWidth: 0.82,
  duration: 4,
  draw(scene) {
    backdrop(scene);
    const p = (Math.sin((scene.t / 2) * Math.PI) + 1) / 2;
    centred(scene, {
      dy: (p - 0.5) * scene.sizePx * 0.18,
      fill: mixColour(CYAN, PURPLE, p),
      shadow: { colour: mixColour(CYAN, PURPLE, p), blur: scene.sizePx * 0.25 },
    });
    vignette(scene);
  },
});

/* ---------------------------------------------------------------- cyber hud */

const cyberHud: LyricRenderer = makeEffect({
  id: 'cyber-hud',
  name: 'Cyber HUD',
  category: 'Typography',
  description: 'Amber terminal plate with bracket corners, status read-outs and a blinking cursor.',
  font: MONO,
  weight: 700,
  casing: 'upper',
  size: 0.1,
  maxWidth: 0.74,
  duration: 4,
  draw(scene) {
    const { ctx, width, height } = scene;
    // Futuristic tech stage: deep gradient, faint blueprint grid and side glow
    // pools behind the amber plate, so the frame reads as a lit console.
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#0a1018');
    bg.addColorStop(0.55, '#05070c');
    bg.addColorStop(1, '#030409');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.strokeStyle = 'rgba(56,189,248,0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const gridStep = Math.max(26, width * 0.042);
    for (let gx = gridStep; gx < width; gx += gridStep) {
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
    }
    for (let gy = gridStep; gy < height; gy += gridStep) {
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = 'screen';
    const glowPool = (gx: number, gy: number, radius: number, colour: string) => {
      const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, radius);
      glow.addColorStop(0, colour);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(gx, gy, radius, 0, Math.PI * 2);
      ctx.fill();
    };
    glowPool(width * 0.22, height * 0.5, width * 0.34, 'rgba(251,191,36,0.10)');
    glowPool(width * 0.8, height * 0.46, width * 0.32, 'rgba(56,189,248,0.11)');
    ctx.restore();
    const panelW = Math.min(width * 0.8, Math.max(...scene.lines.map((line) => lineWidth(scene, line))) + scene.sizePx * 2.4);
    const panelH = scene.sizePx * 2.4;
    const x = width / 2 - panelW / 2;
    const y = scene.anchor - panelH / 2;
    ctx.save();
    const panelFill = ctx.createLinearGradient(0, y, 0, y + panelH);
    panelFill.addColorStop(0, 'rgba(251,191,36,0.13)');
    panelFill.addColorStop(0.6, 'rgba(251,191,36,0.04)');
    panelFill.addColorStop(1, 'rgba(56,189,248,0.06)');
    ctx.fillStyle = panelFill;
    roundRect(ctx, x, y, panelW, panelH, scene.sizePx * 0.18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.9)';
    ctx.lineWidth = Math.max(1, width * 0.0012);
    roundRect(ctx, x, y, panelW, panelH, scene.sizePx * 0.18);
    ctx.stroke();
    ctx.strokeStyle = AMBER;
    const corner = scene.sizePx * 0.35;
    [
      [x, y, 1, 1],
      [x + panelW, y, -1, 1],
      [x, y + panelH, 1, -1],
      [x + panelW, y + panelH, -1, -1],
    ].forEach(([cx, cy, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(cx! + corner! * sx!, cy!);
      ctx.lineTo(cx!, cy!);
      ctx.lineTo(cx!, cy! + corner! * sy!);
      ctx.stroke();
    });
    // Inner hairline frame and a light band sweeping the plate on a 2.8s loop.
    ctx.strokeStyle = 'rgba(251,191,36,0.28)';
    ctx.lineWidth = 1;
    const inner = Math.max(3, scene.sizePx * 0.07);
    roundRect(ctx, x + inner, y + inner, panelW - inner * 2, panelH - inner * 2, scene.sizePx * 0.12);
    ctx.stroke();
    const sweepP = (scene.t % 2.8) / 2.8;
    const bandW = panelW * 0.16;
    const sweepX = x - bandW + sweepP * (panelW + bandW * 2);
    const sweep = ctx.createLinearGradient(sweepX, 0, sweepX + bandW, 0);
    sweep.addColorStop(0, 'rgba(251,191,36,0)');
    sweep.addColorStop(0.5, 'rgba(253,230,138,0.13)');
    sweep.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.save();
    roundRect(ctx, x, y, panelW, panelH, scene.sizePx * 0.18);
    ctx.clip();
    ctx.fillStyle = sweep;
    ctx.fillRect(sweepX, y, bandW, panelH);
    ctx.restore();
    ctx.restore();
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index) + scene.sizePx * 0.05, {
        fill: AMBER,
        shadow: { colour: 'rgba(251,191,36,0.55)', blur: scene.sizePx * 0.2 },
      });
    });
    setFont(scene, Math.max(7, scene.sizePx * 0.22), 500, MONO);
    ctx.fillStyle = 'rgba(251,191,36,0.6)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('SYS.VOCAL // 98%', x + scene.sizePx * 0.18, y - scene.sizePx * 0.12);
    ctx.textAlign = 'right';
    ctx.fillText('KEFE.CORE', x + panelW - scene.sizePx * 0.18, y - scene.sizePx * 0.12);
    if (scene.t % 1 < 0.5) {
      ctx.fillStyle = AMBER;
      ctx.fillRect(x + panelW - scene.sizePx * 0.5, y + panelH - scene.sizePx * 0.42, scene.sizePx * 0.26, scene.sizePx * 0.18);
    }
    scanlines(scene, 3, 0.16);
    vignette(scene);
  },
});

/* ------------------------------------------------------------- harmony split */

const harmonySplit: LyricRenderer = makeEffect({
  id: 'harmony-split',
  name: 'Harmony Split',
  category: 'LyricFX',
  description: 'Lead vocal in white with an italic pink backing echo underneath.',
  font: SANS,
  weight: 700,
  casing: 'none',
  size: 0.12,
  maxWidth: 0.8,
  duration: 3,
  draw(scene) {
    backdrop(scene);
    const { width } = scene;
    drawLine(scene, scene.lines.join(' '), width / 2, scene.anchor - scene.sizePx * 0.22, { fill: '#fff' });
    const backing = scene.frame.line.nextText || scene.frame.line.previousText || 'echo track';
    scene.ctx.save();
    scene.ctx.font = fontSpec(scene.sizePx * 0.6, 500, scene.stack);
    scene.ctx.font = `italic ${scene.ctx.font}`;
    scene.ctx.fillStyle = 'rgba(244,63,94,0.8)';
    scene.ctx.textAlign = 'center';
    scene.ctx.textBaseline = 'alphabetic';
    scene.ctx.fillText(`(${backing})`, width / 2, scene.anchor + scene.sizePx * 0.8);
    scene.ctx.restore();
    vignette(scene);
  },
});

/* --------------------------------------------------------------- vinyl groove */

const vinylGroove: LyricRenderer = makeEffect({
  id: 'vinyl-groove',
  name: 'Vinyl Groove',
  category: 'LyricFX',
  description: 'Analog LP badge with a dashed ring and a colour-cycling groove.',
  font: MONO,
  weight: 600,
  casing: 'upper',
  size: 0.1,
  maxWidth: 0.7,
  duration: 6,
  draw(scene) {
    backdrop(scene);
    const { ctx, width } = scene;
    const p = (Math.sin((scene.t / 6) * Math.PI * 2) + 1) / 2;
    const colour = mixColour(CYAN, PINK, p);
    const text = scene.lines.join(' ');
    const pillW = Math.min(width * 0.82, lineWidth(scene, text) + scene.sizePx * 2.6);
    const pillH = scene.sizePx * 2.1;
    const x = width / 2 - pillW / 2;
    const y = scene.anchor - pillH / 2;
    ctx.save();
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1, width * 0.0016);
    ctx.setLineDash([scene.sizePx * 0.12, scene.sizePx * 0.09]);
    ctx.lineDashOffset = -scene.t * scene.sizePx * 0.4;
    roundRect(ctx, x, y, pillW, pillH, pillH / 2);
    ctx.stroke();
    ctx.restore();
    drawLine(scene, `♫  ${text}`, width / 2, scene.anchor, {
      fill: '#fafafa',
      shadow: { colour, blur: scene.sizePx * 0.25 },
    });
    for (let i = 0; i < 3; i += 1) {
      const angle = scene.t * 1.4 + i * 2.1;
      ctx.fillStyle = withAlphaLocal(colour, 0.5);
      ctx.beginPath();
      ctx.arc(width / 2 + Math.cos(angle) * (pillW / 2 + scene.sizePx * 0.3), scene.anchor + Math.sin(angle) * (pillH / 2 + scene.sizePx * 0.3), 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    vignette(scene);
  },
});

function withAlphaLocal(colour: string, alpha: number): string {
  if (!colour.startsWith('#')) return colour;
  const r = Number.parseInt(colour.slice(1, 3), 16);
  const g = Number.parseInt(colour.slice(3, 5), 16);
  const b = Number.parseInt(colour.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}








/* -------------------------------------------------------------- seismic tremor */

const seismicTremor: LyricRenderer = makeEffect({
  id: 'seismic-tremor',
  name: 'Seismic Tremor',
  category: 'LyricFX',
  description: 'Bass-quake jitter that shakes the type on a repeating impact cycle.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.15,
  maxWidth: 0.82,
  duration: 1.6,
  draw(scene) {
    backdrop(scene);
    const shake = clamp(1 - (scene.t % 0.8) / 0.4);
    const dx = Math.sin(scene.t * 42) * scene.sizePx * 0.035 * shake;
    const dy = Math.cos(scene.t * 37) * scene.sizePx * 0.025 * shake;
    centred(scene, { dx, dy, fill: '#fff', shadow: { colour: 'rgba(255,255,255,0.3)', blur: scene.sizePx * 0.2 } });
    vignette(scene);
  },
});




/* ------------------------------------------------------------ spatial doppler */

const spatialDoppler: LyricRenderer = makeEffect({
  id: 'spatial-doppler',
  name: 'Spatial Doppler',
  category: 'LyricFX',
  description: 'The line sweeps across the stereo field with a Doppler pitch skew and colour shift.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 2,
  draw(scene) {
    backdrop(scene);
    const { ctx } = scene;
    const phase = (scene.t % 2) / 2;
    const p = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
    const skew = (0.5 - p) * 0.5;
    ctx.save();
    ctx.transform(1, 0, Math.tan(skew), 1, 0, 0);
    centred(scene, {
      dx: (phase - 0.5) * scene.width * 0.25,
      scale: 0.7 + p * 0.4,
      alpha: 0.3 + p * 0.7,
      fill: phase < 0.5 ? CYAN : PINK,
      shadow: { colour: phase < 0.5 ? CYAN : PINK, blur: scene.sizePx * 0.3 },
    });
    ctx.restore();
    vignette(scene);
  },
});

/* --------------------------------------------------------------- quantum shift */

const QUANTUM_ORIENT: Array<{ sx: number; sy: number; rot: number }> = [
  { sx: -1, sy: 1, rot: 0 },
  { sx: 1, sy: 1, rot: 0 },
  { sx: 1, sy: 1, rot: Math.PI / 2 },
  { sx: 1, sy: -1, rot: 0 },
  { sx: -1, sy: -1, rot: 0 },
  { sx: 1, sy: 1, rot: -Math.PI / 2 },
];

function quantumCharTransform(t: number, index: number): { sx: number; sy: number; rot: number } {
  const segDur = 0.3 + hash(index * 3 + 1) * 0.24;
  const local = (t + hash(index * 7 + 2) * 10) / segDur;
  const seg = Math.floor(local);
  const frac = local - seg;
  const u = frac < 0.42 ? frac / 0.42 : 1;
  const e = u * u * (3 - 2 * u);
  const dir = hash(index * 11 + 5) > 0.5 ? 1 : -1;
  const startOff = Math.floor(hash(index * 13 + 7) * QUANTUM_ORIENT.length);
  const idxA = (((startOff + dir * seg) % QUANTUM_ORIENT.length) + QUANTUM_ORIENT.length) % QUANTUM_ORIENT.length;
  const idxB = (((startOff + dir * (seg + 1)) % QUANTUM_ORIENT.length) + QUANTUM_ORIENT.length) % QUANTUM_ORIENT.length;
  const A = QUANTUM_ORIENT[idxA]!;
  const B = QUANTUM_ORIENT[idxB]!;
  let drot = B.rot - A.rot;
  while (drot > Math.PI) drot -= Math.PI * 2;
  while (drot < -Math.PI) drot += Math.PI * 2;
  return {
    sx: A.sx + (B.sx - A.sx) * e,
    sy: A.sy + (B.sy - A.sy) * e,
    rot: A.rot + drot * e,
  };
}

const quantumShift: LyricRenderer = makeEffect({
  id: 'quantum-shift',
  name: 'Quantum Shift',
  category: 'Typography',
  description: 'Hexadecimal decode meets quantum tumble: characters resolve out of shifting hex pairs, then endlessly flip through mirrored and rotated superposition states over a premium filament-and-stardust backdrop.',
  font: MONO,
  weight: 600,
  casing: 'upper',
  size: 0.11,
  maxWidth: 0.8,
  duration: 3,
  draw(scene) {
    const { ctx, width: w, height: h } = scene;
    const t = scene.reduced ? 0 : scene.t;
    const beat = scene.reduced ? 0 : clamp(scene.audio.beat * 0.8 + scene.audio.bass * 0.35);
    const anchor = scene.anchor;

    // ---- Premium backdrop: deep stage, aurora blooms, stardust, filaments, orbit rings
    const stageGr = ctx.createLinearGradient(0, 0, 0, h);
    stageGr.addColorStop(0, '#04100b');
    stageGr.addColorStop(0.55, '#020a07');
    stageGr.addColorStop(1, '#010403');
    ctx.fillStyle = stageGr;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const blooms: Array<[number, number, string]> = [
      [0.34 + 0.1 * Math.sin(t * 0.13), 0.42 + 0.08 * Math.cos(t * 0.11), 'rgba(16,185,129,0.13)'],
      [0.66 + 0.1 * Math.cos(t * 0.09 + 2), 0.55 + 0.08 * Math.sin(t * 0.12 + 1), 'rgba(34,211,238,0.09)'],
      [0.5 + 0.14 * Math.sin(t * 0.07 + 4), 0.3 + 0.06 * Math.cos(t * 0.15), 'rgba(45,212,191,0.07)'],
    ];
    for (const [bx, by, col] of blooms) {
      const rg = ctx.createRadialGradient(w * bx, h * by, 0, w * bx, h * by, w * 0.42);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    // Stardust drifting upward
    ctx.save();
    for (let i = 0; i < 130; i += 1) {
      const sx = hash(i * 13 + 2) * w;
      const sy = (hash(i * 29 + 4) * h + t * (5 + hash(i * 7) * 9)) % h;
      const tw = 0.5 + 0.5 * Math.sin(t * (1.2 + hash(i * 3) * 2) + i * 1.7);
      ctx.globalAlpha = (0.05 + 0.22 * tw * hash(i * 41)) * (i % 5 === 0 ? 1 : 0.7);
      ctx.fillStyle = i % 7 === 0 ? '#a5f3fc' : i % 3 === 0 ? '#ffffff' : '#9fffd9';
      const r = 0.6 + hash(i * 17) * 1.5;
      ctx.fillRect(sx, sy, r, r);
    }
    ctx.restore();

    // Glowing filament threads (the GIF squiggles, elevated)
    ctx.save();
    ctx.lineCap = 'round';
    for (let k = 0; k < 6; k += 1) {
      const xBase = w * (0.08 + k * 0.17) + Math.sin(t * 0.05 + k * 2.3) * w * 0.02;
      const col = k % 2 === 0 ? '52,211,153' : '34,211,238';
      for (const [lw, alpha] of [[3, 0.05], [1.2, 0.16]] as Array<[number, number]>) {
        ctx.strokeStyle = `rgba(${col},${alpha})`;
        ctx.lineWidth = lw;
        ctx.beginPath();
        for (let y = -24; y <= h + 24; y += 22) {
          const x =
            xBase +
            Math.sin(y * 0.011 + t * 0.7 + k * 2.1) * 15 +
            Math.sin(y * 0.031 - t * 1.25 + k * 1.3) * 5;
          if (y === -24) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    ctx.restore();

    // Quantum orbit rings behind the word
    ctx.save();
    ctx.translate(w / 2, anchor - scene.sizePx * 0.36);
    ctx.scale(1, 0.42);
    const ringCols = ['rgba(52,211,153,0.14)', 'rgba(34,211,238,0.10)', 'rgba(52,211,153,0.06)'];
    ringCols.forEach((col, i) => {
      ctx.save();
      ctx.rotate(t * (0.1 + i * 0.05) * (i % 2 === 0 ? 1 : -1));
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 9 + i * 4]);
      ctx.lineDashOffset = -t * (14 + i * 7);
      ctx.beginPath();
      ctx.arc(0, 0, scene.sizePx * (2.3 + i * 1.15), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();

    // HUD corner ticks
    ctx.save();
    ctx.strokeStyle = 'rgba(110,231,183,0.28)';
    ctx.lineWidth = 1.5;
    const inset = Math.min(w, h) * 0.045;
    const tickLen = Math.min(w, h) * 0.055;
    const corners: Array<[number, number, number, number]> = [
      [inset, inset, 1, 1],
      [w - inset, inset, -1, 1],
      [inset, h - inset, 1, -1],
      [w - inset, h - inset, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * tickLen, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * tickLen);
      ctx.stroke();
    }
    ctx.restore();

    // ---- Hex-decode resolve, then per-glyph quantum tumble (the GIF behaviour)
    const target = scene.lines.join(' ');
    const chars = Array.from(target);
    const lock = scene.reduced ? 1 : clamp(t / 2.4);
    setFont(scene);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + scene.trackingPx * Math.max(0, chars.length - 1);
    let cursorX = w / 2 - totalW / 2;
    const cy = anchor - scene.sizePx * 0.36;
    const frameQ = Math.floor(t * 20);

    chars.forEach((char, index) => {
      const cw = widths[index] ?? scene.sizePx * 0.6;
      const cx = cursorX + cw / 2;
      cursorX += cw + scene.trackingPx;
      if (char === ' ') return;
      const locked = scene.reduced || index / Math.max(1, chars.length) < lock;
      const glyph = locked
        ? char
        : '0123456789ABCDEF'[Math.floor(hash(index * 7 + frameQ) * 16)] ?? '0';
      let tr = { sx: 1, sy: 1, rot: 0 };
      let pop = 1;
      if (locked && !scene.reduced) {
        tr = quantumCharTransform(t, index);
        const lockT = (index / Math.max(1, chars.length)) * 2.4;
        pop = 1 + 0.2 * Math.exp(-Math.max(0, t - lockT) * 5);
      } else if (!locked) {
        tr = { sx: 1, sy: 1, rot: Math.sin(t * 13 + index * 2.7) * 0.05 };
      }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tr.rot);
      ctx.scale(tr.sx * pop, tr.sy * pop);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Emerald glow body, then a near-white neon core (the GIF's pale cyan-white letters)
      ctx.shadowColor = EMERALD;
      ctx.shadowBlur = scene.sizePx * (0.3 + beat * 0.18) * (locked ? 1 : 0.6);
      ctx.fillStyle = locked ? '#46e8b4' : '#2fae86';
      ctx.fillText(glyph, 0, 0);
      ctx.shadowBlur = 0;
      ctx.fillStyle = locked ? '#eafff7' : '#9fe8cc';
      ctx.fillText(glyph, 0, 0);
      ctx.restore();
    });

    // Resolve counter subline
    setFont(scene, Math.max(7, scene.sizePx * 0.24), 500, MONO);
    const hexCount = Math.floor(t * 97).toString(16).toUpperCase().padStart(4, '0');
    ctx.fillStyle = 'rgba(153,246,228,0.55)';
    drawTrackedCentred(ctx, `0x${hexCount}_RESOLVE`, w / 2, anchor + scene.sizePx * 0.95, scene.sizePx * 0.12);

    scanlines(scene, 3, 0.1);
    vignette(scene);
  },
});


/* ---------------------------------------------------------------- crt phosphor */

const crtPhosphor: LyricRenderer = makeEffect({
  id: 'crt-phosphor',
  name: 'CRT Phosphor',
  category: 'Typography',
  description: 'Green phosphor terminal, rebuilt from the reference GIF: the lyric types itself out character by character behind a solid block cursor on pure black, after an intro blink and blackout beat, then blinks at the end.',
  font: MONO,
  weight: 500,
  size: 0.11,
  maxWidth: 0.78,
  duration: 4,
  draw(scene) {
    const { ctx, width: w, height: h } = scene;
    // Pure tube black (the GIF background samples at #040204).
    ctx.fillStyle = '#040204';
    ctx.fillRect(0, 0, w, h);

    const speed = Math.max(0.1, readNumber(scene.frame.config, 'speed', 1));
    const t = scene.reduced ? 0 : scene.elapsed * speed;
    const INTRO = 0.65;

    // The opening beat: cursor lit, a short phosphor decay, then a full
    // blackout before the typing begins.
    if (!scene.reduced && t >= 0.3 && t < 0.6) return;
    const dim = !scene.reduced && t >= 0.2 && t < 0.3 ? 0.85 : 1;

    const lines = scene.lines;
    const total = lines.reduce((sum, line) => sum + line.length, 0) + Math.max(0, lines.length - 1);
    const lineDurMs = scene.frame.line.endMs - scene.frame.line.startMs;
    const typeWindow = lineDurMs > 0 ? Math.max(0.5, (lineDurMs / 1000) * 0.82) : 3.2;
    let reveal: number;
    if (scene.reduced) {
      reveal = total;
    } else if (t <= INTRO) {
      reveal = 0;
    } else {
      const progress = clamp((t - INTRO) / typeWindow);
      reveal = progress >= 1 ? total : Math.min(total, Math.floor(progress * total));
    }
    const typing = reveal < total;
    const cursorOn = scene.reduced || typing ? true : t % 0.67 < 0.38;

    ctx.save();
    ctx.globalAlpha = dim;
    ctx.shadowColor = 'rgba(60,253,4,0.5)';
    ctx.shadowBlur = scene.sizePx * 0.1;
    let remaining = reveal;
    const cursorHolder: { pos: { x: number; y: number } | null } = { pos: null };
    lines.forEach((line, index) => {
      const startX = w / 2 - lineWidth(scene, line) / 2;
      const baseY = lineBaseline(scene, index);
      const take = Math.max(0, Math.min(line.length, remaining));
      if (take > 0) {
        drawLine(scene, line.slice(0, take), startX, baseY, { fill: '#3cfd04', align: 'left' });
      }
      if (cursorHolder.pos === null) {
        const partial = line.slice(0, take);
        const advance = partial ? lineWidth(scene, partial) + scene.trackingPx : 0;
        cursorHolder.pos = { x: startX + advance, y: baseY };
      }
      remaining -= line.length + 1;
    });
    const cursorPos = cursorHolder.pos;
    if (cursorOn && cursorPos) {
      ctx.fillStyle = '#3cfd04';
      ctx.fillRect(
        cursorPos.x,
        cursorPos.y - scene.sizePx * 0.82,
        scene.sizePx * 0.62,
        scene.sizePx * 1.04,
      );
    }
    ctx.restore();
  },
});










/* ------------------------------------------------------------------ vhs tracking */

/* --------------------------------------------------------------- vhs tracking
 * Rebuilt from the reference GIF: near-black tape signal with drifting
 * vertical RGB banding, rolling horizontal tears, a head-switch flare,
 * channel-split pixel type with confetti noise, dot grille and dropouts. */

const vhsCanvases: Record<'text' | 'red' | 'cyan' | 'green', HTMLCanvasElement | null> = {
  text: null,
  red: null,
  cyan: null,
  green: null,
};

function vhsLayer(key: 'text' | 'red' | 'cyan' | 'green', w: number, h: number): HTMLCanvasElement {
  let el = vhsCanvases[key];
  if (!el) {
    el = surface(w, h);
    vhsCanvases[key] = el;
  }
  if (el.width !== w || el.height !== h) {
    el.width = w;
    el.height = h;
  }
  return el;
}

let vhsBandTileEl: HTMLCanvasElement | null = null;
function vhsBandTile(): HTMLCanvasElement {
  if (vhsBandTileEl) return vhsBandTileEl;
  const c = surface(240, 4);
  const g = c.getContext('2d')!;
  const stripes: Array<[number, number, string]> = [
    [0, 30, 'rgba(255,26,18,0.50)'],
    [34, 18, 'rgba(24,60,255,0.45)'],
    [70, 60, 'rgba(120,10,8,0.32)'],
    [120, 22, 'rgba(18,255,96,0.20)'],
    [150, 40, 'rgba(30,40,200,0.30)'],
    [200, 26, 'rgba(255,40,30,0.40)'],
  ];
  for (const [x, sw, col] of stripes) {
    const clear = col.replace(/[0-9.]+\)$/, '0)');
    const gr = g.createLinearGradient(x, 0, x + sw, 0);
    gr.addColorStop(0, clear);
    gr.addColorStop(0.3, col);
    gr.addColorStop(0.7, col);
    gr.addColorStop(1, clear);
    g.fillStyle = gr;
    g.fillRect(x, 0, sw, 4);
  }
  vhsBandTileEl = c;
  return c;
}

let vhsDotTile: { pitch: number; el: HTMLCanvasElement } | null = null;
function vhsDotPattern(ctx: CanvasRenderingContext2D, width: number): CanvasPattern | null {
  const pitch = Math.max(3, Math.min(10, Math.round(width / 160)));
  if (!vhsDotTile || vhsDotTile.pitch !== pitch) {
    const el = surface(pitch, pitch);
    const g = el.getContext('2d')!;
    const dot = Math.max(1, Math.round(pitch * 0.42));
    g.fillStyle = 'rgba(0,0,0,0.38)';
    g.fillRect(0, 0, dot, dot);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.fillRect(pitch - 1, pitch - 1, 1, 1);
    vhsDotTile = { pitch, el };
  }
  return ctx.createPattern(vhsDotTile.el, 'repeat');
}

function drawTrackedCentred(
  g: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  trackingPx: number,
): void {
  const chars = Array.from(text);
  const widths = chars.map((ch) => g.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + trackingPx * Math.max(0, chars.length - 1);
  let x = cx - total / 2;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  chars.forEach((ch, i) => {
    g.fillText(ch, x, y);
    x += widths[i]! + trackingPx;
  });
}

const vhsTracking: LyricRenderer = makeEffect({
  id: 'vhs-tracking',
  name: 'VHS Tracking',
  category: 'Typography',
  description: 'Crusty VHS tracking decay: drifting RGB banding, rolling tears and a head-switch flare behind channel-split pixel type with confetti noise, dot grille and dropouts.',
  font: MONO,
  weight: 700,
  casing: 'upper',
  size: 0.15,
  maxWidth: 0.88,
  duration: 4,
  draw(scene) {
    const { ctx, width: w, height: h } = scene;
    const t = scene.reduced ? 0 : scene.elapsed;
    const beat = scene.reduced ? 0 : clamp(scene.audio.beat * 0.8 + scene.audio.bass * 0.35);
    const q = Math.floor(t * 12);
    const rnd = mulberry32(q * 7919 + 13);
    const dropout = hash(q * 3 + 1) > 0.94 ? 0.3 : 1;

    // Base tape black
    ctx.fillStyle = '#070809';
    ctx.fillRect(0, 0, w, h);

    // Drifting vertical RGB banding (misaligned heads / moire)
    const bandPulse = hash(q + 50) > 0.78 ? 0.35 : 0;
    const bandAlpha = Math.min(
      0.6,
      (0.10 + 0.30 * (0.5 + 0.5 * Math.sin(t * 0.9 + 1.3)) + bandPulse) * (0.7 + beat * 0.6) * dropout,
    );
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = bandAlpha;
    const bandPat = ctx.createPattern(vhsBandTile(), 'repeat');
    if (bandPat) {
      ctx.fillStyle = bandPat;
      ctx.translate(-((t * 14) % 240), 0);
      ctx.fillRect(0, 0, w + 240, h);
    }
    ctx.restore();

    // Slow red smear bands + the dark tracking band rolling through the text
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 3; i += 1) {
      const y = ((t * (0.045 + i * 0.016) + i * 0.37) % 1.3 - 0.15) * h;
      const bh = h * (0.10 + i * 0.05);
      const a = (0.06 + hash(q + i * 7) * 0.10) * (0.8 + beat * 0.7) * dropout;
      const gr = ctx.createLinearGradient(0, y - bh, 0, y + bh);
      gr.addColorStop(0, 'rgba(255,36,24,0)');
      gr.addColorStop(0.5, `rgba(255,36,24,${a.toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,36,24,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, y - bh, w, bh * 2);
    }
    ctx.restore();
    const darkY = ((t * 0.055 + 0.3) % 1.35 - 0.175) * h;
    const darkH = h * 0.045;
    const darkGr = ctx.createLinearGradient(0, darkY - darkH, 0, darkY + darkH);
    darkGr.addColorStop(0, 'rgba(0,0,0,0)');
    darkGr.addColorStop(0.5, `rgba(0,0,0,${(0.30 * dropout).toFixed(3)})`);
    darkGr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = darkGr;
    ctx.fillRect(0, darkY - darkH, w, darkH * 2);

    // Head-switch flare sweeping through
    const fy = ((t * 0.11 + 0.62) % 1.35 - 0.175) * h;
    const fh = h * 0.045;
    const flare = (0.5 + 0.5 * Math.sin(t * 2.1)) ** 3 * dropout;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const fg = ctx.createLinearGradient(0, fy - fh, 0, fy + fh);
    fg.addColorStop(0, 'rgba(220,245,255,0)');
    fg.addColorStop(0.42, `rgba(210,240,255,${(0.22 * flare).toFixed(3)})`);
    fg.addColorStop(0.5, `rgba(255,255,255,${(0.80 * flare).toFixed(3)})`);
    fg.addColorStop(0.58, `rgba(210,240,255,${(0.22 * flare).toFixed(3)})`);
    fg.addColorStop(1, 'rgba(220,245,255,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, fy - fh, w, fh * 2);
    ctx.restore();

    // --- Pixel type on its own layer: white core, confetti noise, channel tints
    const lines = scene.lines;
    const firstBase = lineBaseline(scene, 0);
    const lastBase = lineBaseline(scene, lines.length - 1);
    const pad = Math.max(8, scene.sizePx * 0.4);
    const maxLineW = Math.max(1, ...lines.map((line) => lineWidth(scene, line)));
    const bw = Math.ceil(maxLineW + pad * 2 + scene.sizePx * 0.3);
    const bh = Math.ceil(lastBase - firstBase + scene.sizePx * 1.25 + pad);
    const bx = Math.round(w / 2 - bw / 2);
    const by = Math.round(firstBase - scene.sizePx * 0.9 - pad / 2);

    const textCv = vhsLayer('text', bw, bh);
    const tg = textCv.getContext('2d')!;
    tg.clearRect(0, 0, bw, bh);
    tg.font = fontSpec(scene.textSizePx, scene.weight, MONO);
    tg.fillStyle = '#ffffff';
    lines.forEach((line, i) => {
      drawTrackedCentred(tg, line, bw / 2, lineBaseline(scene, i) - by, scene.trackingPx);
    });
    // Confetti static living inside the letters
    const speckle = ['#ff2a2a', '#27e2ff', '#37ff7a', '#ffffff', '#ff5df2'];
    tg.save();
    tg.beginPath();
    tg.rect(0, 0, bw, bh);
    tg.clip();
    tg.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 380; i += 1) {
      tg.globalAlpha = 0.3 + rnd() * 0.55;
      tg.fillStyle = speckle[Math.floor(rnd() * speckle.length)]!;
      const s = 1 + rnd() * scene.sizePx * 0.03;
      tg.fillRect(rnd() * bw, rnd() * bh, s, s);
    }
    tg.restore();
    tg.globalAlpha = 1;

    const tint = (key: 'red' | 'cyan' | 'green', colour: string): HTMLCanvasElement => {
      const cv = vhsLayer(key, bw, bh);
      const g = cv.getContext('2d')!;
      g.clearRect(0, 0, bw, bh);
      g.drawImage(textCv, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = colour;
      g.fillRect(0, 0, bw, bh);
      g.globalCompositeOperation = 'source-over';
      return cv;
    };
    const redCv = tint('red', '#ff1e1e');
    const cyanCv = tint('cyan', '#1ec8ff');
    const greenCv = tint('green', '#2bff5e');

    // Tracking roll + wobble carries the whole word
    const jump = hash(q * 5 + 2) > 0.9 ? (hash(q * 5 + 3) - 0.5) * h * 0.12 : 0;
    const rollY = jump + Math.sin(t * 0.8) * h * 0.006 * (1 + beat * 2);
    const wobX = Math.sin(t * 9.3) * 1.5 + (hash(q + 21) > 0.85 ? (hash(q + 22) - 0.5) * scene.sizePx * 0.3 : 0);
    const split = scene.sizePx * (0.035 + beat * 0.05) * (0.8 + 0.4 * hash(q + 31));

    ctx.save();
    ctx.translate(wobX, rollY);
    ctx.globalCompositeOperation = 'screen';
    // Halo ghosts
    ctx.globalAlpha = 0.30;
    ctx.drawImage(textCv, bx - split * 0.4, by, bw + split * 0.8, bh);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(redCv, bx - split, by, bw, bh);
    ctx.globalAlpha = 0.35;
    ctx.drawImage(greenCv, bx - split * 0.35, by + 1, bw, bh);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(cyanCv, bx + split, by, bw, bh);
    // White core, torn into horizontal strips
    ctx.globalAlpha = 0.97;
    const tearRnd = mulberry32(q * 104729 + 7);
    const stripH = Math.max(2, Math.round(bh / 26));
    for (let sy = 0; sy < bh; sy += stripH) {
      const r = tearRnd();
      let dx = 0;
      if (r > 0.82) dx = (tearRnd() - 0.5) * scene.sizePx * (0.22 + beat * 0.3);
      else if (r > 0.66) dx = (tearRnd() - 0.5) * scene.sizePx * 0.06;
      ctx.drawImage(textCv, 0, sy, bw, stripH, bx + dx, by + sy, bw, stripH);
    }
    ctx.restore();

    // Brief white tape-noise dashes
    ctx.save();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 6; i += 1) {
      ctx.globalAlpha = 0.05 + rnd() * 0.05;
      ctx.fillRect(rnd() * w * 0.7, rnd() * h, w * (0.05 + rnd() * 0.25), Math.max(1, h * 0.003));
    }
    ctx.restore();

    // Dot grille + scanlines + flicker/dropout dimming + vignette
    const dotPat = vhsDotPattern(ctx, w);
    if (dotPat) {
      ctx.fillStyle = dotPat;
      ctx.fillRect(0, 0, w, h);
    }
    scanlines(scene, 3, 0.16);
    const dip = (dropout < 1 ? 0.55 : 0) + 0.03 + 0.03 * Math.sin(t * 40) * hash(q);
    ctx.fillStyle = `rgba(0,0,0,${Math.min(0.65, Math.max(0, dip)).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
    vignette(scene);
  },
});

/* --------------------------------------------------------------- vaporwave grid */

const vaporwaveGrid: LyricRenderer = makeEffect({
  id: 'vaporwave-grid',
  name: 'Vaporwave Grid',
  category: 'Typography',
  description: 'Sunset gradient type over a perspective synthwave grid and pink horizon sun.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 4,
  draw(scene) {
    const { ctx, width, height } = scene;
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#1a0b2e');
    sky.addColorStop(0.6, '#3b1e5f');
    sky.addColorStop(1, '#0b0614');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const sun = ctx.createLinearGradient(0, height * 0.25, 0, height * 0.65);
    sun.addColorStop(0, '#ff71ce');
    sun.addColorStop(1, '#01cdfe');
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.44, height * 0.2, Math.PI, Math.PI * 2);
    ctx.fill();

    const horizon = height * 0.58;
    ctx.strokeStyle = 'rgba(1,205,254,0.45)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i += 1) {
      const y = horizon + ((i + (scene.t * 0.6) % 1) / 12) ** 2 * height * 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    for (let i = -8; i <= 8; i += 1) {
      ctx.beginPath();
      ctx.moveTo(width / 2 + i * width * 0.02, horizon);
      ctx.lineTo(width / 2 + i * width * 0.12, height);
      ctx.stroke();
    }

    const gradient = ctx.createLinearGradient(0, scene.anchor - scene.sizePx, 0, scene.anchor + scene.sizePx);
    gradient.addColorStop(0, '#ff71ce');
    gradient.addColorStop(1, '#01cdfe');
    scene.ctx.save();
    scene.ctx.translate(width / 2, scene.anchor);
    scene.ctx.transform(1, 0, -0.14, 1, 0, 0);
    scene.ctx.translate(-width / 2, -scene.anchor);
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: gradient as unknown as string,
        shadow: { colour: 'rgba(5,217,232,0.4)', blur: scene.sizePx * 0.2, y: scene.sizePx * 0.08 },
      });
    });
    scene.ctx.restore();
    vignette(scene);
  },
});









export const LYRICFX_EFFECTS: LyricRenderer[] = [
  karaokeSweep,
  lineFocus,
  genreTheme,
  waveformStretch,
  zeroGravity,
  cyberHud,
  harmonySplit,
  vinylGroove,
  seismicTremor,
  spatialDoppler,
  quantumShift,
  crtPhosphor,
  vhsTracking,
  vaporwaveGrid,
];
