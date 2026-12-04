import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../app/export/export-engine.js', import.meta.url), 'utf8');
function setup(cancelAt) {
  const controller = new AbortController(), encoders = [];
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
    document: { createElement() { return { duration: 1, removeAttribute() {}, load() {}, set src(_value) { queueMicrotask(() => this.onloadedmetadata?.()); } }; } },
    Mp4Muxer: { ArrayBufferTarget: Target, Muxer }, WebMMuxer: { ArrayBufferTarget: Target, Muxer },
  };
  runInNewContext(source, sandbox);
  return { engine: sandbox.kefeExportEngine, controller, encoders, sandbox, stall };
}
for (const phase of ['support', 'video-probe', 'audio-probe', 'video-flush', 'audio-flush']) {
  const { engine, controller, encoders } = setup(phase);
  await assert.rejects(engine.run({ format: 'webm', width: 1280, height: 720, fps: 30, signal: controller.signal,
    audioBuffer: { sampleRate: 48000, numberOfChannels: 1, length: 48000, getChannelData: () => new Float32Array(48000) },
    renderFrame: async () => ({ width: 1280 }),
  }), { name: 'AbortError' }, phase);
  assert.ok(encoders.every(e => e.state === 'closed'), `${phase}: all encoders closed`);
}
// A finished render is delivered immediately: the exporter never re-opens the file it just wrote.
{
  const { engine, encoders } = setup();
  const result = await engine.run({ format: 'webm', width: 1280, height: 720, fps: 30,
    audioBuffer: { sampleRate: 48000, numberOfChannels: 1, length: 48000, getChannelData: () => new Float32Array(48000) },
    renderFrame: async () => ({ width: 1280 }),
  });
  assert.ok(result.blob.size > 0, 'the muxed file is returned');
  assert.equal(result.ext, 'webm');
  assert.ok(encoders.every(e => e.state === 'closed'), 'encoders are closed after delivery');
  assert.equal(engine.inspectOutput, undefined, 'no post-render inspection pass exists');
}
// The editor's export path hands the rendered file straight to the download/finish step.
const editor = readFileSync(new URL('../app/editor.js', import.meta.url), 'utf8');
assert.doesNotMatch(editor, /inspectOutput/, 'the editor must not inspect the finished file');
assert.doesNotMatch(editor, /Export verification failed/, 'the rejected-file message is gone');
assert.match(editor, /finishExportProgress\(true,'Your video has been rendered and the download has started/, 'a finished render is delivered');
console.log('PASS: cancellation and encoder cleanup in support/probing/flushing, single-pass delivery with no output inspection');
