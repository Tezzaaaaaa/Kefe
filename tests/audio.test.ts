import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioFileClock } from '@/engine/audio';
import { FakeAudioContext, installFakeAudio } from './helpers/audio';

const blob = () => new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/wav' });

beforeEach(() => {
  installFakeAudio();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AudioFileClock', () => {
  it('decodes a file and exposes its real metadata', async () => {
    const clock = await AudioFileClock.load(blob());
    expect(clock.duration).toBe(4);
    expect(clock.sampleRate).toBe(48_000);
    expect(clock.channels).toBe(2);
    expect(clock.peaks).toBeInstanceOf(Float32Array);
    expect(clock.peaks.length).toBeGreaterThan(0);
    expect(clock.isPlaying()).toBe(false);
  });

  it('reports a friendly error when the browser cannot decode', async () => {
    FakeAudioContext.decodeFailure = new DOMException('bad data', 'EncodingError');
    await expect(AudioFileClock.load(blob())).rejects.toThrow(/cannot decode this audio format/i);
    expect(FakeAudioContext.instances[0]?.closed).toBe(true);

    FakeAudioContext.decodeFailure = new Error('weird');
    await expect(AudioFileClock.load(blob())).rejects.toThrow(/Audio decoding failed: weird/);
  });

  it('plays, pauses and seeks against the audio clock', async () => {
    const clock = await AudioFileClock.load(blob());
    const context = FakeAudioContext.instances[0]!;
    await clock.play();
    expect(clock.isPlaying()).toBe(true);

    context.currentTime = 1.5;
    expect(clock.time()).toBeCloseTo(1.5, 3);

    clock.pause();
    expect(clock.isPlaying()).toBe(false);
    expect(clock.time()).toBeCloseTo(1.5, 3);

    clock.seek(3);
    expect(clock.time()).toBe(3);
    clock.seek(999);
    expect(clock.time()).toBe(4);

    // Playing from the very end restarts from zero.
    await clock.play();
    expect(clock.time()).toBeLessThan(0.01);
    expect(context.sources.at(-1)?.started).toBe(true);
  });

  it('clamps volume and forwards it to the preview gain', async () => {
    const clock = await AudioFileClock.load(blob());
    const context = FakeAudioContext.instances[0]!;
    clock.setVolume(2);
    expect(clock.getVolume()).toBe(1);
    expect(context.gain.gain.value).toBe(1);
    clock.setVolume(-1);
    expect(clock.getVolume()).toBe(0);
  });

  it('derives analyser bands and a capture stream', async () => {
    const clock = await AudioFileClock.load(blob());
    const context = FakeAudioContext.instances[0]!;
    context.analyser.frequency.fill(200);
    await clock.play();

    const bands = clock.bands();
    expect(bands.level).toBeGreaterThan(0);
    expect(bands.bass).toBeGreaterThan(0);
    expect(bands.spectrum).toHaveLength(32);
    expect(bands.wave).toHaveLength(128);
    expect(bands.wave.every((value) => value > 0 && value <= 1)).toBe(true);

    const stream = clock.audioStream();
    expect(stream).toBe(context.stream);
    expect(clock.audioStream()).toBe(stream);
    expect(context.sources.at(-1)).toBeDefined();
  });

  it('notifies listeners once when playback ends', async () => {
    const clock = await AudioFileClock.load(blob());
    const context = FakeAudioContext.instances[0]!;
    const ended = vi.fn();
    clock.onEnded(ended);
    await clock.play();

    context.sources.at(-1)?.onended?.();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(clock.isPlaying()).toBe(false);
    expect(clock.time()).toBe(4);
    expect(context.sources.at(-1)?.stopped).toBe(true);
  });

  it('disposes the audio context', async () => {
    const clock = await AudioFileClock.load(blob());
    const context = FakeAudioContext.instances[0]!;
    clock.dispose();
    expect(context.closed).toBe(true);
  });
});
