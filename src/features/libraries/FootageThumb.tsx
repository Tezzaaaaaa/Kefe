import { ExternalLink, MonitorPlay } from 'lucide-react';
import { loopMediaUrl, pageMediaUrl, type FootageEntry } from '@/features/backgrounds/footageCatalog';
import { getBackground } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { useMotionReduced } from '@/app/preferences';
import { cn } from '@/lib/cn';
import { LoopThumb } from './LoopThumb';
import { RendererThumb } from './RendererThumb';
import { backgroundPreviewFrame } from './previewFrames';

/** Deterministic hue per entry id so external tiles are stable across visits. */
export function hueFor(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return hash % 360;
}

/**
 * Honest stand-in for entries whose media lives on Pexels: a labelled
 * category tile — never a fabricated preview of a clip we cannot show.
 */
export function ExternalTile({ entry }: { entry: FootageEntry }) {
  const hue = hueFor(entry.id);
  return (
    <div
      role="img"
      aria-label={`External collection: ${entry.title}`}
      className="relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden"
      style={{
        background: `linear-gradient(135deg, hsl(${hue} 42% 18%), hsl(${(hue + 36) % 360} 48% 9%))`,
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'repeating-linear-gradient(115deg, transparent 0 14px, rgba(255,255,255,0.05) 14px 15px)',
        }}
      />
      <div className="relative flex flex-col items-center gap-1.5 px-4 text-center">
        <ExternalLink className="size-5 text-white/70" aria-hidden="true" />
        <span className="text-2xs font-medium text-white/85">{entry.category}</span>
        <span className="text-[10px] uppercase tracking-[0.14em] text-white/45">External collection</span>
      </div>
    </div>
  );
}

/**
 * A live example of a bundled page, embedded straight from the HTML file that
 * ships with the app — the card shows the page actually running. Pointer
 * events pass through, so the card stays clickable and the "Open live page"
 * link is where you go to interact.
 */
export function PageFrame({ src, label, className }: { src: string; label: string; className?: string }) {
  return (
    <div className={cn('group relative aspect-[16/9] w-full overflow-hidden bg-[var(--bg-stage)]', className)}>
      <iframe
        src={src}
        title={label}
        loading="lazy"
        className="pointer-events-none absolute inset-0 h-full w-full border-0"
      />
      <span className="pointer-events-none absolute top-2 left-2 rounded-[var(--r-sm)] border border-white/15 bg-black/45 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-white/90 backdrop-blur-sm">
        Live page
      </span>
    </div>
  );
}

/**
 * Static stand-in for bundled live pages, used when reduced motion is on (and
 * as a fallback): a labelled tile — never a fabricated preview.
 */
export function PageTile({ entry }: { entry: FootageEntry }) {
  const hue = hueFor(entry.id);
  return (
    <div
      role="img"
      aria-label={`Bundled live page: ${entry.title}`}
      className="relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden"
      style={{
        background: `linear-gradient(135deg, hsl(${hue} 44% 17%), hsl(${(hue + 42) % 360} 50% 9%))`,
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'repeating-linear-gradient(115deg, transparent 0 14px, rgba(255,255,255,0.05) 14px 15px)',
        }}
      />
      <div className="relative flex flex-col items-center gap-1.5 px-4 text-center">
        <MonitorPlay className="size-5 text-white/70" aria-hidden="true" />
        <span className="text-2xs font-medium text-white/85">{entry.category}</span>
        <span className="text-[10px] uppercase tracking-[0.14em] text-white/45">Live page</span>
      </div>
    </div>
  );
}

/** The right preview for an entry: live loop, procedural canvas, live page frame, or external tile. */
export function EntryThumb({ entry }: { entry: FootageEntry }) {
  ensureRenderersRegistered();
  const motionReduced = useMotionReduced();
  if (entry.loopSlug) {
    return (
      <LoopThumb
        src={loopMediaUrl(entry.loopSlug, 'preview')}
        poster={loopMediaUrl(entry.loopSlug, 'poster')}
        label={`${entry.title} preview`}
      />
    );
  }
  const preset = entry.presetId ? getBackground(entry.presetId) : null;
  if (preset) {
    return (
      <RendererThumb
        draw={backgroundPreviewFrame(preset)}
        label={`Procedural ${entry.title} preview`}
        cycle={9}
      />
    );
  }
  if (entry.kind === 'page' && entry.pageSlug) {
    const label = `${entry.title} live example`;
    return motionReduced ? (
      <PageTile entry={entry} />
    ) : (
      <PageFrame src={pageMediaUrl(entry.pageSlug)} label={label} />
    );
  }
  return <ExternalTile entry={entry} />;
}
