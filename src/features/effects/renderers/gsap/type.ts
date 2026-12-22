/**
 * Splits a lyric line into letters, words or rows that can move independently.
 *
 * At rest every unit sits exactly where `drawBlock` would put it, so the shared
 * typography panel (family, size, tracking, alignment, position) stays in charge
 * of the finished line and the treatments only own how it gets there.
 */
import type { LyricFrame } from '@/engine/contracts';
import { fontSpec, measureTracked } from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';
import { alignmentX, prepareLine } from '../../shared';

export type Split = 'letters' | 'words' | 'lines';

export interface TypeUnit {
  /** Each glyph with the offset of its left edge from the unit's centre. */
  glyphs: { text: string; dx: number }[];
  /** Horizontal centre. */
  x: number;
  baseline: number;
  width: number;
  row: number;
}

export interface TypeRow {
  left: number;
  right: number;
  baseline: number;
  /** The band the row's ink fits in, whatever the typeface or accents. */
  top: number;
  bottom: number;
}

export interface TypeBlock {
  units: TypeUnit[];
  rows: TypeRow[];
  /** Type size in pixels; one em. */
  size: number;
  rowHeight: number;
  /** Bounds of the whole block, measured by row height rather than ink. */
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Where a unit is relative to its resting place. Offsets are in pixels. */
export interface Pose {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
}

const MAX_WIDTH = 0.82;
const COMBINING = /^\p{M}/u;
/** How far `castShadow` can spread past the glyphs, in em. */
export const SHADOW_REACH = 0.8;

/** Lay out the active line and set the context up to draw it. */
export function layoutType(frame: LyricFrame, split: Split, maxLines = 3): TypeBlock | null {
  const { ctx, width, typography } = frame;
  const prepared = prepareLine(frame, { maxWidthFraction: MAX_WIDTH, maxLines });
  if (!prepared.visible || prepared.layout.lines.length === 0) return null;

  const { layout } = prepared;
  // Wrapping only breaks between words, so one long word can still overflow.
  const widest = Math.max(...layout.lines.map((line) => measureTracked(ctx, line, layout.trackingPx).width));
  const fit = Math.min(1, (width * MAX_WIDTH) / Math.max(1, widest));
  const size = layout.sizePx * fit;
  const tracking = layout.trackingPx * fit;
  const rowHeight = layout.lineHeightPx * fit;
  const top = prepared.anchor - (rowHeight * layout.lines.length) / 2;

  ctx.font = fontSpec(size, nearestWeight(typography.familyId, typography.weight), prepared.stack);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const units: TypeUnit[] = [];
  const rows: TypeRow[] = [];
  layout.lines.forEach((text, row) => {
    const measured = measureTracked(ctx, text, tracking);
    const anchor = alignmentX(typography.align, width);
    const left =
      typography.align === 'center' ? anchor - measured.width / 2 : typography.align === 'right' ? anchor - measured.width : anchor;
    const baseline = top + rowHeight * (row + 0.5) + size * 0.34;
    const ink = ctx.measureText(text);
    rows.push({
      left,
      right: left + measured.width,
      baseline,
      top: baseline - Math.max(size, (ink.actualBoundingBoxAscent || 0) + size * 0.06),
      bottom: baseline + Math.max(size * 0.32, (ink.actualBoundingBoxDescent || 0) + size * 0.06),
    });

    let cursor = left;
    let open: { glyphs: { text: string; left: number }[]; right: number } | null = null;
    const close = () => {
      if (!open) return;
      const start = open.glyphs[0]!.left;
      const x = (start + open.right) / 2;
      units.push({
        glyphs: open.glyphs.map((glyph) => ({ text: glyph.text, dx: glyph.left - x })),
        x,
        baseline,
        width: open.right - start,
        row,
      });
      open = null;
    };
    for (const glyph of measured.glyphs) {
      const advance = ctx.measureText(glyph).width;
      const blank = glyph.trim().length === 0;
      // A combining accent belongs to the letter before it.
      if (split === 'letters' ? !COMBINING.test(glyph) : split === 'words' && blank) close();
      if (!blank) {
        open ??= { glyphs: [], right: cursor };
        open.glyphs.push({ text: glyph, left: cursor });
        open.right = cursor + advance;
      }
      cursor += advance + tracking;
    }
    close();
  });

  return {
    units,
    rows,
    size,
    rowHeight,
    left: Math.min(...rows.map((row) => row.left)),
    right: Math.max(...rows.map((row) => row.right)),
    top,
    bottom: top + rowHeight * rows.length,
  };
}

/**
 * Clip to a band across the stage, so type can appear from behind its edge.
 *
 * `away` is how far the type is from its resting place, 0..1. The band opens up
 * as that nears 0, or it would slice through the shadow of the finished line.
 */
export function clipToBand(
  ctx: CanvasRenderingContext2D,
  stageWidth: number,
  band: { top: number; bottom: number },
  size: number,
  away: number,
): void {
  const open = Math.max(0, 1 - away * 5) * size * SHADOW_REACH;
  ctx.beginPath();
  ctx.rect(0, band.top - open, stageWidth, band.bottom - band.top + open * 2);
  ctx.clip();
}

/** The contact shadow `drawBlock` gives its type, so both sit alike on a plate. */
export function castShadow(frame: LyricFrame, size: number): void {
  const { ctx, typography } = frame;
  ctx.shadowColor = typography.shadow ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.42)';
  ctx.shadowBlur = size * (typography.shadow ? 0.35 : 0.18);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = size * (typography.shadow ? 0.08 : 0.035);
}

export function clearShadow(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = 'rgba(0,0,0,0)';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}

/**
 * Draw one unit. It turns and scales about a point `pivot` em above its
 * baseline: 0 plants it on the line, 0.36 is the middle of the capitals.
 */
export function drawUnit(
  ctx: CanvasRenderingContext2D,
  size: number,
  unit: TypeUnit,
  pose: Pose,
  fill: string,
  pivot = 0.36,
): void {
  if (pose.alpha <= 0.004 || Math.abs(pose.scaleX) < 0.001 || Math.abs(pose.scaleY) < 0.001) return;
  const lift = size * pivot;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, pose.alpha);
  ctx.translate(unit.x + pose.x, unit.baseline - lift + pose.y);
  ctx.rotate((pose.rotation * Math.PI) / 180);
  ctx.scale(pose.scaleX, pose.scaleY);
  ctx.fillStyle = fill;
  for (const glyph of unit.glyphs) ctx.fillText(glyph.text, glyph.dx, lift);
  ctx.restore();
}
