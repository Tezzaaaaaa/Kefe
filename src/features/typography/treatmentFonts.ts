/**
 * Font manifest: which bundled typeface each lyric treatment paints with.
 *
 * Canvas drawing never triggers a webfont fetch by itself, so a treatment's
 * preview card must know its face up front. Every entry lists bundled faces in
 * priority order (the first is the one the treatment's default preset uses);
 * treatments that honour the project typeface have no entry and resolve through
 * the project stack instead.
 *
 * Source of truth: the `fontStack` each renderer declares plus the preset fonts
 * inside its module (`npm run fonts:audit` verifies the two agree).
 */
import { getLyricEffect } from '@/engine/registries';
import { faceForFamily, familiesInStack, loadFace, stackForFace, stackForSlug } from './fontLoading';

export const TREATMENT_FONTS: Record<string, string[]> = {
  'acid-glow': [],
  'anamorphic': [],
  'apple': [],
  'aux-strips': ['share-tech-mono', 'space-mono'],
  'brat': [],
  'brush': ['great-vibes'],
  'bubblegum': ['cherry-bomb-one', 'titan-one', 'lilita-one'],
  'chains': [],
  'christmas': ['grand-hotel'],
  'chromatic-split': [],
  'crt-phosphor': ['jetbrains-mono'],
  'cyber-hud': ['jetbrains-mono'],
  'dry-brush': [],
  'dust-off': ['big-shoulders-display', 'anton'],
  'echo-dash': ['jost'],
  'film-grain': ['rye', 'sancreek'],
  'freehand': [],
  'glitch': ['jetbrains-mono'],
  'gsap-blowout': [],
  'gsap-choreography': [],
  'gsap-flight-path': [],
  'gsap-mosaic': [],
  'gsap-reflow': [],
  'gsap-trampoline': [],
  'gta-vi': ['jost', 'league-spartan'],
  'hello-neon': ['sacramento'],
  'ink-bleed': ['archivo-black', 'anton'],
  'inkbleed-blurry': ['league-gothic'],
  'inkbleed-encore': ['arimo'],
  'inkbleed-grunge': ['arimo'],
  'inkbleed-halftone': ['arimo'],
  'inkbleed-pixelated': ['anton'],
  'inkbleed-receipt': ['roboto-mono'],
  'jelly': ['archivo-black', 'anton'],
  'kinetic-boom': ['anton', 'oswald', 'bebas-neue'],
  'kinetic-cub': ['fredoka', 'nunito', 'rubik'],
  'kinetic-hello': ['anton', 'oswald', 'bebas-neue'],
  'kinetic-pop': [],
  'kinetic-rollin': ['archivo-black', 'unbounded'],
  'kinetic-spray': [],
  'kinetic-stipple': ['archivo-black', 'unbounded'],
  'lets-boil': ['titan-one', 'bungee'],
  'liquid-chrome-3d': ['playfair-display', 'nunito'],
  'mamdanistan': ['fraunces', 'anton', 'playfair-display', 'lobster-two', 'bricolage-grotesque', 'yeseva-one', 'rozha-one', 'shrikhand'],
  'margin-note': ['waiting-for-the-sunrise', 'caveat'],
  'neon-flow': ['anton'],
  'neon-glow': ['bebas-neue', 'anton'],
  'new-year-2027': [],
  'polestar-marking': ['inter'],
  'pop-stack': [],
  'quantum-shift': ['jetbrains-mono'],
  'ransom-note': ['anton', 'playfair-display', 'bodoni-moda', 'archivo-black', 'courier-prime', 'inter', 'lobster', 'bebas-neue', 'cinzel', 'jost'],
  'riso-skate': ['risaltyp', 'playfair-display'],
  'scrawl': ['meow-script', 'dancing-script', 'caveat'],
  'sculpt-bevel': ['pacifico', 'lobster'],
  'sculpt-chalk': ['kaushan-script', 'caveat'],
  'sculpt-chrome': ['great-vibes', 'lobster'],
  'sculpt-crt': ['oswald', 'bebas-neue'],
  'sculpt-gloss': ['archivo-black', 'montserrat'],
  'sculpt-matrix': ['jetbrains-mono'],
  'sculpt-monolith': ['montserrat', 'josefin-sans'],
  'sculpt-paper': ['montserrat', 'space-grotesk'],
  'sculpt-relief': ['montserrat', 'inter'],
  'sculpt-roll': ['bebas-neue', 'oswald', 'archivo-black'],
  'sculpt-tunnel': ['archivo-black', 'montserrat'],
  'sculpt-vhs': ['space-grotesk', 'inter'],
  'sculpt-y2k-pink': ['archivo-black', 'space-grotesk'],
  'slice': ['jetbrains-mono'],
  'sunset-label': ['archivo-black'],
  'swash': ['bodoni-moda', 'playfair-display'],
  'title-sequence': ['bebas-neue'],
  'type-pair': [],
  'typewriter-fill': ['big-shoulders-display'],
  'vaporwave-grid': ['space-grotesk', 'inter'],
  'vhs-osd': ['vt323', 'share-tech-mono'],
  'vhs-tracking': ['jetbrains-mono'],
  'vintage-bundle': ['bigshot-one', 'damion', 'patrick-hand-sc', 'secular-one'],
  'wrap-slide': ['space-mono'],
  'y2k-acid-smiley': ['rubik', 'fredoka', 'bungee', 'orbitron'],
  'y2k-adp-oval': ['bungee', 'rubik'],
  'y2k-aqua-gel': ['plus-jakarta-sans', 'inter', 'fredoka'],
  'y2k-billion-bucks': ['barlow-condensed', 'kanit', 'teko'],
  'y2k-cyber-studio': ['oxanium', 'michroma', 'orbitron'],
  'y2k-fisheye-sphere': ['anton'],
  'y2k-holographic-foil': ['zen-dots', 'bungee', 'orbitron'],
  'y2k-krypton-orbit': ['fredoka', 'nunito', 'rubik'],
  'y2k-liquid-chrome': ['orbitron', 'syncopate'],
  'y2k-netwrkz': ['syncopate', 'orbitron'],
  'y2k-warehouse-strobe': ['barlow-condensed', 'anton', 'orbitron'],
  'y2k-xenon-oval': ['anton', 'oswald', 'teko'],
  'zoom-burst': ['inter', 'archivo-black'],
  // Cinema Titles and Spectral Tunnel reference suites. Each list starts with
  // the face used by the default preset; the remaining faces warm the authored
  // fallback stack without introducing any remote font requests.
  'gothic': ['bagnard', 'risaltyp', 'playfair-display'],
  'cracked': ['chunk-five', 'bitter'],
  'a24': ['archivo-black', 'bricolage-grotesque', 'inter'],
  'highway': ['inter', 'archivo-narrow'],
  'panel': ['bodoni-moda', 'playfair-display'],
  'summit': ['shrikhand', 'pacifico', 'playfair-display'],
  'spectral': ['archivo-black', 'anton', 'inter'],
  'collage': ['courier-prime'],
  'rain': ['bitter', 'chunk-five', 'spectral'],
  'mural': ['bodoni-moda', 'playfair-display', 'cinzel', 'spectral'],
  'rosehill': ['grand-hotel', 'pacifico', 'yellowtail', 'redressed', 'caveat-brush', 'spectral', 'bodoni-moda', 'playfair-display'],
  'alpine': ['bricolage-grotesque', 'anton'],
  'beach': ['bagel-fat-one', 'poetsen-one', 'fredoka'],
  'meadow': ['caveat-brush', 'permanent-marker', 'grand-hotel'],
  'linen': ['pacifico', 'grand-hotel', 'yellowtail', 'bebas-neue', 'oswald', 'anton'],
  'poster-bloom': ['michroma', 'syncopate', 'unbounded', 'space-grotesk'],
  'groove': ['shrikhand', 'fraunces', 'bagnard'],
};

/**
 * Bundled faces a treatment needs. Falls back to whatever family the renderer
 * declares so a newly added treatment still preloads its font without a
 * manifest edit.
 */
export function treatmentFaceIds(effectId: string): string[] {
  const declared = TREATMENT_FONTS[effectId];
  if (declared && declared.length > 0) return declared;
  const stack = getLyricEffect(effectId)?.fontStack;
  return familiesInStack(stack)
    .map((family) => faceForFamily(family)?.slug)
    .filter((slug): slug is string => Boolean(slug));
}

/** The face a preview thumbnail should wait for before its first frame. */
export function primaryTreatmentFaceId(effectId: string): string | null {
  return treatmentFaceIds(effectId)[0] ?? null;
}

/** Stack for a treatment's forced face, or null when it uses the project stack. */
export function treatmentFontStack(effectId: string): string | null {
  const slug = primaryTreatmentFaceId(effectId);
  if (slug) return stackForSlug(slug);
  const stack = getLyricEffect(effectId)?.fontStack;
  return stack ?? null;
}

const pendingTreatments = new Map<string, Promise<boolean>>();

/**
 * Load a treatment's display font (and warm any secondary faces in the
 * background). Resolves once the primary face is ready for canvas drawing, or
 * `false` when it cannot be fetched — the preview then draws with the
 * metric-matched fallback rather than staying blank.
 */
export function loadTreatmentFont(effectId: string): Promise<boolean> {
  const cached = pendingTreatments.get(effectId);
  if (cached) return cached;
  const [primary, ...rest] = treatmentFaceIds(effectId);
  if (!primary) return Promise.resolve(true);
  const task = loadFace(primary).then((ready) => {
    if (!ready) pendingTreatments.delete(effectId);
    for (const slug of rest) void loadFace(slug);
    return ready;
  });
  pendingTreatments.set(effectId, task);
  return task;
}

/** Warm the face a treatment declares, without awaiting (scroll-ahead cases). */
export function warmTreatmentFont(effectId: string): void {
  void loadTreatmentFont(effectId);
}

/** Human-readable stack used by tests and the audit script. */
export function treatmentStackLabel(effectId: string): string {
  const slug = primaryTreatmentFaceId(effectId);
  const face = slug ? stackForSlug(slug) : null;
  return face ?? treatmentFontStack(effectId) ?? '(project typeface)';
}

export { stackForFace };
