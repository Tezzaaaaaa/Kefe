/* KEFE base-motion — four visualisers built on the user-supplied base images in
   app/visualiser/bases/. Each scene keeps the supplied artwork as the visual and
   adds a treatment on top: reeded-glass refraction, breathing grain, a pulsing
   sphere grid or a flowing ribbon warp. Uses KEFE's shared audio graph, render
   loop scheduler, gallery and export compositor. */
(function () {
  'use strict';

  const script = document.currentScript;
  const base = new URL('./bases/', (script && script.src) || new URL('./app/visualiser/', document.baseURI).href);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const scenes = [
    {
      id: 'fluted-glow', name: 'Fluted Glow', icon: '▮', file: 'fluted-glow.jpg', canvasId: 'kefeFlutedGlowCanvas',
      paint: paintFluted,
      intro: 'Warm light reeded through irregular vertical glass strips. Bass widens the refraction, mids slide the glow behind the glass and highs catch the flute edges.'
    },
    {
      id: 'grain-bands', name: 'Grain Bands', icon: '▨', file: 'grain-bands.jpg', canvasId: 'kefeGrainBandsCanvas',
      paint: paintBands,
      intro: 'Grainy diagonal colour bands over a cream glow. Bass breathes the frame, mids lift the exposure and highs stir live grain across the bands.'
    },
    {
      id: 'sphere-grid', name: 'Sphere Grid', icon: '⊙', file: 'sphere-grid.jpg', canvasId: 'kefeSphereGridCanvas',
      paint: paintSpheres,
      intro: 'A grid of glossy spheres on black. Bass swells them in travelling waves and mids ripple their highlights.'
    },
    {
      id: 'serpentine', name: 'Serpentine', icon: '〰', file: 'serpentine.jpg', canvasId: 'kefeSerpentineCanvas',
      paint: paintSerpentine,
      intro: 'Rainbow serpent ribbons on a dark ground. Mids widen the sway, bass quickens the flow and highs add a fine ripple.'
    }
  ];

  function mulberry32(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* Irregular flute widths: thin bright reeds between wide dark panels, like the base image. */
  const FLUTES = (() => {
    const rand = mulberry32(1), widths = [];
    let total = 0;
    while (total < 1) {
      const r = rand();
      const w = r < 0.35 ? 0.014 + rand() * 0.02 : 0.045 + rand() * 0.075;
      const take = Math.min(w, 1 - total);
      widths.push(take); total += take;
    }
    return widths;
  })();

  function fitted(imgW, imgH, W, H, fit, inflate) {
    const scale = (fit === 'cover' ? Math.max : Math.min)(W / imgW, H / imgH) * (inflate || 1);
    const w = imgW * scale, h = imgH * scale;
    return { x: (W - w) / 2, y: (H - h) / 2, w, h };
  }
  function dims(img) {
    return [img.naturalWidth || img.width || 0, img.naturalHeight || img.height || 0];
  }

  /* 1 — Reeded glass: every flute samples the base image with its own displacement. */
  function paintFluted(ctx, img, W, H, t, energy, fit, reduced) {
    const [iw, ih] = dims(img); if (!iw || !ih) return;
    const react = reduced ? 0.35 : 1;
    const rect = fitted(iw, ih, W, H, fit, 1.05);
    const amp = W * (0.0045 + energy[0] * 0.021 * react);
    const vAmp = W * (0.0016 + energy[1] * 0.0075 * react);
    const phase = t * 0.55;
    const edge = Math.max(1, Math.round(W / 900));
    const edgeGlow = 0.05 + energy[2] * 0.32 * react;
    const rectRight = rect.x + rect.w, rectBottom = rect.y + rect.h;
    let x = 0;
    for (const col of FLUTES) {
      const cw = col * W;
      const dx0 = Math.max(0, Math.round(x)), dx1 = Math.min(W, Math.round(x + cw));
      if (dx1 > dx0) {
        const cx = (x + cw * 0.5) / W;
        const shift = Math.sin(cx * 7.5 - phase) * amp + Math.sin(cx * 17 + phase * 0.6) * amp * 0.35;
        const vshift = Math.sin(cx * 11 + phase * 0.8) * vAmp;
        const sx0 = Math.max(dx0, Math.ceil(rect.x)), sx1 = Math.min(dx1, Math.floor(rectRight));
        const sy0 = Math.max(0, Math.ceil(rect.y)), sy1 = Math.min(H, Math.floor(rectBottom));
        if (sx1 > sx0 && sy1 > sy0) {
          let sw = Math.min((sx1 - sx0) / rect.w * iw, iw);
          let sx = clamp((sx0 + shift - rect.x) / rect.w * iw, 0, iw - sw);
          let sh = Math.min((sy1 - sy0) / rect.h * ih, ih);
          let sy = clamp((sy0 + vshift - rect.y) / rect.h * ih, 0, ih - sh);
          ctx.drawImage(img, sx, sy, sw, sh, sx0, sy0, sx1 - sx0, sy1 - sy0);
          if (edgeGlow > 0.02) {
            ctx.fillStyle = 'rgba(255,236,210,' + edgeGlow.toFixed(3) + ')';
            ctx.fillRect(sx0, sy0, edge, sy1 - sy0);
          }
        }
      }
      x += cw;
    }
  }

  /* 2 — The still bands breathe and float, with live grain over the baked grain. */
  let grainSource = null;
  function grainTile() {
    if (grainSource) return grainSource;
    const tile = document.createElement('canvas');
    tile.width = tile.height = 96;
    const tctx = tile.getContext && tile.getContext('2d');
    if (!tctx || !tctx.createImageData) return null;
    const data = tctx.createImageData(96, 96);
    for (let i = 0; i < data.data.length; i += 4) {
      const v = 64 + Math.random() * 128;
      data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
      data.data[i + 3] = 255;
    }
    tctx.putImageData(data, 0, 0);
    grainSource = tile;
    return tile;
  }
  function paintBands(ctx, img, W, H, t, energy, fit, reduced) {
    const [iw, ih] = dims(img); if (!iw || !ih) return;
    const react = reduced ? 0.35 : 1;
    const rect = fitted(iw, ih, W, H, fit, 1.06);
    const breathe = 1 + energy[0] * 0.035 * react + Math.sin(t * 0.5) * 0.006;
    const fx = Math.sin(t * 0.13) * W * 0.006, fy = Math.cos(t * 0.1) * H * 0.006;
    const dw = rect.w * breathe, dh = rect.h * breathe;
    const dx = (W - dw) / 2 + fx, dy = (H - dh) / 2 + fy;
    const bright = 1 + energy[1] * 0.16 * react;
    if (bright > 1.005) ctx.filter = 'brightness(' + bright.toFixed(3) + ')';
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.filter = 'none';
    const tile = grainTile();
    const pattern = tile && ctx.createPattern ? ctx.createPattern(tile, 'repeat') : null;
    if (pattern) {
      const alpha = 0.05 + energy[2] * 0.1 * react;
      const ox = -Math.floor(Math.random() * tile.width), oy = -Math.floor(Math.random() * tile.height);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = 'overlay';
      ctx.translate(ox, oy);
      ctx.fillStyle = pattern;
      ctx.fillRect(-tile.width, -tile.height, W + tile.width * 2, H + tile.height * 2);
      ctx.restore();
    }
  }

  /* 3 — The sphere grid swells in travelling waves with bass, highlights ripple with mids. */
  function paintSpheres(ctx, img, W, H, t, energy, fit, reduced) {
    const [iw, ih] = dims(img); if (!iw || !ih) return;
    const react = reduced ? 0.35 : 1;
    const rect = fitted(iw, ih, W, H, fit, 1);
    const cols = 4, rows = 8;
    const cw = rect.w / cols, ch = rect.h / rows;
    const sw = iw / cols, sh = ih / rows;
    const bass = energy[0] * react, mids = energy[1] * react;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const phase = Math.sin(t * 1.4 - c * 0.8 - r * 0.5);
        const grow = 1 + (0.012 + bass * 0.05) * (0.5 + 0.5 * phase);
        const cx = rect.x + c * cw, cy = rect.y + r * ch;
        const dw = cw * grow, dh = ch * grow;
        const dx = cx - (dw - cw) / 2, dy = cy - (dh - ch) / 2;
        const sx = c * sw, sy = r * sh;
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
        const glow = mids * (0.5 + 0.5 * Math.sin(t * 2.2 + r * 0.85 + c * 0.55)) * 0.4;
        if (glow > 0.02) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(0.5, glow);
          ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
      }
    }
  }

  /* 4 — Row-slice warp: the serpentine ribbons sway, with a fine ripple on top. */
  function paintSerpentine(ctx, img, W, H, t, energy, fit, reduced) {
    const [iw, ih] = dims(img); if (!iw || !ih) return;
    const react = reduced ? 0.35 : 1;
    const rect = fitted(iw, ih, W, H, fit, 1.14);
    const mids = energy[1] * react, highs = energy[2] * react, bass = energy[0] * react;
    const amp = H * (0.006 + mids * 0.03);
    const ripple = 1.5 + highs * 5;
    const phaseSpeed = 0.7 + bass * 1.4;
    const x0 = Math.max(0, Math.ceil(rect.x)), x1 = Math.min(W, Math.floor(rect.x + rect.w));
    if (x1 <= x0) return;
    const srcW = Math.min((x1 - x0) / rect.w * iw, iw);
    const maxSx = Math.max(0, iw - srcW);
    const yStart = Math.max(0, Math.floor(rect.y)), yEnd = Math.min(H, Math.ceil(rect.y + rect.h));
    const slice = Math.max(2, Math.round(H / 260));
    for (let y = yStart; y < yEnd; y += slice) {
      const h = Math.min(slice, yEnd - y);
      const fy = (y + h * 0.5) / H;
      const off = Math.sin(fy * 6 + t * phaseSpeed) * amp + Math.sin(fy * 21 - t * phaseSpeed * 1.6) * ripple;
      const sx = clamp(((x0 - rect.x) - off) / rect.w * iw, 0, maxSx);
      let sy = (y - rect.y) / rect.h * ih;
      let sh = h / rect.h * ih;
      sh = Math.min(sh, ih);
      sy = clamp(sy, 0, ih - sh);
      ctx.drawImage(img, sx, sy, srcW, sh, x0, y, x1 - x0, h);
    }
  }

  function init() {
    const nav = document.querySelector('.kefe-vis-tabs'), form = document.querySelector('.kefe-visualiser-form');
    const stage = document.querySelector('.kefe-stage');
    if (!nav || !form || !stage) { console.error('[KEFE base-motion] Editor mount points missing.'); return; }
    const engines = scenes.map(scene => mount(scene, stage, nav, form));
    window.kefeBaseMotion = {
      current: () => engines.find(engine => engine.getState().enabled) || null,
      engines: () => engines.slice()
    };
  }

  function mount(scene, stage, nav, form) {
    const cfg = { sensitivity: 1, speed: 1, fit: 'contain' };
    const key = 'kefe.baseMotion.' + scene.id + '.v1';
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (Number.isFinite(saved?.sensitivity)) cfg.sensitivity = clamp(saved.sensitivity, 0, 2);
      if (Number.isFinite(saved?.speed)) cfg.speed = clamp(saved.speed, 0.25, 2);
      if (saved?.fit === 'cover') cfg.fit = 'cover';
    } catch (_) { /* Storage may be unavailable. */ }
    const persist = () => { try { localStorage.setItem(key, JSON.stringify(cfg)); } catch (_) {} };
    let active = false, enabled = false, error = null, image = null, pending = null;
    let last = null, idleTime = 0, drawn = false, generation = 0;
    let energy = [0, 0, 0], spectrum = null;

    const canvas = document.createElement('canvas');
    canvas.id = scene.canvasId;
    canvas.dataset.baseVisualiser = scene.id;
    canvas.setAttribute('aria-label', scene.name + ' audio reactive visualiser');
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'none', zIndex: '2', pointerEvents: 'none' });
    stage.insertBefore(canvas, document.getElementById('kefeCanvas') || null);
    const ctx = canvas.getContext('2d', { alpha: false });

    const view = document.createElement('section');
    view.className = 'kefe-vis-view'; view.id = 'kefeVis-' + scene.id; view.hidden = true;
    const intro = document.createElement('p'); intro.className = 'kefe-meta'; intro.textContent = scene.intro;
    const status = document.createElement('p'); status.className = 'kefe-meta'; status.setAttribute('role', 'status');
    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'kefe-btn';
    retry.textContent = 'Retry base image'; retry.hidden = true;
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
    slider('Audio response', 'sensitivity', 0, 2, 0.01, n => Math.round(n * 100) + '%');
    slider('Playback speed', 'speed', 0.25, 2, 0.01, n => n.toFixed(2) + '×');
    const fitLabel = document.createElement('label'); fitLabel.className = 'kefe-visualiser-field'; fitLabel.textContent = 'Framing';
    const fit = document.createElement('select'); fit.id = scene.id + '-fit'; fit.setAttribute('aria-label', 'Framing');
    for (const [value, text] of [['contain', 'Original — entire image'], ['cover', 'Fill — crop to canvas']]) {
      const option = document.createElement('option'); option.value = value; option.textContent = text; fit.append(option);
    }
    fit.value = cfg.fit; fit.addEventListener('change', () => { setFit(fit.value); }); fitLabel.append(fit);
    view.append(fitLabel, status, retry);
    form.appendChild(view);

    const power = document.createElement('button'); power.type = 'button'; power.className = 'kefe-btn kefe-switch kefe-vis-option-power';
    power.setAttribute('role', 'switch'); power.setAttribute('aria-checked', 'false'); power.setAttribute('aria-label', scene.name + ' visualiser');
    const powerText = document.createElement('span'); powerText.className = 'kefe-switch-state'; powerText.textContent = 'Off';
    const track = document.createElement('span'); track.className = 'kefe-switch-track'; track.setAttribute('aria-hidden', 'true');
    const thumb = document.createElement('span'); thumb.className = 'kefe-switch-thumb'; track.append(thumb); power.append(powerText, track);
    power.addEventListener('click', event => { event.stopPropagation(); setEnabled(!enabled); });

    const tab = document.createElement('button'); tab.type = 'button'; tab.className = 'kefe-btn'; tab.textContent = scene.name;
    tab.dataset.visualiser = scene.id; tab.dataset.icon = scene.icon; tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', 'false'); tab.setAttribute('aria-controls', view.id);
    tab.setAttribute('aria-label', scene.name + ' visualiser'); tab.title = scene.name + ' visualiser';
    const option = document.createElement('div'); option.className = 'kefe-vis-option'; option.append(tab, power); nav.append(option);

    const shown = () => active && enabled && !error;
    function syncUI() {
      canvas.style.display = shown() ? 'block' : 'none';
      power.setAttribute('aria-checked', String(enabled)); power.classList.toggle('is-on', enabled);
      powerText.textContent = enabled ? 'On' : 'Off';
    }
    function fail(err) {
      if (!shown()) return;
      error = err; status.textContent = scene.name + ' unavailable: ' + err.message; retry.hidden = false;
      window.kefeResilience?.panelError?.('visualiser', {
        id: scene.id + '-base', title: scene.name + ' could not load', message: err.message,
        retryLabel: 'Retry', onRetry: () => { error = null; begin(); }
      });
    }
    function loadImage() {
      if (image) return Promise.resolve(image);
      if (pending) return pending;
      const img = new Image(); img.decoding = 'async';
      pending = new Promise((resolve, reject) => {
        img.onload = () => { image = img; resolve(img); };
        img.onerror = () => { pending = null; reject(new Error('Could not load the ' + scene.name + ' base image. Check your connection and retry.')); };
        img.src = new URL(scene.file, base).href;
      });
      return pending;
    }
    function readAudio(dt) {
      const graph = window.kefeAudioGraph, analyser = graph?.analyser?.();
      const audio = document.getElementById('kefeAudio');
      const offline = window.kefeResilience?.isOffline?.() || graph?.status?.().state === 'offline';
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
    function paint() {
      const rect = stage.getBoundingClientRect(); if (rect.width < 2 || rect.height < 2) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, width, height);
      const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      ctx.save();
      try { scene.paint(ctx, image, width, height, idleTime, energy, cfg.fit, reduced); }
      finally {
        ctx.restore();
        ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
      drawn = true;
    }
    async function begin() {
      if (!shown()) return;
      const token = ++generation;
      status.textContent = 'Loading base image…'; retry.hidden = true;
      try {
        if (!ctx) throw new Error('Canvas rendering is unavailable in this browser.');
        await loadImage();
        if (token !== generation || !shown()) return;
        error = null;
        const [iw, ih] = dims(image);
        status.textContent = iw + ' × ' + ih + ' base image · audio-reactive';
        window.kefeResilience?.clearPanelError?.('visualiser', scene.id + '-base');
        last = null; paint(); loop?.start();
      } catch (err) { if (token === generation && shown()) fail(err); }
    }
    function step(now) {
      if (!shown()) return false;
      if (window.kefeFrameGate && !window.kefeFrameGate(now)) return true;
      const dt = last === null ? 0 : clamp((now - last) / 1000, 0, 0.1);
      last = now; idleTime += dt * cfg.speed;
      if (!image || error) return true;
      readAudio(dt); paint();
      return true;
    }
    const loop = window.kefeResilience?.createRenderLoop?.(step, { onError: fail });
    function stop() {
      loop?.stop(); last = null; energy = [0, 0, 0]; drawn = false;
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
      if (shown() && image) { last = null; paint(); }
    }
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
    syncUI();
    return {
      id: scene.id, canvas: () => canvas, setEnabled, setActive, setFit,
      isReady: () => shown() && drawn && !error,
      getState: () => ({
        enabled: shown(), active, power: enabled, ready: drawn && !error,
        settings: { ...cfg }, error: error?.message || null
      })
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
