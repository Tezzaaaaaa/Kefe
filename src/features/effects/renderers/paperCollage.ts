/** Paper Collage — torn-strip lyric treatment with local paper ephemera. */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber, readString } from '@/engine/contracts';
import { fontSpec, measureTracked } from '@/engine/text';
import {
  clamp,
  drawGrain,
  drawHeart,
  drawSmallText,
  drawStar,
  hash,
  layoutReferenceText,
  lineTime,
  motionTime,
  paintTracked,
  percentControl,
  referenceImage,
  selectControl,
  switchControl,
} from './referenceSuiteShared';

interface CollagePalette {
  id: string;
  label: string;
  paper: string;
  paperWarm: string;
  strip: string;
  ink: string;
  accent: string;
  heart: string;
  leaf: string;
  leafLight: string;
  flower: string;
  tape: string;
}

const PALETTES: CollagePalette[] = [
  { id: 'parchment', label: 'Parchment Cream', paper: '#e8ddca', paperWarm: '#dfd0b7', strip: '#f1ede4', ink: '#262523', accent: '#064f2c', heart: '#8c1816', leaf: '#3e5229', leafLight: '#5a703b', flower: '#f6cb6b', tape: '#e8b5b4' },
  { id: 'midnight', label: 'Midnight Ink', paper: '#1f2531', paperWarm: '#171c26', strip: '#2a3140', ink: '#f2ece1', accent: '#c4a163', heart: '#b54c49', leaf: '#4b695d', leafLight: '#658777', flower: '#e5c57c', tape: '#a47e84' },
  { id: 'sage', label: 'Sage Journal', paper: '#dce2d4', paperWarm: '#cdd5c3', strip: '#f4f5ef', ink: '#232a24', accent: '#2f4a3c', heart: '#9e3b2e', leaf: '#2d4a33', leafLight: '#496c4d', flower: '#e8c468', tape: '#dab2aa' },
  { id: 'blush', label: 'Blush Archive', paper: '#ecdddb', paperWarm: '#e0cdca', strip: '#faf5f4', ink: '#2d2023', accent: '#6e3645', heart: '#8a2838', leaf: '#45523b', leafLight: '#617054', flower: '#f0c878', tape: '#dcaeb2' },
];

const FONT = '"Courier Prime", "Courier New", Courier, monospace';

function tornRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  seed: number,
  roughness: number,
): void {
  const steps = 9;
  ctx.beginPath();
  ctx.moveTo(x, y + height * 0.08);
  for (let i = 0; i <= steps; i += 1) {
    const px = x + (width * i) / steps;
    const py = y + (hash(seed + i * 7) - 0.5) * height * 0.12 * roughness;
    ctx.lineTo(px, py);
  }
  for (let i = 1; i <= 4; i += 1) {
    ctx.lineTo(x + width + (hash(seed + 30 + i) - 0.5) * width * 0.025 * roughness, y + (height * i) / 4);
  }
  for (let i = steps; i >= 0; i -= 1) {
    const px = x + (width * i) / steps;
    const py = y + height + (hash(seed + 50 + i * 5) - 0.5) * height * 0.12 * roughness;
    ctx.lineTo(px, py);
  }
  for (let i = 3; i >= 0; i -= 1) {
    ctx.lineTo(x + (hash(seed + 80 + i) - 0.5) * width * 0.025 * roughness, y + (height * i) / 4);
  }
  ctx.closePath();
}

function drawBotanical(frame: LyricFrame, palette: CollagePalette, time: number, sway: number): void {
  const { ctx, width, height } = frame;
  const baseX = width * 0.84;
  const baseY = height * 0.79;
  ctx.save();
  ctx.strokeStyle = palette.leaf;
  ctx.lineWidth = Math.max(1, width * 0.003);
  ctx.lineCap = 'round';
  for (let branch = 0; branch < 3; branch += 1) {
    const angle = -1.2 + branch * 0.38 + Math.sin(time * 0.7 + branch) * 0.025 * sway;
    const length = height * (0.23 + branch * 0.035);
    const endX = baseX + Math.cos(angle) * length;
    const endY = baseY + Math.sin(angle) * length;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(baseX - width * 0.06, baseY - length * 0.45, endX, endY);
    ctx.stroke();
    for (let leaf = 1; leaf <= 4; leaf += 1) {
      const t = leaf / 5;
      const x = baseX + (endX - baseX) * t;
      const y = baseY + (endY - baseY) * t;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle + (leaf % 2 ? 0.8 : -0.8));
      ctx.fillStyle = leaf % 2 ? palette.leafLight : palette.leaf;
      ctx.beginPath();
      ctx.ellipse(0, 0, width * 0.026, height * 0.012, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  for (let i = 0; i < 7; i += 1) {
    const x = width * (0.74 + hash(i * 17) * 0.2);
    const y = height * (0.68 + hash(i * 23) * 0.2);
    drawStar(ctx, x, y, width * (0.009 + hash(i * 29) * 0.009), i % 3 === 0 ? palette.heart : palette.flower, 5, time * 0.03);
  }
  ctx.restore();
}

function drawManuscript(frame: LyricFrame, time: number): void {
  const { ctx, width, height } = frame;
  const keys = ['collage-ms1', 'collage-ms2', 'collage-ms3'];
  keys.forEach((key, index) => {
    const image = referenceImage(key);
    const x = width * (index === 0 ? 0.07 : index === 1 ? 0.73 : 0.12);
    const y = height * (index === 0 ? 0.12 : index === 1 ? 0.16 : 0.72);
    const w = width * (index === 1 ? 0.18 : 0.16);
    const h = height * 0.12;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((index - 1) * 0.08 + Math.sin(time * 0.4 + index) * 0.008);
    ctx.globalAlpha = 0.72;
    ctx.shadowColor = 'rgba(40,28,18,0.18)';
    ctx.shadowBlur = width * 0.008;
    if (image) ctx.drawImage(image, -w / 2, -h / 2, w, h);
    else {
      tornRect(ctx, -w / 2, -h / 2, w, h, 200 + index, 0.7);
      ctx.fillStyle = '#eee5d5';
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,55,40,0.25)';
      for (let line = 0; line < 5; line += 1) {
        ctx.beginPath();
        ctx.moveTo(-w * 0.35, -h * 0.28 + line * h * 0.12);
        ctx.lineTo(w * 0.35, -h * 0.28 + line * h * 0.12);
        ctx.stroke();
      }
    }
    ctx.restore();
  });
}

function drawCollage(frame: LyricFrame): void {
  const { ctx, width, height } = frame;
  const palette = PALETTES.find((entry) => entry.id === readString(frame.config, 'palette', 'parchment')) ?? PALETTES[0]!;
  const time = motionTime(frame);
  const sway = readNumber(frame.config, 'sway', 0.65) * (frame.reduceMotion ? 0 : 1);
  const reactivity = readNumber(frame.config, 'audioReact', 0.8);
  const bass = frame.audio.bass * reactivity;
  const tilt = readNumber(frame.config, 'tilt', 1);
  const deckle = readNumber(frame.config, 'deckle', 0.7);

  const paper = ctx.createLinearGradient(0, 0, width, height);
  paper.addColorStop(0, palette.paperWarm);
  paper.addColorStop(0.45, palette.paper);
  paper.addColorStop(1, palette.paperWarm);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 1;
  for (let i = 0; i < 14; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, height * (i / 14));
    ctx.lineTo(width, height * (i / 14) + Math.sin(i) * 3);
    ctx.stroke();
  }
  ctx.restore();

  if (readBoolean(frame.config, 'manuscript', true)) drawManuscript(frame, time);

  // Organic watercolour blobs and a small stamped heart give the collage its
  // handmade border without covering the lyric strips.
  ctx.save();
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = palette.leafLight;
  ctx.beginPath();
  ctx.ellipse(width * 0.87, height * 0.18, width * 0.12, height * 0.14, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.tape;
  ctx.beginPath();
  ctx.ellipse(width * 0.87, height * 0.36, width * 0.1, height * 0.1, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawHeart(ctx, width * 0.16, height * 0.78, width * 0.035, palette.heart, -0.18);
  if (readBoolean(frame.config, 'botanical', true)) drawBotanical(frame, palette, time, sway);

  const butterfly = referenceImage('collage-butterfly');
  if (butterfly) {
    const bw = width * 0.25;
    const bh = bw * (butterfly.naturalHeight / butterfly.naturalWidth);
    ctx.save();
    ctx.translate(width * 0.18 + Math.sin(time * 0.72) * width * 0.012 * sway, height * 0.18 + Math.cos(time * 0.96) * height * 0.009 * sway);
    ctx.rotate(Math.sin(time * 0.85) * 0.055 * sway + bass * 0.045);
    ctx.scale(1 - (Math.sin(time * 2.6) * 0.5 + 0.5) * 0.1 * sway, 1);
    ctx.globalAlpha = 0.82;
    ctx.drawImage(butterfly, -bw / 2, -bh / 2, bw, bh);
    ctx.restore();
  }

  const layout = layoutReferenceText(frame, {
    maxWidthFraction: 0.72,
    maxLines: 5,
    sizeMultiplier: 0.88,
    stack: FONT,
    weight: 700,
    anchor: height * 0.46,
    lineHeight: 1.18,
    preserveLines: true,
  });
  const enter = frame.reduceMotion ? 1 : clamp(lineTime(frame) / 0.5);
  if (layout.lines.length) {
    const count = layout.lines.length;
    const step = Math.min(layout.lineHeightPx * 1.22, height * 0.17);
    const top = layout.anchor - ((count - 1) * step) / 2;
    layout.lines.forEach((text, index) => {
      ctx.save();
      ctx.font = fontSpec(layout.sizePx, layout.weight, layout.stack);
      const textWidth = measureTracked(ctx, text, layout.trackingPx).width;
      const stripW = Math.min(width * 0.76, Math.max(width * 0.34, textWidth + width * 0.1));
      const stripH = Math.max(layout.sizePx * 1.35, height * 0.09);
      const cx = width * 0.5 + (index === 2 ? -width * 0.035 : index === 1 ? -width * 0.018 : 0);
      const cy = top + index * step + Math.sin(time * 0.9 + index) * height * 0.003 * sway;
      ctx.translate(cx, cy);
      ctx.rotate((index % 2 ? -1 : 1) * 0.018 * tilt + Math.sin(time * 1.1 + index) * 0.006 * sway);
      const pop = 1 + bass * 0.025;
      ctx.scale(pop, pop);
      ctx.globalAlpha = enter;
      ctx.shadowColor = 'rgba(46,34,20,0.18)';
      ctx.shadowBlur = width * 0.012;
      ctx.shadowOffsetY = height * 0.005;
      tornRect(ctx, -stripW / 2, -stripH / 2, stripW, stripH, 900 + index * 37, deckle);
      ctx.fillStyle = palette.strip;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = Math.max(0.7, width * 0.0014);
      ctx.stroke();
      ctx.fillStyle = palette.ink;
      paintTracked(ctx, text, 0, layout.sizePx * 0.04, layout.trackingPx, 'center', palette.ink, {
        alpha: 0.94,
        baseline: 'middle',
      });
      ctx.restore();
    });
  }

  drawSmallText(ctx, 'KEFE  /  PAPER ARCHIVE', width * 0.5, height * 0.94, Math.max(8, height * 0.014), palette.ink, {
    weight: 700,
    stack: FONT,
    tracking: height * 0.002,
    alpha: 0.56,
  });
  drawGrain(ctx, width, height, readNumber(frame.config, 'texture', 0.75), time, 19, frame.reduceMotion);
  ctx.save();
  ctx.globalAlpha = 0.35 + frame.audio.treble * 0.25;
  for (let i = 0; i < 34; i += 1) {
    const x = (hash(i * 31 + 4) * width + time * width * 0.006 * sway) % width;
    const y = (hash(i * 47 + 8) * height - time * height * 0.004 * sway + height) % height;
    ctx.fillStyle = palette.flower;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.7, width * 0.0015), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

const controls = [
  selectControl('palette', 'Paper palette', 'parchment', PALETTES.map((palette) => ({ value: palette.id, label: palette.label }))),
  percentControl('tilt', 'Strip tilt', 1, 0, 2),
  percentControl('deckle', 'Torn edge', 0.7),
  percentControl('audioReact', 'Audio reactivity', 0.8),
  percentControl('sway', 'Paper sway', 0.65),
  percentControl('texture', 'Paper texture', 0.75),
  percentControl('scale', 'Type scale', 1, 0.65, 1.35),
  switchControl('botanical', 'Botanical accents', true),
  switchControl('manuscript', 'Manuscript clippings', true),
];

export const PAPER_COLLAGE_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'collage',
  name: 'Paper Collage',
  description: 'Hand-torn lyric strips, botanical ink, manuscript clippings and warm paper texture.',
  category: 'Typography',
  controls,
  defaultConfig: configFromControls(controls),
  previewCycle: 5,
  wordSync: true,
  fontStack: FONT,
  draw: drawCollage,
};
