import * as React from 'react';
import {
  Clock,
  FileAudio,
  FileVideo,
  HardDrive,
  Info,
  RefreshCw,
  Trash2,
  UploadCloud,
  Waves,
} from 'lucide-react';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Divider,
  EmptyState,
  Field,
  Input,
  Select,
  SectionLabel,
  Slider,
  Switch,
  useToast,
} from '@/design/primitives';
import { formatBytes, formatClock } from '@/lib/format';
import { MEDIA_ACCEPT } from '@/features/media/validation';
import { useEditor } from '../EditorContext';
import { LyricsLookupNotice } from '../LyricsLookupNotice';
import { cn } from '@/lib/cn';
import { SONG_INTRO_STYLES } from '@/engine/songIntro';

export function MediaStep() {
  const editor = useEditor();
  const { project, importMedia, removeMedia, mediaBusy, mediaIssue } = editor;
  const { toast } = useToast();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = React.useState(false);
  const [confirmRemove, setConfirmRemove] = React.useState(false);

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    if (files.length > 1) {
      toast({
        title: 'One file at a time',
        description: 'A composition uses a single audio or video source.',
        tone: 'warning',
      });
    }
    const file = files[0];
    if (!file) return;
    const result = await importMedia(file);
    if (result.ok) {
      toast({ title: 'Media imported', description: file.name, tone: 'success' });
    } else {
      toast({ title: 'Import failed', description: result.message, tone: 'danger', duration: 0 });
    }
  };

  const media = project.media;

  return (
    <div className="grid gap-5">
      <section className="grid gap-3">
        <SectionLabel aside={<Badge tone="outline">1 source</Badge>}>Composition media</SectionLabel>

        <input
          ref={inputRef}
          type="file"
          accept={MEDIA_ACCEPT}
          className="sr-only"
          aria-label="Choose an audio or video file"
          onChange={(event) => {
            // Snapshot before clearing: in Chrome and Safari the FileList is
            // live, so resetting `value` empties it and the import would see
            // zero files. The File objects themselves survive the reset.
            const files = event.target.files ? Array.from(event.target.files) : null;
            event.target.value = '';
            void handleFiles(files);
          }}
        />

        {media ? <LyricsLookupNotice compact /> : null}

        {media ? (
          <div className="rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--surface-2)]">
            <div className="flex items-start gap-2.5 p-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--r-md)] bg-[var(--surface-3)] text-[var(--text-secondary)]">
                {media.kind === 'audio' ? (
                  <FileAudio className="size-4" aria-hidden="true" />
                ) : (
                  <FileVideo className="size-4" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[var(--text-primary)]" title={media.name}>
                  {media.name}
                </p>
                <p className="mt-0.5 text-2xs text-[var(--text-tertiary)]">
                  {media.kind === 'audio' ? 'Audio' : 'Video'} · {formatClock(media.durationSeconds)} ·{' '}
                  {formatBytes(media.sizeBytes)}
                </p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-[var(--border-subtle)] px-3 py-2.5 text-2xs">
              <div>
                <dt className="text-[var(--text-tertiary)]">Format</dt>
                <dd className="mt-0.5 truncate text-[var(--text-secondary)]">{media.mimeType || 'Unknown'}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-tertiary)]">Imported</dt>
                <dd className="mt-0.5 text-[var(--text-secondary)]">
                  {new Date(media.importedAt).toLocaleDateString()}
                </dd>
              </div>
              {media.kind === 'audio' ? (
                <>
                  <div>
                    <dt className="text-[var(--text-tertiary)]">Sample rate</dt>
                    <dd className="numeric mt-0.5 text-[var(--text-secondary)]">
                      {media.sampleRate ? `${(media.sampleRate / 1000).toFixed(1)} kHz` : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-tertiary)]">Channels</dt>
                    <dd className="numeric mt-0.5 text-[var(--text-secondary)]">
                      {media.channels === 1 ? 'Mono' : media.channels === 2 ? 'Stereo' : media.channels ?? '—'}
                    </dd>
                  </div>
                </>
              ) : (
                <div className="col-span-2 flex items-start gap-1.5 text-[var(--text-tertiary)]">
                  <Info className="mt-px size-3 shrink-0" aria-hidden="true" />
                  <span>
                    This video is drawn as a background. Its audio track is not used for the composition or the
                    visualiser.
                  </span>
                </div>
              )}
            </dl>
            <div className="flex items-center gap-1.5 border-t border-[var(--border-subtle)] px-2.5 py-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => inputRef.current?.click()}
                disabled={mediaBusy}
                loading={mediaBusy}
                loadingLabel="Importing…"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Replace
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(true)} disabled={mediaBusy}>
                <Trash2 className="size-3.5" aria-hidden="true" />
                Remove
              </Button>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragActive(false);
              void handleFiles(event.dataTransfer.files);
            }}
            className={cn(
              'rounded-[var(--r-md)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-2)] p-3 transition-colors',
              dragActive && 'border-[var(--text-secondary)] bg-[var(--surface-3)]',
            )}
          >
            <EmptyState
              compact
              icon={<UploadCloud className="size-4" aria-hidden="true" />}
              title="Drop an audio or video file"
              description="MP3, WAV, M4A, AAC, FLAC, OGG, OPUS · MP4, WebM, MOV. Files stay in this browser."
              action={
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => inputRef.current?.click()}
                  loading={mediaBusy}
                  loadingLabel="Importing…"
                >
                  Choose file
                </Button>
              }
              className="border-0 bg-transparent px-2 py-3"
            />
            <p className="mt-1 text-center text-2xs text-[var(--text-tertiary)]">
              Importing replaces the current source. Maximum 250 MB.
            </p>
          </div>
        )}

        {mediaIssue ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--r-sm)] border border-[var(--warning)]/30 bg-[var(--warning-soft)] px-2.5 py-2"
          >
            <Info className="mt-0.5 size-3.5 shrink-0 text-[var(--warning)]" aria-hidden="true" />
            <p className="text-2xs leading-relaxed text-[var(--text-secondary)]">{mediaIssue.message}</p>
          </div>
        ) : null}
      </section>

      <Divider />

      <section className="grid gap-3">
        <SectionLabel aside={<Badge tone="outline">Opening card</Badge>}>Song title intro</SectionLabel>
        <Switch
          label="Show opening title card"
          description="Plays before the lyric treatment and is included in the exported video."
          checked={project.intro.enabled}
          onCheckedChange={(enabled) => editor.patch({ intro: { ...project.intro, enabled } })}
        />
        <div className="grid grid-cols-2 gap-2">
          <Field label="Song title" htmlFor="project-intro-title">
            <Input id="project-intro-title" value={project.intro.title} maxLength={100} placeholder="Song title" onChange={(event) => editor.patch({ intro: { ...project.intro, title: event.target.value } })} />
          </Field>
          <Field label="Artist" htmlFor="project-intro-artist">
            <Input id="project-intro-artist" value={project.intro.artist} maxLength={100} placeholder="Artist name" onChange={(event) => editor.patch({ intro: { ...project.intro, artist: event.target.value } })} />
          </Field>
        </div>
        <Field label="Title-card style" htmlFor="project-intro-style">
          <Select id="project-intro-style" value={project.intro.styleId} onValueChange={(styleId) => editor.patch({ intro: { ...project.intro, styleId } })} options={SONG_INTRO_STYLES.map((style) => ({ value: style.id, label: style.name }))} />
        </Field>
        <Slider
          label="Opening duration"
          value={project.intro.durationSeconds}
          min={2}
          max={8}
          step={0.5}
          format={(value) => value.toFixed(1) + ' seconds'}
          onValueChange={(durationSeconds) => editor.patch({ intro: { ...project.intro, durationSeconds } })}
        />
      </section>

      <Divider />

      <section className="grid gap-2.5">
        <SectionLabel>Composition length</SectionLabel>
        <dl className="grid grid-cols-2 gap-2">
          <div className="rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2">
            <dt className="flex items-center gap-1 text-2xs text-[var(--text-tertiary)]">
              <Clock className="size-3" aria-hidden="true" /> Timeline
            </dt>
            <dd className="numeric mt-0.5 text-sm text-[var(--text-primary)]">
              {formatClock(editor.clock.duration)}
            </dd>
          </div>
          <div className="rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2">
            <dt className="flex items-center gap-1 text-2xs text-[var(--text-tertiary)]">
              <Waves className="size-3" aria-hidden="true" /> Source
            </dt>
            <dd className="mt-0.5 text-sm text-[var(--text-primary)]">
              {media ? (media.kind === 'audio' ? 'Audio' : 'Video') : 'Silent'}
            </dd>
          </div>
        </dl>
        {!media ? (
          <p className="flex items-start gap-1.5 text-2xs leading-relaxed text-[var(--text-tertiary)]">
            <Info className="mt-px size-3 shrink-0" aria-hidden="true" />
            Without media the timeline runs silently, using a length derived from your lyric timing. Visualisers
            animate in an idle state.
          </p>
        ) : null}
        <p className="flex items-start gap-1.5 text-2xs leading-relaxed text-[var(--text-tertiary)]">
          <HardDrive className="mt-px size-3 shrink-0" aria-hidden="true" />
          Media is stored in this browser only — Kefe Studio has no upload service. Export a project backup to
          keep the text and styling; re-import media separately.
        </p>
      </section>

      <Dialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Remove the media file?</DialogTitle>
            <DialogDescription>
              The composition will continue on a silent timeline. Lyrics and styling are kept. The stored file is
              deleted from this browser.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmRemove(false)}>
              Keep media
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                setConfirmRemove(false);
                try {
                  await removeMedia();
                  toast({ title: 'Media removed', tone: 'success' });
                } catch (error) {
                  toast({
                    title: 'Could not remove the media',
                    description: error instanceof Error ? error.message : undefined,
                    tone: 'danger',
                  });
                }
              }}
            >
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
