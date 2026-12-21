/**
 * Backdrop filtering for lyric treatments.
 *
 * Treatments are authored as self-contained posters: almost all of them begin
 * by painting an opaque full-frame stage (a colour, or a gradient) and only
 * then draw the type. When a visualiser sits underneath the type, that stage
 * would hide it completely. This module wraps the 2D context for the duration
 * of a treatment and drops those full-frame, opaque backdrop fills, so the
 * treatment's type, textures and accents composite straight onto the
 * visualiser while translucent veils, vignettes and glows still apply.
 */

interface GradientInfo {
  minAlpha: number;
}

const gradientInfo = new WeakMap<CanvasGradient, GradientInfo>();

/** Alpha channel of a CSS colour string, 0..1. Unknown values count as opaque. */
export function colourAlpha(colour: string): number {
  const value = colour.trim().toLowerCase();
  if (value === 'transparent') return 0;
  const functional = /^rgba?\(([^)]+)\)$/.exec(value);
  if (functional) {
    const parts = functional[1]!.split(/[\s,/]+/).filter(Boolean);
    if (parts.length >= 4) {
      const raw = parts[3]!;
      const alpha = raw.endsWith('%') ? Number.parseFloat(raw) / 100 : Number.parseFloat(raw);
      return Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1;
    }
    return 1;
  }
  const hex = /^#([0-9a-f]{3,8})$/.exec(value);
  if (hex) {
    const digits = hex[1]!;
    if (digits.length === 4) return Number.parseInt(`${digits[3]}${digits[3]}`, 16) / 255;
    if (digits.length === 8) return Number.parseInt(digits.slice(6, 8), 16) / 255;
    return 1;
  }
  return 1;
}

function trackGradient(gradient: CanvasGradient): CanvasGradient {
  const info: GradientInfo = { minAlpha: 1 };
  const proxy = new Proxy(gradient, {
    get(target, property) {
      if (property === 'addColorStop') {
        return (offset: number, colour: string) => {
          info.minAlpha = Math.min(info.minAlpha, colourAlpha(colour));
          return target.addColorStop(offset, colour);
        };
      }
      const value = Reflect.get(target, property, target) as unknown;
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
  gradientInfo.set(proxy, info);
  return proxy;
}

function styleAlpha(style: string | CanvasGradient | CanvasPattern): number {
  if (typeof style === 'string') return colourAlpha(style);
  return gradientInfo.get(style as CanvasGradient)?.minAlpha ?? 1;
}

/**
 * A context for drawing a lyric treatment over a visualiser.
 *
 * Full-frame `fillRect` calls whose paint is (nearly) opaque are skipped,
 * including the stage gradient helper used across the catalogue. Everything
 * else — lettering, particles, translucent scrims, glows, grain — passes
 * through untouched.
 */
export function overVisualiser(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): CanvasRenderingContext2D {
  const coversFrame = (x: number, y: number, w: number, h: number): boolean =>
    x <= 0.5 && y <= 0.5 && x + w >= width - 0.5 && y + h >= height - 0.5;

  return new Proxy(ctx, {
    get(target, property) {
      if (property === 'fillRect') {
        return (x: number, y: number, w: number, h: number) => {
          if (coversFrame(x, y, w, h) && styleAlpha(target.fillStyle) * target.globalAlpha >= 0.8) return;
          target.fillRect(x, y, w, h);
        };
      }
      if (property === 'clearRect') {
        return (x: number, y: number, w: number, h: number) => {
          if (coversFrame(x, y, w, h)) return;
          target.clearRect(x, y, w, h);
        };
      }
      if (property === 'createLinearGradient') {
        return (...args: [number, number, number, number]) => trackGradient(target.createLinearGradient(...args));
      }
      if (property === 'createRadialGradient') {
        return (...args: [number, number, number, number, number, number]) =>
          trackGradient(target.createRadialGradient(...args));
      }
      const value = Reflect.get(target, property, target) as unknown;
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
    set(target, property, value) {
      return Reflect.set(target, property, value, target);
    },
  });
}
