/**
 * Self-hosted webfont access and on-demand loading.
 *
 * Kefe ships every typeface as a local `.woff2` (see `src/assets/fonts/`) and
 * declares all of them in `src/design/fonts.css`. Declaring a family costs a
 * few hundred bytes of CSS and downloads nothing: the browser fetches a font
 * file only when something actually renders with it. This module is the single
 * place that *asks* for a family and awaits it, so canvas previews can wait for
 * the real face instead of painting a fallback frame that then reflows.
 *
 * Nothing here talks to a font CDN — there is no CORS surface, no third-party
 * request and no cross-origin font to fail offline.
 */
import { FONT_FACE_DATA } from './fontFaceData';
import type { FontGeneric, VendoredFontFace } from './fontFaceTypes';

/** Licences that are unambiguously free for commercial web use. */
const COMMERCIAL_LICENSES = new Set(['OFL-1.1', 'Apache-2.0', 'MIT', '0BSD', 'ISC', 'CC0-1.0']);

/** How long a single face may take before the preview draws with its fallback. */
const LOAD_TIMEOUT_MS = 6000;

const FACES = FONT_FACE_DATA;

const BY_FAMILY = new Map<string, VendoredFontFace>();
for (const face of Object.values(FACES)) {
  BY_FAMILY.set(face.family.toLowerCase(), face);
  // Fontsource publishes variable builds as "<Family> Variable"; old projects
  // and renderer stacks may use either spelling.
  BY_FAMILY.set(`${face.family} variable`.toLowerCase(), face);
}

const inFlight = new Map<string, Promise<boolean>>();

export function getFace(slug: string): VendoredFontFace | null {
  return FACES[slug] ?? null;
}

export function allFaces(): VendoredFontFace[] {
  return Object.values(FACES);
}

export function faceForFamily(family: string): VendoredFontFace | null {
  return BY_FAMILY.get(family.trim().toLowerCase()) ?? null;
}

export function faceSlugForFamily(family: string): string | null {
  return faceForFamily(family)?.slug ?? null;
}

/** True when the bundled licence allows commercial use without extra terms. */
export function isCommerciallyLicensed(face: VendoredFontFace): boolean {
  return COMMERCIAL_LICENSES.has(face.license.spdx);
}

/** `"Anton"` → `"Anton Fallback"`, the metric-matched local face. */
export function fallbackFamilyFor(family: string): string {
  return `${family} Fallback`;
}

/**
 * The stack Kefe uses for a bundled face: the real family, its metric-matched
 * fallback, then the generic. The fallback is scaled with `size-adjust` and
 * metric overrides so swapping in the webfont never moves a line.
 */
export function stackForFace(face: VendoredFontFace): string {
  return `"${face.family}", "${fallbackFamilyFor(face.family)}", ${face.generic}`;
}

export function stackForSlug(slug: string): string | null {
  const face = getFace(slug);
  return face ? stackForFace(face) : null;
}

/**
 * Resolve an arbitrary font stack to a bundled-face stack. Families Kefe does
 * not ship (system faces such as Impact or Georgia) are kept as-is so authored
 * fallback chains keep working.
 */
export function metricStackFor(family: string, generic: FontGeneric = 'sans-serif'): string {
  const face = faceForFamily(family);
  if (!face) return `"${family}", ${generic}`;
  return stackForFace(face);
}

/** Pull the family names out of a CSS font stack, in priority order. */
export function familiesInStack(stack: string | undefined | null): string[] {
  if (!stack) return [];
  const families: string[] = [];
  const quoted = /(["'])(.*?)\1/g;
  let match: RegExpExecArray | null;
  while ((match = quoted.exec(stack)) !== null) families.push(match[2]!.trim());
  if (families.length === 0) return stack.split(',').map((part) => part.trim()).filter(Boolean);
  return families;
}

function weightsToLoad(face: VendoredFontFace): number[] {
  if (face.weights.length === 0) return [400];
  if (!face.variable) return face.weights;
  // A variable face is one file: ask for the instances treatments actually use.
  const preferred = [400, 700, 900].filter((weight) => face.weights.includes(weight));
  return preferred.length > 0 ? preferred : [face.weights[0]!];
}

async function waitForFace(face: VendoredFontFace): Promise<boolean> {
  if (typeof document === 'undefined' || !document.fonts) return false;
  const weights = weightsToLoad(face);
  const attempts = weights.map((weight) =>
    document.fonts.load(`${weight} 48px "${face.family}"`, 'AaBbCc0123456789').catch(() => []),
  );
  const loaded = await Promise.all(attempts);
  return loaded.some((faces) => faces.length > 0);
}

/**
 * Load (and await) one bundled family. Resolves `false` when the face is
 * unknown, unavailable offline or too slow — callers keep drawing with the
 * metric-matched fallback in that case, so nothing breaks.
 */
export function loadFace(slug: string): Promise<boolean> {
  const cached = inFlight.get(slug);
  if (cached) return cached;
  const face = getFace(slug);
  if (!face) return Promise.resolve(false);

  const task = new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => {
      inFlight.delete(slug);
      resolve(false);
    }, LOAD_TIMEOUT_MS);
    void (async () => {
      let ok = false;
      try {
        ok = await waitForFace(face);
      } catch {
        ok = false;
      }
      clearTimeout(timer);
      if (!ok) inFlight.delete(slug);
      resolve(ok);
    })();
  });

  inFlight.set(slug, task);
  return task;
}

/** Load several families in parallel; resolves once every one has settled. */
export async function loadFaces(slugs: readonly string[]): Promise<boolean> {
  if (slugs.length === 0) return true;
  const results = await Promise.all(slugs.map((slug) => loadFace(slug)));
  return results.some(Boolean);
}

/** Prepare a family that a renderer forces on top of the project stack. */
export function loadFamily(family: string): Promise<boolean> {
  const face = faceForFamily(family);
  return face ? loadFace(face.slug) : Promise.resolve(false);
}

/**
 * Fire-and-forget warm-up for canvas loops that cannot await: `document.fonts`
 * caches the work, so the next frames pick the real face up as soon as it
 * arrives. Unknown (system) families are ignored on purpose.
 */
export function warmStack(stack: string | undefined | null): void {
  for (const family of familiesInStack(stack)) void loadFamily(family);
}
