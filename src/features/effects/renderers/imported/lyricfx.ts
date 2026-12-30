/**
 * LyricFX group — the thirty-four motion / glow / cyber modules from the
 * reference LyricFX grid, rebuilt for the composition canvas.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { fontSpec } from '@/engine/text';
import {
  charUnits,
  clamp,
  easeOutExpo,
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
  stage,
  vignette,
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

const quantumShift: LyricRenderer = makeEffect({
  id: 'quantum-shift',
  name: 'Quantum Shift',
  category: 'Typography',
  description: 'A spectral typographic signal resolves from quantum noise into crisp, iridescent lettering.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.82,
  duration: 3.6,
  draw(scene) {
    const { ctx, width, t } = scene;
    const target = scene.lines.join(' ');
    const progress = clamp(t / 2.5);
    const resolved = easeOutExpo(progress);
    const glyphs = '∆◇⌁╳∿⌘⋄';
    const decoded = Array.from(target).map((char, index) => {
      if (char === ' ') return ' ';
      const threshold = clamp(progress * 1.22 - (index / Math.max(1, target.length)) * 0.18);
      return hash(index * 31 + Math.floor(t * 15)) < threshold
        ? char
        : glyphs[Math.floor(hash(index * 13 + Math.floor(t * 22)) * glyphs.length)] ?? '◇';
    }).join('');

    // Two offset probability states converge into one clean signal.
    ctx.save();
    ctx.globalAlpha *= (1 - resolved) * 0.42;
    drawLine(scene, target, width / 2 - scene.sizePx * 0.045, scene.anchor, {
      fill: '#8b7cff',
      shadow: { colour: 'rgba(139,124,255,0.62)', blur: scene.sizePx * 0.22 },
    });
    ctx.globalAlpha = (1 - resolved) * 0.34;
    drawLine(scene, target, width / 2 + scene.sizePx * 0.045, scene.anchor, {
      fill: '#62e7f5',
      shadow: { colour: 'rgba(98,231,245,0.58)', blur: scene.sizePx * 0.2 },
    });
    ctx.restore();

    ctx.save();
    ctx.globalAlpha *= 0.45 + resolved * 0.55;
    drawLine(scene, decoded, width / 2, scene.anchor, {
      fill: '#d9f8f5',
      shadow: { colour: 'rgba(98,231,245,0.45)', blur: scene.sizePx * 0.16 },
      tracking: scene.trackingPx,
    });
    ctx.restore();

    // Delicate orbital arcs frame the signal without becoming a backdrop.
    const orbit = scene.sizePx * 0.92;
    ctx.save();
    ctx.translate(width / 2, scene.anchor);
    ctx.rotate(t * 0.22);
    ctx.strokeStyle = 'rgba(150,190,255,0.3)';
    ctx.lineWidth = Math.max(0.7, scene.sizePx * 0.009);
    ctx.setLineDash([scene.sizePx * 0.08, scene.sizePx * 0.12]);
    ctx.beginPath();
    ctx.ellipse(0, 0, orbit * 1.55, orbit * 0.48, -0.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Tiny signal points brighten as the letters lock into place.
    for (let i = 0; i < 12; i += 1) {
      const angle = i * 2.399 + t * 0.38;
      const radius = orbit * (1.05 + hash(i * 7) * 0.78);
      const x = width / 2 + Math.cos(angle) * radius * 1.45;
      const y = scene.anchor + Math.sin(angle) * radius * 0.48;
      const alpha = (0.18 + hash(i * 17) * 0.42) * (0.35 + resolved * 0.65);
      ctx.fillStyle = `rgba(185,225,255,${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.7 + hash(i * 23) * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    setFont(scene, Math.max(7, scene.sizePx * 0.19), 500, MONO);
    ctx.fillStyle = 'rgba(172,205,255,0.62)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('SIGNAL / COLLAPSE', width / 2, scene.anchor + scene.sizePx * 0.98);
  },
});

/* ---------------------------------------------------------------- crt phosphor */

const crtPhosphor: LyricRenderer = makeEffect({
  id: 'crt-phosphor',
  name: 'CRT Phosphor',
  category: 'Typography',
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










/* ------------------------------------------------------------------ vhs tracking */

const vhsTracking: LyricRenderer = makeEffect({
  id: 'vhs-tracking',
  name: 'VHS Tracking',
  category: 'Typography',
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
