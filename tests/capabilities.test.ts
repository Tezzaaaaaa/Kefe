import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canvasCaptureSupported,
  detectRecordingFormats,
  estimateFileSizeBytes,
  isTypeSupported,
  recordingCapabilities,
} from '@/features/export/capabilities';

class FakeMediaRecorder {
  static supported: string[] = [];
  static isTypeSupported(mimeType: string) {
    return FakeMediaRecorder.supported.includes(mimeType);
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('recording capabilities', () => {
  it('only reports formats the browser supports', () => {
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    FakeMediaRecorder.supported = ['video/webm;codecs=vp9,opus'];
    const formats = detectRecordingFormats();
    expect(formats.map((format) => format.mimeType)).toEqual(['video/webm;codecs=vp9,opus']);
    expect(isTypeSupported('video/mp4')).toBe(false);

    FakeMediaRecorder.supported = ['video/webm;codecs=vp9,opus', 'video/mp4'];
    expect(detectRecordingFormats().map((format) => format.extension)).toEqual(['webm', 'mp4']);
  });

  it('reports a clear reason when recording is unavailable', () => {
    const report = recordingCapabilities();
    expect(report.supported).toBe(false);
    expect(report.reason).toMatch(/MediaRecorder/);

    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    FakeMediaRecorder.supported = [];
    const noFormats = recordingCapabilities();
    expect(noFormats.supported).toBe(false);
    expect(noFormats.reason).toMatch(/format/i);
  });

  it('detects canvas capture support', () => {
    expect(canvasCaptureSupported()).toBe(true);
  });

  it('estimates file size with and without audio', () => {
    expect(estimateFileSizeBytes(8, 60, false)).toBe(60_000_000);
    expect(estimateFileSizeBytes(8, 60, true)).toBe(60_960_000);
    expect(estimateFileSizeBytes(8, 0, true)).toBe(0);
  });
});
