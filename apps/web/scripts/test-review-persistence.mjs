import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { IDBFactory } from 'fake-indexeddb';
const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const key = 'kefe.project.autosave.v1';
const editor = read('app/editor.js');
const publicLyrics = editor.slice(editor.indexOf('  window.kefeLyrics={'), editor.indexOf('  canvas.width=1920;canvas.height=1080;parseLyrics();'));
const background = read('app/visualiser/background.js');
const uploadFunctions = background.slice(background.indexOf('  function buildUpload(){'), background.indexOf('  function init(){'));
const db = new IDBFactory();
async function setup(snapshot) {
  const dom = new JSDOM('<!doctype html><div data-panel-view="media"><div class="kefe-form"><label id="kefeUploadZone"></label></div></div><textarea id="lyricsInput"></textarea><input id="songTitle"><button id="kefeSaveButton"></button>', {
    url: 'https://kefe.test/editor.html', runScripts: 'outside-only', pretendToBeVisual: true,
  });
  const w = dom.window;
  w.indexedDB = db;
  w.HTMLMediaElement.prototype.load = w.HTMLMediaElement.prototype.pause = function () {};
  w.HTMLMediaElement.prototype.play = () => Promise.resolve();
  let serial = 0;
  w.URL.createObjectURL = () => `blob:test-${++serial}`;
  w.URL.revokeObjectURL = () => {};
  // jsdom has no DataTransfer. Supply its file-list contract, keeping actual app handlers under test.
  w.DataTransfer = class { files = []; items = { add: file => this.files.push(file) }; };
  Object.defineProperty(w.HTMLInputElement.prototype, 'files', { configurable: true,
    get() { return this.value === '' && this._removed ? [] : this._files || []; },
    set(files) { this._removed = false; this._files = files; },
  });
  const descriptor = Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value');
  Object.defineProperty(w.HTMLInputElement.prototype, 'value', { ...descriptor,
    set(value) { if (this.type === 'file' && value === '') { this._files = []; this._removed = true; } descriptor.set.call(this, value); },
  });
  w.eval(read('app/lyrics/lyric-model.js'));
  w.eval(`(() => {
    const state={lines:[]}, audio={duration:20}, video={}, lyricsInput=document.getElementById('lyricsInput');
    const previewStage=document.createElement('div'); const draw=()=>{};
    ${publicLyrics}
  })();`);
  w.eval(`(() => {
    let vid=null,vidFile=null,vidUrl='',vidName='',audio=null;
    const setMode=mode=>{window.testBackgroundMode=mode},syncVideo=()=>{};
    ${uploadFunctions}
    buildUpload();
  })();`);
  if (snapshot) w.localStorage.setItem(key, JSON.stringify(snapshot));
  w.eval(read('app/ui/workspace-state.js'));
  await w.kefeProjectAutosave.ready;
  return dom;
}
const original = [{ text: 'Hold me', time: 1.234, endTime: 8, manualEnd: true,
  words: [{ text: 'Hold', time: 1.234, endTime: 4 }, { text: 'me', time: 5.678, endTime: 8 }] }];
let dom = await setup();
try {
  dom.window.kefeLyrics.set(original, 'studio');
  await dom.window.kefeProjectAutosave.saveNow();
  const snapshot = JSON.parse(dom.window.localStorage.getItem(key));
  assert.equal(snapshot.version, 3);
  assert.deepEqual(snapshot.lyrics.lines, original, 'structured save retains millisecond precision, word ends and manualEnd');
  dom.window.close();
  dom = await setup(snapshot);
  assert.deepEqual(JSON.parse(JSON.stringify(dom.window.kefeLyrics.lines())), original, 'reload restores the model, not its lossy LRC view');
  // Legacy snapshots continue to parse their textarea rather than expecting a model.
  for (const version of [1, 2]) {
    dom.window.close();
    dom = await setup({ version, values: { '#lyricsInput': { value: '[00:02.000] Legacy' } } });
    // The test's minimal editor omits textarea event wiring; verify the legacy control restore contract.
    assert.equal(dom.window.document.getElementById('lyricsInput').value, '[00:02.000] Legacy');
  }
  const w = dom.window, input = w.document.getElementById('bgVideoInput');
  async function storedFile() {
    const database = await new Promise((resolve, reject) => { const r = db.open('kefe-project-autosave', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    try {
      return await new Promise((resolve, reject) => { const r = database.transaction('media').objectStore('media').get('bgVideoInput'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    } finally { database.close(); }
  }
  async function waitStored(name) {
    for (let i = 0; i < 100; i++) {
      const file = await storedFile();
      if ((file?.name || null) === name) return;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail(`IndexedDB should contain ${name}`);
  }
  input.files = [{ name: 'browse.mp4', type: 'video/mp4' }];
  input.dispatchEvent(new w.Event('change', { bubbles: true }));
  await waitStored('browse.mp4');
  const drop = new w.Event('drop', { bubbles: true, cancelable: true });
  drop.dataTransfer = { files: [{ name: 'drop.webm', type: 'video/webm' }] };
  w.document.getElementById('kefeBgVideoZone').dispatchEvent(drop);
  await waitStored('drop.webm');
  assert.equal(input.files[0].name, 'drop.webm', 'drop updates the canonical file input');
  w.document.getElementById('bgVideoRemove').click();
  await waitStored(null);
  assert.equal(w.testBackgroundMode, 'apple');
  assert.equal(input.files.length, 0);
  console.log('PASS: structured lyric save/restore, legacy controls, background browse/drop/replace/remove persistence');
} finally { dom.window.close(); }
