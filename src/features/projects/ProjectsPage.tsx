import * as React from 'react';
import { Download, FolderOpen, Plus, RefreshCw, Search, Upload } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Select,
  Skeleton,
  useToast,
} from '@/design/primitives';
import { navigate } from '@/app/router';
import { pluralize } from '@/lib/format';
import { listLyricEffects } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import type { ProjectDocument } from '@/domain/project';
import { useProjects } from './useProjects';
import { useNewProject } from './useNewProject';
import { ProjectCard } from './ProjectCard';
import { DeleteProjectDialog, RenameProjectDialog } from './ProjectDialogs';
import { downloadProjectBackup, importProjectBackup, slugifyProjectName, downloadTextFile } from './transfer';

type SortKey = 'recent' | 'name' | 'duration';

export function ProjectsPage() {
  ensureRenderersRegistered();
  const { projects, status, error, refresh, repository } = useProjects();
  const { create, creating } = useNewProject();
  const { toast } = useToast();
  const [query, setQuery] = React.useState('');
  const [sort, setSort] = React.useState<SortKey>('recent');
  const [renameTarget, setRenameTarget] = React.useState<ProjectDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ProjectDocument | null>(null);
  const [importing, setImporting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const effects = listLyricEffects();
  const effectName = (id: string) => effects.find((effect) => effect.id === id)?.name ?? 'Treatment';

  const visible = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = needle
      ? projects.filter((project) =>
          `${project.name} ${project.lyrics.lines.map((line) => line.text).join(' ')} ${effectName(project.effect.id)}`
            .toLowerCase()
            .includes(needle),
        )
      : projects;
    const sorted = [...filtered];
    if (sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'duration') {
      sorted.sort((a, b) => (b.media?.durationSeconds ?? 0) - (a.media?.durationSeconds ?? 0));
    } else sorted.sort((a, b) => b.updatedAt - a.updatedAt);
    return sorted;
  }, [effectName, projects, query, sort]);

  const handleDuplicate = async (project: ProjectDocument) => {
    try {
      await repository.duplicate(project.id);
      await refresh();
      toast({ title: 'Project duplicated', description: project.name, tone: 'success' });
    } catch (cause) {
      toast({
        title: 'Could not duplicate the project',
        description: cause instanceof Error ? cause.message : undefined,
        tone: 'danger',
      });
    }
  };

  const handleImport = async (file: File) => {
    setImporting(true);
    try {
      const result = await importProjectBackup(file, repository);
      await refresh();
      toast({
        title: 'Backup restored',
        description: result.hadMedia
          ? 'Re-import the media file: backups never include media.'
          : undefined,
        tone: 'success',
      });
    } catch (cause) {
      toast({
        title: 'The backup could not be imported',
        description: cause instanceof Error ? cause.message : 'Unknown error.',
        tone: 'danger',
        duration: 0,
      });
    } finally {
      setImporting(false);
    }
  };

  const exportAll = () => {
    if (projects.length === 0) return;
    const payload = {
      format: 'kefe-studio-backup-set',
      exportedAt: new Date().toISOString(),
      note: 'Media files are not included in project backups.',
      projects: projects.map((project) => ({ ...project, media: null })),
    };
    downloadTextFile(
      `kefe-studio-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
    );
    toast({ title: 'Backup set exported', description: pluralize(projects.length, 'project'), tone: 'success' });
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-[var(--page-max)] overflow-x-clip px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-9">
      <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Workspace</p>
          <h1 className="mt-1.5 flex items-center gap-2 text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Projects
            {status === 'ready' ? <Badge tone="outline">{projects.length}</Badge> : null}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Create, reopen and manage compositions. Imported media is stored alongside each project.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            aria-label="Choose a project backup to restore"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void handleImport(file);
            }}
          />
          <Button variant="outline" onClick={() => fileInputRef.current?.click()} loading={importing} loadingLabel="Restoring…">
            <Upload className="size-3.5" aria-hidden="true" />
            Restore backup
          </Button>
          <Button variant="primary" onClick={() => void create()} loading={creating}>
            <Plus className="size-3.5" aria-hidden="true" />
            New project
          </Button>
        </div>
      </header>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[var(--text-tertiary)]"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search projects and lyrics…"
            aria-label="Search projects"
            className="pl-8"
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="w-40">
            <Select
              aria-label="Sort projects"
              value={sort}
              onValueChange={(value) => setSort(value as SortKey)}
              options={[
                { value: 'recent', label: 'Recently edited' },
                { value: 'name', label: 'Name A–Z' },
                { value: 'duration', label: 'Longest runtime' },
              ]}
            />
          </div>
          <Button variant="ghost" onClick={exportAll} disabled={projects.length === 0}>
            <Download className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Backup all</span>
            <span className="sm:hidden">Backup</span>
          </Button>
        </div>
      </div>

      <div className="mt-4">
        {status === 'loading' ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <Skeleton key={index} className="aspect-[16/11] w-full" />
            ))}
          </div>
        ) : error ? (
          <EmptyState
            icon={<RefreshCw className="size-4" aria-hidden="true" />}
            title="Projects could not be loaded"
            description={error}
            action={
              <Button variant="secondary" onClick={() => void refresh()}>
                Try again
              </Button>
            }
          />
        ) : projects.length === 0 ? (
          <EmptyState
            icon={<FolderOpen className="size-4" aria-hidden="true" />}
            title="No projects yet"
            description="Every composition starts as a project. Create one now, or restore a backup you exported earlier."
            action={
              <div className="flex gap-2">
                <Button variant="primary" onClick={() => void create()} loading={creating}>
                  <Plus className="size-3.5" aria-hidden="true" />
                  New project
                </Button>
                <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
                  Restore backup
                </Button>
              </div>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Search className="size-4" aria-hidden="true" />}
            title="No matching projects"
            description={query ? `Nothing matches “${query}”.` : 'No projects to show.'}
            action={
              query ? (
                <Button variant="secondary" onClick={() => setQuery('')}>
                  Clear search
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <p className="mb-2 text-2xs text-[var(--text-tertiary)]" aria-live="polite">
              Showing {visible.length} of {projects.length} projects
            </p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  effectName={effectName(project.effect.id)}
                  onOpen={() => navigate({ name: 'editor', projectId: project.id })}
                  onRename={() => setRenameTarget(project)}
                  onDuplicate={() => void handleDuplicate(project)}
                  onDelete={() => setDeleteTarget(project)}
                  onExportBackup={() => {
                    downloadProjectBackup(project);
                    toast({
                      title: 'Backup exported',
                      description: `${slugifyProjectName(project.name)}.kefe.json`,
                      tone: 'success',
                    });
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>

      <RenameProjectDialog
        project={renameTarget}
        onOpenChange={(open) => !open && setRenameTarget(null)}
        onRename={async (name) => {
          if (!renameTarget) return;
          await repository.rename(renameTarget.id, name);
          await refresh();
          toast({ title: 'Project renamed', description: name, tone: 'success' });
        }}
      />
      <DeleteProjectDialog
        project={deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        onDelete={async (id) => {
          await repository.delete(id);
          await refresh();
        }}
      />
      <p className="mt-6 text-2xs text-[var(--text-tertiary)]">
        Backups contain lyrics, timing and styling — never media. Restoring one always creates a new project.
      </p>
    </div>
  );
}
