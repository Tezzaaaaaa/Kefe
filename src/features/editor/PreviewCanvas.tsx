import * as React from 'react';
import type { ProjectDocument } from '@/domain/project';
import type { CompositionClock } from '@/engine/audio';
import { renderScene } from '@/engine/scene';
import { ensureFontLoaded, fontStackFor } from '@/features/typography/fonts';
import { loadTreatmentFont } from '@/features/typography/treatmentFonts';

interface PreviewCanvasProps {
  project: ProjectDocument;
  clock: CompositionClock;
  video: HTMLVideoElement | null;
  reduceMotion: boolean;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  /** When set, the canvas backing store renders at export resolution. */
  resolution: { width: number; height: number } | null;
}

const MAX_PREVIEW_WIDTH = 2560;

/**
 * The single render surface for preview and export.
 *
 * `renderScene` is called once per animation frame with the live clock time and
 * analyser bands, so preview and recorded output share exactly the same code.
 */
export function PreviewCanvas({
  project,
  clock,
  video,
  reduceMotion,
  canvasRef,
  resolution,
}: PreviewCanvasProps) {
  const stateRef = React.useRef({ project, clock, video, reduceMotion, resolution });
  stateRef.current = { project, clock, video, reduceMotion, resolution };

  // Make sure the chosen family and the treatment's display face are
  // rasterisable before the next frame. Both are self-hosted, so this is a
  // local fetch; the draw loop keeps running and simply uses the
  // metric-matched fallback until the face arrives.
  React.useEffect(() => {
    void ensureFontLoaded(project.typography.familyId, project.typography.weight);
    void loadTreatmentFont(project.effect.id);
  }, [project.typography.familyId, project.typography.weight, project.effect.id]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let frame = 0;
    let disposed = false;

    const resize = () => {
      const state = stateRef.current;
      if (state.resolution) {
        if (canvas.width !== state.resolution.width || canvas.height !== state.resolution.height) {
          canvas.width = state.resolution.width;
          canvas.height = state.resolution.height;
        }
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.min(MAX_PREVIEW_WIDTH, Math.max(480, Math.round(rect.width * dpr)));
      const height = Math.max(270, Math.round((width * rect.height) / rect.width));
      if (Math.abs(canvas.width - width) > 1 || Math.abs(canvas.height - height) > 1) {
        canvas.width = width;
        canvas.height = height;
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const draw = () => {
      if (disposed) return;
      frame = requestAnimationFrame(draw);
      const state = stateRef.current;
      resize();

      const time = Math.min(state.clock.time(), state.clock.duration);
      if (state.video) {
        const video = state.video;
        if (Math.abs(video.currentTime - time) > 0.25 && !video.seeking && video.readyState >= 1) {
          try {
            video.currentTime = time;
          } catch {
            /* Seeking can fail while metadata is still loading. */
          }
        }
        if (state.clock.isPlaying() && video.paused) {
          void video.play().catch(() => undefined);
        } else if (!state.clock.isPlaying() && !video.paused) {
          video.pause();
        }
      }

      renderScene(ctx, canvas.width, canvas.height, {
        project: state.project,
        timeSeconds: time,
        durationSeconds: state.clock.duration,
        audio: state.clock.bands(),
        fontStack: fontStackFor(state.project.typography.familyId),
        video: state.video,
        reduceMotion: state.reduceMotion,
      });
    };

    frame = requestAnimationFrame(draw);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [canvasRef]);

  return (
    <canvas
      ref={canvasRef}
      className="block h-full w-full"
      aria-label={`Preview of ${project.name}`}
      role="img"
    />
  );
}

/** Render a single frame to a detached canvas, used for poster exports. */
export function renderPosterFrame(options: {
  project: ProjectDocument;
  timeSeconds: number;
  durationSeconds: number;
  width: number;
  height: number;
  video: HTMLVideoElement | null;
  reduceMotion: boolean;
}): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('This browser cannot create a 2D canvas.');
  renderScene(ctx, canvas.width, canvas.height, {
    project: options.project,
    timeSeconds: options.timeSeconds,
    durationSeconds: options.durationSeconds,
    audio: {
      level: 0,
      bass: 0,
      mid: 0,
      treble: 0,
      beat: 0,
      spectrum: new Array<number>(32).fill(0),
      wave: new Array<number>(128).fill(0.5),
    },
    fontStack: fontStackFor(options.project.typography.familyId),
    video: options.video,
    reduceMotion: options.reduceMotion,
  });
  return canvas;
}
