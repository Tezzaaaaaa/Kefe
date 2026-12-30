import { Badge } from '@/design/primitives';

export function KefeMusicPlayersLibraryPage() {
  return (
    <div className="mx-auto w-full min-w-0 max-w-[var(--page-max)] overflow-x-clip px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-9">
      <header className="border-b border-[var(--border-subtle)] pb-5">
        <p className="eyebrow">Library</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">MiniPlayers</h1>
          <Badge tone="outline">2 players</Badge>
        </div>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">Standalone listening experiences. Load a local audio track and play it directly inside Kefe.</p>
      </header>
      <section aria-label="Music player collection" className="mt-6 grid gap-5 xl:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div><h2 className="text-sm font-semibold text-[var(--text-primary)]">TC-90 Hi-Fi</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">A vintage-inspired turntable and stereo deck.</p></div>
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black"><iframe title="TC-90 Hi-Fi original player" src={`${import.meta.env.BASE_URL}footage/pages/tc-90-hi-fi.html`} className="block h-[760px] w-full border-0" allow="autoplay" /></div>
        </div>
        <div className="min-w-0 space-y-3">
          <div><h2 className="text-sm font-semibold text-[var(--text-primary)]">Motion Audio Visualiser</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">Vinyl-and-sleeve stage with a live audio-reactive display.</p></div>
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black"><iframe title="Motion Audio Visualiser" src={`${import.meta.env.BASE_URL}footage/pages/motion-audio-visualiser.html`} className="block h-[760px] w-full border-0" allow="autoplay; encrypted-media" /></div>
        </div>
      </section>
    </div>
  );
}
