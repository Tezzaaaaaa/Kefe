import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSilentBands } from '@/engine/contracts';
import type { CompositionClock } from '@/engine/audio';
import { RecordingCancelledError, startRecording } from '@/features/export/recorder';
import { createFakeStream } from './helpers/canvas';

class FakeMediaRecorder {
  static instances: FakeMediaRecorder[] = [];
  static emitData = true;
  static isTypeSupported() {
    return true;
  }
  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  options: MediaRecorderOptions;

  constructor(
    public stream: MediaStream,
    options: MediaRecorderOptions,
  ) {
    this.options = options;
    FakeMediaRecorder.instances.push(this);
  }

  start() {
    this.state = 'recording';
  }

  stop() {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    if (FakeMediaRecorder.emitData) this.ondataavailable?.({ data: new Blob(['encoded-video']) });
    this.onstop?.();
  }
}

function fakeClock(options: { duration?: number; audio?: boolean } = {}): CompositionClock {
  const duration = options.duration ?? 1;
  let playing = false;
  return {
    duration,
    time: () => (playing ? duration : 0),
    isPlaying: () => playing,
    play: async () => {
      playing = true;
    },
    pause: () => {
      playing = false;
    },
    seek: () => undefined,
    setVolume: () => undefined,
    getVolume: () => 1,
    bands: () => createSilentBands(),
    peaks: null,
    audioStream: () => (options.audio === false ? null : createFakeStream()),
    onEnded: () => () => undefined,
    dispose: () => undefined,
  };
}

const canvas = document.createElement('canvas');

beforeEach(() => {
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
  FakeMediaRecorder.instances = [];
  FakeMediaRecorder.emitData = true;
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const baseOptions = {
  canvas,
  mimeType: 'video/webm;codecs=vp9,opus',
  extension: 'webm',
  fps: 30,
  bitrateMbps: 8,
  includeAudio: true,
  duration: 1,
  width: 1280,
  height: 720,
};

describe('startRecording', () => {
  it('records real data and resolves with the encoded result', async () => {
    const clock = fakeClock();
    const session = startRecording({ ...baseOptions, clock, onProgress: vi.fn() });
    await vi.advanceTimersByTimeAsync(200);
    const result = await session.result;
    expect(result.blob.size).toBeGreaterThan(0);
    expect(result.mimeType).toBe(baseOptions.mimeType);
    expect(result.width).toBe(1280);
    expect(result.durationSeconds).toBe(1);
    expect(FakeMediaRecorder.instances[0]?.options.videoBitsPerSecond).toBe(8_000_000);
    expect(clock.isPlaying()).toBe(false);
  });

  it('rejects when cancelled instead of returning a partial file', async () => {
    const clock = fakeClock();
    const session = startRecording({ ...baseOptions, clock });
    const assertion = expect(session.result).rejects.toBeInstanceOf(RecordingCancelledError);
    session.cancel();
    await assertion;
  });

  it('rejects when the recorder returns no data', async () => {
    FakeMediaRecorder.emitData = false;
    const clock = fakeClock();
    const session = startRecording({ ...baseOptions, clock });
    const assertion = expect(session.result).rejects.toThrow(/produced no data/i);
    await vi.advanceTimersByTimeAsync(200);
    await assertion;
  });

  it('refuses to record without an audio track when audio is requested', async () => {
    const clock = fakeClock({ audio: false });
    const session = startRecording({ ...baseOptions, clock });
    await expect(session.result).rejects.toThrow(/No audio track/i);
  });

  it('rejects compositions that are too short', async () => {
    const clock = fakeClock({ duration: 0.2 });
    const session = startRecording({ ...baseOptions, clock, duration: 0.2 });
    await expect(session.result).rejects.toThrow(/too short/i);
    expect(FakeMediaRecorder.instances).toHaveLength(0);
  });
});
