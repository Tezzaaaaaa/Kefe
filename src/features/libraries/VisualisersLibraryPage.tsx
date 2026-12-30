import * as React from 'react';
import { AudioLines, Plus, SlidersHorizontal, GripVertical } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Input } from '@/design/primitives';
import { listVisualisers } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { RendererThumb } from './RendererThumb';
import { visualiserPreviewFrame } from './previewFrames';
import { useCreateCatalogueProject } from './useCreateCatalogueProject';
import { CategoryFilter } from './CategoryFilter';
import { useCatalogueOrder } from './useCatalogueOrder';
import { useDragAutoScroll } from './useDragAutoScroll';
import { byVisualiserRank } from './visualiserRank';

export function VisualisersLibraryPage() {
  ensureRenderersRegistered();
  const visualisers = byVisualiserRank(listVisualisers());
  const { ordered, move } = useCatalogueOrder(visualisers, 'kefe.visualisers.order.v2');
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [dropHint, setDropHint] = React.useState('');
  const lastDropPosition = React.useRef('');
  const autoScroll = useDragAutoScroll();
  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState('all');
  const { create, pending } = useCreateCatalogueProject();
  const categories = React.useMemo(() => [...new Set(visualisers.map((visualiser) => visualiser.category))].sort(), [visualisers]);
  const visible = ordered.filter((visualiser) => {
    const matchesQuery = `${visualiser.name} ${visualiser.description} ${visualiser.category}`.toLowerCase().includes(query.trim().toLowerCase());
    return matchesQuery && (category === 'all' || visualiser.category === category);
  });

  return (
    <div className="mx-auto w-full min-w-0 max-w-[var(--page-max)] overflow-x-clip px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-9">
      <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Library</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">Visualisers</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">Audio-reactive layers drawn between the background and the lyrics. Previews use a demo signal; in a project every scene is driven by a live analyser reading your track.</p>
        </div>
        <div className="relative w-full sm:w-64"><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter visualisers…" aria-label="Filter visualisers" /></div>
      </header>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <CategoryFilter label="Filter visualisers by category" categories={categories} value={category} onChange={setCategory} />
        <p className="text-2xs text-[var(--text-tertiary)]" aria-live="polite">{visible.length} of {visualisers.length} visualisers</p>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-2xs text-[var(--text-tertiary)]"><GripVertical className="size-3.5" aria-hidden="true" /> Drag a card: the list reorders live and a dashed placeholder marks the space it will claim. Changes save automatically on this device.</p>
      <p className="sr-only" aria-live="polite">{draggedId ? dropHint : ''}</p>
      {visible.length === 0 ? (
        <EmptyState className="mt-6" icon={<AudioLines className="size-4" aria-hidden="true" />} title="No visualisers match" description={`Nothing matches “${query}”. Try another word or category.`} action={<Button variant="secondary" onClick={() => { setQuery(''); setCategory('all'); }}>Clear filters</Button>} />
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((visualiser) => (
            <div key={visualiser.id} draggable onDragStart={(event) => { autoScroll.start(event.clientY); setDraggedId(visualiser.id); setDropHint('Choose a position'); lastDropPosition.current = ''; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', visualiser.id); }} onDragOver={(event) => { event.preventDefault(); autoScroll.update(event.clientY); event.dataTransfer.dropEffect = 'move'; const rect = event.currentTarget.getBoundingClientRect(); const after = event.clientY >= rect.top + rect.height / 2; const position = visualiser.id + ':' + after; setDropHint('Place ' + (visualisers.find((item) => item.id === draggedId)?.name ?? 'item') + (after ? ' after ' : ' before ') + visualiser.name); if (lastDropPosition.current !== position) { move(draggedId ?? event.dataTransfer.getData('text/plain'), visualiser.id, after); lastDropPosition.current = position; } }} onDrop={(event) => { event.preventDefault(); autoScroll.stop(); const rect = event.currentTarget.getBoundingClientRect(); move(draggedId ?? event.dataTransfer.getData('text/plain'), visualiser.id, event.clientY >= rect.top + rect.height / 2); setDraggedId(null); setDropHint(''); lastDropPosition.current = ''; }} onDragEnd={() => { autoScroll.stop(); setDraggedId(null); setDropHint(''); lastDropPosition.current = ''; }} className={`min-w-0 cursor-grab active:cursor-grabbing transition-opacity duration-150 ${draggedId === visualiser.id ? 'opacity-75' : ''}`}>
              {draggedId === visualiser.id ? (<div className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--accent)] bg-[var(--accent)]/10 p-5 text-center"><GripVertical className="size-5 text-[var(--accent)]" aria-hidden="true" /><span className="text-sm font-semibold text-[var(--text-primary)]">{visualiser.name}</span><span className="text-xs text-[var(--text-secondary)]">Drop to place here</span></div>) : (<Card className="flex min-w-0 flex-col overflow-hidden">
                <div className="bg-[#0b0b0e]"><RendererThumb draw={visualiserPreviewFrame(visualiser, 0)} label={`${visualiser.name} visualiser preview`} cycle={6} /></div>
                <div className="flex flex-1 flex-col gap-2 border-t border-[var(--border-subtle)] p-3.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-2"><GripVertical className="size-3.5 shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" /><h2 className="min-w-0 flex-1 break-words text-sm font-semibold text-[var(--text-primary)]">{visualiser.name}</h2><Badge tone="outline">{visualiser.category}</Badge></div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{visualiser.description}</p>
                  <p className="flex items-center gap-1.5 text-2xs text-[var(--text-tertiary)]"><SlidersHorizontal className="size-3" aria-hidden="true" />{visualiser.controls.length} controls</p>
                  <Button size="sm" variant="secondary" className="mt-auto justify-start" loading={pending === visualiser.id} onClick={() => void create(visualiser.id, `${visualiser.name} study`, { visualiser: { enabled: true, id: visualiser.id, config: { ...visualiser.defaultConfig } } })}><Plus className="size-3.5" aria-hidden="true" />Start a project with this visualiser</Button>
                </div>
              </Card>)}
            </div>
          ))}
        </div>
      )}
      <p className="mt-6 text-2xs leading-relaxed text-[var(--text-tertiary)]">With no audio attached a visualiser runs in an idle state. Import a track in a project's Media step to see its real response.</p>
    </div>
  );
}
