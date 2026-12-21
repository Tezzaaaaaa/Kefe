/**
 * Editor document state, media lifecycle and autosave.
 *
 * All persistence and audio/video wiring lives here so the UI components stay
 * declarative. The hook owns exactly one clock at a time and disposes it when
 * the media changes or the editor closes.
 */
import * as React from 'react';
import type { MediaReference, ProjectDocument, ProjectPatch } from '@/domain/project';
import { lookupLyrics, type LyricsLookup, type TrackMatch, type TrackQuery } from '@/features/lyrics/lrclib';
import { useProjectRepository } from '@/app/services';
import { AudioFileClock, TimerClock, type CompositionClock } from '@/engine/audio';
import { validateMediaFile, probeVideo } from '@/features/media/validation';
import { autoLyricsEnabled } from '@/app/preferences';
import type { StoredAsset } from '@/data/projectRepository';

/** Test-only opt-in so the suite never contacts the real LRCLIB endpoint. */
function lyricsFetchOptIn(): boolean {
  return (globalThis as { __kefeLyricsFetch?: boolean }).__kefeLyricsFetch === true;
}

export type EditorStatus = 'loading' | 'ready' | 'missing' | 'error';
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface MediaIssue {
  message: string;
  at: number;
}

export type LyricsLookupPhase = 'searching' | 'found' | 'applied' | 'none' | 'unsynced' | 'error' | 'idle';

export interface LyricsLookupState {
  phase: LyricsLookupPhase;
  query?: TrackQuery;
  match?: TrackMatch;
  lineCount?: number;
  message?: string;
  canApply: boolean;
  canUndo: boolean;
}

function placeholderDuration(project: ProjectDocument | null): number {
  if (!project) return 30;
  const lastStart = project.lyrics.lines.reduce((max, line) => Math.max(max, line.startMs), 0);
  return Math.max(20, Math.ceil(lastStart / 1000) + 8);
}

export function useEditorProject(projectId: string) {
  const repository = useProjectRepository();
  const [project, setProject] = React.useState<ProjectDocument | null>(null);
  const [status, setStatus] = React.useState<EditorStatus>('loading');
  const [error, setError] = React.useState<string | null>(null);
  const [saveState, setSaveState] = React.useState<SaveState>('idle');
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [clock, setClock] = React.useState<CompositionClock>(() => new TimerClock(30));
  const [video, setVideo] = React.useState<HTMLVideoElement | null>(null);
  const [mediaIssue, setMediaIssue] = React.useState<MediaIssue | null>(null);
  const [mediaBusy, setMediaBusy] = React.useState(false);
  const [lyricsLookup, setLyricsLookup] = React.useState<LyricsLookupState>({
    phase: 'idle',
    canApply: false,
    canUndo: false,
  });

  const clockRef = React.useRef<CompositionClock>(clock);
  const videoUrlRef = React.useRef<string | null>(null);
  const skipFirstSave = React.useRef(true);
  const latestDoc = React.useRef<ProjectDocument | null>(null);
  const saveTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = React.useRef(false);
  const queuedSave = React.useRef<ProjectDocument | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const generationRef = React.useRef(0);
  const pendingLyrics = React.useRef<Extract<LyricsLookup, { status: 'found' }> | null>(null);
  const lyricsUndo = React.useRef<ProjectDocument['lyrics'] | null>(null);
  const lyricsLookupRun = React.useRef(0);

  latestDoc.current = project;

  const replaceClock = React.useCallback((next: CompositionClock) => {
    const previous = clockRef.current;
    clockRef.current = next;
    setClock(next);
    previous.dispose();
  }, []);

  const teardownVideo = React.useCallback(() => {
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.removeAttribute('src');
      videoRef.current.load();
      videoRef.current = null;
    }
    setVideo(null);
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
  }, []);

  const createVideoElement = React.useCallback(
    (blob: Blob): HTMLVideoElement => {
      teardownVideo();
      const url = URL.createObjectURL(blob);
      videoUrlRef.current = url;
      const element = document.createElement('video');
      element.src = url;
      element.muted = true;
      element.playsInline = true;
      element.preload = 'auto';
      element.crossOrigin = 'anonymous';
      videoRef.current = element;
      element.addEventListener('loadeddata', () => {
        // A seek to zero primes the first frame for canvas drawing.
        try {
          element.currentTime = 0;
        } catch {
          /* ignore */
        }
      });
      setVideo(element);
      return element;
    },
    [teardownVideo],
  );

  /* --------------------------------------------------------------- loading */

  React.useEffect(() => {
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    let cancelled = false;
    setStatus('loading');
    setProject(null);
    setError(null);
    skipFirstSave.current = true;

    const load = async () => {
      let doc: ProjectDocument | null = null;
      try {
        doc = await repository.get(projectId);
      } catch (cause) {
        if (cancelled) return;
        setStatus('error');
        setError(cause instanceof Error ? cause.message : 'The project could not be opened.');
        return;
      }
      if (cancelled) return;
      if (!doc) {
        setStatus('missing');
        return;
      }
      setProject(doc);
      setStatus('ready');

      if (!doc.media) {
        replaceClock(new TimerClock(placeholderDuration(doc)));
        return;
      }
      let asset: StoredAsset | null = null;
      try {
        asset = await repository.getAsset(doc.media.assetId);
      } catch {
        asset = null;
      }
      if (cancelled || generationRef.current !== generation) return;
      if (!asset) {
        setMediaIssue({
          message: 'The media file for this project is missing from local storage. Re-import it in the Media step.',
          at: Date.now(),
        });
        replaceClock(new TimerClock(placeholderDuration(doc)));
        return;
      }
      if (doc.media.kind === 'audio') {
        try {
          const audioClock = await AudioFileClock.load(asset.blob);
          if (cancelled || generationRef.current !== generation) {
            audioClock.dispose();
            return;
          }
          replaceClock(audioClock);
        } catch (cause) {
          setMediaIssue({
            message: cause instanceof Error ? cause.message : 'The audio file could not be decoded.',
            at: Date.now(),
          });
          replaceClock(new TimerClock(placeholderDuration(doc)));
        }
      } else {
        createVideoElement(asset.blob);
        replaceClock(new TimerClock(doc.media.durationSeconds));
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [createVideoElement, projectId, replaceClock, repository]);

  /* -------------------------------------------------------------- teardown */

  React.useEffect(
    () => () => {
      generationRef.current += 1;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      clockRef.current.dispose();
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.removeAttribute('src');
      }
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    },
    [],
  );

  /* ------------------------------------------------------------- autosave */

  const persist = React.useCallback(
    async (initial: ProjectDocument) => {
      // Serialise writes and drain any edits that arrived during a save, so the
      // last keystroke can never be silently dropped.
      if (savingRef.current) {
        queuedSave.current = initial;
        return;
      }
      savingRef.current = true;
      setSaveState('saving');
      setSaveError(null);
      try {
        let doc: ProjectDocument | null = initial;
        while (doc) {
          await repository.save(doc);
          doc = queuedSave.current;
          queuedSave.current = null;
        }
        setSaveState('saved');
      } catch (cause) {
        queuedSave.current = null;
        setSaveState('error');
        setSaveError(cause instanceof Error ? cause.message : 'The project could not be saved.');
      } finally {
        savingRef.current = false;
      }
    },
    [repository],
  );

  React.useEffect(() => {
    if (!project) return;
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      setSaveState('saved');
      return;
    }
    setSaveState('saving');
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const doc = project;
    saveTimer.current = setTimeout(() => {
      void persist(doc);
    }, 600);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [persist, project]);

  // Warn before closing with an in-flight save.
  React.useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (savingRef.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  const saveNow = React.useCallback(async () => {
    if (!latestDoc.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    await persist(latestDoc.current);
  }, [persist]);

  /* ---------------------------------------------------------------- edits */

  const patch = React.useCallback((partial: ProjectPatch) => {
    // A manual lyric edit supersedes an import's undo snapshot; keeping it
    // would let "Undo import" silently discard the newer hand-made lines.
    if (partial.lyrics) {
      const hadImport = lyricsUndo.current !== null;
      lyricsUndo.current = null;
      pendingLyrics.current = null;
      if (hadImport) setLyricsLookup({ phase: 'idle', canApply: false, canUndo: false });
    }
    setProject((current) => (current ? { ...current, ...partial } : current));
  }, []);

  const rename = React.useCallback((name: string) => {
    const trimmed = name.trim().slice(0, 120);
    if (!trimmed) return;
    setProject((current) => (current ? { ...current, name: trimmed } : current));
  }, []);

  // Keep the silent clock in step with lyric timing when there is no media.
  React.useEffect(() => {
    const current = clockRef.current;
    if (current instanceof TimerClock && project && !project.media) {
      current.setDuration(placeholderDuration(project));
    }
  }, [project]);

  const applyFoundLyrics = React.useCallback(
    async (found: Extract<LyricsLookup, { status: 'found' }>, replace: boolean): Promise<boolean> => {
      const doc = latestDoc.current;
      if (!doc) return false;
      if (!replace && doc.lyrics.lines.length > 0) return false;
      const previous = doc.lyrics;
      try {
        const saved = await repository.save({
          ...doc,
          lyrics: { lines: found.lines, offsetMs: found.offsetMs },
        });
        latestDoc.current = saved;
        setProject(saved);
        lyricsUndo.current = previous;
        pendingLyrics.current = null;
        setLyricsLookup({
          phase: 'applied',
          query: found.query,
          match: found.match,
          lineCount: found.lines.length,
          canApply: false,
          canUndo: true,
        });
        return true;
      } catch (cause) {
        setLyricsLookup({
          phase: 'error',
          query: found.query,
          message: cause instanceof Error ? cause.message : 'The lyrics could not be saved.',
          canApply: false,
          canUndo: lyricsUndo.current !== null,
        });
        return false;
      }
    },
    [repository],
  );

  const startLyricsLookup = React.useCallback(
    async (file: File, durationSeconds?: number) => {
      const run = lyricsLookupRun.current + 1;
      lyricsLookupRun.current = run;
      pendingLyrics.current = null;
      setLyricsLookup({ phase: 'searching', canApply: false, canUndo: lyricsUndo.current !== null });
      const result = await lookupLyrics(file, { durationSeconds });
      if (lyricsLookupRun.current !== run) return;
      if (result.status === 'found') {
        const current = latestDoc.current;
        const empty = !current || current.lyrics.lines.length === 0;
        pendingLyrics.current = result;
        if (empty) {
          await applyFoundLyrics(result, false);
          return;
        }
        setLyricsLookup({
          phase: 'found',
          query: result.query,
          match: result.match,
          lineCount: result.lines.length,
          canApply: true,
          canUndo: lyricsUndo.current !== null,
        });
        return;
      }
      setLyricsLookup({
        phase: result.status,
        query: result.query,
        message: result.message,
        canApply: false,
        canUndo: lyricsUndo.current !== null,
      });
    },
    [applyFoundLyrics],
  );

  const applyPendingLyrics = React.useCallback(async () => {
    const pending = pendingLyrics.current;
    if (!pending) return;
    await applyFoundLyrics(pending, true);
  }, [applyFoundLyrics]);

  const undoLyricsImport = React.useCallback(async () => {
    const doc = latestDoc.current;
    const previous = lyricsUndo.current;
    if (!doc || !previous) return;
    try {
      const saved = await repository.save({ ...doc, lyrics: previous });
      latestDoc.current = saved;
      setProject(saved);
      lyricsUndo.current = null;
      setLyricsLookup({ phase: 'idle', canApply: false, canUndo: false });
    } catch (cause) {
      setLyricsLookup({
        phase: 'error',
        message: cause instanceof Error ? cause.message : 'The previous lyrics could not be restored.',
        canApply: false,
        canUndo: true,
      });
    }
  }, [repository]);

  const retryLyricsLookup = React.useCallback(async () => {
    const doc = latestDoc.current;
    if (!doc?.media) return;
    try {
      const asset = await repository.getAsset(doc.media.assetId);
      if (!asset) throw new Error('The media file is no longer available.');
      const file = new File([asset.blob], doc.media.name, { type: doc.media.mimeType || asset.blob.type });
      await startLyricsLookup(file, doc.media.durationSeconds);
    } catch (cause) {
      setLyricsLookup({
        phase: 'error',
        message: cause instanceof Error ? cause.message : 'The media file could not be read.',
        canApply: false,
        canUndo: lyricsUndo.current !== null,
      });
    }
  }, [repository, startLyricsLookup]);

  const dismissLyricsLookup = React.useCallback(() => {
    pendingLyrics.current = null;
    lyricsUndo.current = null;
    setLyricsLookup({ phase: 'idle', canApply: false, canUndo: false });
  }, []);

  /* ---------------------------------------------------------------- media */

  const importMedia = React.useCallback(
    async (file: File): Promise<{ ok: true } | { ok: false; message: string }> => {
      if (!latestDoc.current) return { ok: false, message: 'The project is not ready yet.' };
      const validation = validateMediaFile(file);
      if (!validation.ok) return { ok: false, message: validation.message };
      setMediaBusy(true);
      let attachedAssetId: string | null = null;
      let preparedClock: CompositionClock | null = null;
      let fallbackNote: string | null = null;
      try {
        const doc = latestDoc.current;
        let reference: Omit<MediaReference, 'assetId' | 'sizeBytes' | 'name' | 'mimeType' | 'importedAt'>;

        if (validation.kind === 'audio') {
          // Decode before storing so an unsupported file fails before it is saved.
          const audioClock = await AudioFileClock.load(file);
          preparedClock = audioClock;
          reference = {
            kind: 'audio',
            durationSeconds: audioClock.duration,
            sampleRate: audioClock.sampleRate,
            channels: audioClock.channels,
          };
        } else {
          try {
            const metadata = await probeVideo(file);
            reference = { kind: 'video', durationSeconds: metadata.durationSeconds };
          } catch (videoError) {
            // MP4/WebM can be audio-only, and some systems label audio files
            // with the video MIME type. If there is no usable video track, try
            // the same file as audio before rejecting it.
            try {
              const audioClock = await AudioFileClock.load(file);
              preparedClock = audioClock;
              reference = {
                kind: 'audio',
                durationSeconds: audioClock.duration,
                sampleRate: audioClock.sampleRate,
                channels: audioClock.channels,
              };
              fallbackNote =
                'This file has no readable video track, so its audio was imported instead.';
            } catch {
              throw videoError;
            }
          }
        }

        // Keep the previous asset until the document that points at the new one
        // has been saved; otherwise a failed save leaves the project referencing
        // a blob that was already deleted.
        const media = await repository.attachMedia(doc.id, file, reference);
        attachedAssetId = media.assetId;
        const saved = await repository.save({ ...doc, media });
        attachedAssetId = null;
        setProject(saved);
        latestDoc.current = saved;
        if (doc.media?.assetId && doc.media.assetId !== media.assetId) {
          await repository.deleteAsset(doc.media.assetId).catch(() => undefined);
        }
        if (preparedClock) {
          replaceClock(preparedClock);
          preparedClock = null;
          teardownVideo();
        } else {
          const asset = await repository.getAsset(media.assetId);
          if (asset) createVideoElement(asset.blob);
          replaceClock(new TimerClock(media.durationSeconds));
        }
        setMediaIssue(fallbackNote ? { message: fallbackNote, at: Date.now() } : null);
        // Metadata-driven lookup; never blocks the import and never overwrites
        // existing lyric work without an explicit replace.
        // Automatic lookup stays off in tests unless a test stubs fetch: the
        // real endpoint must never be contacted by the suite.
        if (autoLyricsEnabled() && (import.meta.env.MODE !== 'test' || lyricsFetchOptIn())) {
          void startLyricsLookup(file, media.durationSeconds);
        }
        return { ok: true };
      } catch (cause) {
        preparedClock?.dispose();
        if (attachedAssetId) await repository.deleteAsset(attachedAssetId).catch(() => undefined);
        const message = cause instanceof Error ? cause.message : 'The media file could not be imported.';
        setMediaIssue({ message, at: Date.now() });
        return { ok: false, message };
      } finally {
        setMediaBusy(false);
      }
    },
    [createVideoElement, repository, replaceClock, startLyricsLookup, teardownVideo],
  );

  const removeMedia = React.useCallback(async () => {
    if (!latestDoc.current) return;
    setMediaBusy(true);
    try {
      const next = await repository.detachMedia(latestDoc.current);
      setProject(next);
      latestDoc.current = next;
      teardownVideo();
      replaceClock(new TimerClock(placeholderDuration(next)));
      setMediaIssue(null);
      lyricsLookupRun.current += 1;
      pendingLyrics.current = null;
      lyricsUndo.current = null;
      setLyricsLookup({ phase: 'idle', canApply: false, canUndo: false });
    } finally {
      setMediaBusy(false);
    }
  }, [repository, replaceClock, teardownVideo]);

  return {
    project,
    status,
    error,
    saveState,
    saveError,
    clock,
    video,
    mediaBusy,
    mediaIssue,
    patch,
    rename,
    saveNow,
    importMedia,
    removeMedia,
    repository,
    lyricsLookup,
    applyPendingLyrics,
    undoLyricsImport,
    retryLyricsLookup,
    dismissLyricsLookup,
  };
}
