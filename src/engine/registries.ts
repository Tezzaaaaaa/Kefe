/**
 * Renderer registries.
 *
 * Feature modules call `register*` once at startup (see
 * `src/features/registry.ts`). Anything that needs a renderer reads it through
 * these accessors, so the engine has no compile-time dependency on the
 * catalogue.
 */
import type {
  BackgroundRenderer,
  LyricRenderer,
  VisualiserRenderer,
} from './contracts';

const lyricEffects = new Map<string, LyricRenderer>();
const backgrounds = new Map<string, BackgroundRenderer>();
const visualisers = new Map<string, VisualiserRenderer>();

// IDs used by projects saved from the spectral studio. Aliases resolve to the
// canonical renderer without creating duplicate catalogue entries.
const LYRIC_EFFECT_ALIASES: Record<string, string> = {
  lotus: 'mural',
};

// Neon & Light catalogue entries are restricted to these four treatments.
const VISIBLE_NEON_LIGHT_EFFECT_IDS = new Set([
  'hello-neon',
  'neon-glow',
  'acid-glow',
  'neon-flow',
]);

function assertUnique<T extends { id: string }>(registry: Map<string, T>, renderer: T, kind: string): void {
  if (registry.has(renderer.id)) {
    throw new Error(`Duplicate ${kind} id "${renderer.id}" registered.`);
  }
}

export function registerLyricEffect(renderer: LyricRenderer, hidden = false): void {
  if (renderer.category === 'Neon & Light' && !VISIBLE_NEON_LIGHT_EFFECT_IDS.has(renderer.id)) return;
  assertUnique(lyricEffects, renderer, 'lyric effect');
  lyricEffects.set(renderer.id, hidden ? { ...renderer, hidden: true } : renderer);
}

export function registerBackground(renderer: BackgroundRenderer): void {
  assertUnique(backgrounds, renderer, 'background');
  backgrounds.set(renderer.id, renderer);
}

export function registerVisualiser(renderer: VisualiserRenderer, hidden = false): void {
  assertUnique(visualisers, renderer, 'visualiser');
  visualisers.set(renderer.id, hidden ? { ...renderer, hidden: true } : renderer);
}

export function getLyricEffect(id: string): LyricRenderer | null {
  return lyricEffects.get(LYRIC_EFFECT_ALIASES[id] ?? id) ?? null;
}

export function getBackground(id: string): BackgroundRenderer | null {
  return backgrounds.get(id) ?? null;
}

export function getVisualiser(id: string): VisualiserRenderer | null {
  return visualisers.get(id) ?? null;
}

export function listLyricEffects(): LyricRenderer[] {
  return [...lyricEffects.values()].filter((renderer) => !renderer.hidden);
}

export function listBackgrounds(): BackgroundRenderer[] {
  return [...backgrounds.values()];
}

export function listVisualisers(): VisualiserRenderer[] {
  return [...visualisers.values()].filter((renderer) => !renderer.hidden);
}

export function defaultLyricEffect(): LyricRenderer {
  // Brat stays the out-of-the-box treatment for new projects even though the
  // catalogue leads with the converted studio treatments.
  const visible = listLyricEffects();
  const first = visible.find((effect) => effect.id === 'brat') ?? visible[0];
  if (!first) throw new Error('No lyric effects are registered.');
  return first;
}

export function defaultBackground(): BackgroundRenderer {
  const first = listBackgrounds()[0];
  if (!first) throw new Error('No backgrounds are registered.');
  return first;
}

export function defaultVisualiser(): VisualiserRenderer {
  const first = listVisualisers()[0];
  if (!first) throw new Error('No visualisers are registered.');
  return first;
}
