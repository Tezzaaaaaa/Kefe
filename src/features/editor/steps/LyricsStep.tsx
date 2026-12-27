import * as React from 'react';
import {
  ClipboardCopy,
  Download,
  Music2,
  FileUp,
  Info,
  ListOrdered,
  Minus,
  Plus,
  Trash2,
  Type,
} from 'lucide-react';
import {
  Badge,
  Button,
  Divider,
  EmptyState,
  Input,
  SectionLabel,
  Slider,
  Textarea,
  useToast,
} from '@/design/primitives';
import type { LyricLine } from '@/domain/project';
import { cn } from '@/lib/cn';
import { downloadTextFile, createFileName } from '@/lib/download';
import {
  distributeTimings,
  formatTimestamp,
  lyricsFromText,
  parseLrc,
  parseTimestamp,
  reconcileLyrics,
  serialiseLrc,
  serialiseSrt,
  shiftLyrics,
} from '@/features/lyrics/lrc';
import { useEditor } from '../EditorContext';
import { LyricsLookupNotice } from '../LyricsLookupNotice';

interface TimeFieldProps {
  value: number;
  onCommit: (ms: number) => void;
  label: string;
}

function TimeField({ value, onCommit, label }: TimeFieldProps) {
  const [draft, setDraft] = React.useState(() => formatTimestamp(value));
  const [invalid, setInvalid] = React.useState(false);

  React.useEffect(() => {
    setDraft(formatTimestamp(value));
    setInvalid(false);
  }, [value]);

  const commit = () => {
    const parsed = parseTimestamp(draft);
    if (parsed === null) {
      setInvalid(true);
      setDraft(formatTimestamp(value));
      return;
    }
    setInvalid(false);
    onCommit(parsed);
  };

  return (
    <Input
      aria-label={label}
      aria-invalid={invalid || undefined}
      title={invalid ? 'Use m:ss.mmm or seconds' : 'Start time'}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        }
      }}
      onClick={(event) => event.stopPropagation()}
      className={cn('numeric h-[26px] w-[92px] shrink-0 px-1.5 text-xs', invalid && 'border-[var(--danger)]')}
      spellCheck={false}
    />
  );
}

export function LyricsStep() {
  const editor = useEditor();
  const { project, patch, clock, seek, retryLyricsLookup } = editor;
  const { toast } = useToast();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const lines = project.lyrics.lines;
  const [draft, setDraft] = React.useState(() => lines.map((line) => line.text).join('\n'));

  React.useEffect(() => {
    setDraft(lines.map((line) => line.text).join('\n'));
    // Reset only when the project changes; applying edits keeps the draft as-is.
  }, [project.id]);

  const draftTexts = lyricsFromText(draft);
  const appliedTexts = lines.map((line) => line.text);
  const dirty = draftTexts.join('\n') !== appliedTexts.join('\n');

  const applyDraft = () => {
    if (draftTexts.length === 0) {
      patch({ lyrics: { ...project.lyrics, lines: [] } });
      toast({ title: 'Lyrics cleared', tone: 'info' });
      return;
    }
    const duration = clock.duration;
    const next =
      lines.length === 0
        ? distributeTimings(draftTexts, duration)
        : reconcileLyrics(draftTexts, lines, duration);
    patch({ lyrics: { ...project.lyrics, lines: next } });
    toast({
      title: 'Lyrics applied',
      description: `${next.length} lines · timing preserved where text matched`,
      tone: 'success',
    });
  };

  const updateLines = (next: LyricLine[]) => {
    patch({ lyrics: { ...project.lyrics, lines: next } });
  };

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseLrc(text);
      if (parsed.lines.length > 0) {
        setDraft(parsed.lines.map((line) => line.text).join('\n'));
        patch({
          lyrics: {
            lines: parsed.lines,
            offsetMs: parsed.offsetMs,
          },
        });
        toast({
          title: 'Timed lyrics imported',
          description: `${parsed.lines.length} lines from ${file.name}`,
          tone: 'success',
        });
        return;
      }
      const plainTexts = parsed.plain.length > 0 ? parsed.plain : lyricsFromText(text);
      if (plainTexts.length === 0) {
        toast({ title: 'Nothing to import', description: 'That file contains no lyric lines.', tone: 'warning' });
        return;
      }
      const distributed = distributeTimings(plainTexts, clock.duration);
      updateLines(distributed);
      setDraft(plainTexts.join('\n'));
      toast({
        title: 'Lyrics imported',
        description: 'Plain text imported and timed evenly. Adjust individual lines below.',
        tone: 'success',
      });
    } catch (error) {
      toast({
        title: 'Import failed',
        description: error instanceof Error ? error.message : 'The file could not be read.',
        tone: 'danger',
      });
    }
  };

  const copySrt = async () => {
    try {
      await navigator.clipboard.writeText(serialiseSrt(lines));
      toast({ title: 'SRT copied', description: 'Cues copied to the clipboard.', tone: 'success' });
    } catch {
      toast({
        title: 'Clipboard unavailable',
        description: 'This browser blocked clipboard access. Export an LRC file instead.',
        tone: 'danger',
      });
    }
  };

  return (
    <div className="grid gap-5">
      <LyricsLookupNotice />
      <section className="grid gap-2.5">
        <SectionLabel
          aside={
            <Badge tone={dirty ? 'warning' : 'outline'}>
              {dirty ? 'Unsaved edits' : `${lines.length} lines`}
            </Badge>
          }
        >
          Lyric text
        </SectionLabel>
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={9}
          spellCheck
          placeholder={'One line per phrase\nEach line becomes a timed lyric'}
          aria-label="Lyric text, one line per phrase"
          className="min-h-40"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="primary" onClick={applyDraft} disabled={!dirty}>
            Apply lyrics
          </Button>
          <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
            <FileUp className="size-3.5" aria-hidden="true" />
            Import LRC / TXT
          </Button>
          {project.media ? (
            <Button size="sm" variant="secondary" onClick={() => void retryLyricsLookup()}>
              <Music2 className="size-3.5" aria-hidden="true" />
              Find synced lyrics
            </Button>
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept=".lrc,.txt,text/plain,application/octet-stream"
            className="sr-only"
            aria-label="Import lyrics from a file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void handleImport(file);
            }}
          />
        </div>
        <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
          Applying keeps the timing of unchanged lines. New lines are placed between their neighbours. Clearing
          all text removes the lyrics.
        </p>
      </section>

      {lines.length > 0 ? (
        <>
          <Divider />
          <section className="grid gap-2.5">
            <SectionLabel aside={<span className="numeric text-2xs text-[var(--text-tertiary)]">{formatTimestamp(lines[lines.length - 1]?.startMs ?? 0)}</span>}>
              Timing
            </SectionLabel>
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  updateLines(distributeTimings(appliedTexts, clock.duration, { existing: lines }));
                  toast({ title: 'Timing distributed evenly', tone: 'success' });
                }}
              >
                <ListOrdered className="size-3.5" aria-hidden="true" />
                Distribute
              </Button>
              <Button
                size="sm"
                variant="secondary"
                aria-label="Shift all lines 100 milliseconds earlier"
                onClick={() => updateLines(shiftLyrics(lines, -100))}
              >
                <Minus className="size-3" aria-hidden="true" />
                0.1s
              </Button>
              <Button
                size="sm"
                variant="secondary"
                aria-label="Shift all lines 100 milliseconds later"
                onClick={() => updateLines(shiftLyrics(lines, 100))}
              >
                <Plus className="size-3" aria-hidden="true" />
                0.1s
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Download LRC"
                onClick={() => {
                  downloadTextFile(
                    createFileName(project.name, 'lrc'),
                    serialiseLrc(lines, { offsetMs: project.lyrics.offsetMs, title: project.name }),
                  );
                  toast({ title: 'LRC downloaded', tone: 'success' });
                }}
              >
                <Download className="size-3.5" aria-hidden="true" />
                LRC
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void copySrt()}>
                <ClipboardCopy className="size-3.5" aria-hidden="true" />
                SRT
              </Button>
            </div>

            <Slider
              label="Global offset"
              tone="base"
              value={project.lyrics.offsetMs}
              min={-3000}
              max={3000}
              step={10}
              format={(value) => `${value > 0 ? '+' : ''}${(value / 1000).toFixed(2)}s`}
              onValueChange={(value) =>
                patch({ lyrics: { ...project.lyrics, offsetMs: value } })
              }
              hint="Shifts every lyric without changing saved line times."
            />

            <ul className="grid gap-1">
              {lines.map((line, index) => (
                <li key={line.id}>
                  <div
                    className={cn(
                      'group flex items-center gap-1.5 rounded-[var(--r-sm)] border border-transparent px-1 py-1',
                      'hover:border-[var(--border-subtle)] hover:bg-[var(--surface-2)]',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => seek(line.startMs / 1000 + project.lyrics.offsetMs / 1000)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      aria-label={`Seek to line ${index + 1}: ${line.text}`}
                    >
                      <span className="numeric w-4 shrink-0 text-2xs text-[var(--text-tertiary)]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate text-xs text-[var(--text-secondary)]">{line.text}</span>
                    </button>
                    <TimeField
                      label={`Start time for line ${index + 1}`}
                      value={line.startMs}
                      onCommit={(ms) =>
                        updateLines(lines.map((entry) => (entry.id === line.id ? { ...entry, startMs: ms } : entry)))
                      }
                    />
                    <button
                      type="button"
                      aria-label={`Delete line ${index + 1}`}
                      onClick={() => {
                        const next = lines.filter((entry) => entry.id !== line.id);
                        updateLines(next);
                        setDraft(next.map((entry) => entry.text).join('\n'));
                      }}
                      className="flex size-6 shrink-0 items-center justify-center rounded-[var(--r-xs)] text-[var(--text-tertiary)] opacity-0 transition-opacity hover:bg-[var(--surface-3)] hover:text-[var(--danger)] focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <p className="flex items-start gap-1.5 text-2xs text-[var(--text-tertiary)]">
              <Info className="mt-px size-3 shrink-0" aria-hidden="true" />
              Click a line to move the playhead. LRCLIB provides line timing; enhanced LRC files can include
              per-word timestamps for Apple-style highlighting. Audio transcription is not included.
            </p>
          </section>
        </>
      ) : (
        <>
          <Divider />
          <EmptyState
            compact
            icon={<Type className="size-4" aria-hidden="true" />}
            title="No lyrics yet"
            description="Paste lyrics above and apply them, or import an LRC file with existing timing."
          />
        </>
      )}
    </div>
  );
}
