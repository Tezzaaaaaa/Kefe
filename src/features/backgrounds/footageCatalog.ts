/**
 * Current Footage library catalogue.
 *
 * Selectable entries are one Kefe-made procedural preset, three supplied
 * video clips and four bundled live pages. Legacy loop media and renderers may
 * remain in the repository, but they are not exposed as Footage library entries.
 */
export type FootageSection = 'loops' | 'stock' | 'ambient' | 'assets' | 'pages';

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
  /** Slug of a bundled standalone page in `public/footage/pages/`. */
  pageSlug?: string;
  kind: 'external' | 'procedural' | 'local-loop' | 'page';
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

export const FOOTAGE_SECTIONS: { id: FootageSection; label: string; description: string }[] = [
  {
    id: 'assets',
    label: 'Footage',
    description: 'Kefe original visual presets.',
  },
  {
    id: 'pages',
    label: 'Live pages',
    description: 'Standalone interactive visuals bundled with Kefe Studio.',
  },
];

function livePage(
  id: string,
  category: string,
  title: string,
  description: string,
  pageSlug: string,
  hasAudio: boolean,
): FootageEntry {
  return {
    id,
    section: 'pages',
    category,
    title,
    description,
    orientation: 'Both',
    resolution: 'Varies',
    duration: 'Live, any length',
    hasAudio,
    source: 'Kefe live page',
    licence: 'Part of Kefe Studio',
    url: null,
    pageSlug,
    kind: 'page',
  };
}

/** Landscape 1080p clips supplied by the project owner; masters are `<slug>-1080p.webm`. */
function suppliedClip(
  slug: string,
  category: string,
  title: string,
  description: string,
  duration: string,
): FootageEntry {
  return {
    id: `assets-${slug}`,
    section: 'assets',
    category,
    title,
    description,
    orientation: 'Landscape',
    resolution: '1080p',
    duration,
    hasAudio: false,
    source: 'Supplied clip',
    licence: 'Supplied by the project owner; rights not verified',
    url: null,
    presetId: 'motion-loop',
    loopSlug: slug,
    kind: 'local-loop',
  };
}

export const FOOTAGE_ENTRIES: FootageEntry[] = [
  procedural(
    'assets-synthwave',
    'assets',
    'Synthwave',
    'Synthwave Horizon',
    'A striped neon sunset, layered mountain silhouettes and an endless perspective grid. Audio-reactive glow, rendered locally.',
    'synthwave-horizon',
  ),
  livePage(
    'pages-tc-90-hi-fi',
    'Players',
    'TC-90 Hi-Fi',
    'A vintage hi-fi music player and audio visualiser with a working turntable, album art, spectrum and VU meters. Upload your own songs or play the built-in demo groove.',
    'tc-90-hi-fi',
    true,
  ),
  livePage(
    'pages-fale-night-day',
    'Wallpapers',
    'Fale night and day',
    'A motion wallpaper of a Samoan fale that follows the real clock: daylight, thunderstorm rain dripping off the thatch, drifting clouds and a candlelit night. Opens live with controls for rain, sky location and time preview.',
    'fale-night-day',
    false,
  ),
  livePage(
    'pages-to-sua-visualiser',
    'Visualisers',
    'To Sua visualiser',
    'A full-screen audio-reactive screen saver built from a photograph of the To Sua Ocean Trench in Samoa. Foliage sways, the pool ripples and glints, and the camera drifts in slow parallax to a built-in demo track, microphone or tab audio.',
    'to-sua-visualiser',
    true,
  ),
  livePage(
    'pages-kefe-players',
    'Players',
    'KEFE Players',
    'Three music-player skins — Vinyl, Walkman and Neu — with transport controls, volume and drag-and-drop of your own audio files. Opens live in a new tab.',
    'kefe-players',
    true,
  ),
  suppliedClip('ocean-sunset', 'Ocean', 'Ocean Sunset', 'Surf rolling in under a heavy golden sunset sky.', '13s loop'),
  suppliedClip('waterfall-rapids', 'Waterfall', 'Waterfall Rapids', 'A tall waterfall pouring into mossy rocks and white water.', '8s loop'),
  suppliedClip('rainforest-rain', 'Rain', 'Rainforest Rain', 'Steady rain falling past deep green cedar branches.', '8s loop'),
];

export const FOOTAGE_CATEGORIES = [...new Set(FOOTAGE_ENTRIES.map((entry) => entry.category))].sort();

/** Bundled clips that live in `public/footage/loops/`. */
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
  const supplied = FOOTAGE_LOOPS.some((entry) => entry.loopSlug === slug);
  const suffix = variant === 'master' ? (supplied ? '1080p' : '4k') : variant;
  const extension = variant === 'poster' ? 'jpg' : 'webm';
  return `${root}footage/loops/${slug}-${suffix}.${extension}`;
}

/**
 * Resolve a bundled live page against the app's base path so the link works
 * both at `/` in dev and under `/Kefe/` on GitHub Pages.
 */
export function pageMediaUrl(slug: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const root = base.endsWith('/') ? base : `${base}/`;
  return `${root}footage/pages/${slug}.html`;
}

export interface FootageFilters {
  query: string;
  section: FootageSection | 'all';
  category: string | 'all';
  orientation: Orientation | 'all';
  resolution: ResolutionLabel | 'all';
  audioOnly: boolean;
  kind: 'all' | 'external' | 'procedural' | 'local-loop' | 'page';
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
