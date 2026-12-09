/* KEFE reference-motion visualisers. Lossless GIF frames, original timing, shared audio.
   A bounded sheet cache keeps decoded memory below ~24 MB, including prefetch.
   Offline export awaits each requested sheet instead of capturing a stale GIF frame. */
(function () {
  'use strict';
  const base = new URL('./references/', document.currentScript.src);
  const scenes = [
    { id: 'prismatic-orb', name: 'Prismatic Orb', icon: '◉', canvasId: 'kefePrismaticOrbCanvas' },
    { id: 'chrome-tiles', name: 'Chrome Tiles', icon: '▦', canvasId: 'kefeChromeTilesCanvas' },
    { id: 'kaleido-tunnel', name: 'Kaleido Tunnel', icon: '✺', canvasId: 'kefeKaleidoTunnelCanvas' },
    { id: 'caustic-waves', name: 'Caustic Waves', icon: '◈', canvasId: 'kefeCausticWavesCanvas' },
    { id: 'cobalt-bloom', name: 'Cobalt Bloom', icon: '❋', canvasId: 'kefeCobaltBloomCanvas' }
  ];
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  let manifestPromise;
  function manifest() {
    if (!manifestPromise) manifestPromise = fetch(new URL('manifest.json', base)).then(r => {
      if (!r.ok) throw new Error('Reference frames could not be loaded.');
      return r.json();
    }).catch(error => { manifestPromise = null; throw error; });
    return manifestPromise;
  }
  function init() {
    const stage = document.querySelector('.kefe-stage');
    const nav = document.querySelector('.kefe-vis-tabs');
    const form = document.querySelector('.kefe-visualiser-form');
    if (!stage || !nav || !form) return;
    const engines = scenes.map(scene => mount(scene, stage, nav, form));
    window.kefeReferenceMotion = {
      current: () => engines.find(engine => engine.getState().enabled) || null,
      engines: () => engines.slice()
    };
  }
  function mount(scene, stage, nav, form) {
    const cfg = { sensitivity: 1, speed: 1, fit: 'contain' };
    const key = 'kefe.referenceMotion.' + scene.id + '.v1';
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (Number.isFinite(saved?.sensitivity)) cfg.sensitivity = clamp(saved.sensitivity, 0, 2);
      if (Number.isFinite(saved?.speed)) cfg.speed = clamp(saved.speed, .25, 2);
      if (saved?.fit === 'cover') cfg.fit = 'cover';
    } catch (_) {}
    const persist = () => { try { localStorage.setItem(key, JSON.stringify(cfg)); } catch (_) {} };
    let active = false, enabled = false, data, error, generation = 0, last = null, idleTime = 0;
    let energy = [0, 0, 0], spectrum, drawn = false, frameIndex = -1;
    const cache = new Map(), pending = new Map();
    const canvas = document.createElement('canvas');
    canvas.id = scene.canvasId;
    canvas.dataset.referenceVisualiser = scene.id;
    canvas.setAttribute('aria-label', scene.name + ' audio reactive visualiser');
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'none', zIndex: '2', pointerEvents: 'none' });
    stage.insertBefore(canvas, document.getElementById('kefeCanvas') || null);
    const ctx = canvas.getContext('2d', { alpha: false });
    const view = document.createElement('section');
    view.className = 'kefe-vis-view'; view.id = 'kefeVis-' + scene.id; view.hidden = true;
    const intro = document.createElement('p'); intro.className = 'kefe-meta';
    intro.textContent = 'Original reference animation at 25 fps. Bass adds a gentle pulse; mids and highs lift the light. Reference motion removes the audio changes. Original framing keeps the entire reference visible; Fill crops it to your canvas.';
    const status = document.createElement('p'); status.className = 'kefe-meta'; status.setAttribute('role', 'status');
    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'kefe-btn'; retry.textContent = 'Retry reference frames'; retry.hidden = true;
    retry.addEventListener('click', () => { error = null; begin(); });
    view.append(intro);
    const inputs = {};
    function slider(label, setting, min, max, step, format) {
      const wrap = document.createElement('label'); wrap.className = 'kefe-visualiser-field';
      const head = document.createElement('span'), title = document.createElement('b'), output = document.createElement('output'), input = document.createElement('input');
      title.textContent = label; input.type = 'range'; input.min = min; input.max = max; input.step = step;
      input.id = scene.id + '-' + setting; input.value = cfg[setting]; input.setAttribute('aria-label', label);
      const update = () => { output.textContent = format(cfg[setting]); input.value = cfg[setting]; };
      input.addEventListener('input', () => { cfg[setting] = Number(input.value); persist(); update(); });
      inputs[setting] = update; update(); head.append(title, output); wrap.append(head, input); view.append(wrap);
    }
    slider('Audio response', 'sensitivity', 0, 2, .01, n => Math.round(n * 100) + '%');
    slider('Playback speed', 'speed', .25, 2, .01, n => n.toFixed(2) + '×');
    const fitLabel = document.createElement('label'); fitLabel.className = 'kefe-visualiser-field'; fitLabel.textContent = 'Framing';
    const fit = document.createElement('select'); fit.id = scene.id + '-fit'; fit.setAttribute('aria-label', 'Framing');
    for (const [value, text] of [['contain', 'Original — entire reference'], ['cover', 'Fill — crop to canvas']]) {
      const option = document.createElement('option'); option.value = value; option.textContent = text; fit.append(option);
    }
    fit.value = cfg.fit; fit.addEventListener('change', () => { cfg.fit = fit.value; persist(); }); fitLabel.append(fit);
    const reference = document.createElement('button'); reference.type = 'button'; reference.className = 'kefe-btn'; reference.textContent = 'Reference motion';
    reference.addEventListener('click', () => {
      Object.assign(cfg, { sensitivity: 0, speed: 1, fit: 'contain' });
      Object.values(inputs).forEach(update => update()); fit.value = cfg.fit; energy = [0, 0, 0]; persist();
    });
    view.append(fitLabel, reference, status, retry); form.append(view);
    const tab = document.createElement('button'); tab.type = 'button'; tab.className = 'kefe-btn'; tab.textContent = scene.name;
    tab.dataset.visualiser = scene.id; tab.dataset.icon = scene.icon; tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', 'false'); tab.setAttribute('aria-controls', view.id);
    const power = document.createElement('button'); power.type = 'button'; power.className = 'kefe-btn kefe-switch kefe-vis-option-power';
    power.setAttribute('role', 'switch'); power.setAttribute('aria-label', scene.name + ' visualiser'); power.setAttribute('aria-checked', 'false');
    const powerText = document.createElement('span'); powerText.className = 'kefe-switch-state'; powerText.textContent = 'Off';
    const track = document.createElement('span'); track.className = 'kefe-switch-track'; track.setAttribute('aria-hidden', 'true');
    const thumb = document.createElement('span'); thumb.className = 'kefe-switch-thumb'; track.append(thumb); power.append(powerText, track);
    const option = document.createElement('div'); option.className = 'kefe-vis-option'; option.append(tab, power); nav.append(option);
    const shown = () => active && enabled;
    function syncUI() {
      canvas.style.display = shown() ? 'block' : 'none';
      power.setAttribute('aria-checked', String(enabled)); power.classList.toggle('is-on', enabled); powerText.textContent = enabled ? 'On' : 'Off';
    }
    function fail(err) {
      if (!shown()) return;
      error = err; status.textContent = 'Reference unavailable: ' + err.message; retry.hidden = false;
      window.kefeResilience?.panelError?.('visualiser', {
        id: scene.id + '-frames', title: scene.name + ' could not load', message: err.message,
        retryLabel: 'Retry', onRetry: () => { error = null; begin(); }
      });
    }
    function trim() {
      while (cache.size > 3) cache.delete(cache.keys().next().value);
    }
    function loadSheet(index) {
      if (cache.has(index)) {
        const image = cache.get(index); cache.delete(index); cache.set(index, image); return Promise.resolve(image);
      }
      if (pending.has(index)) return pending.get(index);
      const token = generation;
      const image = new Image(); image.decoding = 'async';
      const promise = new Promise((resolve, reject) => {
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Could not load ' + scene.name + ' animation. Check your connection and retry.'));
        image.src = new URL(data.sheets[index], base).href;
      }).then(image => {
        if (token === generation && shown()) { cache.set(index, image); trim(); }
        return image;
      }).finally(() => { if (pending.get(index) === promise) pending.delete(index); });
      pending.set(index, promise); return promise;
    }
    function indexAt(time) {
      const duration = data.durations.reduce((sum, n) => sum + n, 0);
      let ms = ((Math.max(0, time) * cfg.speed * 1000 + 1e-6) % duration + duration) % duration;
      for (let i = 0; i < data.frames; i++) { if (ms < data.durations[i]) return i; ms -= data.durations[i]; }
      return 0;
    }
    function mediaTime() {
      const audio = document.getElementById('kefeAudio');
      return audio?.getAttribute('src') ? Number(audio.currentTime) || 0 : idleTime;
    }
    function readAudio(dt, offline = false) {
      const graph = window.kefeAudioGraph, analyser = graph?.analyser?.();
      const audio = document.getElementById('kefeAudio');
      let target = [0, 0, 0];
      if (cfg.sensitivity && analyser && ((!audio?.paused && !audio?.ended) || offline)) {
        if (!spectrum || spectrum.length !== analyser.frequencyBinCount) spectrum = new Uint8Array(analyser.frequencyBinCount);
        if (graph.readFrequencyData?.(spectrum)?.ok) {
          const hz = (graph.context?.()?.sampleRate || 48000) / (analyser.fftSize || 2048);
          target = [[30, 150], [150, 2000], [2000, 9000]].map(([lo, hi]) => {
            const start = Math.max(1, Math.floor(lo / hz)), end = Math.min(spectrum.length - 1, Math.ceil(hi / hz));
            let sum = 0; for (let i = start; i <= end; i++) sum += spectrum[i];
            return clamp(sum / (Math.max(1, end - start + 1) * 255), 0, 1) * cfg.sensitivity;
          });
        }
      }
      energy = energy.map((n, i) => n + (target[i] - n) * (1 - Math.exp(-dt * (target[i] > n ? 26 : 8))));
    }
    function paint(image, index) {
      const ex = window.kefeExportSize, rect = ex ? { width: ex.w, height: ex.h } : stage.getBoundingClientRect(); if (rect.width < 2 || rect.height < 2) return;
      const dpr = ex ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      ctx.filter = 'none'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, width, height);
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const response = cfg.sensitivity ? 1 : 0;
      const pulse = 1 + energy[0] * .025 * response * (reduced ? 0 : 1);
      const scale = (cfg.fit === 'cover' ? Math.max : Math.min)(width / data.width, height / data.height) * pulse;
      const w = data.width * scale, h = data.height * scale;
      // No recolouring, fake geometry or overlays: the reference pixels remain the visual.
      ctx.filter = response ? 'brightness(' + (1 + (energy[1] * .1 + energy[2] * .06) * response) + ')' : 'none';
      const local = index % data.perSheet;
      ctx.drawImage(image, local % data.columns * data.width, Math.floor(local / data.columns) * data.height,
        data.width, data.height, (width - w) / 2, (height - h) / 2, w, h);
      ctx.filter = 'none'; drawn = true; frameIndex = index;
    }
    async function prepareFrame(time, dt = 1 / 60, offline = true) {
      if (!shown()) return;
      if (!data) data = (await manifest())[scene.id];
      const token = generation, index = indexAt(time);
      const image = await loadSheet(Math.floor(index / data.perSheet));
      if (token !== generation || !shown()) return;
      readAudio(dt, offline); paint(image, index);
    }
    async function begin() {
      if (!shown()) return;
      const token = generation; status.textContent = 'Loading original reference frames…'; retry.hidden = true;
      try {
        if (!ctx) throw new Error('Canvas rendering is unavailable in this browser.');
        data = (await manifest())[scene.id];
        if (token !== generation || !shown()) return;
        await prepareFrame(mediaTime(), 1 / 60, false);
        if (token !== generation || !shown()) return;
        error = null; status.textContent = data.frames + ' original frames · 25 fps · ' + (data.durations.reduce((a, b) => a + b, 0) / 1000).toFixed(2) + 's loop';
        window.kefeResilience?.clearPanelError?.('visualiser', scene.id + '-frames');
        last = null; loop?.start();
      } catch (err) { if (token === generation && shown()) fail(err); }
    }
    function step(now) {
      if (!shown()) return false;
      if (window.kefeFrameGate && !window.kefeFrameGate(now)) return true;
      const dt = last === null ? 0 : clamp((now - last) / 1000, 0, .1); last = now; idleTime += dt;
      if (!data || error) return true;
      const index = indexAt(mediaTime()), sheet = Math.floor(index / data.perSheet), image = cache.get(sheet);
      readAudio(dt);
      if (image) {
        paint(image, index);
        // Prefetch the next sheet early, retaining only three decoded sheets.
        loadSheet((sheet + 1) % data.sheets.length).catch(fail);
      } else loadSheet(sheet).catch(fail);
      return true;
    }
    const loop = window.kefeResilience?.createRenderLoop?.(step, { offlineManaged: true, onError: fail });
    function stop() {
      generation++; loop?.stop(); last = null; cache.clear(); pending.clear(); energy = [0, 0, 0]; drawn = false; frameIndex = -1;
      // Release the backing store, not just the decoded sheets, on mobile.
      canvas.width = canvas.height = 1;
    }
    function setEnabled(value) {
      enabled = !!value; if (shown()) begin(); else stop(); syncUI();
    }
    function setActive(value) {
      active = !!value; if (shown()) begin(); else stop(); syncUI();
    }
    function setFit(value, save = true) {
      cfg.fit = value === 'cover' ? 'cover' : 'contain';
      fit.value = cfg.fit;
      if (save) persist();
      if (shown() && data && frameIndex >= 0) {
        const image = cache.get(Math.floor(frameIndex / data.perSheet));
        if (image) paint(image, frameIndex);
      }
    }
    power.addEventListener('click', event => { event.stopPropagation(); setEnabled(!enabled); });
    tab.addEventListener('click', () => {
      form.querySelectorAll('.kefe-vis-view').forEach(v => { v.hidden = v !== view; });
      nav.querySelectorAll('[role="tab"][data-visualiser]').forEach(b => {
        const selected = b === tab; b.setAttribute('aria-selected', String(selected)); b.classList.toggle('primary', selected);
      });
      const heading = document.getElementById('kefeVisualiserHeading'), description = document.getElementById('kefeVisualiserDescription');
      if (heading) heading.textContent = scene.name; if (description) description.textContent = '';
      const presets = document.querySelector('.kefe-visualiser-preset-row'); if (presets) presets.hidden = true;
      setActive(true); window.dispatchEvent(new CustomEvent('kefe-visualiser-select', { detail: { id: scene.id } }));
    });
    window.addEventListener('kefe-visualiser-select', event => {
      if (event.detail?.id !== scene.id) { view.hidden = true; setActive(false); }
    });
    document.addEventListener('visibilitychange', () => { last = null; });
    return {
      id: scene.id, canvas: () => canvas, setEnabled, setActive, setFit, prepareFrame,
      resetAudio: () => { energy = [0, 0, 0]; last = null; },
      isReady: () => shown() && drawn && !error,
      getState: () => ({ enabled: shown(), active, power: enabled, ready: drawn && !error, frameIndex, cachedSheets: cache.size, energy: energy.slice(), settings: { ...cfg }, error: error?.message || null })
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
