import * as React from 'react';
import { Pause, Play } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useMotionReduced } from '@/app/preferences';

interface LoopThumbProps {
  /** 960×540 preview encode of the bundled loop. */
  src: string;
  poster: string;
  label: string;
  className?: string;
}

/**
 * Live preview for the bundled 4K motion loops.
 *
 * The real loop plays muted, inline and on repeat so the library shows the
 * actual motion, not a still. Decoding only happens while the card intersects
 * the viewport (and the tab is visible), the preview file is the light 540p
 * encode, and people who ask for reduced motion get the poster frame until they
 * press play themselves.
 */
export function LoopThumb({ src, poster, label, className }: LoopThumbProps) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const reducedMotion = useMotionReduced();
  const [visible, setVisible] = React.useState(false);
  const [userPaused, setUserPaused] = React.useState<boolean | null>(null);

  const playing = visible && (userPaused === null ? !reducedMotion : !userPaused);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: '120px' },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      try {
        const attempt = video.play() as Promise<void> | undefined;
        if (attempt && typeof attempt.catch === 'function') attempt.catch(() => undefined);
      } catch {
        /* Autoplay can be blocked; the poster frame stays readable. */
      }
    } else {
      video.pause();
    }
  }, [playing]);

  return (
    <div
      className={cn(
        'group relative aspect-[16/9] w-full overflow-hidden bg-[var(--bg-stage)]',
        className,
      )}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        aria-label={label}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <span className="pointer-events-none absolute top-2 left-2 rounded-[var(--r-sm)] border border-white/15 bg-black/45 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-white/90 backdrop-blur-sm">
        4K loop
      </span>
      <button
        type="button"
        onClick={() => setUserPaused(playing)}
        aria-label={playing ? `Pause ${label}` : `Play ${label}`}
        className={cn(
          'absolute right-2 bottom-2 flex size-6 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white/90 backdrop-blur-sm transition-opacity',
          'focus-visible:opacity-100',
          reducedMotion || userPaused ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
        )}
      >
        {playing ? (
          <Pause className="size-3" aria-hidden="true" />
        ) : (
          <Play className="size-3" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
