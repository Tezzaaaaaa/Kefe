/**
 * Title Sequence — the cinematic title-card engine from `lyric-effect-suite.html`.
 *
 * This is a direct translation of the reference compositor: six themes, four
 * parallax mountain ridges with haze, a god-ray/bokeh/dust light source,
 * per-letter rise + blur + chroma-split + gradient fill, kicker tracking,
 * underline wipe, specular sweep, two-stage bloom, anamorphic flare, grade,
 * vignette, film grain and letterbox bars.
 *
 * The reference renders at 1280 × 720 (at 1.5× internally). This version keeps
 * the same logical 1280 × 720 frame and scales it to the stage, so every
 * constant below can stay identical to the source.
 */

export interface TitleTheme {
  id: string;
  name: string;
  sky: [string, string, string, string];
  mtn: [string, string, string, string];
  light: string;
  type: [string, string, string, string];
  edge: string;
  accent: string;
  font: string;
  track: number;
}

export const TITLE_THEMES: TitleTheme[] = [
  {
    id: 'golden',
    name: 'Golden Hour',
    sky: ['#1b1230', '#7a3b52', '#e9885a', '#ffd9a1'],
    mtn: ['#8a4a58', '#5d3048', '#3a2140', '#150e22'],
    light: '#ffcf8a',
    type: ['#fffbe8', '#f6d57a', '#c58b2e', '#ffeeb0'],
    edge: '#4a2c06',
    accent: '#ffb347',
    font: '600 {s}px Cinzel,serif',
    track: 0.08,
  },
  {
    id: 'ice',
    name: 'Nordic Ice',
    sky: ['#05101f', '#16365e', '#4f8fc0', '#cfeaff'],
    mtn: ['#5d86a8', '#3b5f86', '#1f3a5c', '#0a1829'],
    light: '#bfe6ff',
    type: ['#ffffff', '#d5ecff', '#7fb2dd', '#f4fbff'],
    edge: '#0c2744',
    accent: '#7fd4ff',
    font: '500 {s}px "Space Grotesk",sans-serif',
    track: 0.16,
  },
  {
    id: 'noir',
    name: 'Neon Noir',
    sky: ['#07020f', '#2a0a4a', '#7b1d78', '#ff4fa3'],
    mtn: ['#5b1a6e', '#3a1052', '#220a38', '#0a0316'],
    light: '#ff6ad5',
    type: ['#ffffff', '#ffc2f0', '#ff4fd8', '#8cf5ff'],
    edge: '#3a0a40',
    accent: '#35e8ff',
    font: '700 {s}px "Space Grotesk",sans-serif',
    track: 0.05,
  },
  {
    id: 'emerald',
    name: 'Emerald Dusk',
    sky: ['#02100d', '#0b3b33', '#1f7a62', '#b5f2d0'],
    mtn: ['#2c7a63', '#1d5748', '#103a30', '#051a15'],
    light: '#c8ffe0',
    type: ['#f2fff8', '#b4f5d0', '#3ab08a', '#e6fff2'],
    edge: '#052b20',
    accent: '#7dffc0',
    font: '700 {s}px "DM Sans",sans-serif',
    track: 0.1,
  },
  {
    id: 'crimson',
    name: 'Crimson Film',
    sky: ['#0b0203', '#3a0a10', '#a3202c', '#ff8a5c'],
    mtn: ['#7a2230', '#4e1320', '#2c0a14', '#0d0306'],
    light: '#ff9a6a',
    type: ['#ffffff', '#ffd6cc', '#ff5a4a', '#fff0ea'],
    edge: '#3a0a0e',
    accent: '#ff5a4a',
    font: '800 {s}px "Playfair Display",serif',
    track: 0.04,
  },
  {
    id: 'mono',
    name: 'Monochrome',
    sky: ['#050505', '#1c1c1c', '#5a5a5a', '#d8d8d8'],
    mtn: ['#6a6a6a', '#444444', '#262626', '#0b0b0b'],
    light: '#ffffff',
    type: ['#ffffff', '#e0e0e0', '#8a8a8a', '#f4f4f4'],
    edge: '#111111',
    accent: '#ffffff',
    font: '900 {s}px Roboto,sans-serif',
    track: 0.12,
  },
];

export function titleTheme(id: string): TitleTheme {
  return TITLE_THEMES.find((theme) => theme.id === id) ?? TITLE_THEMES[0]!;
}

export interface TitleSequenceOptions {
  width: number;
  height: number;
  title: string;
  kicker: string;
  /** Seconds into the card (0 – 4.5). */
  time: number;
  theme: TitleTheme;
  bloom: number;
  grain: number;
  flare: number;
  rays: number;
  camera: number;
  /** Line-level fade from the composition. */
  alpha: number;
}

const W = 1280;
const H = 720;
const DUR = 4.5;

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

function ease(value: number): number {
  return 1 - Math.pow(1 - value, 3);
}

function rgb(hex: string): [number, number, number] {
  let value = hex.replace('#', '');
  if (value.length === 3) value = value.replace(/./g, '$&$&');
  const parsed = Number.parseInt(value, 16);
  return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
}

function rgba(hex: string, alpha: number): string {
  return `rgba(${rgb(hex).join(',')},${alpha})`;
}

interface Camera {
  bokeh: { x: number; y: number; r: number; v: number; d: number; light: boolean }[];
  dust: { x: number; y: number; v: number; s: number; p: number }[];
}

let camera: Camera | null = null;

function dustField(): Camera {
  if (camera) return camera;
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  camera = {
    bokeh: Array.from({ length: 40 }, () => ({
      x: random(),
      y: random(),
      r: 6 + random() * random() * 50,
      v: 3 + random() * 9,
      d: random(),
      light: random() > 0.5,
    })),
    dust: Array.from({ length: 110 }, () => ({
      x: random(),
      y: random(),
      v: 4 + random() * 10,
      s: 0.6 + random() * 1.4,
      p: random() * 6.3,
    })),
  };
  return camera;
}

function canvas2d(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

let textLayer: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
let bloomLayer: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
let bloomTiny: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
let grainTile: CanvasPattern | null = null;
let grainCanvas: HTMLCanvasElement | null = null;

function layers(width: number, height: number) {
  if (!textLayer || textLayer.canvas.width !== width || textLayer.canvas.height !== height) {
    const made = canvas2d(width, height);
    if (!made.ctx) return null;
    textLayer = { canvas: made.canvas, ctx: made.ctx };
  }
  if (!bloomLayer) {
    const made = canvas2d(320, 180);
    if (!made.ctx) return null;
    bloomLayer = { canvas: made.canvas, ctx: made.ctx };
  }
  if (!bloomTiny) {
    const made = canvas2d(80, 45);
    if (!made.ctx) return null;
    bloomTiny = { canvas: made.canvas, ctx: made.ctx };
  }
  return { text: textLayer, bloom: bloomLayer, tiny: bloomTiny };
}

function makeGrain(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (grainTile) return grainTile;
  grainCanvas = document.createElement('canvas');
  grainCanvas.width = 256;
  grainCanvas.height = 256;
  const grainCtx = grainCanvas.getContext('2d');
  if (!grainCtx) return null;
  const image = grainCtx.createImageData(256, 256);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = Math.random() * 255;
    image.data[i + 1] = Math.random() * 255;
    image.data[i + 2] = Math.random() * 255;
    image.data[i + 3] = 255;
  }
  grainCtx.putImageData(image, 0, 0);
  grainTile = ctx.createPattern(grainCanvas, 'repeat');
  return grainTile;
}

function mountains(ctx: CanvasRenderingContext2D, theme: TitleTheme, time: number): void {
  for (let layer = 0; layer < 4; layer += 1) {
    const base = H * (0.5 + 0.1 * layer);
    const amplitude = 74 - layer * 10;
    const shift = (3 + layer * 5) * time * 0.6;
    const phase = layer * 1.7;
    ctx.beginPath();
    ctx.moveTo(-20, H + 20);
    for (let x = -20; x <= W + 20; x += 16) {
      const X = x + shift;
      ctx.lineTo(
        x,
        base -
          amplitude *
            (0.55 * Math.sin(X * 0.004 + phase) +
              0.3 * Math.sin(X * 0.011 + phase * 2) +
              0.15 * Math.sin(X * 0.027 + phase * 3)),
      );
    }
    ctx.lineTo(W + 20, H + 20);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, base - amplitude, 0, H);
    fill.addColorStop(0, theme.mtn[layer]!);
    fill.addColorStop(1, theme.mtn[Math.min(3, layer + 1)]!);
    ctx.fillStyle = fill;
    ctx.fill();
    const haze = ctx.createLinearGradient(0, base - 50, 0, base + 70);
    haze.addColorStop(0, rgba(theme.light, 0));
    haze.addColorStop(0.55, rgba(theme.light, 0.16 - layer * 0.03));
    haze.addColorStop(1, rgba(theme.light, 0));
    ctx.fillStyle = haze;
    ctx.fillRect(0, base - 50, W, 120);
  }
}

function backdrop(ctx: CanvasRenderingContext2D, theme: TitleTheme, time: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.75);
  theme.sky.forEach((colour, index) => sky.addColorStop(index / 3, colour));
  ctx.fillStyle = sky;
  ctx.fillRect(-40, -40, W + 80, H + 80);
  mountains(ctx, theme, time);
  for (let band = 0; band < 3; band += 1) {
    const y = H * (0.62 + band * 0.1) + Math.sin(time * 0.3 + band) * 8;
    const fade = ctx.createLinearGradient(0, y - 40, 0, y + 40);
    fade.addColorStop(0, rgba(theme.light, 0));
    fade.addColorStop(0.5, rgba(theme.light, 0.05));
    fade.addColorStop(1, rgba(theme.light, 0));
    ctx.fillStyle = fade;
    ctx.fillRect(((time * (10 + band * 8)) % W) - W, y - 40, W * 2, 80);
  }
}

function lightSource(
  ctx: CanvasRenderingContext2D,
  theme: TitleTheme,
  time: number,
  lx: number,
  ly: number,
  flare: number,
  rays: number,
): void {
  ctx.globalCompositeOperation = 'lighter';

  let glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 460);
  glow.addColorStop(0, rgba(theme.light, 0.6 * (1 + flare * 0.7)));
  glow.addColorStop(0.35, rgba(theme.light, 0.16));
  glow.addColorStop(1, rgba(theme.light, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 60);
  glow.addColorStop(0, `rgba(255,255,255,${0.9 + flare * 0.1})`);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(lx - 70, ly - 70, 140, 140);

  for (let ray = 0; ray < 22; ray += 1) {
    const angle = (ray * Math.PI * 2) / 22 + time * 0.03;
    const width = 14 + 18 * Math.sin(ray * 3.1) ** 2;
    const alpha = 0.1 * rays * (0.5 + 0.5 * Math.sin(ray * 7.3 + time * 0.8)) * (1 + flare);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);
    const beam = ctx.createLinearGradient(0, 0, 950, 0);
    beam.addColorStop(0, rgba(theme.light, alpha));
    beam.addColorStop(1, rgba(theme.light, 0));
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(950, -width);
    ctx.lineTo(950, width);
    ctx.fill();
    ctx.restore();
  }

  const field = dustField();
  field.bokeh.forEach((bokeh, index) => {
    const x = ((bokeh.x * W * 1.2 + time * bokeh.v * (0.3 + bokeh.d)) % (W * 1.2)) - W * 0.1;
    const y = bokeh.y * H + Math.sin(time * 0.4 + index) * 14;
    const alpha = (0.05 + 0.15 * bokeh.d) * (0.75 + 0.25 * Math.sin(time * 0.9 + index * 2));
    const colour = bokeh.light ? theme.light : theme.accent;
    ctx.beginPath();
    ctx.arc(x, y, bokeh.r, 0, 7);
    ctx.fillStyle = rgba(colour, alpha * 0.5);
    ctx.fill();
    ctx.strokeStyle = rgba(colour, alpha);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });

  field.dust.forEach((mote) => {
    const x = (mote.x * W + Math.sin(time * 0.3 + mote.p) * 30) % W;
    const y = (((mote.y * H - time * mote.v) % H) + H) % H;
    const alpha = Math.max(0, 0.25 + 0.35 * Math.sin(time * 2 + mote.p));
    ctx.fillStyle = rgba(theme.light, alpha);
    ctx.fillRect(x, y, mote.s, mote.s);
  });

  ctx.globalCompositeOperation = 'source-over';
}

interface LaidTitle {
  chars: string[];
  widths: number[];
  tracking: number;
  width: number;
  size: number;
}

function layoutTitle(ctx: CanvasRenderingContext2D, title: string, theme: TitleTheme): LaidTitle {
  let size = 150;
  ctx.font = theme.font.replace('{s}', String(size));
  const chars = Array.from(title.toUpperCase());
  let widths = chars.map((ch) => ctx.measureText(ch).width);
  let tracking = theme.track * size;
  let width = widths.reduce((sum, value) => sum + value, 0) + tracking * (chars.length - 1);
  const fit = Math.min(1, (W * 0.78) / Math.max(1, width));
  size *= fit;
  widths = widths.map((value) => value * fit);
  tracking *= fit;
  width *= fit;
  return { chars, widths, tracking, width, size };
}

function titleLayer(
  ctx: CanvasRenderingContext2D,
  theme: TitleTheme,
  laid: LaidTitle,
  kicker: string,
  u: number,
): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.clearRect(0, 0, W, H);

  const { chars, widths, tracking, width, size } = laid;
  const y = H * 0.5 + size * 0.35;
  ctx.font = theme.font.replace('{s}', String(size));
  ctx.textBaseline = 'alphabetic';

  const gradient = ctx.createLinearGradient(0, -size * 0.72, 0, size * 0.02);
  gradient.addColorStop(0, theme.type[0]);
  gradient.addColorStop(0.47, theme.type[1]);
  gradient.addColorStop(0.5, theme.type[2]);
  gradient.addColorStop(1, theme.type[3]);

  let x = (W - width) / 2;
  const filters = 'filter' in ctx;
  chars.forEach((ch, index) => {
    const p = ease(clamp((u - 0.55 - index * 0.055) / 0.9));
    const q = ease(clamp((u - 3.45 - index * 0.03) / 0.6));
    const alpha = p * (1 - q);
    const charWidth = widths[index] ?? 0;
    if (alpha > 0.002 && ch !== ' ') {
      const scale = (1.3 - 0.3 * p) * (1 + q * 0.12);
      const dy = (1 - p) * 46 - q * 30;
      const blur = (1 - p) * 16 + q * 18;
      const dx = q * (index - chars.length / 2) * 6;
      const amount = 1 - p + q;

      ctx.save();
      ctx.translate(x + charWidth / 2 + dx, y + dy);
      ctx.scale(scale, scale);
      if (filters && blur > 0.4) ctx.filter = `blur(${blur}px)`;
      ctx.globalAlpha = alpha;

      if (amount > 0.03) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * 0.55;
        ctx.fillStyle = '#ff2a55';
        ctx.fillText(ch, -charWidth / 2 - amount * 9, 0);
        ctx.fillStyle = '#18d8ff';
        ctx.fillText(ch, -charWidth / 2 + amount * 9, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alpha;
      }

      ctx.fillStyle = theme.edge;
      for (let step = 6; step > 0; step -= 1) ctx.fillText(ch, -charWidth / 2, step * 0.9);
      ctx.fillStyle = gradient;
      ctx.fillText(ch, -charWidth / 2, 0);
      ctx.restore();
    }
    x += charWidth + tracking;
  });

  const kickIn = ease(clamp((u - 0.2) / 1.2));
  const kickOut = ease(clamp((u - 3.3) / 0.6));
  const kickAlpha = kickIn * (1 - kickOut);
  if (kickAlpha > 0.005) {
    ctx.font = '500 20px "Space Grotesk",sans-serif';
    const letters = Array.from(kicker);
    const widthsK = letters.map((ch) => ctx.measureText(ch).width);
    const trackingK = (0.75 - 0.3 * kickIn) * 20 * 1.6;
    const total = widthsK.reduce((sum, value) => sum + value, 0) + trackingK * (letters.length - 1);
    let kx = (W - total) / 2;
    const ky = y - size * 0.72 - 34 + (1 - kickIn) * 12;
    ctx.globalAlpha = kickAlpha;
    ctx.fillStyle = theme.accent;
    letters.forEach((ch, index) => {
      ctx.fillText(ch, kx, ky);
      kx += (widthsK[index] ?? 0) + trackingK;
    });
  }

  const ruleWidth = 380 * ease(clamp((u - 1.1) / 0.9)) * (1 - kickOut);
  const ruleY = y + 38;
  if (ruleWidth > 1) {
    const rule = ctx.createLinearGradient(W / 2 - ruleWidth / 2, 0, W / 2 + ruleWidth / 2, 0);
    rule.addColorStop(0, rgba(theme.accent, 0));
    rule.addColorStop(0.5, rgba(theme.accent, 1));
    rule.addColorStop(1, rgba(theme.accent, 0));
    ctx.globalAlpha = 1;
    ctx.fillStyle = rule;
    ctx.fillRect(W / 2 - ruleWidth / 2, ruleY, ruleWidth, 2);
  }

  const sweep = (u - 1.5) / 1.2;
  if (sweep > 0 && sweep < 1) {
    const sx = -200 + sweep * (W + 400);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-atop';
    const shine = ctx.createLinearGradient(sx - 130, 0, sx + 130, 0);
    shine.addColorStop(0, 'rgba(255,255,255,0)');
    shine.addColorStop(0.5, 'rgba(255,255,255,.85)');
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}

function flare(
  ctx: CanvasRenderingContext2D,
  theme: TitleTheme,
  lx: number,
  ly: number,
  strength: number,
  pulse: number,
): void {
  const k = strength * (0.6 + pulse * 1.2);
  if (k < 0.01) return;
  ctx.globalCompositeOperation = 'lighter';
  const streak = ctx.createLinearGradient(lx - 560, 0, lx + 560, 0);
  streak.addColorStop(0, rgba(theme.accent, 0));
  streak.addColorStop(0.5, rgba(theme.accent, 0.6 * k));
  streak.addColorStop(1, rgba(theme.accent, 0));
  ctx.fillStyle = streak;
  ctx.fillRect(lx - 560, ly - 1.5, 1120, 3);

  const core = ctx.createLinearGradient(lx - 200, 0, lx + 200, 0);
  core.addColorStop(0, 'rgba(255,255,255,0)');
  core.addColorStop(0.5, `rgba(255,255,255,${0.9 * k})`);
  core.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = core;
  ctx.fillRect(lx - 200, ly - 0.6, 400, 1.2);

  [0.5, 1, 1.4, 1.9, 2.4].forEach((factor, index) => {
    const gx = lx + (W / 2 - lx) * factor;
    const gy = ly + (H / 2 - ly) * factor;
    const radius = [22, 46, 18, 60, 30][index] ?? 20;
    ctx.beginPath();
    ctx.arc(gx, gy, radius, 0, 7);
    ctx.fillStyle = rgba(theme.accent, 0.05 * k);
    ctx.fill();
    ctx.strokeStyle = rgba(theme.light, 0.16 * k);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
  ctx.globalCompositeOperation = 'source-over';
}

/**
 * Draw one title card at logical time `time` in 0 – 4.5 seconds.
 * The caller decides how the lyric's own duration maps onto that timeline.
 */
export function drawTitleSequence(ctx: CanvasRenderingContext2D, options: TitleSequenceOptions): void {
  if (options.alpha <= 0.002) return;
  const made = layers(W, H);
  if (!made) return;

  const { theme } = options;
  const u = Math.max(0, Math.min(DUR, options.time));
  const laid = layoutTitle(made.text.ctx, options.title, theme);

  titleLayer(made.text.ctx, theme, laid, options.kicker, u);

  ctx.save();
  ctx.globalAlpha *= Math.min(1, options.alpha);
  ctx.scale(options.width / W, options.height / H);
  ctx.setTransform((options.width / W), 0, 0, (options.height / H), 0, 0);

  const flarePulse = Math.exp(-u * 2.6);
  const lx = W * (0.5 + 0.2 * Math.sin(u * 2.1 + 1));
  const ly = H * (0.4 + 0.03 * Math.cos(u * 1.3));

  ctx.save();
  const zoom = 1 + options.camera * 0.07 * (u / DUR) + options.camera * 0.012 * Math.sin(u * 0.6);
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-W / 2, -H / 2);
  backdrop(ctx, theme, u);
  lightSource(ctx, theme, u, lx, ly, flarePulse, options.rays);
  ctx.restore();

  // Title + two-stage bloom.
  ctx.drawImage(made.text.canvas, 0, 0, W, H);
  made.bloom.ctx.clearRect(0, 0, 320, 180);
  made.bloom.ctx.drawImage(made.text.canvas, 0, 0, 320, 180);
  made.tiny.ctx.clearRect(0, 0, 80, 45);
  made.tiny.ctx.drawImage(made.bloom.canvas, 0, 0, 80, 45);

  ctx.imageSmoothingQuality = 'high';
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.9 * options.bloom;
  ctx.drawImage(made.bloom.canvas, 0, 0, W, H);
  ctx.globalAlpha = 0.9 * options.bloom;
  ctx.drawImage(made.tiny.canvas, 0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  flare(ctx, theme, lx, ly, options.flare, flarePulse);

  // Grade + vignette.
  ctx.globalCompositeOperation = 'soft-light';
  const grade = ctx.createLinearGradient(0, 0, 0, H);
  grade.addColorStop(0, rgba(theme.accent, 0.4));
  grade.addColorStop(1, 'rgba(8,14,40,.55)');
  ctx.fillStyle = grade;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  const vignette = ctx.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, W * 0.78);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,.65)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  // Film grain.
  if (options.grain > 0.01) {
    const pattern = makeGrain(ctx);
    if (pattern) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = 0.22 * options.grain;
      ctx.translate(Math.round(Math.random() * 256), Math.round(Math.random() * 256));
      ctx.fillStyle = pattern;
      ctx.fillRect(-256, -256, W + 512, H + 512);
      ctx.restore();
    }
  }

  const bar = 92 * ease(clamp(u / 1.2));
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, bar);
  ctx.fillRect(0, H - bar, W, bar);

  ctx.restore();
}
