import * as React from 'react';
import {
  ArrowLeft,
  AudioLines,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Layers,
  Loader2,
  MoreHorizontal,
  Sparkles,
  TextQuote,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  IconButton,
  Select,
  Spinner,
  Tooltip,
  useToast,
} from '@/design/primitives';
import { navigate } from '@/app/router';
import { useMotionReduced } from '@/app/preferences';
import { useProjectRepository } from '@/app/services';
import { ASPECT_RATIOS, type AspectRatio } from '@/domain/project';
import { formatClock } from '@/lib/format';
import { downloadProjectBackup } from '@/features/projects/transfer';
import { useEditorProject } from './useEditorProject';
import { usePlayback } from './usePlayback';
import { EditorProvider, type EditorContextValue, type EditorStep } from './EditorContext';
import { PreviewStage } from './PreviewStage';
import { TransportBar } from './TransportBar';
import { Timeline } from './Timeline';
import { MediaStep } from './steps/MediaStep';
import { LyricsStep } from './steps/LyricsStep';
import { EffectsStep } from './steps/EffectsStep';
import { BackgroundStep } from './steps/BackgroundStep';
import { VisualiserStep } from './steps/VisualiserStep';
import { ExportStep } from './steps/ExportStep';
import { cn } from '@/lib/cn';

interface StepDefinition {
  id: EditorStep;
  label: string;
  short: string;
  description: string;
  icon: React.ReactNode;
}

const STEPS: StepDefinition[] = [
  {
    id: 'media',
    label: 'Media',
    short: 'Media',
    description: 'Import the audio or video that drives the composition.',
    icon: <Film className="size-4" aria-hidden="true" />,
  },
  {
    id: 'lyrics',
    label: 'Lyrics',
    short: 'Lyrics',
    description: 'Write the lines and set their timing.',
    icon: <TextQuote className="size-4" aria-hidden="true" />,
  },
  {
    id: 'effects',
    label: 'Effects & type',
    short: 'Effects',
    description: 'Choose a lyric treatment and refine its typography.',
    icon: <Sparkles className="size-4" aria-hidden="true" />,
  },
  {
    id: 'background',
    label: 'Background',
    short: 'Backdrop',
    description: 'Set the backdrop behind the type.',
    icon: <Layers className="size-4" aria-hidden="true" />,
  },
  {
    id: 'visualiser',
    label: 'Visualiser',
    short: 'Visuals',
    description: 'Add an audio-reactive layer.',
    icon: <AudioLines className="size-4" aria-hidden="true" />,
  },
  {
    id: 'export',
    label: 'Export',
    short: 'Export',
    description: 'Record the composition or export a still frame.',
    icon: <Upload className="size-4" aria-hidden="true" />,
  },
];

function SaveStatus({
  state,
  error,
  onRetry,
}: {
  state: 'idle' | 'saving' | 'saved' | 'error';
  error: string | null;
  onRetry: () => void;
}) {
  if (state === 'saving') {
    return (
      <span className="flex items-center gap-1.5 text-2xs text-[var(--text-tertiary)]" aria-live="polite">
        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        Saving…
      </span>
    );
  }
  if (state === 'error') {
    return (
      <span className="flex items-center gap-1.5 text-2xs text-[var(--danger)]" role="alert" title={error ?? undefined}>
        <TriangleAlert className="size-3" aria-hidden="true" />
        Save failed
        <button type="button" onClick={onRetry} className="underline underline-offset-2 hover:text-[var(--text-primary)]">
          Retry
        </button>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-2xs text-[var(--text-tertiary)]" aria-live="polite">
      <Check className="size-3" aria-hidden="true" />
      Saved locally
    </span>
  );
}

export function EditorPage({ projectId }: { projectId: string }) {
  const repository = useProjectRepository();
  const { toast } = useToast();
  const reduceMotion = useMotionReduced();
  const {
    project,
    status,
    error,
    saveState,
    saveError,
    clock,
    video,
    patch,
    rename,
    saveNow,
    importMedia,
    removeMedia,
    mediaBusy,
    mediaIssue,
    lyricsLookup,
    applyPendingLyrics,
    undoLyricsImport,
    retryLyricsLookup,
    dismissLyricsLookup,
  } = useEditorProject(projectId);

  const [step, setStep] = React.useState<EditorStep>('media');
  const [safeArea, setSafeArea] = React.useState(false);
  const [recordingResolution, setRecordingResolution] = React.useState<{ width: number; height: number } | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const playback = usePlayback(clock);

  React.useEffect(() => {
    if (project) document.title = `${project.name} — Kefe Studio`;
    return () => {
      document.title = 'Kefe Studio';
    };
  }, [project]);

  // Global editor shortcuts (ignored while typing or inside a dialog).
  React.useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (target?.closest('[role="dialog"]')) return;
      if (event.metaKey || event.ctrlKey) {
        if (event.key.toLowerCase() === 's') {
          event.preventDefault();
          void saveNow();
        }
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        playback.toggle();
      } else if (event.key === 'Home') {
        event.preventDefault();
        playback.restart();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        playback.seek(Math.max(0, playback.time - (event.shiftKey ? 5 : 1)));
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        playback.seek(Math.min(playback.duration, playback.time + (event.shiftKey ? 5 : 1)));
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [playback, saveNow]);

  if (status === 'loading') {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-[var(--text-tertiary)]">
          <Spinner label="Opening project" />
          Opening project…
        </div>
      </div>
    );
  }

  if (status === 'missing' || !project) {
    return (
      <div className="mx-auto flex h-full max-w-md items-center px-6">
        <EmptyState
          className="w-full"
          icon={<Film className="size-4" aria-hidden="true" />}
          title="Project not found"
          description="This project is not stored in this browser. It may have been deleted, or the link came from another device."
          action={
            <Button variant="primary" onClick={() => navigate({ name: 'projects' })}>
              Back to projects
            </Button>
          }
        />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="mx-auto flex h-full max-w-md items-center px-6">
        <EmptyState
          className="w-full"
          icon={<TriangleAlert className="size-4" aria-hidden="true" />}
          title="The project could not be opened"
          description={error ?? undefined}
          action={
            <div className="flex gap-2">
              <Button variant="primary" onClick={() => window.location.reload()}>
                Reload
              </Button>
              <Button variant="outline" onClick={() => navigate({ name: 'projects' })}>
                Projects
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const contextValue: EditorContextValue = {
    project,
    patch,
    seek: playback.seek,
    time: playback.time,
    playing: playback.playing,
    clock,
    video,
    reduceMotion,
    mediaBusy,
    mediaIssue,
    importMedia,
    removeMedia,
    canvasRef,
    step,
    setStep,
    recording: recordingResolution !== null,
    setRecordingResolution,
    repository,
    lyricsLookup,
    applyPendingLyrics,
    undoLyricsImport,
    retryLyricsLookup,
    dismissLyricsLookup,
  };

  const activeStepIndex = STEPS.findIndex((entry) => entry.id === step);
  const activeStep = STEPS[activeStepIndex] ?? STEPS[0]!;
  const previousStep = STEPS[Math.max(0, activeStepIndex - 1)]!;
  const nextStep = STEPS[Math.min(STEPS.length - 1, activeStepIndex + 1)]!;
  const showStepNavigation = step === 'effects' || step === 'visualiser';

  const duplicateProject = async () => {
    try {
      const copy = await repository.duplicate(project.id);
      toast({ title: 'Project duplicated', description: copy.name, tone: 'success' });
      navigate({ name: 'editor', projectId: copy.id });
    } catch (cause) {
      toast({
        title: 'Could not duplicate the project',
        description: cause instanceof Error ? cause.message : undefined,
        tone: 'danger',
      });
    }
  };

  return (
    <EditorProvider value={contextValue}>
      <div className="flex h-full min-h-0 min-w-0 max-w-full flex-col overflow-x-clip">
        <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5">
          <Tooltip label="Back to projects">
            <Button variant="ghost" size="icon-sm" onClick={() => navigate({ name: 'projects' })} aria-label="Back to projects">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Button>
          </Tooltip>
          <div className="flex min-w-0 items-center gap-2">
            <input
              value={project.name}
              onChange={(event) => rename(event.target.value)}
              aria-label="Project name"
              maxLength={120}
              className="min-w-0 max-w-[240px] truncate rounded-[var(--r-sm)] border border-transparent bg-transparent px-1.5 py-1 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-subtle)] focus:border-[var(--border-strong)] focus:bg-[var(--surface-2)] focus:outline-none"
            />
            <SaveStatus state={saveState} error={saveError} onRetry={() => void saveNow()} />
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <div className="hidden w-[92px] sm:block">
              <Select
                size="sm"
                aria-label="Aspect ratio"
                value={project.aspect}
                onValueChange={(value) => patch({ aspect: value as AspectRatio })}
                options={ASPECT_RATIOS.map((ratio) => ({ value: ratio, label: ratio }))}
                disabled={recordingResolution !== null}
              />
            </div>
            <Badge tone="outline" className="hidden md:inline-flex">
              {formatClock(playback.duration)} · {project.lyrics.lines.length} lines
            </Badge>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <IconButton label="Project menu" icon={<MoreHorizontal className="size-4" aria-hidden="true" />} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" aria-label="Project menu">
                <DropdownMenuLabel>Project</DropdownMenuLabel>
                <DropdownMenuItem
                  icon={<Download className="size-3.5" aria-hidden="true" />}
                  onSelect={() => {
                    void saveNow();
                    downloadProjectBackup(project);
                    toast({ title: 'Backup exported', description: 'Media is not included.', tone: 'info' });
                  }}
                >
                  Export backup
                </DropdownMenuItem>
                <DropdownMenuItem icon={<Copy className="size-3.5" aria-hidden="true" />} onSelect={() => void duplicateProject()}>
                  Duplicate project
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate({ name: 'projects' })}>
                  Open project list
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip overflow-y-auto lg:flex-row lg:overflow-hidden">
          <div className="flex shrink-0 flex-col lg:min-h-0 lg:flex-1 lg:shrink">
            <div className="flex h-[42dvh] min-h-[240px] flex-col lg:h-auto lg:min-h-0 lg:flex-1">
              <PreviewStage
                project={project}
                clock={clock}
                video={video}
                reduceMotion={reduceMotion}
                canvasRef={canvasRef}
                resolution={recordingResolution}
                safeArea={safeArea}
                onToggleSafeArea={() => setSafeArea((value) => !value)}
                exporting={recordingResolution !== null}
              />
            </div>
            {showStepNavigation ? (
              <div
                className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-2"
                aria-label="Step navigation"
              >
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setStep(previousStep.id)}
                  disabled={recordingResolution !== null || activeStepIndex <= 0}
                >
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                  Back
                  <span className="hidden sm:inline"> · {previousStep.short}</span>
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setStep(nextStep.id)}
                  disabled={recordingResolution !== null || activeStepIndex >= STEPS.length - 1}
                >
                  Next
                  <span className="hidden sm:inline"> · {nextStep.short}</span>
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            ) : null}
            <TransportBar playback={playback} disabled={recordingResolution !== null} />
            <Timeline
              duration={playback.duration}
              time={playback.time}
              peaks={clock.peaks}
              lines={project.lyrics.lines}
              offsetMs={project.lyrics.offsetMs}
              onSeek={playback.seek}
              disabled={recordingResolution !== null}
            />
          </div>

          <aside
            aria-label="Composition inspector"
            className="flex w-full min-w-0 shrink-0 flex-col border-t border-[var(--border-subtle)] bg-[var(--surface-1)] lg:min-h-0 lg:w-[var(--inspector-w)] lg:border-t-0 lg:border-l"
          >
            <nav aria-label="Editor steps" className="grid grid-cols-3 gap-1 border-b border-[var(--border-subtle)] p-2">
              {STEPS.map((entry) => {
                const active = step === entry.id;
                const disabled = recordingResolution !== null && entry.id !== 'export';
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setStep(entry.id)}
                    disabled={disabled}
                    aria-current={active ? 'step' : undefined}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-[var(--r-sm)] border px-1 py-1.5 text-2xs transition-colors duration-[var(--duration-fast)]',
                      active
                        ? 'border-[var(--border-strong)] bg-[var(--surface-3)] text-[var(--text-primary)]'
                        : 'border-transparent text-[var(--text-tertiary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-secondary)]',
                      disabled && 'cursor-not-allowed opacity-40',
                    )}
                  >
                    {entry.icon}
                    <span className="truncate">{entry.short}</span>
                  </button>
                );
              })}
            </nav>
            <div className="min-h-0 flex-1 lg:overflow-y-auto">
              <div className="border-b border-[var(--border-subtle)] px-3.5 py-3">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">{activeStep.label}</h2>
                <p className="mt-0.5 text-2xs leading-relaxed text-[var(--text-tertiary)]">{activeStep.description}</p>
              </div>
              <div className="min-w-0 max-w-full p-3.5 pb-6">
                {step === 'media' ? <MediaStep /> : null}
                {step === 'lyrics' ? <LyricsStep /> : null}
                {step === 'effects' ? <EffectsStep /> : null}
                {step === 'background' ? <BackgroundStep /> : null}
                {step === 'visualiser' ? <VisualiserStep /> : null}
                {step === 'export' ? <ExportStep /> : null}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </EditorProvider>
  );
}
