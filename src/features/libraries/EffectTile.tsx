import * as React from 'react';
import { GripVertical, Plus } from 'lucide-react';
import { Badge, IconButton } from '@/design/primitives';
import { cn } from '@/lib/cn';
import type { LyricRenderer } from '@/engine/contracts';
import type { TypographySettings } from '@/domain/project';
import { RendererThumb } from './RendererThumb';
import { effectPreviewFrame, type PreviewSample } from './previewFrames';

interface EffectTileProps {
  effect: LyricRenderer;
  group: string;
  /** Short descriptor under the name, e.g. the treatment's first style. */
  descriptor: string;
  premium: boolean;
  sample: PreviewSample;
  typography: TypographySettings;
  pending: boolean;
  dragging: boolean;
  /** Drag handlers from the page; omitted when reordering is unavailable. */
  dragProps?: React.HTMLAttributes<HTMLDivElement>;
  draggable: boolean;
  onOpen: () => void;
  onStart: () => void;
}

/**
 * A specimen tile: a live, full-frame preview of a real renderer on a fixed
 * 16:9 stage, with the name and one action beneath it. Every tile in the grid
 * shares the same dimensions; effect-specific scale is handled inside the
 * preview frame, never by resizing the tile.
 */
export function EffectTile({
  effect,
  group,
  descriptor,
  premium,
  sample,
  typography,
  pending,
  dragging,
  dragProps,
  draggable,
  onOpen,
  onStart,
}: EffectTileProps) {
  const label = `${effect.name} treatment preview`;
  return (
    <div
      {...dragProps}
      draggable={draggable}
      data-effect-id={effect.id}
      className={cn('group flex min-w-0 flex-col gap-2.5', draggable && 'cursor-grab active:cursor-grabbing', dragging && 'opacity-60')}
    >
      <div className="relative overflow-hidden rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-stage)] transition-[border-color,box-shadow] duration-[var(--duration-base)] group-hover:border-[var(--border-strong)] group-hover:shadow-md">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open ${effect.name} preview`}
          className="block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-inset"
        >
          <RendererThumb
            draw={effectPreviewFrame(effect, 0, typography, sample)}
            label={label}
            cycle={effect.previewCycle ?? 4}
            effectId={effect.id}
            crisp={800}
          />
        </button>
        {premium ? (
          <Badge tone="outline" className="pointer-events-none absolute top-2.5 left-2.5 bg-[var(--surface-1)]/85 backdrop-blur-sm">
            Premium
          </Badge>
        ) : null}
      </div>
      <div className="flex min-w-0 items-center gap-2 px-0.5">
        {draggable ? <GripVertical className="size-3.5 shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" /> : null}
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
            <button type="button" onClick={onOpen} className="max-w-full truncate text-left hover:underline focus-visible:outline-none focus-visible:underline">
              {effect.name}
            </button>
          </h3>
          <p className="truncate text-xs text-[var(--text-tertiary)]">
            {group}
            {descriptor ? ` · ${descriptor}` : ''}
          </p>
        </div>
        <IconButton
          label={`Start a project with ${effect.name}`}
          variant="secondary"
          size="icon-sm"
          icon={<Plus className="size-3.5" aria-hidden="true" />}
          disabled={pending}
          onClick={(event) => {
            event.stopPropagation();
            onStart();
          }}
          tooltipSide="top"
        />
      </div>
    </div>
  );
}
