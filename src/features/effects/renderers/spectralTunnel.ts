/** Spectral Tunnel — native contour-tunnel lyric treatment. */
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber, readString } from '@/engine/contracts';
import { fontSpec } from '@/engine/text';
import {
  clamp,
  drawGrain,
  drawReferenceLayout,
  drawSmallText,
  drawVignette,
  hash,
  layoutReferenceText,
  lineTime,
  motionTime,
  paintTracked,
  percentControl,
  selectControl,
  switchControl,
  type Paint,
} from './referenceSuiteShared';

interface SpectralPalette {
  id: string;
  label: string;
  stops: Array<[number, string]>;
  glow: string;
}

const PALETTES: SpectralPalette[] = [
  {
    id: 'spectrumOil',
    label: 'Spectrum Oil',
    stops: [[0, '#4ec968'], [0.24, '#31b4bc'], [0.48, '#4568d6'], [0.68, '#9b6bc7'], [0.86, '#d99b38'], [1, '#3dbfa7']],
    glow: '#79e6d0',
  },
  {
    id: 'warmAmber',
    label: 'Warm Amber',
    stops: [[0, '#f2cf78'], [0.35, '#e0953c'], [0.7, '#c95f38'], [1, '#8f3f2c']],
    glow: '#ffc46b',
  },
  {
    id: 'glacierCyan',
    label: 'Glacier Cyan',
    stops: [[0, '#a8f0ff'], [0.35, '#3dc2cf'], [0.7, '#3678d9'], [1, '#5046b8']],
    glow: '#8cecff',
  },
  {
    id: 'noirSilver',
    label: 'Noir Silver',
    stops: [[0, '#f5f5f2'], [0.35, '#c2c6cc'], [0.7, '#828892'], [1, '#d8dad6']],
    glow: '#f4f4f2',
  },
  {
    id: 'infraredRose',
    label: 'Infrared Rose',
    stops: [[0, '#ffb0a3'], [0.35, '#eb5e8c'], [0.7, '#a645bf'], [1, '#ff8f70']],
    glow: '#ff8fb5',
  },
];

const FONT = '"Archivo Black", "Anton", "Inter", sans-serif';

function spectrumGradient(ctx: CanvasRenderingContext2D, width: number, palette: SpectralPalette, time: number): CanvasGradient {
  const gradient = ctx.createLinearGradient(width * 0.08, 0, width * 0.92, 0);
  for (const [stop, colour] of palette.stops) gradient.addColorStop(stop, colour);
  // A moving highlight keeps the oil-slick surface alive without random state.
  const shimmer = ctx.createLinearGradient(width * 0.2, 0, width * 0.8, 0);
  shimmer.addColorStop(0, 'rgba(255,255,255,0)');
  shimmer.addColorStop(clamp(0.5 + Math.sin(time * 0.7) * 0.25, 0.05, 0.95), 'rgba(255,255,255,0.34)');
  shimmer.addColorStop(1, 'rgba(255,255,255,0)');
  return gradient;
}

function sliceControl(): ControlDefinition {
  return {
    key: 'slices',
    label: 'Contour slices',
    type: 'slider',
    min: 6,
    max: 32,
    step: 1,
    default: 16,
    format: (value: number) => `${Math.round(value)} layers`,
  };
}

function drawAtmosphere(frame: LyricFrame, palette: SpectralPalette, time: number, transparent: boolean): void {
  const { ctx, width, height, audio } = frame;
  if (transparent) return;
  const base = ctx.createRadialGradient(width * 0.5, height * 0.44, 0, width * 0.5, height * 0.5, Math.max(width, height) * 0.75);
  base.addColorStop(0, '#20232a');
  base.addColorStop(0.55, '#111318');
  base.addColorStop(1, '#08090c');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
  // Broad colour pools sit behind the type; the glyphs themselves receive the
  // sharper spectrum gradient below.
  for (let i = 0; i < 7; i += 1) {
    const colour = palette.stops[i % palette.stops.length]?.[1] ?? palette.glow;
    const x = width * (0.12 + hash(i * 13 + 2) * 0.76) + Math.sin(time * 0.3 + i) * width * 0.025;
    const y = height * (0.12 + hash(i * 17 + 5) * 0.76) + Math.cos(time * 0.24 + i) * height * 0.02;
    const radius = Math.min(width, height) * (0.18 + hash(i * 19) * 0.2 + audio.treble * 0.05);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, colour);
    glow.addColorStop(0.35, colour);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = 0.12 + audio.level * 0.06;
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }
}

function drawSpectral(frame: LyricFrame): void {
  const { ctx, width, height } = frame;
  const paletteId = readString(frame.config, 'palette', 'spectrumOil');
  const palette = PALETTES.find((entry) => entry.id === paletteId) ?? PALETTES[0]!;
  const transparent = readBoolean(frame.config, 'transparent', false);
  const time = motionTime(frame);
  const reactivity = readNumber(frame.config, 'audioReact', 0.78) * (frame.reduceMotion ? 0.25 : 1);
  const high = frame.audio.treble * reactivity;
  const bass = frame.audio.bass * reactivity;
  drawAtmosphere(frame, palette, time, transparent);

  const layout = layoutReferenceText(frame, {
    maxWidthFraction: 0.62,
    maxLines: 4,
    sizeMultiplier: 1.65,
    stack: FONT,
    weight: 400,
    preserveLines: true,
    anchor: height * 0.53,
    lineHeight: 1.02,
  });
  const enter = frame.reduceMotion ? 1 : clamp(lineTime(frame) / 0.55);
  const drift = readNumber(frame.config, 'drift', 0.34);
  const depth = readNumber(frame.config, 'depth', 0.72);
  const spread = readNumber(frame.config, 'spread', 0.78);
  const bloom = readNumber(frame.config, 'bloom', 0.42);
  const slices = Math.max(6, Math.round(readNumber(frame.config, 'slices', 16)));
  const vpX = width * 0.5 + (frame.reduceMotion ? 0 : Math.sin(time * 0.38) * width * 0.014 * drift);
  const vpY = height * (0.04 - (1 - spread) * 0.42) + (frame.reduceMotion ? 0 : Math.cos(time * 0.29) * height * 0.012) - bass * height * 0.025;
  const paint: Paint = spectrumGradient(ctx, width, palette, time);

  if (layout.lines.length && enter > 0) {
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.font = fontSpec(layout.sizePx, layout.weight, layout.stack);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const maxExtrude = clamp(depth * 0.24 * (1 + Math.sin(time * 0.85) * 0.04 + bass * 0.2), 0.03, 0.42);
    const hairline = Math.max(0.75, Math.min(width, height) / 720 * 1.15);

    // Back-to-front razor contours recede towards the vanishing point.
    for (let i = slices; i >= 0; i -= 1) {
      const t = i / slices;
      const p = t * maxExtrude;
      const inv = Math.max(0.1, 1 - p);
      ctx.save();
      ctx.translate(vpX, vpY);
      ctx.scale(inv, inv);
      ctx.translate(-vpX, -vpY);
      ctx.font = fontSpec(layout.sizePx, layout.weight, layout.stack);
      layout.lines.forEach((text, index) => {
        const y = layout.anchor + (index - (layout.lines.length - 1) / 2) * layout.lineHeightPx;
        paintTracked(ctx, text, width / 2, y, layout.trackingPx, 'center', null, {
          stroke: paint,
          lineWidth: (i === 0 ? hairline * 1.65 : hairline * (0.78 + (1 - t) * 0.35)) / inv,
          alpha: clamp((0.34 + 0.64 * (1 - t) ** 0.65) * (1 + high * 0.1)),
        });
      });
      ctx.restore();
    }

    // A soft front-face halo sits behind the crisp contour entrance.
    if (bloom > 0.02) {
      ctx.save();
      ctx.filter = `blur(${Math.max(0, bloom * 12 * Math.min(width, height) / 720)}px)`;
      ctx.globalAlpha = clamp(0.28 + bloom * 0.38 + frame.audio.mid * 0.12, 0, 0.68) * enter;
      drawReferenceLayout(frame, layout, { fill: paint, alpha: 1 });
      ctx.restore();
    }
    // Clean front face gives the tunnel a readable entrance.
    drawReferenceLayout(frame, layout, {
      fill: paint,
      stroke: 'rgba(255,255,255,0.72)',
      lineWidth: Math.max(0.8, hairline * 0.65),
      alpha: enter,
      shadow: { colour: palette.glow, blur: layout.sizePx * 0.08 * bloom },
    });
    ctx.restore();
  }

  if (!transparent) {
    drawSmallText(ctx, 'SPECTRAL  /  CONTOUR STUDY', width * 0.5, height * 0.94, Math.max(8, height * 0.014), palette.glow, {
      weight: 500,
      tracking: height * 0.002,
      alpha: 0.52,
    });
  }
  drawGrain(ctx, width, height, readNumber(frame.config, 'grain', 0.72) * (transparent ? 0.3 : 1), time, 73, frame.reduceMotion);
  // Sparse analogue fibres and dust, deterministic at every frame.
  ctx.save();
  ctx.globalAlpha = readNumber(frame.config, 'grain', 0.72) * (transparent ? 0.15 : 0.42);
  for (let i = 0; i < 70; i += 1) {
    const x = hash(i * 41 + 9) * width;
    const y = hash(i * 53 + 4) * height;
    ctx.fillStyle = i % 4 === 0 ? palette.glow : '#ffffff';
    ctx.fillRect(x, y, Math.max(0.6, width * 0.0008), Math.max(0.6, height * 0.0012));
  }
  ctx.restore();
  drawVignette(ctx, width, height, transparent ? 0.12 : 0.28);
}

const controls = [
  selectControl('palette', 'Spectrum', 'spectrumOil', PALETTES.map((palette) => ({ value: palette.id, label: palette.label }))),
  percentControl('grain', 'Analog grain', 0.72),
  sliceControl(),
  percentControl('depth', 'Tunnel depth', 0.72),
  percentControl('spread', 'Vanishing point', 0.78),
  percentControl('bloom', 'Front bloom', 0.42),
  percentControl('drift', 'Drift', 0.34),
  percentControl('audioReact', 'Audio reactivity', 0.78),
  percentControl('scale', 'Type scale', 1, 0.65, 1.35),
  switchControl('transparent', 'Transparent plate', false, 'Let the project background and visualiser show through.'),
];

export const SPECTRAL_TUNNEL_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'spectral',
  name: 'Spectral Tunnel',
  description: 'Iridescent type receding through razor-sharp contour slices, with bloom and analogue dust.',
  category: 'Typography',
  controls,
  defaultConfig: configFromControls(controls),
  previewCycle: 5,
  wordSync: true,
  fontStack: FONT,
  draw: drawSpectral,
};
