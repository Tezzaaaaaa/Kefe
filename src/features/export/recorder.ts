/**
 * Real-time composition recorder.
 *
 * Records the live canvas stream plus the audio graph output with
 * MediaRecorder. Capture is realtime by nature: the composition plays from the
 * start for its full duration while the browser encodes it. No file is reported
 * as produced unless the recorder actually returned data.
 */
import type { CompositionClock } from '@/engine/audio';

export class RecordingCancelledError extends Error {
  constructor() {
    super('Recording cancelled.');
    this.name = 'RecordingCancelledError';
  }
}

export interface RecordingResult {
  blob: Blob;
  mimeType: string;
  extension: string;
  width: number;
  height: number;
  durationSeconds: number;
  fileSizeBytes: number;
}

export interface RecordingOptions {
  canvas: HTMLCanvasElement;
  clock: CompositionClock;
  mimeType: string;
  extension: string;
  fps: number;
  bitrateMbps: number;
  includeAudio: boolean;
  /** Composition length in seconds. */
  duration: number;
  width: number;
  height: number;
  onProgress?: (elapsedSeconds: number, durationSeconds: number) => void;
}

export interface RecordingSession {
  result: Promise<RecordingResult>;
  cancel: () => void;
}

export function startRecording(options: RecordingOptions): RecordingSession {
  const {
    canvas,
    clock,
    mimeType,
    extension,
    fps,
    bitrateMbps,
    includeAudio,
    duration,
    width,
    height,
    onProgress,
  } = options;

  if (duration < 0.5) {
    return {
      result: Promise.reject(new Error('The composition is too short to record. Add media or lyric lines first.')),
      cancel: () => undefined,
    };
  }
  if (typeof MediaRecorder === 'undefined') {
    return {
      result: Promise.reject(new Error('MediaRecorder is not available in this browser.')),
      cancel: () => undefined,
    };
  }

  const videoStream = canvas.captureStream(fps);
  const audioTracks: MediaStreamTrack[] = [];
  if (includeAudio) {
    const audioStream = clock.audioStream();
    const sourceTracks = audioStream?.getAudioTracks() ?? [];
    if (sourceTracks.length === 0) {
      videoStream.getTracks().forEach((track) => track.stop());
      return {
        result: Promise.reject(
          new Error('No audio track is available. Play the composition once, or import an audio file first.'),
        ),
        cancel: () => undefined,
      };
    }
    for (const track of sourceTracks) {
      // Clone so stopping the clone does not end the shared analyser stream.
      const clone = track.clone();
      audioTracks.push(clone);
      videoStream.addTrack(clone);
    }
  }

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(videoStream, {
      mimeType,
      videoBitsPerSecond: Math.round(bitrateMbps * 1_000_000),
      audioBitsPerSecond: 128_000,
    });
  } catch (error) {
    videoStream.getTracks().forEach((track) => track.stop());
    return {
      result: Promise.reject(
        new Error(`The browser refused to start recording: ${error instanceof Error ? error.message : String(error)}`),
      ),
      cancel: () => undefined,
    };
  }

  const chunks: BlobPart[] = [];
  let cancelled = false;
  let settled = false;
  let progressTimer: ReturnType<typeof setInterval> | null = null;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanupTracks = () => {
    if (progressTimer) clearInterval(progressTimer);
    if (safetyTimer) clearTimeout(safetyTimer);
    progressTimer = null;
    safetyTimer = null;
    videoStream.getVideoTracks().forEach((track) => track.stop());
    audioTracks.forEach((track) => track.stop());
  };

  const result = new Promise<RecordingResult>((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunks.push(event.data);
    };
    recorder.onerror = (event) => {
      if (settled) return;
      settled = true;
      cleanupTracks();
      clock.pause();
      const error = (event as unknown as { error?: DOMException }).error;
      reject(new Error(`Recording failed: ${error?.message ?? 'the encoder reported an error'}.`));
    };
    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanupTracks();
      clock.pause();
      if (cancelled) {
        reject(new RecordingCancelledError());
        return;
      }
      if (chunks.length === 0) {
        reject(new Error('The recorder produced no data. Check that the preview is rendering, then try again.'));
        return;
      }
      const blob = new Blob(chunks, { type: mimeType });
      resolve({
        blob,
        mimeType,
        extension,
        width,
        height,
        durationSeconds: duration,
        fileSizeBytes: blob.size,
      });
    };

    // Draw one frame before the stream starts so the first encoded frame is valid.
    clock.pause();
    clock.seek(0);
    recorder.start(200);
    void clock.play(0).then(() => {
      safetyTimer = setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, duration * 1000 + 20_000);
      progressTimer = setInterval(() => {
        const elapsed = clock.time();
        onProgress?.(Math.min(elapsed, duration), duration);
        if (elapsed >= duration - 0.03 && recorder.state !== 'inactive') recorder.stop();
      }, 120);
    });
  });

  const cancel = () => {
    if (settled) return;
    cancelled = true;
    if (progressTimer) clearInterval(progressTimer);
    if (recorder.state !== 'inactive') recorder.stop();
    else {
      settled = true;
      cleanupTracks();
    }
  };

  return { result, cancel };
}
