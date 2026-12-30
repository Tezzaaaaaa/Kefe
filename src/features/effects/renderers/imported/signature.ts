/**
 * Signature group — the twenty-two bespoke lyric treatments from the
 * reference studio, rebuilt on Canvas2D.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { SCRAWL_EFFECT } from './scrawl';
import { BUBBLEGUM_EFFECT } from '../bubblegum';
import { withAlpha } from '@/engine/text';
import {
  clamp,
  drawLine,
  drawUnit,
  dustField,
  easeOutCubic,
  easeOutExpo,
  grain,
  hash,
  lineBaseline,
  lineUnits,
  lineWidth,
  makeEffect,
  scanlines,
  setFont,
  stage,
  vignette,
  wordUnits,
  type Scene,
} from './runtime';

const SURFACE = '"Inter", ui-sans-serif, system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace';
const DISPLAY = '"Space Grotesk", "Inter", ui-sans-serif, sans-serif';

function radial(scene: Scene, stops: Array<[number, string]>, x = 0.5, y = 0.5, radius = 0.7): void {
  const gradient = scene.ctx.createRadialGradient(
    scene.width * x,
    scene.height * y,
    0,
    scene.width * x,
    scene.height * y,
    Math.hypot(scene.width, scene.height) * radius,
  );
  for (const [at, colour] of stops) gradient.addColorStop(at, colour);
  scene.ctx.fillStyle = gradient;
  scene.ctx.fillRect(0, 0, scene.width, scene.height);
}

/* ------------------------------------------------------------------ 3 brat */

const bratEffect: LyricRenderer = makeEffect({
  id: 'brat',
  name: 'Brat',
  category: 'Typography',
  description: 'Brat green with bold lowercase Arial stretched tall, popping in word by word in the project colour.',
  font: '"Arial", "Helvetica Neue", Helvetica, "Liberation Sans", sans-serif',
  weight: 700,
  casing: 'lower',
  size: 0.205,
  maxWidth: 0.88,
  maxLines: 4,
  lineHeight: 1.08,
  tracking: -0.03,
  duration: 4.6,
  draw(scene) {
    const { ctx } = scene;
    // Flat brat green, flat type: the cover has no vignette and no gradient.
    ctx.fillStyle = '#8ace00';
    ctx.fillRect(0, 0, scene.width, scene.height);
    ctx.save();
    ctx.globalAlpha *= 0.03;
    ctx.fillStyle = '#000';
    for (let i = 0; i < 1200; i += 1) ctx.fillRect(hash(i * 5) * scene.width, hash(i * 11) * scene.height, 1, 1);
    ctx.restore();

    const words = wordUnits(scene).filter((word) => word.lineIndex < 4);
    const step = 0.075;
    ctx.save();
    // The cover's tell: Arial stretched a touch taller than it is wide.
    ctx.translate(scene.width / 2, scene.anchor);
    ctx.scale(1, 1.12);
    ctx.translate(-scene.width / 2, -scene.anchor);
    const beatScale = 1 + scene.audio.beat * 0.018;
    for (const word of words) {
      const local = clamp((scene.t - word.index * step) / 0.16);
      if (local <= 0) continue;
      const blur = (1 - local) * scene.sizePx * 0.07;
      drawUnit(
        scene,
        word,
        { alpha: Math.min(1, local * 1.6), blur, scale: (1 + (1 - local) * 0.03) * beatScale },
        () => {
          drawLine(scene, word.text, 0, 0, { fill: scene.color });
        },
      );
    }
    ctx.restore();
    // No vignette — brat stays flat to the edges.
  },
});

/* ---------------------------------------------------------------- 4 scrawl */

/* ------------------------------------------------------------- 5 slam type */

const slamEffect: LyricRenderer = makeEffect({
  id: 'slam-type',
  name: 'Slam Type',
  category: 'LyricFX',
  description: 'Hot-metal condensed words cut in one at a time with a golden sweep and white flash.',
  font: '"Anton", Impact, "Arial Narrow", sans-serif',
  weight: 900,
  casing: 'upper',
  size: 0.34,
  maxWidth: 0.86,
  lineHeight: 0.86,
  duration: 4.8,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    if (!scene.lines.length) return;
    stage(scene, '#0a0d14');
    radial(scene, [[0, '#171c27'], [0.7, '#0a0d14']], 0.5, 0.45, 0.7);

    // The whole line lands as one block: a fast per-line stagger, a single
    // impact flash, then a slow push while the golden sweep crosses every word.
    const push = (1 + 0.14 * easeOutCubic(clamp(t / 1.5))) * (1 + scene.audio.beat * 0.015);
    setFont(scene, scene.sizePx, 900);
    const widths = scene.lines.map((line) => ctx.measureText(line).width);

    ctx.save();
    ctx.translate(width / 2, scene.anchor);
    ctx.scale(push, push);
    ctx.translate(-width / 2, -scene.anchor);
    scene.lines.forEach((line, index) => {
      const local = t - index * 0.09;
      const p = clamp(local / 0.34);
      if (p <= 0) return;
      const textWidth = widths[index]!;
      const baseline = lineBaseline(scene, index);
      const scale = 1 + (1 - easeOutExpo(p)) * 0.24;
      const sweep = ((t / 1.4) % 1) * textWidth;
      ctx.save();
      ctx.translate(width / 2, baseline);
      ctx.scale(scale, scale);
      ctx.translate(-width / 2, -baseline);
      const left = width / 2 - textWidth / 2 - sweep;
      const grad = ctx.createLinearGradient(left, baseline - scene.sizePx, left + textWidth * 2, baseline + scene.sizePx);
      grad.addColorStop(0, '#78350f');
      grad.addColorStop(0.2, '#f59e0b');
      grad.addColorStop(0.4, '#fef3c7');
      grad.addColorStop(0.55, '#fde68a');
      grad.addColorStop(0.75, '#f59e0b');
      grad.addColorStop(1, '#78350f');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = scene.sizePx * 0.2;
      ctx.shadowOffsetY = scene.sizePx * 0.05;
      ctx.fillText(line, width / 2, baseline);
      ctx.restore();
    });
    ctx.restore();

    if (t < 0.16) {
      const flash = 0.9 * (1 - Math.abs(t - 0.08) / 0.08);
      if (flash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = `rgba(255,255,255,${flash})`;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }
    vignette(scene);
  },
});

/* ------------------------------------------------------------ 6 fly through */

const flyEffect: LyricRenderer = makeEffect({
  id: 'fly-through',
  name: 'Fly Through',
  category: 'LyricFX',
  description: 'Perspective transitions that carry each line through the camera plane with motion blur.',
  font: SURFACE,
  weight: 800,
  casing: 'none',
  size: 0.12,
  maxWidth: 0.82,
  lineHeight: 1.1,
  duration: 1.66,
  draw(scene) {
    const { ctx, width } = scene;
    radial(scene, [[0, '#141a26'], [0.75, '#080b11']], 0.5, 0.4, 0.7);
    const HOLD = 0.9;
    const ENTER = 0.38;
    const EXIT = 0.38;
    const enter = clamp(scene.t / ENTER);
    const exit = clamp((scene.t - HOLD) / EXIT);
    const travel = 1 - (1 - exit) ** 3;
    const scale = exit > 0 ? 1 / (1 - 0.75 * travel) : 0.82 + 0.18 * easeOutCubic(enter);
    const alpha = exit > 0 ? Math.min(1, 1 - clamp((exit - 0.6) / 0.4)) : easeOutCubic(enter);
    const blur = exit > 0 ? 0 : 9 * (1 - enter);
    ctx.save();
    ctx.translate(width / 2, scene.anchor);
    ctx.scale(scale, scale);
    ctx.translate(-width / 2, -scene.anchor);
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: '#f5f7fb',
        alpha,
        shadow: { colour: 'rgba(120,160,255,0.18)', blur: scene.sizePx * 0.5 },
      });
    });
    ctx.restore();
    if (blur > 0.15) {
      ctx.save();
      ctx.globalAlpha *= 0.16 * alpha;
      ctx.filter = `blur(${blur.toFixed(1)}px)`;
      scene.lines.forEach((line, index) => {
        drawLine(scene, line, width / 2, scene.anchor + (index - (scene.lines.length - 1) / 2) * scene.lineHeightPx, {
          fill: '#8fb4ff',
        });
      });
      ctx.restore();
    }
    vignette(scene);
  },
});

/* -------------------------------------------------------------- 7 crossfade */

const crossfadeEffect: LyricRenderer = makeEffect({
  id: 'crossfade',
  name: 'Crossfade',
  category: 'LyricFX',
  description: 'Word-by-word dissolve, with the previous line breathing out beneath the new one.',
  font: SURFACE,
  weight: 800,
  casing: 'none',
  size: 0.115,
  maxWidth: 0.82,
  lineHeight: 1.1,
  duration: 4.4,
  draw(scene) {
    const { t } = scene;
    radial(scene, [[0, '#141a26'], [0.75, '#080b11']], 0.5, 0.4, 0.7);
    const words = wordUnits(scene);
    const step = 0.055;
    const loopOut = t > 3.4 ? clamp((t - 3.4) / 0.6) : 0;

    if (scene.frame.line.previousText) {
      drawLine(scene, scene.frame.line.previousText, scene.width / 2, scene.anchor, {
        fill: '#f5f7fb',
        alpha: 0.1 * (1 - loopOut),
        tracking: 0,
      });
    }

    for (const word of words) {
      const local = clamp((t - word.index * step) / 0.5);
      if (local <= 0) continue;
      drawUnit(
        scene,
        word,
        { alpha: local * (1 - loopOut), dy: (1 - easeOutCubic(local)) * scene.sizePx * 0.25, blur: (1 - local) * scene.sizePx * 0.12 },
        () => drawLine(scene, word.text, 0, 0, { fill: '#f5f7fb' }),
      );
    }
    vignette(scene);
  },
});

/* ------------------------------------------------------------ 8 read through */

const readEffect: LyricRenderer = makeEffect({
  id: 'read-through',
  name: 'Read Through',
  category: 'LyricFX',
  description: 'Synchronised horizontal line movement, each line sliding inside a cinematic letterbox.',
  font: SURFACE,
  weight: 800,
  casing: 'none',
  size: 0.115,
  maxWidth: 0.9,
  lineHeight: 1.3,
  duration: 5.4,
  draw(scene) {
    const { ctx, width, height } = scene;
    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, width, height);
    const phase = clamp(scene.t / 5.4);
    const movement = easeOutCubic(phase);
    const units = lineUnits(scene);
    for (const line of units) {
      const overflow = Math.max(0, line.width - width * 0.66);
      const offset = (movement - 0.5) * (overflow + width * 0.19);
      ctx.save();
      ctx.beginPath();
      ctx.rect(width * 0.1, line.y - scene.sizePx, width * 0.8, scene.sizePx * 2);
      ctx.clip();
      drawLine(scene, line.text, width / 2 - offset, line.y, { fill: '#f4f6fa' });
      ctx.restore();
    }
    vignette(scene);
  },
});

/* ------------------------------------------------------------- 9 word settle */

const settleEffect: LyricRenderer = makeEffect({
  id: 'word-settle',
  name: 'Word Settle',
  category: 'LyricFX',
  description: 'Progressive word appearance with a lift, a horizontal squash and a soft settle.',
  font: SURFACE,
  weight: 750,
  casing: 'none',
  size: 0.13,
  maxWidth: 0.82,
  lineHeight: 1.12,
  duration: 5.2,
  draw(scene) {
    radial(scene, [[0, '#101722'], [0.75, '#070b12']], 0.5, 0.5, 0.75);
    const words = wordUnits(scene);
    const perWord = 4.8 / Math.max(1, words.length);
    for (const word of words) {
      const local = (scene.t - word.index * perWord * 0.68) / (perWord * 0.78);
      const progress = clamp(local);
      if (progress <= 0) continue;
      const settled = easeOutCubic(progress);
      const lift = (1 - settled) * scene.sizePx * 0.55;
      const overshoot = Math.sin(progress * Math.PI) * (1 - progress) * scene.sizePx * 0.06;
      drawUnit(
        scene,
        word,
        { alpha: progress, dy: lift - overshoot, scaleX: 0.84 + 0.16 * settled },
        () => drawLine(scene, word.text, 0, 0, { fill: '#f4f6fa' }),
      );
    }
    vignette(scene);
  },
});

/* ------------------------------------------------------------- 10 ember reveal */

const emberEffect: LyricRenderer = makeEffect({
  id: 'ember-reveal',
  name: 'Ember Reveal',
  category: 'LyricFX',
  description: 'A moving blue brush head illuminates the line, leaving a cool glow and floating sparks.',
  font: SURFACE,
  weight: 800,
  casing: 'none',
  size: 0.14,
  maxWidth: 0.82,
  lineHeight: 1.1,
  duration: 3,
  draw(scene) {
    const { ctx, t } = scene;
    radial(scene, [[0, '#0b1220'], [0.8, '#06090f']], 0.5, 0.5, 0.75);
    const progress = easeOutCubic(clamp(t / 2.5));
    const width = Math.max(...scene.lines.map((line) => lineWidth(scene, line)));
    const left = scene.width / 2 - width / 2;
    const head = left + width * progress;

    scene.lines.forEach((line, index) => {
      const y = lineBaseline(scene, index);
      drawLine(scene, line, scene.width / 2, y, { fill: 'rgba(115,135,165,0.2)' });
      ctx.save();
      ctx.beginPath();
      ctx.rect(left - 2, y - scene.sizePx, Math.max(0, head - left + 2), scene.sizePx * 2);
      ctx.clip();
      drawLine(scene, line, scene.width / 2, y, {
        fill: '#f4f6fa',
        shadow: { colour: '#398dff', blur: scene.sizePx * 0.38 },
      });
      ctx.restore();
    });

    const glow = ctx.createRadialGradient(head, scene.anchor, 0, head, scene.anchor, scene.sizePx * 1.1);
    glow.addColorStop(0, 'rgba(170,220,255,0.8)');
    glow.addColorStop(0.22, 'rgba(80,155,255,0.46)');
    glow.addColorStop(0.55, 'rgba(42,115,255,0.14)');
    glow.addColorStop(1, 'rgba(42,115,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(head - scene.sizePx, scene.anchor - scene.sizePx, scene.sizePx * 2, scene.sizePx * 2);

    for (let i = 0; i < 22; i += 1) {
      const age = (t * 0.7 + i * 0.37) % 1;
      const x = head - age * scene.sizePx * (0.5 + hash(i) * 2.8);
      const y = scene.anchor + (hash(i * 3) - 0.5) * scene.sizePx * 1.4 - age * scene.sizePx * 0.8;
      ctx.fillStyle = withAlpha('#a9d4ff', (1 - age) * 0.7);
      ctx.beginPath();
      ctx.arc(x, y, 0.6 + hash(i * 7) * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    vignette(scene);
  },
});

/* ------------------------------------------------------------ 11 spark question */

const sparkEffect: LyricRenderer = makeEffect({
  id: 'spark-question',
  name: 'Spark Question',
  category: 'LyricFX',
  description: 'Sequential phrase reveal that resolves into a constellation of white sparkles.',
  font: SURFACE,
  weight: 800,
  casing: 'none',
  size: 0.13,
  maxWidth: 0.82,
  lineHeight: 1.12,
  duration: 3.8,
  draw(scene) {
    const { ctx, t } = scene;
    radial(scene, [[0, '#101722'], [0.75, '#070b12']], 0.5, 0.5, 0.75);
    const words = wordUnits(scene);
    const perWord = 3 / Math.max(1, words.length);
    for (const word of words) {
      const progress = clamp((t - word.index * perWord * 0.72) / (perWord * 0.82));
      if (progress <= 0) continue;
      drawUnit(
        scene,
        word,
        { alpha: progress, dy: (1 - easeOutCubic(progress)) * scene.sizePx * 0.18 },
        () => drawLine(scene, word.text, 0, 0, { fill: '#f4f6fa' }),
      );
    }
    const start = perWord * Math.max(0, words.length - 1) + 0.45;
    const sparkle = clamp((t - start) / 0.7);
    if (sparkle > 0) {
      for (let i = 0; i < 9; i += 1) {
        const angle = i * 2.399;
        const radius = scene.sizePx * (1.4 + (i % 3) * 0.6);
        const x = scene.width / 2 + Math.cos(angle) * radius;
        const y = scene.anchor + Math.sin(angle) * radius * 0.55;
        const pulse = Math.sin((t - start) * 8 + i) * 0.5 + 0.5;
        const length = scene.sizePx * (0.06 + pulse * 0.08);
        ctx.save();
        ctx.globalAlpha *= sparkle * (0.4 + pulse * 0.6);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = Math.max(1, scene.sizePx * 0.018);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - length, y);
        ctx.lineTo(x + length, y);
        ctx.moveTo(x, y - length);
        ctx.lineTo(x, y + length);
        ctx.stroke();
        ctx.restore();
      }
    }
    vignette(scene);
  },
});



/* ------------------------------------------------------------------ 14 slice */

const sliceEffect: LyricRenderer = makeEffect({
  id: 'slice',
  name: 'Slice',
  category: 'Typography',
  description: 'Precision-cut typography fractured into luminous horizontal planes, then drawn into perfect alignment.',
  font: DISPLAY,
  weight: 800,
  casing: 'upper',
  size: 0.19,
  maxWidth: 0.82,
  lineHeight: 1.04,
  duration: 3.8,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    const settle = clamp(t / 2.15);
    const bands = 13;
    const reveal = easeOutExpo(settle);
    const maxOffset = scene.sizePx * 0.22 * (1 - reveal);

    // Fine spectral edge layers make each cut feel like a physical slice.
    for (let band = 0; band < bands; band += 1) {
      const top = (height / bands) * band;
      const bandHeight = height / bands + 1;
      const seed = hash(band * 19 + 4);
      const pulse = Math.sin(t * 9 - band * 0.72);
      const offset = (seed - 0.5) * maxOffset + pulse * maxOffset * 0.16;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top, width, bandHeight);
      ctx.clip();

      ctx.globalAlpha *= 0.26 * (1 - reveal * 0.35);
      scene.lines.forEach((line, index) => {
        drawLine(scene, line, width / 2 + offset - scene.sizePx * 0.035, lineBaseline(scene, index), {
          fill: '#62e7f5',
        });
      });
      ctx.globalAlpha = 1;
      scene.lines.forEach((line, index) => {
        drawLine(scene, line, width / 2 + offset, lineBaseline(scene, index), {
          fill: '#f4f7fb',
          shadow: { colour: 'rgba(160,205,255,0.26)', blur: scene.sizePx * 0.13 },
        });
      });

      // A restrained hot edge appears only while the slices are settling.
      if (settle < 0.9 && band % 3 === 0) {
        ctx.globalAlpha *= (1 - reveal) * 0.48;
        scene.lines.forEach((line, index) => {
          drawLine(scene, line, width / 2 + offset + scene.sizePx * 0.035, lineBaseline(scene, index), {
            fill: '#ff668c',
          });
        });
      }
      ctx.restore();
    }

    // A narrow scanning cut travels through the lettering, not across the canvas.
    const scanY = scene.anchor - scene.sizePx * 1.05 + ((t * 0.72) % 1) * scene.sizePx * 2.1;
    const scan = ctx.createLinearGradient(0, scanY - 2, 0, scanY + 2);
    scan.addColorStop(0, 'rgba(255,255,255,0)');
    scan.addColorStop(0.5, 'rgba(210,245,255,0.55)');
    scan.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = scan;
    ctx.fillRect(width * 0.08, scanY - 2, width * 0.84, 4);
    ctx.restore();
  },
});
/* ------------------------------------------------------------------ 15 swash */

const swashEffect: LyricRenderer = makeEffect({
  id: 'swash',
  name: 'Swash',
  category: 'Handwriting & Ink',
  description: 'Luxury editorial serif in warm ink with growing gold hairline rules.',
  font: '"Bodoni Moda", "Didot", "Playfair Display", Georgia, serif',
  weight: 500,
  casing: 'upper',
  size: 0.095,
  maxWidth: 0.72,
  lineHeight: 1.32,
  tracking: 0.16,
  color: '#231a16',
  duration: 4,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    const paper = ctx.createLinearGradient(0, 0, 0, height);
    paper.addColorStop(0, '#f4eee2');
    paper.addColorStop(1, '#e0d6c2');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.globalAlpha = 0.06;
    for (let i = 0; i < 2200; i += 1) {
      ctx.fillStyle = '#5a4228';
      ctx.fillRect(hash(i * 5) * width, hash(i * 11) * height, 1, 1);
    }
    ctx.restore();

    const words = wordUnits(scene);
    words.forEach((word) => {
      const local = clamp((t - word.index * 0.16) / 0.8);
      if (local <= 0) return;
      drawUnit(
        scene,
        word,
        { alpha: local, dy: (1 - easeOutCubic(local)) * scene.sizePx * 0.32, blur: (1 - local) * scene.sizePx * 0.14 },
        () => drawLine(scene, word.text, 0, 0, { fill: '#231a16', tracking: scene.trackingPx }),
      );
    });

    const ruleProgress = easeOutCubic(clamp((t - 0.4) / 1.1));
    const ruleWidth = width * 0.26 * ruleProgress;
    const top = scene.anchor - scene.sizePx * (scene.lines.length * 0.8 + 0.5);
    const bottom = scene.anchor + scene.sizePx * (scene.lines.length * 0.8 + 0.5);
    [top, bottom].forEach((y) => {
      const grad = ctx.createLinearGradient(width / 2 - ruleWidth, 0, width / 2 + ruleWidth, 0);
      grad.addColorStop(0, 'rgba(138,111,63,0)');
      grad.addColorStop(0.5, 'rgba(138,111,63,0.9)');
      grad.addColorStop(1, 'rgba(138,111,63,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(width / 2 - ruleWidth, y);
      ctx.lineTo(width / 2 + ruleWidth, y);
      ctx.stroke();
    });
    ctx.fillStyle = 'rgba(138,111,63,0.9)';
    ctx.beginPath();
    ctx.moveTo(width / 2, top - 5);
    ctx.lineTo(width / 2 + 4, top);
    ctx.lineTo(width / 2, top + 5);
    ctx.lineTo(width / 2 - 4, top);
    ctx.closePath();
    ctx.fill();

    setFont(scene, Math.max(7, scene.sizePx * 0.4), 500, MONO);
    ctx.fillStyle = 'rgba(35,26,22,0.55)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('SIGNATURE  ·  No. 01', width / 2, bottom + scene.sizePx * 0.35);
    vignette(scene);
  },
});



/* ------------------------------------------------------------------ 17 brush */

const brushEffect: LyricRenderer = makeEffect({
  id: 'brush',
  name: 'Brush',
  category: 'Handwriting & Ink',
  description: 'Calligraphic script brushed onto deep green with an ink sheen and a tapered gold swash.',
  font: '"Great Vibes", "Snell Roundhand", cursive',
  weight: 400,
  casing: 'none',
  size: 0.23,
  maxWidth: 0.78,
  lineHeight: 1.12,
  duration: 4.6,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    radial(scene, [[0, '#1e6350'], [0.7, '#0c2f26'], [1, '#08211b']], 0.5, 0.42, 0.85);
    // Lamp warmth falling from the top right.
    const lamp = ctx.createRadialGradient(width * 0.86, height * 0.04, 0, width * 0.86, height * 0.04, width * 0.7);
    lamp.addColorStop(0, 'rgba(240,220,160,0.12)');
    lamp.addColorStop(1, 'rgba(240,220,160,0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, width, height);

    const words = wordUnits(scene);
    words.forEach((word) => {
      const local = clamp((t - word.index * 0.32) / 0.85);
      if (local <= 0) return;
      const reveal = easeOutCubic(local);
      const x0 = word.x - word.width / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0 - scene.sizePx * 0.14, word.y - scene.sizePx, (word.width + scene.sizePx * 0.28) * reveal, scene.sizePx * 2);
      ctx.clip();
      // The word drifts into place as the brush uncovers it.
      ctx.translate((1 - reveal) * -scene.sizePx * 0.05, 0);
      const grad = ctx.createLinearGradient(0, word.y - scene.sizePx * 0.7, 0, word.y + scene.sizePx * 0.5);
      grad.addColorStop(0, '#fdf3d8');
      grad.addColorStop(0.55, '#f1e4c3');
      grad.addColorStop(1, '#d9bf88');
      drawLine(scene, word.text, word.x, word.y, {
        fill: grad as unknown as string,
        shadow: { colour: 'rgba(0,0,0,0.5)', blur: scene.sizePx * 0.07, y: scene.sizePx * 0.035 },
      });
      // One ink sheen passes over the word once it is fully revealed —
      // painted onto the glyphs themselves, never across the background.
      const sheen = clamp((t - word.index * 0.32 - 0.55) / 0.55);
      if (sheen > 0 && sheen < 1) {
        const bandX = x0 - scene.sizePx * 0.3 + (word.width + scene.sizePx * 0.6) * sheen;
        const bandW = scene.sizePx * 0.45;
        const shine = ctx.createLinearGradient(bandX - bandW, 0, bandX + bandW, 0);
        shine.addColorStop(0, 'rgba(255,255,255,0)');
        shine.addColorStop(0.5, 'rgba(255,255,255,0.55)');
        shine.addColorStop(1, 'rgba(255,255,255,0)');
        drawLine(scene, word.text, word.x, word.y, {
          fill: shine as unknown as string,
          alpha: 0.85,
        });
      }
      ctx.restore();
    });

    // A tapered calligraphic swash draws itself under the line.
    const flourish = easeOutCubic(clamp((t - 1.15) / 1.3));
    if (flourish > 0.01) {
      const lastY = lineBaseline(scene, scene.lines.length - 1) + scene.sizePx * 0.95;
      const x0 = width * 0.18;
      const span = width * 0.64;
      const grad = ctx.createLinearGradient(x0, 0, x0 + span, 0);
      grad.addColorStop(0, '#e9cd8a');
      grad.addColorStop(1, '#c9a45c');
      ctx.fillStyle = grad;
      ctx.beginPath();
      const steps = 22;
      for (let i = 0; i <= steps; i += 1) {
        const u = (i / steps) * flourish;
        const px = x0 + span * u;
        const py = lastY + Math.sin(u * Math.PI) * scene.sizePx * 0.12;
        const hw = scene.sizePx * (0.045 * (1 - u) ** 1.1 + 0.008);
        if (i === 0) ctx.moveTo(px, py - hw);
        else ctx.lineTo(px, py - hw);
      }
      for (let i = steps; i >= 0; i -= 1) {
        const u = (i / steps) * flourish;
        const px = x0 + span * u;
        const py = lastY + Math.sin(u * Math.PI) * scene.sizePx * 0.12;
        const hw = scene.sizePx * (0.045 * (1 - u) ** 1.1 + 0.008);
        ctx.lineTo(px, py + hw);
      }
      ctx.closePath();
      ctx.fill();
    }
    grain(scene, 700, 0.045);
    vignette(scene);
  },
});

/* ------------------------------------------------------------------ 18 spin */

const spinEffect: LyricRenderer = makeEffect({
  id: 'spin',
  name: 'Spin',
  category: 'LyricFX',
  description: '3D extruded lettering that spins into place, trailing a silver depth stack and sparkles.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.2,
  maxWidth: 0.8,
  lineHeight: 1.02,
  duration: 3.6,
  draw(scene) {
    const { ctx, width, t } = scene;
    radial(scene, [[0, '#10141f'], [0.75, '#05070c']], 0.5, 0.45, 0.8);
    const progress = easeOutExpo(clamp(t / 2.2));
    const angle = (1 - progress) * -1.2;
    const scaleX = 0.15 + 0.85 * progress;

    ctx.save();
    ctx.translate(width / 2, scene.anchor);
    ctx.rotate(angle * 0.12);
    ctx.scale(scaleX, 1);
    ctx.translate(-width / 2, -scene.anchor);
    const depth = 14;
    for (let layer = depth; layer >= 1; layer -= 1) {
      const offset = layer * scene.sizePx * 0.017 * (0.3 + 0.7 * progress);
      const shade = Math.round(90 + (layer / depth) * 80);
      scene.lines.forEach((line, index) => {
        drawLine(scene, line, width / 2 + offset, lineBaseline(scene, index) + offset, {
          fill: `rgb(${shade},${shade + 6},${shade + 12})`,
          alpha: 0.9 - layer * 0.03,
        });
      });
    }
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: '#f5f7fb',
        shadow: { colour: 'rgba(150,180,255,0.25)', blur: scene.sizePx * 0.25 },
      });
    });
    ctx.restore();

    for (let i = 0; i < 18; i += 1) {
      const angle2 = i * 2.399 + t * 0.4;
      const radius = scene.sizePx * (1.8 + hash(i) * 2.2);
      const x = width / 2 + Math.cos(angle2) * radius;
      const y = scene.anchor + Math.sin(angle2) * radius * 0.55;
      const pulse = 0.4 + 0.6 * Math.sin(t * 3 + i);
      ctx.fillStyle = `rgba(255,255,255,${0.25 + pulse * 0.6})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + pulse * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    vignette(scene);
  },
});



/* --------------------------------------------------------------- 20 dust off */

/** Single-entry cache of glyph sample points for the dust formation. */
let dustCache: { key: string; points: Array<{ x: number; y: number }> } | null = null;

/**
 * Sample the laid-out line from an offscreen render so the grains converge
 * onto the real letterforms. Returns null where readback is unavailable
 * (jsdom tests), in which case the box fallback keeps the effect honest.
 */
function sampleGlyphPoints(scene: Scene): Array<{ x: number; y: number }> | null {
  try {
    if (typeof document === 'undefined') return null;
    const off = document.createElement('canvas');
    off.width = scene.width;
    off.height = scene.height;
    const octx = off.getContext('2d');
    if (!octx) return null;
    setFont(scene);
    octx.font = scene.ctx.font;
    octx.textAlign = 'center';
    octx.textBaseline = 'alphabetic';
    octx.fillStyle = '#fff';
    scene.lines.forEach((line, index) => octx.fillText(line, scene.width / 2, lineBaseline(scene, index)));
    const data = octx.getImageData(0, 0, scene.width, scene.height).data;
    const found: Array<{ x: number; y: number }> = [];
    const stride = 3;
    for (let y = 0; y < scene.height; y += stride) {
      for (let x = 0; x < scene.width; x += stride) {
        if (data[(y * scene.width + x) * 4 + 3]! > 120) found.push({ x, y });
      }
    }
    if (!found.length) return null;
    const keep = Math.max(1, Math.ceil(found.length / 700));
    return found.filter((_, index) => index % keep === 0);
  } catch {
    return null;
  }
}

function boxFallbackPoints(scene: Scene): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  for (const unit of lineUnits(scene)) {
    const cols = Math.max(6, Math.round(unit.width / Math.max(4, scene.sizePx * 0.14)));
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        points.push({
          x: unit.x - unit.width / 2 + ((col + 0.5) / cols) * unit.width,
          y: unit.y - scene.sizePx * 0.45 + ((row + 0.5) / 3) * scene.sizePx * 0.8,
        });
      }
    }
  }
  return points;
}

const dustEffect: LyricRenderer = makeEffect({
  id: 'dust-off',
  name: 'Dust Off',
  category: 'Handwriting & Ink',
  description: 'Wind-swept dust converging onto the real letterforms, solidifying into the line, then blowing away.',
  font: '"Big Shoulders Display", "Anton", Impact, sans-serif',
  weight: 800,
  casing: 'upper',
  size: 0.28,
  maxWidth: 0.8,
  duration: 4.4,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    radial(scene, [[0, '#1d1812'], [0.75, '#080706']], 0.5, 0.5, 0.85);
    const calm = scene.reduced ? 0.35 : 1;
    const solidify = clamp((t - 1.35) / 0.8);
    const leave = t > 3.2 ? clamp((t - 3.2) / 1.2) : 0;
    const textAlpha = easeOutCubic(solidify) * (1 - leave);

    // Dust converges onto the real glyph shapes: the laid-out line is sampled
    // once per layout, then every grain flies into its pixel.
    const key = `${scene.lines.join('\n')}@${width}x${height}@${scene.sizePx.toFixed(2)}@${scene.stack}`;
    let targets = dustCache && dustCache.key === key ? dustCache.points : null;
    if (!targets) {
      targets = sampleGlyphPoints(scene) ?? boxFallbackPoints(scene);
      dustCache = { key, points: targets };
    }

    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i]!;
      const seed = hash(i * 7 + 1);
      const delay = hash(i * 13) * 0.6;
      const arrive = easeOutCubic(clamp((t - delay) / 1.05));
      const drift = (1 - arrive) * calm;
      const angle = hash(i * 11) * Math.PI * 2;
      const radius = scene.sizePx * (2.5 + hash(i * 23) * 6) * drift ** 1.3;
      const swirl = (t * (0.5 + hash(i * 31) * 0.7) + i) * calm;
      const burst = leave * scene.sizePx * (2 + hash(i * 41) * 3);
      const x =
        target.x +
        Math.cos(angle + swirl * 0.35) * radius +
        Math.sin(t * 0.8 + i) * scene.sizePx * 0.05 * drift +
        leave * (hash(i * 53) - 0.5) * scene.sizePx * 6;
      const y = target.y + Math.sin(angle + swirl * 0.35) * radius * 0.8 + burst;
      const size = 0.6 + seed * 2;
      const a = (0.3 + seed * 0.65) * (1 - leave) * (1 - solidify * 0.88);
      if (a <= 0.01) continue;
      ctx.fillStyle = withAlpha(seed > 0.75 ? '#ffe9c4' : '#d8c49a', a);
      ctx.fillRect(x, y, size, size);
    }

    if (textAlpha > 0.004) {
      const grad = ctx.createLinearGradient(0, scene.anchor - scene.sizePx, 0, scene.anchor + scene.sizePx);
      grad.addColorStop(0, '#f6e7c2');
      grad.addColorStop(1, '#cbb183');
      scene.lines.forEach((line, index) => {
        drawLine(scene, line, width / 2, lineBaseline(scene, index), {
          fill: grad as unknown as string,
          alpha: textAlpha,
          shadow: { colour: 'rgba(255,220,160,0.35)', blur: scene.sizePx * 0.18 },
        });
      });
    }
    dustField(scene, 70, '#d6c09a', 0.3, scene.reduced ? 2 : 9);
    vignette(scene);
  },
});

export const SIGNATURE_BASE_EFFECTS: LyricRenderer[] = [
  bratEffect,
  SCRAWL_EFFECT,
  slamEffect,
  flyEffect,
  crossfadeEffect,
  readEffect,
  settleEffect,
  emberEffect,
  sparkEffect,
  BUBBLEGUM_EFFECT,
  sliceEffect,
  swashEffect,
  brushEffect,
  spinEffect,
  dustEffect,
];
