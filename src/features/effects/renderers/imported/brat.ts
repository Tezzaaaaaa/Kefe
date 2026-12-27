/**
 * Brat lyric treatment — a clean Canvas2D recreation of Bratify's frame-based
 * generator: flat preset colour, lowercase Arial, soft type blur and hard
 * word/phrase cuts timed across the active lyric region.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { clamp, drawLine, makeEffect, readNumber, readString, type Scene } from './runtime';

const PALETTES: Record<string, { background: string; foreground: string }> = {
  green: { background: '#8ace00', foreground: '#000000' },
  black: { background: '#000000', foreground: '#ffffff' },
  white: { background: '#ffffff', foreground: '#000000' },
  pink: { background: '#ff006e', foreground: '#000000' },
  pumpkin: { background: '#ff6b35', foreground: '#000000' },
};

const bratEffect: LyricRenderer = makeEffect({
  id: 'brat',
  name: 'Brat',
  category: 'Signature',
  description:
    'The Bratify-style lyric treatment: solid colour fields, lowercase Arial, soft-focus type and word-by-word hard cuts synced to each lyric region.',
  font: 'Arial, Helvetica, sans-serif',
  weight: 700,
  casing: 'lower',
  size: 0.19,
  maxWidth: 0.92,
  maxLines: 4,
  lineHeight: 1.02,
  tracking: -0.035,
  duration: 4.2,
  controls: [
    {
      key: 'bratPalette',
      label: 'Colour preset',
      type: 'select',
      default: 'green',
      options: [
        { value: 'green', label: 'Classic green' },
        { value: 'black', label: 'Black' },
        { value: 'white', label: 'White' },
        { value: 'pink', label: 'Pink' },
        { value: 'pumpkin', label: 'Pumpkin' },
      ],
    },
    {
      key: 'bratWordsPerFrame',
      label: 'Words per frame',
      type: 'select',
      default: '1',
      options: [
        { value: '1', label: 'One word' },
        { value: '2', label: 'Two words' },
        { value: '3', label: 'Three words' },
        { value: 'all', label: 'Full line' },
      ],
      hint: 'Each frame is timed evenly across the active lyric line.',
    },
    {
      key: 'bratBlur',
      label: 'Text blur',
      type: 'slider',
      min: 0,
      max: 4,
      step: 0.1,
      default: 1.2,
      format: (value: number) => `${value.toFixed(1)} px`,
    },
  ],
  draw(scene: Scene) {
    const { ctx, width, height } = scene;
    const palette = PALETTES[readString(scene.frame.config, 'bratPalette', 'green')] ?? PALETTES.green!;
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, width, height);

    // Bratify uses discrete lyric frames rather than an animated entrance.
    // Kefe's active lyric progress supplies the timing, so playback and export
    // stay locked to the composition's existing lyric/audio timeline.
    const words = scene.lines.join(' ').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return;

    const setting = readString(scene.frame.config, 'bratWordsPerFrame', '1');
    const wordsPerFrame = setting === 'all' ? words.length : Math.max(1, Math.min(3, Number(setting) || 1));
    const frameCount = Math.ceil(words.length / wordsPerFrame);
    const lineDuration = Math.max(0.3, (scene.frame.line.endMs - scene.frame.line.startMs) / 1000);
    const holdShare = Math.min(0.75, readNumber(scene.frame.config, 'hold', 0.8) / lineDuration);
    const activeProgress = clamp(scene.frame.line.progress / Math.max(0.25, 1 - holdShare));
    const speed = Math.max(0.35, readNumber(scene.frame.config, 'speed', 1));
    const progress = clamp(activeProgress ** (1 / speed));
    const frameIndex = Math.min(frameCount - 1, Math.floor(progress * frameCount));
    const visible = words.slice(frameIndex * wordsPerFrame, (frameIndex + 1) * wordsPerFrame);
    const text = visible.join(' ');
    const blur = readNumber(scene.frame.config, 'bratBlur', 1.2);

    ctx.save();
    ctx.filter = blur > 0 ? `blur(${blur.toFixed(2)}px)` : 'none';
    drawLine(scene, text, width / 2, scene.anchor + scene.sizePx * 0.34, {
      fill: palette.foreground,
      tracking: scene.trackingPx,
      align: 'center',
    });
    ctx.restore();
  },
});

export { bratEffect as BRAT_EFFECT };
