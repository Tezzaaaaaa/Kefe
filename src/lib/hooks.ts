import * as React from 'react';

/** Debounced callback that always sees the latest arguments. */
export function useDebouncedCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
  delayMs: number,
): ((...args: Args) => void) & { flush: () => void; cancel: () => void } {
  const callbackRef = React.useRef(callback);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const argsRef = React.useRef<Args | null>(null);

  React.useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  const flush = React.useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    if (argsRef.current) {
      const args = argsRef.current;
      argsRef.current = null;
      callbackRef.current(...args);
    }
  }, []);

  const cancel = React.useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    argsRef.current = null;
  }, []);

  const debounced = React.useCallback(
    (...args: Args) => {
      argsRef.current = args;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => {
        timeoutRef.current = null;
        if (argsRef.current) {
          const nextArgs = argsRef.current;
          argsRef.current = null;
          callbackRef.current(...nextArgs);
        }
      }, delayMs);
    },
    [delayMs],
  );

  React.useEffect(() => () => cancel(), [cancel]);

  return React.useMemo(() => Object.assign(debounced, { flush, cancel }), [debounced, flush, cancel]);
}

/** Match a CSS media query and re-render on change. */
export function useMediaQuery(query: string): boolean {
  const subscribe = React.useCallback(
    (callback: () => void) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
      const list = window.matchMedia(query);
      list.addEventListener('change', callback);
      return () => list.removeEventListener('change', callback);
    },
    [query],
  );
  const getSnapshot = React.useCallback(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(query).matches;
  }, [query]);
  return React.useSyncExternalStore(subscribe, getSnapshot, () => false);
}

/** Persist a small serialisable value to localStorage. */
export function usePersistentState<T>(key: string, initial: T): [T, (value: T | ((prev: T) => T)) => void] {
  const [value, setValue] = React.useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      /* ignore malformed or unavailable storage */
    }
    return initial;
  });

  React.useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore quota / privacy errors */
    }
  }, [key, value]);

  return [value, setValue];
}
