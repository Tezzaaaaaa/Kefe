/**
 * Footage library catalogue.
 *
 * Critical honesty rule for this file: Kefe Studio does not bundle stock media
 * and cannot download it for you. Every stock entry is a *curated external
 * search* on Pexels, opened in a new tab, where you review and download clips
 * yourself under the source's licence. Procedural entries are rendered locally
 * by Kefe Studio's own background engine.
 *
 * The one exception is the `loops` section: ten original 4K clips rendered by
 * Kefe Studio itself and committed under `public/footage/loops/`. Those entries
 * point at real bundled files (via `loopSlug`) and are described honestly as
 * seamless loops. Do not add entries with invented download URLs, fake
 * durations or claimed bundled files.
 */
export type FootageSection = 'loops' | 'stock' | 'ambient' | 'assets';

export type Orientation = 'Landscape' | 'Portrait' | 'Both';
export type ResolutionLabel = '4K' | '1080p' | 'Varies';

export interface FootageEntry {
  id: string;
  section: FootageSection;
  title: string;
  description: string;
  category: string;
  orientation: Orientation;
  resolution: ResolutionLabel;
  /** Typical clip length guidance, not a promise about a specific file. */
  duration: string;
  hasAudio: boolean;
  source: string;
  licence: string;
  url: string | null;
  /** Local background renderer that fulfils this entry without a download — a procedural preset, or `motion-loop` for bundled clips. */
  presetId?: string;
  /** Slug of a bundled original loop in `public/footage/loops/`. */
  loopSlug?: string;
  kind: 'external' | 'procedural' | 'local-loop';
}

function pexelsSearch(term: string): string {
  return `https://www.pexels.com/search/videos/${encodeURIComponent(term)}/`;
}

function external(
  id: string,
  section: FootageSection,
  category: string,
  title: string,
  searchTerm: string,
  description: string,
  options: Partial<Pick<FootageEntry, 'orientation' | 'resolution' | 'duration' | 'hasAudio'>> = {},
): FootageEntry {
  return {
    id,
    section,
    category,
    title,
    description,
    orientation: options.orientation ?? 'Both',
    resolution: options.resolution ?? 'Varies',
    duration: options.duration ?? '10–60s source dependent',
    hasAudio: options.hasAudio ?? false,
    source: 'Pexels',
    licence: 'Pexels licence — review each clip',
    url: pexelsSearch(searchTerm),
    kind: 'external',
  };
}

function procedural(
  id: string,
  section: FootageSection,
  category: string,
  title: string,
  description: string,
  presetId: string,
): FootageEntry {
  return {
    id,
    section,
    category,
    title,
    description,
    orientation: 'Both',
    resolution: '1080p',
    duration: 'Any length',
    hasAudio: false,
    source: 'Kefe procedural',
    licence: 'Part of Kefe Studio',
    url: null,
    presetId,
    kind: 'procedural',
  };
}

function bundledLoop(
  id: string,
  category: string,
  title: string,
  slug: string,
  description: string,
): FootageEntry {
  return {
    id,
    section: 'loops',
    category,
    title,
    description,
    orientation: 'Landscape',
    resolution: '4K',
    duration: '6s seamless loop',
    hasAudio: false,
    source: 'Kefe Studio render',
    licence: 'Original loop, bundled with Kefe Studio',
    url: null,
    presetId: 'motion-loop',
    loopSlug: slug,
    kind: 'local-loop',
  };
}

export const FOOTAGE_SECTIONS: { id: FootageSection; label: string; description: string }[] = [
  {
    id: 'assets',
    label: 'Footage',
    description: 'Kefe original visual presets.',
  },
];

export const FOOTAGE_ENTRIES: FootageEntry[] = [
  procedural(
    'assets-synthwave',
    'assets',
    'Synthwave',
    'Synthwave Horizon',
    'A striped neon sunset, layered mountain silhouettes and an endless perspective grid. Audio-reactive glow, rendered locally.',
    'synthwave-horizon',
  ),
  procedural(
    'assets-vinyl-turntable',
    'assets',
    'Record players',
    'Vinyl Turntable',
    'A three-quarter studio view of a detailed record deck, with spinning vinyl, a tracking tonearm and subtle audio-reactive lighting. Rendered locally.',
    'vinyl-turntable',
  ),
];

export const FOOTAGE_CATEGORIES = [...new Set(FOOTAGE_ENTRIES.map((entry) => entry.category))].sort();

/** Bundled 4K clips that live in `public/footage/loops/`. */
export const FOOTAGE_LOOPS = FOOTAGE_ENTRIES.filter((entry) => entry.kind === 'local-loop');

/** Select options for the `motion-loop` background's clip control, in catalogue order. */
export const LOOP_OPTIONS: { value: string; label: string }[] = FOOTAGE_LOOPS.map((entry) => ({
  value: entry.loopSlug!,
  label: entry.title,
}));

export type LoopVariant = 'master' | 'preview' | 'poster';

/**
 * Resolve a bundled loop asset against the app's base path so the clips work
 * both at `/` in dev and under `/Kefe/` on GitHub Pages.
 */
export function loopMediaUrl(slug: string, variant: LoopVariant): string {
  const base = import.meta.env.BASE_URL || '/';
  const root = base.endsWith('/') ? base : `${base}/`;
  const suffix = variant === 'master' ? '4k' : variant;
  const extension = variant === 'poster' ? 'jpg' : 'webm';
  return `${root}footage/loops/${slug}-${suffix}.${extension}`;
}

export interface FootageFilters {
  query: string;
  section: FootageSection | 'all';
  category: string | 'all';
  orientation: Orientation | 'all';
  resolution: ResolutionLabel | 'all';
  audioOnly: boolean;
  kind: 'all' | 'external' | 'procedural' | 'local-loop';
}

export const DEFAULT_FILTERS: FootageFilters = {
  query: '',
  section: 'all',
  category: 'all',
  orientation: 'all',
  resolution: 'all',
  audioOnly: false,
  kind: 'all',
};

export type FootageSort = 'section' | 'az' | 'za';

export const FOOTAGE_SORTS: { value: FootageSort; label: string }[] = [
  { value: 'section', label: 'Section order' },
  { value: 'az', label: 'Title A–Z' },
  { value: 'za', label: 'Title Z–A' },
];

/** Order results inside their sections; `section` keeps the curated catalogue order. */
export function sortFootage(entries: FootageEntry[], sort: FootageSort): FootageEntry[] {
  if (sort === 'section') return entries;
  const copy = [...entries];
  copy.sort((a, b) =>
    sort === 'az' ? a.title.localeCompare(b.title) : b.title.localeCompare(a.title),
  );
  return copy;
}

export function filterFootage(entries: FootageEntry[], filters: FootageFilters): FootageEntry[] {
  const needle = filters.query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (filters.section !== 'all' && entry.section !== filters.section) return false;
    if (filters.category !== 'all' && entry.category !== filters.category) return false;
    if (filters.orientation !== 'all' && entry.orientation !== filters.orientation && entry.orientation !== 'Both') {
      return false;
    }
    if (filters.resolution !== 'all' && entry.resolution !== filters.resolution) return false;
    if (filters.audioOnly && !entry.hasAudio) return false;
    if (filters.kind !== 'all' && entry.kind !== filters.kind) return false;
    if (!needle) return true;
    return `${entry.title} ${entry.description} ${entry.category} ${entry.source}`
      .toLowerCase()
      .includes(needle);
  });
}
