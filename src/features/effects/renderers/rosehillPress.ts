/** Rosehill Press — cotton-paper letterpress lyrics with botanical ephemera. */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber, readString } from '@/engine/contracts';
import {
  clamp,
  drawGrain,
  drawReferenceLayout,
  drawSmallText,
  drawVignette,
  hash,
  layoutReferenceText,
  motionTime,
  paintPlate,
  percentControl,
  selectControl,
  switchControl,
  tintedReferenceImage,
} from './referenceSuiteShared';

interface RosePalette {
  id: string;
  label: string;
  ink: string;
  muted: string;
  paper: string;
  tintAlpha: number;
  vignette: string;
}

const PALETTES: RosePalette[] = [
  { id: 'olive-sage', label: 'Olive Sage', ink: '#6f7347', muted: '#949276', paper: '#f2ede3', tintAlpha: 0.08, vignette: 'rgba(92,83,62,0.16)' },
  { id: 'espresso-ink', label: 'Espresso Ink', ink: '#4b382a', muted: '#806e60', paper: '#efe6d8', tintAlpha: 0.18, vignette: 'rgba(75,56,42,0.20)' },
  { id: 'faded-indigo', label: 'Faded Indigo', ink: '#3e4f68', muted: '#7c8695', paper: '#ebecea', tintAlpha: 0.24, vignette: 'rgba(52,66,88,0.16)' },
  { id: 'rose-clay', label: 'Rose Clay', ink: '#845047', muted: '#a8847c', paper: '#f3e8e2', tintAlpha: 0.20, vignette: 'rgba(116,72,64,0.16)' },
];

const SCRIPTS = [
  { id: 'parisienne', label: 'Parisienne', stack: '"Grand Hotel", "Pacifico", "Yellowtail", cursive', scale: 1.04 },
  { id: 'rouge', label: 'Rouge Script', stack: '"Pacifico", "Grand Hotel", "Yellowtail", cursive', scale: 1.24 },
  { id: 'alex', label: 'Alex Brush', stack: '"Redressed", "Grand Hotel", "Pacifico", cursive', scale: 1.12 },
  { id: 'petit', label: 'Petit Formal', stack: '"Caveat Brush", "Grand Hotel", "Playfair Display", cursive', scale: 0.88 },
];
const SERIFS = [
  { id: 'garamond', label: 'EB Garamond (closest)', stack: '"Spectral", "Playfair Display", Georgia, serif', track: 0.14 },
  { id: 'cormorant', label: 'Cormorant (closest)', stack: '"Bodoni Moda", "Playfair Display", Georgia, serif', track: 0.16 },
  { id: 'baskerville', label: 'Baskerville (closest)', stack: '"Playfair Display", "Spectral", Georgia, serif', track: 0.11 },
];

function drawFallbackCrest(frame: LyricFrame, palette: RosePalette, height: number): void {
  const { ctx, width } = frame;
  ctx.save();
  ctx.strokeStyle = palette.ink;
  ctx.fillStyle = palette.ink;
  ctx.lineWidth = Math.max(1, height * 0.012);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, height * 0.35);
    ctx.quadraticCurveTo(side * width * 0.055, -height * 0.1, side * width * 0.025, -height * 0.42);
    ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      const y = -height * 0.28 + i * height * 0.16;
      ctx.beginPath();
      ctx.ellipse(side * width * 0.025, y, width * 0.018, height * 0.055, side * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.arc(0, -height * 0.42, height * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRosehill(frame: LyricFrame): void {
  const { ctx, width, height } = frame;
  const palette = PALETTES.find((entry) => entry.id === readString(frame.config, 'palette', 'olive-sage')) ?? PALETTES[0]!;
  const script = SCRIPTS.find((entry) => entry.id === readString(frame.config, 'script', 'parisienne')) ?? SCRIPTS[0]!;
  const serif = SERIFS.find((entry) => entry.id === readString(frame.config, 'serif', 'garamond')) ?? SERIFS[0]!;
  const time = motionTime(frame);
  const stageScale = Math.min(width / 960, height / 640);
  const sway = readNumber(frame.config, 'sway', 0.45) * (frame.reduceMotion ? 0 : 1);
  const react = readNumber(frame.config, 'audioReact', 0.65) * (frame.reduceMotion ? 0.2 : 1);
  const breath = 1 + frame.audio.bass * react * 0.022;
  const breezeX = Math.sin(time * 0.42) * 5.5 * sway * stageScale;
  const breezeY = Math.cos(time * 0.31) * 3.5 * sway * stageScale;

  paintPlate(frame, 'rosehill-paper', [palette.paper, '#e5ddcf', palette.paper], {
    zoom: 1.025,
    offsetX: breezeX,
    offsetY: breezeY,
    time,
  });
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = palette.tintAlpha;
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
  const vignette = ctx.createRadialGradient(width * 0.5, height * 0.48, Math.min(width, height) * 0.25, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, palette.vignette);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  const crestCenterY = height * 0.165;
  if (readBoolean(frame.config, 'showCrest', true)) {
    const crestH = 82 * stageScale * breath;
    const crest = tintedReferenceImage('rosehill-crest', palette.ink);
    ctx.save();
    ctx.translate(width / 2, crestCenterY + crestH * 0.42);
    ctx.rotate(Math.sin(time * 0.95) * 0.022 * sway);
    ctx.globalAlpha = Math.min(1, 0.91 + frame.audio.bass * react * 0.09);
    if (crest) {
      const crestW = crestH * (crest.width / Math.max(1, crest.height));
      ctx.drawImage(crest, -crestW / 2, -crestH * 0.92, crestW, crestH);
    } else drawFallbackCrest(frame, palette, crestH);
    ctx.restore();
  }
  if (readBoolean(frame.config, 'showMeta', true)) {
    const metaSize = Math.max(12, 19 * stageScale);
    drawSmallText(ctx, 'Est.', width * 0.5 - 144 * stageScale * 0.68, crestCenterY - 4 * stageScale, metaSize, palette.ink, {
      weight: 400, stack: serif.stack, tracking: metaSize * 0.04, alpha: 0.86,
    });
    drawSmallText(ctx, '2027', width * 0.5 + 144 * stageScale * 0.68, crestCenterY - 4 * stageScale, metaSize, palette.ink, {
      weight: 400, stack: serif.stack, tracking: metaSize * 0.04, alpha: 0.86,
    });
  }

  const centerY = height * 0.56;
  const active = layoutReferenceText(frame, {
    maxWidthFraction: 0.84,
    maxLines: 3,
    sizeMultiplier: 1.55 * script.scale,
    stack: script.stack,
    weight: 400,
    anchor: centerY,
    lineHeight: 1.05,
    preserveLines: true,
  });
  const enter = frame.reduceMotion ? 1 : clamp((frame.time - frame.line.startMs / 1000) / 0.45);
  if (active.lines.length && frame.line.hasLyrics && !frame.line.upcoming) {
    const neighbourSize = Math.max(14, 28 * stageScale * readNumber(frame.config, 'scale', 1));
    const neighbour = (text: string, y: number): void => {
      if (!text.trim()) return;
      const layout = layoutReferenceText({ ...frame, line: { ...frame.line, text } }, {
        maxWidthFraction: 0.84, maxLines: 2, sizeMultiplier: neighbourSize / Math.max(1, height * frame.typography.sizePct / 100),
        stack: serif.stack, weight: 400, anchor: y, lineHeight: 1.15, preserveLines: true,
      });
      ctx.save();
      ctx.filter = 'blur(1.8px)';
      drawReferenceLayout(frame, layout, { fill: palette.muted, alpha: 0.34 });
      ctx.restore();
    };
    neighbour(frame.line.previousText, centerY - 118 * stageScale);
    neighbour(frame.line.nextText, centerY + 114 * stageScale);

    ctx.save();
    ctx.globalAlpha = enter;
    drawReferenceLayout(frame, active, { fill: palette.ink, alpha: 0.46 });
    const progress = frame.reduceMotion ? 1 : clamp(frame.line.progress);
    const sweepWidth = width * 0.84 * (0.04 + progress * 0.96);
    ctx.save();
    ctx.beginPath();
    ctx.rect(width / 2 - width * 0.42 - 24, centerY - active.totalHeight, sweepWidth + 24, active.totalHeight * 2 + active.sizePx);
    ctx.clip();
    drawReferenceLayout(frame, active, { fill: palette.ink, alpha: 1 });
    ctx.restore();
    ctx.restore();
  }

  if (readBoolean(frame.config, 'showRule', true)) {
    const ruleW = Math.min(width * 0.16, 86 * stageScale);
    const rule = tintedReferenceImage('rosehill-rule', palette.ink);
    const ruleH = rule ? Math.max(3, ruleW * (rule.height / Math.max(1, rule.width))) : Math.max(3, ruleW * 0.08);
    ctx.save();
    ctx.globalAlpha = 0.65;
    if (rule) ctx.drawImage(rule, width / 2 - ruleW / 2, height * 0.84 - ruleH / 2, ruleW, ruleH);
    else {
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = Math.max(1, ruleH * 0.25);
      ctx.beginPath();
      ctx.moveTo(width / 2 - ruleW / 2, height * 0.84);
      ctx.quadraticCurveTo(width / 2, height * 0.84 - ruleH, width / 2 + ruleW / 2, height * 0.84);
      ctx.stroke();
    }
    ctx.restore();
  }
  drawSmallText(ctx, frame.line.previousText ? 'ROSEHILL  /  A QUIET COUNTRYSIDE MELODY' : 'ROSEHILL LANE', width * 0.5, height * 0.9, Math.max(11, 19 * stageScale), palette.ink, {
    weight: 400, stack: serif.stack, tracking: 19 * stageScale * 0.04, alpha: 0.72,
  });
  drawGrain(ctx, width, height, readNumber(frame.config, 'tooth', 0.58) * 0.52, time, 83, frame.reduceMotion);
  // A few deterministic fibres keep the paper tactile when the photographic
  // plate is still decoding or when exporting without image assets.
  ctx.save();
  ctx.globalAlpha = readNumber(frame.config, 'tooth', 0.58) * 0.12;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 0.6;
  for (let i = 0; i < 36; i += 1) {
    const x = hash(i * 17 + 2) * width;
    const y = hash(i * 29 + 5) * height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + width * 0.012, y + height * 0.002);
    ctx.stroke();
  }
  ctx.restore();
  drawVignette(ctx, width, height, 0.08);
}

const controls = [
  selectControl('palette', 'Ink palette', 'olive-sage', PALETTES.map((palette) => ({ value: palette.id, label: palette.label }))),
  selectControl('script', 'Script face', 'parisienne', SCRIPTS.map((font) => ({ value: font.id, label: font.label }))),
  selectControl('serif', 'Serif face', 'garamond', SERIFS.map((font) => ({ value: font.id, label: font.label }))),
  percentControl('tooth', 'Paper tooth', 0.58),
  percentControl('sway', 'Paper sway', 0.45),
  percentControl('audioReact', 'Audio reactivity', 0.65),
  percentControl('scale', 'Type scale', 1, 0.65, 1.35),
  switchControl('showCrest', 'Botanical crest', true),
  switchControl('showMeta', 'Edition metadata', true),
  switchControl('showRule', 'Divider rule', true),
];

export const ROSEHILL_PRESS_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'rosehill',
  name: 'Rosehill Press',
  description: 'Cotton-rag paper, botanical crest and warm letterpress script with synced ink-density lyrics.',
  category: 'Handwriting & Ink',
  controls,
  defaultConfig: configFromControls(controls),
  previewCycle: 6,
  wordSync: true,
  fontStack: SCRIPTS[0]!.stack,
  draw: drawRosehill,
};
