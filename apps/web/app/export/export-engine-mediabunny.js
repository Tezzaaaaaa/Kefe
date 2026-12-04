/* KEFE's media pipeline: Mediabunny owns encoding, muxing and file inspection.
   The editor still owns compositing and supplies exact-time frames. */
import * as MB from 'mediabunny';
import { registerAacEncoder } from '@mediabunny/aac-encoder';

const root = window;
const engine = root.kefeExportEngine;
if (!engine) throw new Error('KEFE export engine did not initialise before Mediabunny.');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const abortError = () => new DOMException('Export cancelled', 'AbortError');
function checkAbort(signal) {
  if (signal?.aborted) throw abortError();
}
function withTimeout(promise, ms, message, signal) {
  return new Promise((resolve, reject) => {
    let timer, settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback(value);
    };
    const onAbort = () => finish(reject, abortError());
    timer = setTimeout(() => finish(reject, new Error(message)), ms);
    if (signal) {
      if (signal.aborted) { onAbort(); return; }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    Promise.resolve(promise).then(value => finish(resolve, value), error => finish(reject, error));
  });
}
function even(value) { return Math.max(2, Math.round(value / 2) * 2); }

async function selectCodecs(container, width, height, fps, videoBitrate) {
  const format = container === 'mp4' ? new MB.Mp4OutputFormat({ fastStart: 'in-memory' }) : new MB.WebMOutputFormat();
  const candidates = container === 'mp4' ? ['avc', 'hevc', 'vp9', 'av1'] : ['vp9', 'vp8', 'av1'];
  const supported = format.getSupportedVideoCodecs();
  const videoCodec = await MB.getFirstEncodableVideoCodec(
    candidates.filter(codec => supported.includes(codec)),
    { width, height, frameRate: fps, quality: new MB.Quality({ bitrate: videoBitrate }) },
  );
  if (!videoCodec) {
    const error = new Error('This browser cannot encode a compatible video format at this resolution.');
    error.kind = 'video-unsupported';
    throw error;
  }

  const audioCodec = container === 'mp4' ? 'aac' : 'opus';
  if (audioCodec === 'aac' && !(await MB.canEncodeAudio('aac'))) registerAacEncoder();
  if (!(await MB.canEncodeAudio(audioCodec))) {
    const error = new Error('This browser cannot encode the required audio format.');
    error.kind = 'audio-unsupported';
    throw error;
  }
  return { format, videoCodec, audioCodec };
}

async function run(options) {
  const signal = options.signal;
  const buffer = options.audioBuffer;
  if (!buffer || !buffer.length || !buffer.sampleRate) throw new Error('The uploaded audio could not be prepared for export.');

  const sampleRate = buffer.sampleRate;
  const channels = Math.min(2, buffer.numberOfChannels);
  const trackDuration = buffer.length / sampleRate;
  const clipStart = Math.max(0, Math.min(Number(options.start) || 0, Math.max(0, trackDuration - 0.5)));
  const clipLength = Number(options.length) > 0 ? Math.min(Number(options.length), trackDuration - clipStart) : trackDuration - clipStart;
  const startSample = Math.floor(clipStart * sampleRate);
  const endSample = Math.min(buffer.length, startSample + Math.round(clipLength * sampleRate));
  const duration = (endSample - startSample) / sampleRate;
  if (!(duration > 0)) throw new Error('The selected export range contains no audio.');

  const container = options.format === 'mp4' ? 'mp4' : 'webm';
  const width = even(options.width), height = even(options.height);
  const mobile = /iPad|iPhone|iPod|Android/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const rates = engine.chooseBitrates({ width, height, fps: options.fps, duration, mobile });
  if (rates.tooLarge) {
    const error = new Error('This track is too long to export at this resolution on this device.');
    error.kind = 'memory';
    throw error;
  }

  options.onProgress?.(0, 'Checking media encoders');
  checkAbort(signal);
  const notes = [];
  let fps = Number(options.fps) || 30;
  let plan = null;
  const fpsCandidates = fps > 30 ? [fps, 30] : [fps];
  for (const candidate of fpsCandidates) {
    try {
      plan = await selectCodecs(container, width, height, candidate, rates.video);
      fps = candidate;
      break;
    } catch (error) {
      if (error?.kind !== 'video-unsupported') throw error;
    }
  }
  if (!plan) {
    const error = new Error('This browser cannot encode a supported video format at 30 fps or faster.');
    error.kind = 'video-unsupported';
    throw error;
  }
  if (fps !== Number(options.fps)) notes.push('Frame rate was lowered to 30 fps for browser compatibility.');
  checkAbort(signal);
  const total = Math.max(1, Math.round(duration * fps));
  options.onPlan?.({
    fps, video: plan.videoCodec.toUpperCase(), audio: plan.audioCodec.toUpperCase(),
    container, frames: total, duration,
  });

  const target = new MB.BufferTarget();
  const output = new MB.Output({ format: plan.format, target });
  let videoPackets = 0, audioPackets = 0;
  const renderCanvas = document.createElement('canvas');
  renderCanvas.width = width; renderCanvas.height = height;
  const videoSource = new MB.CanvasSource(renderCanvas, {
    codec: plan.videoCodec,
    quality: new MB.Quality({ bitrate: rates.video }),
    latencyMode: 'quality',
    keyFrameInterval: 2,
    onEncodedPacket: () => { videoPackets++; },
  });
  const audioSource = new MB.AudioSampleSource({
    codec: plan.audioCodec,
    quality: new MB.Quality({ bitrate: rates.audio }),
    onEncodedPacket: () => { audioPackets++; },
  });
  output.addVideoTrack(videoSource, { frameRate: fps });
  output.addAudioTrack(audioSource);
  let finalized = false;

  try {
    await output.start();
    const channelData = [];
    for (let channel = 0; channel < channels; channel++) channelData.push(buffer.getChannelData(channel));
    const audioChunkFrames = Math.round(sampleRate * 0.5);
    const fadeIn = clipStart > 0.001 ? Math.round(sampleRate * 0.04) : 0;
    const fadeOut = clipStart + duration < trackDuration - 0.001 ? Math.round(sampleRate * 0.6) : 0;
    let audioPos = startSample;

    async function feedAudio(untilSeconds) {
      const limit = Math.min(endSample, startSample + Math.ceil(untilSeconds * sampleRate));
      while (audioPos < limit) {
        checkAbort(signal);
        const frames = Math.min(audioChunkFrames, endSample - audioPos);
        const data = new Float32Array(frames * channels);
        for (let channel = 0; channel < channels; channel++) {
          data.set(channelData[channel].subarray(audioPos, audioPos + frames), channel * frames);
        }
        if (fadeIn || fadeOut) {
          const relativeStart = audioPos - startSample;
          const relativeEnd = endSample - startSample;
          for (let frame = 0; frame < frames; frame++) {
            const relative = relativeStart + frame;
            let gain = 1;
            if (fadeIn && relative < fadeIn) gain = relative / fadeIn;
            if (fadeOut && relative > relativeEnd - fadeOut) gain = Math.min(gain, Math.max(0, (relativeEnd - relative) / fadeOut));
            if (gain < 1) for (let channel = 0; channel < channels; channel++) data[channel * frames + frame] *= gain;
          }
        }
        const sample = new MB.AudioSample({
          data, format: 'f32-planar', numberOfChannels: channels,
          sampleRate, timestamp: (audioPos - startSample) / sampleRate,
        });
        try { await audioSource.add(sample); } finally { sample.close(); }
        audioPos += frames;
      }
    }

    let lastProgress = 0;
    const renderStarted = performance.now();
    for (let index = 0; index < total; index++) {
      checkAbort(signal);
      const timestamp = index / fps;
      const canvas = await withTimeout(
        Promise.resolve(options.renderFrame(clipStart + timestamp, index, total)),
        30000, 'A frame took too long to render.', signal,
      );
      if (!canvas || !canvas.width || !canvas.height) throw new Error('The frame renderer produced no picture.');
      // CanvasSource snapshots this dedicated canvas when add() is called.
      if (renderCanvas.width !== canvas.width || renderCanvas.height !== canvas.height) {
        renderCanvas.width = canvas.width; renderCanvas.height = canvas.height;
      }
      renderCanvas.getContext('2d').drawImage(canvas, 0, 0);
      await videoSource.add(timestamp, 1 / fps, { keyFrame: index % Math.max(1, Math.round(fps * 2)) === 0 });
      await feedAudio(Math.min(duration, timestamp + 1));
      const now = performance.now();
      if (now - lastProgress > 180 || index === total - 1) {
        lastProgress = now;
        options.onProgress?.(0.01 + 0.93 * ((index + 1) / total), 'Rendering video');
      }
      if (options.slowGuard && index >= 20 && index < total - 1 && (index + 1) % 10 === 0) {
        const projectedSeconds = (performance.now() - renderStarted) / (index + 1) * total / 1000;
        if (projectedSeconds > Math.max(90, duration * 4)) {
          const error = new Error('Precise rendering is too slow on this device.');
          error.kind = 'slow';
          error.projectedSeconds = projectedSeconds;
          throw error;
        }
      }
      if (index % 4 === 3) await sleep(0);
    }

    await feedAudio(duration + 1);
    videoSource.close();
    audioSource.close();
    options.onProgress?.(0.95, 'Finalising video');
    await withTimeout(output.finalize(), 180000, 'The media file could not be finalised.', signal);
    finalized = true;
    checkAbort(signal);

    const bytes = target.buffer;
    if (!bytes || bytes.byteLength < 1024) throw new Error('The media encoder produced an empty file.');
    const mime = container === 'mp4' ? 'video/mp4' : 'video/webm';
    const blob = new Blob([bytes], { type: mime });
    if (!videoPackets || !audioPackets) throw new Error('The export is missing encoded video or audio packets.');
    options.onProgress?.(0.98, 'Checking the finished file');
    const check = await inspectOutput(blob, { signal, expectSeconds: duration });
    if (check.audio !== 'ok') throw new Error(check.audio === 'silent' ? 'The encoded audio is silent.' : 'The finished file has no readable audio track.');
    if (!Number.isFinite(check.duration) || Math.abs(check.duration - duration) > Math.max(0.15, duration * 0.01)) {
      throw new Error('The finished file duration does not match the selected audio.');
    }
    options.onProgress?.(1, 'Export complete');
    return {
      blob, ext: container === 'mp4' ? 'mp4' : 'webm', mime, container,
      video: plan.videoCodec.toUpperCase(), audio: plan.audioCodec.toUpperCase(),
      fps, frames: total, duration, start: clipStart, width, height, notes,
      audioVerified: true, audioSeconds: check.audioSeconds,
      durationVerified: true, verifiedDuration: check.duration,
    };
  } catch (error) {
    if (!finalized) {
      try { await output.cancel(); } catch (_) {}
    }
    throw error;
  }
}

async function inspectOutput(blob, options = {}) {
  const signal = options.signal;
  checkAbort(signal);
  const input = new MB.Input({ source: new MB.BlobSource(blob), formats: MB.ALL_FORMATS });
  try {
    if (!(await input.canRead())) return { ok: false, reason: 'The exported file could not be opened.', audio: 'missing' };
    const [videoTrack, audioTrack] = await Promise.all([
      input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack(),
    ]);
    if (!videoTrack) return { ok: false, reason: 'The exported file has no video track.', audio: 'missing' };
    if (!audioTrack) return { ok: false, reason: 'The exported file has no audio track.', audio: 'missing' };

    const [videoMetaDuration, audioMetaDuration] = await Promise.all([
      videoTrack.getDurationFromMetadata(), audioTrack.getDurationFromMetadata(),
    ]);
    const [videoDuration, audioDuration] = await Promise.all([
      videoMetaDuration || videoTrack.computeDuration(),
      audioMetaDuration || audioTrack.computeDuration(),
    ]);
    const duration = Math.max(videoDuration, audioDuration);
    const sink = new MB.AudioSampleSink(audioTrack);
    const sampleTimes = [0.2, 0.25, 0.5, 0.75, 0.9].map(fraction => Math.max(0, Math.min(audioDuration - 0.05, duration * fraction)));
    let peak = 0, samplesChecked = 0;
    for await (const sample of sink.samplesAtTimestamps(sampleTimes)) {
      checkAbort(signal);
      if (!sample) continue;
      try {
        for (let channel = 0; channel < sample.numberOfChannels; channel++) {
          const bytes = sample.allocationSize({ planeIndex: channel, format: 'f32-planar' });
          const data = new Float32Array(bytes / Float32Array.BYTES_PER_ELEMENT);
          sample.copyTo(data, { planeIndex: channel, format: 'f32-planar' });
          for (let index = 0; index < data.length; index += 8) peak = Math.max(peak, Math.abs(data[index]));
        }
        samplesChecked++;
      } finally { sample.close(); }
    }
    if (!samplesChecked) return { ok: false, reason: 'The exported audio could not be decoded.', audio: 'missing', duration, audioSeconds: audioDuration };
    return {
      ok: true, duration, audioSeconds: audioDuration,
      audio: peak > 0.0002 ? 'ok' : 'silent', motion: 'unknown',
    };
  } finally {
    input.dispose();
  }
}

async function ready() {
  if (!(await MB.canEncodeAudio('aac'))) registerAacEncoder();
  root.Mediabunny = MB;
  root.kefeExportEngine.supported = () => typeof VideoEncoder === 'function' &&
    typeof VideoFrame === 'function' && !!(root.OfflineAudioContext || root.webkitOfflineAudioContext);
  root.kefeExportEngine.run = run;
  root.kefeExportEngine.inspectOutput = inspectOutput;
  root.kefeExportEngine.mediabunnyReady = true;
  root.dispatchEvent(new CustomEvent('kefe-export-engine-ready'));
}

ready().catch(error => {
  console.error('[KEFE Mediabunny initialisation]', error);
  root.kefeExportEngine.mediabunnyError = error;
  root.dispatchEvent(new CustomEvent('kefe-export-engine-error', { detail: { message: error.message } }));
});
