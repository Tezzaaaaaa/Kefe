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
  description: 'Convincing curved-glass CRT depth, layered phosphor extrusion, RGB triads, beam refresh and analogue bloom.',
  font: MONO,
  weight: 700,
  casing: 'upper',
  size: 0.11,
  maxWidth: 0.78,
  duration: 4,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    const cx = width / 2;
    const cy = scene.anchor;
    const screenW = width * 0.88;
    const screenH = Math.min(height * 0.76, scene.sizePx * 3.7);
    const x = cx - screenW / 2;
    const y = cy - screenH / 2;
    const pulse = 0.94 + Math.sin(t * 31) * 0.025 + Math.sin(t * 7.3) * 0.025;

    // Deep glass chassis and curved phosphor field.
    const chassis = ctx.createLinearGradient(x, y, x + screenW, y + screenH);
    chassis.addColorStop(0, '#243b32');
    chassis.addColorStop(0.22, '#080f0d');
    chassis.addColorStop(0.72, '#020806');
    chassis.addColorStop(1, '#172a23');
    ctx.save();
    roundRect(ctx, x - scene.sizePx * 0.12, y - scene.sizePx * 0.12, screenW + scene.sizePx * 0.24, screenH + scene.sizePx * 0.24, scene.sizePx * 0.32);
    ctx.fillStyle = chassis;
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = scene.sizePx * 0.45;
    ctx.shadowOffsetY = scene.sizePx * 0.16;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(154,218,184,0.22)';
    ctx.lineWidth = Math.max(1, scene.sizePx * 0.025);
    ctx.stroke();
    ctx.restore();

    const glass = ctx.createRadialGradient(cx, cy - screenH * 0.2, 0, cx, cy, screenW * 0.62);
    glass.addColorStop(0, '#10291d');
    glass.addColorStop(0.68, '#06130d');
    glass.addColorStop(1, '#010503');
    ctx.save();
    roundRect(ctx, x, y, screenW, screenH, scene.sizePx * 0.24);
    ctx.clip();
    ctx.fillStyle = glass;
    ctx.fillRect(x, y, screenW, screenH);

    // Perspective phosphor shadow layers create a genuinely dimensional glyph face.
    for (let depth = 8; depth >= 1; depth -= 1) {
      const offset = depth * scene.sizePx * 0.012;
      ctx.globalAlpha = 0.18 + (8 - depth) * 0.035;
      scene.lines.forEach((line, index) => drawLine(scene, line, cx + offset, lineBaseline(scene, index) + offset, {
        fill: depth > 4 ? '#073d22' : '#087b3c',
      }));
    }
    ctx.globalAlpha = pulse;
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, cx, lineBaseline(scene, index), {
        fill: '#a5ffc0',
        shadow: { colour: '#39ff78', blur: scene.sizePx * 0.38 },
      });
      drawLine(scene, line, cx - scene.sizePx * 0.012, lineBaseline(scene, index) - scene.sizePx * 0.012, {
        fill: 'rgba(236,255,240,0.78)',
        shadow: { colour: 'rgba(89,255,142,0.7)', blur: scene.sizePx * 0.13 },
      });
    });

    // Fine RGB phosphor triads and horizontal beam structure.
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.14;
    const dot = Math.max(1, scene.sizePx * 0.012);
    for (let py = y; py < y + screenH; py += dot * 3.2) {
      for (let px = x; px < x + screenW; px += dot * 3.2) {
        ctx.fillStyle = '#ff5a5a'; ctx.fillRect(px, py, dot, dot * 1.8);
        ctx.fillStyle = '#62ff9a'; ctx.fillRect(px + dot, py, dot, dot * 1.8);
        ctx.fillStyle = '#6b9dff'; ctx.fillRect(px + dot * 2, py, dot, dot * 1.8);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.19;
    for (let py = y; py < y + screenH; py += Math.max(2, scene.sizePx * 0.055)) {
      ctx.fillStyle = '#000';
      ctx.fillRect(x, py, screenW, Math.max(1, scene.sizePx * 0.012));
    }

    // Refresh beam rolls down the curved tube with a soft phosphor afterglow.
    const roll = y + ((t * 0.42) % 1) * screenH;
    const beam = ctx.createLinearGradient(0, roll - screenH * 0.12, 0, roll + screenH * 0.12);
    beam.addColorStop(0, 'rgba(80,255,145,0)');
    beam.addColorStop(0.48, 'rgba(80,255,145,0.015)');
    beam.addColorStop(0.5, 'rgba(180,255,205,0.2)');
    beam.addColorStop(0.54, 'rgba(80,255,145,0.045)');
    beam.addColorStop(1, 'rgba(80,255,145,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(x, roll - screenH * 0.12, screenW, screenH * 0.24);

    // Curved-glass reflections and edge falloff.
    const reflection = ctx.createLinearGradient(x, y, x + screenW * 0.7, y + screenH);
    reflection.addColorStop(0, 'rgba(220,255,235,0.13)');
    reflection.addColorStop(0.18, 'rgba(220,255,235,0.035)');
    reflection.addColorStop(0.42, 'rgba(220,255,235,0)');
    reflection.addColorStop(1, 'rgba(0,0,0,0.26)');
    ctx.fillStyle = reflection;
    ctx.fillRect(x, y, screenW, screenH);
    const edge = ctx.createRadialGradient(cx, cy, screenH * 0.12, cx, cy, screenW * 0.62);
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(0.72, 'rgba(0,0,0,0.04)');
    edge.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = edge;
    ctx.fillRect(x, y, screenW, screenH);
    ctx.restore();

    // Small hardware-style status marks sit outside the active glass.
    setFont(scene, Math.max(6, scene.sizePx * 0.13), 500, MONO);
    ctx.fillStyle = 'rgba(145,255,177,0.62)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('PHOSPHOR / PERSISTENCE', x + scene.sizePx * 0.04, y + screenH + scene.sizePx * 0.2);
    ctx.textAlign = 'right';
    ctx.fillText('60 Hz  ·  RGB', x + screenW - scene.sizePx * 0.04, y + screenH + scene.sizePx * 0.2);
    vignette(scene);
  },
});










/* ------------------------------------------------------------------ vhs tracking */

const vhsTracking: LyricRenderer = makeEffect({
  id: 'vhs-tracking',
  name: 'VHS Tracking',
  category: 'Typography',
  description: 'A dimensional analogue tape playback deck with chroma-separated lettering, unstable tracking bands, tape noise and embossed OSD.',
  font: MONO,
  weight: 700,
  casing: 'upper',
  size: 0.11,
  maxWidth: 0.8,
  duration: 4,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    const cx = width / 2;
    const cy = scene.anchor;
    const panelW = width * 0.88;
    const panelH = Math.min(height * 0.78, scene.sizePx * 4.0);
    const x = cx - panelW / 2;
    const y = cy - panelH / 2;
    const phase = t * 0.7;
    const wobble = Math.sin(t * 12.7) * scene.sizePx * 0.018;
    const tracking = (Math.sin(t * 2.8) * 0.5 + 0.5);

    // Recessed tape-deck surface with bevelled, layered depth.
    const shell = ctx.createLinearGradient(x, y, x + panelW, y + panelH);
    shell.addColorStop(0, '#55504a');
    shell.addColorStop(0.12, '#17191d');
    shell.addColorStop(0.58, '#080a0e');
    shell.addColorStop(1, '#343238');
    ctx.save();
    roundRect(ctx, x - scene.sizePx * 0.13, y - scene.sizePx * 0.13, panelW + scene.sizePx * 0.26, panelH + scene.sizePx * 0.26, scene.sizePx * 0.22);
    ctx.fillStyle = shell;
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = scene.sizePx * 0.5;
    ctx.shadowOffsetY = scene.sizePx * 0.17;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = Math.max(1, scene.sizePx * 0.025);
    ctx.stroke();

    const inset = ctx.createLinearGradient(x, y, x, y + panelH);
    inset.addColorStop(0, '#080c12');
    inset.addColorStop(0.55, '#15131a');
    inset.addColorStop(1, '#05070b');
    roundRect(ctx, x, y, panelW, panelH, scene.sizePx * 0.12);
    ctx.fillStyle = inset;
    ctx.fill();
    ctx.save();
    roundRect(ctx, x, y, panelW, panelH, scene.sizePx * 0.12);
    ctx.clip();

    // Tape transport rails and recessed mechanical details.
    ctx.strokeStyle = 'rgba(194,201,211,0.16)';
    ctx.lineWidth = Math.max(1, scene.sizePx * 0.018);
    for (let i = 0; i < 4; i += 1) {
      const yy = y + panelH * (0.13 + i * 0.045);
      ctx.beginPath(); ctx.moveTo(x + panelW * 0.06, yy); ctx.lineTo(x + panelW * 0.94, yy); ctx.stroke();
    }
    // Two subtle reel hubs imply physical tape transport behind the image.
    for (let side = -1; side <= 1; side += 2) {
      const rx = cx + side * panelW * 0.31;
      const ry = y + panelH * 0.27;
      const radius = panelH * 0.115;
      const spin = phase * side;
      ctx.fillStyle = 'rgba(5,7,10,0.72)';
      ctx.beginPath(); ctx.arc(rx, ry, radius * 1.18, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(198,205,215,0.26)';
      ctx.lineWidth = Math.max(1, scene.sizePx * 0.018);
      ctx.beginPath(); ctx.arc(rx, ry, radius, 0, Math.PI * 2); ctx.stroke();
      ctx.save();
      ctx.translate(rx, ry); ctx.rotate(spin);
      for (let spoke = 0; spoke < 3; spoke += 1) {
        ctx.rotate(Math.PI * 2 / 3);
        ctx.strokeStyle = 'rgba(228,190,130,0.45)';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(radius * 0.78, 0); ctx.stroke();
      }
      ctx.restore();
    }

    // Chromatic ghost channels and a thick, physically offset text extrusion.
    const textY = cy + panelH * 0.08;
    for (let depth = 7; depth >= 1; depth -= 1) {
      const d = depth * scene.sizePx * 0.012;
      scene.lines.forEach((line, index) => drawLine(scene, line, cx + d, lineBaseline(scene, index) + d, {
        fill: depth > 4 ? '#382817' : '#8a5a24',
        alpha: 0.72,
      }));
    }
    ctx.globalAlpha = 0.42;
    scene.lines.forEach((line, index) => drawLine(scene, line, cx - scene.sizePx * 0.045 + wobble, lineBaseline(scene, index), {
      fill: '#ff4b75',
      shadow: { colour: 'rgba(255,40,100,0.5)', blur: scene.sizePx * 0.12 },
    }));
    ctx.globalAlpha = 0.5;
    scene.lines.forEach((line, index) => drawLine(scene, line, cx + scene.sizePx * 0.045 - wobble, lineBaseline(scene, index), {
      fill: '#48d9ff',
      shadow: { colour: 'rgba(50,210,255,0.5)', blur: scene.sizePx * 0.12 },
    }));
    ctx.globalAlpha = 1;
    scene.lines.forEach((line, index) => drawLine(scene, line, cx + wobble, lineBaseline(scene, index), {
      fill: '#f5dfb7',
      shadow: { colour: 'rgba(255,184,91,0.35)', blur: scene.sizePx * 0.18 },
    }));

    // Tracking faults shear narrow strips of the actual lyric, never a generic full-screen glitch.
    const faultY = y + panelH * (0.4 + tracking * 0.38);
    const faultH = Math.max(2, scene.sizePx * 0.14);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, faultY, panelW, faultH); ctx.clip();
    ctx.translate(Math.sin(t * 24) * scene.sizePx * 0.22, 0);
    ctx.globalAlpha = 0.86;
    scene.lines.forEach((line, index) => drawLine(scene, line, cx + wobble, lineBaseline(scene, index), { fill: '#fff0d5' }));
    ctx.restore();

    // Tape dropout, head-switch noise and moving horizontal sync bars.
    for (let i = 0; i < 9; i += 1) {
      const yy = y + ((t * (18 + i * 2) + i * panelH * 0.19) % panelH);
      const bandW = panelW * (0.12 + hash(i * 17) * 0.7);
      const bx = x + hash(i * 29) * (panelW - bandW);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,238,208,0.18)' : 'rgba(90,210,230,0.11)';
      ctx.fillRect(bx, yy, bandW, Math.max(1, scene.sizePx * 0.018));
    }
    const headNoise = y + panelH - scene.sizePx * 0.16;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x, headNoise, panelW, scene.sizePx * 0.05);

    // Glass reflection over the deck display.
    const sheen = ctx.createLinearGradient(x, y, x + panelW * 0.72, y + panelH);
    sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
    sheen.addColorStop(0.3, 'rgba(255,255,255,0.025)');
    sheen.addColorStop(0.65, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, panelW, panelH);
    ctx.restore();

    // Raised on-screen display with tactile segmented labels.
    setFont(scene, Math.max(7, scene.sizePx * 0.19), 600, MONO);
    ctx.fillStyle = '#f0d8a9';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = scene.sizePx * 0.08;
    ctx.fillText('SP  •  TRACKING', x + scene.sizePx * 0.12, y + scene.sizePx * 0.1);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9ce7d2';
    ctx.fillText('CH 03  /  STEREO', x + panelW - scene.sizePx * 0.12, y + scene.sizePx * 0.1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#f6e5c8';
    ctx.fillText('▶ PLAY   00:02:14   SP', cx, y + panelH - scene.sizePx * 0.12);
    ctx.shadowBlur = 0;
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
