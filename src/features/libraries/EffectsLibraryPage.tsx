import * as React from 'react';
import { Plus, SlidersHorizontal, Type, GripVertical } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Input } from '@/design/primitives';
import { listLyricEffects } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { defaultTypography } from '@/domain/project';
import { RendererThumb } from './RendererThumb';
import { effectPreviewFrame } from './previewFrames';
import { useCreateCatalogueProject } from './useCreateCatalogueProject';
import { CategoryFilter } from './CategoryFilter';
import { useCatalogueOrder } from './useCatalogueOrder';
import { useDragAutoScroll } from './useDragAutoScroll';
import { SIGNATURE_PREMIUM_EFFECTS } from '@/features/effects/renderers/imported/premium';

const PREVIEW_TYPOGRAPHY = { ...defaultTypography(), sizePct: 7.2, weight: 600 };
const PREMIUM_TREATMENT_IDS = new Set(SIGNATURE_PREMIUM_EFFECTS.map((effect) => effect.id));

/** Keep the designated premium motion treatments ahead of the rest of the catalogue. */
export function prioritisePremiumTreatments<T extends { id: string; category: string }>(items: readonly T[], category: string): T[] {
  const premium = items.filter((effect) => PREMIUM_TREATMENT_IDS.has(effect.id));
  const remaining = items.filter((effect) => !PREMIUM_TREATMENT_IDS.has(effect.id));
  if (category !== 'all') return [...premium, ...remaining];
  return [
    ...premium,
    ...remaining.filter((effect) => effect.category !== 'LyricFX'),
    ...remaining.filter((effect) => effect.category === 'LyricFX'),
  ];
}

export function EffectsLibraryPage() {
  ensureRenderersRegistered();
  const effects = listLyricEffects();
  const { ordered, move } = useCatalogueOrder(effects, 'kefe.lyric-effects.order.v2');
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [dropHint, setDropHint] = React.useState('');
  const lastDropPosition = React.useRef('');
  const autoScroll = useDragAutoScroll();
  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState('all');
  const { create, pending } = useCreateCatalogueProject();

  const categories = React.useMemo(() => [...new Set(effects.map((effect) => effect.category))].sort(), [effects]);
  const filtered = ordered.filter((effect) => {
    const matchesQuery = `${effect.name} ${effect.description} ${effect.category}`.toLowerCase().includes(query.trim().toLowerCase());
    return matchesQuery && (category === 'all' || effect.category === category);
  });
  // Premium motion treatments lead every view; saved drag order is retained within each group.
  const visible = prioritisePremiumTreatments(filtered, category);

  return (
    <div className="mx-auto w-full max-w-[var(--page-max)] px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Library</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">Lyric treatments</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Each card is rendered live by the same engine that records your export, with a song title and artist shown in every preview. Previews use a demo lyric and default settings — every control is adjustable inside a project. In a project the treatment sits over your visualiser, so both animate together.
          </p>
        </div>
        <div className="relative w-full sm:w-64"><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter treatments…" aria-label="Filter treatments" /></div>
      </header>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <CategoryFilter label="Filter treatments by category" categories={categories} value={category} onChange={setCategory} />
        <p className="text-2xs text-[var(--text-tertiary)]" aria-live="polite">{visible.length} of {effects.length} treatments</p>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-2xs text-[var(--text-tertiary)]"><GripVertical className="size-3.5" aria-hidden="true" /> Drag a card: the list reorders live and a dashed placeholder marks the space it will claim. Changes save automatically on this device.</p>
      <p className="sr-only" aria-live="polite">{draggedId ? dropHint : ''}</p>
      {visible.length === 0 ? (
        <EmptyState className="mt-6" icon={<Type className="size-4" aria-hidden="true" />} title="No treatments match" description={`Nothing matches “${query}”. Try another word or category.`} action={<Button variant="secondary" onClick={() => { setQuery(''); setCategory('all'); }}>Clear filters</Button>} />
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((effect) => (
            <div key={effect.id} draggable onDragStart={(event) => { autoScroll.start(event.clientY); setDraggedId(effect.id); setDropHint('Choose a position'); lastDropPosition.current = ''; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', effect.id); }} onDragOver={(event) => { event.preventDefault(); autoScroll.update(event.clientY); event.dataTransfer.dropEffect = 'move'; const rect = event.currentTarget.getBoundingClientRect(); const after = event.clientY >= rect.top + rect.height / 2; const position = effect.id + ':' + after; setDropHint('Place ' + (effects.find((item) => item.id === draggedId)?.name ?? 'item') + (after ? ' after ' : ' before ') + effect.name); if (lastDropPosition.current !== position) { move(draggedId ?? event.dataTransfer.getData('text/plain'), effect.id, after); lastDropPosition.current = position; } }} onDrop={(event) => { event.preventDefault(); autoScroll.stop(); const rect = event.currentTarget.getBoundingClientRect(); move(draggedId ?? event.dataTransfer.getData('text/plain'), effect.id, event.clientY >= rect.top + rect.height / 2); setDraggedId(null); setDropHint(''); lastDropPosition.current = ''; }} onDragEnd={() => { autoScroll.stop(); setDraggedId(null); setDropHint(''); lastDropPosition.current = ''; }} className={`min-w-0 cursor-grab active:cursor-grabbing transition-opacity duration-150 ${draggedId === effect.id ? 'opacity-75' : ''}`}>
              {draggedId === effect.id ? (<div className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--accent)] bg-[var(--accent)]/10 p-5 text-center"><GripVertical className="size-5 text-[var(--accent)]" aria-hidden="true" /><span className="text-sm font-semibold text-[var(--text-primary)]">{effect.name}</span><span className="text-xs text-[var(--text-secondary)]">Drop to place here</span></div>) : (<Card className="flex min-w-0 flex-col overflow-hidden">
                <RendererThumb draw={effectPreviewFrame(effect, 0, PREVIEW_TYPOGRAPHY)} label={`${effect.name} treatment preview`} cycle={effect.previewCycle ?? 4} />
                <div className="flex flex-1 flex-col gap-2 border-t border-[var(--border-subtle)] p-3.5">
                  <div className="flex items-center gap-2"><GripVertical className="size-3.5 shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" /><h2 className="text-sm font-semibold text-[var(--text-primary)]">{effect.name}</h2><Badge tone="outline">{effect.category}</Badge></div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{effect.description}</p>
                  <p className="flex items-center gap-1.5 text-2xs text-[var(--text-tertiary)]"><SlidersHorizontal className="size-3" aria-hidden="true" />{effect.controls.length} controls · shared typography</p>
                  <Button size="sm" variant="secondary" className="mt-auto justify-start" loading={pending === effect.id} onClick={() => void create(effect.id, `${effect.name} study`, { effect: { id: effect.id, config: { ...effect.defaultConfig } } })}><Plus className="size-3.5" aria-hidden="true" />Start a project with this treatment</Button>
                </div>
              </Card>)}
            </div>
          ))}
        </div>
      )}
      <p className="mt-6 text-2xs leading-relaxed text-[var(--text-tertiary)]">Previews animate on an idle demo signal. In a project, treatments react to the imported track through a live Web Audio analyser.</p>
    </div>
  );
}
