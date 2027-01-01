import * as React from 'react';
import { Plus, SlidersHorizontal, Type, GripVertical, FolderPlus } from 'lucide-react';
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
const GROUP_STORAGE_KEY = 'kefe.lyric-effects.groups.v1';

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

export function EffectsLibraryPage() {
  ensureRenderersRegistered();
  const effects = listLyricEffects();
  const { ordered, move } = useCatalogueOrder(effects, 'kefe.lyric-effects.order.v2');
  const [groupState, setGroupState] = React.useState<TreatmentGroupState>(readTreatmentGroups);
  const [newGroupName, setNewGroupName] = React.useState('');
  const [showNewGroup, setShowNewGroup] = React.useState(false);
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [draggedGroup, setDraggedGroup] = React.useState<string | null>(null);
  const [dropHint, setDropHint] = React.useState('');
  const lastDropPosition = React.useRef('');
  const autoScroll = useDragAutoScroll();
  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState('all');
  const { create, pending } = useCreateCatalogueProject();

  React.useEffect(() => {
    localStorage.setItem(GROUP_STORAGE_KEY, JSON.stringify(groupState));
  }, [groupState]);

  const defaultGroups = React.useMemo(() => [...new Set(effects.map((effect) => effect.category))].sort(), [effects]);
  const groups = React.useMemo(() => {
    const available = [...defaultGroups, ...groupState.groups.filter((group) => !defaultGroups.includes(group))];
    const saved = groupState.order.filter((group) => available.includes(group));
    return [...saved, ...available.filter((group) => !saved.includes(group))];
  }, [defaultGroups, groupState.groups, groupState.order]);
  const getGroup = React.useCallback((id: string, fallback: string) => groupState.assignments[id] || fallback, [groupState.assignments]);
  const filtered = ordered.filter((effect) => {
    const group = getGroup(effect.id, effect.category);
    const matchesQuery = `${effect.name} ${effect.description} ${group}`.toLowerCase().includes(query.trim().toLowerCase());
    return matchesQuery && (category === 'all' || category === group);
  });
  const visibleGroups = groups.filter((group) => category === 'all' || category === group)
    .map((group) => ({ name: group, effects: prioritisePremiumTreatments(filtered.filter((effect) => getGroup(effect.id, effect.category) === group), group) }))
    .filter((group) => group.effects.length > 0 || groupState.groups.includes(group.name));
  const visibleCount = visibleGroups.reduce((total, group) => total + group.effects.length, 0);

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

  const createGroup = () => {
    const name = newGroupName.trim();
    if (!name || groups.some((group) => group.toLowerCase() === name.toLowerCase())) return;
    setGroupState((current) => ({ ...current, groups: [...current.groups, name], order: [...groups, name] }));
    setNewGroupName('');
    setShowNewGroup(false);
    setCategory(name);
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-[var(--page-max)] overflow-x-clip px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-9">
      <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Library</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">Lyric treatments</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Treatments are organised into groups. Move any treatment between groups or create your own groups; changes save automatically on this device.
          </p>
        </div>
        <div className="relative w-full sm:w-64"><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter treatments…" aria-label="Filter treatments" /></div>
      </header>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <CategoryFilter label="Filter treatments by group" categories={groups} value={category} onChange={setCategory} allLabel="All groups" />
        <div className="flex items-center gap-3">
          <p className="text-2xs text-[var(--text-tertiary)]" aria-live="polite">{visibleCount} of {effects.length} treatments</p>
          <Button size="sm" variant="secondary" onClick={() => setShowNewGroup((open) => !open)}><FolderPlus className="size-3.5" />New group</Button>
        </div>
      </div>
      {showNewGroup && (
        <form className="mt-3 flex w-full max-w-md flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); createGroup(); }}>
          <Input value={newGroupName} onChange={(event) => setNewGroupName(event.target.value)} placeholder="New group name" aria-label="New group name" />
          <Button size="sm" type="submit" disabled={!newGroupName.trim()}>Create</Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => { setShowNewGroup(false); setNewGroupName(''); }}>Cancel</Button>
        </form>
      )}
      <p className="mt-3 flex items-center gap-1.5 text-2xs text-[var(--text-tertiary)]"><GripVertical className="size-3.5" aria-hidden="true" />Drag group headers to reorder whole groups. Drag treatment cards to reorder treatments, or use each card’s group selector to move it between groups.</p>
      <p className="sr-only" aria-live="polite">{draggedId ? dropHint : ''}</p>
      {visibleCount === 0 ? (
        <EmptyState className="mt-6" icon={<Type className="size-4" aria-hidden="true" />} title="No treatments match" description={`Nothing matches “${query}”. Try another word or group.`} action={<Button variant="secondary" onClick={() => { setQuery(''); setCategory('all'); }}>Clear filters</Button>} />
      ) : (
        <div className="mt-6 space-y-9">
          {visibleGroups.map(({ name, effects: groupEffects }) => (
            <section key={name} aria-labelledby={`group-${name.replace(/[^a-z0-9]+/gi, '-')}`}>
              <div
                draggable={category === 'all' && !query.trim()}
                onDragStart={(event) => { event.stopPropagation(); setDraggedGroup(name); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', name); }}
                onDragOver={(event) => { if (!draggedGroup || draggedGroup === name) return; event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }}
                onDrop={(event) => { if (!draggedGroup) return; event.preventDefault(); event.stopPropagation(); const rect = event.currentTarget.getBoundingClientRect(); moveGroup(draggedGroup, name, event.clientY >= rect.top + rect.height / 2); setDraggedGroup(null); }}
                onDragEnd={() => setDraggedGroup(null)}
                className={`mb-3 flex flex-wrap cursor-grab items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2 active:cursor-grabbing ${draggedGroup === name ? 'opacity-50' : ''}`}
                aria-label={`Drag ${name} group to reorder`}
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2"><GripVertical className="size-4 text-[var(--text-tertiary)]" aria-hidden="true" /><h2 id={`group-${name.replace(/[^a-z0-9]+/gi, '-')}`} className="text-base font-semibold text-[var(--text-primary)]">{name}</h2><Badge tone="outline">{groupEffects.length}</Badge></div>
                <span className="shrink-0 text-2xs text-[var(--text-tertiary)]">Drag to reorder</span>
              </div>
              {groupEffects.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[var(--border-subtle)] px-4 py-5 text-xs text-[var(--text-tertiary)]">This group is empty. Move a treatment here using its group selector.</p>
              ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {groupEffects.map((effect) => (
                  <div key={effect.id} draggable onDragStart={(event) => { autoScroll.start(event.clientY); setDraggedId(effect.id); setDropHint('Choose a position'); lastDropPosition.current = ''; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', effect.id); }} onDragOver={(event) => { event.preventDefault(); autoScroll.update(event.clientY); event.dataTransfer.dropEffect = 'move'; const rect = event.currentTarget.getBoundingClientRect(); const after = event.clientY >= rect.top + rect.height / 2; const position = effect.id + ':' + after; setDropHint('Place ' + (effects.find((item) => item.id === draggedId)?.name ?? 'item') + (after ? ' after ' : ' before ') + effect.name); if (lastDropPosition.current !== position) { move(draggedId ?? event.dataTransfer.getData('text/plain'), effect.id, after); lastDropPosition.current = position; } }} onDrop={(event) => { event.preventDefault(); autoScroll.stop(); const rect = event.currentTarget.getBoundingClientRect(); move(draggedId ?? event.dataTransfer.getData('text/plain'), effect.id, event.clientY >= rect.top + rect.height / 2); setDraggedId(null); setDropHint(''); lastDropPosition.current = ''; }} onDragEnd={() => { autoScroll.stop(); setDraggedId(null); setDropHint(''); lastDropPosition.current = ''; }} className={`min-w-0 cursor-grab active:cursor-grabbing transition-opacity duration-150 ${draggedId === effect.id ? 'opacity-75' : ''}`}>
                    {draggedId === effect.id ? (<div className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--accent)] bg-[var(--accent)]/10 p-5 text-center"><GripVertical className="size-5 text-[var(--accent)]" aria-hidden="true" /><span className="text-sm font-semibold text-[var(--text-primary)]">{effect.name}</span><span className="text-xs text-[var(--text-secondary)]">Drop to place here</span></div>) : (<Card className="flex min-w-0 flex-col overflow-hidden">
                      <RendererThumb draw={effectPreviewFrame(effect, 0, PREVIEW_TYPOGRAPHY)} label={`${effect.name} treatment preview`} cycle={effect.previewCycle ?? 4} />
                      <div className="flex flex-1 flex-col gap-2 border-t border-[var(--border-subtle)] p-3.5">
                        <div className="flex min-w-0 flex-wrap items-center gap-2"><GripVertical className="size-3.5 shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" /><h3 className="min-w-0 flex-1 break-words text-sm font-semibold text-[var(--text-primary)]">{effect.name}</h3>{PREMIUM_TREATMENT_IDS.has(effect.id) && <Badge tone="outline">Premium</Badge>}</div>
                        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{effect.description}</p>
                        <p className="flex items-center gap-1.5 text-2xs text-[var(--text-tertiary)]"><SlidersHorizontal className="size-3" aria-hidden="true" />{effect.controls.length} controls · shared typography</p>
                        <label className="mt-1 flex flex-col gap-1 text-2xs text-[var(--text-tertiary)]">Group
                          <select aria-label={`Move ${effect.name} to group`} value={getGroup(effect.id, effect.category)} onChange={(event) => moveToGroup(effect.id, event.target.value)} className="h-9 w-full rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 text-xs text-[var(--text-primary)]">
                            {groups.map((group) => <option key={group} value={group}>{group}</option>)}
                          </select>
                        </label>
                        <Button size="sm" variant="secondary" className="mt-auto justify-start" loading={pending === effect.id} onClick={() => void create(effect.id, `${effect.name} study`, { effect: { id: effect.id, config: { ...effect.defaultConfig } } })}><Plus className="size-3.5" aria-hidden="true" />Start a project with this treatment</Button>
                      </div>
                    </Card>)}
                  </div>
                ))}
              </div>
              )}
            </section>
          ))}
        </div>
      )}
      <p className="mt-6 text-2xs leading-relaxed text-[var(--text-tertiary)]">Your group assignments and custom groups are saved locally on this device. Previews animate on an idle demo signal; in a project, treatments react to the imported track through a live Web Audio analyser.</p>
    </div>
  );
}
