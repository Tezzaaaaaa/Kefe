/**
 * Per-layer dark fade.
 *
 * Visualisers sit behind the lyric treatment and treatments can paint a busy
 * poster stage of their own. A dark fade lets either layer step back towards
 * black without changing its renderer: the visualiser fades after it paints,
 * and a treatment gets a scrim over everything beneath it before it paints.
 */
import type { LayerConfig } from '@/domain/project';
import { readNumber } from './contracts';

export const DARK_FADE_KEY = 'darkFade';

/** Clamped 0..1 dark fade stored on a layer config. */
export function darkFade(config: LayerConfig): number {
  return Math.max(0, Math.min(1, readNumber(config, DARK_FADE_KEY, 0)));
}

/** Paint a black wash at `amount` opacity over the whole stage. */
export function applyDarkFade(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amount: number,
): void {
  if (!(amount > 0.001)) return;
  ctx.save();
  ctx.fillStyle = `rgba(0,0,0,${Math.min(1, amount).toFixed(3)})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
