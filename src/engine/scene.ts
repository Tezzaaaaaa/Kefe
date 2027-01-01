/**
 * Scene composition: the single place that defines layer order.
 *
 * background → visualiser → selected lyric treatment (including its own title opening). Preview and export both call
 * `renderScene`, so what you see is what is recorded.
 */
import type { ProjectDocument } from '@/domain/project';
import type { AudioBands, FrameBase } from './contracts';
import { getBackground, getLyricEffect, getVisualiser } from './registries';
import { limitVisibleWords, resolveLyricView, visibleWordCount } from './text';
import { applyStageFinish } from './finish';
import { overVisualiser } from './backdrop';
import { applyDarkFade, darkFade } from './fade';
import { drawKineticMotion, getKineticMotion, getMotionSurface } from './motions';
import { readNumber } from './contracts';

export interface SceneState {
  project: ProjectDocument;
  timeSeconds: number;
  durationSeconds: number;
  audio: AudioBands;
  fontStack: string;
  video: HTMLVideoElement | null;
  reduceMotion: boolean;
}

export function renderScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: SceneState,
): void {
  const { project } = state;
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  const base: FrameBase = {
    ctx,
    width,
    height,
    time: state.timeSeconds,
    duration: state.durationSeconds,
    audio: state.audio,
    config: {},
    typography: project.typography,
    fontStack: state.fontStack,
    video: state.video,
    reduceMotion: state.reduceMotion,
  };

  const background = getBackground(project.background.id);
  if (background) {
    ctx.save();
    background.draw({ ...base, config: project.background.config });
    ctx.restore();
  }

  let visualiserPainted = false;
  if (project.visualiser.enabled) {
    const visualiser = getVisualiser(project.visualiser.id);
    if (visualiser) {
      ctx.save();
      visualiser.draw({ ...base, config: project.visualiser.config });
      // Fade the visualiser towards black so type painted over it stays legible.
      applyDarkFade(ctx, width, height, darkFade(project.visualiser.config));
      ctx.restore();
      visualiserPainted = true;
    }
  }

  const effect = getLyricEffect(project.effect.id);
  if (effect) {
    const openingDuration = effect.openingCard ? readNumber(project.effect.config, 'introDuration', 4) : 0;
    const lyricTime = Math.max(0, state.timeSeconds - openingDuration);
    const line = resolveLyricView(
      project.lyrics.lines,
      project.lyrics.offsetMs,
      lyricTime * 1000,
      Math.max(0, state.durationSeconds - openingDuration) * 1000,
    );
    // Word-synced karaoke treatments highlight individual words against the
    // line's own timing, so they need the whole line rather than the moving
    // words-on-screen window.
    if (!effect.wordSync) {
      line.text = limitVisibleWords(line.text, visibleWordCount(project.effect.config), line.progress);
    }
    // A treatment's own dark fade dims whatever sits beneath it (backdrop or
    // visualiser) before its type is painted on top.
    applyDarkFade(ctx, width, height, darkFade(project.effect.config));
    // With a visualiser underneath, the treatment keeps its type and
    // textures but drops its own opaque poster stage so the visualiser shows.
    const effectCtx = visualiserPainted ? overVisualiser(ctx, width, height) : ctx;
    ctx.save();
    const motion = getKineticMotion(project.effect.motionId);
    const surface = motion ? getMotionSurface(width, height) : null;
    if (motion && surface) {
      // Optional kinetic motion: render the treatment to its surface (with
      // the same frame it would normally receive), then draw it back through
      // the motion lifecycle. The treatment's look is untouched; only how
      // the finished layer moves, masks and pulses changes.
      surface.ctx.setTransform(1, 0, 0, 1, 0, 0);
      surface.ctx.globalAlpha = 1;
      surface.ctx.globalCompositeOperation = 'source-over';
      surface.ctx.clearRect(0, 0, width, height);
      const surfaceCtx = visualiserPainted ? overVisualiser(surface.ctx, width, height) : surface.ctx;
      effect.draw({ ...base, ctx: surfaceCtx, config: project.effect.config, line });
      drawKineticMotion(
        ctx,
        surface.canvas,
        motion,
        {
          elapsed: Math.max(0, lyricTime - line.startMs / 1000),
          progress: line.progress,
          audio: state.audio,
          reduceMotion: state.reduceMotion,
          config: project.effect.motionConfig ?? {},
        },
        width,
        height,
      );
    } else {
      effect.draw({ ...base, ctx: effectCtx, config: project.effect.config, line });
    }
    ctx.restore();
  }

  applyStageFinish(ctx, {
    width,
    height,
    time: state.timeSeconds,
    reduceMotion: state.reduceMotion,
    accent: project.typography.accentColor,
    level: state.audio.level,
  });

  ctx.restore();
}
