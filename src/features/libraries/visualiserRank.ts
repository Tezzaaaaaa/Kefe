/** Catalogue display order, best-looking first. Does not change registration order or the default. */
const TOP = [
  'plasma-eye', 'silk-road', 'grey-classic', 'slow-light', 'thin-film', 'nova-burst', 'tide-layers',
  'filament-flow', 'blue-satin', 'ethereal-morph', 'plasma-wave', 'energy-wave', 'solar-ring',
  'fractal-glass', 'liquid-glass', 'tunnel', 'drive', 'particle-veins', 'silk-fold', 'glass-lens',
  'horizon', 'harplight', 'ribbon-wave', 'bloom-veins', 'hourglass-bloom', 'lattice-tunnel',
  'moire-disc', 'dot-ribbon', 'halftone-orb', 'grey-spikes',
  'monobloom-tunnel', 'monobloom-flow', 'monobloom-light', 'monobloom-glass', 'monobloom-liquid',
];

const BOTTOM = [
  'fluid-aurora', 'gradient-dots', 'grey-opart', 'radial-opart', 'burnt-reel', 'particle-orb',
  'fluid-ink', 'capsule', 'ring', 'halo-drift', 'particle-drift', 'radial-arc', 'bloom-rings',
  'vinyl-turntable', 'moji-dance', 'lattice-drive', 'waveform-line', 'spectrum-bars',
];

/** Unlisted (newly added) visualisers land between the top and bottom groups. */
function rank(id: string): number {
  const top = TOP.indexOf(id);
  if (top >= 0) return top;
  const bottom = BOTTOM.indexOf(id);
  return bottom >= 0 ? TOP.length + 1 + bottom : TOP.length;
}

export function byVisualiserRank<T extends { id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => rank(a.id) - rank(b.id));
}
