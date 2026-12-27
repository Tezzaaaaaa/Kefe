import * as React from 'react';

type Identified = { id: string };

function readOrder(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** Persists a user-defined catalogue order while keeping newly registered items. */
export function useCatalogueOrder<T extends Identified>(items: readonly T[], storageKey: string) {
  const [savedOrder, setSavedOrder] = React.useState<string[]>(() => readOrder(storageKey));

  React.useEffect(() => {
    const valid = new Set(items.map((item) => item.id));
    const next = [...savedOrder.filter((id) => valid.has(id)), ...items.map((item) => item.id).filter((id) => !savedOrder.includes(id))];
    if (next.join('|') !== savedOrder.join('|')) setSavedOrder(next);
  }, [items, savedOrder]);

  const ordered = React.useMemo(() => {
    const byId = new Map(items.map((item) => [item.id, item]));
    return savedOrder.map((id) => byId.get(id)).filter((item): item is T => Boolean(item))
      .concat(items.filter((item) => !savedOrder.includes(item.id)));
  }, [items, savedOrder]);

  const move = React.useCallback((activeId: string, overId: string, after = false) => {
    if (!activeId || !overId || activeId === overId) return;
    setSavedOrder((current) => {
      const next = [...current];
      const from = next.indexOf(activeId);
      if (from < 0 || !next.includes(overId)) return current;
      next.splice(from, 1);
      const target = next.indexOf(overId);
      if (target < 0) return current;
      next.splice(target + (after ? 1 : 0), 0, activeId);
      localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  }, [storageKey]);

  React.useEffect(() => {
    if (savedOrder.length) localStorage.setItem(storageKey, JSON.stringify(savedOrder));
  }, [savedOrder, storageKey]);

  return { ordered, move };
}
