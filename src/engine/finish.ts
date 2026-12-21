/**
 * Poster-grade finishing pass applied after every scene composite.
 *
 * The layer renderers are intentionally independent; this pass is the one
 * place that gives the whole frame a consistent photographic finish: a soft
 * lens vignette, a restrained key-light wash and a fine, animated film grain.
 * It is deliberately subtle so bright editorial cards and dark visualisers
 * both keep their contrast.
 */

interface FinishOptions {
  width: number;
  height: number;
  time: number;
  reduceMotion: boolean;
  /** Accent colour used for the key-light wash. */
  accent: string;
  /** 0..1 loudness, used to breathe the vignette with the track. */
  level: number;
}

let tiles: HTMLCanvasElement[] | null = null;

function createNoiseTile(seed: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = 160;
  tile.height = 160;
  const ctx = tile.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(tile.width, tile.height);
  let state = seed >>> 0;
  for (let i = 0; i < image.data.length; i += 4) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const value = state >>> 24;
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value;
    // Sparse grain: most pixels are clear, a few carry a visible speckle.
    image.data[i + 3] = value > 215 ? 255 : value > 185 ? 36 : 0;
  }
  ctx.putImageData(image, 0, 0);
  return tile;
}

function grainTiles(): HTMLCanvasElement[] {
  if (!tiles) tiles = [createNoiseTile(17), createNoiseTile(91), createNoiseTile(233)].filter((tile): tile is HTMLCanvasElement => tile !== null);
  return tiles;
}

export function applyStageFinish(ctx: CanvasRenderingContext2D, options: FinishOptions): void {
  const { width, height, time, reduceMotion, accent, level } = options;
  if (width <= 1 || height <= 1) return;

  ctx.save();

  // Key light: a soft top-right accent wash, as if the frame were lit from
  // outside the canvas. The track breathes it by a couple of percent.
  const key = ctx.createRadialGradient(width * 0.78, height * 0.08, 0, width * 0.78, height * 0.08, width * 0.82);
  key.addColorStop(0, withAlpha('#fff8f0', 0.018 + level * 0.006));
  key.addColorStop(0.42, withAlpha(accent, 0.006));
  key.addColorStop(1, withAlpha(accent, 0));
  ctx.fillStyle = key;
  ctx.fillRect(0, 0, width, height);

  // Lens vignette. Deliberately closed at the corners but open in the middle
  // so titles and centre-weighted visualisers never lose contrast.
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.28,
    width * 0.5,
    height * 0.5,
    Math.hypot(width, height) * 0.62,
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(0.62, 'rgba(0,0,0,0.045)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  // Fine film grain. Three baked tiles cycle slowly so the texture never
  // visibly tiles and export still stays deterministic for a given time.
  const tileSet = grainTiles();
  if (tileSet.length > 0) {
    const index = Math.abs(Math.floor(time * 12)) % tileSet.length;
    const tile = tileSet[index];
    if (tile) {
      const pattern = ctx.createPattern(tile, 'repeat');
      if (pattern && typeof pattern.setTransform === 'function' && typeof DOMMatrix !== 'undefined') {
        const drift = reduceMotion ? 0 : Math.floor((time * 37) % tile.width);
        pattern.setTransform(new DOMMatrix([1, 0, 0, 1, drift, -drift]));
      }
      if (pattern) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = 0.05;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
      }
    }
  }

  // A last, very faint bottom lift keeps the frame from going muddy on
  // displays with raised blacks.
  const lift = ctx.createLinearGradient(0, height * 0.75, 0, height);
  lift.addColorStop(0, 'rgba(255,255,255,0)');
  lift.addColorStop(1, 'rgba(255,255,255,0.025)');
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = lift;
  ctx.fillRect(0, height * 0.75, width, height * 0.25);

  ctx.restore();
}

function withAlpha(hex: string, alpha: number): string {
  if (hex.startsWith('rgba(') || hex.startsWith('rgb(')) return hex;
  const normalised = hex.replace('#', '');
  const full = normalised.length === 3 ? normalised.split('').map((char) => `${char}${char}`).join('') : normalised;
  const value = Number.parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(value)) return `rgba(229,72,77,${alpha})`;
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return `rgba(${red},${green},${blue},${alpha})`;
}
