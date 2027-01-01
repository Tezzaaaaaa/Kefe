/**
 * Brat lyric treatment — frame-based Bratify recreation.
 *
 * Each lyric line is split into discrete text frames. Frame boundaries are
 * deterministic and shared by preview and export; optional weight and colour
 * sequences let each word/phrase have its own timing and palette.
 */
import { readNumber, readString, type LyricRenderer } from '@/engine/contracts';
import { clamp, drawLine, makeEffect, type Scene } from './runtime';
import { radialPool, shadeHex } from '../../premiumFinish';

const PALETTES: Record<string, { background: string; foreground: string }> = {
  green: { background: '#8ace00', foreground: '#000000' },
  black: { background: '#000000', foreground: '#ffffff' },
  white: { background: '#ffffff', foreground: '#000000' },
  pink: { background: '#ff006e', foreground: '#000000' },
  pumpkin: { background: '#ff6b35', foreground: '#000000' },
};

const PRESETS = Object.keys(PALETTES);

function sequence(value: string, fallback: string): string[] {
  const entries = value.split(/[,\n]+/).map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  return entries.length ? entries : [fallback];
}

function frameAt(progress: number, weights: number[]): { index: number; local: number } {
  const safe = weights.map((weight) => (Number.isFinite(weight) && weight > 0 ? weight : 1));
  const total = safe.reduce((sum, weight) => sum + weight, 0);
  let cursor = clamp(progress) * total;
  for (let index = 0; index < safe.length; index += 1) {
    const weight = safe[index] ?? 1;
    if (cursor < weight || index === safe.length - 1) {
      return { index, local: clamp(cursor / weight) };
    }
    cursor -= weight;
  }
  return { index: safe.length - 1, local: 1 };
}

const bratEffect: LyricRenderer = makeEffect({
  id: 'brat',
  name: 'Brat',
  category: 'Typography',
  description:
    'Bratify-inspired word-frame lyrics: lowercase soft-focus type, flat colour presets and individually weighted frame timing.',
  font: 'Arial, Helvetica, sans-serif',
  weight: 700,
  casing: 'lower',
  size: 0.19,
  maxWidth: 0.94,
  maxLines: 4,
  lineHeight: 1,
  tracking: -0.045,
  duration: 4.2,
  controls: [
    {
      key: 'bratPalette',
      label: 'Default colour',
      type: 'select',
      default: 'green',
      options: PRESETS.map((value) => ({ value, label: value[0]!.toUpperCase() + value.slice(1) })),
      group: 'Frame styling',
    },
    {
      key: 'bratFrameColours',
      label: 'Colours per frame',
      type: 'text',
      default: 'green',
      hint: 'Comma-separated presets, in frame order. Example: green, pink, green, black. The last colour repeats.',
      group: 'Frame styling',
    },
    {
      key: 'bratCasing',
      label: 'Letter case',
      type: 'select',
      default: 'lower',
      options: [
        { value: 'lower', label: 'Lowercase' },
        { value: 'keep', label: 'Keep typed case' },
        { value: 'upper', label: 'Uppercase' },
      ],
      group: 'Frame styling',
    },
    {
      key: 'bratWordsPerFrame',
      label: 'Words per frame',
      type: 'select',
      default: '1',
      options: [
        { value: '1', label: 'One word (Bratify default)' },
        { value: '2', label: 'Two words' },
        { value: '3', label: 'Three words' },
        { value: 'all', label: 'Full line' },
      ],
      group: 'Frame timing',
    },
    {
      key: 'bratFrameWeights',
      label: 'Frame timing weights',
      type: 'text',
      default: '1',
      hint: 'Optional comma-separated duration weights. Example: 1, 1.5, 0.75 gives the second frame 50% longer.',
      group: 'Frame timing',
    },
    {
      key: 'bratBlur',
      label: 'Text blur',
      type: 'slider',
      min: 0,
      max: 5,
      step: 0.1,
      default: 1.25,
      format: (value: number) => `${value.toFixed(1)} px`,
      group: 'Frame styling',
    },
  ],
  draw(scene: Scene) {
    const { ctx, width, height } = scene;
    const defaultPalette = readString(scene.frame.config, 'bratPalette', 'green');
    const paletteNames = sequence(readString(scene.frame.config, 'bratFrameColours', defaultPalette), defaultPalette);
    const setting = readString(scene.frame.config, 'bratWordsPerFrame', '1');
    const casing = readString(scene.frame.config, 'bratCasing', 'lower');
    const words = scene.frame.line.text.trim().split(/\s+/).filter(Boolean);
    if (!words.length) return;

    const wordsPerFrame = setting === 'all' ? words.length : Math.max(1, Math.min(3, Number(setting) || 1));
    const frames: string[] = [];
    for (let index = 0; index < words.length; index += wordsPerFrame) {
      frames.push(words.slice(index, index + wordsPerFrame).join(' '));
    }

    let frameMap: Record<string, Array<{ colour?: string; weight?: number }>> = {};
    try {
      const parsed: unknown = JSON.parse(readString(scene.frame.config, 'bratFrameMap', '{}'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        frameMap = parsed as Record<string, Array<{ colour?: string; weight?: number }>>;
      }
    } catch {
      frameMap = {};
    }
    const lineFrames = Array.isArray(frameMap[String(scene.frame.line.index)]) ? frameMap[String(scene.frame.line.index)]! : [];
    const configuredWeights = sequence(readString(scene.frame.config, 'bratFrameWeights', '1'), '1')
      .map((entry) => Number(entry));
    const weights = frames.map((_, index) => lineFrames[index]?.weight ?? configuredWeights[index] ?? configuredWeights[configuredWeights.length - 1] ?? 1);
    const { index: frameIndex } = frameAt(scene.frame.line.progress, weights);
    const paletteName = lineFrames[frameIndex]?.colour ?? paletteNames[frameIndex] ?? paletteNames[paletteNames.length - 1] ?? defaultPalette;
    const palette = PALETTES[paletteName] ?? PALETTES[defaultPalette] ?? PALETTES.green!;
    const rawText = frames[frameIndex] ?? frames[0] ?? '';
    const text = casing === 'upper' ? rawText.toUpperCase() : casing === 'keep' ? rawText : rawText.toLowerCase();

    // Flat Brat colour, gently pooled so the frame feels lit rather than dead.
    radialPool(ctx, width, height, [
      [0, shadeHex(palette.background, 0.08)],
      [0.55, palette.background],
      [1, shadeHex(palette.background, -0.10)],
    ], 0.5, 0.46, 0.85);

    const blur = readNumber(scene.frame.config, 'bratBlur', 1.25);
    const measured = ctx.measureText(text).width;
    const fit = measured > width * 0.92 ? (width * 0.92) / measured : 1;
    const fittedScene = fit < 1 ? { ...scene, sizePx: scene.sizePx * fit, trackingPx: scene.trackingPx * fit } : scene;

    ctx.save();
    ctx.filter = blur > 0 ? `blur(${blur.toFixed(2)}px)` : 'none';
    drawLine(fittedScene, text, width / 2, height / 2 + fittedScene.sizePx * 0.34, {
      fill: palette.foreground,
      tracking: fittedScene.trackingPx,
      align: 'center',
    });
    ctx.restore();
  },
});

export { bratEffect as BRAT_EFFECT };
