/**
 * Neon Glow lyric treatment — bright animated neon tubing on a transparent background.
 * Built entirely in Canvas2D so preview, poster and video export share it.
 */
import { readNumber, type LyricRenderer } from '@/engine/contracts';
import { clamp, easeOutBack, easeOutCubic, lineBaseline, makeEffect, setFont, type Scene } from './runtime';

const DISPLAY = '"Passion One", "Rammetto One", "Bowlby One", sans-serif';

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
  name: 'Neon Glow',
  category: 'Neon & Light',
  description: 'Bright neon-tube lyric typography with a vivid pink-purple halo, animated light pulse and subtle electrical flicker on a transparent background.',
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
      label: 'Tube outline',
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
      label: 'Neon intensity',
      type: 'slider',
      min: 0,
      max: 1,
      step: 0.05,
      default: 0.9,
      format: (value: number) => `${Math.round(value * 100)}%`,
      group: 'Typography',
    },
  ],
  draw(scene: Scene) {
    const { ctx, width } = scene;
    const outline = readNumber(scene.frame.config, 'gtaOutline', 1);
    const glow = readNumber(scene.frame.config, 'gtaGlow', 0.9);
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

      // A neon sign needs a visible bloom, a coloured glass tube and a hot inner core.
      // The separate broad strokes keep the halo legible at both preview and export sizes.
      const pulse = scene.reduced ? 1 : 0.91 + 0.09 * (0.5 + 0.5 * Math.sin(scene.t * 2.4));
      const flicker = scene.reduced ? 1 : 0.96 + 0.04 * Math.sin(scene.t * 19.1) * Math.sin(scene.t * 4.3);
      const neon = clamp(glow * pulse * flicker);

      if (neon > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= neon;

        // Wide ambient bloom.
        ctx.lineWidth = scene.sizePx * 0.34 * outline;
        ctx.strokeStyle = 'rgba(255, 54, 158, 0.34)';
        ctx.shadowColor = '#ff299b';
        ctx.shadowBlur = scene.sizePx * 1.65 * neon;
        ctx.strokeText(line, width / 2, baseline);

        // Saturated magenta-violet halo.
        ctx.lineWidth = scene.sizePx * 0.23 * outline;
        ctx.strokeStyle = 'rgba(205, 76, 255, 0.72)';
        ctx.shadowColor = '#e735ff';
        ctx.shadowBlur = scene.sizePx * 0.82 * neon;
        ctx.strokeText(line, width / 2, baseline);

        // Coloured neon glass tube.
        ctx.shadowColor = '#ff64bd';
        ctx.shadowBlur = scene.sizePx * 0.34 * neon;
        ctx.lineWidth = scene.sizePx * 0.105 * outline;
        ctx.strokeStyle = titleGradient;
        ctx.strokeText(line, width / 2, baseline);

        // Bright white-hot centre makes the lettering read as illuminated tubing.
        ctx.shadowColor = '#fff1fb';
        ctx.shadowBlur = scene.sizePx * 0.18 * neon;
        ctx.lineWidth = scene.sizePx * 0.027 * outline;
        ctx.strokeStyle = 'rgba(255, 250, 255, 0.98)';
        ctx.strokeText(line, width / 2, baseline);
        ctx.restore();
      }

      // Keep the existing crisp letterform and dark edge for contrast.
      ctx.shadowBlur = 0;
      ctx.lineWidth = scene.sizePx * 0.13 * outline;
      ctx.strokeStyle = '#100d22';
      ctx.strokeText(line, width / 2, baseline);
      ctx.lineWidth = scene.sizePx * 0.075 * outline;
      ctx.strokeStyle = titleGradient;
      ctx.strokeText(line, width / 2, baseline);
      ctx.lineWidth = scene.sizePx * 0.018 * outline;
      ctx.strokeStyle = 'rgba(255,255,255,0.98)';
      ctx.strokeText(line, width / 2, baseline);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fffdfb';
      ctx.fillText(line, width / 2, baseline);
      ctx.restore();
    });
  },
});

export { gtaViEffect as GTA_VI_EFFECT };
