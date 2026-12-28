import type { LyricRenderer } from '@/engine/contracts';
import { withAlpha } from '@/engine/text';
import {
  charUnits,
  clamp,
  drawLine,
  drawUnit,
  easeOutCubic,
  hash,
  makeEffect,
  roundRect,
  vignette,
  type Scene,
} from './runtime';

const HAND = '"Caveat", "Waiting for the Sunrise", "Segoe Print", cursive';
const INK = '#172b3b';
const PAPER = '#f1e8d8';

function paperGrain(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  for (let i = 0; i < 1900; i += 1) {
    const x = hash(i * 17 + 3) * width;
    const y = hash(i * 31 + 11) * height;
    const alpha = 0.018 + hash(i * 7 + 19) * 0.035;
    ctx.fillStyle = i % 3 === 0 ? `rgba(77,58,39,${alpha})` : `rgba(255,255,255,${alpha})`;
    ctx.fillRect(x, y, 0.7 + hash(i * 13) * 1.4, 0.7 + hash(i * 23) * 1.2);
  }
}

function drawPaper(scene: Scene): void {
  const { ctx, width, height } = scene;
  const outer = ctx.createLinearGradient(0, 0, width, height);
  outer.addColorStop(0, '#18252a');
  outer.addColorStop(0.5, '#10191d');
  outer.addColorStop(1, '#202a29');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, width, height);

  const x = width * 0.065;
  const y = height * 0.075;
  const w = width * 0.87;
  const h = height * 0.85;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.42)';
  ctx.shadowBlur = width * 0.035;
  ctx.shadowOffsetY = height * 0.018;
  roundRect(ctx, x, y, w, h, Math.min(width, height) * 0.012);
  const stock = ctx.createLinearGradient(x, y, x + w, y + h);
  stock.addColorStop(0, '#fbf5e9');
  stock.addColorStop(0.55, PAPER);
  stock.addColorStop(1, '#e8dcc8');
  ctx.fillStyle = stock;
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRect(ctx, x, y, w, h, Math.min(width, height) * 0.012);
  ctx.clip();
  paperGrain(ctx, width, height);

  ctx.strokeStyle = 'rgba(91,75,55,0.22)';
  ctx.lineWidth = Math.max(0.7, width * 0.0009);
  roundRect(ctx, x + w * 0.025, y + h * 0.025, w * 0.95, h * 0.95, 3);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(164,87,75,0.22)';
  ctx.lineWidth = Math.max(0.8, width * 0.0011);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.115, y + h * 0.07);
  ctx.lineTo(x + w * 0.115, y + h * 0.93);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(75,102,116,0.075)';
  ctx.lineWidth = Math.max(0.6, width * 0.0007);
  for (let i = 1; i <= 8; i += 1) {
    const yy = y + h * (0.12 + i * 0.085);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.15, yy);
    ctx.lineTo(x + w * 0.94, yy);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(153,112,64,0.7)';
  ctx.lineWidth = Math.max(0.8, width * 0.0012);
  const cx = x + w * 0.91;
  const cy = y + h * 0.105;
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy);
  ctx.lineTo(cx + 7, cy);
  ctx.moveTo(cx, cy - 7);
  ctx.lineTo(cx, cy + 7);
  ctx.stroke();
  ctx.restore();
}

export const SCRAWL_EFFECT: LyricRenderer = makeEffect({
  id: 'scrawl',
  name: 'Scrawl',
  category: 'Signature',
  description: 'Expressive handwritten ink written onto tactile archival paper, with natural pen rhythm, a moving nib and a finished signature flourish.',
  font: HAND,
  weight: 500,
  casing: 'none',
  size: 0.205,
  maxWidth: 0.76,
  maxLines: 3,
  lineHeight: 1.18,
  tracking: 0.008,
  duration: 5.4,
  draw(scene) {
    const { ctx, width, height, t } = scene;
    drawPaper(scene);

    const chars = charUnits(scene);
    const total = chars.length;
    if (!total) return;

    const writeDuration = Math.min(3.8, Math.max(1.7, total * 0.052));
    const step = writeDuration / Math.max(1, total);
    let pen: (typeof chars)[number] | undefined;
    let progress = 0;

    for (const char of chars) {
      const local = clamp((t - char.index * step) / 0.22);
      if (local <= 0) continue;
      pen = char;
      progress = Math.max(progress, local);
      const settle = easeOutCubic(local);
      const wobble = (hash(char.index * 19 + 5) - 0.5) * 0.075;
      const lift = (1 - settle) * scene.sizePx * 0.1;
      drawUnit(
        scene,
        char,
        {
          alpha: Math.min(1, local * 1.35),
          dy: lift,
          rotate: wobble * (1 - settle * 0.55),
          blur: (1 - local) * scene.sizePx * 0.025,
        },
        () => {
          drawLine(scene, char.text, 0.55, 0.65, {
            fill: 'rgba(20,35,47,0.16)',
            tracking: 0,
          });
          drawLine(scene, char.text, 0, 0, {
            fill: INK,
            tracking: 0,
            shadow: { colour: 'rgba(22,37,48,0.12)', blur: scene.sizePx * 0.035, y: scene.sizePx * 0.012 },
          });
          if (char.text.trim() && char.index % 5 === 2) {
            ctx.fillStyle = withAlpha('#172b3b', 0.24);
            ctx.beginPath();
            ctx.arc(char.width * 0.28, scene.sizePx * 0.12, Math.max(0.45, scene.sizePx * 0.008), 0, Math.PI * 2);
            ctx.fill();
          }
        },
      );
    }

    if (pen && progress < 1 && !scene.reduced) {
      const x = pen.x + pen.width * 0.48;
      const y = pen.y - scene.sizePx * 0.18;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.55);
      ctx.fillStyle = '#263b48';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(scene.sizePx * 0.075, scene.sizePx * 0.22);
      ctx.lineTo(-scene.sizePx * 0.075, scene.sizePx * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b78a52';
      ctx.fillRect(-scene.sizePx * 0.018, scene.sizePx * 0.2, scene.sizePx * 0.036, scene.sizePx * 0.11);
      ctx.restore();
    }

    const flourish = easeOutCubic(clamp((t - writeDuration - 0.12) / 0.8));
    if (flourish > 0.001) {
      const lastLine = scene.lines.length - 1;
      const y = scene.anchor + (lastLine - (scene.lines.length - 1) / 2) * scene.lineHeightPx + scene.sizePx * 0.78;
      const span = Math.min(width * 0.52, Math.max(width * 0.22, scene.lines.reduce((max, line) => Math.max(max, line.length), 0) * scene.sizePx * 0.13));
      const x0 = width / 2 - span * 0.5;
      const length = span * flourish;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(23,43,59,0.82)';
      ctx.lineWidth = Math.max(1.1, scene.sizePx * 0.018);
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.quadraticCurveTo(x0 + length * 0.52, y + scene.sizePx * 0.12, x0 + length, y - scene.sizePx * 0.035);
      ctx.stroke();
      ctx.restore();
    }

    const sheen = ctx.createRadialGradient(width * 0.82, height * 0.16, 0, width * 0.82, height * 0.16, width * 0.62);
    sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);
    vignette(scene);
  },
});
