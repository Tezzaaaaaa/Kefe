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
    id: 'loops',
    label: 'Motion loops',
    description:
      'Ten original 4K clips rendered by Kefe Studio, authored frame-perfect so they loop forever. Bundled and silent.',
  },
  {
    id: 'stock',
    label: 'Stock footage',
    description: 'Real-world cinematography for photographic backdrops. External collections, downloaded by you.',
  },
  {
    id: 'ambient',
    label: 'Ambient backgrounds',
    description: 'Weather, light and atmosphere. Includes procedural ambience rendered locally.',
  },
  {
    id: 'assets',
    label: 'Visual assets',
    description: 'Abstract, spatial and light-driven textures. Procedural presets plus external collections.',
  },
];

export const FOOTAGE_ENTRIES: FootageEntry[] = [
  // -------------------------------------------------------------- motion loops
  bundledLoop(
    'loop-aurora-veil',
    'Night ambience',
    'Aurora veil',
    'aurora-veil',
    'Slow curtains of teal and violet light drifting over a starfield. A six-second 4K loop with no cut point — the last frame meets the first.',
  ),
  bundledLoop(
    'loop-ocean-caustics',
    'Water ambience',
    'Ocean caustics',
    'ocean-caustics',
    'Sunlight refracting through deep water, with slow caustic lines and soft surface shimmer. Seamless 4K loop.',
  ),
  bundledLoop(
    'loop-silk-dunes',
    'Abstract & ambient',
    'Silk dunes',
    'silk-dunes',
    'Layered dusk-coloured ridges folding like silk. A gentle, continuous 4K loop for warm, quiet verses.',
  ),
  bundledLoop(
    'loop-nebula-drift',
    'Space & astronomy',
    'Nebula drift',
    'nebula-drift',
    'Violet, magenta and teal clouds drifting across a dense starfield. Endless 4K loop with a slow breathing motion.',
  ),
  bundledLoop(
    'loop-liquid-chrome',
    'Fluid motion',
    'Liquid chrome',
    'liquid-chrome',
    'Polished silver waves rippling through light and shadow. High-contrast 4K loop for graphic, modern typography.',
  ),
  bundledLoop(
    'loop-golden-haze',
    'Particles & light',
    'Golden haze',
    'golden-haze',
    'Warm backlit bokeh blooming through amber haze. A soft 4K loop that never repeats a visible seam.',
  ),
  bundledLoop(
    'loop-polar-night',
    'Night ambience',
    'Polar night',
    'polar-night',
    'Aurora ribbons over a still mountain ridge, with falling snow and a low moon. Seamless 4K loop.',
  ),
  bundledLoop(
    'loop-ember-glow',
    'Fire & warmth',
    'Ember glow',
    'ember-glow',
    'Embers rising through smoke above a low fire. A warm, slow 4K loop for intimate, low-light sections.',
  ),
  bundledLoop(
    'loop-prism-mesh',
    'Neon & glow',
    'Prism mesh',
    'prism-mesh',
    'Cyan, magenta and amber light fields blending into a soft gradient mesh. Endless 4K loop for saturated titles.',
  ),
  bundledLoop(
    'loop-moonlit-ripple',
    'Water ambience',
    'Moonlit ripple',
    'moonlit-ripple',
    'Moonlight on slow water, with expanding rings and a silver reflection. A calm 4K loop with a perfect seam.',
  ),

  // ------------------------------------------------------------- stock footage
  external('stock-nature', 'stock', 'Nature & landscapes', 'Mountain valley sunrise', 'mountain valley sunrise', 'Wide natural vistas with slow camera moves; strong for open, calm verses.', { resolution: '4K', orientation: 'Landscape', duration: '15–40s' }),
  external('stock-ocean', 'stock', 'Ocean & beaches', 'Aerial ocean coastline', 'aerial ocean waves coastline', 'Aerial and low-angle sea movement; pairs with reverb-heavy mixes.', { resolution: '4K', orientation: 'Landscape' }),
  external('stock-waterfall', 'stock', 'Waterfalls & rivers', 'Waterfall in slow motion', 'waterfall slow motion river', 'Flowing water and river detail for continuous motion.', { duration: '10–30s' }),
  external('stock-forest', 'stock', 'Forests & wildlife', 'Misty forest light', 'misty forest wildlife', 'Light through canopy, mist and wildlife detail.', { resolution: '4K' }),
  external('stock-sunrise', 'stock', 'Sunrise & sunset', 'Golden hour timelapse', 'sunset golden hour timelapse', 'Timelapse and golden-hour light for warm palettes.', { orientation: 'Both' }),
  external('stock-aerial', 'stock', 'Cinematic & aerial', 'Cinematic drone landscape', 'cinematic drone aerial landscape', 'Drone moves and cinematic wide shots.', { resolution: '4K', orientation: 'Landscape' }),
  external('stock-city', 'stock', 'City & architecture', 'City traffic at night', 'city architecture night traffic', 'Buildings, streets and traffic for urban narratives.', { orientation: 'Portrait' }),
  external('stock-seasonal', 'stock', 'Seasonal scenery', 'Autumn leaves and snow', 'autumn leaves snow winter', 'Seasonal atmosphere across the year.', {}),
  external('stock-underwater', 'stock', 'Underwater', 'Underwater light rays', 'underwater ocean light rays', 'Submerged light, bubbles and marine movement.', { resolution: '4K' }),
  external('stock-desert', 'stock', 'Desert & canyons', 'Desert canyon overlook', 'desert canyon aerial', 'Sun-baked rock walls and slow aerial sweeps; strong for wide, patient openings.', { resolution: '4K', orientation: 'Landscape', duration: '15–40s' }),
  external('stock-snow', 'stock', 'Snow & ice', 'Snow peaks timelapse', 'snow mountains timelapse', 'Clouds pouring over white ridgelines; clean and cool behind minimal type.', { resolution: '4K', orientation: 'Landscape' }),
  external('stock-tropics', 'stock', 'Islands & tropics', 'Tropical island aerial', 'tropical island aerial', 'Turquoise water circling green islands; bright, optimistic summer energy.', { resolution: '4K', orientation: 'Landscape' }),
  external('stock-countryside', 'stock', 'Countryside', 'Rolling countryside', 'countryside fields aerial', 'Patchwork fields and hedgerows from above; gentle motion for folk and acoustic cuts.', { orientation: 'Both' }),
  external('stock-neon-street', 'stock', 'City & architecture', 'Neon street at night', 'neon street night', 'Wet asphalt, signage glow and passing headlights for night-drive narratives.', { orientation: 'Both' }),
  external('stock-aurora', 'stock', 'Night skies', 'Aurora over mountains', 'aurora borealis mountains', 'Real northern lights moving over dark ridgelines — the photographic counterpart to the procedural aurora.', { resolution: '4K', orientation: 'Landscape' }),
  external('stock-wildlife', 'stock', 'Forests & wildlife', 'Wildlife in slow motion', 'wildlife slow motion', 'Close, patient animal detail; pairs well with sparse, held instrumentation.', { orientation: 'Both' }),
  external('stock-volcano', 'stock', 'Volcanic', 'Volcanic landscape', 'volcanic aerial landscape', 'Ash fields, steam vents and black sand; dramatic contrast for heavy sections.', { resolution: '4K', orientation: 'Landscape' }),

  // ---------------------------------------------------------- ambient backgrounds
  procedural('ambient-rain', 'ambient', 'Rain & storms', 'Rain', 'Procedural rain streaks over a cool night gradient. Renders and exports locally.', 'ambient-rain'),
  external('ambient-storm', 'ambient', 'Rain & storms', 'Storm clouds and lightning', 'storm clouds lightning timelapse', 'Storm skies and lightning for tension.', { duration: '10–30s' }),
  procedural('ambient-embers', 'ambient', 'Fire & warmth', 'Embers', 'Drifting warm particles over deep shadow. Procedural, with adjustable density and glow.', 'ambient-embers'),
  external('ambient-fire', 'ambient', 'Fire & warmth', 'Fireplace close-up', 'fireplace crackling fire close up', 'Fireplaces, candles and warm practical light.', { resolution: '4K', hasAudio: true }),
  external('ambient-slow-living', 'ambient', 'Slow living', 'Slow morning textures', 'slow living morning coffee linen', 'Quiet domestic detail and slow, tactile motion.', { orientation: 'Portrait' }),
  external('ambient-ocean-sound', 'ambient', 'Ocean ambience', 'Ocean surface and sound', 'ocean waves slow motion', 'Ocean surfaces for calm, sustained backdrops.', { hasAudio: true }),
  external('ambient-forest-sound', 'ambient', 'Forest ambience', 'Forest canopy light', 'forest sunlight leaves', 'Forest canopy and dappled light.', { hasAudio: true }),
  external('ambient-water', 'ambient', 'Water ambience', 'Water surface ripples', 'water surface ripples slow motion', 'Water surfaces, ripples and reflections.', {}),
  external('ambient-night', 'ambient', 'Night ambience', 'Night sky timelapse', 'night sky stars timelapse', 'Night skies, city glow and nocturnal light.', { resolution: '4K' }),
  external('ambient-clouds', 'ambient', 'Cloudscapes', 'Cloud timelapse', 'clouds timelapse sky', 'Cloud movement and sky gradients.', { orientation: 'Both' }),
  external('ambient-fog', 'ambient', 'Fog & mist', 'Fog drifting through trees', 'fog forest morning', 'Slow ground fog threading between trunks; hushed and cinematic.', { orientation: 'Both' }),
  external('ambient-candles', 'ambient', 'Fire & warmth', 'Candle flames in the dark', 'candle flame dark', 'Close candle flames breathing against black; intimate and quiet.', { resolution: '4K' }),
  external('ambient-campfire', 'ambient', 'Night ambience', 'Campfire under the stars', 'campfire night stars', 'Sparks rising into a dark sky; warmth for late-song sections.', { orientation: 'Landscape' }),
  external('ambient-snowfall', 'ambient', 'Snow & ice', 'Snow falling at night', 'snow falling night', 'Soft flakes crossing a lamp-lit dark; gentle winter texture.', { orientation: 'Both' }),
  external('ambient-reflections', 'ambient', 'Rain & storms', 'Rain reflections on pavement', 'rain reflections city night', 'Neon smeared across wet ground after rain; moody urban atmosphere.', { orientation: 'Both' }),
  external('ambient-steam', 'ambient', 'Slow living', 'Steam in morning light', 'steam morning light', 'Backlit steam curling off a cup; tactile slow-living detail.', { orientation: 'Portrait' }),

  // ------------------------------------------------------------- visual assets
  procedural('assets-solid', 'assets', 'Minimal textures', 'Solid colour', 'A flat colour field with optional paper grain — the quietest backdrop, useful when the type should carry everything.', 'solid'),
  procedural('assets-grain', 'assets', 'Minimal textures', 'Grain Field', 'Monochrome gradient with living film grain and a deep vignette. Procedural.', 'grain-field'),
  procedural('assets-light-field', 'assets', 'Light & shadows', 'Night Gradient', 'Slow, drifting light fields with film grain. The workhorse procedural backdrop.', 'night-gradient'),
  procedural('assets-bloom', 'assets', 'Abstract & ambient', 'Prism Bloom', 'Saturated colour blooms with a glassy falloff. Procedural.', 'prism-bloom'),
  procedural('assets-obscura-mesh', 'assets', 'Abstract & ambient', 'Obscura Mesh', 'Layered, softly blended colour fields with atmospheric depth and fine film grain. Rendered locally.', 'obscura-mesh'),
  procedural('assets-vinyl-turntable', 'assets', 'Record players', 'Vinyl Turntable', 'A three-quarter studio view of a detailed record deck, with spinning vinyl, a tracking tonearm and subtle audio-reactive lighting. Rendered locally.', 'vinyl-turntable'),
  procedural('assets-synthwave', 'assets', 'Retro & synthwave', 'Synthwave Horizon', 'A striped neon sunset, layered mountain silhouettes and an endless perspective grid. Audio-reactive glow, rendered locally.', 'synthwave-horizon'),
  external('assets-space', 'assets', 'Space & astronomy', 'Nebulae and star fields', 'space nebula stars galaxy', 'Nebulae, star fields and orbital imagery.', { resolution: '4K' }),
  external('assets-smoke', 'assets', 'Smoke & fog', 'Smoke on black', 'smoke fog black background', 'Smoke plumes and fog on dark backgrounds.', {}),
  external('assets-fluid', 'assets', 'Fluid motion', 'Ink in water', 'ink in water abstract', 'Ink, paint and fluid behaviour.', {}),
  external('assets-geometric', 'assets', 'Geometric visuals', 'Abstract geometric loops', 'abstract geometric loop motion', 'Geometric loops and graphic motion.', {}),
  external('assets-particles', 'assets', 'Particles & light', 'Bokeh and light particles', 'particles light bokeh loop', 'Glints, bokeh and particle fields.', {}),
  external('assets-neon', 'assets', 'Neon & glow', 'Neon signage', 'neon lights glow loop', 'Neon signage and coloured glow.', { orientation: 'Portrait' }),
  procedural('assets-aurora-band', 'assets', 'Night ambience', 'Aurora band', 'Drifting polar curtains over a twinkling starfield, rendered locally with adjustable sky, curtain colour and drift.', 'aurora-band'),
  procedural('assets-light-rays', 'assets', 'Light & shadows', 'Light rays', 'Volumetric shafts fanning from a high source, with swaying beams and floating motes. Rendered locally.', 'light-rays'),
  external('assets-lightleak', 'assets', 'Film effects', 'Film burn light leaks', 'film burn light leak', 'Warm analogue leaks flashing across the frame; punchy for transitions between sections.', {}),
  external('assets-holographic', 'assets', 'Abstract & ambient', 'Holographic foil', 'holographic foil abstract', 'Iridescent foil rippling through colour; glossy and modern behind crisp typography.', {}),
  external('assets-sunset-sky', 'assets', 'Light & shadows', 'Minimal sunset sky', 'sunset gradient sky clean', 'Almost empty gradient skies at dusk; colour without distraction.', { orientation: 'Both' }),
  external('assets-fabric', 'assets', 'Textile', 'Silk in motion', 'silk fabric slow motion', 'Slow-motion folds of satin and silk; tactile luxury for ballads.', {}),
  external('assets-marble', 'assets', 'Stone & texture', 'Flowing marble texture', 'marble texture abstract', 'Polished stone with drifting veining; solid and timeless.', {}),
  external('assets-coderain', 'assets', 'Digital', 'Digital code rain', 'digital code rain motion', 'Falling characters and data streams for electronic and glitch-leaning tracks.', { orientation: 'Both' }),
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
