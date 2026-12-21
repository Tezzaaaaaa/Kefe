/**
 * Composition clock + audio analysis.
 *
 * Two interchangeable clocks implement one interface:
 *  - `AudioFileClock` decodes a file, plays it through Web Audio and exposes
 *    frequency bands for the visualisers plus a MediaStream for capture.
 *  - `TimerClock` provides the same transport semantics when no audio is
 *    attached, so the editor remains usable without media.
 */
import { createSilentBands, type AudioBands } from './contracts';

export interface CompositionClock {
  readonly duration: number;
  time(): number;
  isPlaying(): boolean;
  play(fromSeconds?: number): Promise<void>;
  pause(): void;
  seek(seconds: number): void;
  setVolume(volume: number): void;
  getVolume(): number;
  bands(): AudioBands;
  readonly peaks: Float32Array | null;
  audioStream(): MediaStream | null;
  onEnded(listener: () => void): () => void;
  dispose(): void;
}

function smooth(previous: number, next: number, factor: number): number {
  return previous + (next - previous) * factor;
}

export class AudioFileClock implements CompositionClock {
  readonly duration: number;
  readonly peaks: Float32Array;
  readonly sampleRate: number;
  readonly channels: number;

  private readonly context: AudioContext;
  private readonly buffer: AudioBuffer;
  private readonly analyser: AnalyserNode;
  private readonly previewGain: GainNode;
  private readonly frequencyData: Uint8Array<ArrayBuffer>;
  private readonly timeData: Uint8Array<ArrayBuffer>;
  private source: AudioBufferSourceNode | null = null;
  private exportDestination: MediaStreamAudioDestinationNode | null = null;
  private startedAtContextTime = 0;
  private startOffset = 0;
  private playing = false;
  private volume = 0.9;
  private endedListeners = new Set<() => void>();
  private endedFired = false;
  private sourceGeneration = 0;
  private bandsState: AudioBands = createSilentBands();
  private averageLevel = 0;
  private lastBeatAt = 0;

  private constructor(context: AudioContext, buffer: AudioBuffer) {
    this.context = context;
    this.buffer = buffer;
    this.duration = buffer.duration;
    this.sampleRate = buffer.sampleRate;
    this.channels = buffer.numberOfChannels;
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.72;
    this.previewGain = context.createGain();
    this.previewGain.gain.value = this.volume;
    this.previewGain.connect(this.analyser);
    this.analyser.connect(context.destination);
    this.frequencyData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    this.timeData = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
    this.peaks = computePeaks(buffer, 1200);
  }

  static async load(blob: Blob): Promise<AudioFileClock> {
    const AudioContextCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) {
      throw new Error('Web Audio is not available in this browser, so audio playback cannot run.');
    }
    const context = new AudioContextCtor({ latencyHint: 'interactive' });
    try {
      const arrayBuffer = await blob.arrayBuffer();
      const buffer = await context.decodeAudioData(arrayBuffer);
      return new AudioFileClock(context, buffer);
    } catch (error) {
      await context.close().catch(() => undefined);
      if (error instanceof DOMException && error.name === 'EncodingError') {
        throw new Error(
          'This browser cannot decode this audio format. Try WAV, MP3, M4A/AAC, FLAC, OGG or Opus — support varies by browser.',
        );
      }
      throw new Error(`Audio decoding failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  time(): number {
    if (!this.playing) return Math.min(this.startOffset, this.duration);
    const elapsed = this.context.currentTime - this.startedAtContextTime + this.startOffset;
    return Math.min(Math.max(0, elapsed), this.duration);
  }

  isPlaying(): boolean {
    return this.playing;
  }

  async play(fromSeconds?: number): Promise<void> {
    if (this.playing) return;
    if (typeof fromSeconds === 'number') this.seek(fromSeconds);
    if (this.startOffset >= this.duration - 0.02) this.startOffset = 0;
    if (this.context.state === 'suspended') await this.context.resume();
    this.endedFired = false;
    const source = this.context.createBufferSource();
    source.buffer = this.buffer;
    source.connect(this.previewGain);
    if (this.exportDestination) source.connect(this.exportDestination);
    this.sourceGeneration += 1;
    const generation = this.sourceGeneration;
    source.onended = () => {
      if (generation !== this.sourceGeneration) return;
      if (!this.playing) return;
      this.finish();
    };
    this.source = source;
    this.startedAtContextTime = this.context.currentTime;
    this.playing = true;
    source.start(0, this.startOffset);
  }

  pause(): void {
    if (!this.playing) return;
    this.startOffset = this.time();
    this.stopSource();
    this.playing = false;
  }

  seek(seconds: number): void {
    const target = Math.min(Math.max(0, seconds), this.duration);
    const wasPlaying = this.playing;
    this.stopSource();
    this.playing = false;
    this.startOffset = target;
    this.endedFired = false;
    if (wasPlaying) void this.play();
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    this.previewGain.gain.value = this.volume;
  }

  getVolume(): number {
    return this.volume;
  }

  audioStream(): MediaStream | null {
    if (!this.exportDestination) {
      this.exportDestination = this.context.createMediaStreamDestination();
      // Sources are reconnected on each play; tap the current one immediately
      // so recording can start without restarting playback.
      if (this.source) this.source.connect(this.exportDestination);
    }
    return this.exportDestination.stream;
  }

  bands(): AudioBands {
    const state = this.bandsState;
    if (!this.playing) {
      state.level *= 0.9;
      state.bass *= 0.9;
      state.mid *= 0.9;
      state.treble *= 0.9;
      state.beat *= 0.86;
      for (let i = 0; i < state.spectrum.length; i += 1) state.spectrum[i] = (state.spectrum[i] ?? 0) * 0.9;
      return state;
    }
    this.analyser.getByteFrequencyData(this.frequencyData);
    this.analyser.getByteTimeDomainData(this.timeData);
    const nyquist = this.context.sampleRate / 2;
    const binHz = nyquist / this.frequencyData.length;
    const rangeAverage = (lowHz: number, highHz: number): number => {
      const start = Math.max(0, Math.floor(lowHz / binHz));
      const end = Math.min(this.frequencyData.length, Math.ceil(highHz / binHz));
      if (end <= start) return 0;
      let sum = 0;
      for (let i = start; i < end; i += 1) sum += this.frequencyData[i] ?? 0;
      return sum / (end - start) / 255;
    };

    const bass = rangeAverage(20, 160);
    const mid = rangeAverage(160, 2000);
    const treble = rangeAverage(2000, 12000);
    const level = Math.min(1, bass * 0.45 + mid * 0.4 + treble * 0.15);
    this.averageLevel = smooth(this.averageLevel, level, 0.08);
    const now = this.context.currentTime;
    const onset = bass > Math.max(0.16, this.averageLevel * 1.55) && now - this.lastBeatAt > 0.14;
    if (onset) this.lastBeatAt = now;

    // Log-spaced spectrum bins: perceptually even, and stable across devices.
    const bins = state.spectrum.length;
    const lowHz = 30;
    const highHz = Math.min(16000, nyquist);
    for (let i = 0; i < bins; i += 1) {
      const from = lowHz * (highHz / lowHz) ** (i / bins);
      const to = lowHz * (highHz / lowHz) ** ((i + 1) / bins);
      const value = rangeAverage(from, Math.max(to, from + binHz));
      state.spectrum[i] = smooth(state.spectrum[i] ?? 0, value, 0.45);
    }

    // Time-domain trace, downsampled to 128 points.
    const wavePoints = state.wave.length;
    const stride = Math.max(1, Math.floor(this.timeData.length / wavePoints));
    for (let i = 0; i < wavePoints; i += 1) {
      state.wave[i] = (this.timeData[i * stride] ?? 128) / 255;
    }

    state.level = smooth(state.level, level, 0.35);
    state.bass = smooth(state.bass, bass, 0.4);
    state.mid = smooth(state.mid, mid, 0.3);
    state.treble = smooth(state.treble, treble, 0.25);
    state.beat = onset ? 1 : state.beat * 0.9;
    return state;
  }

  onEnded(listener: () => void): () => void {
    this.endedListeners.add(listener);
    return () => this.endedListeners.delete(listener);
  }

  dispose(): void {
    this.endedListeners.clear();
    this.stopSource();
    void this.context.close().catch(() => undefined);
  }

  private finish(): void {
    this.playing = false;
    this.startOffset = this.duration;
    this.stopSource();
    if (this.endedFired) return;
    this.endedFired = true;
    this.endedListeners.forEach((listener) => listener());
  }

  private stopSource(): void {
    if (!this.source) return;
    const source = this.source;
    this.source = null;
    try {
      source.onended = null;
      source.stop();
    } catch {
      /* Already stopped. */
    }
    source.disconnect();
  }
}

export class TimerClock implements CompositionClock {
  readonly peaks = null;
  private durationSeconds: number;
  private anchor = 0;
  private offset = 0;
  private playing = false;
  private volume = 0.9;
  private endedListeners = new Set<() => void>();
  private bandsState: AudioBands = createSilentBands();

  constructor(durationSeconds: number) {
    this.durationSeconds = Math.max(1, durationSeconds);
  }

  get duration(): number {
    return this.durationSeconds;
  }

  /** Test helper: change the clock length without recreating it. */
  setDuration(seconds: number): void {
    this.durationSeconds = Math.max(1, seconds);
    if (this.offset > this.durationSeconds) this.seek(0);
  }

  time(): number {
    if (!this.playing) return Math.min(this.offset, this.durationSeconds);
    return Math.min((performance.now() - this.anchor) / 1000 + this.offset, this.durationSeconds);
  }

  isPlaying(): boolean {
    return this.playing;
  }

  async play(fromSeconds?: number): Promise<void> {
    if (typeof fromSeconds === 'number') this.offset = Math.max(0, Math.min(fromSeconds, this.durationSeconds));
    if (this.offset >= this.durationSeconds - 0.02) this.offset = 0;
    this.anchor = performance.now();
    this.playing = true;
  }

  pause(): void {
    if (!this.playing) return;
    this.offset = this.time();
    this.playing = false;
  }

  seek(seconds: number): void {
    this.offset = Math.max(0, Math.min(seconds, this.durationSeconds));
    this.anchor = performance.now();
  }

  setVolume(volume: number): void {
    this.volume = volume;
  }

  getVolume(): number {
    return this.volume;
  }

  bands(): AudioBands {
    const t = this.time();
    // Gentle idle pulse so visuals are not completely frozen without audio.
    // This is an idle state, not a fabricated audio signal.
    const pulse = this.playing ? 0.5 + 0.5 * Math.sin(t * 2.1) : 0.2;
    const state = this.bandsState;
    state.level = 0.12 + pulse * 0.08;
    state.bass = 0.1 + pulse * 0.1;
    state.mid = 0.08 + pulse * 0.05;
    state.treble = 0.05;
    state.beat = 0;
    for (let i = 0; i < state.spectrum.length; i += 1) {
      const shape = Math.sin((i / state.spectrum.length) * Math.PI);
      state.spectrum[i] = 0.04 + shape * 0.12 * pulse;
    }
    for (let i = 0; i < state.wave.length; i += 1) {
      state.wave[i] = 0.5 + Math.sin(i * 0.24 + t * 1.6) * 0.02 * pulse;
    }
    return state;
  }

  audioStream(): MediaStream | null {
    return null;
  }

  onEnded(listener: () => void): () => void {
    this.endedListeners.add(listener);
    return () => this.endedListeners.delete(listener);
  }

  /** Called by the render loop when the clock passes its duration. */
  notifyEnded(): void {
    if (!this.playing) return;
    this.offset = this.durationSeconds;
    this.playing = false;
    this.endedListeners.forEach((listener) => listener());
  }

  dispose(): void {
    this.endedListeners.clear();
    this.playing = false;
  }
}

function computePeaks(buffer: AudioBuffer, buckets: number): Float32Array {
  const peaks = new Float32Array(buckets);
  const channel = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(channel.length / buckets));
  let max = 0;
  for (let bucket = 0; bucket < buckets; bucket += 1) {
    const start = bucket * step;
    const end = Math.min(channel.length, start + step);
    let peak = 0;
    for (let i = start; i < end; i += 1) {
      const value = Math.abs(channel[i] ?? 0);
      if (value > peak) peak = value;
    }
    peaks[bucket] = peak;
    if (peak > max) max = peak;
  }
  if (max > 0) {
    for (let i = 0; i < peaks.length; i += 1) peaks[i] = (peaks[i] ?? 0) / max;
  }
  return peaks;
}
