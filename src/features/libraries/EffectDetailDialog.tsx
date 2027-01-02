import * as React from 'react';
import { ChevronLeft, ChevronRight, Plus, SlidersHorizontal } from 'lucide-react';
import { Badge, Button, Dialog, DialogContent, DialogDescription, DialogTitle, Select } from '@/design/primitives';
import { cn } from '@/lib/cn';
import type { LyricRenderer } from '@/engine/contracts';
import type { TypographySettings } from '@/domain/project';
import { RendererThumb } from './RendererThumb';
import { effectPreviewFrame, type PreviewSample } from './previewFrames';
import { FACET_LABELS, TAG_FACET_KEYS, type EffectFacets, type TagFacetKey } from './effectCatalogueMeta';

interface EffectDetailDialogProps {
  effect: LyricRenderer | null;
  facets: EffectFacets;
  premium: boolean;
  group: string;
  groups: readonly string[];
  /** 1-based position within the current results, and the result count. */
  position: number;
  total: number;
  sample: PreviewSample;
  typography: TypographySettings;
  pending: boolean;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onGroupChange: (group: string) => void;
  onStart: () => void;
  /** Applies a facet value as the library filter and closes the dialog. */
  onFilterByTag: (facet: TagFacetKey, value: string) => void;
}

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/**
 * Large view of one treatment: a full-resolution live preview beside its
 * description, facets, controls and the group and start actions. Arrow keys
 * step through the current results.
 */
export function EffectDetailDialog({
  effect,
  facets,
  premium,
  group,
  groups,
  position,
  total,
  sample,
  typography,
  pending,
  onClose,
  onPrevious,
  onNext,
  onGroupChange,
  onStart,
  onFilterByTag,
}: EffectDetailDialogProps) {
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (isTextEntry(event.target)) return;
    if (event.key === 'ArrowLeft' && onPrevious) {
      event.preventDefault();
      onPrevious();
    } else if (event.key === 'ArrowRight' && onNext) {
      event.preventDefault();
      onNext();
    }
  };

  return (
    <Dialog open={effect !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        size="lg"
        onKeyDown={onKeyDown}
        aria-describedby={effect ? 'effect-detail-description' : undefined}
        className="max-h-[calc(100dvh-2rem)] max-w-[min(1120px,calc(100vw-2rem))] overflow-y-auto p-0 lg:overflow-hidden"
      >
        {effect ? (
          <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="flex min-w-0 flex-col bg-[var(--bg-stage)] lg:min-h-0">
              <RendererThumb
                draw={effectPreviewFrame(effect, 0, typography, sample)}
                label={`${effect.name} large preview`}
                cycle={effect.previewCycle ?? 4}
                effectId={effect.id}
                crisp
                fps={30}
                className="rounded-none border-0"
              />
              <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-3 py-2.5">
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon-sm" onClick={onPrevious} disabled={!onPrevious} aria-label="Previous treatment">
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={onNext} disabled={!onNext} aria-label="Next treatment">
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                <p className="text-xs tabular-nums text-[var(--text-tertiary)]">
                  {position} of {total}
                </p>
              </div>
            </div>

            <div className="flex min-h-0 flex-col gap-5 overflow-y-auto p-5">
              <div className="grid gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="outline">{group}</Badge>
                  {premium ? <Badge tone="brand">Premium</Badge> : null}
                </div>
                <DialogTitle className="pr-8 text-xl font-semibold tracking-[-0.01em]">{effect.name}</DialogTitle>
                <DialogDescription id="effect-detail-description" className="text-sm leading-relaxed">
                  {effect.description}
                </DialogDescription>
              </div>

              <div className="grid gap-3">
                {TAG_FACET_KEYS.map((facet) => {
                  const values = facets[facet];
                  if (values.length === 0) return null;
                  return (
                    <div key={facet} className="grid gap-1.5">
                      <p className="text-2xs font-medium tracking-[var(--tracking-caps)] text-[var(--text-tertiary)] uppercase">{FACET_LABELS[facet]}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {values.map((value) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => onFilterByTag(facet, value)}
                            title={`Show all ${value.toLowerCase()} treatments`}
                            className={cn(
                              'rounded-[var(--r-full)] border border-[var(--border-subtle)] px-2.5 py-0.5 text-xs text-[var(--text-secondary)]',
                              'transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                            )}
                          >
                            {value}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2.5 text-xs text-[var(--text-secondary)]">
                <SlidersHorizontal className="size-3.5 shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" />
                <span>
                  {effect.controls.length} adjustable {effect.controls.length === 1 ? 'control' : 'controls'} · shared typography
                </span>
              </div>

              <label className="grid gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                Category
                <Select
                  aria-label={`Category for ${effect.name}`}
                  value={group}
                  onValueChange={onGroupChange}
                  options={groups.map((item) => ({ value: item, label: item }))}
                />
              </label>

              <Button variant="primary" size="lg" className="mt-auto w-full justify-center" loading={pending} loadingLabel="Creating project…" onClick={onStart}>
                <Plus className="size-4" aria-hidden="true" />
                Start a project with this treatment
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
