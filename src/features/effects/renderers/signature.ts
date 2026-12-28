/**
 * Signature lyric treatments ported from the supplied effect demos
 * (`lyric-effect-suite.html` and `lyric-effects-studio.html`).
 *
 * The demos are DOM/CSS experiments. These renderers re-create the same visual
 * ideas on the composition canvas so they work inside the editor, the preview,
 * poster export and the recorded video without iframes or injected CSS. Names
 * are preserved where the demo named an effect; the implementation is new.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { drawTrackedText, fontSpec, measureTracked, withAlpha } from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';
import { drawFreehand, drawNeon, layoutFreehand, layoutNeon } from './lettering';
import { drawTitleSequence, TITLE_THEMES, titleTheme } from './titleSequence';
import {
  alignmentX,
  drawAccentHalo,
  drawBlock,
  drawFrameMarks,
  drawScanlines,
  drawStageScrim,
  easeOutCubic,
  hashNoise,
  prepareLine,
  roundRectPath,
  type PreparedLine,
} from '../shared';

function noise(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function mixColour(a: string, b: string, amount: number): string {
  const parse = (hex: string): number => Number.parseInt(hex.replace('#', ''), 16);
  const av = parse(a);
  const bv = parse(b);
  if (!Number.isFinite(av) || !Number.isFinite(bv)) return a;
  const ar = (av >> 16) & 255;
  const ag = (av >> 8) & 255;
  const ab = av & 255;
  const br = (bv >> 16) & 255;
  const bg = (bv >> 8) & 255;
  const bb = bv & 255;
  const t = Math.max(0, Math.min(1, amount));
  return `rgb(${Math.round(ar + (br - ar) * t)},${Math.round(ag + (bg - ag) * t)},${Math.round(ab + (bb - ab) * t)})`;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function lineAlpha(prepared: PreparedLine): number {
  return Math.min(easeOutCubic(prepared.elapsed / 0.35), clamp01(prepared.remaining / 0.25));
}

function setFont(frame: LyricFrame, prepared: PreparedLine): void {
  frame.ctx.font = fontSpec(
    prepared.layout.sizePx,
    nearestWeight(frame.typography.familyId, frame.typography.weight),
    prepared.stack,
  );
}

/** Widest line of a prepared block, in stage pixels. */
function blockWidth(frame: LyricFrame, prepared: PreparedLine): number {
  setFont(frame, prepared);
  return Math.max(
    1,
    ...prepared.layout.lines.map((textLine) => measureTracked(frame.ctx, textLine, prepared.layout.trackingPx).width),
  );
}

/** CSS-style cubic-bezier easing (x1, y1, x2, y2), evaluated by solving x(t). */
function cubicBezier(x1: number, y1: number, x2: number, y2: number): (value: number) => number {
  const curve = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  return (value: number) => {
    const target = Math.max(0, Math.min(1, value));
    let low = 0;
    let high = 1;
    for (let i = 0; i < 24; i += 1) {
      const mid = (low + high) / 2;
      if (curve(mid, x1, x2) < target) low = mid;
      else high = mid;
    }
    return curve((low + high) / 2, y1, y2);
  };
}

interface WordBox {
  word: string;
  x: number;
  y: number;
  width: number;
  index: number;
  count: number;
  lineIndex: number;
}

/** Position every word individually so kinetic treatments can animate them. */
function wordBoxes(frame: LyricFrame, prepared: PreparedLine): WordBox[] {
  const { ctx, width, typography } = frame;
  setFont(frame, prepared);
  const { layout } = prepared;
  const boxes: WordBox[] = [];
  const space = ctx.measureText(' ').width + layout.trackingPx;
  const x = alignmentX(typography.align, width);
  const top = prepared.anchor - layout.totalHeight / 2;
  let globalIndex = 0;
  const allWords = layout.lines.reduce((sum, line) => sum + line.split(/\s+/).filter(Boolean).length, 0);

  layout.lines.forEach((line, lineIndex) => {
    const words = line.split(/\s+/).filter(Boolean);
    if (words.length === 0) return;
    const widths = words.map((word) => measureTracked(ctx, word, layout.trackingPx).width);
    const total = widths.reduce((sum, value) => sum + value, 0) + space * (words.length - 1);
    let cursor = typography.align === 'center' ? x - total / 2 : typography.align === 'right' ? x - total : x;
    const baseline = top + layout.lineHeightPx * (lineIndex + 0.5) + layout.sizePx * 0.34;
    words.forEach((word, wordIndex) => {
      const wordWidth = widths[wordIndex] ?? 0;
      boxes.push({
        word,
        x: cursor,
        y: baseline,
        width: wordWidth,
        index: globalIndex,
        count: allWords,
        lineIndex,
      });
      cursor += wordWidth + space;
      globalIndex += 1;
    });
  });
  return boxes;
}

/** Draw one word with an optional transform around its centre. */
function drawWord(
  frame: LyricFrame,
  box: WordBox,
  prepared: PreparedLine,
  options: {
    fill: string;
    alpha?: number;
    offsetX?: number;
    offsetY?: number;
    scale?: number;
    rotate?: number;
    stroke?: { colour: string; width: number };
    shadow?: { colour: string; blur: number };
  },
): void {
  const { ctx } = frame;
  const scale = options.scale ?? 1;
  const cx = box.x + box.width / 2 + (options.offsetX ?? 0);
  const cy = box.y + (options.offsetY ?? 0);
  ctx.save();
  ctx.globalAlpha *= options.alpha ?? 1;
  ctx.translate(cx, cy);
  if (options.rotate) ctx.rotate(options.rotate);
  if (scale !== 1) ctx.scale(scale, scale);
  if (options.shadow) {
    ctx.shadowColor = options.shadow.colour;
    ctx.shadowBlur = options.shadow.blur;
  }
  ctx.font = fontSpec(
    prepared.layout.sizePx,
    nearestWeight(frame.typography.familyId, frame.typography.weight),
    prepared.stack,
  );
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = options.fill;
  if (options.stroke) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = options.stroke.width;
    ctx.strokeStyle = options.stroke.colour;
    ctx.strokeText(box.word, 0, 0);
  }
  ctx.fillText(box.word, 0, 0);
  ctx.restore();
}


/* ------------------------------------------------------------------ freehand */

const freehand: LyricRenderer = {
  kind: 'lyric',
  id: 'freehand',
  name: 'Freehand',
  description:
    'Hand-lettered marker strokes from the reference: a jittered stroke alphabet written on letter by letter, three passes per line and crayon grain.',
  category: 'Handwriting & Ink',
  controls: [
    { key: 'speed', label: 'Writing speed', type: 'slider', min: 0.25, max: 2, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'wobble', label: 'Hand wobble', type: 'slider', min: 0, max: 2, step: 0.01, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'grain', label: 'Crayon grain', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.8, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'reveal', label: 'Write-on reveal', type: 'switch', default: true },
  ],
  defaultConfig: { speed: 1, wobble: 1, grain: 0.8, reveal: true },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.9, maxLines: 4 });
    if (!prepared.visible) return;
    const layout = layoutFreehand(prepared.layout.lines);
    if (layout.items.length === 0) return;

    const { ctx, width, height, typography } = frame;
    const speed = readNumber(frame.config, 'speed', 1);
    const wobble = readNumber(frame.config, 'wobble', 1);
    const grain = readNumber(frame.config, 'grain', 0.8);
    const reveal = readBoolean(frame.config, 'reveal', true);
    const alpha = lineAlpha(prepared);

    const scale = Math.min((width * 0.9) / layout.width, (height * 0.7) / layout.height, 170);
    const originX = (width - layout.width * scale) / 2;
    const originY = (height * 0.88 - layout.height * scale) / 2 + height * 0.02;

    // Fit the reference's own write-on timeline into the lyric's time on screen
    // instead of running it at wall-clock speed and cutting letters off.
    const span = Math.max(0.35, (prepared.lineDuration * 0.82) / Math.max(0.25, speed));
    const clock = reveal ? (prepared.elapsed / span) * (layout.end + 400) : layout.end + 400;

    drawFreehand(ctx, layout, {
      scale,
      originX,
      originY,
      clock,
      ink: typography.color,
      wobble,
      grain,
      alpha,
      reveal,
      grainFrame: Math.floor(frame.time * 8),
    });
  },
};

/* ------------------------------------------------------------------- neon 3d */

/** Break long lyrics into short neon lines so the tube alphabet stays legible. */
function splitNeonLines(text: string, maxChars = 10, maxLines = 3): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
    if (lines.length === maxLines) break;
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.length > 0 ? lines.slice(0, maxLines) : [text];
}

const neon: LyricRenderer = {
  kind: 'lyric',
  id: 'neon-3d',
  name: 'Neon 3D',
  description:
    'The reference neon alphabet as double tubes — colour-cycling palette, hot white core and additive bloom, with the same reveal and 3D tilt.',
  category: 'Neon & Light',
  controls: [
    { key: 'bloom', label: 'Bloom', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.65, format: (v: number) => v.toFixed(2) },
    { key: 'tube', label: 'Tube radius', type: 'slider', min: 0.06, max: 0.28, step: 0.01, default: 0.15, format: (v: number) => v.toFixed(2) },
    { key: 'drift', label: 'Colour drift', type: 'slider', min: 0, max: 0.3, step: 0.01, default: 0.08, format: (v: number) => v.toFixed(2) },
    { key: 'tilt', label: '3D tilt', type: 'slider', min: 0, max: 0.5, step: 0.02, default: 0.14, format: (v: number) => v.toFixed(2) },
    { key: 'darkStage', label: 'Dark stage', type: 'switch', default: true },
  ],
  defaultConfig: { bloom: 0.65, tube: 0.15, drift: 0.08, tilt: 0.14, darkStage: true },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.88, maxLines: 3 });
    if (!prepared.visible) return;
    const text = prepared.layout.lines.join(' ').trim();
    if (!text) return;
    const laid = splitNeonLines(text)
      .map((line) => layoutNeon(line))
      .filter((layout) => layout.curves.length > 0);
    if (laid.length === 0) return;

    const { ctx, width, height } = frame;
    const bloom = readNumber(frame.config, 'bloom', 0.65);
    const tube = readNumber(frame.config, 'tube', 0.15);
    const drift = readNumber(frame.config, 'drift', 0.08);
    const tilt = readNumber(frame.config, 'tilt', 0.14);
    const darkStage = readBoolean(frame.config, 'darkStage', true);

    const duration = Math.max(0.25, prepared.lineDuration);
    const out = Math.max(0.05, Math.min(0.5, duration * 0.25));
    const fade = Math.min(1, Math.max(0, prepared.remaining / out));
    const exit = 1 - fade;

    if (darkStage) {
      // The reference scene is lit on #080609. Without its own dark plate the
      // additive tubes wash out over a photo or a light background.
      ctx.save();
      ctx.globalAlpha *= fade;
      ctx.fillStyle = '#080609';
      ctx.fillRect(0, 0, width, height);
      const rim = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.6);
      rim.addColorStop(0, 'rgba(40,16,44,0.55)');
      rim.addColorStop(1, 'rgba(8,6,9,0)');
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    const revealWindow = Math.min(1.6, duration * 0.55);
    const progress = Math.min(1, Math.max(0, prepared.elapsed / revealWindow));
    const reveal = 0.5 - 0.5 * Math.cos(Math.PI * progress);

    // Fit the stack to the stage. The demo fits one line into an 8.4 x 2.6
    // world cell; wrapping long lyrics keeps the tube lettering legible.
    const gap = 0.6;
    const maxWidth = Math.max(...laid.map((layout) => layout.width));
    const totalHeight = laid.reduce((sum, layout) => sum + layout.height, 0) + gap * (laid.length - 1);
    const base = Math.min((width * 0.86) / Math.max(1, maxWidth), (height * 0.58) / Math.max(0.1, totalHeight));
    const scale = base * Math.max(0.001, fade) * (1 + 0.04 * exit);

    let cursor = (height - totalHeight * scale) / 2;
    for (const layout of laid) {
      drawNeon(ctx, layout, {
        scale,
        originX: width / 2,
        originY: cursor + (layout.height * scale) / 2,
        radius: tube,
        glow: bloom * fade,
        drift,
        time: frame.time,
        reveal,
        alpha: 1,
        tilt,
      });
      cursor += (layout.height + gap) * scale;
    }
  },
};

/* ------------------------------------------------------------ title sequence */

const titleSequence: LyricRenderer = {
  kind: 'lyric',
  id: 'title-sequence',
  name: 'Title Sequence',
  description:
    'Six-theme cinematic title cards: parallax mountains, god-rays and bokeh, per-letter rise with chroma split, specular sweep and two-stage bloom.',
  category: 'Typography',
  controls: [
    {
      key: 'theme',
      label: 'Theme',
      type: 'select',
      default: 'golden',
      options: TITLE_THEMES.map((theme) => ({ value: theme.id, label: theme.name })),
    },
    { key: 'kicker', label: 'Kicker', type: 'text', default: 'THE STUDIO PRESENTS' },
    { key: 'bloom', label: 'Bloom', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.7, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'grain', label: 'Film grain', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.5, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'flare', label: 'Anamorphic flare', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'rays', label: 'God rays', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'camera', label: 'Camera drift', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: {
    theme: 'golden',
    kicker: 'THE STUDIO PRESENTS',
    bloom: 0.7,
    grain: 0.5,
    flare: 0.6,
    rays: 0.6,
    camera: 0.6,
  },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.88, maxLines: 2 });
    if (!prepared.visible) return;
    const title = prepared.layout.lines.join(' ').trim();
    if (!title) return;

    // The reference card runs its own 4.5 s timeline. Map the lyric's time on
    // screen onto that timeline so a short line still gets its full beat.
    const duration = Math.max(0.8, prepared.lineDuration);
    const time = (Math.min(prepared.elapsed, duration) / duration) * 4.5;

    drawTitleSequence(frame.ctx, {
      width: frame.width,
      height: frame.height,
      title,
      kicker: readString(frame.config, 'kicker', 'THE STUDIO PRESENTS'),
      time,
      theme: titleTheme(readString(frame.config, 'theme', 'golden')),
      bloom: readNumber(frame.config, 'bloom', 0.7),
      grain: readNumber(frame.config, 'grain', 0.5),
      flare: readNumber(frame.config, 'flare', 0.6),
      rays: readNumber(frame.config, 'rays', 0.6),
      camera: readNumber(frame.config, 'camera', 0.6),
      alpha: lineAlpha(prepared),
    });
  },
};

/* --------------------------------------------------------- chromatic split */

const chromatic: LyricRenderer = {
  kind: 'lyric',
  id: 'chromatic-split',
  name: 'Chromatic Split',
  description:
    'The reference RGB glitch: a red and a cyan text shadow either side of clean type, with a one-pixel jitter on a 0.3 s alternate.',
  category: 'Neon & Light',
  controls: [
    { key: 'split', label: 'Split distance', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'jitter', label: 'Glitch jitter', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'pinkColor', label: 'Left shadow', type: 'color', default: '#f43f5e' },
    { key: 'cyanColor', label: 'Right shadow', type: 'color', default: '#38bdf8' },
  ],
  defaultConfig: { split: 0.6, jitter: 0.6, pinkColor: '#f43f5e', cyanColor: '#38bdf8' },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.82, maxLines: 3 });
    if (!prepared.visible) return;
    const { ctx, typography, time } = frame;
    const split = readNumber(frame.config, 'split', 0.6);
    const jitter = readNumber(frame.config, 'jitter', 0.6);
    const pink = String(frame.config.pinkColor ?? '#f43f5e');
    const cyan = String(frame.config.cyanColor ?? '#38bdf8');
    const alpha = lineAlpha(prepared);
    const size = prepared.layout.sizePx;

    // `text-shadow: -2px 0 pink, 2px 0 cyan` at the card's 13 px type, scaled
    // to the stage size, plus the card's 0.3 s `translate(-1px, 1px)` alternate.
    const offset = size * 0.15 * split;
    const step = (time % 0.6) < 0.3 ? 1 : 0;
    const dx = step ? -size * 0.008 * jitter : 0;
    const dy = step ? size * 0.008 * jitter : 0;

    ctx.save();
    ctx.globalAlpha *= alpha;
    drawStageScrim(frame, 0.12, 0.28);
    drawAccentHalo(frame, prepared.anchor, frame.width * 0.4, pink, 0.06);
    drawFrameMarks(frame, typography.color, 0.12);
    ctx.translate(dx, dy);
    ctx.save();
    ctx.translate(-offset, 0);
    drawBlock(frame, prepared, { fill: pink, alpha: 0.9 });
    ctx.restore();
    ctx.save();
    ctx.translate(offset, 0);
    drawBlock(frame, prepared, { fill: cyan, alpha: 0.9 });
    ctx.restore();
    drawBlock(frame, prepared, { fill: typography.color });

    // Broadcast glitch slices: a few horizontal bands tear independently
    // while the whole plate jitters, then snap back with the image.
    if (jitter > 0.02 && step) {
      const total = prepared.layout.totalHeight;
      const top = prepared.anchor - total / 2;
      for (let slice = 0; slice < 3; slice += 1) {
        const y = top + hashNoise(frame.time * 7 + slice * 3.1) * total;
        const h = Math.max(2, total * (0.06 + hashNoise(slice + frame.time) * 0.1));
        const shift = (hashNoise(frame.time * 13 + slice * 5.7) - 0.5) * size * 0.12 * jitter;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, y, frame.width, h);
        ctx.clip();
        ctx.globalAlpha *= 0.7;
        ctx.translate(shift, 0);
        drawBlock(frame, prepared, { fill: slice === 1 ? cyan : pink, alpha: 0.75 });
        ctx.restore();
      }
    }

    drawScanlines(
      frame,
      prepared.anchor - prepared.layout.totalHeight * 0.7,
      prepared.anchor + prepared.layout.totalHeight * 0.7,
      0,
      frame.width,
      0.22,
      4,
    );
    ctx.restore();
  },
};


/* ------------------------------------------------------------- anamorphic */

const anamorphic: LyricRenderer = {
  kind: 'lyric',
  id: 'anamorphic',
  name: 'Anamorphic Streak',
  description:
    'A 2 px blue lens line with a soft glow sweeps left to right through white type on a 2.4 s loop — the reference card\'s lens pass.',
  category: 'Neon & Light',
  controls: [
    { key: 'speed', label: 'Pass speed', type: 'slider', min: 0.3, max: 2, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'colour', label: 'Flare colour', type: 'color', default: '#38bdf8' },
    { key: 'glow', label: 'Line glow', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { speed: 1, colour: '#38bdf8', glow: 0.6 },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.82, maxLines: 3 });
    if (!prepared.visible) return;
    const { ctx, typography, time } = frame;
    const speed = readNumber(frame.config, 'speed', 1);
    const colour = String(frame.config.colour ?? '#38bdf8');
    const glow = readNumber(frame.config, 'glow', 0.6);
    const alpha = lineAlpha(prepared);
    const size = prepared.layout.sizePx;
    const width = blockWidth(frame, prepared);

    ctx.save();
    ctx.globalAlpha *= alpha;
    drawStageScrim(frame, 0.14, 0.3);
    drawFrameMarks(frame, typography.color, 0.14);
    drawBlock(frame, prepared, { fill: typography.color });

    // The card is a 200%-wide pseudo-element travelling from left:-100% to
    // left:100% of the text box, ease-in-out, every 2.4 s.
    const progress = (time * (1 / 2.4) * speed) % 1;
    const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
    const span = width * 2;
    const centre = (eased * 2 - 0) * width;
    const height = Math.max(2, size * 0.025);
    const y = prepared.anchor;
    const flare = Math.sin(progress * Math.PI);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gradient = ctx.createLinearGradient(centre - span / 2, 0, centre + span / 2, 0);
    gradient.addColorStop(0, withAlpha(colour, 0));
    gradient.addColorStop(0.35, withAlpha(colour, 0.95));
    gradient.addColorStop(0.5, '#ffffff');
    gradient.addColorStop(0.65, withAlpha(colour, 0.95));
    gradient.addColorStop(1, withAlpha(colour, 0));
    ctx.fillStyle = gradient;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 10 * glow * (size / 13);
    ctx.fillRect(centre - span / 2, y - height / 2, span, height);

    // A real lens flare: soft core, anamorphic haze, vertical spike and
    // aperture ghosts along the optical axis.
    const core = ctx.createRadialGradient(centre, y, 0, centre, y, size * 1.5);
    core.addColorStop(0, `rgba(255,255,255,${0.75 * flare})`);
    core.addColorStop(0.16, withAlpha(colour, 0.5 * flare));
    core.addColorStop(0.5, withAlpha(colour, 0.14 * flare));
    core.addColorStop(1, withAlpha(colour, 0));
    ctx.fillStyle = core;
    ctx.fillRect(centre - size * 2, y - size * 2, size * 4, size * 4);

    ctx.fillStyle = withAlpha(colour, 0.5 * flare);
    ctx.fillRect(centre - 1, y - size * 1.9, Math.max(1.5, size * 0.008), size * 3.8);
    for (let ghost = 1; ghost <= 3; ghost += 1) {
      const gx = centre - ghost * size * 0.75;
      const radius = size * (0.08 + ghost * 0.055);
      const ghostGradient = ctx.createRadialGradient(gx, y, 0, gx, y, radius);
      ghostGradient.addColorStop(0, withAlpha(ghost % 2 === 0 ? colour : '#ffffff', 0.22 * flare));
      ghostGradient.addColorStop(0.7, withAlpha(colour, 0.08 * flare));
      ghostGradient.addColorStop(1, withAlpha(colour, 0));
      ctx.fillStyle = ghostGradient;
      ctx.beginPath();
      ctx.arc(gx, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  },
};


/* -------------------------------------------------------------- liquid ink */

const liquidInk: LyricRenderer = {
  kind: 'lyric',
  id: 'liquid-ink',
  name: 'Liquid Ink',
  description:
    'The reference ink morph: the line softens into a 4 px blur at 30% opacity, holds, then resolves — a 1.5 s class toggle with a 0.5 s transition.',
  category: 'Textures & Materials',
  controls: [
    { key: 'hold', label: 'Hold time', type: 'slider', min: 0.6, max: 3, step: 0.1, default: 1.5, format: (v: number) => `${v.toFixed(1)}s` },
    { key: 'blur', label: 'Morph blur', type: 'slider', min: 0, max: 16, step: 0.5, default: 4, format: (v: number) => `${v.toFixed(1)}px` },
    { key: 'dim', label: 'Morph opacity', type: 'slider', min: 0.1, max: 0.8, step: 0.01, default: 0.3, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { hold: 1.5, blur: 4, dim: 0.3 },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.82, maxLines: 3 });
    if (!prepared.visible) return;
    const { ctx, typography } = frame;
    const hold = readNumber(frame.config, 'hold', 1.5);
    const maxBlur = readNumber(frame.config, 'blur', 4);
    const dim = readNumber(frame.config, 'dim', 0.3);
    const alpha = lineAlpha(prepared);
    const size = prepared.layout.sizePx;

    // Class toggles every `hold` seconds; filter/opacity transition over 0.5 s.
    const period = hold * 2;
    const phase = ((prepared.elapsed % period) + period) % period;
    const morphing = phase >= hold;
    const since = morphing ? phase - hold : phase;
    const ramp = Math.min(1, Math.max(0, since / 0.5));
    const eased = ramp * ramp * (3 - 2 * ramp);
    const amount = morphing ? eased : 1 - eased;
    const blur = maxBlur * (size / 13) * amount;

    drawStageScrim(frame, 0.1, 0.28);
    drawAccentHalo(frame, prepared.anchor, frame.width * 0.4, typography.accentColor, 0.05 + frame.audio.level * 0.05);

    // Wet-on-wet bleed: two chromatic ghosts sit under the crisp ink, so the
    // type looks printed into a surface even before the morph begins.
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.filter = `blur(${Math.max(2, maxBlur * (size / 13) * 0.9).toFixed(2)}px)`;
    drawBlock(frame, prepared, {
      fill: typography.accentColor,
      alpha: 0.24,
      offsetX: -size * 0.035,
      offsetY: size * 0.02,
    });
    drawBlock(frame, prepared, {
      fill: typography.color,
      alpha: 0.18,
      offsetX: size * 0.045,
      offsetY: -size * 0.012,
    });
    ctx.restore();

    ctx.save();
    ctx.globalAlpha *= alpha * (1 - (1 - dim) * amount);
    if (blur > 0.2) {
      try {
        ctx.filter = `blur(${blur.toFixed(2)}px)`;
      } catch {
        // Canvas filter unsupported; opacity still carries the morph.
      }
    }
    drawBlock(frame, prepared, { fill: typography.color, alpha: 0.92 });
    drawBlock(frame, prepared, { fill: withAlpha(typography.color, 0.55), offsetY: -size * 0.006 });
    ctx.restore();
    ctx.filter = 'none';
  },
};


/* --------------------------------------------------------------- cyber hud */

const cyberHud: LyricRenderer = {
  kind: 'lyric',
  id: 'cyber-hud',
  name: 'Cyber HUD',
  description:
    'The reference HUD plate: uppercase mono type in an amber 1 px frame on a 5% amber wash, with a blinking terminal cursor.',
  category: 'Retro & Digital',
  controls: [
    { key: 'accent', label: 'HUD colour', type: 'color', default: '#fbbf24' },
    { key: 'frame', label: 'Frame', type: 'switch', default: true },
    { key: 'cursor', label: 'Terminal cursor', type: 'switch', default: true },
  ],
  defaultConfig: { accent: '#fbbf24', frame: true, cursor: true },
  draw(frame) {
    const prepared = prepareLine(
      { ...frame, line: { ...frame.line, text: frame.line.text.toUpperCase() } },
      {
        maxWidthFraction: 0.78,
        maxLines: 3,
        fontStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
      },
    );
    if (!prepared.visible) return;
    const { ctx, width, time, line } = frame;
    const accent = String(frame.config.accent ?? '#fbbf24');
    const frameOn = readBoolean(frame.config, 'frame', true);
    const cursor = readBoolean(frame.config, 'cursor', true);
    const alpha = lineAlpha(prepared);
    const size = prepared.layout.sizePx;
    const boxWidth = blockWidth(frame, prepared);
    const padX = size * 0.28;
    const padY = size * 0.2;
    const left = width / 2 - boxWidth / 2 - padX;
    const right = width / 2 + boxWidth / 2 + padX;
    const top = prepared.anchor - prepared.layout.totalHeight / 2 - padY;
    const bottom = prepared.anchor + prepared.layout.totalHeight / 2 + padY;

    ctx.save();
    ctx.globalAlpha *= alpha;
    drawStageScrim(frame, 0.16, 0.28);
    drawAccentHalo(frame, prepared.anchor, frame.width * 0.38, accent, 0.06);
    if (frameOn) {
      const panel = ctx.createLinearGradient(left, top, right, bottom);
      panel.addColorStop(0, withAlpha(accent, 0.09));
      panel.addColorStop(0.5, withAlpha(accent, 0.035));
      panel.addColorStop(1, withAlpha(accent, 0.07));
      ctx.fillStyle = panel;
      ctx.fillRect(left, top, right - left, bottom - top);

      // Interior coordinate grid.
      ctx.strokeStyle = withAlpha(accent, 0.14);
      ctx.lineWidth = Math.max(0.6, size * 0.006);
      for (let x = left + size * 0.5; x < right; x += size * 0.5) {
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();
      }
      for (let y = top + size * 0.4; y < bottom; y += size * 0.4) {
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
        ctx.stroke();
      }

      ctx.strokeStyle = withAlpha(accent, 0.9);
      ctx.lineWidth = Math.max(1, size * 0.016);
      ctx.strokeRect(left, top, right - left, bottom - top);

      // Corner notches and a header rule.
      const notch = size * 0.35;
      ctx.lineWidth = Math.max(1.5, size * 0.035);
      ctx.beginPath();
      ctx.moveTo(left, top + notch);
      ctx.lineTo(left, top);
      ctx.lineTo(left + notch, top);
      ctx.moveTo(right - notch, top);
      ctx.lineTo(right, top);
      ctx.lineTo(right, top + notch);
      ctx.moveTo(right, bottom - notch);
      ctx.lineTo(right, bottom);
      ctx.lineTo(right - notch, bottom);
      ctx.moveTo(left + notch, bottom);
      ctx.lineTo(left, bottom);
      ctx.lineTo(left, bottom - notch);
      ctx.stroke();

      ctx.strokeStyle = withAlpha(accent, 0.35);
      ctx.lineWidth = Math.max(0.8, size * 0.012);
      ctx.beginPath();
      ctx.moveTo(left, top + size * 0.42);
      ctx.lineTo(right, top + size * 0.42);
      ctx.stroke();

      ctx.font = `500 ${Math.max(7, size * 0.19)}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = withAlpha(accent, 0.8);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('KEFE // LYRIC.SYS', left + size * 0.16, top + size * 0.21);
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.max(1, line.index + 1)).padStart(2, '0') + ' / 24', right - size * 0.16, top + size * 0.21);
      ctx.fillStyle = accent;
      if ((time % 1.2) < 0.7) {
        ctx.beginPath();
        ctx.arc(left + blockWidth(frame, prepared) + size * 0.32, top + size * 0.21, size * 0.055, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawBlock(frame, prepared, {
      fill: withAlpha(accent, 0.95),
      glow: { colour: withAlpha(accent, 0.4), blur: size * 0.12 },
      fontStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    });
    drawScanlines(frame, top, bottom, left, right, 0.3, 4);

    if (cursor && (time % 1.0) < 0.55) {
      ctx.fillStyle = accent;
      const cursorWidth = size * 0.42;
      const cursorHeight = size * 0.82;
      ctx.fillRect(right - size * 0.36, prepared.anchor + prepared.layout.totalHeight / 2 - cursorHeight, cursorWidth, cursorHeight);
    }
    ctx.restore();
  },
};


/* ------------------------------------------------------------ crt phosphor */

const crt: LyricRenderer = {
  kind: 'lyric',
  id: 'crt-phosphor',
  name: 'CRT Phosphor',
  description:
    'Green mono phosphor type with a 6 px shadow, a radial screen wash and the reference card\'s 1-on-1-off scanline overlay.',
  category: 'Retro & Digital',
  controls: [
    { key: 'phosphor', label: 'Phosphor', type: 'color', default: '#4ade80' },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'scanlines', label: 'Scanlines', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.5, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { phosphor: '#4ade80', glow: 0.6, scanlines: 0.5 },
  draw(frame) {
    const prepared = prepareLine(frame, {
      maxWidthFraction: 0.8,
      maxLines: 3,
      fontStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    });
    if (!prepared.visible) return;
    const { ctx, width, time } = frame;
    const phosphor = String(frame.config.phosphor ?? '#4ade80');
    const glow = readNumber(frame.config, 'glow', 0.6);
    const scanlines = readNumber(frame.config, 'scanlines', 0.5);
    const alpha = lineAlpha(prepared);
    const size = prepared.layout.sizePx;
    const boxWidth = blockWidth(frame, prepared);
    const screen = {
      x: width * 0.055,
      y: frame.height * 0.06,
      w: width * 0.89,
      h: frame.height * 0.88,
    };

    // Bezel and glass: the effect owns a physical monitor, not just green type.
    ctx.save();
    const bezel = ctx.createLinearGradient(screen.x, screen.y, screen.x, screen.y + screen.h);
    bezel.addColorStop(0, '#131a15');
    bezel.addColorStop(0.5, '#050a07');
    bezel.addColorStop(1, '#0d1410');
    ctx.fillStyle = bezel;
    roundRectPath(ctx, screen.x, screen.y, screen.w, screen.h, Math.min(width, frame.height) * 0.028);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,200,150,0.2)';
    ctx.lineWidth = Math.max(1, width * 0.0014);
    ctx.stroke();
    ctx.save();
    roundRectPath(ctx, screen.x, screen.y, screen.w, screen.h, Math.min(width, frame.height) * 0.028);
    ctx.clip();

    ctx.save();
    ctx.globalAlpha *= alpha;
    const wash = ctx.createRadialGradient(width / 2, prepared.anchor, 0, width / 2, prepared.anchor, Math.max(1, boxWidth * 0.75));
    wash.addColorStop(0, 'rgba(34,197,94,0.14)');
    wash.addColorStop(1, 'rgba(34,197,94,0)');
    ctx.fillStyle = wash;
    ctx.fillRect(screen.x, screen.y, screen.w, screen.h);

    // RGB phosphor convergence: two faint channel ghosts behind the beam.
    drawBlock(frame, prepared, {
      fill: 'rgba(255,60,80,0.45)',
      alpha: 0.5,
      offsetX: -size * 0.007,
      fontStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    });
    drawBlock(frame, prepared, {
      fill: 'rgba(60,160,255,0.4)',
      alpha: 0.5,
      offsetX: size * 0.007,
      fontStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    });
    drawBlock(frame, prepared, {
      fill: phosphor,
      glow: { colour: withAlpha('#22c55e', 0.9 * glow), blur: size * 0.12 + 2 },
      fontStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    });

    // A slow refresh band rolling down the tube.
    const rollY = screen.y + ((time * 0.18) % 1) * screen.h;
    const roll = ctx.createLinearGradient(0, rollY - screen.h * 0.08, 0, rollY + screen.h * 0.08);
    roll.addColorStop(0, withAlpha('#4ade80', 0));
    roll.addColorStop(0.5, withAlpha('#4ade80', 0.055));
    roll.addColorStop(1, withAlpha('#4ade80', 0));
    ctx.fillStyle = roll;
    ctx.fillRect(screen.x, rollY - screen.h * 0.08, screen.w, screen.h * 0.16);

    drawScanlines(
      frame,
      screen.y,
      screen.y + screen.h,
      screen.x,
      screen.x + screen.w,
      scanlines,
      2,
    );

    // Glass reflection.
    const glass = ctx.createLinearGradient(screen.x, screen.y, screen.x + screen.w * 0.55, screen.y + screen.h);
    glass.addColorStop(0, 'rgba(255,255,255,0.08)');
    glass.addColorStop(0.35, 'rgba(255,255,255,0.015)');
    glass.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glass;
    ctx.fillRect(screen.x, screen.y, screen.w, screen.h);
    ctx.restore();
    ctx.restore();
    ctx.restore();
  },
};


/* -------------------------------------------------------------- aurora wave */

const aurora: LyricRenderer = {
  kind: 'lyric',
  id: 'aurora-wave',
  name: 'Aurora Wave',
  description:
    'The reference four-colour aurora gradient clipped to the type, its background position flowing across and back on a 3 s loop.',
  category: 'Atmospheric',
  controls: [
    { key: 'speed', label: 'Flow speed', type: 'slider', min: 0.2, max: 2, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'glow', label: 'Bloom', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { speed: 1, glow: 0.35 },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.82, maxLines: 3 });
    if (!prepared.visible) return;
    const { ctx, width } = frame;
    const speed = readNumber(frame.config, 'speed', 1);
    const glow = readNumber(frame.config, 'glow', 0.35);
    const alpha = lineAlpha(prepared);
    const size = prepared.layout.sizePx;

    // `linear-gradient(120deg,#34d399,#38bdf8,#c084fc,#f43f5e)`, 300% size,
    // 0% -> 100% -> 0% background-position over 3 s.
    const palette = ['#34d399', '#38bdf8', '#c084fc', '#f43f5e'];
    const phase = 0.5 - 0.5 * Math.cos((Math.PI * 2 * frame.time * speed) / 3);
    const angle = (120 * Math.PI) / 180;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const span = Math.max(width * 0.5, blockWidth(frame, prepared)) * 1.7;
    const cx = width / 2;
    const cy = prepared.anchor;
    const gradient = ctx.createLinearGradient(cx - dirX * span, cy - dirY * span, cx + dirX * span, cy + dirY * span);
    const stops: { at: number; colour: string }[] = [];
    for (let i = 0; i <= 16; i += 1) {
      const at = (i / 16 + phase) % 1;
      stops.push({ at, colour: palette[i % palette.length] ?? '#34d399' });
    }
    stops.sort((a, b) => a.at - b.at);
    for (const stop of stops) gradient.addColorStop(Math.max(0, Math.min(1, stop.at)), stop.colour);

    ctx.save();
    ctx.globalAlpha *= alpha;
    drawStageScrim(frame, 0.12, 0.3);

    // Volumetric curtains behind the type, drawn as layered ribbons so the
    // gradient type sits in an atmosphere rather than on a flat black stage.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let layer = 0; layer < 3; layer += 1) {
      const colour = palette[layer + 1] ?? '#38bdf8';
      const amplitude = frame.height * (0.055 + layer * 0.022);
      const points = 18;
      ctx.beginPath();
      ctx.moveTo(0, frame.height);
      for (let point = 0; point <= points; point += 1) {
        const x = (point / points) * width;
        const wave = Math.sin((point / points) * Math.PI * 2 + frame.time * (0.22 + layer * 0.05) + layer);
        const y = prepared.anchor + wave * amplitude + (layer - 1) * frame.height * 0.03;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, frame.height * 1.1);
      ctx.lineTo(0, frame.height * 1.1);
      ctx.closePath();
      const curtain = ctx.createLinearGradient(0, prepared.anchor - amplitude * 2, 0, prepared.anchor + amplitude * 3);
      curtain.addColorStop(0, withAlpha(colour, 0));
      curtain.addColorStop(0.5, withAlpha(colour, 0.07 + layer * 0.012));
      curtain.addColorStop(1, withAlpha(colour, 0));
      ctx.fillStyle = curtain;
      ctx.fill();
    }
    for (let star = 0; star < 90; star += 1) {
      const x = noise(star * 2.1 + 7) * width;
      const y = noise(star * 4.3 + 2) * frame.height;
      const twinkle = 0.5 + 0.5 * Math.sin(frame.time * (0.4 + noise(star) * 1.1) + star);
      ctx.fillStyle = withAlpha('#ffffff', 0.06 + twinkle * 0.18);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.4, width * (0.0005 + noise(star + 5) * 0.0008)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawAccentHalo(frame, prepared.anchor, frame.width * 0.42, palette[1] ?? '#38bdf8', 0.06);
    if (glow > 0.01) {
      ctx.shadowColor = withAlpha(palette[1] ?? '#38bdf8', 0.65 * glow);
      ctx.shadowBlur = size * 0.3 * glow;
    }
    drawBlock(frame, prepared, { fill: gradient as unknown as string });
    drawBlock(frame, prepared, { fill: withAlpha('#ffffff', 0.22), alpha: 0.55, offsetY: -size * 0.005 });
    ctx.restore();
  },
};


/* -------------------------------------------------------------- kinetic pop */

const kineticPop: LyricRenderer = {
  kind: 'lyric',
  id: 'kinetic-pop',
  name: 'Kinetic Pop',
  description:
    'Words pop from 40% scale to full size on the reference cubic-bezier(.16, 1, .3, 1) curve, one every 150 ms.',
  category: 'Typography',
  controls: [
    { key: 'stagger', label: 'Stagger', type: 'slider', min: 50, max: 400, step: 10, default: 150, format: (v: number) => `${Math.round(v)}ms` },
    { key: 'duration', label: 'Pop duration', type: 'slider', min: 0.15, max: 0.8, step: 0.01, default: 0.35, format: (v: number) => `${v.toFixed(2)}s` },
    { key: 'from', label: 'Start scale', type: 'slider', min: 0.2, max: 0.8, step: 0.01, default: 0.4, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { stagger: 150, duration: 0.35, from: 0.4 },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.8, maxLines: 3 });
    if (!prepared.visible) return;
    const { ctx, typography } = frame;
    const stagger = readNumber(frame.config, 'stagger', 150) / 1000;
    const duration = readNumber(frame.config, 'duration', 0.35);
    const from = readNumber(frame.config, 'from', 0.4);
    const alpha = lineAlpha(prepared);
    const ease = cubicBezier(0.16, 1, 0.3, 1);
    const boxes = wordBoxes(frame, prepared);

    ctx.save();
    ctx.globalAlpha *= alpha;
    drawStageScrim(frame, 0.1, 0.3);
    drawAccentHalo(frame, prepared.anchor, frame.width * 0.4, typography.accentColor, 0.05 + frame.audio.beat * 0.06);
    boxes.forEach((box) => {
      const progress = (prepared.elapsed - box.index * stagger) / duration;
      if (progress <= 0) return;
      const clamped = Math.min(1, progress);
      const eased = ease(clamped);
      const accent = box.index % 4 === 1;
      const overshoot = Math.sin(clamped * Math.PI) * 0.03;
      drawWord(frame, box, prepared, {
        fill: accent ? typography.accentColor : typography.color,
        alpha: eased,
        scale: from + (1 - from) * eased + overshoot,
        rotate: (1 - eased) * (box.index % 2 === 0 ? -0.05 : 0.05),
        shadow: { colour: accent ? withAlpha(typography.accentColor, 0.4) : 'rgba(0,0,0,0.4)', blur: prepared.layout.sizePx * 0.18 },
      });

      // Entry speed marks dissolve as each word settles.
      if (clamped < 0.7 && !frame.reduceMotion) {
        const y = box.y - prepared.layout.sizePx * 0.05;
        const spread = box.width * 0.28 * (1 - clamped);
        const markAlpha = (1 - clamped) * 0.35;
        ctx.strokeStyle = withAlpha(accent ? typography.accentColor : typography.color, markAlpha);
        ctx.lineWidth = Math.max(1, prepared.layout.sizePx * 0.012);
        for (let mark = 0; mark < 2; mark += 1) {
          ctx.beginPath();
          ctx.moveTo(box.x - prepared.layout.sizePx * 0.12 - mark * spread, y + mark * prepared.layout.sizePx * 0.1);
          ctx.lineTo(box.x - prepared.layout.sizePx * (0.36 + mark * 0.18) - mark * spread, y + mark * prepared.layout.sizePx * 0.1);
          ctx.stroke();
        }
      }
    });
    ctx.restore();
  },
};


/* ---------------------------------------------------------------- typewriter */

const typewriter: LyricRenderer = {
  kind: 'lyric',
  id: 'typewriter',
  name: 'Typewriter',
  description:
    'Mono type typed at 60 ms per character, held, then restarted, behind the reference cyan block cursor blinking every 0.8 s.',
  category: 'Typography',
  controls: [
    { key: 'speed', label: 'Milliseconds per character', type: 'slider', min: 20, max: 160, step: 5, default: 60, format: (v: number) => `${Math.round(v)}ms` },
    { key: 'hold', label: 'Hold after line', type: 'slider', min: 0.4, max: 4, step: 0.1, default: 1.6, format: (v: number) => `${v.toFixed(1)}s` },
    { key: 'cursor', label: 'Block cursor', type: 'switch', default: true },
  ],
  defaultConfig: { speed: 60, hold: 1.6, cursor: true },
  draw(frame) {
    const prepared = prepareLine(frame, {
      maxWidthFraction: 0.8,
      maxLines: 3,
      fontStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    });
    if (!prepared.visible) return;
    const { ctx, width, height, typography, time } = frame;
    const charMs = readNumber(frame.config, 'speed', 60);
    const hold = readNumber(frame.config, 'hold', 1.6);
    const showCursor = readBoolean(frame.config, 'cursor', true);
    const alpha = lineAlpha(prepared);
    const size = prepared.layout.sizePx;
    const tracking = prepared.layout.trackingPx;
    const lines = prepared.layout.lines;
    const totalChars = lines.reduce((sum, line) => sum + Array.from(line).length + 1, 0);

    const typeMs = totalChars * charMs;
    const cycle = (typeMs + hold * 1000) / 1000;
    const phase = prepared.elapsed % cycle;
    const typed = Math.max(0, Math.min(totalChars, Math.floor((phase * 1000) / Math.max(1, charMs))));

    setFont(frame, prepared);
    ctx.font = fontSpec(size, 500, '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace');
    const lineWidths = lines.map((line) => measureTracked(ctx, line, tracking).width);
    const maxLineWidth = Math.max(1, ...lineWidths);
    const lineHeight = prepared.layout.lineHeightPx;
    const blockHeight = lineHeight * lines.length;
    const padX = size * 0.62;
    const header = size * 0.56;
    const bottomPad = size * 0.34;
    const panelWidth = Math.min(width * 0.9, Math.max(width * 0.48, maxLineWidth + padX * 2));
    const left = width / 2 - panelWidth / 2;
    const top = prepared.anchor - blockHeight / 2 - header - size * 0.22;
    const bottom = prepared.anchor + blockHeight / 2 + bottomPad;

    ctx.save();
    ctx.globalAlpha *= alpha;
    drawStageScrim(frame, 0.22, 0.32);
    drawAccentHalo(frame, prepared.anchor, width * 0.4, '#38bdf8', 0.05);

    // Terminal plate.
    const panel = ctx.createLinearGradient(left, top, left, bottom);
    panel.addColorStop(0, 'rgba(9,14,20,0.92)');
    panel.addColorStop(1, 'rgba(4,7,11,0.94)');
    ctx.fillStyle = panel;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = height * 0.05;
    ctx.shadowOffsetY = height * 0.012;
    roundRectPath(ctx, left, top, panelWidth, bottom - top, Math.max(2, size * 0.16));
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(56,189,248,0.24)';
    ctx.lineWidth = Math.max(0.8, width * 0.0009);
    roundRectPath(ctx, left, top, panelWidth, bottom - top, Math.max(2, size * 0.16));
    ctx.stroke();

    // Chrome.
    ctx.fillStyle = 'rgba(56,189,248,0.07)';
    ctx.fillRect(left, top, panelWidth, header);
    ctx.strokeStyle = 'rgba(56,189,248,0.18)';
    ctx.beginPath();
    ctx.moveTo(left, top + header);
    ctx.lineTo(left + panelWidth, top + header);
    ctx.stroke();
    const dotY = top + header / 2;
    ['#f87171', '#fbbf24', '#4ade80'].forEach((dot, index) => {
      ctx.fillStyle = withAlpha(dot, 0.9);
      ctx.beginPath();
      ctx.arc(left + size * (0.28 + index * 0.2), dotY, size * 0.05, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.font = `500 ${Math.max(7, size * 0.16)}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = withAlpha('#bae6fd', 0.72);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('kefe://lyrics.txt', left + size * 0.92, dotY);
    ctx.textAlign = 'right';
    const recOn = (time % 1.6) < 0.85;
    ctx.fillStyle = recOn ? withAlpha('#f87171', 0.9) : withAlpha('#f87171', 0.35);
    ctx.beginPath();
    ctx.arc(left + panelWidth - size * 0.72, dotY, size * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = withAlpha('#e2e8f0', 0.5);
    ctx.fillText('REC', left + panelWidth - size * 0.9, dotY);

    // Typed lines, left-aligned on a fixed text origin so the block never
    // walks across the stage as characters arrive.
    const originX = left + padX;
    let remaining = typed;
    let cursorX = originX;
    let cursorY = prepared.anchor - blockHeight / 2 + lineHeight / 2;
    lines.forEach((line, index) => {
      if (remaining <= 0) return;
      const characters = Array.from(line);
      const visibleLine = characters.slice(0, remaining).join('');
      remaining -= characters.length + 1;
      const baseline = prepared.anchor - blockHeight / 2 + lineHeight * (index + 0.5) + size * 0.34;
      if (visibleLine) drawTrackedText(ctx, visibleLine, originX, baseline, tracking, 'left', typography.color);
      if (remaining <= 0) {
        ctx.font = fontSpec(size, 500, '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace');
        cursorX = originX + measureTracked(ctx, visibleLine, tracking).width + size * 0.04;
        cursorY = baseline;
      }
    });

    if (showCursor && (time % 0.8) < 0.4) {
      ctx.fillStyle = '#38bdf8';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = size * 0.2;
      ctx.fillRect(cursorX, cursorY - size * 0.78, size * 0.46, size * 0.9);
      ctx.shadowBlur = 0;
    }

    drawScanlines(frame, top + header, bottom, left, left + panelWidth, 0.32, 3);
    ctx.restore();
  },
};



/* ---------------------------------------------------------- typewriter fill */

/**
 * The Swash template is a single text object with three ordered treatments:
 * Typewriter Fill, Pixelate, then Bloom. Keep the intermediate surfaces cached
 * per output context so the downsample/upsample pass does not allocate per frame.
 */
interface TypewriterFillSurfaces {
  full: HTMLCanvasElement;
  fullCtx: CanvasRenderingContext2D;
  pixels: HTMLCanvasElement;
  pixelCtx: CanvasRenderingContext2D;
}
const typewriterFillSurfaces = new WeakMap<CanvasRenderingContext2D, TypewriterFillSurfaces>();

function getTypewriterFillSurfaces(
  output: CanvasRenderingContext2D,
  width: number,
  height: number,
  pixelSize: number,
): TypewriterFillSurfaces | null {
  if (typeof document === 'undefined') return null;
  let surfaces = typewriterFillSurfaces.get(output);
  if (!surfaces) {
    const full = document.createElement('canvas');
    const pixels = document.createElement('canvas');
    const fullCtx = full.getContext('2d');
    const pixelCtx = pixels.getContext('2d');
    if (!fullCtx || !pixelCtx) return null;
    surfaces = { full, fullCtx, pixels, pixelCtx };
    typewriterFillSurfaces.set(output, surfaces);
  }
  if (surfaces.full.width !== width || surfaces.full.height !== height) {
    surfaces.full.width = width;
    surfaces.full.height = height;
  }
  const pixelWidth = Math.max(1, Math.ceil(width / pixelSize));
  const pixelHeight = Math.max(1, Math.ceil(height / pixelSize));
  if (surfaces.pixels.width !== pixelWidth || surfaces.pixels.height !== pixelHeight) {
    surfaces.pixels.width = pixelWidth;
    surfaces.pixels.height = pixelHeight;
  }
  return surfaces;
}

const typewriterFill: LyricRenderer = {
  kind: 'lyric',
  id: 'typewriter-fill',
  name: 'Typewriter Fill',
  description:
    'Swash-style Typewriter Fill with sequential writing, full-frame line fitting, a true pixelation pass and a separate bloom pass.',
  category: 'Typography',
  fontStack: '"Big Shoulders Display", Impact, "Arial Narrow", sans-serif',
  previewCycle: 6,
  controls: [
    { key: 'speed', label: 'Typing speed', type: 'slider', min: 0.35, max: 2.5, step: 0.05, default: 1, format: (v: number) => `${v.toFixed(2)}×` },
    { key: 'padding', label: 'Frame padding', type: 'slider', min: 0, max: 0.18, step: 0.005, default: 0.055, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'gap', label: 'Line gap', type: 'slider', min: 0, max: 0.12, step: 0.005, default: 0.018, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'bloom', label: 'Bloom', type: 'slider', min: 0, max: 1.5, step: 0.05, default: 0.8, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'pixelSize', label: 'Pixel size', type: 'slider', min: 2, max: 24, step: 1, default: 8, format: (v: number) => `${Math.round(v)} px` },
    { key: 'colour', label: 'Type colour', type: 'color', default: '#ff6a00' },
    { key: 'cursor', label: 'Block cursor', type: 'switch', default: false },
  ],
  defaultConfig: { speed: 1, padding: 0.055, gap: 0.018, bloom: 0.8, pixelSize: 8, colour: '#ff6a00', cursor: false },
  draw(frame) {
    const prepared = prepareLine(frame, {
      maxWidthFraction: 0.96,
      maxLines: 6,
      fontStack: '"Big Shoulders Display", Impact, "Arial Narrow", sans-serif',
    });
    if (!prepared.visible) return;
    const { ctx, width, height } = frame;
    const speed = readNumber(frame.config, 'speed', 1);
    const padding = Math.max(0, Math.min(0.18, readNumber(frame.config, 'padding', 0.055)));
    const gap = Math.max(0, Math.min(0.12, readNumber(frame.config, 'gap', 0.018)));
    const bloom = Math.max(0, readNumber(frame.config, 'bloom', 0.8));
    const pixelSize = Math.max(2, Math.min(24, readNumber(frame.config, 'pixelSize', 8)));
    const colour = readString(frame.config, 'colour', '#ff6a00');
    const showCursor = readBoolean(frame.config, 'cursor', false);
    const lines = prepared.layout.lines.filter((line) => line.length > 0);
    if (lines.length === 0) return;

    const insetX = width * padding;
    const insetY = height * padding;
    const availableWidth = Math.max(1, width - insetX * 2);
    const availableHeight = Math.max(1, height - insetY * 2 - height * gap * (lines.length - 1));
    const rowHeight = availableHeight / lines.length;
    const fontSize = rowHeight * 0.82;
    const weight = 900;
    const stack = '"Big Shoulders Display", Impact, "Arial Narrow", sans-serif';
    const surfaces = getTypewriterFillSurfaces(ctx, width, height, pixelSize);
    const paint = surfaces?.fullCtx ?? ctx;
    const alpha = lineAlpha(prepared);
    paint.save();
    paint.globalAlpha *= alpha;
    paint.fillStyle = '#080706';
    paint.fillRect(0, 0, width, height);

    paint.font = fontSpec(fontSize, weight, stack);
    const tracking = Math.max(0, prepared.layout.trackingPx * (fontSize / Math.max(1, prepared.layout.sizePx)));
    const widths = lines.map((line) => Math.max(1, measureTracked(paint, line, tracking).width));
    const scales = widths.map((lineWidth) => availableWidth / lineWidth);
    const charCounts = lines.map((line) => Array.from(line).length);
    const totalChars = charCounts.reduce((sum, count) => sum + count, 0);
    const typeDuration = Math.max(0.35, prepared.lineDuration * 0.88 / Math.max(0.1, speed));
    const progress = frame.reduceMotion ? 1 : clamp01(prepared.elapsed / typeDuration);
    const typedCount = Math.min(totalChars, Math.floor(progress * totalChars));
    let charsBefore = 0;
    const cursor: { current: { x: number; y: number; h: number } | null } = { current: null };

    lines.forEach((line, index) => {
      const chars = Array.from(line);
      const visibleCount = Math.max(0, Math.min(chars.length, typedCount - charsBefore));
      const visibleText = chars.slice(0, visibleCount).join('');
      const baseline = insetY + rowHeight * (index + 0.5) + fontSize * 0.34;
      const scaleX = scales[index] ?? 1;

      if (visibleText) {
        paint.save();
        paint.translate(insetX, baseline);
        paint.scale(scaleX, 1);
        paint.font = fontSpec(fontSize, weight, stack);
        paint.textAlign = 'left';
        paint.textBaseline = 'alphabetic';
        paint.fillStyle = colour;
        drawTrackedText(paint, visibleText, 0, 0, tracking, 'left', colour);
        paint.restore();
      }

      if (typedCount <= charsBefore + chars.length) {
        paint.font = fontSpec(fontSize, weight, stack);
        const typedWidth = measureTracked(paint, visibleText, tracking).width * scaleX;
        cursor.current = { x: insetX + typedWidth, y: baseline - fontSize * 0.82, h: rowHeight * 0.82 };
      }
      charsBefore += chars.length;
    });

    const activeCursor = cursor.current;
    if (showCursor && activeCursor && (frame.reduceMotion || (frame.time % 0.8) < 0.4)) {
      paint.fillStyle = colour;
      paint.fillRect(Math.min(width - insetX, activeCursor.x), activeCursor.y, Math.max(2, fontSize * 0.075), activeCursor.h);
    }
    paint.restore();

    if (!surfaces) return;
    // Pixelate is a real nearest-neighbour downsample/upsample pass, not a
    // decorative grid drawn over otherwise smooth vector text.
    const { pixels, pixelCtx } = surfaces;
    pixelCtx.clearRect(0, 0, pixels.width, pixels.height);
    pixelCtx.imageSmoothingEnabled = true;
    pixelCtx.drawImage(surfaces.full, 0, 0, pixels.width, pixels.height);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pixels, 0, 0, width, height);
    ctx.restore();

    // Bloom is deliberately applied after pixelation, as in the Swash stack.
    if (bloom > 0.001 && typedCount > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha *= Math.min(0.62, bloom * 0.28);
      ctx.filter = `blur(${Math.max(1, fontSize * (0.045 + bloom * 0.13)).toFixed(1)}px)`;
      ctx.drawImage(pixels, 0, 0, width, height);
      ctx.restore();
    }
  },
};


/* ------------------------------------------------------------- velvet shadow */

const velvet: LyricRenderer = {
  kind: 'lyric',
  id: 'velvet-shadow',
  name: 'Velvet Shadow',
  description:
    'Indigo type lifted by the reference two-layer shadow: an indigo 16 px bloom and a deep black 30 px cast.',
  category: 'Atmospheric',
  controls: [
    { key: 'lift', label: 'Cast distance', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'softness', label: 'Softness', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.55, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'colour', label: 'Velvet colour', type: 'color', default: '#818cf8' },
  ],
  defaultConfig: { lift: 0.6, softness: 0.55, colour: '#818cf8' },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.82, maxLines: 3 });
    if (!prepared.visible) return;
    const { ctx, time } = frame;
    const lift = readNumber(frame.config, 'lift', 0.6);
    const softness = readNumber(frame.config, 'softness', 0.55);
    const colour = String(frame.config.colour ?? '#818cf8');
    const alpha = lineAlpha(prepared);
    const size = prepared.layout.sizePx;

    ctx.save();
    ctx.globalAlpha *= alpha;
    drawAccentHalo(frame, prepared.anchor, frame.width * 0.46, colour, 0.08 + frame.audio.level * 0.06);
    drawStageScrim(frame, 0.12, 0.3);

    // Velvet dust: slow, low-contrast motes that give the space depth.
    for (let i = 0; i < 48; i += 1) {
      const seed = noise(i * 5.7 + 3);
      const x = noise(i * 9.1 + 1) * frame.width;
      const y = (noise(i * 3.3 + 8) * frame.height + time * (4 + seed * 8)) % frame.height;
      const radius = Math.max(0.5, frame.width * (0.0008 + seed * 0.0016));
      ctx.fillStyle = withAlpha(seed > 0.6 ? '#e0e7ff' : colour, 0.12 + seed * 0.22);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    const cake = ctx.createLinearGradient(0, prepared.anchor - prepared.layout.totalHeight / 2, 0, prepared.anchor + prepared.layout.totalHeight / 2);
    cake.addColorStop(0, '#eef2ff');
    cake.addColorStop(0.4, colour);
    cake.addColorStop(1, mixColour(colour, '#3730a3', 0.45));

    // CSS: 0 8px 16px rgba(129,140,248,.4), 0 16px 30px rgba(0,0,0,.8)
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = size * 0.65 * (0.4 + softness);
    ctx.shadowOffsetY = size * 0.45 * lift;
    drawBlock(frame, prepared, { fill: colour });
    ctx.shadowColor = 'rgba(129,140,248,0.4)';
    ctx.shadowBlur = size * 0.35 * (0.4 + softness);
    ctx.shadowOffsetY = size * 0.22 * lift;
    drawBlock(frame, prepared, { fill: colour });
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    drawBlock(frame, prepared, { fill: cake as unknown as string });
    drawBlock(frame, prepared, { fill: withAlpha('#ffffff', 0.24), alpha: 0.6, offsetY: -size * 0.005 });
    ctx.restore();
  },
};


import { insomnyacs, verdia } from './kineticType';
export const SIGNATURE_EFFECTS: LyricRenderer[] = [
  freehand,
  neon,
  titleSequence,
  verdia,
  insomnyacs,
  liquidInk,
  cyberHud,
  crt,
  aurora,
  kineticPop,
  typewriter,
  typewriterFill,
  velvet,
];
