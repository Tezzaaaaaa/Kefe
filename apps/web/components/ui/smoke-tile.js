// Soft smoke alpha mask, generated once. Tiles vertically without a seam, so it can drift forever.
const WIDTH = 96, HEIGHT = 256;
const cache = new Map();

const hash = (x, y, seed) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
const ease = t => t * t * (3 - 2 * t);
// Value noise whose vertical lattice wraps at the tile height.
function noise(x, y, cell, seed) {
  const gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy), rows = HEIGHT / cell;
  const fx = ease(gx - x0), fy = ease(gy - y0);
  const at = (i, j) => hash(i, ((j % rows) + rows) % rows, seed);
  const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
  const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
  return top + (bottom - top) * fy;
}
const fbm = (x, y, seed) => noise(x, y, 64, seed) * .55 + noise(x, y, 32, seed + 1) * .3 + noise(x, y, 16, seed + 2) * .15;

export function smokeTile(seed) {
  if (cache.has(seed)) return cache.get(seed);
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH; canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) return '';
  const image = context.createImageData(WIDTH, HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      // Warping the lookup by a second noise field turns blobs into curling wisps.
      const warpX = (fbm(x, y, seed + 10) - .5) * 70, warpY = (fbm(x, y, seed + 20) - .5) * 70;
      const density = 1 - x / WIDTH + (fbm(x + warpX, y + warpY, seed) - .5) * 1.5;
      const alpha = ease(Math.max(0, Math.min(1, (density - .2) / .75)));
      // Force a solid left side and a clear right side, so there is no visible seam or cut.
      const solid = Math.max(0, 1 - x / 10), fade = Math.min(1, (WIDTH - x) / 24);
      image.data[(y * WIDTH + x) * 4 + 3] = Math.round(255 * Math.max(solid, alpha * fade));
    }
  }
  context.putImageData(image, 0, 0);
  const url = canvas.toDataURL('image/png');
  cache.set(seed, url);
  return url;
}
