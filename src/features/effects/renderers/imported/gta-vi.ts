/**
 * Vice City lyric treatment — an original neon-soaked open-world title-card
 * aesthetic inspired by the broad visual language of GTA VI's reveal art.
 * Built entirely in Canvas2D so preview, poster and video export share it.
 */
import { readNumber, type LyricRenderer } from '@/engine/contracts';
import { clamp, easeOutBack, easeOutCubic, lineBaseline, makeEffect, setFont, type Scene } from './runtime';

const DISPLAY = 'Impact, Haettenschweiler, "Arial Narrow", "Arial Black", sans-serif';

function gradient(ctx: CanvasRenderingContext2D, width: number, height: number): CanvasGradient {
  const value = ctx.createLinearGradient(0, 0, width * 0.9, height);
  value.addColorStop(0, '#ffb45c');
  value.addColorStop(0.28, '#ff6b91');
  value.addColorStop(0.62, '#bd55c9');
  value.addColorStop(1, '#5739a8');
  return value;
}

const gtaViEffect: LyricRenderer = makeEffect({
  id: 'gta-vi',
  name: 'Vice City',
  category: 'Signature',
  description: 'Animated lyric typography with a bold white face, layered dark and pink-purple outline, and neon glow on a transparent background.',
  font: DISPLAY,
  weight: 900,
  casing: 'lower',
  size: 0.125,
  maxWidth: 0.9,
  maxLines: 3,
  lineHeight: 0.98,
  tracking: -0.035,
  duration: 2.8,
  controls: [
    {
      key: 'gtaOutline',
      label: 'Outline strength',
      type: 'slider',
      min: 0.5,
      max: 1.6,
      step: 0.05,
      default: 1,
      format: (value: number) => `${Math.round(value * 100)}%`,
      group: 'Typography',
    },
    {
      key: 'gtaGlow',
      label: 'Neon glow',
      type: 'slider',
      min: 0,
      max: 1,
      step: 0.05,
      default: 0.55,
      format: (value: number) => `${Math.round(value * 100)}%`,
      group: 'Typography',
    },
  ],
  draw(scene: Scene) {
    const { ctx, width } = scene;

    const outline = readNumber(scene.frame.config, 'gtaOutline', 1);
    const glow = readNumber(scene.frame.config, 'gtaGlow', 0.55);
    const revealDuration = scene.reduced ? 0.01 : 0.48;
    const titleGradient = gradient(ctx, scene.width, scene.height);

    scene.lines.forEach((line, index) => {
      const local = clamp((scene.t - index * 0.09) / revealDuration);
      if (local <= 0) return;
      const enter = scene.reduced ? 1 : easeOutBack(local, 1.15);
      const baseline = lineBaseline(scene, index);
      ctx.save();
      ctx.translate(width / 2, baseline);
      ctx.scale(0.94 + 0.06 * enter, 0.94 + 0.06 * enter);
      ctx.translate(-width / 2, -baseline);
      ctx.globalAlpha *= easeOutCubic(local);
      setFont(scene);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;

      if (glow > 0) {
        ctx.shadowColor = `rgba(255,105,173,${0.7 * glow})`;
        ctx.shadowBlur = scene.sizePx * 0.45 * glow;
      }
      ctx.lineWidth = scene.sizePx * 0.19 * outline;
      ctx.strokeStyle = '#100d22';
      ctx.strokeText(line, width / 2, baseline);
      ctx.lineWidth = scene.sizePx * 0.135 * outline;
      ctx.strokeStyle = titleGradient;
      ctx.strokeText(line, width / 2, baseline);
      ctx.lineWidth = scene.sizePx * 0.025 * outline;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.strokeText(line, width / 2, baseline);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fffdfb';
      ctx.fillText(line, width / 2, baseline);
      ctx.restore();
    });

  },
});

export { gtaViEffect as GTA_VI_EFFECT };
