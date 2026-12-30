import * as React from 'react';
import {
  ArrowRight,
  AudioLines,
  Clapperboard,
  Film,
  FolderPlus,
  Plus,
  RefreshCw,
  Sparkles,
  Type,
} from 'lucide-react';
import { Badge, Button, Card, EmptyState, Skeleton, useToast } from '@/design/primitives';
import { navigate } from '@/app/router';
import { KefeAnimatedLogo } from '@/app/shell/KefeAnimatedLogo';
import { formatClock, pluralize } from '@/lib/format';
import { useProjects } from './useProjects';
import { useNewProject } from './useNewProject';
import { ProjectCard } from './ProjectCard';
import { DeleteProjectDialog, RenameProjectDialog } from './ProjectDialogs';
import { downloadProjectBackup } from './transfer';
import { listLyricEffects } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import type { ProjectDocument } from '@/domain/project';

export function DashboardPage() {
  ensureRenderersRegistered();
  const { projects, status, error, refresh, repository } = useProjects();
  const { create, creating } = useNewProject();
  const { toast } = useToast();
  const [renameTarget, setRenameTarget] = React.useState<ProjectDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ProjectDocument | null>(null);

  const effects = listLyricEffects();
  const effectName = (id: string) => effects.find((effect) => effect.id === id)?.name ?? 'Treatment';

  const totalRuntime = projects.reduce((sum, project) => sum + (project.media?.durationSeconds ?? 0), 0);
  const totalLines = projects.reduce((sum, project) => sum + project.lyrics.lines.length, 0);
  const withMedia = projects.filter((project) => project.media !== null).length;
  const recent = projects.slice(0, 6);

  const duplicate = async (project: ProjectDocument) => {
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

  const backup = (project: ProjectDocument) => {
    downloadProjectBackup(project);
    toast({ title: 'Backup exported', description: 'Media is not included in project backups.', tone: 'info' });
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-[var(--page-max)] overflow-x-clip px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-9">
      <header className="flex flex-col items-center gap-3 border-b border-[var(--border-subtle)] pb-7 text-center">
        <KefeAnimatedLogo className="h-16 sm:h-20" />
        <div className="flex flex-col items-center">
          <p className="eyebrow">Local workspace</p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-[-0.02em] text-[var(--text-primary)] sm:text-[2rem]">
            Studio
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Compose a lyric video from your audio, typography, backgrounds and audio-reactive visuals. Everything
            is stored in this browser.
          </p>
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          <Button variant="outline" onClick={() => navigate({ name: 'projects' })}>
            All projects
          </Button>
          <Button variant="primary" onClick={() => void create()} loading={creating} loadingLabel="Creating…">
            <Plus className="size-3.5" aria-hidden="true" />
            New project
          </Button>
        </div>
      </header>

      {error ? (
        <div
          role="alert"
          className="mt-6 flex flex-wrap items-center gap-3 rounded-[var(--r-md)] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3.5 py-3"
        >
          <p className="min-w-0 flex-1 text-sm text-[var(--text-primary)]">{error}</p>
          <Button variant="secondary" size="sm" onClick={() => void refresh()}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      <section aria-labelledby="workspace-stats" className="mt-6">
        <h2 id="workspace-stats" className="sr-only">
          Workspace summary
        </h2>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Projects', value: status === 'loading' ? null : String(projects.length), hint: 'Saved locally' },
            { label: 'With media', value: status === 'loading' ? null : String(withMedia), hint: 'Audio or video' },
            {
              label: 'Total runtime',
              value: status === 'loading' ? null : formatClock(totalRuntime),
              hint: 'Across all projects',
            },
            { label: 'Lyric lines', value: status === 'loading' ? null : String(totalLines), hint: 'Timed lines' },
          ].map((stat) => (
            <Card key={stat.label} className="p-3.5">
              <dt className="text-2xs font-medium tracking-[var(--tracking-caps)] uppercase text-[var(--text-tertiary)]">
                {stat.label}
              </dt>
              <dd className="mt-2">
                {stat.value === null ? (
                  <Skeleton className="h-6 w-12" />
                ) : (
                  <span className="numeric text-xl font-semibold text-[var(--text-primary)]">{stat.value}</span>
                )}
                <span className="mt-0.5 block text-2xs text-[var(--text-tertiary)]">{stat.hint}</span>
              </dd>
            </Card>
          ))}
        </dl>
      </section>

      <section aria-labelledby="recent-projects" className="mt-8">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2 id="recent-projects" className="text-base font-semibold text-[var(--text-primary)]">
              Recent projects
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
              {status === 'loading'
                ? 'Loading saved work…'
                : projects.length > 0
                  ? `${pluralize(projects.length, 'project')} saved in this browser`
                  : 'Nothing saved yet'}
            </p>
          </div>
          {projects.length > 6 ? (
            <Button variant="ghost" size="sm" onClick={() => navigate({ name: 'projects' })}>
              View all
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          ) : null}
        </div>

        <div className="mt-3">
          {status === 'loading' ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((index) => (
                <Skeleton key={index} className="aspect-[16/11] w-full" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <EmptyState
              icon={<FolderPlus className="size-4" aria-hidden="true" />}
              title="Start your first composition"
              description="Create a project, import a track and add timed lyrics. A project can be as simple as one line of type over a moving background."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="primary" onClick={() => void create()} loading={creating}>
                    <Plus className="size-3.5" aria-hidden="true" />
                    New project
                  </Button>
                  <Button variant="outline" onClick={() => navigate({ name: 'footage' })}>
                    Browse footage
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {recent.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  effectName={effectName(project.effect.id)}
                  onOpen={() => navigate({ name: 'editor', projectId: project.id })}
                  onRename={() => setRenameTarget(project)}
                  onDuplicate={() => void duplicate(project)}
                  onDelete={() => setDeleteTarget(project)}
                  onExportBackup={() => backup(project)}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="explore" className="mt-8">
        <div className="flex items-baseline justify-between">
          <h2 id="explore" className="text-base font-semibold text-[var(--text-primary)]">
            Explore the studio
          </h2>
          <Badge tone="outline">{effects.length} treatments</Badge>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              title: 'Footage library',
              description: 'Curated external collections and procedural ambience.',
              icon: <Film className="size-4" aria-hidden="true" />,
              route: { name: 'footage' } as const,
            },
            {
              title: 'Lyric treatments',
              description: 'Apple, Dots, Chains, Film Grain, Type Pair and Clean Minimal.',
              icon: <Type className="size-4" aria-hidden="true" />,
              route: { name: 'effects' } as const,
            },
            {
              title: 'Visualisers',
              description: 'Six audio-reactive scenes driven by a real analyser.',
              icon: <AudioLines className="size-4" aria-hidden="true" />,
              route: { name: 'visualisers' } as const,
            },
            {
              title: 'Make a test project',
              description: 'Scratch space for type and motion. Nothing is published.',
              icon: <Sparkles className="size-4" aria-hidden="true" />,
              route: null,
            },
          ].map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => (item.route ? navigate(item.route) : void create('Untitled test'))}
              className="group flex flex-col items-start gap-2 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]"
            >
              <span className="flex size-8 items-center justify-center rounded-[var(--r-md)] bg-[var(--surface-3)] text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
                {item.icon}
              </span>
              <span className="text-sm font-medium text-[var(--text-primary)]">{item.title}</span>
              <span className="text-xs leading-relaxed text-[var(--text-tertiary)]">{item.description}</span>
              <span className="mt-auto flex items-center gap-1 pt-1 text-2xs text-[var(--text-tertiary)] transition-colors group-hover:text-[var(--text-secondary)]">
                <Clapperboard className="size-3" aria-hidden="true" />
                Open
                <ArrowRight className="size-3" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </section>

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
    </div>
  );
}
