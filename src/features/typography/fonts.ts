/**
 * Typography registry.
 *
 * The default source for new typefaces is docs/TYPOGRAPHY.md. Web fonts come from
 * Google Fonts and Fontshare (`index.html`) or `@fontsource` packages; every entry
 * also declares a local fallback stack so text renders before fonts load and
 * when the network is unavailable.
 */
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
}

export const FONTS: FontDefinition[] = [
  {
    id: 'techna-sans',
    label: 'Techna Sans',
    family: 'Techna Sans',
    stack: '"Techna Sans", ui-sans-serif, system-ui, sans-serif',
    category: 'Sans',
    weights: [400],
    specimen: 'A consistent lyric voice',
    description: 'Bundled regular sans used by the LyricFX treatment family.',
  },
  {
    id: 'inter',
    label: 'Inter',
    family: 'Inter',
    stack: '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    category: 'Sans',
    weights: [400, 500, 600, 700],
    specimen: 'Clear as morning',
    description: 'Neutral interface sans. The default for restraint.',
  },
  {
    id: 'space-grotesk',
    label: 'Space Grotesk',
    family: 'Space Grotesk',
    stack: '"Space Grotesk", "Inter", ui-sans-serif, sans-serif',
    category: 'Sans',
    weights: [500, 700],
    specimen: 'Signal over noise',
    description: 'Geometric grotesk with a technical edge.',
  },
  {
    id: 'anton',
    label: 'Anton',
    family: 'Anton',
    stack: '"Anton", Impact, "Arial Narrow", sans-serif',
    category: 'Display',
    weights: [400],
    specimen: 'LOUD AND CLEAR',
    description: 'Tall condensed display face for impact lines.',
  },
  {
    id: 'bebas-neue',
    label: 'Bebas Neue',
    family: 'Bebas Neue',
    stack: '"Bebas Neue", "Anton", Impact, sans-serif',
    category: 'Display',
    weights: [400],
    specimen: 'POSTER TYPE',
    description: 'Caps-only condensed classic, poster and title energy.',
  },
  {
    id: 'playfair',
    label: 'Playfair Display',
    family: 'Playfair Display',
    stack: '"Playfair Display", Georgia, "Times New Roman", serif',
    category: 'Serif',
    weights: [500, 700],
    specimen: 'Elegant, editorial',
    description: 'High-contrast editorial serif with real presence.',
  },
  {
    id: 'instrument-serif',
    label: 'Instrument Serif',
    family: 'Instrument Serif',
    stack: '"Instrument Serif", "Playfair Display", Georgia, serif',
    category: 'Serif',
    weights: [400],
    specimen: 'Quietly cinematic',
    description: 'Fine-stroke serif for understated lyric cards.',
  },
  {
    id: 'permanent-marker',
    label: 'Permanent Marker',
    family: 'Permanent Marker',
    stack: '"Permanent Marker", "Caveat Brush", "Comic Sans MS", cursive',
    category: 'Script',
    weights: [400],
    specimen: 'Written by hand',
    description: 'Thick marker lettering for hand-cut, annotated lyrics.',
  },
  {
    id: 'caveat-brush',
    label: 'Caveat Brush',
    family: 'Caveat Brush',
    stack: '"Caveat Brush", "Permanent Marker", cursive',
    category: 'Script',
    weights: [400],
    specimen: 'A quick note',
    description: 'A lighter brush script for informal asides.',
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    family: 'JetBrains Mono',
    stack: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace',
    category: 'Mono',
    weights: [500, 700],
    specimen: 'TIMECODE 00:12',
    description: 'Monospaced texture for technical or terminal treatments.',
  },
  {
    id: 'courier-prime',
    label: 'Courier Prime',
    family: 'Courier Prime',
    stack: '"Courier Prime", "Courier New", monospace',
    category: 'Mono',
    weights: [400, 700],
    specimen: 'A typed confession',
    description: 'Typewriter face for letter and archive treatments.',
  },
  {
    id: 'vt323',
    label: 'VT323',
    family: 'VT323',
    stack: '"VT323", "Courier Prime", monospace',
    category: 'Mono',
    weights: [400],
    specimen: 'SIGNAL RECEIVED',
    description: 'Pixel terminal face; use sparingly and at large sizes.',
  },
  // Awwwards Free Fonts collection (docs/TYPOGRAPHY.md).
  {
    id: 'geist',
    label: 'Geist',
    family: 'Geist',
    stack: '"Geist", "Inter", ui-sans-serif, sans-serif',
    category: 'Sans',
    weights: [400, 500, 700],
    specimen: 'Sharp and modern',
    description: 'Swiss-style interface sans by Vercel.',
  },
  {
    id: 'absans',
    label: 'Absans',
    family: 'Absans',
    stack: '"Absans", "Anton", Impact, sans-serif',
    category: 'Display',
    weights: [400],
    specimen: 'Round the edges',
    description: 'Soft geometric display sans.',
  },
  {
    id: 'archivo-narrow',
    label: 'Archivo Narrow',
    family: 'Archivo Narrow',
    stack: '"Archivo Narrow", "Inter", ui-sans-serif, sans-serif',
    category: 'Sans',
    weights: [400, 700],
    specimen: 'Fits a long line',
    description: 'Narrow grotesque for dense lyrics.',
  },
  {
    id: 'bagnard',
    label: 'Bagnard',
    family: 'Bagnard',
    stack: '"Bagnard", Georgia, "Times New Roman", serif',
    category: 'Serif',
    weights: [400],
    specimen: 'Old stone capitals',
    description: 'Carved, historical serif.',
  },
  {
    id: 'bagnard-sans',
    label: 'Bagnard Sans',
    family: 'Bagnard Sans',
    stack: '"Bagnard Sans", "Inter", ui-sans-serif, sans-serif',
    category: 'Sans',
    weights: [400],
    specimen: 'Carved, no serifs',
    description: 'Sans companion to Bagnard.',
  },
  {
    id: 'trispace',
    label: 'Trispace',
    family: 'Trispace',
    stack: '"Trispace", ui-monospace, Menlo, monospace',
    category: 'Mono',
    weights: [400, 700],
    specimen: 'THREE WIDTHS',
    description: 'Semi-monospaced technical face.',
  },
  {
    id: 'mattone',
    label: 'Mattone',
    family: 'Mattone',
    stack: '"Mattone", "Anton", Impact, sans-serif',
    category: 'Display',
    weights: [400, 700, 900],
    specimen: 'Brick by brick',
    description: 'Chunky contemporary display.',
  },
  {
    id: 'reglo',
    label: 'Reglo',
    family: 'Reglo',
    stack: '"Reglo", "Anton", Impact, sans-serif',
    category: 'Display',
    weights: [700],
    specimen: 'HEAVY RULE',
    description: 'Tough, blocky bold.',
  },
  {
    id: 'spectral',
    label: 'Spectral',
    family: 'Spectral',
    stack: '"Spectral", Georgia, "Times New Roman", serif',
    category: 'Serif',
    weights: [400, 500, 700],
    specimen: 'Read me slowly',
    description: 'Screen-first literary serif.',
  },
  {
    id: 'poetsen-one',
    label: 'Poetsen One',
    family: 'Poetsen One',
    stack: '"Poetsen One", "Anton", Impact, sans-serif',
    category: 'Display',
    weights: [400],
    specimen: 'Sweet and bold',
    description: 'Rounded heavy display.',
  },
  {
    id: 'aleo',
    label: 'Aleo',
    family: 'Aleo',
    stack: '"Aleo", Georgia, "Times New Roman", serif',
    category: 'Serif',
    weights: [400, 700],
    specimen: 'Friendly slab',
    description: 'Contemporary slab serif.',
  },
  {
    id: 'bitter',
    label: 'Bitter',
    family: 'Bitter',
    stack: '"Bitter", Georgia, "Times New Roman", serif',
    category: 'Serif',
    weights: [400, 700],
    specimen: 'Strong slab',
    description: 'Sturdy slab for long lines.',
  },
  {
    id: 'redressed',
    label: 'Redressed',
    family: 'Redressed',
    stack: '"Redressed", "Caveat Brush", cursive',
    category: 'Script',
    weights: [400],
    specimen: 'Signed with love',
    description: 'Connected calligraphic script.',
  },
  {
    id: 'grand-hotel',
    label: 'Grand Hotel',
    family: 'Grand Hotel',
    stack: '"Grand Hotel", "Caveat Brush", cursive',
    category: 'Script',
    weights: [400],
    specimen: 'Late checkout',
    description: 'Vintage title-card script.',
  },
  {
    id: 'oranienbaum',
    label: 'Oranienbaum',
    family: 'Oranienbaum',
    stack: '"Oranienbaum", Georgia, "Times New Roman", serif',
    category: 'Serif',
    weights: [400],
    specimen: 'Fine contrast',
    description: 'High-contrast antiqua.',
  },
  {
    id: 'norwester',
    label: 'Norwester',
    family: 'Norwester',
    stack: '"Norwester", "Anton", Impact, sans-serif',
    category: 'Display',
    weights: [400],
    specimen: 'NORTH BY WEST',
    description: 'Condensed geometric caps.',
  },
  {
    id: 'satoshi',
    label: 'Satoshi',
    family: 'Satoshi',
    stack: '"Satoshi", "Inter", ui-sans-serif, sans-serif',
    category: 'Sans',
    weights: [400, 500, 700],
    specimen: 'Modern and even',
    description: 'Geometric-grotesque sans from Fontshare.',
  },
  {
    id: 'clash-display',
    label: 'Clash Display',
    family: 'Clash Display',
    stack: '"Clash Display", "Anton", Impact, sans-serif',
    category: 'Display',
    weights: [400, 600, 700],
    specimen: 'Make it clash',
    description: 'Punchy display sans from Fontshare.',
  },
  {
    id: 'cabinet-grotesk',
    label: 'Cabinet Grotesk',
    family: 'Cabinet Grotesk',
    stack: '"Cabinet Grotesk", "Inter", ui-sans-serif, sans-serif',
    category: 'Sans',
    weights: [400, 700, 800],
    specimen: 'Filed with flair',
    description: 'Expressive grotesque from Fontshare.',
  },
  {
    id: 'chillax',
    label: 'Chillax',
    family: 'Chillax',
    stack: '"Chillax", "Inter", ui-sans-serif, sans-serif',
    category: 'Sans',
    weights: [400, 500, 700],
    specimen: 'Take it easy',
    description: 'Relaxed rounded-geometric sans from Fontshare.',
  },
  {
    id: 'ranade',
    label: 'Ranade',
    family: 'Ranade',
    stack: '"Ranade", "Inter", ui-sans-serif, sans-serif',
    category: 'Sans',
    weights: [400, 500, 700],
    specimen: 'Warm and plain',
    description: 'Warm humanist sans from Fontshare.',
  },
];

const FONT_BY_ID = new Map(FONTS.map((font) => [font.id, font]));

export function getFont(id: string): FontDefinition {
  return FONT_BY_ID.get(id) ?? (FONT_BY_ID.get('inter') as FontDefinition);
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
 * Resolves even when the font fails to load, because the fallback stack is
 * already usable.
 */
export async function ensureFontLoaded(id: string, weight: number): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const font = getFont(id);
  const resolvedWeight = nearestWeight(id, weight);
  try {
    await document.fonts.load(`${resolvedWeight} 64px "${font.family}"`);
  } catch {
    /* Fall back to the declared local stack. */
  }
}

const warmedStacks = new Set<string>();

/**
 * Warm the web fonts a renderer forces on top of the project stack.
 *
 * A canvas draw never triggers a webfont fetch on its own — the family is
 * declared in `index.html` but only loaded when the DOM uses it — so without
 * this call treatments like Bubblegum or Brush silently render in a system
 * fallback. Memoised per stack; resolves fire-and-forget because every caller
 * keeps drawing frames and picks the faces up as soon as they arrive.
 */
export function ensureStackLoaded(stack?: string): void {
  if (!stack || warmedStacks.has(stack) || typeof document === 'undefined' || !document.fonts) return;
  warmedStacks.add(stack);
  for (const match of stack.matchAll(/"([^"]+)"/g)) {
    const family = match[1]!;
    for (const weight of [400, 500, 600, 700, 800, 900]) {
      void document.fonts.load(`${weight} 64px "${family}"`).catch(() => undefined);
    }
  }
}
