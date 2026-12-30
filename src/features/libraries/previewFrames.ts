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
import { ensureStackLoaded, fontStackFor } from '@/features/typography/fonts';
import { applyStageFinish } from '@/engine/finish';
import { applyDarkFade, darkFade } from '@/engine/fade';
import { overVisualiser } from '@/engine/backdrop';

const DEMO_LINE = 'Hold the light';
const DEMO_NEXT = 'until it answers';
/** Prior lines the demo stage shows stack-aware treatments, as on a real pad. */
const DEMO_HISTORY = ['a note in the margin', 'some static hum', 'the room goes quiet', 'and the tape runs on'].map((text, index) => ({
  text,
  startMs: index * -2000,
  endMs: (index + 1) * -2000,
}));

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
    history: DEMO_HISTORY,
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
  visualiser?: { renderer: VisualiserRenderer; config: Record<string, string | number | boolean>; enabled: boolean },
) {
  const projectStack = fontStackFor(typography.familyId);
  ensureStackLoaded(renderer.fontStack ?? projectStack);
  return (ctx: CanvasRenderingContext2D, width: number, height: number, cycleTime: number) => {
    // The demo stage: a posh, period-quiet backdrop for treatments that paint
    // no stage of their own — deep ink, a whisper of warm sheen and a hairline
    // frame, kept faint enough to never outweigh the lyric type itself.
    const bg = ctx.createRadialGradient(width * 0.38, height * 0.3, 0, width * 0.5, height * 0.5, Math.hypot(width, height) * 0.72);
    bg.addColorStop(0, '#191b22');
    bg.addColorStop(0.55, '#101218');
    bg.addColorStop(1, '#0a0b0f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    const inset = Math.max(6, Math.round(width * 0.022));
    ctx.strokeStyle = 'rgba(201,164,92,0.16)';
    ctx.lineWidth = Math.max(1, Math.round(width * 0.0016));
    ctx.strokeRect(inset + 0.5, inset + 0.5, width - inset * 2 - 1, height - inset * 2 - 1);
    // Corner ticks: a nod to period print framing, deliberately quiet.
    const tick = Math.round(width * 0.014);
    ctx.strokeStyle = 'rgba(201,164,92,0.3)';
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of [
      [inset, inset, 1, 1],
      [width - inset, inset, -1, 1],
      [inset, height - inset, 1, -1],
      [width - inset, height - inset, -1, -1],
    ] as const) {
      ctx.moveTo(cx, cy + dy * tick);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * tick, cy);
    }
    ctx.stroke();
    const sheen = ctx.createRadialGradient(width * 0.2, height * 0.08, 0, width * 0.2, height * 0.08, width * 0.55);
    sheen.addColorStop(0, 'rgba(232,210,160,0.07)');
    sheen.addColorStop(1, 'rgba(232,210,160,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);
    const audio = demoBands(cycleTime);
    if (visualiser?.enabled) {
      visualiser.renderer.draw({
        ctx,
        width,
        height,
        time: cycleTime + time,
        duration: 8,
        audio,
        config: visualiser.config,
        typography,
        fontStack: projectStack,
        video: null,
        reduceMotion: false,
      });
      applyDarkFade(ctx, width, height, darkFade(visualiser.config));
    }
    const effectCtx = visualiser?.enabled ? overVisualiser(ctx, width, height) : ctx;
    renderer.draw({
      ctx: effectCtx,
      width,
      height,
      time: cycleTime + time,
      duration: 8,
      audio,
      config: renderer.defaultConfig,
      typography,
      fontStack: projectStack,
      video: null,
      reduceMotion: false,
      line: demoLine(cycleTime + time, renderer.previewCycle ?? 4),
    });
    if (!renderer.openingCard) {
      // Every treatment preview is presented as a real song card, not an anonymous lyric demo.
      // Keep the track identity separate from the animated lyric renderer so every style
      // demonstrates how it sits within a complete music-video composition.
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = Math.max(4, width * 0.008);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = `600 ${Math.max(10, width * 0.018)}px ui-sans-serif, system-ui, sans-serif`;
      ctx.fillText('M83', width * 0.055, height * 0.075);
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.font = `500 ${Math.max(9, width * 0.014)}px ui-sans-serif, system-ui, sans-serif`;
      ctx.fillText('MIDNIGHT CITY', width * 0.055, height * 0.125);
      ctx.restore();
      }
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
