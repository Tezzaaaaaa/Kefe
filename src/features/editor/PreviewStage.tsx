import * as React from 'react';
import { Maximize2, Minimize2, Scan } from 'lucide-react';
import type { ProjectDocument } from '@/domain/project';
import type { CompositionClock } from '@/engine/audio';
import { IconButton } from '@/design/primitives';
import { cn } from '@/lib/cn';
import { PreviewCanvas } from './PreviewCanvas';

interface PreviewStageProps {
  project: ProjectDocument;
  clock: CompositionClock;
  video: HTMLVideoElement | null;
  reduceMotion: boolean;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  resolution: { width: number; height: number } | null;
  safeArea: boolean;
  onToggleSafeArea: () => void;
  exporting: boolean;
}

const ASPECT: Record<ProjectDocument['aspect'], number> = {
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '1:1': 1,
};

/**
 * Fitted preview frame. The canvas is measured to preserve the exact output
 * aspect ratio at any viewport size; export never changes the visible box.
 */
export function PreviewStage({
  project,
  clock,
  video,
  reduceMotion,
  canvasRef,
  resolution,
  safeArea,
  onToggleSafeArea,
  exporting,
}: PreviewStageProps) {
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const frameRef = React.useRef<HTMLDivElement>(null);
  const [size, setSize] = React.useState({ width: 0, height: 0 });
  const [fullscreen, setFullscreen] = React.useState(false);

  const ratio = ASPECT[project.aspect];

  React.useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const measure = () => {
      const rect = wrapper.getBoundingClientRect();
      const availableWidth = Math.max(0, rect.width - 32);
      const availableHeight = Math.max(0, rect.height - 32);
      if (availableWidth < 10 || availableHeight < 10) return;
      const scale = Math.min(availableWidth / ratio, availableHeight);
      setSize({
        width: Math.max(1, Math.floor(ratio * scale)),
        height: Math.max(1, Math.floor(scale)),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [ratio]);

  React.useEffect(() => {
    const handler = () => setFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const toggleFullscreen = async () => {
    if (!frameRef.current) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await frameRef.current.requestFullscreen();
    } catch {
      /* Fullscreen can be blocked; the preview remains usable. */
    }
  };

  const hasLines = project.lyrics.lines.length > 0;
  const hasMedia = project.media !== null;

  return (
    <div ref={wrapperRef} className="stage-plane relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
      <div
        ref={frameRef}
        className={cn(
          'group/frame relative overflow-hidden bg-black shadow-md',
          fullscreen ? 'h-dvh w-screen' : 'rounded-[var(--r-sm)] border border-[var(--border-strong)]',
          exporting && 'ring-2 ring-[var(--brand)] ring-offset-2 ring-offset-[var(--bg-stage)]',
        )}
        style={fullscreen ? undefined : { width: size.width, height: size.height }}
      >
        <PreviewCanvas
          project={project}
          clock={clock}
          video={video}
          reduceMotion={reduceMotion}
          canvasRef={canvasRef}
          resolution={resolution}
        />

        {safeArea && !fullscreen ? (
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <div className="absolute inset-[5%] border border-dashed border-white/15" />
            <div className="absolute inset-[10%] border border-dashed border-white/10" />
            <div className="absolute top-1/2 left-0 h-px w-full bg-white/8" />
            <div className="absolute top-0 left-1/2 h-full w-px bg-white/8" />
            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-[var(--r-xs)] bg-black/55 px-1.5 py-0.5 text-2xs text-white/60">
              {project.aspect} · title-safe 90%
            </span>
          </div>
        ) : null}

        {!hasMedia && !hasLines ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="max-w-xs rounded-[var(--r-md)] border border-white/10 bg-black/45 px-3.5 py-2.5 text-center backdrop-blur-[2px]">
              <p className="text-xs font-medium text-white/80">Empty composition</p>
              <p className="mt-1 text-2xs leading-relaxed text-white/50">
                Import a track in Media, then add lyrics and choose a treatment. Without media the preview runs
                on a silent timeline.
              </p>
            </div>
          </div>
        ) : null}

        <div
          className={cn(
            'absolute right-2 bottom-2 flex items-center gap-1 opacity-0 transition-opacity duration-[var(--duration-fast)]',
            'group-hover/frame:opacity-100 focus-within:opacity-100',
            exporting && 'pointer-events-none',
          )}
        >
          <IconButton
            label={safeArea ? 'Hide safe area' : 'Show safe area'}
            icon={<Scan className="size-3.5" aria-hidden="true" />}
            size="icon-sm"
            variant="secondary"
            onClick={onToggleSafeArea}
            aria-pressed={safeArea}
            className="border-white/10 bg-black/45 text-white/80 hover:bg-black/70 hover:text-white"
          />
          <IconButton
            label={fullscreen ? 'Exit fullscreen' : 'Fullscreen preview'}
            icon={
              fullscreen ? (
                <Minimize2 className="size-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="size-3.5" aria-hidden="true" />
              )
            }
            size="icon-sm"
            variant="secondary"
            onClick={() => void toggleFullscreen()}
            className="border-white/10 bg-black/45 text-white/80 hover:bg-black/70 hover:text-white"
          />
        </div>

        {exporting ? (
          <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-[var(--r-full)] bg-black/65 px-2 py-1">
            <span className="size-1.5 animate-pulse rounded-full bg-[var(--brand)]" aria-hidden="true" />
            <span className="text-2xs font-medium text-white/85">Recording</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
