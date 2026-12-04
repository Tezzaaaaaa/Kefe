import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../app/export/export-engine.js', import.meta.url), 'utf8');
assert.match(source, /withTimeout\(framePromise, 1200, 'Frame check timed out\.'/, 'motion inspection bounds each seek on slow mobile decoders');
assert.match(source, /count = Math\.max\(6, Math\.min\(count, fit\)\)/, 'motion inspection respects its measured sample budget');
assert.doesNotMatch(source, /count = Math\.max\(24, fit\)/, 'motion inspection does not force 24 samples beyond its budget');
function setup(cancelAt) {
  const controller = new AbortController(), encoders = [], revoked = [];
  let videoCount = 0, audioCount = 0;
  const stall = () => { queueMicrotask(() => controller.abort()); return new Promise(() => {}); };
  class Encoder {
    constructor(callbacks, type, index) { Object.assign(this, { callbacks, type, index, state: 'unconfigured', encodeQueueSize: 0 }); encoders.push(this); }
    configure() { this.state = 'configured'; }
    encode() { this.callbacks.output({}, {}); }
    flush() { return cancelAt === `${this.type}-${this.index === 1 ? 'probe' : 'flush'}` ? stall() : Promise.resolve(); }
    close() { this.state = 'closed'; }
    addEventListener() {}
  }
  class VideoEncoder extends Encoder {
    constructor(callbacks) { super(callbacks, 'video', ++videoCount); }
    static isConfigSupported(config) { return cancelAt === 'support' ? stall() : Promise.resolve({ supported: true, config }); }
  }
  class AudioEncoder extends Encoder {
    constructor(callbacks) { super(callbacks, 'audio', ++audioCount); }
    static isConfigSupported(config) { return Promise.resolve({ supported: true, config }); }
  }
  class MediaData { close() {} }
  class Target { buffer = new ArrayBuffer(2048); }
  class Muxer { addVideoChunk() {} addAudioChunk() {} finalize() {} }
  const sandbox = {
    console, setTimeout, clearTimeout, Blob, DOMException, AbortController,
    VideoEncoder, AudioEncoder, VideoFrame: MediaData, AudioData: MediaData,
    OffscreenCanvas: class { getContext() { return { fillRect() {} }; } },
    URL: { createObjectURL: () => 'blob:check', revokeObjectURL: url => revoked.push(url) },
    document: { createElement() { return {
      duration: 1, removeAttribute() {}, load() {},
      set src(value) { if (!value) return; queueMicrotask(() => { if (cancelAt === 'verify') controller.abort(); else this.onloadedmetadata?.(); }); },
    }; } },
    Mp4Muxer: { ArrayBufferTarget: Target, Muxer }, WebMMuxer: { ArrayBufferTarget: Target, Muxer },
  };
  runInNewContext(source, sandbox);
  return { engine: sandbox.kefeExportEngine, controller, encoders, revoked, sandbox, stall };
}
for (const phase of ['support', 'video-probe', 'audio-probe', 'video-flush', 'audio-flush', 'verify']) {
  const { engine, controller, encoders, revoked } = setup(phase);
  await assert.rejects(engine.run({ format: 'webm', width: 1280, height: 720, fps: 30, signal: controller.signal,
    audioBuffer: { sampleRate: 48000, numberOfChannels: 1, length: 48000, getChannelData: () => new Float32Array(48000) },
    renderFrame: async () => ({ width: 1280 }),
  }), { name: 'AbortError' }, phase);
  assert.ok(encoders.every(e => e.state === 'closed'), `${phase}: all encoders closed`);
  if (phase === 'verify') assert.deepEqual(revoked, ['blob:check'], 'verification URL cleaned up');
}
{
  const { engine, controller, sandbox, stall } = setup('inspect');
  sandbox.OfflineAudioContext = class { decodeAudioData() { return stall(); } };
  await assert.rejects(engine.inspectOutput(new Blob(['test']), { signal: controller.signal }), { name: 'AbortError' });
}
{
  const { engine, controller } = setup();
  controller.abort();
  await assert.rejects(engine.inspectOutput(new Blob(['test']), { signal: controller.signal }), { name: 'AbortError' });
}
// Exercise the editor's actual inspection wrapper, including its fallback and catch path.
const editor = readFileSync(new URL('../app/editor.js', import.meta.url), 'utf8');
const wrapper = editor.slice(editor.indexOf('      const inspect=async r=>{'), editor.indexOf('      let check=await inspect(result);'));
const ctx = { clip: null, audio: { duration: 4 }, sourcePeak: 1, bgMoving: false, exportAbort: new AbortController(),
  checkExportCancelled() {}, setExportProgress() {}, performance, etaText() {},
  engine: { inspectOutput: async () => ({ duration: null, audio: 'ok', audioSeconds: 4 }) },
};
runInNewContext(`${wrapper}\nglobalThis.inspect = inspect;`, ctx);
const result = await ctx.inspect({ blob: new Blob(), durationVerified: true, verifiedDuration: 4 });
assert.equal(result.problems.length, 0, 'unknown secondary duration uses verified engine duration');
const unknown = await ctx.inspect({ blob: new Blob() });
assert.ok(unknown.problems.includes('the exported video duration could not be verified'));
ctx.engine.inspectOutput = async () => { throw new DOMException('Cancelled', 'AbortError'); };
await assert.rejects(ctx.inspect({ blob: new Blob() }), { name: 'AbortError' }, 'inspection must not swallow cancellation');
console.log('PASS: cancellation in support/probing/flushing/verification/inspection, encoder cleanup and duration fallback');
