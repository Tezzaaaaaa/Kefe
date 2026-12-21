/**
 * Media validation and probing.
 *
 * The file type is checked by MIME with an extension fallback, size is capped,
 * and video metadata is read from the browser rather than guessed.
 */
import type { MediaKind } from '@/domain/project';

export const MAX_MEDIA_BYTES = 250 * 1024 * 1024;

const AUDIO_EXTENSIONS = ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'oga', 'opus', 'webm', 'aif', 'aiff'];
const VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov', 'm4v'];

const AUDIO_MIME = [
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/flac',
  'audio/x-flac',
  'audio/ogg',
  'audio/opus',
  'audio/webm',
  'audio/aiff',
  'audio/x-aiff',
];

const VIDEO_MIME = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v', 'video/m4v'];

export type MediaValidation =
  | { ok: true; kind: MediaKind }
  | { ok: false; message: string };

function extensionOf(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? (parts.pop() ?? '') : '';
}

export function validateMediaFile(file: File): MediaValidation {
  if (file.size === 0) return { ok: false, message: 'That file is empty.' };
  if (file.size > MAX_MEDIA_BYTES) {
    return { ok: false, message: 'That file is larger than 250 MB. Import a shorter edit or a compressed copy.' };
  }
  const mime = file.type.toLowerCase();
  const extension = extensionOf(file.name);
  // MIME wins over the extension: `.webm` and `.mp4` can hold audio or video,
  // and treating a video/webm file as audio would break the video background.
  if (VIDEO_MIME.includes(mime)) return { ok: true, kind: 'video' };
  if (AUDIO_MIME.includes(mime)) return { ok: true, kind: 'audio' };
  // With no usable MIME, prefer the video container for ambiguous extensions.
  if (VIDEO_EXTENSIONS.includes(extension)) return { ok: true, kind: 'video' };
  if (AUDIO_EXTENSIONS.includes(extension)) return { ok: true, kind: 'audio' };
  return {
    ok: false,
    message: 'Unsupported file. Import MP3, WAV, M4A, AAC, FLAC, OGG or OPUS audio, or MP4/WebM/MOV video.',
  };
}

export function mediaKindLabel(kind: MediaKind): string {
  return kind === 'audio' ? 'Audio' : 'Video';
}

export interface VideoMetadata {
  durationSeconds: number;
  width: number;
  height: number;
}

/** Read duration and dimensions from a video file via an object URL. */
export function probeVideo(file: Blob): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('The video metadata took too long to load. The file may be corrupt or unsupported.'));
    }, 15_000);

    video.onloadedmetadata = () => {
      clearTimeout(timer);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const width = video.videoWidth;
      const height = video.videoHeight;
      cleanup();
      if (duration <= 0 || width === 0) {
        reject(new Error('The browser could not read usable metadata from this video.'));
        return;
      }
      resolve({ durationSeconds: duration, width, height });
    };
    video.onerror = () => {
      clearTimeout(timer);
      cleanup();
      reject(new Error('The browser cannot play this video format. Try an H.264 MP4 or a WebM file.'));
    };
    video.src = url;
  });
}

/** Files offered by the import dialogs. */
export const MEDIA_ACCEPT = 'audio/*,video/mp4,video/webm,video/quicktime,.mp3,.wav,.m4a,.flac,.ogg,.opus,.aac';
