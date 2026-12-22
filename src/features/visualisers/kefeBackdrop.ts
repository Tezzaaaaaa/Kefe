/**
 * Stage backdrop used by the glass visualisers: a deep, softly lit gradient
 * with the real KEFE wordmark sitting in the middle of the glass.
 *
 * The wordmark is the same SVG the site header uses (`public/brand/logo-light.svg`).
 * It is drawn into a 2D canvas so the shaders can refract it as an image source;
 * the revision counter lets callers know when the asynchronous logo load has
 * landed and the GPU texture needs re-uploading.
 */

const LOGO_URL = `${import.meta.env.BASE_URL}brand/logo-light.svg`;

let image: HTMLImageElement | null = null;
let requested = false;
let revision = 0;
const canvases = new Set<HTMLCanvasElement>();

/** Increments whenever the logo bitmap becomes available. */
export function backdropRevision(): number {
  return revision;
}

function drawMark(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  ctx.save();
  ctx.translate(width / 2, height / 2);

  if (image && image.complete && image.naturalWidth > 0) {
    // Keep the wordmark comfortably inside the frame on both square and wide stages.
    const maxW = width * (height > width * 0.8 ? 0.62 : 0.5);
    const maxH = height * 0.34;
    const ratio = image.naturalWidth / image.naturalHeight;
    let w = maxW;
    let h = w / ratio;
    if (h > maxH) {
      h = maxH;
      w = h * ratio;
    }
    ctx.globalAlpha = 0.92;
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
  } else {
    // Synchronous stand-in until the SVG finishes decoding.
    ctx.fillStyle = '#f4f4f6';
    ctx.font = `900 ${Math.round(height * 0.24)}px Inter, ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KEFE', 0, 0);
  }
  ctx.restore();
}

function ensureLogo(): void {
  if (requested || typeof Image === 'undefined') return;
  requested = true;
  const next = new Image();
  next.decoding = 'async';
  next.onload = () => {
    image = next;
    revision += 1;
    canvases.forEach(drawMark);
  };
  next.onerror = () => {
    requested = false;
  };
  next.src = LOGO_URL;
  image = next;
}

/**
 * Build a backdrop canvas. The returned canvas is painted immediately and
 * repainted in place once the wordmark has loaded.
 */
export function kefeBackdrop(width = 1024, height = Math.round((width * 9) / 16)): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, '#080a12');
  base.addColorStop(0.34, '#141a2c');
  base.addColorStop(0.58, '#101226');
  base.addColorStop(1, '#05060b');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  const cool = ctx.createRadialGradient(width * 0.32, height * 0.26, 0, width * 0.32, height * 0.26, width * 0.7);
  cool.addColorStop(0, 'rgba(96, 156, 255, 0.26)');
  cool.addColorStop(0.62, 'rgba(96, 156, 255, 0.05)');
  cool.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = cool;
  ctx.fillRect(0, 0, width, height);

  const warm = ctx.createRadialGradient(width * 0.76, height * 0.74, 0, width * 0.76, height * 0.74, width * 0.55);
  warm.addColorStop(0, 'rgba(255, 118, 140, 0.18)');
  warm.addColorStop(0.7, 'rgba(255, 118, 140, 0.03)');
  warm.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, width, height);

  const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.12, width / 2, height / 2, Math.max(width, height) * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  drawMark(canvas);
  canvases.add(canvas);
  ensureLogo();
  return canvas;
}
