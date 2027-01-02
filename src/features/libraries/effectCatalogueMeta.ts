/**
 * Browsing metadata for the Lyric treatments library.
 *
 * Every treatment carries four facets used by the library's filters:
 * visual style, theme, mood and animation type. The table is keyed by
 * renderer id and written in a compact code form (`style|theme|mood|motion`,
 * each facet a space-separated list of codes) so the whole catalogue stays
 * reviewable at a glance. `parseEffectFacets` expands the codes and rejects
 * anything unknown; the catalogue test fails when a registered treatment has
 * no entry, so new treatments cannot ship untagged.
 *
 * Treatments, categories and renderers are owned by the registry. This file
 * only describes them for browsing and never changes how they render.
 */

export const FACET_KEYS = ['group', 'style', 'theme', 'mood', 'motion'] as const;
export type FacetKey = (typeof FACET_KEYS)[number];
/** Facets that describe a treatment's character (the group is the category). */
export const TAG_FACET_KEYS = ['style', 'theme', 'mood', 'motion'] as const;
export type TagFacetKey = (typeof TAG_FACET_KEYS)[number];

export const FACET_LABELS: Record<TagFacetKey, string> = {
  style: 'Style',
  theme: 'Theme',
  mood: 'Mood',
  motion: 'Animation',
};

const STYLE = {
  ed: 'Editorial',
  re: 'Retro',
  y2k: 'Y2K & digital',
  neon: 'Neon & glow',
  hw: 'Handwritten',
  pr: 'Print & grain',
  chrome: '3D & chrome',
  pop: 'Pop & bold',
  min: 'Minimal',
} as const;

const THEME = {
  night: 'Nightlife',
  cinema: 'Cinema',
  nature: 'Nature',
  tech: 'Tech & space',
  street: 'Street',
  seasonal: 'Seasonal',
  romance: 'Romance',
} as const;

const MOOD = {
  energy: 'Energetic',
  playful: 'Playful',
  calm: 'Calm',
  moody: 'Moody',
  nostalgic: 'Nostalgic',
  dreamy: 'Dreamy',
  dramatic: 'Dramatic',
  intense: 'Intense',
} as const;

const MOTION = {
  letter: 'Letter by letter',
  word: 'Word by word',
  line: 'Line by line',
  write: 'Write-on',
  glitch: 'Glitch & jitter',
  bounce: 'Bounce & spring',
  camera: '3D & camera',
  ambient: 'Shimmer & ambient',
} as const;

const CODE_TABLES: Record<TagFacetKey, Record<string, string>> = {
  style: STYLE,
  theme: THEME,
  mood: MOOD,
  motion: MOTION,
};

/** Facet values for one treatment, as display labels. */
export interface EffectFacets {
  style: string[];
  theme: string[];
  mood: string[];
  motion: string[];
}

/**
 * Curated facets per treatment id. Format: `style|theme|mood|motion`.
 * Keep each facet to one to three codes so the filters stay meaningful.
 */
const FACET_CODES: Record<string, string> = {
  // Y2K emblem studio sheet
  'y2k-netwrkz': 'y2k|tech|energy|ambient',
  'y2k-liquid-chrome': 'chrome y2k|tech|energy|ambient',
  'y2k-holographic-foil': 'chrome y2k|tech night|dreamy|ambient',
  'y2k-krypton-orbit': 'y2k|tech|dreamy|camera',
  'y2k-cyber-studio': 'y2k|tech|intense|glitch',
  'y2k-xenon-oval': 'y2k pop|night|energy|ambient',
  'y2k-acid-smiley': 'pop y2k|night|playful|bounce',
  'y2k-warehouse-strobe': 'y2k neon|night|intense|glitch',
  'y2k-adp-oval': 'y2k pop|night|energy|ambient',
  'y2k-billion-bucks': 'pop y2k|street|playful|bounce',
  'y2k-fisheye-sphere': 'chrome|tech|dreamy|camera',
  'y2k-aqua-gel': 'chrome y2k|tech|dreamy|ambient',
  // Inkbleed print presets
  'inkbleed-pixelated': 'pr pop|street|intense|ambient',
  'inkbleed-receipt': 'pr min|street|calm|line',
  'inkbleed-encore': 'pop|night|energy|line',
  'inkbleed-grunge': 'pr re|street|moody|line',
  'inkbleed-blurry': 'pr|night|dreamy|ambient',
  'inkbleed-halftone': 'pr re|street|nostalgic|ambient',
  // Core and editorial treatments
  'polestar-marking': 'min ed|tech|calm|line',
  'hello-neon': 'neon min|night|dreamy|write',
  'aux-strips': 'min y2k|tech|calm|line',
  'vhs-osd': 're y2k|night|nostalgic|line',
  'sunset-label': 'pop re|street|energy|line',
  mamdanistan: 'ed pr|street|dramatic|line',
  brat: 'min pop|night|playful|word',
  'gta-vi': 're pop|street|energy|letter',
  scrawl: 'hw|romance|calm|write',
  bubblegum: 'pop chrome|romance|playful|bounce',
  slice: 'y2k|tech|intense|glitch',
  swash: 'ed hw|romance|dramatic|write',
  brush: 'hw ed|cinema|dramatic|write',
  'dust-off': 'ed|cinema|nostalgic|ambient',
  glitch: 'y2k|tech|intense|glitch',
  'neon-glow': 'neon|night|moody|ambient',
  'cyber-hud': 'y2k|tech|intense|ambient',
  'quantum-shift': 'y2k chrome|tech|dreamy|letter camera',
  'crt-phosphor': 're y2k|tech|nostalgic|letter',
  'vhs-tracking': 're|night|nostalgic|glitch',
  'vaporwave-grid': 're neon|night|dreamy|camera',
  'wrap-slide': 'pop y2k|tech|playful|letter',
  'lets-boil': 'pop pr|street|playful|ambient',
  'margin-note': 'hw min|romance|calm|write',
  'dry-brush': 'hw|cinema|dramatic|write',
  'kinetic-spray': 'pr hw|street|energy|write',
  'liquid-chrome-3d': 'chrome|tech|dramatic|camera',
  // Holiday and new year collections
  christmas: 'hw ed|seasonal|nostalgic|word ambient',
  'new-year-2027': 'pop chrome|seasonal night|energy|word ambient',
  // Sculpt series
  'sculpt-relief': 'chrome min|cinema|calm|camera',
  'sculpt-paper': 'chrome min|cinema|calm|camera',
  'sculpt-monolith': 'min chrome|cinema|dramatic|camera',
  'sculpt-bevel': 'chrome min|tech|calm|camera',
  'sculpt-chalk': 'hw chrome|romance|dreamy|write',
  'sculpt-chrome': 'chrome|tech|dramatic|camera',
  'sculpt-y2k-pink': 'y2k chrome|romance|dreamy|ambient',
  'sculpt-matrix': 'y2k|tech street|energy|line',
  'sculpt-gloss': 'chrome pop|romance|playful|bounce',
  'sculpt-roll': 'chrome|cinema|dramatic|camera line',
  'sculpt-tunnel': 'neon chrome|night|dreamy|camera',
  'sculpt-crt': 're y2k|tech|nostalgic|glitch',
  'sculpt-vhs': 're y2k|tech|nostalgic|glitch',
  // Kinetic series
  'kinetic-rollin': 'chrome|cinema|energy|camera line',
  'kinetic-hello': 'neon|night|energy|line',
  'kinetic-boom': 'pr pop|street|energy|word',
  'kinetic-stipple': 'pr|tech|intense|bounce',
  'kinetic-cub': 'pr|street|energy|ambient',
  // GSAP choreography
  'gsap-choreography': 'min|cinema|dramatic|letter',
  'gsap-flight-path': 'min|tech|dreamy|letter',
  'gsap-trampoline': 'pop|night|playful|bounce',
  'gsap-reflow': 'pop min|night|energy|word',
  'gsap-mosaic': 'pop y2k|tech|playful|letter',
  'gsap-blowout': 'pop|night|intense|line',
  // Remaining registered treatments
  'acid-glow': 'neon|night|dreamy|ambient',
  jelly: 'pop chrome|romance|playful|bounce word',
  'ink-bleed': 'pr ed|cinema|dramatic|line',
  'pop-stack': 'pop re|street|energy|letter',
  'neon-flow': 'neon|night|dreamy|ambient',
  'echo-dash': 'pop min|tech|energy|word',
  'ransom-note': 'pr pop|street|intense|letter',
  'zoom-burst': 're|cinema|dramatic|camera',
  'riso-skate': 'pr re|street|playful|word',
  'vintage-bundle': 're pr|street|nostalgic|ambient',
  apple: 'min ed|night|calm|letter',
  chains: 'pop re|romance|playful|bounce',
  'film-grain': 're pr|cinema|nostalgic|ambient',
  'type-pair': 're pr|street|dramatic|line',
  freehand: 'hw|nature|calm|write',
  'title-sequence': 'pop min|cinema|energy|word',
  'chromatic-split': 'pop pr|seasonal|playful|bounce',
  anamorphic: 'pr|street|playful|glitch',
  'kinetic-pop': 'pop|night|energy|bounce',
  'typewriter-fill': 're|tech|nostalgic|letter',
  gothic: 'ed|cinema|moody|ambient',
  cracked: 're pr|street|moody|line',
  a24: 'min ed|cinema|calm|line',
  highway: 'min re|street|calm|line',
  panel: 'ed|cinema|dramatic|camera',
  summit: 're ed|nature|nostalgic|write',
  spectral: 'chrome|tech|dreamy|camera',
  collage: 'pr hw|nature|nostalgic|line',
  rain: 're neon|night|moody|ambient',
  mural: 'ed|romance|calm|ambient',
  rosehill: 'hw pr|romance|calm|line',
  alpine: 'ed re|nature|calm|line',
  beach: 'pop re|seasonal nature|playful|bounce',
  meadow: 'hw re|nature|playful|write',
  linen: 'ed hw|nature|calm|line',
  'poster-bloom': 'min ed|nature romance|dreamy|ambient',
  groove: 're pop|night|playful|bounce',
};

function expandFacet(key: TagFacetKey, codes: string): string[] {
  const table = CODE_TABLES[key];
  return codes
    .split(' ')
    .filter(Boolean)
    .map((code) => {
      const label = table[code];
      if (!label) throw new Error(`Unknown ${key} code "${code}" in treatment facets.`);
      return label;
    });
}

/** Expand one compact facet entry into display labels. Throws on unknown codes. */
export function parseEffectFacets(entry: string): EffectFacets {
  const parts = entry.split('|');
  if (parts.length !== 4) throw new Error(`Facet entry "${entry}" needs four segments.`);
  const [style = '', theme = '', mood = '', motion = ''] = parts;
  return {
    style: expandFacet('style', style),
    theme: expandFacet('theme', theme),
    mood: expandFacet('mood', mood),
    motion: expandFacet('motion', motion),
  };
}

/** Facets for a renderer id, or an empty set when the treatment is untagged. */
export function effectFacets(id: string): EffectFacets {
  const entry = FACET_CODES[id];
  return entry ? parseEffectFacets(entry) : { style: [], theme: [], mood: [], motion: [] };
}

export function hasEffectFacets(id: string): boolean {
  return id in FACET_CODES;
}

/** Ids that carry facet data. Exposed for the catalogue completeness test. */
export const TAGGED_EFFECT_IDS: readonly string[] = Object.keys(FACET_CODES);

/**
 * Optional release dates (ISO `YYYY-MM-DD`) for treatments, used by "Newest".
 * Git cannot date treatments in this repository (history is one squashed
 * commit), so entries are added by hand as treatments ship. Treatments without
 * a date fall back to registration order.
 */
export const EFFECT_ADDED: Readonly<Record<string, string>> = {};

/** Release date for a treatment, or `undefined` when it has none recorded. */
export function effectAddedOn(id: string): string | undefined {
  return EFFECT_ADDED[id];
}

/** Every label a facet can show, in a stable display order. */
export const FACET_OPTIONS: Record<TagFacetKey, readonly string[]> = {
  style: Object.values(STYLE),
  theme: Object.values(THEME),
  mood: Object.values(MOOD),
  motion: Object.values(MOTION),
};

/**
 * Per-treatment specimen fit. A value below 1 scales that treatment's type in
 * the library previews only (never in a project), so naturally large
 * typography keeps its composition inside the fixed tile without clipping.
 */
export const SPECIMEN_FIT: Record<string, number> = {
  // Full-size type runs to the top and bottom edges of the frame.
  'kinetic-hello': 0.88,
};
