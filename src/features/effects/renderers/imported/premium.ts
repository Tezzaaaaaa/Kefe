/**
 * Premium motion group (Typewriter through Spiral) from the reference studio.
 * These are the CSS clip / stagger / transform studies rebuilt as canvas
 * animations with the same timing curves.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { fontSpec, measureTracked } from '@/engine/text';
import {
  charUnits,
  clamp,
  cubicBezier,
  drawLine,
  drawUnit,
  easeOutCubic,
  hash,
  lineBaseline,
  lineUnits,
  lineWidth,
  makeEffect,
  scanlines,
  setFont,
  stage,
  vignette,
  withClip,
  wordUnits,
  type Scene,
} from './runtime';

const DISPLAY = '"Space Grotesk", "Inter", ui-sans-serif, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace';
const SERIF = '"Playfair Display", Georgia, serif';

const easePremium = cubicBezier(0.16, 1, 0.3, 1);
const easeElasticCss = cubicBezier(0.68, -0.55, 0.27, 1.55);

function backdrop(scene: Scene): void {
  const gradient = scene.ctx.createRadialGradient(
    scene.width * 0.5,
    scene.height * 0.42,
    0,
    scene.width * 0.5,
    scene.height * 0.42,
    Math.hypot(scene.width, scene.height) * 0.75,
  );
  gradient.addColorStop(0, '#141a26');
  gradient.addColorStop(1, '#080b11');
  scene.ctx.fillStyle = gradient;
  scene.ctx.fillRect(0, 0, scene.width, scene.height);
}

function drawAll(
  scene: Scene,
  options: {
    alpha?: number;
    fill?: string | CanvasGradient;
    dx?: number;
    dy?: number;
    scale?: number;
    scaleX?: number;
    scaleY?: number;
    rotate?: number;
    blur?: number;
    tracking?: number;
  } = {},
): void {
  const { ctx, width } = scene;
  const scale = options.scale ?? 1;
  ctx.save();
  ctx.globalAlpha *= options.alpha ?? 1;
  ctx.translate(width / 2 + (options.dx ?? 0), scene.anchor + (options.dy ?? 0));
  ctx.rotate(options.rotate ?? 0);
  ctx.scale(scale * (options.scaleX ?? 1), scale * (options.scaleY ?? 1));
  ctx.translate(-width / 2, -scene.anchor);
  if (options.blur && options.blur > 0.1) ctx.filter = `blur(${options.blur.toFixed(2)}px)`;
  scene.lines.forEach((line, index) => {
    drawLine(scene, line, width / 2, lineBaseline(scene, index), {
      fill: options.fill ?? '#f5f7fb',
      tracking: options.tracking,
    });
  });
  ctx.restore();
}

/* -------------------------------------------------------------- 21 typewriter */

const typewriter: LyricRenderer = makeEffect({
  id: 'typewriter',
  name: 'Typewriter',
  category: 'LyricFX',
  description: 'Character-by-character premium typing with a blinking caret.',
  font: DISPLAY,
  weight: 700,
  casing: 'none',
  size: 0.1,
  maxWidth: 0.8,
  duration: 3.2,
  draw(scene) {
    backdrop(scene);
    const text = scene.lines.join(' ');
    const glyphs = Array.from(text);
    const typed = Math.min(glyphs.length, Math.floor(scene.t / 0.045));
    const visible = glyphs.slice(0, typed).join('');
    setFont(scene);
    const width = measureTracked(scene.ctx, visible, scene.trackingPx).width;
    drawLine(scene, visible, scene.width / 2, scene.anchor, { fill: '#f5f7fb' });
    if (typed < glyphs.length || scene.t < glyphs.length * 0.045 + 1.4) {
      if (scene.t % 0.8 < 0.4) {
        scene.ctx.fillStyle = '#f5f7fb';
        scene.ctx.fillRect(scene.width / 2 + width / 2 + scene.sizePx * 0.05, scene.anchor - scene.sizePx * 0.72, Math.max(2, scene.sizePx * 0.035), scene.sizePx * 0.9);
      }
    }
    vignette(scene);
  },
});

/* ------------------------------------------------------------- 22 liquid mask */

const liquidMask: LyricRenderer = makeEffect({
  id: 'liquid-mask',
  name: 'Liquid Mask',
  category: 'LyricFX',
  description: 'Vertical clip-path wipe that rises and un-squashes the line into place.',
  font: DISPLAY,
  weight: 700,
  casing: 'none',
  size: 0.12,
  maxWidth: 0.82,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 1.2));
    const inset = 1 - progress;
    const clipTop = scene.anchor - scene.sizePx * 1.6;
    withClip(scene.ctx, 0, clipTop + (scene.sizePx * 3.2) * inset, scene.width, scene.sizePx * 3.2 * progress, () => {
      drawAll(scene, {
        alpha: progress,
        scaleY: 0.8 + 0.2 * progress,
        dy: (1 - progress) * scene.sizePx * 0.22,
      });
    });
    vignette(scene);
  },
});

/* --------------------------------------------------------------- 23 editorial */

const editorial: LyricRenderer = makeEffect({
  id: 'editorial',
  name: 'Editorial',
  category: 'LyricFX',
  description: 'Word-by-word editorial stagger with a soft upward slide.',
  font: DISPLAY,
  weight: 700,
  casing: 'none',
  size: 0.12,
  maxWidth: 0.82,
  duration: 2,
  draw(scene) {
    backdrop(scene);
    const words = wordUnits(scene);
    for (const word of words) {
      const progress = easePremium(clamp((scene.t - word.index * 0.15) / 0.8));
      if (progress <= 0) continue;
      drawUnit(scene, word, { alpha: progress, dy: (1 - progress) * scene.sizePx * 0.36 }, () => {
        drawLine(scene, word.text, 0, 0, { fill: '#f5f7fb' });
      });
    }
    vignette(scene);
  },
});

/* ------------------------------------------------------------ 24 cinematic 3D */

const cinematic3d: LyricRenderer = makeEffect({
  id: 'cinematic-3d',
  name: 'Cinematic 3D',
  category: 'LyricFX',
  description: 'Rotating isometric 3D type with an extruded silver shadow and cinematic settle.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.17,
  maxWidth: 0.8,
  duration: 3.4,
  draw(scene) {
    backdrop(scene);
    const progress = easeOutCubic(clamp(scene.t / 3));
    const rotY = -45 + 45 * progress;
    const rotX = 20 - 20 * progress;
    const scaleX = Math.max(0.2, Math.cos((rotY * Math.PI) / 180));
    const skew = Math.sin((rotY * Math.PI) / 180) * 0.15;
    const { ctx, width } = scene;

    ctx.save();
    ctx.translate(width / 2, scene.anchor);
    ctx.transform(1, 0, skew, 1, 0, 0);
    ctx.scale(scaleX, Math.cos((rotX * Math.PI) / 180) * 0.35 + 0.65);
    ctx.translate(-width / 2, -scene.anchor);
    for (let layer = 15; layer >= 1; layer -= 1) {
      const dx = (5 + rotY * -0.2 * layer) * 0.7;
      const dy = (5 + rotX * 0.2 * layer) * 0.7;
      scene.lines.forEach((line, index) => {
        drawLine(scene, line, width / 2 + dx, lineBaseline(scene, index) + dy, {
          fill: `rgba(123,131,144,${(1 - layer / 15) * 0.35})`,
        });
      });
    }
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: '#f5f7fb',
        shadow: { colour: 'rgba(0,0,0,0.5)', blur: scene.sizePx * 0.4, x: scene.sizePx * 0.15, y: scene.sizePx * 0.3 },
      });
    });
    ctx.restore();
    vignette(scene);
  },
});

/* -------------------------------------------------------------------- 25 flip */

const flip: LyricRenderer = makeEffect({
  id: 'flip',
  name: 'Flip',
  category: 'LyricFX',
  description: 'Per-line 3D flip reveal around the horizontal axis.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  lineHeight: 1.16,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const units = lineUnits(scene);
    units.forEach((unit) => {
      const progress = easePremium(clamp((scene.t - unit.index * 0.2) / 0.6));
      if (progress <= 0) return;
      drawUnit(
        scene,
        unit,
        { alpha: progress, scaleY: Math.max(0.02, Math.sin((progress * Math.PI) / 2)) },
        () => drawLine(scene, unit.text, 0, 0, { fill: '#f5f7fb' }),
      );
    });
    vignette(scene);
  },
});

/* -------------------------------------------------------------- 26 line slide */

const lineSlide: LyricRenderer = makeEffect({
  id: 'line-slide',
  name: 'Line Slide',
  category: 'LyricFX',
  description: 'Broadcast-style lines sliding up out of individual masks.',
  font: DISPLAY,
  weight: 700,
  casing: 'none',
  size: 0.12,
  maxWidth: 0.8,
  lineHeight: 1.15,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const units = lineUnits(scene);
    units.forEach((unit) => {
      const progress = easePremium(clamp((scene.t - unit.index * 0.15) / 0.7));
      if (progress <= 0) return;
      withClip(
        scene.ctx,
        0,
        unit.y - scene.sizePx * 0.92,
        scene.width,
        scene.sizePx * 1.35,
        () => drawLine(scene, unit.text, scene.width / 2, unit.y + (1 - progress) * scene.sizePx * 1.15, { fill: '#f5f7fb' }),
      );
    });
    vignette(scene);
  },
});

/* -------------------------------------------------------------- 27 light sweep */

const lightSweep: LyricRenderer = makeEffect({
  id: 'light-sweep',
  name: 'Light Sweep',
  category: 'LyricFX',
  description: 'Continuous horizontal light sweep across brushed-silver type.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.12,
  maxWidth: 0.82,
  duration: 2,
  draw(scene) {
    backdrop(scene);
    const { ctx, width } = scene;
    const phase = (scene.t % 2) / 2;
    const span = width * 1.4;
    const gradient = ctx.createLinearGradient(width / 2 - span / 2 + (phase * 2 - 1) * span, 0, width / 2 + span / 2 + (phase * 2 - 1) * span, 0);
    gradient.addColorStop(0, '#7b8390');
    gradient.addColorStop(0.42, '#f5f7fb');
    gradient.addColorStop(0.5, '#ffffff');
    gradient.addColorStop(0.58, '#f5f7fb');
    gradient.addColorStop(1, '#7b8390');
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), { fill: gradient as unknown as string });
    });
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 28 elastic */

const elastic: LyricRenderer = makeEffect({
  id: 'elastic',
  name: 'Elastic',
  category: 'LyricFX',
  description: 'Bouncing word entry with a spring overshoot from above.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.82,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const words = wordUnits(scene);
    words.forEach((word) => {
      const progress = easeElasticCss(clamp((scene.t - word.index * 0.1) / 0.8));
      if (progress <= 0) return;
      drawUnit(scene, word, { alpha: clamp(progress * 2), dy: -(1 - progress) * scene.sizePx * 0.7 }, () => {
        drawLine(scene, word.text, 0, 0, { fill: '#f5f7fb' });
      });
    });
    vignette(scene);
  },
});

/* ------------------------------------------------------------------- 29 bloom */

const bloom: LyricRenderer = makeEffect({
  id: 'bloom',
  name: 'Bloom',
  category: 'LyricFX',
  description: 'Radial scale with a defocus bloom resolving into sharp atmosphere.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.17,
  maxWidth: 0.84,
  duration: 2.2,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 1));
    drawAll(scene, {
      alpha: progress,
      scale: 0.6 + 0.4 * progress,
      blur: (1 - progress) * scene.sizePx * 0.24,
    });
    scene.ctx.save();
    scene.ctx.globalAlpha = 0.12 * progress;
    scene.ctx.filter = `blur(${scene.sizePx * 0.4}px)`;
    drawAll(scene, { fill: '#9ec5ff' });
    scene.ctx.restore();
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 30 curtain */

const curtain: LyricRenderer = makeEffect({
  id: 'curtain',
  name: 'Curtain',
  category: 'LyricFX',
  description: 'Two-panel curtain sliding open from the centre.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.82,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    drawAll(scene);
    const progress = easePremium(clamp(scene.t / 0.9));
    const { ctx, width, height } = scene;
    ctx.save();
    ctx.fillStyle = '#080b11';
    const panel = (width / 2) * (1 - progress);
    ctx.fillRect(0, 0, panel, height);
    ctx.fillRect(width - panel, 0, panel, height);
    ctx.restore();
    vignette(scene);
  },
});

/* ------------------------------------------------------------------ 31 blinds */

const blinds: LyricRenderer = makeEffect({
  id: 'blinds',
  name: 'Blinds',
  category: 'LyricFX',
  description: 'Venetian slat reveal; each line opens vertically from its top edge.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.11,
  maxWidth: 0.8,
  lineHeight: 1.12,
  duration: 2,
  draw(scene) {
    backdrop(scene);
    const units = lineUnits(scene);
    units.forEach((unit) => {
      const progress = easePremium(clamp((scene.t - unit.index * 0.18) / 0.5));
      if (progress <= 0) return;
      drawUnit(
        scene,
        unit,
        { alpha: 1, scaleY: Math.max(0.01, progress) },
        () => drawLine(scene, unit.text, 0, 0, { fill: '#f5f7fb' }),
      );
    });
    vignette(scene);
  },
});

/* -------------------------------------------------------------------- 32 iris */

const iris: LyricRenderer = makeEffect({
  id: 'iris',
  name: 'Iris',
  category: 'LyricFX',
  description: 'Circular iris wipe that opens from the centre of the line.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.82,
  duration: 1.6,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 1));
    const { ctx, width, height } = scene;
    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, scene.anchor, Math.hypot(width, height) * 0.7 * progress, 0, Math.PI * 2);
    ctx.clip();
    drawAll(scene);
    ctx.restore();
    vignette(scene);
  },
});

/* ------------------------------------------------------------ 33 diagonal wipe */

const diagonal: LyricRenderer = makeEffect({
  id: 'diagonal-wipe',
  name: 'Diagonal Wipe',
  category: 'LyricFX',
  description: 'Angled polygon clip reveal that travels across the frame.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.82,
  duration: 1.6,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 0.9));
    const { ctx, width, height } = scene;
    ctx.save();
    ctx.beginPath();
    const edge = width * progress;
    ctx.moveTo(0, 0);
    ctx.lineTo(edge, 0);
    ctx.lineTo(edge - width * 0.12, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.clip();
    drawAll(scene);
    ctx.restore();
    vignette(scene);
  },
});

/* ------------------------------------------------------------- 34 window pane */

const windowPane: LyricRenderer = makeEffect({
  id: 'window-pane',
  name: 'Window Pane',
  category: 'LyricFX',
  description: 'Rectangular aperture opening from a narrow letterbox to full frame.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.82,
  duration: 1.6,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 0.9));
    const inset = 0.45 * (1 - progress);
    withClip(
      scene.ctx,
      scene.width * inset,
      scene.height * inset,
      scene.width * (1 - inset * 2),
      scene.height * (1 - inset * 2),
      () => drawAll(scene),
    );
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 35 roll-up */

const rollUp: LyricRenderer = makeEffect({
  id: 'roll-up',
  name: 'Roll-Up',
  category: 'LyricFX',
  description: 'Bottom-to-top roll entrance inside a tight mask.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.82,
  duration: 1.6,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 0.8));
    const top = scene.anchor - scene.sizePx * 1.1;
    withClip(scene.ctx, 0, top, scene.width, scene.sizePx * 2.2, () => {
      drawAll(scene, { dy: (1 - progress) * scene.sizePx * 1.5 });
    });
    vignette(scene);
  },
});

/* -------------------------------------------------------------------- 36 peel */

const peel: LyricRenderer = makeEffect({
  id: 'peel',
  name: 'Peel',
  category: 'LyricFX',
  description: 'A dark cover peels away from the top-left like a sticker.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.82,
  duration: 1.9,
  draw(scene) {
    backdrop(scene);
    drawAll(scene);
    const progress = easePremium(clamp(scene.t / 1));
    const { ctx, width, height } = scene;
    ctx.save();
    ctx.translate(0, -progress * height * 1.2);
    ctx.rotate((-12 * Math.PI) / 180 * progress);
    ctx.transform(1, 0, Math.tan((-8 * Math.PI) / 180) * progress, 1, 0, 0);
    ctx.globalAlpha *= 1 - progress * 0.8;
    ctx.fillStyle = '#080b11';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    vignette(scene);
  },
});

/* -------------------------------------------------------------- 37 slice open */

const sliceOpen: LyricRenderer = makeEffect({
  id: 'slice-open',
  name: 'Slice Open',
  category: 'LyricFX',
  description: 'Per-line horizontal scale reveal from the left edge.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.11,
  maxWidth: 0.8,
  lineHeight: 1.12,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const units = lineUnits(scene);
    units.forEach((unit) => {
      const progress = easePremium(clamp((scene.t - unit.index * 0.12) / 0.6));
      if (progress <= 0) return;
      drawUnit(scene, unit, { scaleX: Math.max(0.01, progress) }, () => drawLine(scene, unit.text, 0, 0, { fill: '#f5f7fb' }));
    });
    vignette(scene);
  },
});

/* -------------------------------------------------------------- 38 glide mask */

const glide: LyricRenderer = makeEffect({
  id: 'glide-mask',
  name: 'Glide Mask',
  category: 'LyricFX',
  description: 'Clipped side-glide entrance from the left.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.84,
  duration: 1.5,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 0.8));
    const width = Math.max(...scene.lines.map((line) => lineWidth(scene, line)));
    withClip(
      scene.ctx,
      scene.width / 2 - width / 2 - scene.sizePx * 0.3,
      scene.anchor - scene.sizePx * 1.4,
      width + scene.sizePx * 0.6,
      scene.sizePx * 2.8,
      () => drawAll(scene, { dx: -(1 - progress) * scene.sizePx * 2.2 }),
    );
    vignette(scene);
  },
});

/* ------------------------------------------------------------ 39 blur resolve */

const blurResolve: LyricRenderer = makeEffect({
  id: 'blur-resolve',
  name: 'Blur Resolve',
  category: 'LyricFX',
  description: 'Defocus-to-focus with a tracking collapse from wide to tight.',
  font: DISPLAY,
  weight: 700,
  casing: 'none',
  size: 0.12,
  maxWidth: 0.9,
  tracking: -0.03,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 1.1));
    const tracking = scene.sizePx * (0.6 - 0.63 * progress);
    drawAll(scene, {
      alpha: progress,
      blur: (1 - progress) * scene.sizePx * 0.36,
      tracking,
    });
    vignette(scene);
  },
});

/* -------------------------------------------------------------------- 40 wave */

const wave: LyricRenderer = makeEffect({
  id: 'wave',
  name: 'Wave',
  category: 'LyricFX',
  description: 'Continuous per-character sine wave that never settles.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.8,
  duration: 2,
  draw(scene) {
    backdrop(scene);
    const chars = charUnits(scene);
    chars.forEach((char) => {
      const dy = Math.sin(scene.t * ((Math.PI * 2) / 0.9) - char.index * 0.28) * scene.sizePx * 0.16;
      drawUnit(scene, char, { dy, alpha: 0.94 }, () => drawLine(scene, char.text, 0, 0, { fill: '#f5f7fb' }));
    });
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 41 scramble */

const scramble: LyricRenderer = makeEffect({
  id: 'scramble',
  name: 'Scramble',
  category: 'LyricFX',
  description: 'Glyph swap that locks left to right from a field of noise characters.',
  font: MONO,
  weight: 700,
  casing: 'upper',
  size: 0.12,
  maxWidth: 0.82,
  tracking: 0.03,
  duration: 3,
  draw(scene) {
    backdrop(scene);
    const target = scene.lines.join(' ');
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
    const speed = 0.12;
    const iter = (scene.t + 0.3) / speed;
    const seed = Math.floor(scene.t * 20);
    let out = '';
    for (let i = 0; i < target.length; i += 1) {
      if (i < iter - 1) out += target[i] ?? '';
      else if (i < iter) {
        const r = hash(i * 9301 + seed * 49297);
        out += chars[Math.floor(r * chars.length)] ?? '#';
      } else out += ' ';
    }
    setFont(scene);
    const width = measureTracked(scene.ctx, out, scene.trackingPx).width;
    drawLine(
      scene,
      out,
      scene.width / 2 - width / 2,
      scene.anchor,
      { fill: '#f5f7fb', align: 'left', tracking: scene.trackingPx },
    );
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 42 tracking */

const tracking: LyricRenderer = makeEffect({
  id: 'tracking',
  name: 'Tracking',
  category: 'LyricFX',
  description: 'Wide-to-tight letter spacing landing on the final line.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.12,
  maxWidth: 0.95,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 1.1));
    const space = scene.sizePx * (0.6 - 0.63 * progress);
    drawAll(scene, { alpha: progress, tracking: space });
    vignette(scene);
  },
});

/* ------------------------------------------------------------ 43 kerning breath */

const kerning: LyricRenderer = makeEffect({
  id: 'kerning-breath',
  name: 'Kerning Breath',
  category: 'LyricFX',
  description: 'Continuous weight and tracking breath that makes the word feel alive.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.9,
  duration: 2.4,
  draw(scene) {
    backdrop(scene);
    const phase = (Math.sin((scene.t / 2.4) * Math.PI * 2) + 1) / 2;
    const weight = phase > 0.5 ? 700 : 700;
    scene.ctx.save();
    scene.ctx.font = fontSpec(scene.sizePx, weight, scene.stack);
    drawAll(scene, { tracking: scene.sizePx * (-0.03 + 0.09 * phase) });
    scene.ctx.restore();
    vignette(scene);
  },
});

/* ----------------------------------------------------------- 44 center stagger */

const centerStagger: LyricRenderer = makeEffect({
  id: 'center-stagger',
  name: 'Center Stagger',
  category: 'LyricFX',
  description: 'Per-character rise that travels outward from the centre.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 2,
  draw(scene) {
    backdrop(scene);
    const chars = charUnits(scene);
    const mid = (chars.length - 1) / 2;
    chars.forEach((char) => {
      const delay = Math.abs(char.index - mid) * 0.06;
      const progress = easePremium(clamp((scene.t - delay) / 0.6));
      if (progress <= 0) return;
      drawUnit(scene, char, { alpha: progress, dy: (1 - progress) * scene.sizePx * 0.32, scale: 0.9 + 0.1 * progress }, () => {
        drawLine(scene, char.text, 0, 0, { fill: '#f5f7fb' });
      });
    });
    vignette(scene);
  },
});

/* --------------------------------------------------------------- 45 fall down */

const fallDown: LyricRenderer = makeEffect({
  id: 'fall-down',
  name: 'Fall Down',
  category: 'LyricFX',
  description: 'Gravity drop with a slight rotation, landing character by character.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.15,
  maxWidth: 0.82,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const chars = charUnits(scene);
    chars.forEach((char) => {
      const progress = cubicBezier(0.34, 1.2, 0.64, 1)(clamp((scene.t - char.index * 0.05) / 0.7));
      if (progress <= 0) return;
      drawUnit(scene, char, { alpha: progress, dy: -(1 - progress) * scene.sizePx * 1.5, rotate: (1 - progress) * -0.14 }, () => {
        drawLine(scene, char.text, 0, 0, { fill: '#f5f7fb' });
      });
    });
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 46 rise up */

const riseUp: LyricRenderer = makeEffect({
  id: 'rise-up',
  name: 'Rise Up',
  category: 'LyricFX',
  description: 'Floating rise from below with a staggered, weightless settle.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.15,
  maxWidth: 0.82,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const chars = charUnits(scene);
    chars.forEach((char) => {
      const progress = easePremium(clamp((scene.t - char.index * 0.05) / 0.7));
      if (progress <= 0) return;
      drawUnit(scene, char, { alpha: progress, dy: (1 - progress) * scene.sizePx * 1.4 }, () => {
        drawLine(scene, char.text, 0, 0, { fill: '#f5f7fb' });
      });
    });
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 47 scatter */

const scatter: LyricRenderer = makeEffect({
  id: 'scatter',
  name: 'Scatter',
  category: 'LyricFX',
  description: 'Random per-word scatter-in with rotation and scale, resolving into a line.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.82,
  duration: 2.2,
  draw(scene) {
    backdrop(scene);
    const words = wordUnits(scene);
    words.forEach((word) => {
      const progress = easePremium(clamp((scene.t - word.index * 0.1) / 0.8));
      if (progress <= 0) return;
      const dx = (hash(word.index * 7) - 0.5) * scene.sizePx * 2.4;
      const dy = (hash(word.index * 11) - 0.5) * scene.sizePx * 1.6;
      const rot = (hash(word.index * 13) - 0.5) * 0.5;
      drawUnit(
        scene,
        word,
        {
          alpha: progress,
          dx: dx * (1 - progress),
          dy: dy * (1 - progress),
          rotate: rot * (1 - progress),
          scale: 0.7 + 0.3 * progress,
        },
        () => drawLine(scene, word.text, 0, 0, { fill: '#f5f7fb' }),
      );
    });
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 48 cylinder */

const cylinder: LyricRenderer = makeEffect({
  id: 'cylinder',
  name: 'Cylinder',
  category: 'LyricFX',
  description: 'Per-character rotation on a cylinder axis, opening from the centre.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 2,
  draw(scene) {
    backdrop(scene);
    const chars = charUnits(scene);
    chars.forEach((char) => {
      const progress = easePremium(clamp((scene.t - char.index * 0.06) / 0.9));
      if (progress <= 0) return;
      drawUnit(scene, char, { alpha: progress, scaleX: Math.max(0.02, Math.cos((1 - progress) * (Math.PI / 2))) }, () => {
        drawLine(scene, char.text, 0, 0, { fill: '#f5f7fb' });
      });
    });
    vignette(scene);
  },
});

/* -------------------------------------------------------------- 49 depth echo */

const depthEcho: LyricRenderer = makeEffect({
  id: 'depth-echo',
  name: 'Depth Echo',
  category: 'LyricFX',
  description: 'Receding blur-trail copies that expand and dissolve behind the lyric.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.8,
  duration: 2.4,
  draw(scene) {
    backdrop(scene);
    for (let layer = 3; layer >= 1; layer -= 1) {
      const local = ((scene.t - layer * 0.25) % 1.6) / 1.6;
      const progress = clamp(local);
      drawAll(scene, {
        alpha: (1 - progress) * 0.3,
        scale: 1 + progress * 0.6,
        blur: progress * scene.sizePx * 0.18,
      });
    }
    drawAll(scene);
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 50 converge */

const converge: LyricRenderer = makeEffect({
  id: 'converge',
  name: 'Converge',
  category: 'LyricFX',
  description: 'Words arriving from opposing edges and meeting on the centre line.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.8,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const words = wordUnits(scene);
    words.forEach((word) => {
      const progress = easePremium(clamp(scene.t / 0.7));
      const fromLeft = word.index % 2 === 0;
      drawUnit(scene, word, { alpha: progress, dx: (1 - progress) * scene.width * (fromLeft ? -0.6 : 0.6) }, () => {
        drawLine(scene, word.text, 0, 0, { fill: '#f5f7fb' });
      });
    });
    vignette(scene);
  },
});

/* --------------------------------------------------------------- 51 3D tumble */

const tumble: LyricRenderer = makeEffect({
  id: '3d-tumble',
  name: '3D Tumble',
  category: 'LyricFX',
  description: 'Multi-axis 3D tumble-in with a scale and rotation settle.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.15,
  maxWidth: 0.82,
  duration: 2,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 1));
    drawAll(scene, {
      alpha: progress,
      scale: 0.5 + 0.5 * progress,
      rotate: (1 - progress) * 0.4,
      scaleX: 0.4 + 0.6 * progress,
      scaleY: 0.5 + 0.5 * progress,
    });
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 52 parallax */

const parallax: LyricRenderer = makeEffect({
  id: 'parallax',
  name: 'Parallax',
  category: 'LyricFX',
  description: 'Layered depth drift; copies separate and fade to create parallax.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.8,
  duration: 2.4,
  draw(scene) {
    backdrop(scene);
    for (let layer = 3; layer >= 1; layer -= 1) {
      const phase = clamp(((scene.t - layer * 0.2) % 2.2) / 2.2);
      drawAll(scene, {
        alpha: (1 - phase) * 0.25,
        scale: 1.1 - 0.2 * phase,
        dy: -phase * scene.sizePx * 0.12,
      });
    }
    drawAll(scene);
    vignette(scene);
  },
});

/* -------------------------------------------------------------- 53 holographic */

const holographic: LyricRenderer = makeEffect({
  id: 'holographic',
  name: 'Holographic',
  category: 'LyricFX',
  description: 'Iridescent multi-stop gradient sweeping across the glyphs.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.84,
  duration: 3,
  draw(scene) {
    backdrop(scene);
    const { ctx, width } = scene;
    const shift = ((scene.t / 3) % 1) * width * 2;
    const gradient = ctx.createLinearGradient(width / 2 - width + shift, 0, width / 2 + width + shift, 0);
    gradient.addColorStop(0, '#ff6ec7');
    gradient.addColorStop(0.25, '#7afcff');
    gradient.addColorStop(0.5, '#ffe66d');
    gradient.addColorStop(0.75, '#a78bfa');
    gradient.addColorStop(1, '#ff6ec7');
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: gradient as unknown as string,
        shadow: { colour: 'rgba(167,139,250,0.35)', blur: scene.sizePx * 0.18 },
      });
    });
    vignette(scene);
  },
});

/* ------------------------------------------------------------------ 54 glitch */

const glitch: LyricRenderer = makeEffect({
  id: 'glitch',
  name: 'Glitch',
  category: 'Retro & Digital',
  description: 'RGB-split corrupted channel glitch with intermittent horizontal tears.',
  font: MONO,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 1.6,
  draw(scene) {
    stage(scene, '#000');
    const { ctx, width, height } = scene;
    const bands = 6;
    const step = Math.floor(scene.t * 6) % 4;
    for (let band = 0; band < bands; band += 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, (height / bands) * band, width, height / bands);
      ctx.clip();
      const shift = ((band + step) % 2 === 0 ? 1 : -1) * (2 + hash(band * 9 + step) * 6);
      scene.lines.forEach((line, index) => {
        drawLine(scene, line, width / 2 + shift, lineBaseline(scene, index), { fill: '#ff004c', alpha: 0.7 });
        drawLine(scene, line, width / 2 - shift, lineBaseline(scene, index), { fill: '#00fff0', alpha: 0.7 });
      });
      ctx.restore();
    }
    drawAll(scene);
    scanlines(scene, 3, 0.2);
    vignette(scene);
  },
});

/* ---------------------------------------------------------------- 55 neon glow */

const neonGlow: LyricRenderer = makeEffect({
  id: 'neon-glow',
  name: 'Neon Glow',
  category: 'Neon & Light',
  description: 'Precision-built glass neon tubing with dimensional colour, a white-hot filament, rich atmospheric bloom and a travelling specular reflection.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.16,
  maxWidth: 0.86,
  duration: 4.2,
  draw(scene) {
    const { ctx, width } = scene;
    const reduced = scene.reduced;
    const phase = reduced ? 0.5 : (scene.t % 4.2) / 4.2;
    const pulse = reduced ? 1 : 0.88 + 0.12 * (0.5 + 0.5 * Math.sin(scene.t * 1.65));
    const flicker = reduced ? 1 : (scene.t % 7.3 < 0.055 ? 0.78 : 1);
    const intensity = pulse * flicker;
    const tube = ctx.createLinearGradient(width * 0.12, 0, width * 0.88, scene.height);
    tube.addColorStop(0, '#a9ffff');
    tube.addColorStop(0.28, '#46eaff');
    tube.addColorStop(0.58, '#8b8cff');
    tube.addColorStop(0.82, '#d6a0ff');
    tube.addColorStop(1, '#ffb6ed');

    scene.lines.forEach((line, index) => {
      const baseline = lineBaseline(scene, index);
      const reveal = reduced ? 1 : easeOutCubic(clamp((scene.t - index * 0.11) / 0.62));
      if (reveal <= 0) return;
      ctx.save();
      ctx.globalAlpha *= reveal * intensity;

      // Dark glass edge keeps the tubing crisp over any footage.
      drawLine(scene, line, width / 2, baseline, {
        fill: 'rgba(0,0,0,0)',
        stroke: 'rgba(5,12,32,0.92)',
        lineWidth: scene.sizePx * 0.19,
      });

      // Layered bloom creates depth without obscuring the letterforms.
      for (const bloom of [
        { blur: 1.25, colour: 'rgba(39,220,255,0.52)', width: 0.2 },
        { blur: 0.66, colour: 'rgba(103,103,255,0.72)', width: 0.12 },
        { blur: 0.28, colour: 'rgba(192,132,255,0.9)', width: 0.065 },
      ]) {
        drawLine(scene, line, width / 2, baseline, {
          fill: 'rgba(0,0,0,0)',
          stroke: tube as unknown as string,
          lineWidth: scene.sizePx * bloom.width,
          shadow: { colour: bloom.colour, blur: scene.sizePx * bloom.blur },
        });
      }

      // Coloured glass wall and the bright inner filament.
      drawLine(scene, line, width / 2, baseline, {
        fill: 'rgba(0,0,0,0)',
        stroke: tube as unknown as string,
        lineWidth: scene.sizePx * 0.075,
        shadow: { colour: '#71efff', blur: scene.sizePx * 0.22 },
      });
      drawLine(scene, line, width / 2, baseline, {
        fill: 'rgba(0,0,0,0)',
        stroke: 'rgba(255,255,255,0.92)',
        lineWidth: scene.sizePx * 0.022,
        shadow: { colour: '#ffffff', blur: scene.sizePx * 0.12 },
      });

      // A narrow moving reflection gives the glass a polished finish.
      const sweepX = width * (-0.35 + phase * 1.7);
      const reflection = ctx.createLinearGradient(sweepX - width * 0.12, 0, sweepX + width * 0.12, 0);
      reflection.addColorStop(0, 'rgba(255,255,255,0)');
      reflection.addColorStop(0.48, 'rgba(255,255,255,0.52)');
      reflection.addColorStop(0.56, 'rgba(255,255,255,0.12)');
      reflection.addColorStop(1, 'rgba(255,255,255,0)');
      drawLine(scene, line, width / 2, baseline, {
        fill: 'rgba(0,0,0,0)',
        stroke: reflection as unknown as string,
        lineWidth: scene.sizePx * 0.035,
      });
      ctx.restore();
    });
  },
});

/* --------------------------------------------------------------- 56 liquid fill */

const liquidFill: LyricRenderer = makeEffect({
  id: 'liquid-fill',
  name: 'Liquid Fill',
  category: 'LyricFX',
  description: 'White liquid rising through the glyphs from baseline to cap height.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.82,
  duration: 2.2,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 1.6));
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, scene.width / 2, lineBaseline(scene, index), { fill: 'rgba(245,247,251,0.18)' });
    });
    const top = scene.anchor + scene.sizePx * 0.9 - (scene.sizePx * 2) * progress;
    withClip(scene.ctx, 0, top, scene.width, scene.height, () => {
      scene.lines.forEach((line, index) => {
        drawLine(scene, line, scene.width / 2, lineBaseline(scene, index), {
          fill: '#f5f7fb',
          shadow: { colour: 'rgba(120,200,255,0.35)', blur: scene.sizePx * 0.2 },
        });
      });
    });
    scene.ctx.strokeStyle = 'rgba(160,220,255,0.55)';
    scene.ctx.lineWidth = Math.max(1, scene.sizePx * 0.015);
    scene.ctx.beginPath();
    for (let x = 0; x <= scene.width; x += 8) {
      const y = top + Math.sin(x * 0.02 + scene.t * 3) * scene.sizePx * 0.03;
      if (x === 0) scene.ctx.moveTo(x, y);
      else scene.ctx.lineTo(x, y);
    }
    scene.ctx.stroke();
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 57 gold foil */

const goldFoil: LyricRenderer = makeEffect({
  id: 'gold-foil',
  name: 'Gold Foil',
  category: 'LyricFX',
  description: 'Metallic gold gradient sweeping across deep, high-contrast glyphs.',
  font: SERIF,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.84,
  duration: 2.4,
  draw(scene) {
    backdrop(scene);
    const { ctx, width } = scene;
    const shift = ((scene.t / 2.2) % 1) * width * 2;
    const gradient = ctx.createLinearGradient(width / 2 - width + shift, 0, width / 2 + width + shift, 0);
    gradient.addColorStop(0, '#5c3a10');
    gradient.addColorStop(0.18, '#c99a3d');
    gradient.addColorStop(0.34, '#fff3c4');
    gradient.addColorStop(0.5, '#e8c05a');
    gradient.addColorStop(0.66, '#fff3c4');
    gradient.addColorStop(0.82, '#c99a3d');
    gradient.addColorStop(1, '#5c3a10');
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: gradient as unknown as string,
        shadow: { colour: 'rgba(201,154,61,0.35)', blur: scene.sizePx * 0.22 },
      });
    });
    vignette(scene);
  },
});

/* ------------------------------------------------------------------- 58 aurora */

const aurora: LyricRenderer = makeEffect({
  id: 'aurora',
  name: 'Aurora',
  category: 'LyricFX',
  description: 'Slow four-colour gradient drift, green through violet and rose.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.84,
  duration: 5,
  draw(scene) {
    backdrop(scene);
    const { ctx, width } = scene;
    const drift = (Math.sin((scene.t / 5) * Math.PI * 2) + 1) / 2;
    const gradient = ctx.createLinearGradient(width * (0.1 + drift * 0.2), 0, width * (0.9 - drift * 0.2), scene.height);
    gradient.addColorStop(0, '#34d399');
    gradient.addColorStop(0.33, '#60a5fa');
    gradient.addColorStop(0.66, '#a78bfa');
    gradient.addColorStop(1, '#f472b6');
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), {
        fill: gradient as unknown as string,
        shadow: { colour: 'rgba(96,165,250,0.35)', blur: scene.sizePx * 0.25 },
      });
    });
    vignette(scene);
  },
});

/* ---------------------------------------------------------------- 59 spotlight */

const spotlight: LyricRenderer = makeEffect({
  id: 'spotlight',
  name: 'Spotlight',
  category: 'LyricFX',
  description: 'A roaming radial light that ignites the glyphs as it passes.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.84,
  duration: 4,
  draw(scene) {
    backdrop(scene);
    const { ctx, width, height } = scene;
    const x = ((scene.t * 0.25) % 1) * width;
    const gradient = ctx.createRadialGradient(x, height / 2, 0, x, height / 2, width * 0.34);
    gradient.addColorStop(0, '#f5f7fb');
    gradient.addColorStop(0.18, '#f5f7fb');
    gradient.addColorStop(0.45, '#7b8390');
    gradient.addColorStop(1, '#7b8390');
    scene.lines.forEach((line, index) => {
      drawLine(scene, line, width / 2, lineBaseline(scene, index), { fill: gradient as unknown as string });
    });
    scene.ctx.fillStyle = 'rgba(255,255,255,0.05)';
    scene.ctx.beginPath();
    scene.ctx.arc(x, height / 2, width * 0.36, 0, Math.PI * 2);
    scene.ctx.fill();
    vignette(scene);
  },
});

/* --------------------------------------------------------------- 60 split-flap */

const splitFlap: LyricRenderer = makeEffect({
  id: 'split-flap',
  name: 'Split-Flap',
  category: 'LyricFX',
  description: 'Airport-board flap letters rotating down into place with overshoot.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.16,
  maxWidth: 0.8,
  duration: 2,
  draw(scene) {
    backdrop(scene);
    const chars = charUnits(scene);
    chars.forEach((char) => {
      const p = clamp((scene.t - char.index * 0.06) / 0.55);
      if (p <= 0) return;
      const angle = (1 - p) * -Math.PI / 2 + Math.sin(p * Math.PI) * 0.2;
      drawUnit(scene, char, { alpha: p, scaleY: Math.max(0.05, Math.cos(angle)) }, () => {
        drawLine(scene, char.text, 0, 0, { fill: '#f5f7fb' });
      });
    });
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 61 marquee */

const marquee: LyricRenderer = makeEffect({
  id: 'marquee',
  name: 'Marquee',
  category: 'LyricFX',
  description: 'Infinite horizontal ticker of the lyric, scrolling at a constant rate.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.13,
  maxWidth: 0.9,
  duration: 8,
  draw(scene) {
    backdrop(scene);
    const { ctx, width } = scene;
    const text = `${scene.lines.join(' ')}  ·  `;
    setFont(scene);
    const unit = measureTracked(ctx, text, scene.trackingPx).width;
    const offset = ((scene.t / 8) % 1) * unit;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, scene.anchor - scene.sizePx, width, scene.sizePx * 2);
    ctx.clip();
    for (let i = -1; i <= Math.ceil(width / unit) + 1; i += 1) {
      drawLine(scene, text, width / 2 - unit / 2 + i * unit - offset, scene.anchor, { fill: '#f5f7fb' });
    }
    ctx.restore();
    vignette(scene);
  },
});

/* ------------------------------------------------------------- 62 split reveal */

const splitReveal: LyricRenderer = makeEffect({
  id: 'split-reveal',
  name: 'Split Reveal',
  category: 'LyricFX',
  description: 'Opposing scaleX split from the centre, each half opening outward.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.14,
  maxWidth: 0.84,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const words = wordUnits(scene);
    const mid = (words.length - 1) / 2;
    words.forEach((word) => {
      const progress = easePremium(clamp(scene.t / 0.9));
      const side = word.index <= mid ? -1 : 1;
      drawUnit(
        scene,
        word,
        { alpha: progress, scaleX: Math.max(0.02, progress), dx: (1 - progress) * side * scene.sizePx * 0.5 },
        () => drawLine(scene, word.text, 0, 0, { fill: '#f5f7fb' }),
      );
    });
    vignette(scene);
  },
});

/* -------------------------------------------------------------- 63 scale punch */

const scalePunch: LyricRenderer = makeEffect({
  id: 'scale-punch',
  name: 'Scale Punch',
  category: 'LyricFX',
  description: 'Impact snap from 150% to full size with a short recoil.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.22,
  maxWidth: 0.84,
  duration: 1.4,
  draw(scene) {
    backdrop(scene);
    const local = clamp((scene.t - 0.15) / 0.7);
    const progress = cubicBezier(0.3, 1.5, 0.5, 1)(local);
    drawAll(scene, { alpha: clamp(local * 4), scale: 1.5 - 0.5 * progress });
    vignette(scene);
  },
});

/* --------------------------------------------------------------- 64 beat pulse */

const beatPulse: LyricRenderer = makeEffect({
  id: 'beat-pulse',
  name: 'Beat Pulse',
  category: 'LyricFX',
  description: 'Rhythmic scale pulse on the musical beat with a soft glow.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.16,
  maxWidth: 0.84,
  duration: 1.8,
  draw(scene) {
    backdrop(scene);
    const pulse = Math.max(0, Math.sin((scene.t / 0.9) * Math.PI * 2)) ** 4;
    drawAll(scene, { scale: 1 + pulse * 0.07 });
    scene.ctx.save();
    scene.ctx.globalAlpha = 0.22 * pulse;
    scene.ctx.filter = `blur(${scene.sizePx * 0.35}px)`;
    drawAll(scene, { fill: '#9ec5ff' });
    scene.ctx.restore();
    vignette(scene);
  },
});

/* --------------------------------------------------------------- 65 skew slide */

const skewSlide: LyricRenderer = makeEffect({
  id: 'skew-slide',
  name: 'Skew Slide',
  category: 'LyricFX',
  description: 'Angled skew-slide entrance that straightens as it lands.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.15,
  maxWidth: 0.84,
  duration: 1.5,
  draw(scene) {
    backdrop(scene);
    const progress = easePremium(clamp(scene.t / 0.75));
    const { ctx } = scene;
    ctx.save();
    ctx.transform(1, 0, Math.tan((1 - progress) * (18 * Math.PI) / 180), 1, 0, 0);
    drawAll(scene, { alpha: progress, dx: (1 - progress) * -scene.sizePx * 0.7 });
    ctx.restore();
    vignette(scene);
  },
});

/* ----------------------------------------------------------------- 66 odometer */

const odometer: LyricRenderer = makeEffect({
  id: 'odometer',
  name: 'Odometer',
  category: 'LyricFX',
  description: 'Mechanical digit roll, each wheel locking into the lyric character.',
  font: MONO,
  weight: 700,
  casing: 'upper',
  size: 0.17,
  maxWidth: 0.8,
  duration: 2.4,
  draw(scene) {
    backdrop(scene);
    const { ctx } = scene;
    const chars = charUnits(scene);
    const unitHeight = scene.sizePx * 1.1;
    chars.forEach((char, index) => {
      const progress = easePremium(clamp((scene.t - index * 0.04) / 1.4));
      const target = char.text;
      const digit = /[0-9]/.test(target) ? Number(target) : index % 10;
      const offset = (1 - progress) * (digit + 1) * unitHeight;
      ctx.save();
      ctx.beginPath();
      ctx.rect(char.x - char.width, char.y - scene.sizePx * 0.9, char.width * 2, scene.sizePx * 1.08);
      ctx.clip();
      ctx.font = fontSpec(scene.sizePx, scene.weight, scene.stack);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#f5f7fb';
      ctx.fillText(target, char.x, char.y + offset);
      ctx.restore();
    });
    vignette(scene);
  },
});

/* ------------------------------------------------------------------- 67 spiral */

const spiral: LyricRenderer = makeEffect({
  id: 'spiral',
  name: 'Spiral',
  category: 'LyricFX',
  description: 'Per-character spiral entrance with rotation, translation and scale.',
  font: DISPLAY,
  weight: 700,
  casing: 'upper',
  size: 0.15,
  maxWidth: 0.82,
  duration: 2,
  draw(scene) {
    backdrop(scene);
    const chars = charUnits(scene);
    chars.forEach((char) => {
      const progress = easePremium(clamp((scene.t - char.index * 0.05) / 0.9));
      if (progress <= 0) return;
      const inv = 1 - progress;
      drawUnit(
        scene,
        char,
        {
          alpha: progress,
          rotate: inv * -3.5,
          dx: inv * scene.sizePx * 0.7,
          dy: inv * -scene.sizePx * 0.7,
          scale: 0.3 + 0.7 * progress,
        },
        () => drawLine(scene, char.text, 0, 0, { fill: '#f5f7fb' }),
      );
    });
    vignette(scene);
  },
});

export const SIGNATURE_PREMIUM_EFFECTS: LyricRenderer[] = [
  typewriter,
  liquidMask,
  editorial,
  cinematic3d,
  flip,
  lineSlide,
  lightSweep,
  elastic,
  bloom,
  curtain,
  blinds,
  iris,
  diagonal,
  windowPane,
  rollUp,
  peel,
  sliceOpen,
  glide,
  blurResolve,
  wave,
  scramble,
  tracking,
  kerning,
  centerStagger,
  fallDown,
  riseUp,
  scatter,
  cylinder,
  depthEcho,
  converge,
  tumble,
  parallax,
  holographic,
  glitch,
  neonGlow,
  liquidFill,
  goldFoil,
  aurora,
  spotlight,
  splitFlap,
  marquee,
  splitReveal,
  scalePunch,
  beatPulse,
  skewSlide,
  odometer,
  spiral,
];
