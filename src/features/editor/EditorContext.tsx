import * as React from 'react';
import type { ProjectDocument, ProjectPatch } from '@/domain/project';
import type { CompositionClock } from '@/engine/audio';
import type { ProjectRepository } from '@/data/projectRepository';
import type { LyricsLookupState, MediaIssue } from './useEditorProject';

export type EditorStep = 'media' | 'lyrics' | 'effects' | 'background' | 'visualiser' | 'export';

export interface EditorContextValue {
  project: ProjectDocument;
  patch: (partial: ProjectPatch) => void;
  seek: (seconds: number) => void;
  time: number;
  playing: boolean;
  clock: CompositionClock;
  video: HTMLVideoElement | null;
  reduceMotion: boolean;
  mediaBusy: boolean;
  mediaIssue: MediaIssue | null;
  importMedia: (file: File) => Promise<{ ok: boolean; message?: string }>;
  removeMedia: () => Promise<void>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  step: EditorStep;
  setStep: (step: EditorStep) => void;
  recording: boolean;
  setRecordingResolution: (resolution: { width: number; height: number } | null) => void;
  repository: ProjectRepository;
  lyricsLookup: LyricsLookupState;
  applyPendingLyrics: () => Promise<void>;
  undoLyricsImport: () => Promise<void>;
  retryLyricsLookup: () => Promise<void>;
  dismissLyricsLookup: () => void;
}

const EditorContext = React.createContext<EditorContextValue | null>(null);

export function EditorProvider({
  value,
  children,
}: {
  value: EditorContextValue;
  children: React.ReactNode;
}) {
  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}

export function useEditor(): EditorContextValue {
  const context = React.useContext(EditorContext);
  if (!context) throw new Error('useEditor must be used inside the editor');
  return context;
}
