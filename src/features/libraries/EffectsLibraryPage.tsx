import * as React from 'react';
import { GripVertical, Search, SlidersHorizontal, Type } from 'lucide-react';
import { Badge, Button, Dialog, DialogContent, DialogDescription, DialogTitle, EmptyState, Input, Kbd, Select } from '@/design/primitives';
import { listLyricEffects } from '@/engine/registries';
import type { LyricRenderer } from '@/engine/contracts';
import { ensureRenderersRegistered } from '@/features/registry';
import { defaultTypography } from '@/domain/project';
import { useCatalogueOrder } from './useCatalogueOrder';
import { useDragAutoScroll } from './useDragAutoScroll';
import { useCreateCatalogueProject } from './useCreateCatalogueProject';
import { SIGNATURE_PREMIUM_EFFECTS } from '@/features/effects/renderers/imported/premium';
import { EffectTile } from './EffectTile';
import { EffectDetailDialog } from './EffectDetailDialog';
import { EffectsLibraryFilters, EMPTY_FACET_SELECTION, type FacetSelection } from './EffectsLibraryFilters';
import { SampleTextControl } from './SampleTextControl';
import {
  FACET_KEYS,
  TAG_FACET_KEYS,
  effectAddedOn,
  effectFacets,
  type EffectFacets,
  type FacetKey,
  type TagFacetKey,
} from './effectCatalogueMeta';
import { recordEffectUse, useRecentEffectIds, useSampleText } from './libraryPreferences';

const PREVIEW_TYPOGRAPHY = { ...defaultTypography(), sizePct: 7.2, weight: 600 };
const PREMIUM_TREATMENT_IDS = new Set(SIGNATURE_PREMIUM_EFFECTS.map((effect) => effect.id));
const GROUP_STORAGE_KEY = 'kefe.lyric-effects.groups.v1';

type SortKey = 'featured' | 'newest' | 'az' | 'recent';
const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'featured', label: 'Featured' },
  { value: 'newest', label: 'Newest' },
  { value: 'az', label: 'A–Z' },
  { value: 'recent', label: 'Recently used' },
];

type TreatmentGroupState = { groups: string[]; assignments: Record<string, string>; order: string[] };

function readTreatmentGroups(): TreatmentGroupState {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(GROUP_STORAGE_KEY) ?? '{}');
    if (!value || typeof value !== 'object') return { groups: [], assignments: {}, order: [] };
    const state = value as Partial<TreatmentGroupState>;
    return {
      groups: Array.isArray(state.groups) ? state.groups.filter((group): group is string => typeof group === 'string' && Boolean(group.trim())) : [],
      assignments: state.assignments && typeof state.assignments === 'object' ? state.assignments : {},
      order: Array.isArray(state.order) ? state.order.filter((group): group is string => typeof group === 'string') : [],
    };
  } catch {
    return { groups: [], assignments: {}, order: [] };
  }
}

/** Keep designated premium motion treatments ahead of the rest within each group. */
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

/** Every whitespace-separated word of the query must appear somewhere in the treatment's text. */
function matchesQuery(haystack: string, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((word) => haystack.includes(word));
}

export function EffectsLibraryPage() {
  ensureRenderersRegistered();
  const effects = listLyricEffects();
  const { ordered, move } = useCatalogueOrder(effects, 'kefe.lyric-effects.order.v2');
  const [groupState, setGroupState] = React.useState<TreatmentGroupState>(readTreatmentGroups);
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [draggedGroup, setDraggedGroup] = React.useState<string | null>(null);
  const [dropHint, setDropHint] = React.useState('');
  const lastDropPosition = React.useRef('');
  const autoScroll = useDragAutoScroll();
  const [query, setQuery] = React.useState('');
  const [sort, setSort] = React.useState<SortKey>('featured');
  const [selected, setSelected] = React.useState<FacetSelection>(EMPTY_FACET_SELECTION);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [sample, setSample] = useSampleText();
  const recentIds = useRecentEffectIds();
  const { create, pending } = useCreateCatalogueProject();
  const searchRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    localStorage.setItem(GROUP_STORAGE_KEY, JSON.stringify(groupState));
  }, [groupState]);

  // `/` focuses the search field, as in the other catalogue pages.
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const defaultGroups = React.useMemo(() => [...new Set(effects.map((effect) => effect.category))].sort(), [effects]);
  const groups = React.useMemo(() => {
    const available = [...defaultGroups, ...groupState.groups.filter((group) => !defaultGroups.includes(group))];
    const saved = groupState.order.filter((group) => available.includes(group));
    return [...saved, ...available.filter((group) => !saved.includes(group))];
  }, [defaultGroups, groupState.groups, groupState.order]);
  const getGroup = React.useCallback((id: string, fallback: string) => groupState.assignments[id] || fallback, [groupState.assignments]);

  // Facet data is static per treatment; build the lookup and counts once per catalogue.
  const facetsById = React.useMemo(() => new Map(effects.map((effect) => [effect.id, effectFacets(effect.id)])), [effects]);
  const tagCounts = React.useMemo(() => {
    const counts: Record<TagFacetKey, Record<string, number>> = { style: {}, theme: {}, mood: {}, motion: {} };
    for (const facets of facetsById.values()) {
      for (const facet of TAG_FACET_KEYS) {
        for (const value of facets[facet]) counts[facet][value] = (counts[facet][value] ?? 0) + 1;
      }
    }
    return counts;
  }, [facetsById]);
  const groupCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const effect of effects) {
      const group = getGroup(effect.id, effect.category);
      counts[group] = (counts[group] ?? 0) + 1;
    }
    return counts;
  }, [effects, getGroup]);

  const activeFacetCount = FACET_KEYS.reduce((total, key) => total + selected[key].length, 0);
  const filtersActive = query.trim() !== '' || activeFacetCount > 0;
  const grouped = sort === 'featured';
  const reorderable = grouped && !filtersActive;

  const matches = (effect: LyricRenderer): boolean => {
    const group = getGroup(effect.id, effect.category);
    if (selected.group.length > 0 && !selected.group.includes(group)) return false;
    const facets = facetsById.get(effect.id) ?? effectFacets(effect.id);
    for (const facet of TAG_FACET_KEYS) {
      if (selected[facet].length > 0 && !facets[facet].some((value) => selected[facet].includes(value))) return false;
    }
    if (!query.trim()) return true;
    const haystack = [effect.name, effect.description, group, ...TAG_FACET_KEYS.flatMap((facet) => facets[facet])].join(' ').toLowerCase();
    return matchesQuery(haystack, query);
  };

  const matched = ordered.filter(matches);
  const registrationIndex = new Map(effects.map((effect, index) => [effect.id, index]));
  const recentRank = new Map(recentIds.map((id, index) => [id, index]));
  const flat = [...matched];
  if (sort === 'newest') {
    // Recorded release dates first; treatments without one fall back to
    // registration order, where later registration counts as newer.
    flat.sort(
      (a, b) =>
        (effectAddedOn(b.id) ?? '').localeCompare(effectAddedOn(a.id) ?? '') ||
        (registrationIndex.get(b.id) ?? 0) - (registrationIndex.get(a.id) ?? 0),
    );
  } else if (sort === 'az') {
    flat.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }));
  } else if (sort === 'recent') {
    flat.sort((a, b) => (recentRank.get(a.id) ?? Infinity) - (recentRank.get(b.id) ?? Infinity));
  }

  const sections = groups
    .filter((group) => selected.group.length === 0 || selected.group.includes(group))
    .map((name) => ({
      name,
      effects: prioritisePremiumTreatments(
        matched.filter((effect) => getGroup(effect.id, effect.category) === name),
        name,
      ),
    }))
    .filter((section) => section.effects.length > 0 || (groupState.groups.includes(section.name) && (!filtersActive || selected.group.includes(section.name))));

  const visibleList = grouped ? sections.flatMap((section) => section.effects) : flat;
  const visibleCount = matched.length;
  const openEffect = openId ? effects.find((effect) => effect.id === openId) ?? null : null;
  const openIndex = openEffect ? visibleList.findIndex((effect) => effect.id === openEffect.id) : -1;
  const openGroup = openEffect ? getGroup(openEffect.id, openEffect.category) : '';

  const moveGroup = (source: string, target: string, after: boolean) => {
    if (!source || !target || source === target) return;
    setGroupState((current) => {
      const available = [...defaultGroups, ...current.groups.filter((group) => !defaultGroups.includes(group))];
      const existing = current.order.filter((group) => available.includes(group));
      const next = [...existing, ...available.filter((group) => !existing.includes(group))];
      const from = next.indexOf(source);
      if (from < 0 || next.indexOf(target) < 0) return current;
      next.splice(from, 1);
      const targetIndex = next.indexOf(target);
      next.splice(targetIndex + (after ? 1 : 0), 0, source);
      return { ...current, order: next };
    });
  };

  const moveToGroup = (id: string, group: string) => {
    setGroupState((current) => {
      const assignments = { ...current.assignments };
      const effect = effects.find((item) => item.id === id);
      if (effect?.category === group) delete assignments[id];
      else assignments[id] = group;
      return { ...current, assignments };
    });
  };

  const createGroup = (name: string): boolean => {
    if (!name || groups.some((group) => group.toLowerCase() === name.toLowerCase())) return false;
    setGroupState((current) => ({ ...current, groups: [...current.groups, name], order: [...groups, name] }));
    setSelected((current) => ({ ...current, group: [name] }));
    return true;
  };

  const toggleFacet = (facet: FacetKey, value: string) => {
    setSelected((current) => {
      const values = current[facet];
      const next = values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
      return { ...current, [facet]: next };
    });
  };

  const clearFilters = () => {
    setQuery('');
    setSelected(EMPTY_FACET_SELECTION);
  };

  const filterByTag = (facet: TagFacetKey, value: string) => {
    setQuery('');
    setSelected({ ...EMPTY_FACET_SELECTION, [facet]: [value] });
    setOpenId(null);
  };

  const startProject = (effect: LyricRenderer) => {
    recordEffectUse(effect.id);
    void create(effect.id, `${effect.name} study`, { effect: { id: effect.id, config: { ...effect.defaultConfig } } });
  };

  const tileDragProps = (effect: LyricRenderer): React.HTMLAttributes<HTMLDivElement> => ({
    onDragStart: (event) => {
      autoScroll.start(event.clientY);
      setDraggedId(effect.id);
      setDropHint('Choose a position');
      lastDropPosition.current = '';
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', effect.id);
    },
    onDragOver: (event) => {
      event.preventDefault();
      autoScroll.update(event.clientY);
      event.dataTransfer.dropEffect = 'move';
      const rect = event.currentTarget.getBoundingClientRect();
      const after = event.clientY >= rect.top + rect.height / 2;
      const position = effect.id + ':' + after;
      setDropHint('Place ' + (effects.find((item) => item.id === draggedId)?.name ?? 'item') + (after ? ' after ' : ' before ') + effect.name);
      if (lastDropPosition.current !== position) {
        move(draggedId ?? event.dataTransfer.getData('text/plain'), effect.id, after);
        lastDropPosition.current = position;
      }
    },
    onDrop: (event) => {
      event.preventDefault();
      autoScroll.stop();
      const rect = event.currentTarget.getBoundingClientRect();
      move(draggedId ?? event.dataTransfer.getData('text/plain'), effect.id, event.clientY >= rect.top + rect.height / 2);
      setDraggedId(null);
      setDropHint('');
      lastDropPosition.current = '';
    },
    onDragEnd: () => {
      autoScroll.stop();
      setDraggedId(null);
      setDropHint('');
      lastDropPosition.current = '';
    },
  });

  const renderTile = (effect: LyricRenderer, group: string) => {
    const facets: EffectFacets = facetsById.get(effect.id) ?? effectFacets(effect.id);
    const descriptor = facets.style[0] ?? '';
    if (reorderable && draggedId === effect.id) {
      return (
        <div key={effect.id} className="flex aspect-[16/9] flex-col items-center justify-center gap-2 rounded-[var(--r-lg)] border-2 border-dashed border-[var(--accent)] bg-[var(--accent)]/10 p-5 text-center">
          <GripVertical className="size-5 text-[var(--accent)]" aria-hidden="true" />
          <span className="text-sm font-semibold text-[var(--text-primary)]">{effect.name}</span>
          <span className="text-xs text-[var(--text-secondary)]">Drop to place here</span>
        </div>
      );
    }
    return (
      <EffectTile
        key={effect.id}
        effect={effect}
        group={group}
        descriptor={descriptor}
        premium={PREMIUM_TREATMENT_IDS.has(effect.id)}
        sample={sample}
        typography={PREVIEW_TYPOGRAPHY}
        pending={pending === effect.id}
        dragging={draggedId === effect.id}
        draggable={reorderable}
        dragProps={reorderable ? tileDragProps(effect) : undefined}
        onOpen={() => setOpenId(effect.id)}
        onStart={() => startProject(effect)}
      />
    );
  };

  const tileGrid = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-x-5 gap-y-8';
  const filterPanel = (
    <EffectsLibraryFilters
      groups={groups}
      groupCounts={groupCounts}
      tagCounts={tagCounts}
      selected={selected}
      onToggle={toggleFacet}
      onCreateGroup={createGroup}
    />
  );

  return (
    <div className="mx-auto w-full max-w-[var(--page-max)] px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="eyebrow">Library</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">Lyric treatments</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Browse every animated treatment by look, mood and motion. Each preview runs the real renderer.
          </p>
        </div>
        <SampleTextControl sample={sample} onChange={setSample} />
      </header>

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--text-tertiary)]" aria-hidden="true" />
          <Input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, style, mood or motion"
            aria-label="Filter treatments"
            autoComplete="off"
            className="h-11 rounded-[var(--r-lg)] pr-12 pl-10 text-sm"
          />
          <Kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 sm:inline-flex">/</Kbd>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="md" className="h-11 lg:hidden" onClick={() => setSheetOpen(true)} aria-haspopup="dialog">
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            Filters
            {activeFacetCount > 0 ? <Badge tone="brand">{activeFacetCount}</Badge> : null}
          </Button>
          <Select
            aria-label="Sort treatments"
            value={sort}
            onValueChange={(value) => setSort(value as SortKey)}
            options={SORT_OPTIONS}
            className="h-11 w-full sm:w-44"
          />
        </div>
      </div>

      <div className="mt-7 grid gap-8 lg:grid-cols-[224px_minmax(0,1fr)]">
        <aside aria-label="Treatment filters" className="hidden lg:sticky lg:top-6 lg:block lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          {filterPanel}
        </aside>

        <div className="min-w-0">
          <div className="flex min-h-8 flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <p className="text-xs text-[var(--text-tertiary)]" aria-live="polite">
              {visibleCount} of {effects.length} treatments
            </p>
            <div className="flex items-center gap-3">
              {sort === 'recent' && recentIds.length === 0 ? (
                <p className="text-2xs text-[var(--text-tertiary)]">Treatments you start or apply appear here.</p>
              ) : null}
              {filtersActive ? (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : null}
            </div>
          </div>
          {reorderable ? (
            <p className="mt-3 flex items-center gap-1.5 text-2xs text-[var(--text-tertiary)]">
              <GripVertical className="size-3.5" aria-hidden="true" />
              Drag category headers or treatments to reorder them. Open a treatment to move it to another category.
            </p>
          ) : null}
          <p className="sr-only" aria-live="polite">{draggedId ? dropHint : ''}</p>

          {visibleCount === 0 ? (
            <EmptyState
              className="mt-8"
              icon={<Type className="size-4" aria-hidden="true" />}
              title="No treatments match"
              description={`Nothing matches ${query.trim() ? `“${query.trim()}” ` : ''}with these filters. Try another word or remove a filter.`}
              action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
            />
          ) : grouped ? (
            <div className="mt-6 space-y-10">
              {sections.map(({ name, effects: groupEffects }) => (
                <section key={name} aria-labelledby={`group-${name.replace(/[^a-z0-9]+/gi, '-')}`}>
                  <div
                    draggable={reorderable}
                    onDragStart={(event) => {
                      event.stopPropagation();
                      setDraggedGroup(name);
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', name);
                    }}
                    onDragOver={(event) => {
                      if (!draggedGroup || draggedGroup === name) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                    }}
                    onDrop={(event) => {
                      if (!draggedGroup) return;
                      event.preventDefault();
                      event.stopPropagation();
                      const rect = event.currentTarget.getBoundingClientRect();
                      moveGroup(draggedGroup, name, event.clientY >= rect.top + rect.height / 2);
                      setDraggedGroup(null);
                    }}
                    onDragEnd={() => setDraggedGroup(null)}
                    className={`mb-4 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-2.5 ${reorderable ? 'cursor-grab active:cursor-grabbing' : ''} ${draggedGroup === name ? 'opacity-50' : ''}`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {reorderable ? <GripVertical className="size-4 shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" /> : null}
                      <h2 id={`group-${name.replace(/[^a-z0-9]+/gi, '-')}`} className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {name}
                      </h2>
                      <Badge tone="outline">{groupEffects.length}</Badge>
                    </div>
                    {reorderable ? <span className="shrink-0 text-2xs text-[var(--text-tertiary)]">Drag to reorder</span> : null}
                  </div>
                  {groupEffects.length === 0 ? (
                    <p className="rounded-[var(--r-lg)] border border-dashed border-[var(--border-subtle)] px-4 py-6 text-xs text-[var(--text-tertiary)]">
                      No treatments in this category yet. Open a treatment and choose this category.
                    </p>
                  ) : (
                    <div className={tileGrid}>{groupEffects.map((effect) => renderTile(effect, name))}</div>
                  )}
                </section>
              ))}
            </div>
          ) : (
            <section aria-label="Treatments" className={`mt-6 ${tileGrid}`}>
              {flat.map((effect) => renderTile(effect, getGroup(effect.id, effect.category)))}
            </section>
          )}
        </div>
      </div>

      <p className="mt-12 text-2xs leading-relaxed text-[var(--text-tertiary)]">
        Category assignments, sample text and recently used treatments are saved on this device. Previews run on a demo signal; in a project, each treatment reacts to your track.
      </p>

      <EffectDetailDialog
        effect={openEffect}
        facets={openEffect ? facetsById.get(openEffect.id) ?? effectFacets(openEffect.id) : effectFacets('')}
        premium={openEffect ? PREMIUM_TREATMENT_IDS.has(openEffect.id) : false}
        group={openGroup}
        groups={groups}
        position={openIndex + 1}
        total={visibleList.length}
        sample={sample}
        typography={PREVIEW_TYPOGRAPHY}
        pending={openEffect ? pending === openEffect.id : false}
        onClose={() => setOpenId(null)}
        onPrevious={openIndex > 0 ? () => setOpenId(visibleList[openIndex - 1]!.id) : undefined}
        onNext={openIndex >= 0 && openIndex < visibleList.length - 1 ? () => setOpenId(visibleList[openIndex + 1]!.id) : undefined}
        onGroupChange={(group) => {
          if (openEffect) moveToGroup(openEffect.id, group);
        }}
        onStart={() => {
          if (openEffect) startProject(openEffect);
        }}
        onFilterByTag={filterByTag}
      />

      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogContent
          size="lg"
          className="top-auto right-0 bottom-0 left-0 w-full max-w-none translate-x-0 translate-y-0 rounded-t-[var(--r-xl)] rounded-b-none"
        >
          <div className="grid gap-1 border-b border-[var(--border-subtle)] px-5 py-4">
            <DialogTitle>Filters</DialogTitle>
            <DialogDescription>Options within a filter combine; different filters narrow the list together.</DialogDescription>
          </div>
          <div className="max-h-[62dvh] overflow-y-auto px-4 py-5">{filterPanel}</div>
          <div className="border-t border-[var(--border-subtle)] p-4">
            <Button variant="primary" size="lg" className="w-full justify-center" onClick={() => setSheetOpen(false)}>
              Show {visibleCount} {visibleCount === 1 ? 'treatment' : 'treatments'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
