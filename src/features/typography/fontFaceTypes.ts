/**
 * Shape of the generated webfont data (`fontFaceData.ts`).
 *
 * The data is produced by `npm run fonts:sync` from `scripts/font-sources.json`
 * and describes exactly what ships in `src/assets/fonts/`: the family name, the
 * weights present, the bundled licence, and the metrics used to build the
 * metric-matched fallback face.
 */
export type FontGeneric = 'sans-serif' | 'serif' | 'monospace' | 'cursive' | 'fantasy';

/**
 * Where a family comes from. Google Fonts is the default source; the open
 * foundries below contribute their own designs, `typodermic` marks Raymond
 * Larabie's CC0 public-domain releases, and `bundled` marks faces that ship as
 * committed files rather than through a mirror.
 */
export type FontFoundry = 'google' | 'velvetyne' | 'league-of-movable-type' | 'typodermic' | 'bundled';

export const FOUNDRY_LABEL: Record<FontFoundry, string> = {
  google: 'Google Fonts',
  velvetyne: 'Velvetyne Type Foundry',
  'league-of-movable-type': 'The League of Moveable Type',
  typodermic: 'Typodermic Fonts (CC0)',
  bundled: 'Bundled with Kefe',
};

export const FOUNDRY_URL: Record<FontFoundry, string> = {
  google: 'https://fonts.google.com/',
  velvetyne: 'https://velvetyne.fr/',
  'league-of-movable-type': 'https://www.theleagueofmoveabletype.com/',
  typodermic: 'https://typodermicfonts.com/public-domain/',
  bundled: 'https://github.com/Tezzaaaaaa/Kefe',
};

export interface VendoredFontFace {
  /** Stable id, also the folder name under `src/assets/fonts/`. */
  slug: string;
  /** CSS family name exactly as declared in `src/design/fonts.css`. */
  family: string;
  generic: FontGeneric;
  /** Upstream source: Google Fonts (default), Velvetyne, League of Moveable Type, Typodermic. */
  foundry: FontFoundry;
  /** Subsets that were vendored (`latin`, sometimes `latin-ext`). */
  subsets: string[];
  /** Every weight available, ascending. Variable faces list the useful steps. */
  weights: number[];
  /** True when one variable file covers the whole weight axis. */
  variable: boolean;
  /** True when the family is offered in the studio's typeface picker. */
  picker: boolean;
  license: {
    /** SPDX identifier as published by the upstream package. */
    spdx: string;
    /** Copyright line taken from the bundled licence text. */
    holder: string;
    /** Upstream project or foundry page. */
    url: string;
    /** Path of the bundled licence text inside this repository. */
    file: string;
  };
  /** Fontsource package the files were vendored from; null for bundled faces. */
  source: { package: string; version: string } | null;
  /** Metrics of the metric-matched `<family> Fallback` face. */
  metric: { sizeAdjust: number; ascent: number; descent: number } | null;
}
