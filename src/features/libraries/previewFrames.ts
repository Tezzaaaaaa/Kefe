/**
 * Frame builders for catalogue previews.
 *
 * These use the real renderers with a clearly-labelled demo line and an idle
 * signal. They are previews, not exports.
 */
import type { TypographySettings } from '@/domain/project';
import type { AudioBands, BackgroundRenderer, LyricRenderer, VisualiserRenderer } from '@/engine/contracts';
import type { LyricView } from '@/engine/contracts';
import { defaultTypography } from '@/domain/project';
import { fontStackFor } from '@/features/typography/fonts';
import { applyStageFinish } from '@/engine/finish';

const DEMO_LINE = 'Hold the light';
const DEMO_NEXT = 'until it answers';

function demoBands(time: number): AudioBands {
  const pulse = 0.35 + 0.35 * Math.sin(time * 2.2);
  const spectrum = Array.from({ length: 32 }, (_, index) => {
    const shape = Math.sin((index / 32) * Math.PI);
    return Math.max(0, shape * (0.25 + pulse * 0.55) * (0.6 + 0.4 * Math.sin(time * 1.7 + index * 0.5)));
  });
  return {
    level: 0.2 + pulse * 0.2,
    bass: 0.25 + pulse * 0.3,
    mid: 0.15 + pulse * 0.2,
    treble: 0.1 + pulse * 0.1,
    beat: Math.max(0, Math.sin(time * 3.1)) ** 8,
    spectrum,
    wave: Array.from({ length: 128 }, (_, index) => {
      const carrier = Math.sin(index * 0.17 + time * 2.4) * 0.62 + Math.sin(index * 0.43 - time * 1.3) * 0.24;
      const envelope = 0.55 + 0.45 * Math.sin((index / 128) * Math.PI);
      return 0.5 + carrier * envelope * (0.1 + pulse * 0.16);
    }),
  };
}

function demoLine(time: number, cycle: number): LyricView {
  const progress = (time % cycle) / cycle;
  return {
    text: DEMO_LINE,
    previousText: 'Static hum',
    nextText: DEMO_NEXT,
    index: 1,
    progress,
    startMs: 0,
    endMs: cycle * 1000,
    hasLyrics: true,
    upcoming: false,
  };
}

export function effectPreviewFrame(
  renderer: LyricRenderer,
  time: number,
  typography: TypographySettings = defaultTypography(),
) {
  return (ctx: CanvasRenderingContext2D, width: number, height: number, cycleTime: number) => {
    // The black stage `renderScene` starts from. Treatments that paint no stage
    // of their own would otherwise smear from one frame to the next.
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    renderer.draw({
      ctx,
      width,
      height,
      time: cycleTime + time,
      duration: 8,
      audio: demoBands(cycleTime),
      config: renderer.defaultConfig,
      typography,
      fontStack: fontStackFor(typography.familyId),
      video: null,
      reduceMotion: false,
      line: demoLine(cycleTime + time, 4),
    });
    const audio = demoBands(cycleTime);
    applyStageFinish(ctx, {
      width,
      height,
      time: cycleTime + time,
      reduceMotion: false,
      accent: typography.accentColor,
      level: audio.level,
    });
  };
}

export function backgroundPreviewFrame(renderer: BackgroundRenderer, time = 0) {
  return (ctx: CanvasRenderingContext2D, width: number, height: number, cycleTime: number) => {
    renderer.draw({
      ctx,
      width,
      height,
      time: cycleTime + time,
      duration: 10,
      audio: demoBands(cycleTime),
      config: renderer.defaultConfig,
      typography: defaultTypography(),
      fontStack: fontStackFor(defaultTypography().familyId),
      video: null,
      reduceMotion: false,
    });
    applyStageFinish(ctx, {
      width,
      height,
      time: cycleTime,
      reduceMotion: false,
      accent: defaultTypography().accentColor,
      level: demoBands(cycleTime).level,
    });
  };
}

export function visualiserPreviewFrame(renderer: VisualiserRenderer, time = 0) {
  return (ctx: CanvasRenderingContext2D, width: number, height: number, cycleTime: number) => {
    renderer.draw({
      ctx,
      width,
      height,
      time: cycleTime + time,
      duration: 10,
      audio: demoBands(cycleTime),
      config: renderer.defaultConfig,
      typography: defaultTypography(),
      fontStack: fontStackFor(defaultTypography().familyId),
      video: null,
      reduceMotion: false,
    });
    applyStageFinish(ctx, {
      width,
      height,
      time: cycleTime,
      reduceMotion: false,
      accent: defaultTypography().accentColor,
      level: demoBands(cycleTime).level,
    });
  };
}
