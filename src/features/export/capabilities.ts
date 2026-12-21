/**
 * Runtime recording capability detection.
 *
 * Only formats the current browser reports as supported are offered. Nothing is
 * promised ahead of the check.
 */
export interface RecordingFormat {
  mimeType: string;
  label: string;
  extension: 'webm' | 'mp4';
}

const CANDIDATES: RecordingFormat[] = [
  { mimeType: 'video/webm;codecs=vp9,opus', label: 'WebM · VP9 / Opus', extension: 'webm' },
  { mimeType: 'video/webm;codecs=vp8,opus', label: 'WebM · VP8 / Opus', extension: 'webm' },
  { mimeType: 'video/webm', label: 'WebM (browser default)', extension: 'webm' },
  { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', label: 'MP4 · H.264 / AAC', extension: 'mp4' },
  { mimeType: 'video/mp4', label: 'MP4 (browser default)', extension: 'mp4' },
];

export function isTypeSupported(mimeType: string): boolean {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return false;
  }
  try {
    return MediaRecorder.isTypeSupported(mimeType);
  } catch {
    return false;
  }
}

export function detectRecordingFormats(): RecordingFormat[] {
  return CANDIDATES.filter((candidate) => isTypeSupported(candidate.mimeType));
}

export function canvasCaptureSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  return typeof canvas.captureStream === 'function';
}

export interface CapabilityReport {
  supported: boolean;
  reason: string | null;
  formats: RecordingFormat[];
}

export function recordingCapabilities(): CapabilityReport {
  if (typeof MediaRecorder === 'undefined') {
    return {
      supported: false,
      reason: 'This browser does not provide MediaRecorder, so video recording is unavailable here.',
      formats: [],
    };
  }
  if (!canvasCaptureSupported()) {
    return {
      supported: false,
      reason: 'This browser cannot capture a canvas stream, so video recording is unavailable here.',
      formats: [],
    };
  }
  const formats = detectRecordingFormats();
  if (formats.length === 0) {
    return {
      supported: false,
      reason: 'This browser does not expose a supported video recording format.',
      formats: [],
    };
  }
  return { supported: true, reason: null, formats };
}

/** Rough size estimate, shown to set expectations before recording. */
export function estimateFileSizeBytes(
  bitrateMbps: number,
  durationSeconds: number,
  includeAudio: boolean,
): number {
  const audioMbps = includeAudio ? 0.128 : 0;
  return Math.round(((bitrateMbps + audioMbps) * 1_000_000 * durationSeconds) / 8);
}
