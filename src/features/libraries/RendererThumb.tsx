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
  /**
   * Size the drawing buffer to the box's real pixel size (device pixel ratio
   * aware) instead of the fixed 640×360 thumbnail buffer. A number caps the
   * buffer width in pixels (default 1280). Used where a preview is shown large.
   */
  crisp?: boolean | number;
  /** Frames per second while on screen. Defaults to 20. */
  fps?: number;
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
export function RendererThumb({ draw, label, className, cycle = 4, effectId, crisp = false, fps = 20 }: RendererThumbProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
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

  // Crisp mode keeps the drawing buffer matched to the rendered size so large
  // previews stay sharp on high-density screens without oversizing the buffer.
  React.useEffect(() => {
    if (!crisp) return;
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const sync = () => {
      const cssWidth = wrap.clientWidth;
      if (!cssWidth) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cap = typeof crisp === 'number' ? crisp : 1280;
      const width = Math.min(cap, Math.round(cssWidth * dpr));
      const height = Math.round((width * 9) / 16);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(sync);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [crisp]);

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
      if (now - lastDraw < 1000 / fps) return;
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
  }, [cycle, visible, fontReady, fps]);

  return (
    <div ref={wrapRef} className={cn('relative aspect-[16/9] w-full overflow-hidden bg-[var(--bg-stage)]', className)}>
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
