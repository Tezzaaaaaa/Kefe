import * as React from 'react';
import {
  ArrowUpRight,
  ExternalLink,
  Film,
  FolderOpen,
  HardDrive,
  Info,
  Music4,
  Search,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Switch,
  useToast,
} from '@/design/primitives';
import {
  DEFAULT_FILTERS,
  FOOTAGE_CATEGORIES,
  FOOTAGE_ENTRIES,
  FOOTAGE_SECTIONS,
  filterFootage,
  loopMediaUrl,
  type FootageEntry,
  type FootageFilters,
  type FootageSection,
  type Orientation,
  type ResolutionLabel,
} from '@/features/backgrounds/footageCatalog';
import { getBackground } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { useProjectRepository } from '@/app/services';
import { navigate } from '@/app/router';
import type { StoredAsset } from '@/data/projectRepository';
import type { ProjectDocument } from '@/domain/project';
import { formatBytes } from '@/lib/format';
import { cn } from '@/lib/cn';
import { LoopThumb } from './LoopThumb';
import { RendererThumb } from './RendererThumb';
import { backgroundPreviewFrame } from './previewFrames';

const SECTION_LABEL: Record<FootageSection, string> = {
  loops: 'Motion loops',
  stock: 'Stock footage',
  ambient: 'Ambient backgrounds',
  assets: 'Visual assets',
};

export function FootageLibraryPage() {
  ensureRenderersRegistered();
  const repository = useProjectRepository();
  const { toast } = useToast();
  const [filters, setFilters] = React.useState<FootageFilters>(DEFAULT_FILTERS);
  const [assets, setAssets] = React.useState<StoredAsset[]>([]);
  const [projects, setProjects] = React.useState<ProjectDocument[]>([]);
  const [creating, setCreating] = React.useState<string | null>(null);

  const update = <K extends keyof FootageFilters>(key: K, value: FootageFilters[K]) =>
    setFilters((current) => ({ ...current, [key]: value }));

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [assetList, projectList] = await Promise.all([repository.listAssets(), repository.list()]);
        if (cancelled) return;
        setAssets(assetList);
        setProjects(projectList);
      } catch {
        /* The library remains usable without local asset metadata. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [repository]);

  const results = React.useMemo(() => filterFootage(FOOTAGE_ENTRIES, filters), [filters]);
  const grouped = React.useMemo(() => {
    const map = new Map<FootageSection, FootageEntry[]>();
    for (const section of FOOTAGE_SECTIONS.map((item) => item.id)) {
      const entries = results.filter((entry) => entry.section === section);
      if (entries.length > 0) map.set(section, entries);
    }
    return map;
  }, [results]);

  const createWithPreset = async (entry: FootageEntry) => {
    if (!entry.presetId) return;
    const preset = getBackground(entry.presetId);
    if (!preset) return;
    setCreating(entry.id);
    try {
      const doc = await repository.create({ name: `${entry.title} study` });
      const updated = await repository.update(doc.id, {
        background: {
          id: preset.id,
          config: { ...preset.defaultConfig, ...(entry.loopSlug ? { loop: entry.loopSlug } : {}) },
        },
      });
      navigate({ name: 'editor', projectId: updated.id });
      toast({ title: 'Project created', description: `${entry.title} background applied`, tone: 'success' });
    } catch (error) {
      toast({
        title: 'Could not create the project',
        description: error instanceof Error ? error.message : undefined,
        tone: 'danger',
      });
    } finally {
      setCreating(null);
    }
  };

  const projectName = (projectId: string) =>
    projects.find((project) => project.id === projectId)?.name ?? 'Unknown project';

  const activeFilterCount = [
    filters.section !== 'all',
    filters.category !== 'all',
    filters.orientation !== 'all',
    filters.resolution !== 'all',
    filters.audioOnly,
    filters.kind !== 'all',
    filters.query.trim() !== '',
  ].filter(Boolean).length;

  return (
    <div className="mx-auto w-full max-w-[var(--page-max)] px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      <header className="border-b border-[var(--border-subtle)] pb-5">
        <p className="eyebrow">Library</p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          Footage library
        </h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Curated direction for real footage, plus procedural backgrounds rendered inside Kefe Studio. Stock
          media is not bundled and is never downloaded automatically — you review and import it yourself.
        </p>
      </header>

      <section aria-label="Footage filters" className="mt-5 grid gap-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[var(--text-tertiary)]"
              aria-hidden="true"
            />
            <Input
              value={filters.query}
              onChange={(event) => update('query', event.target.value)}
              placeholder="Search collections, categories and sources…"
              aria-label="Search footage collections"
              className="pl-8"
            />
          </div>
          <div role="group" aria-label="Section" className="flex items-center gap-1 overflow-x-auto">
            {[{ id: 'all' as const, label: 'All' }, ...FOOTAGE_SECTIONS].map((section) => {
              const active = filters.section === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => update('section', section.id)}
                  className={cn(
                    'h-[30px] shrink-0 rounded-[var(--r-md)] border px-2.5 text-xs transition-colors',
                    active
                      ? 'border-[var(--border-strong)] bg-[var(--surface-3)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-tertiary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {section.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Select
            aria-label="Filter by category"
            value={filters.category}
            onValueChange={(value) => update('category', value)}
            options={[
              { value: 'all', label: 'All categories' },
              ...FOOTAGE_CATEGORIES.map((category) => ({ value: category, label: category })),
            ]}
          />
          <Select
            aria-label="Filter by orientation"
            value={filters.orientation}
            onValueChange={(value) => update('orientation', value as Orientation | 'all')}
            options={[
              { value: 'all', label: 'Any orientation' },
              { value: 'Landscape', label: 'Landscape' },
              { value: 'Portrait', label: 'Portrait' },
            ]}
          />
          <Select
            aria-label="Filter by resolution"
            value={filters.resolution}
            onValueChange={(value) => update('resolution', value as ResolutionLabel | 'all')}
            options={[
              { value: 'all', label: 'Any resolution' },
              { value: '4K', label: '4K' },
              { value: '1080p', label: '1080p' },
              { value: 'Varies', label: 'Source dependent' },
            ]}
          />
          <Select
            aria-label="Filter by source"
            value={filters.kind}
            onValueChange={(value) => update('kind', value as FootageFilters['kind'])}
            options={[
              { value: 'all', label: 'Any source' },
              { value: 'local-loop', label: 'Bundled 4K loop' },
              { value: 'procedural', label: 'Procedural (local)' },
              { value: 'external', label: 'External (Pexels)' },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-2xs text-[var(--text-tertiary)]" aria-live="polite">
            {results.length} collections · {activeFilterCount > 0 ? `${activeFilterCount} filters active` : 'no filters'}
          </p>
          <div className="flex items-center gap-3">
            <div className="w-44">
              <Switch
                label="With audio"
                checked={filters.audioOnly}
                onCheckedChange={(checked) => update('audioOnly', checked)}
              />
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              disabled={activeFilterCount === 0}
            >
              Reset filters
            </Button>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-8">
        {results.length === 0 ? (
          <EmptyState
            icon={<Search className="size-4" aria-hidden="true" />}
            title="No collections match"
            description="Try a broader category, a different orientation or reset the filters."
            action={
              <Button variant="secondary" onClick={() => setFilters(DEFAULT_FILTERS)}>
                Reset filters
              </Button>
            }
          />
        ) : (
          [...grouped.entries()].map(([section, entries]) => (
            <section key={section} aria-labelledby={`section-${section}`} className="grid gap-3">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 id={`section-${section}`} className="text-base font-semibold text-[var(--text-primary)]">
                    {SECTION_LABEL[section]}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
                    {FOOTAGE_SECTIONS.find((item) => item.id === section)?.description}
                  </p>
                </div>
                <Badge tone="outline">{entries.length}</Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {entries.map((entry) => {
                  const preset = entry.presetId ? getBackground(entry.presetId) : null;
                  const loopSlug = entry.loopSlug;
                  return (
                    <Card key={entry.id} className="flex min-w-0 flex-col overflow-hidden">
                      {loopSlug ? (
                        <LoopThumb
                          src={loopMediaUrl(loopSlug, 'preview')}
                          poster={loopMediaUrl(loopSlug, 'poster')}
                          label={`${entry.title} preview`}
                        />
                      ) : preset ? (
                        <RendererThumb
                          draw={backgroundPreviewFrame(preset)}
                          label={`Procedural ${entry.title} preview`}
                          cycle={9}
                        />
                      ) : (
                        <div className="relative flex aspect-[16/9] items-center justify-center bg-[var(--surface-inset)]">
                          <div className="flex flex-col items-center gap-1.5 text-[var(--text-tertiary)]">
                            <ExternalLink className="size-5" aria-hidden="true" />
                            <span className="text-2xs">External collection</span>
                          </div>
                        </div>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5 border-t border-[var(--border-subtle)] p-3">
                        <div className="flex items-start gap-2">
                          <h3 className="min-w-0 flex-1 text-sm font-medium text-[var(--text-primary)]">
                            {entry.title}
                          </h3>
                          <Badge tone={entry.kind === 'external' ? 'outline' : 'success'}>
                            {entry.kind === 'external' ? 'External' : entry.kind === 'local-loop' ? 'Bundled' : 'Local'}
                          </Badge>
                        </div>
                        <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">{entry.description}</p>
                        <ul className="mt-0.5 grid grid-cols-2 gap-x-2 gap-y-1 text-2xs text-[var(--text-tertiary)]">
                          <li className="flex items-center gap-1">
                            <Film className="size-3" aria-hidden="true" />
                            {entry.category}
                          </li>
                          <li className="flex items-center gap-1">
                            <HardDrive className="size-3" aria-hidden="true" />
                            {entry.resolution} · {entry.orientation}
                          </li>
                          <li className="flex items-center gap-1">
                            {entry.hasAudio ? (
                              <Music4 className="size-3" aria-hidden="true" />
                            ) : (
                              <Video className="size-3" aria-hidden="true" />
                            )}
                            {entry.hasAudio ? 'Has audio' : 'Silent'}
                          </li>
                          <li>{entry.duration}</li>
                        </ul>
                        <p className="mt-auto truncate pt-1 text-2xs text-[var(--text-tertiary)]" title={entry.licence}>
                          {entry.source} · {entry.licence}
                        </p>
                        {entry.kind === 'local-loop' && entry.loopSlug ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={loopMediaUrl(entry.loopSlug, 'master')}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-[26px] items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border-strong)] px-2 text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-3)]"
                            >
                              Open 4K loop
                              <ArrowUpRight className="size-3" aria-hidden="true" />
                            </a>
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={creating === entry.id}
                              onClick={() => void createWithPreset(entry)}
                            >
                              <Sparkles className="size-3.5" aria-hidden="true" />
                              Use in a project
                            </Button>
                          </div>
                        ) : entry.kind === 'procedural' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="justify-start"
                            loading={creating === entry.id}
                            onClick={() => void createWithPreset(entry)}
                          >
                            <Sparkles className="size-3.5" aria-hidden="true" />
                            Start a project with this background
                          </Button>
                        ) : (
                          <a
                            href={entry.url ?? '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-[26px] items-center gap-1.5 self-start rounded-[var(--r-sm)] border border-[var(--border-strong)] px-2 text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-3)]"
                          >
                            Search on Pexels
                            <ArrowUpRight className="size-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>

      <section aria-labelledby="local-media" className="mt-9 grid gap-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 id="local-media" className="text-base font-semibold text-[var(--text-primary)]">
              Imported media
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
              Files you have already imported into projects in this browser.
            </p>
          </div>
          <Badge tone="outline">{assets.length}</Badge>
        </div>
        {assets.length === 0 ? (
          <EmptyState
            compact
            icon={<FolderOpen className="size-4" aria-hidden="true" />}
            title="No imported media"
            description="Import audio or video inside a project's Media step. Imported files appear here."
          />
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--r-md)] border border-[var(--border-subtle)]">
            {assets.map((asset) => (
              <li key={asset.id} className="flex items-center gap-3 bg-[var(--surface-1)] px-3 py-2">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-[var(--r-sm)] bg-[var(--surface-3)] text-[var(--text-tertiary)]">
                  {asset.mimeType.startsWith('video/') ? (
                    <Video className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Music4 className="size-3.5" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-[var(--text-primary)]">{asset.name}</p>
                  <p className="truncate text-2xs text-[var(--text-tertiary)]">
                    {projectName(asset.projectId)} · {formatBytes(asset.sizeBytes)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => navigate({ name: 'editor', projectId: asset.projectId })}
                >
                  Open project
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="mt-8 flex items-start gap-2 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3">
        <Info className="mt-0.5 size-3.5 shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" />
        <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
          Motion loops are original 4K clips rendered by Kefe Studio and bundled with the app: they autoplay muted in
          this library and may be opened at full resolution. External links open Pexels in a new tab; Kefe Studio
          cannot verify the availability, dimensions or licensing of individual stock clips — check the source page
          before publishing. Procedural entries are rendered locally by Kefe Studio's own background engine.
        </p>
      </footer>
    </div>
  );
}
