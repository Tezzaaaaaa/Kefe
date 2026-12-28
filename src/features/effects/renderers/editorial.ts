/** Editorial + cinematic treatments: Chains, Film Grain and Type Pair. */
import type { LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { applyCasing, drawTrackedText, fontSpec, withAlpha } from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';
import {
  drawAccentHalo,
  drawBlock,
  drawFrameMarks,
  drawStageScrim,
  easeInOutCubic,
  easeOutCubic,
  hashNoise,
  prepareLine,
  roundRectPath,
} from '../shared';


const filmGrain: LyricRenderer = {
  kind: 'lyric',
  id: 'film-grain',
  name: 'Film Grain',
  description: 'Vintage projected intertitles with gate weave, flicker, dust, scratches and light leaks.',
  category: 'Atmospheric',
  controls: [
    { key: 'letterbox', label: 'Letterbox', type: 'switch', default: true },
    { key: 'flicker', label: 'Flicker', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'dust', label: 'Dust & scratches', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.45, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'weave', label: 'Gate weave', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.4, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'leak', label: 'Light leak', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { letterbox: true, flicker: 0.35, dust: 0.45, weave: 0.4, leak: 0.35 },
  draw(frame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.72, maxLines: 3, sizeMultiplier: 0.86 });
    if (!prepared.visible) return;
    const { ctx, width, height, audio } = frame;
    const flicker = readNumber(frame.config, 'flicker', 0.35);
    const dust = readNumber(frame.config, 'dust', 0.45);
    const weave = readNumber(frame.config, 'weave', 0.4);
    const leak = readNumber(frame.config, 'leak', 0.35);
    const letterbox = readBoolean(frame.config, 'letterbox', true);
    const frameSeed = Math.floor(frame.time * 24);

    ctx.save();
    // Gate weave: tiny, unstable frame movement.
    if (weave > 0 && !frame.reduceMotion) {
      const dx = (hashNoise(frameSeed * 1.7) - 0.5) * weave * width * 0.004;
      const dy = (hashNoise(frameSeed * 2.9) - 0.5) * weave * height * 0.004;
      ctx.translate(dx, dy);
    }

    // Warm projected light falloff.
    const light = ctx.createRadialGradient(width * 0.5, height * 0.45, 0, width * 0.5, height * 0.45, Math.max(width, height) * 0.75);
    light.addColorStop(0, 'rgba(255, 244, 224, 0.08)');
    light.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = light;
    ctx.fillRect(-20, -20, width + 40, height + 40);

    const flickerValue = 1 - flicker * (0.25 + hashNoise(frameSeed) * 0.35);
    const fadeIn = easeOutCubic(prepared.elapsed / 0.5);
    const fadeOut = Math.max(0, Math.min(1, prepared.remaining / 0.45));
    ctx.globalAlpha = flickerValue * fadeIn * fadeOut;

    drawBlock(frame, prepared, {
      fill: '#f3ead8',
      alpha: 1,
      glow: { colour: 'rgba(255,240,210,0.5)', blur: prepared.layout.sizePx * 0.18 },
    });

    // A hairline underline under the intertitle.
    ctx.strokeStyle = 'rgba(243,234,216,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(width * 0.3, prepared.anchor + prepared.layout.totalHeight / 2 + prepared.layout.sizePx * 0.6);
    ctx.lineTo(width * 0.7, prepared.anchor + prepared.layout.totalHeight / 2 + prepared.layout.sizePx * 0.6);
    ctx.stroke();

    if (dust > 0.01) {
      for (let i = 0; i < Math.round(10 + dust * 40); i += 1) {
        const x = hashNoise(frameSeed * 3.1 + i * 1.7) * width;
        const y = hashNoise(frameSeed * 5.3 + i * 2.9) * height;
        const size = hashNoise(frameSeed + i) * width * 0.004 + 0.6;
        ctx.fillStyle = `rgba(255,250,240,${0.06 + hashNoise(frameSeed + i * 4.2) * 0.22 * dust})`;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
      }
      // Occasional vertical scratch.
      if (hashNoise(Math.floor(frame.time * 1.4)) > 0.55) {
        const x = hashNoise(Math.floor(frame.time * 1.4) + 4.2) * width;
        ctx.strokeStyle = `rgba(255,255,255,${0.05 + dust * 0.1})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (hashNoise(frameSeed) - 0.5) * 8, height);
        ctx.stroke();
      }
    }

    if (leak > 0.01) {
      const leakX = width * (0.15 + 0.1 * Math.sin(frame.time * 0.25));
      const gradient = ctx.createRadialGradient(leakX, height * 0.2, 0, leakX, height * 0.2, width * 0.55);
      gradient.addColorStop(0, `rgba(255, 170, 90, ${0.16 * leak * (0.7 + audio.level)})`);
      gradient.addColorStop(1, 'rgba(255,170,90,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(-20, -20, width + 40, height + 40);
    }

    ctx.restore();

    if (letterbox) {
      const barHeight = height * 0.075;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, barHeight);
      ctx.fillRect(0, height - barHeight, width, barHeight);
    }
  },
};

import { goldenHour, hatchSign } from './kineticType';
export const EDITORIAL_EFFECTS: LyricRenderer[] = [goldenHour, filmGrain, hatchSign];

