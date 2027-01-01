/**
 * Typography registry for the studio's typeface picker.
 *
 * Every entry maps to a webfont Kefe self-hosts: the files live in
 * `src/assets/fonts/<slug>/`, the `@font-face` rules in `src/design/fonts.css`,
 * and the licence for each family in its folder plus
 * `THIRD_PARTY_NOTICES.md`. Only SIL OFL 1.1 / Apache-2.0 families are listed —
 * no personal-use, demo or trial faces.
 *
 * Families are downloaded only when they are actually used (see
 * `fontLoading.ts`), so a long picker list costs nothing at first paint.
 */
import { FONT_FACE_DATA } from './fontFaceData';
import type { FontFoundry, VendoredFontFace } from './fontFaceTypes';
import { faceForFamily, getFace, loadFace, stackForFace, warmStack } from './fontLoading';

export interface FontDefinition {
  id: string;
  label: string;
  family: string;
  stack: string;
  category: 'Sans' | 'Serif' | 'Display' | 'Mono' | 'Script';
  weights: number[];
  /** Short specimen sentence shown in the font picker. */
  specimen: string;
  description: string;
  /** Upstream source of the family, shown next to the description. */
  foundry: FontFoundry;
}

interface PickerEntry {
  id: string;
  label: string;
  category: FontDefinition['category'];
  specimen: string;
  description: string;
  /** Restrict the weight menu; defaults to every weight the file offers. */
  weights?: number[];
}

/**
 * Curated order: workhorse UI faces first, then display, serif, mono and
 * script. Every id is also the folder name under `src/assets/fonts/`.
 */
const PICKER: PickerEntry[] = [
  // ---- Sans / bilingual workhorses -------------------------------------
  { id: 'inter', label: 'Inter', category: 'Sans', specimen: 'Clear as morning', description: 'Neutral interface sans. The default for restraint.' },
  { id: 'instrument-sans', label: 'Instrument Sans', category: 'Sans', specimen: 'Modern and even', description: 'Geometric-grotesque sans with a width axis; replaces Fontshare Satoshi.' },
  { id: 'geist', label: 'Geist', category: 'Sans', specimen: 'Sharp and modern', description: 'Swiss-style interface sans by Vercel (OFL).' },
  { id: 'space-grotesk', label: 'Space Grotesk', category: 'Sans', specimen: 'Signal over noise', description: 'Geometric grotesk with a technical edge.' },
  { id: 'familjen-grotesk', label: 'Familjen Grotesk', category: 'Sans', specimen: 'Filed with flair', description: 'Expressive Swedish grotesque; replaces Fontshare Cabinet Grotesk.' },
  { id: 'manrope', label: 'Manrope', category: 'Sans', specimen: 'Warm and plain', description: 'Warm semi-geometric sans; replaces Fontshare Ranade.' },
  { id: 'fredoka', label: 'Fredoka', category: 'Sans', specimen: 'Take it easy', description: 'Rounded geometric sans with real weight range; replaces Fontshare Chillax.' },
  { id: 'apfel-grotezk', label: 'Apfel Grotezk', category: 'Sans', specimen: 'Quietly offbeat', description: 'Collletttivo grotesque with softened, slightly odd shapes.' },
  { id: 'junction', label: 'Junction', category: 'Sans', specimen: 'A quiet workhorse', description: 'Humanist sans from The League of Moveable Type.' },
  { id: 'archivo-narrow', label: 'Archivo Narrow', category: 'Sans', specimen: 'Fits a long line', description: 'Narrow grotesque for dense lyrics.' },
  { id: 'techna-sans', label: 'Techna Sans', category: 'Sans', specimen: 'A consistent lyric voice', description: 'Bundled sharp geometric sans used by the LyricFX treatments.' },
  { id: 'blue-highway', label: 'Blue Highway', category: 'Sans', specimen: 'Open road signage', description: 'Signage sans with a condensed bold, from the Typodermic public domain (CC0).' },
  { id: 'anklepants', label: 'Anklepants', category: 'Sans', specimen: 'GROUP W EYEWITNESS', description: 'Condensed broadcast grotesque, Typodermic public domain (CC0).' },
  { id: 'mesmerize', label: 'Mesmerize', category: 'Sans', specimen: 'Wired for the future', description: 'Geometric techno sans with a real bold, Typodermic public domain (CC0).' },
  // ---- Display ----------------------------------------------------------
  { id: 'bricolage-grotesque', label: 'Bricolage Grotesque', category: 'Display', specimen: 'Make it clash', description: 'Punchy display grotesque with optical size; replaces Fontshare Clash Display.' },
  { id: 'anton', label: 'Anton', category: 'Display', specimen: 'LOUD AND CLEAR', description: 'Tall condensed display face for impact lines.' },
  { id: 'bebas-neue', label: 'Bebas Neue', category: 'Display', specimen: 'POSTER TYPE', description: 'Caps-only condensed classic, poster and title energy.' },
  { id: 'absans', label: 'Absans', category: 'Display', specimen: 'Round the edges', description: 'Soft geometric display sans.' },
  { id: 'norwester', label: 'Norwester', category: 'Display', specimen: 'NORTH BY WEST', description: 'Condensed geometric caps.' },
  { id: 'mattone', label: 'Mattone', category: 'Display', specimen: 'Brick by brick', description: 'Chunky contemporary display.' },
  { id: 'reglo', label: 'Reglo', category: 'Display', specimen: 'HEAVY RULE', description: 'Tough, blocky bold.' },
  { id: 'poetsen-one', label: 'Poetsen One', category: 'Display', specimen: 'Sweet and bold', description: 'Rounded heavy display.' },
  { id: 'sprat', label: 'Sprat', category: 'Display', specimen: 'Hairline extended', description: 'Collletttivo display grotesque, thin to extended.' },
  { id: 'ostrich-sans', label: 'Ostrich Sans', category: 'Display', specimen: 'LEAN AND TALL', description: 'Condensed display sans from The League of Moveable Type.' },
  { id: 'chunk-five', label: 'Chunk Five', category: 'Display', specimen: 'HEAVY SLAB', description: 'Poster slab from The League of Moveable Type.' },
  { id: '1980-portable', label: '1980 Portable', category: 'Display', specimen: 'SKA IS THE FUTURE', description: 'Condensed retro sans with tilted letterforms, Typodermic public domain (CC0).' },
  { id: '256-bytes', label: '256 Bytes', category: 'Display', specimen: 'SYSTEM LOADING', description: 'Pixel display extrapolated from the Altair 8800 logo, Typodermic CC0.' },
  { id: 'adriator', label: 'Adriator', category: 'Display', specimen: 'GAME SHOW SHINE', description: 'Striped display with thick-and-thin contrast, Typodermic public domain (CC0).' },
  { id: 'angerpoise-lampshade', label: 'Angerpoise Lampshade', category: 'Display', specimen: 'AWKWARD ANGLES', description: 'Angular novelty display, Typodermic public domain (CC0).' },
  { id: 'manbow-solid', label: 'Manbow Solid', category: 'Display', specimen: 'DECO DETAILS', description: 'Art Deco display with looping detail, Typodermic public domain (CC0).' },
  { id: 'mango', label: 'Mango', category: 'Display', specimen: 'Scribbled loud', description: 'Sharpie-drawn marker display, Typodermic public domain (CC0).' },
  { id: 'metal-lord', label: 'Metal Lord', category: 'Display', specimen: 'HEAVY METAL', description: 'Spiked metal logotype style, Typodermic public domain (CC0).' },
  { id: 'minisystem', label: 'Minisystem', category: 'Display', specimen: 'STEREO 1 9 9 4', description: 'Segmented LED display from hi-fi front panels, Typodermic CC0.' },
  { id: 'neuropol', label: 'Neuropol', category: 'Display', specimen: 'Y2K READY', description: 'Wide techno face after Digital Sans, Typodermic public domain (CC0).' },
  // ---- Serif ------------------------------------------------------------
  { id: 'instrument-serif', label: 'Instrument Serif', category: 'Serif', specimen: 'Quietly cinematic', description: 'Fine-stroke serif for understated lyric cards.' },
  { id: 'playfair-display', label: 'Playfair Display', category: 'Serif', specimen: 'Elegant, editorial', description: 'High-contrast editorial serif with real presence.' },
  { id: 'spectral', label: 'Spectral', category: 'Serif', specimen: 'Read me slowly', description: 'Screen-first literary serif.' },
  { id: 'aleo', label: 'Aleo', category: 'Serif', specimen: 'Friendly slab', description: 'Contemporary slab serif.' },
  { id: 'bitter', label: 'Bitter', category: 'Serif', specimen: 'Strong slab', description: 'Sturdy slab for long lines.' },
  { id: 'oranienbaum', label: 'Oranienbaum', category: 'Serif', specimen: 'Fine contrast', description: 'High-contrast antiqua.' },
  { id: 'bagnard', label: 'Bagnard', category: 'Serif', specimen: 'Old stone capitals', description: 'Carved, historical serif.' },
  { id: 'bagnard-sans', label: 'Bagnard Sans', category: 'Sans', specimen: 'Carved, no serifs', description: 'Sans companion to Bagnard.' },
  { id: 'basteleur', label: 'Basteleur', category: 'Serif', specimen: 'Carved and singing', description: 'Velvetyne display serif drawn for posters and protest type.' },
  { id: 'coconat', label: 'Coconat', category: 'Serif', specimen: 'A held breath', description: 'Collletttivo serif with high-contrast, lyrical forms.' },
  { id: 'messapia', label: 'Messapia', category: 'Serif', specimen: 'Ancient, but new', description: 'Collletttivo display serif with antique, carved proportions.' },
  { id: 'sorts-mill-goudy', label: 'Sorts Mill Goudy', category: 'Serif', specimen: 'Set in good company', description: 'The League of Moveable Type revival of Goudy’s Mill Sorts.' },
  { id: 'fanwood-text', label: 'Fanwood Text', category: 'Serif', specimen: 'Letters with a past', description: 'Book serif from The League of Moveable Type.' },
  { id: 'risaltyp', label: 'Risaltyp', category: 'Serif', specimen: 'Rough-cut letters', description: 'Bundled gluk serif used by the Riso Skate treatment.' },
  // ---- Mono -------------------------------------------------------------
  { id: 'jetbrains-mono', label: 'JetBrains Mono', category: 'Mono', specimen: 'TIMECODE 00:12', description: 'Monospaced texture for technical or terminal treatments.' },
  { id: 'courier-prime', label: 'Courier Prime', category: 'Mono', specimen: 'A typed confession', description: 'Typewriter face for letter and archive treatments.' },
  { id: 'trispace', label: 'Trispace', category: 'Mono', specimen: 'THREE WIDTHS', description: 'Semi-monospaced technical face.' },
  { id: 'vt323', label: 'VT323', category: 'Mono', specimen: 'SIGNAL RECEIVED', description: 'Pixel terminal face; use sparingly and at large sizes.' },
  { id: 'ibm-plex-mono', label: 'IBM Plex Mono', category: 'Mono', specimen: 'QUEUE 00:03:41', description: 'Engineered mono with clear digits; the TC-90 player’s terminal face.' },
  { id: '6809-chargen', label: '6809 Chargen', category: 'Mono', specimen: '10 PRINT HELLO', description: 'Dot-matrix character generator, Typodermic public domain (CC0).' },
  { id: 'nk57-monospace', label: 'NK57 Monospace', category: 'Mono', specimen: 'const lyric = 1', description: 'Programmer monospace in 60 styles, Typodermic public domain (CC0).' },
  // ---- Script / handwriting --------------------------------------------
  { id: 'permanent-marker', label: 'Permanent Marker', category: 'Script', specimen: 'Written by hand', description: 'Thick marker lettering for hand-cut, annotated lyrics.' },
  { id: 'caveat-brush', label: 'Caveat Brush', category: 'Script', specimen: 'A quick note', description: 'A lighter brush script for informal asides.' },
  { id: 'redressed', label: 'Redressed', category: 'Script', specimen: 'Signed with love', description: 'Connected calligraphic script (Apache-2.0).' },
  { id: 'grand-hotel', label: 'Grand Hotel', category: 'Script', specimen: 'Late checkout', description: 'Vintage title-card script.' },
];

/**
 * Ids used by projects saved before the Fontshare families were replaced.
 * They now resolve to the licence-clean face that took their place, so old
 * projects keep their layout instead of silently falling back to Inter.
 */
export const LEGACY_FONT_ALIASES: Record<string, string> = {
  satoshi: 'instrument-sans',
  'clash-display': 'bricolage-grotesque',
  'cabinet-grotesk': 'familjen-grotesk',
  chillax: 'fredoka',
  ranade: 'manrope',
};

/** Weights worth offering in a menu, keeping the underlying axis intact. */
const MENU_WEIGHTS = [300, 400, 500, 600, 700, 800, 900];

function pickerWeights(face: VendoredFontFace, override?: number[]): number[] {
  if (override) return override;
  const common = face.weights.filter((weight) => MENU_WEIGHTS.includes(weight));
  return common.length > 0 ? common : face.weights;
}

function definitionFor(entry: PickerEntry, face: VendoredFontFace): FontDefinition {
  return {
    id: entry.id,
    label: entry.label,
    family: face.family,
    stack: stackForFace(face),
    category: entry.category,
    weights: pickerWeights(face, entry.weights),
    specimen: entry.specimen,
    description: entry.description,
    foundry: face.foundry,
  };
}

export const FONTS: FontDefinition[] = PICKER.flatMap((entry) => {
  const face = getFace(entry.id);
  return face ? [definitionFor(entry, face)] : [];
});

const FONT_BY_ID = new Map(FONTS.map((font) => [font.id, font]));

export function resolveFontId(id: string): string {
  if (FONT_BY_ID.has(id)) return id;
  return LEGACY_FONT_ALIASES[id] ?? id;
}

export function getFont(id: string): FontDefinition {
  return (
    FONT_BY_ID.get(resolveFontId(id)) ??
    (FONT_BY_ID.get('inter') as FontDefinition)
  );
}

/** The bundled face behind a picker entry, for licence and metric data. */
export function fontFaceFor(id: string): VendoredFontFace | null {
  return getFace(resolveFontId(id)) ?? faceForFamily(getFont(id).family);
}

export function fontStackFor(id: string): string {
  return getFont(id).stack;
}

export function isWeightAvailable(id: string, weight: number): boolean {
  return getFont(id).weights.includes(weight);
}

/** Resolve the closest supported weight so synthetic bolding is never used. */
export function nearestWeight(id: string, weight: number): number {
  const weights = getFont(id).weights;
  if (weights.includes(weight)) return weight;
  return weights.reduce((best, candidate) =>
    Math.abs(candidate - weight) < Math.abs(best - weight) ? candidate : best,
  );
}

/**
 * Ensure a family/weight is ready for canvas drawing.
 * Resolves even when the font fails to load, because the metric-matched
 * fallback is already usable.
 */
export async function ensureFontLoaded(id: string, weight: number): Promise<void> {
  const face = fontFaceFor(id);
  if (!face) return;
  await loadFace(face.slug);
  if (typeof document === 'undefined' || !document.fonts) return;
  const resolvedWeight = face.weights.reduce(
    (best, candidate) => (Math.abs(candidate - weight) < Math.abs(best - weight) ? candidate : best),
    face.weights[0] ?? weight,
  );
  try {
    await document.fonts.load(`${resolvedWeight} 64px "${face.family}"`);
  } catch {
    /* Fall back to the declared metric-matched stack. */
  }
}

/**
 * Warm the faces a renderer forces on top of the project stack.
 *
 * Canvas drawing never triggers a webfont fetch on its own, so without this a
 * treatment like Bubblegum or Brush would paint its authored system fallback
 * for a few frames. Memoised inside `fontLoading`; fire-and-forget because
 * every caller keeps drawing frames and picks the faces up when they arrive.
 */
export function ensureStackLoaded(stack?: string): void {
  warmStack(stack);
}

/** Warm a picker typeface before it is painted (used when selecting a face). */
export function warmFont(id: string): void {
  const face = fontFaceFor(id);
  if (face) void loadFace(face.slug);
}

export { FONT_FACE_DATA };
