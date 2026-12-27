/**
 * Vice City lyric treatment — an original neon-soaked open-world title-card
 * aesthetic inspired by the broad visual language of GTA VI's reveal art.
 * Built entirely in Canvas2D so preview, poster and video export share it.
 */
import { readNumber, readString, type LyricRenderer } from '@/engine/contracts';
import { clamp, easeOutBack, easeOutCubic, lineBaseline, makeEffect, setFont, stage, vignette, type Scene } from './runtime';

const DISPLAY = 'Impact, Haettenschweiler, "Arial Narrow", "Arial Black", sans-serif';

function gradient(ctx: CanvasRenderingContext2D, width: number, height: number): CanvasGradient {
  const value = ctx.createLinearGradient(0, 0, width * 0.9, height);
  value.addColorStop(0, '#ffb45c');
  value.addColorStop(0.28, '#ff6b91');
  value.addColorStop(0.62, '#bd55c9');
  value.addColorStop(1, '#5739a8');
  return value;
}

function palm(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, phase: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#21153f';
  ctx.strokeStyle = '#21153f';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-5, -34, 8, -70, 0, -112);
  ctx.lineTo(11, -112);
  ctx.bezierCurveTo(17, -65, 7, -30, 12, 0);
  ctx.closePath();
  ctx.fill();
  const crownX = 5;
  const crownY = -108;
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 6) * Math.PI * 1.35 - Math.PI * 0.72 + phase * 0.025;
    const length = 66 + (i % 3) * 8;
    ctx.beginPath();
    ctx.moveTo(crownX, crownY);
    ctx.quadraticCurveTo(crownX + Math.cos(angle) * length * 0.48, crownY + Math.sin(angle) * length * 0.42 - 15, crownX + Math.cos(angle) * length, crownY + Math.sin(angle) * length);
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  ctx.restore();
}

function drawBackdrop(scene: Scene, label: string, palms: boolean): void {
  const { ctx, width, height, t } = scene;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#21133e');
  sky.addColorStop(0.42, '#6c2d78');
  sky.addColorStop(0.72, '#ed668d');
  sky.addColorStop(1, '#ffad73');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  const sun = ctx.createRadialGradient(width * 0.72, height * 0.52, 2, width * 0.72, height * 0.52, height * 0.48);
  sun.addColorStop(0, 'rgba(255,218,164,0.95)');
  sun.addColorStop(0.48, 'rgba(255,151,163,0.32)');
  sun.addColorStop(1, 'rgba(255,151,163,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, width, height);

  // A restrained, original skyline and waterline establish a Vice City mood.
  ctx.fillStyle = 'rgba(31,20,58,0.72)';
  for (let i = 0; i < 13; i += 1) {
    const x = i * width / 12 - width * 0.04;
    const buildingHeight = height * (0.08 + ((i * 17) % 7) * 0.018);
    ctx.fillRect(x, height * 0.77 - buildingHeight, width * 0.055, buildingHeight);
  }
  ctx.fillStyle = 'rgba(35,20,58,0.68)';
  ctx.fillRect(0, height * 0.79, width, height * 0.21);

  const text = label.trim().slice(0, 10) || 'VI';
  const fontSize = height * 0.63;
  ctx.save();
  ctx.font = `900 ${fontSize}px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fitted = fontSize;
  const measured = ctx.measureText(text).width;
  if (measured > width * 0.91) fitted *= (width * 0.91) / measured;
  ctx.font = `900 ${fitted}px ${DISPLAY}`;
  const y = height * 0.52;
  const pulse = scene.reduced ? 1 : 1 + Math.sin(t * 2.2) * 0.006;
  ctx.translate(width / 2, y);
  ctx.scale(pulse, pulse);
  ctx.translate(-width / 2, -y);

  // Layered outline around the oversized background word.
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(12, fitted * 0.075);
  ctx.strokeStyle = '#100d22';
  ctx.strokeText(text, width / 2, y);
  ctx.lineWidth = Math.max(5, fitted * 0.043);
  ctx.strokeStyle = gradient(ctx, width, height);
  ctx.strokeText(text, width / 2, y);
  ctx.lineWidth = Math.max(2, fitted * 0.012);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.strokeText(text, width / 2, y);
  ctx.fillStyle = gradient(ctx, width, height);
  ctx.fillText(text, width / 2, y);

  if (palms) {
    // source-atop confines the vector palm artwork to the large letterforms.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 0.78;
    palm(ctx, width * 0.34, height * 0.77, height / 500, t);
    palm(ctx, width * 0.67, height * 0.78, height / 590, -t);
  }
  ctx.restore();

  // A soft, warm flare and subtle horizon glow.
  const flare = ctx.createRadialGradient(width * 0.18, height * 0.18, 0, width * 0.18, height * 0.18, width * 0.55);
  flare.addColorStop(0, 'rgba(255,180,116,0.18)');
  flare.addColorStop(1, 'rgba(255,180,116,0)');
  ctx.fillStyle = flare;
  ctx.fillRect(0, 0, width, height);
}

const gtaViEffect: LyricRenderer = makeEffect({
  id: 'gta-vi',
  name: 'Vice City',
  category: 'Signature',
  description: 'Neon sunset lyric lettering with a bold white face, continuous dark and pink-purple outline, and oversized palm-filled backdrop type.',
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
      key: 'gtaBackdropText',
      label: 'Backdrop text',
      type: 'text',
      default: 'VI',
      hint: 'A short word or numeral behind the lyrics.',
      group: 'Backdrop',
    },
    {
      key: 'gtaPalms',
      label: 'Palm silhouettes',
      type: 'switch',
      default: true,
      group: 'Backdrop',
    },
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
    stage(scene, '#21133e');
    const backdropText = readString(scene.frame.config, 'gtaBackdropText', 'VI');
    const palms = scene.frame.config.gtaPalms !== false;
    drawBackdrop(scene, backdropText, palms);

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

    vignette(scene);
  },
});

export { gtaViEffect as GTA_VI_EFFECT };
