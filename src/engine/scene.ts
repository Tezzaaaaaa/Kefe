/**
 * Scene composition: the single place that defines layer order.
 *
 * background → visualiser → song intro (when active) → lyric treatment. Preview and export both call
 * `renderScene`, so what you see is what is recorded.
 */
import type { ProjectDocument } from '@/domain/project';
import type { AudioBands, FrameBase } from './contracts';
import { getBackground, getLyricEffect, getVisualiser } from './registries';
import { limitVisibleWords, resolveLyricView, visibleWordCount } from './text';
import { applyStageFinish } from './finish';
import { overVisualiser } from './backdrop';
import { applyDarkFade, darkFade } from './fade';
import { drawSongIntro } from './songIntro';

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

  const introActive = project.intro.enabled && state.timeSeconds < project.intro.durationSeconds;
  if (introActive) {
    drawSongIntro(ctx, width, height, state.timeSeconds, project.intro.durationSeconds, project.intro);
  }

  const effect = getLyricEffect(project.effect.id);
  if (effect && !introActive) {
    const line = resolveLyricView(
      project.lyrics.lines,
      project.lyrics.offsetMs,
      state.timeSeconds * 1000,
      state.durationSeconds * 1000,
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
    effect.draw({ ...base, ctx: effectCtx, config: project.effect.config, line });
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
