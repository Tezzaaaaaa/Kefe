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
  drawBlock,
  easeOutCubic,
  prepareLine,
  type PreparedLine,
} from '../shared';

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
  category: 'Signature',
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
  category: 'Signature',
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
  category: 'Signature',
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
  category: 'Optical',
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
  category: 'Optical',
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
    drawBlock(frame, prepared, { fill: typography.color });

    // The card is a 200%-wide pseudo-element travelling from left:-100% to
    // left:100% of the text box, ease-in-out, every 2.4 s.
    const progress = (time * (1 / 2.4) * speed) % 1;
    const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
    const span = width * 2;
    const centre = (eased * 2 - 0) * width;
    const height = Math.max(2, size * 0.025);
    const y = prepared.anchor;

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
  category: 'Atmospheric',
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

    ctx.save();
    ctx.globalAlpha *= alpha * (1 - (1 - dim) * amount);
    if (blur > 0.2) {
      try {
        ctx.filter = `blur(${blur.toFixed(2)}px)`;
      } catch {
        // Canvas filter unsupported; opacity still carries the morph.
      }
    }
    drawBlock(frame, prepared, { fill: typography.color });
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
  category: 'Retro',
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
    const { ctx, width, time } = frame;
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
    if (frameOn) {
      ctx.fillStyle = withAlpha(accent, 0.05);
      ctx.fillRect(left, top, right - left, bottom - top);
      ctx.strokeStyle = withAlpha(accent, 0.9);
      ctx.lineWidth = Math.max(1, size * 0.018);
      ctx.strokeRect(left, top, right - left, bottom - top);
    }
    drawBlock(frame, prepared, {
      fill: withAlpha(accent, 0.95),
      glow: { colour: withAlpha(accent, 0.4), blur: size * 0.12 },
      fontStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    });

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
  category: 'Retro',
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
    const { ctx, width } = frame;
    const phosphor = String(frame.config.phosphor ?? '#4ade80');
    const glow = readNumber(frame.config, 'glow', 0.6);
    const scanlines = readNumber(frame.config, 'scanlines', 0.5);
    const alpha = lineAlpha(prepared);
    const size = prepared.layout.sizePx;
    const boxWidth = blockWidth(frame, prepared);
    const left = width / 2 - boxWidth / 2 - size * 0.4;
    const right = width / 2 + boxWidth / 2 + size * 0.4;
    const top = prepared.anchor - prepared.layout.totalHeight / 2 - size * 0.35;
    const bottom = prepared.anchor + prepared.layout.totalHeight / 2 + size * 0.35;

    ctx.save();
    ctx.globalAlpha *= alpha;
    const wash = ctx.createRadialGradient(width / 2, prepared.anchor, 0, width / 2, prepared.anchor, Math.max(1, boxWidth * 0.75));
    wash.addColorStop(0, 'rgba(34,197,94,0.1)');
    wash.addColorStop(1, 'rgba(34,197,94,0)');
    ctx.fillStyle = wash;
    ctx.fillRect(left, top, right - left, bottom - top);

    drawBlock(frame, prepared, {
      fill: phosphor,
      glow: { colour: withAlpha('#22c55e', 0.9 * glow), blur: size * 0.12 + 2 },
      fontStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    });

    // `repeating-linear-gradient(0deg, rgba(0,0,0,.4) 0 1px, transparent 1px 2px)`
    if (scanlines > 0.01) {
      ctx.globalAlpha = alpha * scanlines;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      for (let y = top; y < bottom; y += 2) ctx.fillRect(left, Math.floor(y), right - left, 1);
    }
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
    if (glow > 0.01) {
      ctx.shadowColor = withAlpha(palette[1] ?? '#38bdf8', 0.65 * glow);
      ctx.shadowBlur = size * 0.3 * glow;
    }
    drawBlock(frame, prepared, { fill: gradient as unknown as string });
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
  category: 'Kinetic',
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
    boxes.forEach((box) => {
      const progress = (prepared.elapsed - box.index * stagger) / duration;
      if (progress <= 0) return;
      const clamped = Math.min(1, progress);
      const eased = ease(clamped);
      drawWord(frame, box, prepared, {
        fill: typography.color,
        alpha: eased,
        scale: from + (1 - from) * eased,
      });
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
  category: 'Kinetic',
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
    const { ctx, typography } = frame;
    const charMs = readNumber(frame.config, 'speed', 60);
    const hold = readNumber(frame.config, 'hold', 1.6);
    const showCursor = readBoolean(frame.config, 'cursor', true);
    const alpha = lineAlpha(prepared);
    const size = prepared.layout.sizePx;
    const tracking = prepared.layout.trackingPx;
    const glyphs = Array.from(prepared.layout.lines.join(' '));

    // 60 ms per character, then a hold, then the reference restarts.
    const typeMs = glyphs.length * charMs;
    const cycle = (typeMs + hold * 1000) / 1000;
    const phase = prepared.elapsed % cycle;
    const typed = Math.min(glyphs.length, Math.floor((phase * 1000) / Math.max(1, charMs)));
    const visible = glyphs.slice(0, typed).join('');
    if (!visible) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      if (showCursor) {
        ctx.fillStyle = '#38bdf8';
        if ((frame.time % 0.8) < 0.4) ctx.fillRect(frame.width / 2, prepared.anchor - size * 0.8, size * 0.16, size * 0.92);
      }
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.globalAlpha *= alpha;
    setFont(frame, prepared);
    ctx.font = fontSpec(size, 500, '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace');
    ctx.textBaseline = 'alphabetic';
    const textWidth = measureTracked(ctx, visible, tracking).width;
    const startX = frame.width / 2 - textWidth / 2;
    drawTrackedText(ctx, visible, startX, prepared.anchor, tracking, 'left', typography.color);

    if (showCursor && (frame.time % 0.8) < 0.4) {
      ctx.font = fontSpec(size, 500, '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace');
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('▍', startX + textWidth + size * 0.02, prepared.anchor);
    }
    ctx.restore();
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
    const { ctx } = frame;
    const lift = readNumber(frame.config, 'lift', 0.6);
    const softness = readNumber(frame.config, 'softness', 0.55);
    const colour = String(frame.config.colour ?? '#818cf8');
    const alpha = lineAlpha(prepared);
    const size = prepared.layout.sizePx;

    ctx.save();
    ctx.globalAlpha *= alpha;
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
    drawBlock(frame, prepared, { fill: colour });
    ctx.restore();
  },
};


export const SIGNATURE_EFFECTS: LyricRenderer[] = [
  freehand,
  neon,
  titleSequence,
  chromatic,
  anamorphic,
  liquidInk,
  cyberHud,
  crt,
  aurora,
  kineticPop,
  typewriter,
  velvet,
];
