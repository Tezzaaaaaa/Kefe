/** Minimal Web Audio stand-ins so AudioFileClock and media import can be tested in jsdom. */
import { vi } from 'vitest';
import { createFakeStream } from './canvas';

export class FakeAnalyser {
  fftSize = 2048;
  smoothingTimeConstant = 0.72;
  frequencyBinCount = 1024;
  frequency = new Uint8Array(1024);
  wave = new Uint8Array(2048).fill(128);
  connect() {}
  getByteFrequencyData(target: Uint8Array) {
    target.set(this.frequency.subarray(0, target.length));
  }
  getByteTimeDomainData(target: Uint8Array) {
    target.set(this.wave.subarray(0, target.length));
  }
}

export class FakeGain {
  gain = { value: 1 };
  connect() {}
}

export class FakeSource {
  buffer: AudioBuffer | null = null;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  connect() {}
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
  }
  disconnect() {}
}

export function makeAudioBuffer(duration = 4): AudioBuffer {
  const sampleRate = 48_000;
  const length = sampleRate * duration;
  const channel = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    channel[i] = Math.sin((i / sampleRate) * 440 * Math.PI * 2) * 0.5;
  }
  return {
    duration,
    sampleRate,
    numberOfChannels: 2,
    length,
    getChannelData: () => channel,
  } as unknown as AudioBuffer;
}

export class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  static decodeFailure: DOMException | Error | null = null;
  currentTime = 0;
  state: AudioContextState = 'running';
  sampleRate = 48_000;
  destination = {};
  analyser = new FakeAnalyser();
  gain = new FakeGain();
  sources: FakeSource[] = [];
  closed = false;
  stream = createFakeStream();

  constructor(_options?: AudioContextOptions) {
    FakeAudioContext.instances.push(this);
  }

  createAnalyser() {
    return this.analyser;
  }
  createGain() {
    return this.gain;
  }
  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  createMediaStreamDestination() {
    return { stream: this.stream };
  }
  async decodeAudioData() {
    if (FakeAudioContext.decodeFailure) throw FakeAudioContext.decodeFailure;
    return makeAudioBuffer();
  }
  async resume() {
    this.state = 'running';
  }
  async suspend() {
    this.state = 'suspended';
  }
  async close() {
    this.closed = true;
    this.state = 'closed';
  }
}

/** Install the fake for the current test; pair with vi.unstubAllGlobals(). */
export function installFakeAudio() {
  FakeAudioContext.instances = [];
  FakeAudioContext.decodeFailure = null;
  vi.stubGlobal('AudioContext', FakeAudioContext);
  return FakeAudioContext;
}
