/**
 * LyricFX group — the thirty-four motion / glow / cyber modules from the
 * reference LyricFX grid, rebuilt for the composition canvas.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { fontSpec } from '@/engine/text';
import {
  charUnits,
  clamp,
  drawLine,
  drawUnit,
  easeOutCubic,
  hash,
  lineBaseline,
  lineWidth,
  makeEffect,
  mixColour,
  roundRect,
  scanlines,
  setFont,
  stage,
  vignette,
  withClip,
  wordUnits,
  type Scene,
} from './runtime';

const SANS = '"Inter", ui-sans-serif, system-ui, sans-serif';
const DISPLAY = '"Space Grotesk", "Inter", ui-sans-serif, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace';
const CYAN = '#38bdf8';
const PURPLE = '#c084fc';
const PINK = '#f43f5e';
const EMERALD = '#34d399';
const AMBER = '#fbbf24';
const INDIGO = '#818cf8';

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

/* --------------------------------------------------------------- tunnel zoom */

const tunnelZoom: LyricRenderer = makeEffect({
  id: 'tunnel-zoom',
  name: 'Tunnel Zoom',
  category: '3D & Spatial',
  description: 'The line periodically tunnels forward with a purple bloom and depth haze.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 2.8,
  draw(scene) {
    backdrop(scene, '#170c2e', '#06030c');
    const phase = (scene.t % 1.4) / 1.4;
    const zoom = phase < 0.5 ? 1 + easeOutCubic(phase * 2) * 0.35 : 1.35 - easeOutCubic((phase - 0.5) * 2) * 0.35;
    const alpha = phase < 0.5 ? easeOutCubic(phase * 2) : 1 - easeOutCubic((phase - 0.5) * 2);
    for (let ring = 1; ring <= 4; ring += 1) {
      const r = (scene.sizePx * 2.2 * ring) / 4 + phase * scene.sizePx * 0.5;
      scene.ctx.strokeStyle = `rgba(192,132,252,${0.18 * (1 - phase)})`;
      scene.ctx.lineWidth = 1;
      scene.ctx.beginPath();
      scene.ctx.arc(scene.width / 2, scene.anchor, r, 0, Math.PI * 2);
      scene.ctx.stroke();
    }
    centred(scene, {
      scale: zoom,
      alpha,
      fill: phase > 0.5 ? PURPLE : '#fafafa',
      blur: Math.abs(phase - 0.5) * scene.sizePx * 0.12,
      shadow: { colour: PURPLE, blur: scene.sizePx * 0.4 },
    });
    vignette(scene);
  },
});

/* ------------------------------------------------------------ strobe shutter */

const strobeShutter: LyricRenderer = makeEffect({
  id: 'strobe-shutter',
  name: 'Strobe Shutter',
  category: 'Neon & Light',
  description: 'Hard two-step strobe that snaps the lyric between white light and blackout.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.15,
  maxWidth: 0.82,
  duration: 0.8,
  draw(scene) {
    stage(scene, '#000');
    const on = Math.floor(scene.t / 0.1) % 2 === 0;
    if (on) {
      centred(scene, { fill: '#ffffff', shadow: { colour: '#ffffff', blur: scene.sizePx * 0.5 } });
      scene.ctx.save();
      scene.ctx.globalAlpha *= 0.08;
      scene.ctx.fillStyle = '#fff';
      scene.ctx.fillRect(0, 0, scene.width, scene.height);
      scene.ctx.restore();
    } else {
      centred(scene, { fill: '#27272a', alpha: 0.5 });
    }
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
  category: 'Retro & Digital',
  description: 'Amber terminal plate with bracket corners, status read-outs and a blinking cursor.',
  font: MONO,
  weight: 700,
  casing: 'upper',
  size: 0.1,
  maxWidth: 0.74,
  duration: 4,
  draw(scene) {
    stage(scene, '#050505');
    const { ctx, width } = scene;
    const panelW = Math.min(width * 0.8, Math.max(...scene.lines.map((line) => lineWidth(scene, line))) + scene.sizePx * 2.4);
    const panelH = scene.sizePx * 2.4;
    const x = width / 2 - panelW / 2;
    const y = scene.anchor - panelH / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(251,191,36,0.05)';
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

/* ------------------------------------------------------------- matrix stream */

const matrixStream: LyricRenderer = makeEffect({
  id: 'matrix-stream',
  name: 'Matrix Stream',
  category: 'Retro & Digital',
  description: 'Emerald terminal glow with flicker and a rain of falling code behind the line.',
  font: MONO,
  weight: 600,
  casing: 'upper',
  size: 0.11,
  maxWidth: 0.78,
  duration: 3,
  draw(scene) {
    stage(scene, '#010704');
    const { ctx, width, height } = scene;
    ctx.save();
    for (let column = 0; column < 26; column += 1) {
      const x = (column / 26) * width + scene.sizePx * 0.2;
      for (let row = 0; row < 9; row += 1) {
        const y = ((row * 34 + scene.t * (24 + hash(column) * 40) + hash(column * 7) * height) % (height + 80)) - 40;
        ctx.fillStyle = `rgba(52,211,153,${0.04 + hash(column * 13 + row) * 0.16})`;
        ctx.font = fontSpec(Math.max(8, scene.sizePx * 0.22), 500, MONO);
        ctx.fillText(hash(column * 31 + row) > 0.5 ? '1' : '0', x, y);
      }
    }
    ctx.restore();
    const flicker = 0.7 + 0.3 * Math.sin(scene.t * 18);
    centred(scene, {
      alpha: flicker,
      fill: EMERALD,
      shadow: { colour: EMERALD, blur: scene.sizePx * 0.34 },
    });
    scanlines(scene, 3, 0.18);
    vignette(scene);
  },
});

/* ------------------------------------------------------------ lightning arc */

const lightningArc: LyricRenderer = makeEffect({
  id: 'lightning-arc',
  name: 'Lightning Arc',
  category: 'Neon & Light',
  description: 'White-hot type with a cyan corona that jolts on an irregular electric beat.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 3.6,
  draw(scene) {
    stage(scene, '#03060c');
    const jolt = (scene.t % 1.8) > 1.62 ? 1 : 0;
    centred(scene, {
      scale: 1 + jolt * 0.05,
      fill: '#ffffff',
      shadow: { colour: CYAN, blur: scene.sizePx * (0.25 + jolt * 0.35) },
    });
    const { ctx, width, height } = scene;
    for (let bolt = 0; bolt < 3; bolt += 1) {
      const alpha = 0.12 + jolt * 0.4;
      ctx.strokeStyle = withAlphaLocal(CYAN, alpha);
      ctx.lineWidth = Math.max(1, scene.sizePx * 0.015);
      ctx.beginPath();
      let x = width * (0.12 + hash(bolt * 3 + Math.floor(scene.t * 6)) * 0.7);
      let y = 0;
      ctx.moveTo(x, y);
      for (let step = 0; step < 8; step += 1) {
        x += (hash(bolt * 17 + step + Math.floor(scene.t * 6)) - 0.5) * scene.sizePx * 0.8;
        y += height / 8;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    vignette(scene);
  },
});

/* -------------------------------------------------------------- crystal glass */

const crystalGlass: LyricRenderer = makeEffect({
  id: 'crystal-glass',
  name: 'Crystal Glass',
  category: '3D & Spatial',
  description: 'Frosted glass plate with inset highlights, a fine rim and refractive text.',
  font: SANS,
  weight: 600,
  casing: 'none',
  size: 0.11,
  maxWidth: 0.72,
  duration: 4,
  draw(scene) {
    backdrop(scene, '#0e1620', '#04070b');
    const { ctx, width } = scene;
    const text = scene.lines.join(' ');
    const panelW = Math.min(width * 0.82, lineWidth(scene, text) + scene.sizePx * 2.8);
    const panelH = scene.sizePx * 2.2;
    const x = width / 2 - panelW / 2;
    const y = scene.anchor - panelH / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    roundRect(ctx, x, y, panelW, panelH, scene.sizePx * 0.3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, panelW, panelH, scene.sizePx * 0.3);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(x + scene.sizePx * 0.3, y + panelH - 1);
    ctx.lineTo(x + panelW - scene.sizePx * 0.3, y + panelH - 1);
    ctx.stroke();
    ctx.restore();
    drawLine(scene, text, width / 2, scene.anchor, {
      fill: '#ffffff',
      shadow: { colour: 'rgba(120,200,255,0.35)', blur: scene.sizePx * 0.25 },
    });
    ctx.save();
    ctx.globalAlpha *= 0.12;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 2, y + 2, panelW - 4, 2);
    ctx.restore();
    vignette(scene);
  },
});

/* --------------------------------------------------------------- thermal heat */

const thermalHeat: LyricRenderer = makeEffect({
  id: 'thermal-heat',
  name: 'Thermal Heat',
  category: 'Textures & Materials',
  description: 'Heatmap gradient type from red through amber into blue, breathing with brightness.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 2.4,
  draw(scene) {
    stage(scene, '#050505');
    const { ctx, width } = scene;
    const gradient = ctx.createLinearGradient(width * 0.1, 0, width * 0.9, 0);
    gradient.addColorStop(0, '#ef4444');
    gradient.addColorStop(0.45, '#f59e0b');
    gradient.addColorStop(1, '#3b82f6');
    const pulse = (Math.sin((scene.t / 1.2) * Math.PI) + 1) / 2;
    ctx.save();
    ctx.globalAlpha *= 0.9 + pulse * 0.1;
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: gradient as unknown as string,
        shadow: { colour: 'rgba(245,158,11,0.4)', blur: scene.sizePx * 0.3 },
      });
    });
    ctx.restore();
    vignette(scene);
  },
});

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

/* -------------------------------------------------------------- velvet shadow */

const velvetShadow: LyricRenderer = makeEffect({
  id: 'velvet-shadow',
  name: 'Velvet Shadow',
  category: 'LyricFX',
  description: 'Indigo type lifted by an indigo bloom and a deep black cast shadow.',
  font: DISPLAY,
  weight: 600,
  casing: 'none',
  size: 0.13,
  maxWidth: 0.82,
  duration: 4,
  draw(scene) {
    backdrop(scene);
    const { ctx, width } = scene;
    scene.lines.forEach((line, index) => {
      const y = lineBaseline(scene, index);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = scene.sizePx * 0.6;
      ctx.shadowOffsetY = scene.sizePx * 0.3;
      drawLine(scene, line, width / 2, y, { fill: INDIGO });
      ctx.shadowColor = 'rgba(129,140,248,0.4)';
      ctx.shadowBlur = scene.sizePx * 0.35;
      ctx.shadowOffsetY = scene.sizePx * 0.12;
      drawLine(scene, line, width / 2, y, { fill: INDIGO });
      ctx.restore();
      drawLine(scene, line, width / 2, y, { fill: INDIGO });
    });
    vignette(scene);
  },
});

/* ------------------------------------------------------------- supernova flare */

const supernovaFlare: LyricRenderer = makeEffect({
  id: 'supernova-flare',
  name: 'Supernova Flare',
  category: 'Neon & Light',
  description: 'White core with pink and violet corona, pulsing like a stellar flare.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 4,
  draw(scene) {
    stage(scene, '#050308');
    const { ctx, width, height } = scene;
    const pulse = 0.85 + 0.15 * Math.sin((scene.t / 2) * Math.PI * 2);
    const flare = ctx.createRadialGradient(width / 2, scene.anchor, 0, width / 2, scene.anchor, width * 0.45);
    flare.addColorStop(0, `rgba(244,63,94,${0.28 * pulse})`);
    flare.addColorStop(0.45, `rgba(192,132,252,${0.14 * pulse})`);
    flare.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = flare;
    ctx.fillRect(0, 0, width, height);
    centred(scene, {
      scale: 0.98 + pulse * 0.06,
      fill: '#fff',
      shadow: { colour: PINK, blur: scene.sizePx * 0.7 },
    });
    vignette(scene);
  },
});

/* ---------------------------------------------------------- anamorphic streak */

const anamorphicStreak: LyricRenderer = makeEffect({
  id: 'anamorphic-streak',
  name: 'Anamorphic Streak',
  category: 'Neon & Light',
  description: 'A horizontal anamorphic lens streak passes through the line with a blue aperture flare.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 2.8,
  draw(scene) {
    stage(scene, '#03060b');
    const { ctx, width } = scene;
    const pass = (scene.t / 2.4) % 1;
    const x = width * (-0.2 + pass * 1.4);
    const streak = ctx.createLinearGradient(x - width * 0.5, 0, x + width * 0.5, 0);
    streak.addColorStop(0, 'rgba(56,189,248,0)');
    streak.addColorStop(0.45, 'rgba(56,189,248,0.8)');
    streak.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    streak.addColorStop(0.55, 'rgba(96,165,250,0.8)');
    streak.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = streak;
    ctx.fillRect(0, scene.anchor - scene.sizePx * 0.035, width, scene.sizePx * 0.07);
    ctx.filter = `blur(${scene.sizePx * 0.15}px)`;
    ctx.fillStyle = streak;
    ctx.fillRect(0, scene.anchor - scene.sizePx * 0.1, width, scene.sizePx * 0.2);
    ctx.restore();
    centred(scene, { fill: '#fff', shadow: { colour: 'rgba(56,189,248,0.55)', blur: scene.sizePx * 0.3 } });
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

const quantumShift: LyricRenderer = makeEffect({
  id: 'quantum-shift',
  name: 'Quantum Shift',
  category: '3D & Spatial',
  description: 'Hexadecimal decode: the lyric resolves out of shifting hex pairs in terminal green.',
  font: MONO,
  weight: 600,
  casing: 'upper',
  size: 0.11,
  maxWidth: 0.8,
  duration: 3,
  draw(scene) {
    stage(scene, '#010604');
    const { ctx } = scene;
    const target = scene.lines.join(' ');
    const lock = clamp(scene.t / 2.4);
    const chars = Array.from(target).map((char, index) => {
      if (char === ' ') return ' ';
      if (index / target.length < lock) return char;
      return '0123456789ABCDEF'[Math.floor(hash(index * 7 + Math.floor(scene.t * 20)) * 16)] ?? '0';
    });
    const text = chars.join('');
    ctx.save();
    setFont(scene);
    drawLine(scene, text, scene.width / 2, scene.anchor, {
      fill: EMERALD,
      shadow: { colour: EMERALD, blur: scene.sizePx * 0.28 },
      tracking: scene.trackingPx,
    });
    ctx.restore();
    setFont(scene, Math.max(7, scene.sizePx * 0.24), 500, MONO);
    ctx.fillStyle = 'rgba(52,211,153,0.55)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`0x${Math.floor(scene.t * 97).toString(16).toUpperCase().padStart(4, '0')}_RESOLVE`, scene.width / 2, scene.anchor + scene.sizePx * 0.9);
    scanlines(scene, 3, 0.14);
    vignette(scene);
  },
});

/* -------------------------------------------------------------- biolumen ripple */

const biolumenRipple: LyricRenderer = makeEffect({
  id: 'biolumen-ripple',
  name: 'Biolumen Ripple',
  category: 'Atmospheric',
  description: 'Pale bioluminescent type with blue-green ripples expanding behind it.',
  font: SANS,
  weight: 600,
  casing: 'none',
  size: 0.13,
  maxWidth: 0.8,
  duration: 3.6,
  draw(scene) {
    stage(scene, '#01080b');
    const { ctx, width, height } = scene;
    const p = (Math.sin((scene.t / 1.8) * Math.PI) + 1) / 2;
    for (let ring = 0; ring < 5; ring += 1) {
      const phase = ((scene.t / 3.6) + ring / 5) % 1;
      ctx.strokeStyle = `rgba(52,211,153,${(1 - phase) * 0.24})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(width / 2, scene.anchor, width * 0.45 * phase, height * 0.3 * phase, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    centred(scene, {
      fill: mixColour('#e0f2fe', '#ffffff', p),
      shadow: { colour: mixColour('#38bdf8', EMERALD, p), blur: scene.sizePx * (0.2 + p * 0.4) },
    });
    vignette(scene);
  },
});

/* ---------------------------------------------------------------- crt phosphor */

const crtPhosphor: LyricRenderer = makeEffect({
  id: 'crt-phosphor',
  name: 'CRT Phosphor',
  category: 'Retro & Digital',
  description: 'Green phosphor terminal with scanlines, a soft refresh roll and analog flicker.',
  font: MONO,
  weight: 700,
  casing: 'upper',
  size: 0.11,
  maxWidth: 0.78,
  duration: 4,
  draw(scene) {
    stage(scene, '#020603');
    const { ctx, width, height } = scene;
    const glow = ctx.createRadialGradient(width / 2, scene.anchor, 0, width / 2, scene.anchor, width * 0.5);
    glow.addColorStop(0, 'rgba(34,197,94,0.16)');
    glow.addColorStop(1, 'rgba(34,197,94,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    const flicker = 0.9 + 0.1 * Math.sin(scene.t * 26);
    centred(scene, {
      alpha: flicker,
      fill: '#4ade80',
      shadow: { colour: '#22c55e', blur: scene.sizePx * 0.28 },
    });
    ctx.save();
    ctx.globalAlpha = 0.16;
    const roll = ((scene.t / 4) % 1) * height;
    const band = ctx.createLinearGradient(0, roll - height * 0.12, 0, roll + height * 0.12);
    band.addColorStop(0, 'rgba(74,222,128,0)');
    band.addColorStop(0.5, 'rgba(74,222,128,0.5)');
    band.addColorStop(1, 'rgba(74,222,128,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, roll - height * 0.12, width, height * 0.24);
    ctx.restore();
    scanlines(scene, 2.5, 0.35);
    vignette(scene);
  },
});

/* ------------------------------------------------------------- prism reflection */

const prismReflection: LyricRenderer = makeEffect({
  id: 'prism-reflection',
  name: 'Prism Reflection',
  category: '3D & Spatial',
  description: 'Cyan and rose ghost reflections separate from the white glyphs like a prism.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 3.2,
  draw(scene) {
    stage(scene, '#04070c');
    const { width } = scene;
    const p = (Math.sin((scene.t / 1.6) * Math.PI - Math.PI / 2) + 1) / 2;
    const spread = scene.sizePx * (0.03 + p * 0.14);
    scene.lines.forEach((line, index) => {
      const y = lineBaseline(scene, index);
      drawLine(scene, line, width / 2 - spread, y, { fill: `rgba(56,189,248,${0.75 - p * 0.5})` });
      drawLine(scene, line, width / 2 + spread, y, { fill: `rgba(244,63,94,${0.75 - p * 0.5})` });
    });
    centred(scene, { scale: 1 + p * 0.04, fill: '#fff' });
    vignette(scene);
  },
});

/* ---------------------------------------------------------------- solar plasma */

const solarPlasma: LyricRenderer = makeEffect({
  id: 'solar-plasma',
  name: 'Solar Plasma',
  category: 'Atmospheric',
  description: 'White type inside an orange, red and yellow plasma corona with turbulent blur.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 2.4,
  draw(scene) {
    stage(scene, '#0a0302');
    const { ctx, width, height } = scene;
    const p = (Math.sin((scene.t / 1.6) * Math.PI) + 1) / 2;
    const flare = ctx.createRadialGradient(width / 2, scene.anchor, 0, width / 2, scene.anchor, width * 0.42);
    flare.addColorStop(0, `rgba(234,179,8,${0.15 + p * 0.12})`);
    flare.addColorStop(0.5, `rgba(239,68,68,${0.1 + p * 0.1})`);
    flare.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = flare;
    ctx.fillRect(0, 0, width, height);
    centred(scene, {
      scale: 1 + p * 0.03,
      blur: p * scene.sizePx * 0.04,
      fill: '#fff',
      shadow: { colour: '#ef4444', blur: scene.sizePx * 0.4 },
    });
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- gravity well */

const gravityWell: LyricRenderer = makeEffect({
  id: 'gravity-well',
  name: 'Gravity Well',
  category: '3D & Spatial',
  description: 'The lyric is pulled out of a blurred spiral singularity into the light.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.8,
  duration: 2.4,
  draw(scene) {
    stage(scene, '#030109');
    const { ctx, width, height } = scene;
    const phase = (scene.t % 2) / 2;
    const p = easeOutCubic(clamp(phase / 0.5));
    for (let ring = 0; ring < 6; ring += 1) {
      const angle = scene.t * 0.7 + ring * 1.1;
      ctx.strokeStyle = `rgba(192,132,252,${0.18 * (1 - phase)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 32; i += 1) {
        const t = i / 32;
        const r = (scene.sizePx * (0.5 + t * 3.2)) * (0.5 + p * 0.5);
        const a = angle + t * Math.PI * 3;
        const x = width / 2 + Math.cos(a) * r;
        const y = scene.anchor + Math.sin(a) * r * 0.5;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    centred(scene, {
      scale: 1.6 - 0.65 * p,
      rotate: (1 - p) * -0.17,
      blur: (1 - p) * scene.sizePx * 0.2,
      alpha: p,
      fill: p > 0.55 ? '#fff' : PURPLE,
      shadow: { colour: PURPLE, blur: scene.sizePx * 0.3 },
    });
    ctx.fillStyle = 'rgba(0,0,0,0.9)';
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, scene.sizePx * 0.12, 0, Math.PI * 2);
    ctx.fill();
    vignette(scene);
  },
});

/* -------------------------------------------------------------- volumetric fog */

const volumetricFog: LyricRenderer = makeEffect({
  id: 'volumetric-fog',
  name: 'Volumetric Fog',
  category: '3D & Spatial',
  description: 'Type half-buried in volumetric haze, lit by a searching spotlight.',
  font: SANS,
  weight: 600,
  casing: 'none',
  size: 0.13,
  maxWidth: 0.82,
  duration: 5,
  draw(scene) {
    stage(scene, '#070b10');
    const { ctx, width, height } = scene;
    for (let i = 0; i < 5; i += 1) {
      const x = width * (0.2 + hash(i * 7) * 0.6) + Math.sin(scene.t * 0.2 + i) * width * 0.1;
      const fog = ctx.createRadialGradient(x, height * (0.4 + hash(i * 11) * 0.3), 0, x, height * 0.5, width * 0.4);
      fog.addColorStop(0, 'rgba(140,170,210,0.045)');
      fog.addColorStop(1, 'rgba(140,170,210,0)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, width, height);
    }
    const search = ((scene.t / 5) % 1) * width;
    centred(scene, { fill: '#fff', alpha: 0.35 });
    withClip(ctx, search - width * 0.18, 0, width * 0.36, height, () => {
      centred(scene, { fill: '#fff', shadow: { colour: 'rgba(160,210,255,0.5)', blur: scene.sizePx * 0.3 } });
    });
    vignette(scene);
  },
});

/* ------------------------------------------------------------- ferrofluid pulse */

const ferrofluidPulse: LyricRenderer = makeEffect({
  id: 'ferrofluid-pulse',
  name: 'Ferrofluid Pulse',
  category: 'Textures & Materials',
  description: 'Magnetic ferrofluid spikes breathe through tracking and contrast, dark to lit.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.9,
  tracking: -0.05,
  duration: 2.8,
  draw(scene) {
    stage(scene, '#060608');
    const { ctx, width } = scene;
    const p = (Math.sin((scene.t / 1.4) * Math.PI) + 1) / 2;
    const colour = mixColour('#27272a', '#ffffff', p);
    const tracking = scene.sizePx * (-0.05 + 0.13 * p);
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: colour,
        tracking,
        shadow: { colour: 'rgba(56,189,248,0.55)', blur: scene.sizePx * 0.3 * p },
      });
    });
    for (let i = 0; i < 12; i += 1) {
      const x = width * (0.2 + (i / 11) * 0.6);
      const h = scene.sizePx * 0.4 * p * (hash(i * 3) + 0.3);
      ctx.strokeStyle = `rgba(56,189,248,${0.25 * p})`;
      ctx.beginPath();
      ctx.moveTo(x, scene.anchor - scene.sizePx * 1.1);
      ctx.lineTo(x, scene.anchor - scene.sizePx * 1.1 - h);
      ctx.stroke();
    }
    vignette(scene);
  },
});

/* ------------------------------------------------------------------ vhs tracking */

const vhsTracking: LyricRenderer = makeEffect({
  id: 'vhs-tracking',
  name: 'VHS Tracking',
  category: 'Retro & Digital',
  description: 'Analog tape tracking error with amber type, glitch bands and a PLAY timestamp.',
  font: MONO,
  weight: 600,
  casing: 'upper',
  size: 0.11,
  maxWidth: 0.8,
  duration: 4,
  draw(scene) {
    stage(scene, '#050505');
    const { ctx, width, height } = scene;
    const jitter = Math.sin(scene.t * 13) * 4;
    const bands = 5;
    for (let band = 0; band < bands; band += 1) {
      const y = ((scene.t * 18 + band * 74) % (height + 40)) - 20;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, y, width, 2);
    }
    ctx.save();
    ctx.translate(jitter, 0);
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: AMBER,
        shadow: { colour: 'rgba(251,191,36,0.35)', blur: scene.sizePx * 0.2 },
      });
    });
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= 0.7;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, height - scene.sizePx * 0.55, width, scene.sizePx * 0.55);
    setFont(scene, Math.max(7, scene.sizePx * 0.24), 500, MONO);
    ctx.fillStyle = EMERALD;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PLAY ► 0:02:14', width / 2, height - scene.sizePx * 0.27);
    ctx.restore();
    scanlines(scene, 3, 0.24);
    vignette(scene);
  },
});

/* --------------------------------------------------------------- vaporwave grid */

const vaporwaveGrid: LyricRenderer = makeEffect({
  id: 'vaporwave-grid',
  name: 'Vaporwave Grid',
  category: 'Retro & Digital',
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

/* ----------------------------------------------------------------- cyber weave */

const cyberWeave: LyricRenderer = makeEffect({
  id: 'cyber-weave',
  name: 'Cyber Weave',
  category: 'Retro & Digital',
  description: 'Circuit traces weave beneath white type while the underline cycles cyan to rose.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.8,
  duration: 3,
  draw(scene) {
    stage(scene, '#04070b');
    const { ctx, width, height } = scene;
    const p = (Math.sin((scene.t / 1.5) * Math.PI - Math.PI / 2) + 1) / 2;
    const colour = mixColour(CYAN, PINK, p);
    for (let i = 0; i < 7; i += 1) {
      const y = height * (0.18 + i * 0.1);
      ctx.strokeStyle = `rgba(56,189,248,${0.08 + hash(i) * 0.12})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= width; x += 24) {
        ctx.lineTo(x, y + Math.round(Math.sin(x * 0.02 + i) * 6) * 4);
      }
      ctx.stroke();
    }
    centred(scene, { fill: '#fff', shadow: { colour, blur: scene.sizePx * 0.22 } });
    const lineW = Math.max(...scene.lines.map((line) => lineWidth(scene, line)));
    const y = scene.anchor + scene.sizePx * (scene.lines.length * 0.7 + 0.35);
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1.5, scene.sizePx * 0.025);
    ctx.shadowColor = colour;
    ctx.shadowBlur = scene.sizePx * 0.3;
    ctx.beginPath();
    ctx.moveTo(width / 2 - lineW / 2, y);
    ctx.lineTo(width / 2 + lineW / 2, y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    vignette(scene);
  },
});

/* ---------------------------------------------------------------- golden bokeh */

const goldenBokeh: LyricRenderer = makeEffect({
  id: 'golden-bokeh',
  name: 'Golden Bokeh',
  category: 'Neon & Light',
  description: 'Golden-hour type surrounded by drifting, soft-focus bokeh discs.',
  font: SANS,
  weight: 600,
  casing: 'none',
  size: 0.13,
  maxWidth: 0.82,
  duration: 4.8,
  draw(scene) {
    stage(scene, '#120b02');
    const { ctx, width, height } = scene;
    for (let i = 0; i < 34; i += 1) {
      const seed = hash(i * 7);
      const x = hash(i * 13) * width + Math.sin(scene.t * 0.2 + i) * 18;
      const y = (hash(i * 17) * height + scene.t * (5 + seed * 12)) % height;
      const r = scene.sizePx * (0.12 + seed * 0.45);
      const bokeh = ctx.createRadialGradient(x, y, 0, x, y, r);
      bokeh.addColorStop(0, 'rgba(253,224,71,0.2)');
      bokeh.addColorStop(0.7, 'rgba(234,179,8,0.08)');
      bokeh.addColorStop(1, 'rgba(234,179,8,0)');
      ctx.fillStyle = bokeh;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    centred(scene, {
      fill: '#fef08a',
      shadow: { colour: '#fde047', blur: scene.sizePx * 0.4 },
    });
    vignette(scene);
  },
});

/* ------------------------------------------------------------------ nebula burn */

const nebulaBurn: LyricRenderer = makeEffect({
  id: 'nebula-burn',
  name: 'Nebula Burn',
  category: 'Atmospheric',
  description: 'Cosmic gradient type burning through purple and blue with a starfield.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 4,
  draw(scene) {
    stage(scene, '#02020a');
    const { ctx, width, height } = scene;
    for (let i = 0; i < 70; i += 1) {
      ctx.fillStyle = `rgba(255,255,255,${0.1 + hash(i * 5) * 0.5})`;
      ctx.fillRect(hash(i * 11) * width, hash(i * 13) * height, 1, 1);
    }
    const p = (Math.sin((scene.t / 2.5) * Math.PI) + 1) / 2;
    const gradient = ctx.createRadialGradient(width * (0.4 + p * 0.2), scene.anchor, 0, width / 2, scene.anchor, width * 0.55);
    gradient.addColorStop(0, '#c084fc');
    gradient.addColorStop(0.5, '#38bdf8');
    gradient.addColorStop(1, '#050510');
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: gradient as unknown as string,
        shadow: { colour: 'rgba(192,132,252,0.4)', blur: scene.sizePx * 0.3 },
      });
    });
    vignette(scene);
  },
});

/* ------------------------------------------------------------------ acid liquid */

const acidLiquid: LyricRenderer = makeEffect({
  id: 'acid-liquid',
  name: 'Acid Liquid',
  category: 'Textures & Materials',
  description: 'Acid gradient that melts and warps through the glyphs on a rolling diagonal.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 3.6,
  draw(scene) {
    stage(scene, '#04060a');
    const { ctx, width } = scene;
    const p = (Math.sin((scene.t / 1.8) * Math.PI * 2) + 1) / 2;
    const gradient = ctx.createLinearGradient(width * (0.15 + p * 0.2), 0, width * (0.85 - p * 0.2), scene.height);
    gradient.addColorStop(0, '#a3e635');
    gradient.addColorStop(0.5, '#22d3ee');
    gradient.addColorStop(1, '#f43f5e');
    const chars = charUnits(scene);
    chars.forEach((char) => {
      const dy = Math.sin(scene.t * 2 + char.index * 0.7) * scene.sizePx * 0.05;
      drawUnit(scene, char, { dy, scaleY: 1 + Math.sin(scene.t * 1.6 + char.index) * 0.04 }, () => {
        drawLine(scene, char.text, 0, 0, {
          fill: gradient as unknown as string,
          shadow: { colour: 'rgba(34,211,238,0.35)', blur: scene.sizePx * 0.18 },
        });
      });
    });
    vignette(scene);
  },
});

/* -------------------------------------------------------------- cyber equalizer */

const cyberEqualizer: LyricRenderer = makeEffect({
  id: 'cyber-equalizer',
  name: 'Cyber Equalizer',
  category: 'Retro & Digital',
  description: 'Equalizer bars rise behind gradient type that reveals from the baseline.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.8,
  duration: 2.4,
  draw(scene) {
    stage(scene, '#030608');
    const { ctx, width, height } = scene;
    const bars = 28;
    for (let i = 0; i < bars; i += 1) {
      const level = (Math.sin(scene.t * 3 + i * 0.6) * 0.5 + 0.5) * (0.15 + hash(i) * 0.55);
      const barW = width / bars - 3;
      const x = 2 + i * (width / bars);
      const colour = mixColour('#34d399', '#f43f5e', i / bars);
      ctx.fillStyle = withAlphaLocal(colour, 0.2);
      ctx.fillRect(x, height, barW, -level * height * 0.5);
    }
    const gradient = ctx.createLinearGradient(0, scene.anchor + scene.sizePx, 0, scene.anchor - scene.sizePx);
    gradient.addColorStop(0, '#34d399');
    gradient.addColorStop(0.5, '#38bdf8');
    gradient.addColorStop(1, '#f43f5e');
    const reveal = (Math.sin(scene.t * ((Math.PI * 2) / 1.2)) + 1) / 2;
    const top = scene.anchor + scene.sizePx * 0.9 - scene.sizePx * 1.8 * (0.4 + reveal * 0.6);
    withClip(ctx, 0, top, width, height, () => {
      scene.lines.forEach((line, index) => {
        drawLine(scene, line, width / 2, lineBaseline(scene, index), {
          fill: gradient as unknown as string,
          shadow: { colour: 'rgba(56,189,248,0.4)', blur: scene.sizePx * 0.3 },
        });
      });
    });
    vignette(scene);
  },
});

export const LYRICFX_EFFECTS: LyricRenderer[] = [
  karaokeSweep,
  lineFocus,
  genreTheme,
  waveformStretch,
  tunnelZoom,
  strobeShutter,
  zeroGravity,
  cyberHud,
  harmonySplit,
  vinylGroove,
  matrixStream,
  lightningArc,
  crystalGlass,
  thermalHeat,
  seismicTremor,
  velvetShadow,
  supernovaFlare,
  anamorphicStreak,
  spatialDoppler,
  quantumShift,
  biolumenRipple,
  crtPhosphor,
  prismReflection,
  solarPlasma,
  gravityWell,
  volumetricFog,
  ferrofluidPulse,
  vhsTracking,
  vaporwaveGrid,
  cyberWeave,
  goldenBokeh,
  nebulaBurn,
  acidLiquid,
  cyberEqualizer,
];
