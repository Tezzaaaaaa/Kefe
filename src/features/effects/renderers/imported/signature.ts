/**
 * Signature group — the twenty-two bespoke lyric treatments from the
 * reference studio, rebuilt on Canvas2D.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { SCRAWL_EFFECT } from './scrawl';
import { withAlpha } from '@/engine/text';
import {
  charUnits,
  clamp,
  drawLine,
  drawUnit,
  dustField,
  easeOutBack,
  easeOutCubic,
  easeOutExpo,
  grain,
  hash,
  lineBaseline,
  lineUnits,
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
  category: 'Typography',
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
  category: 'Typography',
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
  category: 'Typography',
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
  category: 'Neon & Light',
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
  category: 'Typography',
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

/* -------------------------------------------------------------- 12 bubblegum */

const PASTEL = ['#ff8fbd', '#ffc875', '#80e5d0', '#9dbdff', '#c5a0ff'];

const bubblegumEffect: LyricRenderer = makeEffect({
  id: 'bubblegum',
  name: 'Bubblegum',
  category: 'Typography',
  description: 'Polished candy-enamel lettering with rounded dimensional faces, pearlescent highlights and a restrained pastel glow.',
  font: '"Fredoka", "Baloo 2", "Arial Rounded MT Bold", sans-serif',
  weight: 700,
  casing: 'none',
  size: 0.19,
  maxWidth: 0.84,
  lineHeight: 1.1,
  duration: 5,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    radial(scene, [[0, '#30152c'], [0.56, '#170b1b'], [1, '#08070e']], 0.5, 0.46, 0.82);

    const halo = ctx.createRadialGradient(width * 0.5, scene.anchor, 0, width * 0.5, scene.anchor, width * 0.48);
    halo.addColorStop(0, 'rgba(255,151,205,0.16)');
    halo.addColorStop(0.52, 'rgba(174,126,255,0.055)');
    halo.addColorStop(1, 'rgba(174,126,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);

    // A few large, softly defocused pearls give the type depth without clutter.
    for (let i = 0; i < 12; i += 1) {
      const seed = hash(i * 23 + 7);
      const radius = width * (0.009 + seed * 0.018);
      const x = width * (0.08 + hash(i * 31) * 0.84);
      const y = (((hash(i * 47) * (height + radius * 3) - t * (8 + seed * 12)) % (height + radius * 3)) + height + radius * 3) % (height + radius * 3) - radius;
      ctx.save();
      ctx.globalAlpha *= 0.16 + seed * 0.12;
      ctx.filter = `blur(${Math.max(1, radius * 0.12).toFixed(1)}px)`;
      const pearl = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.35, 0, x, y, radius);
      pearl.addColorStop(0, 'rgba(255,255,255,0.9)');
      pearl.addColorStop(0.3, withAlpha(PASTEL[i % PASTEL.length]!, 0.72));
      pearl.addColorStop(1, withAlpha(PASTEL[i % PASTEL.length]!, 0));
      ctx.fillStyle = pearl;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const word of wordUnits(scene)) {
      const local = clamp((t - word.index * 0.085) / 0.48);
      if (local <= 0) continue;
      const settle = easeOutBack(local, 1.35);
      const colour = PASTEL[word.index % PASTEL.length]!;
      drawUnit(scene, word, {
        alpha: Math.min(1, local * 1.8),
        scale: 0.72 + settle * 0.28,
        scaleY: 0.92 + settle * 0.08,
        rotate: (hash(word.index * 13) - 0.5) * 0.045 * (1 - easeOutCubic(local)),
      }, () => {
        // Deep coloured sidewall, with a tight bevel rather than a stack of flat offsets.
        for (let layer = 9; layer >= 1; layer -= 1) {
          drawLine(scene, word.text, layer * scene.sizePx * 0.014, layer * scene.sizePx * 0.022, {
            fill: mixColour('#28102a', colour, 0.18 + (9 - layer) * 0.045),
          });
        }
        const face = ctx.createLinearGradient(0, -scene.sizePx * 0.62, 0, scene.sizePx * 0.48);
        face.addColorStop(0, '#fffaff');
        face.addColorStop(0.16, mixColour(colour, '#ffffff', 0.76));
        face.addColorStop(0.48, mixColour(colour, '#ffffff', 0.2));
        face.addColorStop(0.82, colour);
        face.addColorStop(1, mixColour(colour, '#421b45', 0.3));
        drawLine(scene, word.text, 0, 0, {
          fill: face as unknown as string,
          stroke: '#35152f',
          lineWidth: scene.sizePx * 0.035,
          shadow: { colour: 'rgba(0,0,0,0.52)', blur: scene.sizePx * 0.18, y: scene.sizePx * 0.075 },
        });
        // A narrow specular crescent follows the upper contours of the glyphs.
        drawLine(scene, word.text, -scene.sizePx * 0.006, -scene.sizePx * 0.018, {
          fill: 'rgba(255,255,255,0.32)',
          alpha: 0.72,
        });
      });
      const landed = t - (word.index * 0.085 + 0.48);
      if (landed > 0 && landed < 0.32) {
        const sparkle = Math.sin((landed / 0.32) * Math.PI);
        const x = word.x + word.width * 0.42;
        const y = word.y - scene.sizePx * 0.58;
        ctx.save();
        ctx.globalAlpha *= sparkle * 0.55;
        ctx.strokeStyle = '#fff8ff';
        ctx.lineWidth = Math.max(1, scene.sizePx * 0.012);
        ctx.beginPath();
        ctx.moveTo(x - scene.sizePx * 0.07, y);
        ctx.lineTo(x + scene.sizePx * 0.07, y);
        ctx.moveTo(x, y - scene.sizePx * 0.07);
        ctx.lineTo(x, y + scene.sizePx * 0.07);
        ctx.stroke();
        ctx.restore();
      }
    }
    vignette(scene);
  },
});

/* ------------------------------------------------------------------ 13 stamp */

const stampEffect: LyricRenderer = makeEffect({
  id: 'stamp',
  name: 'Stamp',
  category: 'Typography',
  description: 'A confident rubber stamp pressing in: oversized and blurred on arrival, a crisp double rule, chipped ink and one contact ring.',
  font: '"Anton", Impact, "Arial Narrow", sans-serif',
  weight: 400,
  casing: 'upper',
  size: 0.2,
  maxWidth: 0.78,
  lineHeight: 1.02,
  duration: 3.4,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    ctx.fillStyle = '#4a63ea';
    ctx.fillRect(0, 0, width, height);

    // Paper tooth.
    ctx.save();
    for (let i = 0; i < 2600; i += 1) {
      ctx.fillStyle = `rgba(255,255,255,${0.02 + hash(i * 3) * 0.05})`;
      ctx.fillRect(hash(i * 7) * width, hash(i * 13) * height, 1, 1);
    }
    ctx.restore();

    // The press, keyed like a real stamp: arrive oversized and blurred,
    // overshoot on contact, then settle at a confident tilt.
    let scale: number;
    let rot: number;
    let alpha: number;
    let blur: number;
    if (t < 0.14) {
      const p = easeOutExpo(t / 0.14);
      scale = 2.3 - 1.3 * p;
      rot = (-7 + 3 * p) * (Math.PI / 180);
      alpha = clamp(t / 0.07);
      blur = (1 - p) * 4;
    } else if (t < 0.21) {
      scale = 1 - 0.04 * ((t - 0.14) / 0.07);
      rot = (-4 * Math.PI) / 180;
      alpha = 1;
      blur = 0;
    } else if (t < 0.28) {
      scale = 0.96 + 0.08 * ((t - 0.21) / 0.07);
      rot = (-4 * Math.PI) / 180;
      alpha = 1;
      blur = 0;
    } else {
      scale = 1.04 - 0.04 * clamp((t - 0.28) / 0.07);
      rot = (-4 * Math.PI) / 180;
      alpha = 1;
      blur = 0;
    }
    const fade = t > 2.7 ? clamp((3.4 - t) / 0.7) : 1;
    if (alpha * fade <= 0.001) return;

    // Contact shake — a function of time only, so scrubbing replays it.
    const shake = t >= 0.14 && t < 0.2 ? (hash(Math.floor(t * 60) * 17) - 0.5) * width * 0.008 : 0;

    ctx.save();
    ctx.translate(width / 2 + shake, scene.anchor);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.translate(-width / 2, -scene.anchor);
    ctx.globalAlpha *= alpha * fade;
    if (blur > 0.05) ctx.filter = `blur(${blur.toFixed(2)}px)`;

    // Stamp frame: a confident double rule sized to the line block.
    setFont(scene, scene.sizePx, scene.weight);
    const textW = Math.max(...scene.lines.map((line) => ctx.measureText(line).width + scene.trackingPx * line.length));
    const boxW = Math.min(width * 0.86, textW + scene.sizePx * 1.1);
    const blockH = (scene.lines.length - 1) * scene.lineHeightPx + scene.sizePx;
    const boxH = Math.max(scene.sizePx * 2.4, blockH + scene.sizePx * 1.7);
    const x = width / 2 - boxW / 2;
    const y = scene.anchor - boxH / 2;
    ctx.strokeStyle = scene.color;
    ctx.lineWidth = Math.max(3, scene.sizePx * 0.075);
    roundRect(ctx, x, y, boxW, boxH, scene.sizePx * 0.18);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.5, scene.sizePx * 0.03);
    roundRect(ctx, x + scene.sizePx * 0.12, y + scene.sizePx * 0.12, boxW - scene.sizePx * 0.24, boxH - scene.sizePx * 0.24, scene.sizePx * 0.12);
    ctx.stroke();

    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: scene.color,
        shadow: { colour: 'rgba(10,20,60,0.45)', blur: scene.sizePx * 0.04, y: scene.sizePx * 0.025 },
      });
    });

    setFont(scene, Math.max(8, scene.sizePx * 0.17), 700, MONO);
    ctx.fillStyle = scene.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha *= 0.8;
    ctx.fillText('KEFE · PRESSED · APPROVED', width / 2, y + boxH - scene.sizePx * 0.28);
    ctx.globalAlpha /= 0.8;

    // Chipped ink: plate-coloured speckles sit invisibly on the plate and
    // eat into the letters and rules, the way a worn stamp presses.
    ctx.save();
    const speck = Math.floor(boxW * boxH * 0.01);
    for (let i = 0; i < speck; i += 1) {
      const sx = x + hash(i * 5 + 2) * boxW;
      const sy = y + hash(i * 9 + 4) * boxH;
      ctx.fillStyle = `rgba(74,99,234,${0.35 + hash(i) * 0.6})`;
      ctx.fillRect(sx, sy, 1 + hash(i * 3) * 1.8, 1 + hash(i * 7) * 1.6);
    }
    ctx.restore();
    ctx.restore();

    // Contact ring: one quick breath of the frame at the moment of press.
    const ringAge = t - 0.14;
    if (ringAge > 0 && ringAge < 0.35) {
      const rp = ringAge / 0.35;
      ctx.save();
      ctx.globalAlpha = (1 - rp) * 0.5;
      ctx.strokeStyle = scene.color;
      ctx.lineWidth = Math.max(2, scene.sizePx * 0.05) * (1 - rp * 0.6);
      const grow = 1 + rp * 0.3;
      const rw = boxW * grow;
      const rh = boxH * grow;
      roundRect(ctx, width / 2 - rw / 2, scene.anchor - rh / 2, rw, rh, scene.sizePx * 0.2);
      ctx.stroke();
      ctx.restore();
    }
    vignette(scene);
  },
});

/* ------------------------------------------------------------------ 14 slice */

const sliceEffect: LyricRenderer = makeEffect({
  id: 'slice',
  name: 'Slice',
  category: 'Typography',
  description: 'Slot-machine glitch lettering cut into horizontal bands that jitter before locking.',
  font: MONO,
  weight: 800,
  casing: 'upper',
  size: 0.18,
  maxWidth: 0.78,
  lineHeight: 1.08,
  duration: 3.6,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    stage(scene, '#000');
    const bands = 10;
    const lock = clamp(t / 2.4);
    ctx.save();
    for (let band = 0; band < bands; band += 1) {
      const top = (height / bands) * band;
      const jitter = (1 - lock) * (hash(band * 9 + Math.floor(t * 18)) - 0.5) * scene.sizePx * 0.5;
      const glitch = Math.sin(t * 16 + band) > 0.82 && lock < 0.8;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top, width, height / bands);
      ctx.clip();
      ctx.translate(glitch ? jitter * 2.2 : jitter, 0);
      scene.lines.forEach((line, index) => {
        drawLine(scene, line, width / 2, lineBaseline(scene, index), {
          fill: glitch ? (band % 2 ? '#ff004c' : '#00fff0') : '#f5f5f5',
          alpha: 1 - Math.abs(0.5 - lock) * 0.2,
        });
      });
      ctx.restore();
    }
    ctx.restore();
    scanlines(scene, 3, 0.16);
    vignette(scene);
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

/* ------------------------------------------------------------------ 16 round */

const roundEffect: LyricRenderer = makeEffect({
  id: 'round',
  name: 'Round',
  category: 'Typography',
  description: 'Sculpted rounded display type in satin coral resin, with precise bevel lighting and a deep dimensional shadow.',
  font: '"Fredoka", "Baloo 2", "Arial Rounded MT Bold", sans-serif',
  weight: 700,
  casing: 'none',
  size: 0.19,
  maxWidth: 0.84,
  lineHeight: 1.08,
  duration: 4.4,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    radial(scene, [[0, '#25233a'], [0.62, '#121321'], [1, '#080910']], 0.5, 0.44, 0.86);

    const keyLight = ctx.createRadialGradient(width * 0.28, height * 0.12, 0, width * 0.28, height * 0.12, width * 0.72);
    keyLight.addColorStop(0, 'rgba(255,195,174,0.18)');
    keyLight.addColorStop(0.55, 'rgba(255,125,104,0.045)');
    keyLight.addColorStop(1, 'rgba(255,125,104,0)');
    ctx.fillStyle = keyLight;
    ctx.fillRect(0, 0, width, height);

    // Subtle architectural rings create a clean studio-like sense of scale.
    ctx.save();
    ctx.globalAlpha *= 0.12;
    ctx.strokeStyle = '#f6a28e';
    ctx.lineWidth = Math.max(1, width * 0.0012);
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(width * 0.5, scene.anchor, width * (0.22 + i * 0.105), scene.sizePx * (1.05 + i * 0.34), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    const words = wordUnits(scene);
    for (const word of words) {
      const local = clamp((t - word.index * 0.12) / 0.62);
      if (local <= 0) continue;
      const settle = easeOutBack(local, 1.22);
      drawUnit(scene, word, {
        alpha: Math.min(1, local * 1.7),
        scale: 0.78 + settle * 0.22,
        scaleY: 0.9 + settle * 0.1,
        rotate: (hash(word.index * 19) - 0.5) * 0.025 * (1 - easeOutCubic(local)),
      }, () => {
        // Extrusion is a single continuous dark-to-warm sidewall.
        for (let layer = 14; layer >= 1; layer -= 1) {
          drawLine(scene, word.text, layer * scene.sizePx * 0.012, layer * scene.sizePx * 0.026, {
            fill: mixColour('#25121b', '#9d3e36', (14 - layer) / 16),
          });
        }
        const face = ctx.createLinearGradient(0, -scene.sizePx * 0.62, 0, scene.sizePx * 0.54);
        face.addColorStop(0, '#fff0e8');
        face.addColorStop(0.18, '#ffc5b2');
        face.addColorStop(0.52, '#f18470');
        face.addColorStop(0.84, '#d9564f');
        face.addColorStop(1, '#8f3540');
        drawLine(scene, word.text, 0, 0, {
          fill: face as unknown as string,
          stroke: '#421e28',
          lineWidth: scene.sizePx * 0.045,
          shadow: { colour: 'rgba(0,0,0,0.62)', blur: scene.sizePx * 0.22, y: scene.sizePx * 0.09 },
        });
        // Small top-left rim light gives the rounded face a soft resin finish.
        drawLine(scene, word.text, -scene.sizePx * 0.008, -scene.sizePx * 0.02, {
          fill: 'rgba(255,255,255,0.25)',
          alpha: 0.66,
        });
      });
    }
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
  category: 'Typography',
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

/* ------------------------------------------------------------------- 19 ink */

const inkEffect: LyricRenderer = makeEffect({
  id: 'ink',
  name: 'Ink',
  category: 'Handwriting & Ink',
  description: 'Calligraphic write-on in dark teal ink on vermilion, with splatter drops and a final flourish.',
  font: '"Mr Dafoe", "Great Vibes", "Snell Roundhand", cursive',
  weight: 400,
  casing: 'none',
  size: 0.25,
  maxWidth: 0.78,
  lineHeight: 1.05,
  duration: 4.4,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    ctx.fillStyle = '#ff3334';
    ctx.fillRect(0, 0, width, height);
    const progress = easeOutCubic(clamp(t / 1.8));
    const totalWidth = Math.max(...scene.lines.map((line) => lineWidth(scene, line)));
    const left = width / 2 - totalWidth / 2;

    scene.lines.forEach((line, index) => {
      const y = lineBaseline(scene, index);
      ctx.save();
      ctx.beginPath();
      ctx.rect(left - 20, y - scene.sizePx, Math.max(0, totalWidth * progress + 20), scene.sizePx * 2);
      ctx.clip();
      drawLine(scene, line, width / 2, y, {
        fill: '#081a1a',
        shadow: { colour: 'rgba(0,20,18,0.45)', blur: scene.sizePx * 0.04, y: scene.sizePx * 0.02 },
      });
      ctx.restore();
    });

    // Ink droplets.
    for (let i = 0; i < 26; i += 1) {
      const tau = t - hash(i * 3) * 1.6;
      if (tau < 0 || tau > 1.4) continue;
      const x = left + hash(i * 11) * totalWidth + tau * (hash(i * 5) - 0.5) * scene.sizePx * 2;
      const y = scene.anchor + (hash(i * 7) - 0.5) * scene.sizePx * 2 + tau * scene.sizePx * 0.35;
      ctx.fillStyle = withAlpha('#081a1a', 0.8 * (1 - tau / 1.4));
      ctx.beginPath();
      ctx.arc(x, y, scene.sizePx * (0.008 + hash(i * 13) * 0.03) * (1 - tau / 1.6), 0, Math.PI * 2);
      ctx.fill();
    }

    const flourish = clamp((t - 2.1) / 1.1);
    if (flourish > 0) {
      ctx.strokeStyle = '#081a1a';
      ctx.lineWidth = scene.sizePx * 0.035;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const y = scene.anchor + scene.sizePx * 0.92;
      ctx.moveTo(left, y);
      ctx.quadraticCurveTo(width / 2, y + scene.sizePx * 0.22, left + totalWidth * flourish, y);
      ctx.stroke();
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
  bubblegumEffect,
  stampEffect,
  sliceEffect,
  swashEffect,
  roundEffect,
  brushEffect,
  spinEffect,
  inkEffect,
  dustEffect,
];
