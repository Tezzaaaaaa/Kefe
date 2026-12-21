import { Loader2, Music2, RotateCw, Undo2, X } from 'lucide-react';
import { Button } from '@/design/primitives';
import { useEditor } from './EditorContext';

function matchLine(artist: string | undefined, title: string | undefined): string {
  if (artist && title) return `${artist} — ${title}`;
  return title ?? artist ?? 'this track';
}

/**
 * Honest status for the automatic LRCLIB lookup: it says which recording was
 * matched and whether lines came from metadata, never implying transcription.
 */
export function LyricsLookupNotice({ compact = false }: { compact?: boolean }) {
  const { lyricsLookup, applyPendingLyrics, undoLyricsImport, retryLyricsLookup, dismissLyricsLookup } =
    useEditor();
  const { phase, match, lineCount, message, canApply, canUndo } = lyricsLookup;
  const query = lyricsLookup.query;
  if (phase === 'idle' && !canUndo) return null;

  const title =
    phase === 'searching'
      ? 'Searching LRCLIB for synced lyrics…'
      : phase === 'found'
        ? 'Synced lyrics found'
        : phase === 'applied'
          ? 'Synced lyrics imported'
          : phase === 'error'
            ? 'Lyrics lookup failed'
            : phase === 'unsynced'
              ? 'No timed lyrics available'
              : 'No synced lyrics found';
  const description =
    phase === 'applied' || phase === 'found'
      ? `${matchLine(match?.artist, match?.title)} · ${lineCount ?? 0} lines${
          query?.source === 'filename' ? ' · matched from the filename' : ''
        }`
      : phase === 'searching'
        ? `${matchLine(query?.artist, query?.title)}${
            query?.source === 'filename' ? ' · matched from the filename' : ''
          }`
        : message ??
          (query ? `Nothing matched ${matchLine(query.artist, query.title)} on LRCLIB.` : 'Nothing matched on LRCLIB.');

  return (
    <div
      className="rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2.5"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[var(--surface-3)] text-[var(--text-secondary)]">
          {phase === 'searching' ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Music2 className="size-3.5" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-[var(--text-primary)]">{title}</p>
          <p className="mt-0.5 text-2xs leading-relaxed text-[var(--text-tertiary)]">{description}</p>
          {!compact ? (
            <p className="mt-1 text-2xs leading-relaxed text-[var(--text-tertiary)]">
              LRCLIB matches a recording by title/artist; it does not listen to the audio or transcribe it.
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {phase === 'found' && canApply ? (
              <Button size="sm" variant="primary" onClick={() => void applyPendingLyrics()}>
                Use these lyrics
              </Button>
            ) : null}
            {phase === 'applied' && canUndo ? (
              <Button size="sm" variant="secondary" onClick={() => void undoLyricsImport()}>
                <Undo2 className="size-3.5" aria-hidden="true" />
                Undo import
              </Button>
            ) : null}
            {phase === 'none' || phase === 'unsynced' || phase === 'error' ? (
              <Button size="sm" variant="secondary" onClick={() => void retryLyricsLookup()}>
                <RotateCw className="size-3.5" aria-hidden="true" />
                Try again
              </Button>
            ) : null}
            {phase !== 'searching' ? (
              <Button size="sm" variant="ghost" onClick={dismissLyricsLookup} aria-label="Dismiss lyrics lookup status">
                <X className="size-3.5" aria-hidden="true" />
                Dismiss
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
