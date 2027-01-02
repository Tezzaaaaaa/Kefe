import * as React from 'react';
import { Check, FolderPlus } from 'lucide-react';
import { Button, Input } from '@/design/primitives';
import { cn } from '@/lib/cn';
import { FACET_LABELS, FACET_OPTIONS, TAG_FACET_KEYS, type FacetKey, type TagFacetKey } from './effectCatalogueMeta';

export type FacetSelection = Record<FacetKey, string[]>;

export const EMPTY_FACET_SELECTION: FacetSelection = { group: [], style: [], theme: [], mood: [], motion: [] };

interface FacetFiltersProps {
  groups: readonly string[];
  groupCounts: Record<string, number>;
  tagCounts: Record<TagFacetKey, Record<string, number>>;
  selected: FacetSelection;
  onToggle: (facet: FacetKey, value: string) => void;
  /** Creates a custom category. Returns false when the name is empty or taken. */
  onCreateGroup: (name: string) => boolean;
}

function FacetOption({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'group flex w-full items-center justify-between gap-2 rounded-[var(--r-sm)] px-2 py-1.5 text-left text-xs transition-colors',
        'hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--focus-ring)]',
        active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border transition-colors',
            active ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverse)]' : 'border-[var(--border-strong)]',
          )}
        >
          {active ? <Check className="size-2.5" strokeWidth={3} /> : null}
        </span>
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 tabular-nums text-[var(--text-tertiary)]">{count}</span>
    </button>
  );
}

function FacetSection({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn('grid gap-1', className)}>
      <p className="px-2 text-2xs font-medium tracking-[var(--tracking-caps)] text-[var(--text-tertiary)] uppercase">{title}</p>
      <div className="grid gap-px">{children}</div>
    </section>
  );
}

/**
 * Filter panel for the treatment library. Options within one facet combine
 * with OR; facets combine with AND, so "Retro + Nightlife" means retro
 * treatments set at night. Shared by the desktop sidebar and the mobile sheet.
 */
export function EffectsLibraryFilters({
  groups,
  groupCounts,
  tagCounts,
  selected,
  onToggle,
  onCreateGroup,
}: FacetFiltersProps) {
  const [creating, setCreating] = React.useState(false);
  const [name, setName] = React.useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (onCreateGroup(name.trim())) {
      setName('');
      setCreating(false);
    }
  };

  return (
    <div className="grid gap-5">
      <FacetSection title="Category">
        {groups.map((group) => (
          <FacetOption
            key={group}
            label={group}
            count={groupCounts[group] ?? 0}
            active={selected.group.includes(group)}
            onClick={() => onToggle('group', group)}
          />
        ))}
        {creating ? (
          <form className="mt-1 flex items-center gap-1.5 px-1" onSubmit={submit}>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Category name"
              aria-label="New category name"
              className="h-8 text-xs"
              autoFocus
            />
            <Button size="sm" type="submit" disabled={!name.trim()}>
              Add
            </Button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="mt-1 flex items-center gap-1.5 rounded-[var(--r-sm)] px-2 py-1.5 text-left text-xs text-[var(--text-tertiary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
          >
            <FolderPlus className="size-3.5" aria-hidden="true" />
            New category
          </button>
        )}
      </FacetSection>
      {TAG_FACET_KEYS.map((facet) => (
        <FacetSection key={facet} title={FACET_LABELS[facet]}>
          {FACET_OPTIONS[facet].map((option) => (
            <FacetOption
              key={option}
              label={option}
              count={tagCounts[facet][option] ?? 0}
              active={selected[facet].includes(option)}
              onClick={() => onToggle(facet, option)}
            />
          ))}
        </FacetSection>
      ))}
    </div>
  );
}
