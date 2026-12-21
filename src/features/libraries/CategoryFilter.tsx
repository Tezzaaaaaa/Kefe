import { cn } from '@/lib/cn';

/**
 * Category chips shared by the treatment and visualiser libraries.
 * A plain pressed-button group keeps the semantics simple and keyboard-native.
 */
export function CategoryFilter({
  label,
  categories,
  value,
  onChange,
  allLabel = 'All',
}: {
  label: string;
  categories: readonly string[];
  value: string;
  onChange: (value: string) => void;
  allLabel?: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1">
      {[{ id: 'all', label: allLabel }, ...categories.map((category) => ({ id: category, label: category }))].map(
        (option) => {
          const active = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.id)}
              className={cn(
                'h-[28px] shrink-0 rounded-[var(--r-md)] border px-2.5 text-xs transition-colors',
                active
                  ? 'border-[var(--border-strong)] bg-[var(--surface-3)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-tertiary)] hover:text-[var(--text-primary)]',
              )}
            >
              {option.label}
            </button>
          );
        },
      )}
    </div>
  );
}
