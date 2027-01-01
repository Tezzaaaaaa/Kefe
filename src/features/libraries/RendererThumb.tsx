import * as React from 'react';
import { cn } from '@/lib/cn';
import { useTreatmentFont } from '@/features/typography/useTreatmentFont';

interface RendererThumbProps {
  /** Draws one frame. `time` is a looping demo time in seconds. */
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number, time: number) => void;
  label: string;
  className?: string;
  /** Loop length in seconds. */
  cycle?: number;
  /**
   * Lyric treatment this thumbnail previews. When set, the treatment's display
   * font is fetched as soon as the card scrolls into view and the first frame
   * waits for it, so previews never flash a fallback face.
   */
  effectId?: string;
}

/**
 * Small live renderer preview used by the library pages.
 *
 * Animation only runs while the card is on screen and the tab is visible, keeps
 * a low pixel budget, and stops completely when unmounted — no background
 * renderers accumulate as the catalogue grows. Once a frame has been painted,
 * keep that canvas frame visible while off-screen instead of replacing it with
 * the loading placeholder during scroll.
 */
export function RendererThumb({ draw, label, className, cycle = 4, effectId }: RendererThumbProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = React.useState(false);
  const [hasRendered, setHasRendered] = React.useState(false);
  const hasRenderedRef = React.useRef(false);
  const drawRef = React.useRef(draw);
  drawRef.current = draw;

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof IntersectionObserver === 'undefined') {
      // Rare environments without the observer: render a still frame rather
      // than leaving the card permanently blank.
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: '80px' },
    );
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Load the treatment's display font only once the card is on screen.
  const fontReady = useTreatmentFont(effectId, visible);

  React.useEffect(() => {
    if (!visible || !fontReady) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    let frame = 0;
    let disposed = false;
    const start = performance.now();
    let lastDraw = 0;

    const loop = (now: number) => {
      if (disposed) return;
      frame = requestAnimationFrame(loop);
      if (document.hidden) return;
      // 20fps is enough for a thumbnail and keeps the grid light.
      if (now - lastDraw < 50) return;
      lastDraw = now;
      const time = ((now - start) / 1000) % cycle;
      drawRef.current(ctx, canvas.width, canvas.height, time);
      if (!hasRenderedRef.current) {
        hasRenderedRef.current = true;
        setHasRendered(true);
      }
    };
    frame = requestAnimationFrame(loop);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
    };
  }, [cycle, visible, fontReady]);

  return (
    <div className={cn('relative aspect-[16/9] w-full overflow-hidden bg-[var(--bg-stage)]', className)}>
      <canvas
        ref={canvasRef}
        width={640}
        height={360}
        className="absolute inset-0 h-full w-full"
        role="img"
        aria-label={label}
      />
      {!hasRendered ? (
        <span className="absolute inset-0 flex items-center justify-center text-2xs text-[var(--text-tertiary)]">
          Preview
        </span>
      ) : null}
    </div>
  );
}
