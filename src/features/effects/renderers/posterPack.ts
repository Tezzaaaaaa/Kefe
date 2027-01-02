/** KefePosterPack — six native poster treatments from Spectral Tunnel Studio. */
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readNumber, readString } from '@/engine/contracts';
import { fontSpec } from '@/engine/text';
import {
  drawGrain,
  drawReferenceLayout,
  drawStar,
  drawVignette,
  easeOutCubic,
  hash,
  layoutReferenceText,
  lineTime,
  motionTime,
  paintPlate,
  percentControl,
  referenceImage,
  selectControl,
} from './referenceSuiteShared';

interface PosterPalette {
  id: string;
  label: string;
  ink: string;
  grainAlpha: number;
  skyTop?: string;
  skyBot?: string;
  skyMid?: string;
  nearRidge?: string;
  seal?: string;
  oceanTop?: string;
  paper?: string;
  offset?: string;
  badge?: string;
  clothTop?: string;
  clothBot?: string;
  subInk?: string;
  sketch?: string;
  baseTop?: string;
  baseBot?: string;
  petals?: string[];
  bg?: string;
  bands?: string[];
}

type PosterStyle = 'alpine' | 'beach' | 'meadow' | 'linen' | 'bloom' | 'groove';

interface PosterPreset {
  id: string;
  rendererId: string;
  name: string;
  description: string;
  style: PosterStyle;
  asset: string;
  fallback: [string, string, string];
  font: string;
  weight: number;
  size: number;
  maxWidth: number;
  maxLines: number;
  tracking: number;
  depth: number;
  grain: number;
  palettes: PosterPalette[];
}

const ALPINE_PALETTES: PosterPalette[] = [
  { id: 'sage', label: 'Misty Sage', ink: '#f3efe6', seal: '#f3efe6', skyTop: '#d7dfd0', skyBot: '#c6d1be', nearRidge: '#4f6d52', grainAlpha: 0.24 },
  { id: 'slate', label: 'Nordic Slate', ink: '#f5f6f8', seal: '#f5f6f8', skyTop: '#d4dde6', skyBot: '#bcc9d6', nearRidge: '#36495e', grainAlpha: 0.23 },
  { id: 'terracotta', label: 'Desert Dusk', ink: '#fbf5eb', seal: '#fbf5eb', skyTop: '#eadbc8', skyBot: '#dcc6b0', nearRidge: '#6c493b', grainAlpha: 0.24 },
  { id: 'nocturne', label: 'Pine Night', ink: '#edf2e6', seal: '#d8e3cd', skyTop: '#24332a', skyBot: '#18241d', nearRidge: '#101b14', grainAlpha: 0.26 },
];
const BEACH_PALETTES: PosterPalette[] = [
  { id: 'coastal', label: 'Cobalt & Sun', ink: '#0077d4', offset: '#f7e117', paper: '#f7f5ee', oceanTop: '#068ba8', grainAlpha: 0.10 },
  { id: 'lagoon', label: 'Coral Reef', ink: '#e04f43', offset: '#ffdc2e', paper: '#fffaf4', oceanTop: '#0d9ea8', grainAlpha: 0.10 },
  { id: 'poolside', label: 'Poolside Mint', ink: '#146152', offset: '#ff8a4c', paper: '#f6faf8', oceanTop: '#0b7fa3', grainAlpha: 0.10 },
];
const MEADOW_PALETTES: PosterPalette[] = [
  { id: 'blush', label: 'Blush Dusk', ink: '#f094b1', badge: '#f094b1', skyTop: '#648582', skyMid: '#859d93', skyBot: '#b6ac88', grainAlpha: 0.22 },
  { id: 'butter', label: 'Warm Butter', ink: '#f5d97e', badge: '#f5d97e', skyTop: '#4e6f70', skyMid: '#768d85', skyBot: '#baa57a', grainAlpha: 0.22 },
  { id: 'lavender', label: 'Twilight Lilac', ink: '#dfc4ff', badge: '#dfc4ff', skyTop: '#3e4f68', skyMid: '#68738b', skyBot: '#a7959e', grainAlpha: 0.24 },
];
const LINEN_PALETTES: PosterPalette[] = [
  { id: 'navy', label: 'Classic Navy', ink: '#163861', subInk: '#163861', sketch: '#1c406b', clothTop: '#f6f7f8', clothBot: '#e8ebee', grainAlpha: 0.08 },
  { id: 'espresso', label: 'Raw Espresso', ink: '#4c3224', subInk: '#634332', sketch: '#523728', clothTop: '#f4efe7', clothBot: '#e5ddd1', grainAlpha: 0.10 },
  { id: 'emerald', label: 'Bottle Green', ink: '#164c3a', subInk: '#1e5b46', sketch: '#184e3c', clothTop: '#f4f6f3', clothBot: '#e4e8e2', grainAlpha: 0.09 },
];
const BLOOM_PALETTES: PosterPalette[] = [
  { id: 'petal', label: 'Petal Blush', ink: '#ffffff', baseTop: '#b7cade', baseBot: '#d9c6c6', petals: ['#f2a5ba', '#d86880', '#f6c3d0', '#e33b44', '#f4bb1e', '#f8b496'], grainAlpha: 0.22 },
  { id: 'orchid', label: 'Soft Orchid', ink: '#ffffff', baseTop: '#c4d2e8', baseBot: '#dcd0e6', petals: ['#d5a5f0', '#9f63c7', '#f0bce4', '#6d7be0', '#f2c8e0', '#b594f2'], grainAlpha: 0.22 },
  { id: 'citrus', label: 'Apricot Glow', ink: '#ffffff', baseTop: '#d7e3dc', baseBot: '#f0dfd0', petals: ['#f7b07c', '#e66c55', '#fae09b', '#f29538', '#f5c79e', '#d95b52'], grainAlpha: 0.21 },
];
const GROOVE_PALETTES: PosterPalette[] = [
  { id: 'sunset70', label: '70s Sunset', ink: '#efe9dc', bg: '#1b1b18', bands: ['#cc7ca0', '#d05d45', '#df8d45', '#ecc458'], grainAlpha: 0.20 },
  { id: 'mint70', label: 'Vinyl Teal', ink: '#f0eee4', bg: '#161b1c', bands: ['#4ea8a1', '#2f7a85', '#e4b358', '#d9694b'], grainAlpha: 0.20 },
  { id: 'velvet', label: 'Cream Velvet', ink: '#211c19', bg: '#f0e7d6', bands: ['#c87595', '#cb5a43', '#db8a41', '#e8be4e'], grainAlpha: 0.16 },
];

const PRESETS: PosterPreset[] = [
  { id: 'alpine', rendererId: 'alpine', name: 'Alpine Grain', description: 'Cream geometric title lettering between twin scalloped seals over a misty mountain plate.', style: 'alpine', asset: 'poster-alpine', fallback: ['#d7dfd0', '#709479', '#2d4435'], font: '"Bricolage Grotesque", "Anton", sans-serif', weight: 700, size: 2.2, maxWidth: 0.78, maxLines: 3, tracking: 0.075, depth: 0.72, grain: 0.92, palettes: ALPINE_PALETTES },
  { id: 'beach', rendererId: 'beach', name: 'Beach Sticker', description: 'Chunky cobalt and sunny-yellow lettering popping inside a torn cotton sticker on the shoreline.', style: 'beach', asset: 'poster-beach', fallback: ['#8fd2f0', '#18b2ab', '#e3ca97'], font: '"Bagel Fat One", "Poetsen One", "Fredoka", sans-serif', weight: 400, size: 3.3, maxWidth: 0.65, maxLines: 3, tracking: 0, depth: 0.75, grain: 0.42, palettes: BEACH_PALETTES },
  { id: 'meadow', rendererId: 'meadow', name: 'Meadow Brush', description: 'Expressive blush brush lettering and a tilted SIDE A badge across a golden meadow.', style: 'meadow', asset: 'poster-meadow', fallback: ['#859d93', '#8e8049', '#232818'], font: '"Caveat Brush", "Permanent Marker", "Grand Hotel", cursive', weight: 400, size: 3.8, maxWidth: 0.78, maxLines: 2, tracking: 0, depth: 0.70, grain: 0.88, palettes: MEADOW_PALETTES },
  { id: 'linen', rendererId: 'linen', name: 'Coastal Linen', description: 'Pressed surf script and condensed caps sinking into folded cotton linen with a fine line sketch.', style: 'linen', asset: 'poster-linen', fallback: ['#f6f7f8', '#e8ebee', '#163861'], font: '"Pacifico", "Grand Hotel", "Yellowtail", cursive', weight: 400, size: 4.7, maxWidth: 0.84, maxLines: 3, tracking: 0.09, depth: 0.65, grain: 0.55, palettes: LINEN_PALETTES },
  { id: 'bloom', rendererId: 'poster-bloom', name: 'Bloom Haze', description: 'Pearl-white wide-tracked type floating through a luminous macro floral haze.', style: 'bloom', asset: 'poster-bloom', fallback: ['#b7cade', '#d9c6c6', '#d86880'], font: '"Michroma", "Syncopate", "Unbounded", "Space Grotesk", sans-serif', weight: 700, size: 2.1, maxWidth: 0.86, maxLines: 2, tracking: 0.08, depth: 0.70, grain: 0.86, palettes: BLOOM_PALETTES },
  { id: 'groove', rendererId: 'groove', name: 'Retro Groove', description: 'Chunky 70s serif lettering with a terracotta slab extrusion across a screenprinted rainbow arch.', style: 'groove', asset: 'poster-groove', fallback: ['#1b1b18', '#cc7ca0', '#ecc458'], font: '"Shrikhand", "Fraunces", "Bagnard", Georgia, serif', weight: 400, size: 4.0, maxWidth: 0.84, maxLines: 2, tracking: 0, depth: 0.78, grain: 0.78, palettes: GROOVE_PALETTES },
];

function scallopSeal(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string, rotation: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < 36; i += 1) {
    const angle = (i / 36) * Math.PI * 2;
    const r = radius * (i % 2 === 0 ? 1 : 0.82);
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(55,76,62,0.18)';
  ctx.lineWidth = Math.max(0.8, radius * 0.045);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function tornPath(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, seed: number): void {
  const steps = 12;
  ctx.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const px = x + (width * i) / steps;
    const py = y + (hash(seed + i * 11) - 0.5) * height * 0.045;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let i = 1; i <= 5; i += 1) ctx.lineTo(x + width + (hash(seed + 40 + i) - 0.5) * width * 0.018, y + (height * i) / 5);
  for (let i = steps; i >= 0; i -= 1) ctx.lineTo(x + (width * i) / steps, y + height + (hash(seed + 70 + i * 7) - 0.5) * height * 0.045);
  for (let i = 4; i >= 0; i -= 1) ctx.lineTo(x + (hash(seed + 100 + i) - 0.5) * width * 0.018, y + (height * i) / 5);
  ctx.closePath();
}

function drawBeachSticker(frame: LyricFrame, palette: PosterPalette, time: number, ambient: number): { tilt: number; scale: number } {
  const { ctx, width, height } = frame;
  const sw = width * 0.78;
  const sh = height * 0.62;
  const tilt = Math.sin(time * 0.85 * ambient) * 0.01;
  const scale = 1 + frame.audio.bass * 0.026;
  ctx.save();
  ctx.translate(width * 0.5, height * 0.45);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  tornPath(ctx, -sw / 2, -sh / 2, sw, sh, 505);
  ctx.shadowColor = 'rgba(10,32,46,0.28)';
  ctx.shadowBlur = Math.min(width, height) * 0.055;
  ctx.shadowOffsetY = Math.min(width, height) * 0.024;
  ctx.fillStyle = '#e8e3d6';
  ctx.fill();
  ctx.shadowColor = 'rgba(10,32,46,0.20)';
  ctx.shadowBlur = Math.min(width, height) * 0.014;
  ctx.shadowOffsetY = Math.min(width, height) * 0.006;
  tornPath(ctx, -sw / 2, -sh / 2, sw, sh, 505);
  ctx.fillStyle = palette.paper ?? '#f7f5ee';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.save();
  tornPath(ctx, -sw / 2, -sh / 2, sw, sh, 505);
  ctx.clip();
  const sheen = ctx.createLinearGradient(-sw / 2, -sh / 2, sw / 2, sh / 2);
  sheen.addColorStop(0, 'rgba(255,255,255,0.55)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(216,208,190,0.28)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
  ctx.restore();
  tornPath(ctx, -sw / 2, -sh / 2, sw, sh, 505);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1.2, Math.min(width, height) * 0.003);
  ctx.stroke();
  ctx.restore();
  return { tilt, scale };
}

function drawLinenSketch(frame: LyricFrame, palette: PosterPalette, time: number, ambient: number): void {
  const { ctx, width, height } = frame;
  ctx.save();
  ctx.translate(width * 0.5, height * 0.25 + Math.sin(time * 0.8 * ambient) * height * 0.003);
  const scale = Math.min(width, height) * 0.00225;
  ctx.scale(scale, scale);
  ctx.globalCompositeOperation = 'multiply';
  ctx.strokeStyle = palette.sketch ?? palette.ink;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.moveTo(-186, 26); ctx.lineTo(186, 26); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-158, 49); ctx.quadraticCurveTo(-40, 39, 62, 47); ctx.quadraticCurveTo(124, 51, 174, 44); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-98, 49); ctx.quadraticCurveTo(-104, 10, -82, -32);
  ctx.moveTo(-88, 49); ctx.quadraticCurveTo(-93, 12, -73, -30); ctx.stroke();
  const palmFronds: Array<[number, number, number, number]> = [
    [-76, -32, -142, -52], [-76, -32, -120, -84], [-76, -32, -62, -94],
    [-76, -32, -14, -64], [-76, -32, -24, -22],
  ];
  for (const [x, y, endX, endY] of palmFronds) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + endX) / 2, Math.min(y, endY) - 18, endX, endY);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(88, 47); ctx.lineTo(66, -42); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(14, -25); ctx.lineTo(66, -88); ctx.lineTo(126, -35); ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(66, -88); ctx.lineTo(40, -28); ctx.moveTo(66, -88); ctx.lineTo(72, -31); ctx.moveTo(66, -88); ctx.lineTo(101, -33); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 38); ctx.lineTo(46, 36); ctx.lineTo(62, 10); ctx.lineTo(42, 8); ctx.lineTo(28, 30); ctx.stroke();
  ctx.restore();
}

function drawPosterText(frame: LyricFrame, preset: PosterPreset, palette: PosterPalette, anchor: number, enter: number): void {
  const { ctx, width } = frame;
  const layout = layoutReferenceText(frame, {
    maxWidthFraction: preset.maxWidth,
    maxLines: preset.maxLines,
    sizeMultiplier: preset.size,
    stack: preset.font,
    weight: preset.weight,
    tracking: preset.tracking,
    casing: preset.style === 'alpine' || preset.style === 'beach' || preset.style === 'bloom' ? 'upper' : 'none',
    anchor,
    lineHeight: preset.style === 'bloom' ? 1.28 : 1.05,
    preserveLines: true,
    balanceLines: true,
  });
  if (!layout.lines.length || enter <= 0) return;
  const depth = readNumber(frame.config, 'depth', preset.depth) * (frame.reduceMotion ? 0.35 : 1);
  const pulse = 1 + frame.audio.bass * readNumber(frame.config, 'audioReact', 1) * 0.025;
  const style = preset.style;
  const extrusion = style === 'beach' ? palette.offset ?? '#f7e117' : style === 'alpine' ? '#3f5a47' : style === 'meadow' ? '#3d3424' : style === 'bloom' ? 'rgba(148,86,106,0.42)' : style === 'groove' ? (palette.id === 'velvet' ? '#7c3a2b' : '#943c2c') : palette.ink;
  const steps = Math.max(1, Math.round((style === 'groove' ? 7 : style === 'beach' ? 6 : 4) * depth));
  const stepSize = layout.sizePx * (style === 'groove' ? 0.014 : style === 'beach' ? 0.009 : 0.011) * depth;
  ctx.save();
  ctx.translate(width / 2, anchor);
  ctx.rotate(style === 'meadow' ? -0.048 + Math.sin(motionTime(frame) * 0.78) * 0.007 : style === 'beach' ? Math.sin(motionTime(frame) * 0.85) * 0.005 : 0);
  ctx.scale(pulse, pulse);
  ctx.translate(-width / 2, -anchor);
  for (let layer = steps; layer >= 1; layer -= 1) {
    drawReferenceLayout(frame, layout, {
      fill: layer === steps && style === 'beach' ? '#d9b500' : extrusion,
      alpha: enter * (style === 'bloom' ? 0.32 : 0.82),
      offsetX: layer * stepSize * (style === 'beach' ? 0.8 : 0.65),
      offsetY: layer * stepSize,
      shadow: layer === steps ? { colour: 'rgba(10,20,24,0.28)', blur: layout.sizePx * 0.12, y: stepSize * steps } : undefined,
    });
  }
  drawReferenceLayout(frame, layout, {
    fill: palette.ink,
    alpha: enter,
    stroke: style === 'bloom' ? 'rgba(116,46,68,0.36)' : style === 'beach' ? palette.offset : undefined,
    lineWidth: style === 'bloom' ? layout.sizePx * 0.022 : style === 'beach' ? layout.sizePx * 0.024 : layout.sizePx * 0.012,
    shadow: { colour: 'rgba(0,0,0,0.24)', blur: layout.sizePx * 0.08, y: layout.sizePx * 0.025 },
  });
  ctx.restore();
}

function balancedPosterRows(text: string, maxLines: number): string[] {
  const cleaned = text.replace(/\r/g, '').trim();
  if (!cleaned) return [''];
  if (cleaned.includes('\n')) return cleaned.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, maxLines);
  const words = cleaned.split(/\s+/);
  if (words.length <= 2 || cleaned.length <= 12 || maxLines === 1) return [cleaned];
  const midpoint = Math.ceil(words.length / 2);
  return [words.slice(0, midpoint).join(' '), words.slice(midpoint).join(' ')];
}

function drawPoster(frame: LyricFrame, preset: PosterPreset): void {
  const { ctx, width, height } = frame;
  const palette = preset.palettes.find((entry) => entry.id === readString(frame.config, 'palette', preset.palettes[0]!.id)) ?? preset.palettes[0]!;
  const time = motionTime(frame);
  const ambient = readNumber(frame.config, 'ambient', 0.75) * (frame.reduceMotion ? 0 : 1);
  const react = readNumber(frame.config, 'audioReact', 1) * (frame.reduceMotion ? 0.2 : 1);
  const bass = frame.audio.bass * react;
  const enter = frame.reduceMotion ? 1 : easeOutCubic(lineTime(frame) / 0.55);
  const zoom = (preset.style === 'groove' ? 1.015 : 1.03) + bass * 0.018 + Math.sin(time * 0.42 * ambient) * 0.008;
  const offsetX = Math.sin(time * 0.3 * ambient) * width * 0.008 * ambient;
  const offsetY = Math.cos(time * 0.25 * ambient) * height * 0.005 * ambient;
  paintPlate(frame, preset.asset, preset.fallback, { zoom, offsetX, offsetY, time });

  if (preset.style === 'beach') {
    ctx.fillStyle = palette.oceanTop ?? '#068ba8';
    ctx.globalAlpha = 0.12;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }
  if (preset.style === 'alpine') {
    const band = ctx.createLinearGradient(0, height * 0.28, 0, height * 0.72);
    band.addColorStop(0, 'rgba(24,36,28,0)');
    band.addColorStop(0.5, 'rgba(24,36,28,0.16)');
    band.addColorStop(1, 'rgba(24,36,28,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, height * 0.28, width, height * 0.44);
    const sealR = Math.min(width, height) * 0.056 * (1 + bass * 0.07);
    scallopSeal(ctx, width * 0.5, height * 0.215, sealR, palette.seal ?? palette.ink, time * 0.16 * ambient);
    scallopSeal(ctx, width * 0.5, height * 0.785, sealR, palette.seal ?? palette.ink, -time * 0.144 * ambient);
  }
  if (preset.style === 'beach') drawBeachSticker(frame, palette, time, ambient);
  if (preset.style === 'meadow') {
    const rim = ctx.createRadialGradient(width * 0.48, height * 0.42, width * 0.02, width * 0.48, height * 0.42, width * 0.42);
    rim.addColorStop(0, 'rgba(255,226,178,0.14)');
    rim.addColorStop(1, 'rgba(255,226,178,0)');
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width * 0.39, height * 0.255 - bass * height * 0.009);
    ctx.rotate(-0.04);
    ctx.strokeStyle = palette.badge ?? palette.ink;
    ctx.lineWidth = Math.max(1.5, Math.min(width, height) * 0.004);
    ctx.beginPath(); ctx.ellipse(0, 0, width * 0.082, height * 0.034, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = palette.badge ?? palette.ink;
    ctx.font = fontSpec(Math.max(10, Math.min(width, height) * 0.023), 600, '"Inter", sans-serif');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('SIDE A', 0, 1);
    ctx.restore();
  }
  if (preset.style === 'linen') drawLinenSketch(frame, palette, time, ambient);
  if (preset.style === 'bloom') {
    const pulse = ctx.createRadialGradient(width * 0.5, height * 0.5, width * 0.02, width * 0.5, height * 0.5, width * 0.55);
    pulse.addColorStop(0, `rgba(255,245,240,${0.06 + bass * 0.08})`);
    pulse.addColorStop(1, 'rgba(255,245,240,0)');
    ctx.fillStyle = pulse; ctx.fillRect(0, 0, width, height);
    const scrim = ctx.createLinearGradient(0, height * 0.34, 0, height * 0.66);
    scrim.addColorStop(0, 'rgba(84,34,48,0)'); scrim.addColorStop(0.5, 'rgba(84,34,48,0.16)'); scrim.addColorStop(1, 'rgba(84,34,48,0)');
    ctx.fillStyle = scrim; ctx.fillRect(0, height * 0.34, width, height * 0.32);
  }
  if (preset.style === 'groove' && !referenceImage(preset.asset)) {
    const bands = palette.bands ?? ['#cc7ca0', '#d05d45', '#df8d45', '#ecc458'];
    ctx.save();
    ctx.lineWidth = Math.min(width, height) * 0.035;
    bands.forEach((colour, index) => {
      ctx.strokeStyle = colour;
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.84, width * (0.28 - index * 0.035), Math.PI, Math.PI * 2);
      ctx.stroke();
    });
    ctx.restore();
  }

  if (preset.style === 'linen') {
    // The first source row is the surf script; remaining rows become the
    // condensed uppercase sub-line rather than being set in the same face.
    const raw = balancedPosterRows(frame.line.text, 3);
    const scriptText = raw[0] ?? frame.line.text;
    const subText = raw.slice(1).join(' ').toUpperCase();
    const script = layoutReferenceText({ ...frame, line: { ...frame.line, text: scriptText } }, {
      maxWidthFraction: 0.84, maxLines: 1, sizeMultiplier: preset.size, stack: preset.font, weight: 400,
      anchor: subText ? height * 0.56 : height * 0.61, lineHeight: 1, preserveLines: true,
    });
    if (script.lines.length && enter > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      drawReferenceLayout(frame, script, { fill: palette.ink, alpha: enter, shadow: { colour: 'rgba(12,26,48,0.24)', blur: script.sizePx * 0.02, y: -1 } });
      ctx.restore();
      if (subText) {
        const sub = layoutReferenceText({ ...frame, line: { ...frame.line, text: subText } }, {
          maxWidthFraction: 0.68, maxLines: 2, sizeMultiplier: 1.35, stack: '"Bebas Neue", "Oswald", "Anton", sans-serif', weight: 700,
          tracking: 0.09, casing: 'upper', anchor: height * 0.56 + script.sizePx * 0.57, lineHeight: 1.05, preserveLines: true,
        });
        ctx.save(); ctx.globalCompositeOperation = 'multiply';
        drawReferenceLayout(frame, sub, { fill: palette.subInk ?? palette.ink, alpha: enter });
        ctx.restore();
      }
    }
  } else {
    const anchor = preset.style === 'beach' ? height * 0.455 : preset.style === 'meadow' ? height * 0.435 : height * 0.5;
    drawPosterText(frame, preset, palette, anchor, enter);
  }

  if (preset.style === 'meadow') drawStar(ctx, width * 0.82, height * 0.18, Math.min(width, height) * 0.018, palette.badge ?? palette.ink, 4, time * 0.03);
  drawGrain(ctx, width, height, palette.grainAlpha * readNumber(frame.config, 'grain', preset.grain) * 0.65, time, preset.id.length * 37, frame.reduceMotion);
  if (preset.style !== 'beach' && preset.style !== 'linen') drawVignette(ctx, width, height, 0.1);
}

function posterControls(preset: PosterPreset): ControlDefinition[] {
  return [
    selectControl('palette', 'Poster palette', preset.palettes[0]!.id, preset.palettes.map((palette) => ({ value: palette.id, label: palette.label }))),
    percentControl('depth', '3D depth', preset.depth),
    percentControl('grain', 'Print grain', preset.grain),
    percentControl('audioReact', 'Audio reactivity', 1),
    percentControl('ambient', 'Ambient motion', 0.75),
    percentControl('scale', 'Type scale', 1, 0.65, 1.35),
  ];
}

function makePosterRenderer(preset: PosterPreset): LyricRenderer {
  const controls = posterControls(preset);
  return {
    kind: 'lyric', id: preset.rendererId, name: preset.name, description: preset.description,
    category: 'Editorial', controls, defaultConfig: configFromControls(controls), previewCycle: 5, wordSync: true,
    fontStack: preset.font,
    draw(frame) { drawPoster(frame, preset); },
  };
}

export const POSTER_PACK_EFFECTS: LyricRenderer[] = PRESETS.map(makePosterRenderer);
