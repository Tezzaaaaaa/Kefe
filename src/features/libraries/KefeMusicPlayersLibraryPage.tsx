import * as React from 'react';
import { Disc3, Music2, Plus } from 'lucide-react';
import { Badge, Card, EmptyState } from '@/design/primitives';

export function KefeMusicPlayersLibraryPage() {
  return (
    <div className="mx-auto w-full max-w-[var(--page-max)] px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      <header className="border-b border-[var(--border-subtle)] pb-5">
        <p className="eyebrow">Library</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">Kefe Music Players</h1>
          <Badge tone="outline">New library</Badge>
        </div>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Standalone music-player experiences for listening, exploring artwork and enjoying audio-reactive playback.
          This collection is separate from Kefe’s in-project visualisers.
        </p>
      </header>

      <section aria-labelledby="music-player-collection" className="mt-6">
        <div className="mb-3 flex items-center gap-2">
          <Disc3 className="size-4 text-[var(--text-tertiary)]" aria-hidden="true" />
          <h2 id="music-player-collection" className="text-sm font-semibold text-[var(--text-primary)]">Player collection</h2>
        </div>
        <Card className="min-h-56">
          <EmptyState
            icon={<Music2 className="size-4" aria-hidden="true" />}
            title="Your music-player library is ready"
            description="Standalone player experiences will appear here as they are added to Kefe."
          />
        </Card>
      </section>
    </div>
  );
}
