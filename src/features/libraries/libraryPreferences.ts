/**
 * Local preferences for the Lyric treatments library: the sample text every
 * preview shows, and which treatments were used most recently.
 *
 * Both stay on this device, in the same localStorage profile as the other
 * library state. Reads never throw, so a corrupt value falls back to defaults.
 */
import * as React from 'react';

export interface SampleText {
  /** Lyric line shown on every preview. Empty keeps each treatment's own showcase line. */
  line: string;
  title: string;
  artist: string;
}

export const DEFAULT_SAMPLE_TEXT: SampleText = { line: '', title: 'Midnight City', artist: 'M83' };

const SAMPLE_KEY = 'kefe.lyric-effects.sample.v1';
const RECENT_KEY = 'kefe.lyric-effects.recent.v1';
const RECENT_LIMIT = 24;
const CHANGE_EVENT = 'kefe:library-preferences';

function notify(): void {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function readSampleText(): SampleText {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SAMPLE_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return DEFAULT_SAMPLE_TEXT;
    const saved = value as Partial<SampleText>;
    return {
      line: typeof saved.line === 'string' ? saved.line.slice(0, 120) : DEFAULT_SAMPLE_TEXT.line,
      title: typeof saved.title === 'string' ? saved.title.slice(0, 60) : DEFAULT_SAMPLE_TEXT.title,
      artist: typeof saved.artist === 'string' ? saved.artist.slice(0, 60) : DEFAULT_SAMPLE_TEXT.artist,
    };
  } catch {
    return DEFAULT_SAMPLE_TEXT;
  }
}

export function writeSampleText(sample: SampleText): void {
  try {
    localStorage.setItem(SAMPLE_KEY, JSON.stringify(sample));
  } catch {
    // Storage can be full or disabled; the in-memory value still applies.
  }
  notify();
}

export function readRecentEffectIds(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string').slice(0, RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

/** Move a treatment to the front of the recently used list. */
export function recordEffectUse(id: string): void {
  const next = [id, ...readRecentEffectIds().filter((item) => item !== id)].slice(0, RECENT_LIMIT);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Non-critical: losing recency is harmless.
  }
  notify();
}

function subscribe(callback: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

/** Sample text shared by every preview on the page; updates apply live. */
export function useSampleText(): [SampleText, (next: SampleText) => void] {
  const sample = React.useSyncExternalStore(subscribe, readSampleTextCached, () => DEFAULT_SAMPLE_TEXT);
  const update = React.useCallback((next: SampleText) => writeSampleText(next), []);
  return [sample, update];
}

/** Recently used treatment ids, most recent first. */
export function useRecentEffectIds(): string[] {
  const raw = React.useSyncExternalStore(subscribe, readRecentRaw, () => '[]');
  return React.useMemo(() => {
    try {
      const value: unknown = JSON.parse(raw);
      return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }, [raw]);
}

// useSyncExternalStore needs referentially stable snapshots, so cache the
// parsed value against the raw string it came from.
let sampleRaw: string | null = null;
let sampleCached: SampleText = DEFAULT_SAMPLE_TEXT;
function readSampleTextCached(): SampleText {
  const raw = localStorage.getItem(SAMPLE_KEY);
  if (raw !== sampleRaw) {
    sampleRaw = raw;
    sampleCached = readSampleText();
  }
  return sampleCached;
}

function readRecentRaw(): string {
  return localStorage.getItem(RECENT_KEY) ?? '[]';
}
