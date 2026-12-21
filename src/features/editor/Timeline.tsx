import * as React from 'react';
import type { LyricLine } from '@/domain/project';
import { formatClock } from '@/lib/format';
import { cn } from '@/lib/cn';

interface TimelineProps {
  duration: number;
  time: number;
  peaks: Float32Array | null;
  lines: LyricLine[];
  offsetMs: number;
  onSeek: (seconds: number) => void;
  disabled?: boolean;
}

/**
 * Seekable timeline: waveform, lyric markers and playhead.
 *
 * Rendered on canvas for the static layers, with a DOM playhead so the
 * high-frequency position update never re-renders the waveform.
 */
export function Timeline({ duration, time, peaks, lines, offsetMs, onSeek, disabled }: TimelineProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const measure = () => setWidth(container.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const height = 52;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const styles = getComputedStyle(document.documentElement);
    const border = styles.getPropertyValue('--border-subtle').trim() || '#232328';
    const tertiary = styles.getPropertyValue('--text-tertiary').trim() || '#74747f';
    const accent = styles.getPropertyValue('--brand').trim() || '#e5484d';

    // Ruler
    ctx.strokeStyle = border;
    ctx.fillStyle = tertiary;
    ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = 'top';
    const divisions = Math.max(2, Math.min(6, Math.floor(width / 140)));
    for (let i = 0; i <= divisions; i += 1) {
      const x = (i / divisions) * (width - 1) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 6);
      ctx.stroke();
      ctx.fillText(formatClock((i / divisions) * duration), Math.min(width - 34, x + 3), 8);
    }

    // Waveform or baseline
    const waveTop = 24;
    const waveHeight = height - waveTop - 2;
    if (peaks && peaks.length > 1) {
      ctx.fillStyle = tertiary;
      const barWidth = Math.max(1, width / peaks.length);
      for (let i = 0; i < peaks.length; i += 1) {
        const value = Math.max(0.02, peaks[i] ?? 0);
        const barHeight = value * waveHeight;
        const x = (i / peaks.length) * width;
        ctx.fillRect(x, waveTop + (waveHeight - barHeight) / 2, Math.max(0.6, barWidth - 0.6), barHeight);
      }
    } else {
      ctx.strokeStyle = border;
      ctx.beginPath();
      ctx.moveTo(0, waveTop + waveHeight / 2);
      ctx.lineTo(width, waveTop + waveHeight / 2);
      ctx.stroke();
    }

    // Lyric markers
    if (duration > 0) {
      for (const line of lines) {
        const position = (line.startMs + offsetMs) / 1000 / duration;
        if (position < 0 || position > 1) continue;
        const x = position * width;
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(x, waveTop - 2);
        ctx.lineTo(x, waveTop + 3);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }, [duration, lines, offsetMs, peaks, width]);

  const seekFromEvent = (clientX: number) => {
    const container = containerRef.current;
    if (!container || duration <= 0) return;
    const rect = container.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  const percent = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;

  return (
    <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 pt-2 pb-2.5">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="eyebrow">Timeline</span>
        <span className="numeric text-2xs text-[var(--text-tertiary)]">
          {lines.length > 0 ? `${lines.length} timed lines` : 'No timed lyrics'}
        </span>
      </div>
      <div
        ref={containerRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="Timeline position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(Math.min(time, duration))}
        aria-valuetext={`${formatClock(time)} of ${formatClock(duration)}`}
        aria-disabled={disabled || undefined}
        className={cn(
          'relative h-[52px] w-full touch-none rounded-[var(--r-sm)] outline-offset-2',
          disabled ? 'opacity-50' : 'cursor-pointer',
        )}
        onPointerDown={(event) => {
          if (disabled) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragging(true);
          seekFromEvent(event.clientX);
        }}
        onPointerMove={(event) => {
          if (disabled || !dragging) return;
          seekFromEvent(event.clientX);
        }}
        onPointerUp={(event) => {
          setDragging(false);
          event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === 'ArrowLeft') {
            event.preventDefault();
            onSeek(Math.max(0, time - (event.shiftKey ? 5 : 1)));
          } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            onSeek(Math.min(duration, time + (event.shiftKey ? 5 : 1)));
          } else if (event.key === 'Home') {
            event.preventDefault();
            onSeek(0);
          } else if (event.key === 'End') {
            event.preventDefault();
            onSeek(duration);
          }
        }}
      >
        <canvas ref={canvasRef} className="absolute inset-0" aria-hidden="true" />
        <div
          className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--playhead)]"
          style={{ left: `${percent}%` }}
          aria-hidden="true"
        >
          <span className="absolute -top-1 -left-[3px] size-[7px] rounded-full bg-[var(--playhead)]" />
        </div>
      </div>
    </div>
  );
}
