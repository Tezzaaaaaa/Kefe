import * as React from 'react';
import { ArrowUpRight, Check, Sparkles } from 'lucide-react';
import { Badge, Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Select } from '@/design/primitives';
import { getBackground } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import {
  FOOTAGE_ENTRIES,
  FOOTAGE_SECTIONS,
  loopMediaUrl,
  pageMediaUrl,
  type FootageEntry,
} from '@/features/backgrounds/footageCatalog';
import type { ProjectDocument } from '@/domain/project';
import { EntryThumb } from './FootageThumb';

interface FootageDetailDialogProps {
  entry: FootageEntry;
  projects: ProjectDocument[];
  busy: boolean;
  onClose: () => void;
  onStartProject: (entry: FootageEntry) => void;
  onApplyToProject: (entry: FootageEntry, projectId: string) => void;
  onSelectRelated: (entry: FootageEntry) => void;
}

const KIND_LABEL: Record<FootageEntry['kind'], string> = {
  'local-loop': 'Bundled 4K loop',
  procedural: 'Procedural (local)',
  external: 'External search',
  page: 'Bundled live page',
};

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-tertiary)]">{label}</dt>
      <dd className="mt-0.5 truncate text-2xs text-[var(--text-secondary)]" title={value}>
        {value}
      </dd>
    </div>
  );
}

/**
 * Detailed view for one footage entry: large preview, the full spec sheet,
 * honest availability, actions, and sibling entries in the same category.
 */
export function FootageDetailDialog({
  entry,
  projects,
  busy,
  onClose,
  onStartProject,
  onApplyToProject,
  onSelectRelated,
}: FootageDetailDialogProps) {
  ensureRenderersRegistered();
  const [applyTarget, setApplyTarget] = React.useState('');
  const preset = entry.presetId ? getBackground(entry.presetId) : null;
  const section = FOOTAGE_SECTIONS.find((item) => item.id === entry.section);
  const related = FOOTAGE_ENTRIES.filter(
    (item) => item.category === entry.category && item.id !== entry.id,
  ).slice(0, 3);
  const canApply = Boolean(preset) && projects.length > 0;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent size="lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <Badge tone={entry.kind === 'external' ? 'outline' : 'success'}>
              {entry.kind === 'external'
                ? 'External'
                : entry.kind === 'local-loop'
                  ? 'Bundled'
                  : entry.kind === 'page'
                    ? 'Live'
                    : 'Local'}
            </Badge>
            <span className="text-2xs text-[var(--text-tertiary)]">
              {section?.label} · {entry.category}
            </span>
          </div>
          <DialogTitle className="mt-1">{entry.title}</DialogTitle>
          <DialogDescription>{entry.description}</DialogDescription>
        </DialogHeader>

        <DialogBody>
          <div className="overflow-hidden rounded-[var(--r-md)] border border-[var(--border-subtle)]">
            <EntryThumb entry={entry} />
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-4">
            <Spec label="Orientation" value={entry.orientation} />
            <Spec label="Resolution" value={entry.resolution} />
            <Spec label="Typical length" value={entry.duration} />
            <Spec label="Audio" value={entry.hasAudio ? 'Has audio' : 'Silent'} />
            <Spec label="Source" value={entry.source} />
            <Spec label="Availability" value={KIND_LABEL[entry.kind]} />
            <div className="col-span-2 min-w-0">
              <Spec label="Licence" value={entry.licence} />
            </div>
          </dl>

          {entry.kind === 'external' ? (
            <p className="rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-2.5 text-2xs leading-relaxed text-[var(--text-tertiary)]">
              Kefe Studio does not bundle or download stock media. The link opens a Pexels search in a new tab —
              review each clip and its licence there, then import what you use.
            </p>
          ) : null}

          {entry.kind === 'page' ? (
            <p className="rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-2.5 text-2xs leading-relaxed text-[var(--text-tertiary)]">
              Opens the bundled page full screen in a new tab. Live pages run as their own interactive experience
              with their own controls; they do not apply as an in-project canvas background.
            </p>
          ) : null}

          {canApply ? (
            <div className="grid gap-2 rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-2.5">
              <p className="text-2xs font-medium text-[var(--text-secondary)]">Apply to an existing project</p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-[200px] flex-1">
                  <Select
                    aria-label="Choose a project"
                    value={applyTarget}
                    onValueChange={setApplyTarget}
                    placeholder="Choose a project…"
                    options={projects.map((project) => ({ value: project.id, label: project.name }))}
                  />
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!applyTarget}
                  loading={busy}
                  onClick={() => onApplyToProject(entry, applyTarget)}
                >
                  <Check className="size-3.5" aria-hidden="true" />
                  Apply background
                </Button>
              </div>
            </div>
          ) : null}
        </DialogBody>

        <DialogFooter className="justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {entry.kind === 'local-loop' && entry.loopSlug ? (
              <>
                <Button size="sm" variant="primary" loading={busy} onClick={() => onStartProject(entry)}>
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  Use in a project
                </Button>
                <a
                  href={loopMediaUrl(entry.loopSlug, 'master')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-[26px] items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border-strong)] px-2 text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-3)]"
                >
                  Open 4K loop
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                </a>
              </>
            ) : entry.kind === 'procedural' ? (
              <Button size="sm" variant="primary" loading={busy} onClick={() => onStartProject(entry)}>
                <Sparkles className="size-3.5" aria-hidden="true" />
                Start a project with this background
              </Button>
            ) : entry.kind === 'page' && entry.pageSlug ? (
              <a
                href={pageMediaUrl(entry.pageSlug)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-[26px] items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border-strong)] px-2 text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-3)]"
              >
                Open live page
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </a>
            ) : (
              <a
                href={entry.url ?? '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-[26px] items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border-strong)] px-2 text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-3)]"
              >
                Search on Pexels
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </a>
            )}
          </div>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>

        {related.length > 0 ? (
          <div className="border-t border-[var(--border-subtle)] px-5 py-3">
            <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-tertiary)]">
              More in {entry.category}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {related.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectRelated(item)}
                  className="inline-flex h-[26px] items-center gap-1.5 rounded-[var(--r-full)] border border-[var(--border-subtle)] px-2.5 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                  {item.title}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
