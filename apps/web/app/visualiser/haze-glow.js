/* KEFE Haze Glow — audio-reactive gradient visualiser.
   The look is the Hazeglow generator configuration shared with this task
   (pill · seed 1 · dusk palette · grain 0.3 · drift, from hazeglow.dev/generator),
   rendered by the vendored MIT hazeglow WebGL2 core in app/vendor/hazeglow/.
   The engine wires that core into KEFE's shared audio graph, render-loop
   scheduler, gallery and export compositor. The core is a real ES module, so it
   is fetched with a dynamic import() while this file stays a classic script. */
(function () {
  'use strict';

  const script = document.currentScript;
  const moduleBase = (script && script.src) || new URL('./app/visualiser/', document.baseURI).href;
  /* app/visualiser/haze-glow.js → app/vendor/hazeglow/core.mjs */
  const coreUrl = new URL('../vendor/hazeglow/core.mjs', moduleBase).href;
  let corePromise = null;
  function loadCore() {
    if (!corePromise) {
      corePromise = import(coreUrl).then(
        module => module,
        error => { corePromise = null; throw error; }
      );
    }
    return corePromise;
  }

  /* The exact configuration from the shared generator link. parseConfig in the
     vendored core normalizes it; these values are already inside every range. */
  const GENERATOR = {
    version: 1, seed: 1, shape: 'pill', center: [0.5, 0.42], size: [0.86, 0.6],
    roundness: 0.7, softness: 0.5, rotation: 0, rampDirection: 0.9, angle: 90,
    warp: 0.06, warpScale: 1,
    palette: ['#6a3df5', '#35aef2', '#c9a0e8', '#f59a22', '#3a5cf5', '#5a28e8'],
    background: '#000000', mesh: [], grain: 0.3, motion: 'drift', speed: 1,
    loop: 0, hover: 0, hoverMode: 'pull', effect: 'none', effectSize: 8, effectAmount: 0.5
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const cfg = { sensitivity: 1, speed: 1, grain: GENERATOR.grain, softness: GENERATOR.softness };
  try {
    const saved = JSON.parse(localStorage.getItem('kefe.hazeGlow.v1') || 'null');
    if (Number.isFinite(saved?.sensitivity)) cfg.sensitivity = clamp(saved.sensitivity, 0, 2);
    if (Number.isFinite(saved?.speed)) cfg.speed = clamp(saved.speed, 0.25, 2);
    if (Number.isFinite(saved?.grain)) cfg.grain = clamp(saved.grain, 0, 1);
    if (Number.isFinite(saved?.softness)) cfg.softness = clamp(saved.softness, 0, 1);
  } catch (_) { /* Storage may be unavailable. */ }

  let stage, canvas, loop, ui, core = null, renderer = null, supported = null, contextLost = false;
  let enabled = false, active = false, error = null, last = 0, time = 0, statusText = '';
  let energy = [0, 0, 0], spectrum = null, peaks = [0.15, 0.15, 0.15];

  function persist() { try { localStorage.setItem('kefe.hazeGlow.v1', JSON.stringify(cfg)); } catch (_) {} }
  function shown() { return enabled && active && !error && supported !== false && !contextLost; }

  /* Shared audio graph: normalised bass / mids / highs, same bands as Lattice Drive. */
  function readAudio(dt) {
    const graph = window.kefeAudioGraph, analyser = graph?.analyser?.();
    const player = document.getElementById('kefeAudio');
    let raw = [0, 0, 0], hasAudio = !!(player && !player.paused) || !!(graph?.status?.().state === 'offline');
    if (analyser) {
      if (!spectrum || spectrum.length !== analyser.frequencyBinCount) spectrum = new Uint8Array(analyser.frequencyBinCount);
      const result = graph.readFrequencyData?.(spectrum);
      if (result?.ok) {
        const hz = (graph.context?.()?.sampleRate || 48000) / (analyser.fftSize || 2048);
        const band = (lo, hi) => {
          const a = Math.max(1, Math.floor(lo / hz)), b = Math.min(spectrum.length - 1, Math.ceil(hi / hz));
          let sum = 0; for (let i = a; i <= b; i++) sum += spectrum[i];
          return sum / (Math.max(1, b - a + 1) * 255);
        };
        raw = [band(30, 150), band(150, 2000), band(2000, 9000)]; hasAudio = true;
      } else hasAudio = false;
    } else hasAudio = false;
    raw.forEach((v, i) => {
      peaks[i] = Math.max(v, peaks[i] * Math.exp(-dt * 0.35), 0.08);
      raw[i] = hasAudio ? Math.pow(clamp(v / peaks[i], 0, 1), 1.35) : 0;
    });
    energy = energy.map((v, i) => v + (raw[i] - v) * Math.min(1, (raw[i] > v ? 0.9 : 0.22) * dt * 60));
  }

  /* Per-frame config: the generator look plus a gentle audio response.
     Bass swells the pill, quickens the drift and deepens the warp; mids soften
     the edge and sway the ramp; highs lift the grain. */
  function frameConfig() {
    const react = cfg.sensitivity * (reduced ? 0.35 : 1);
    const bass = energy[0], mids = energy[1], highs = energy[2];
    return Object.assign({}, GENERATOR, {
      grain: clamp(cfg.grain + highs * 0.35 * react, 0, 1),
      softness: clamp(cfg.softness + mids * 0.14 * react, 0, 1),
      warp: clamp(GENERATOR.warp + bass * 0.12 * react, 0, 1),
      size: [
        clamp(GENERATOR.size[0] * (1 + bass * 0.05 * react), 0, 1.5),
        clamp(GENERATOR.size[1] * (1 + bass * 0.09 * react), 0, 1.5)
      ],
      angle: ((GENERATOR.angle + Math.sin(time * 0.6) * 16 * mids * react) % 360 + 360) % 360
    });
  }

  function resize() {
    if (!canvas || !stage || !renderer) return false;
    const r = stage.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d));
    if (canvas.width === w && canvas.height === h) return true;
    renderer.resize(w, h);
    return true;
  }

  function createRenderer() {
    if (renderer || error || supported === false) return;
    try {
      renderer = core.createRenderer(canvas);
    } catch (err) {
      renderer = null; error = err;
      setStatus('Haze Glow could not start graphics: ' + (err && err.message ? err.message : err));
      syncUI(); return;
    }
    if (!renderer) {
      supported = false;
      setStatus('WebGL2 is unavailable on this device, so Haze Glow cannot draw. Choose another visualiser.');
      syncUI(); return;
    }
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    renderer.ready.then(ok => {
      supported = !!ok;
      setStatus(ok ? '' : 'This device could not compile the WebGL2 gradient shaders. Choose another visualiser.');
      syncUI();
      if (ok && shown()) start();
    }).catch(() => {
      supported = false;
      setStatus('This device could not start the WebGL2 gradient renderer.');
      syncUI();
    });
    resize();
    if (shown()) { last = 0; loop?.start(); }
  }

  function onContextLost(event) {
    event.preventDefault();
    contextLost = true;
    loop?.stop();
    setStatus('Graphics context lost. It restores when the browser is ready.');
    syncUI();
  }
  function onContextRestored() {
    contextLost = false;
    setStatus('');
    resize();
    syncUI();
    if (shown()) { last = 0; loop?.start(); }
  }

  function ensureRenderer() {
    if (renderer || error || supported === false) return;
    if (!core) {
      setStatus('Loading gradient renderer…');
      loadCore().then(module => {
        core = module;
        createRenderer();
        if (shown()) start();
      }).catch(err => {
        error = err instanceof Error ? err : new Error(String(err));
        setStatus('Gradient renderer failed to load: ' + error.message);
        syncUI();
      });
      return;
    }
    createRenderer();
  }

  function step(now) {
    if (!shown() || document.hidden || !renderer) return false;
    if (window.kefeFrameGate && !window.kefeFrameGate(now)) return true;
    if (!resize()) return true;
    const dt = Math.min(0.05, Math.max(0, (now - (last || now)) / 1000));
    last = now;
    readAudio(dt);
    /* The hazeglow clock advances in speed-scaled seconds, like the React wrapper. */
    time += dt * cfg.speed * (1 + energy[0] * 0.85 * cfg.sensitivity * (reduced ? 0.35 : 1));
    renderer.render(frameConfig(), time);
    ui?.meterBars.forEach((bar, i) => { bar.style.width = Math.round(energy[i] * 100) + '%'; });
    return true;
  }

  function setStatus(text) {
    statusText = text || '';
    if (ui) ui.status.textContent = statusText;
  }

  function field(label, key, min, max, stepSize, format) {
    const wrap = document.createElement('label'); wrap.className = 'kefe-visualiser-field';
    const head = document.createElement('span'), name = document.createElement('b'), out = document.createElement('output'), input = document.createElement('input');
    name.textContent = label; input.type = 'range'; input.min = min; input.max = max; input.step = stepSize; input.value = cfg[key];
    input.setAttribute('aria-label', label);
    const update = () => { out.textContent = format(cfg[key]); input.value = cfg[key]; };
    out.textContent = format(cfg[key]); head.append(name, out); wrap.append(head, input);
    input.addEventListener('input', () => { cfg[key] = Number(input.value); update(); persist(); });
    return { wrap, input, out, update };
  }
  function group(title, children) {
    const g = document.createElement('div'); g.className = 'kefe-visualiser-control-group';
    const h = document.createElement('div'); h.className = 'kefe-label'; h.textContent = title; g.appendChild(h);
    children.forEach(x => g.appendChild(x)); return g;
  }
  function chip(text, action) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'kefe-btn'; b.textContent = text; b.addEventListener('click', action); return b;
  }

  function init() {
    const nav = document.querySelector('.kefe-vis-tabs'), form = document.querySelector('.kefe-visualiser-form'); stage = document.querySelector('.kefe-stage');
    if (!nav || !form || !stage) { console.error('[KEFE Haze Glow] Editor mount points missing.'); return; }
    canvas = document.createElement('canvas'); canvas.id = 'kefeHazeGlowCanvas';
    canvas.setAttribute('aria-label', 'Audio reactive grainy gradient visualiser');
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'none', opacity: '1', zIndex: '2', pointerEvents: 'none' });
    stage.insertBefore(canvas, document.getElementById('kefeCanvas') || null);

    const view = document.createElement('section');
    view.className = 'kefe-vis-view kefe-haze-glow-view'; view.id = 'kefeVisHazeGlowView'; view.hidden = true;
    const intro = document.createElement('p'); intro.className = 'kefe-meta';
    intro.textContent = 'The linked Hazeglow generator gradient — a grainy dusk pill on black — drifting with the track. Bass swells the pill and quickens the drift, mids soften its edge, highs lift the grain.';
    const status = document.createElement('p'); status.className = 'kefe-meta'; status.setAttribute('role', 'status');
    status.textContent = statusText;
    view.append(intro);

    const fields = {};
    const sound = [
      ['sensitivity', 'Audio response', 0, 2, 0.01, v => Math.round(v * 100) + '%'],
      ['speed', 'Drift speed', 0.25, 2, 0.01, v => v.toFixed(2) + '×']
    ].map(([key, label, min, max, stepSize, fmt]) => { const f = field(label, key, min, max, stepSize, fmt); fields[key] = f; return f.wrap; });
    const surface = [
      ['grain', 'Grain', 0, 1, 0.01, v => Math.round(v * 100) + '%'],
      ['softness', 'Softness', 0, 1, 0.01, v => Math.round(v * 100) + '%']
    ].map(([key, label, min, max, stepSize, fmt]) => { const f = field(label, key, min, max, stepSize, fmt); fields[key] = f; return f.wrap; });
    const reset = chip('Reset to generator link', () => {
      Object.assign(cfg, { sensitivity: 1, speed: 1, grain: GENERATOR.grain, softness: GENERATOR.softness });
      Object.values(fields).forEach(f => f.update());
      time = 0; persist();
    });
    const meters = document.createElement('div'); meters.style.cssText = 'display:grid;gap:8px';
    const meterBars = ['Bass', 'Mids', 'Highs'].map(label => {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:54px minmax(0,1fr);gap:10px;align-items:center;font-size:11px;color:var(--muted)';
      const name = document.createElement('span'); name.textContent = label;
      const meterTrack = document.createElement('i'); meterTrack.style.cssText = 'display:block;height:6px;border-radius:3px;background:var(--line);overflow:hidden';
      const bar = document.createElement('b'); bar.style.cssText = 'display:block;height:100%;width:0;background:var(--accent);border-radius:3px;transition:width .08s linear';
      meterTrack.appendChild(bar); row.append(name, meterTrack); meters.appendChild(row);
      return bar;
    });
    view.append(group('Drift', sound), group('Surface', [...surface, reset]), group('Signal', [meters]), status);
    form.appendChild(view);

    const power = document.createElement('button'); power.type = 'button'; power.className = 'kefe-btn kefe-switch kefe-vis-option-power';
    power.setAttribute('role', 'switch'); power.setAttribute('aria-checked', 'false'); power.setAttribute('aria-label', 'Haze Glow visualiser');
    const state = document.createElement('span'); state.className = 'kefe-switch-state'; state.textContent = 'Off';
    const track = document.createElement('span'); track.className = 'kefe-switch-track'; track.setAttribute('aria-hidden', 'true');
    const thumb = document.createElement('span'); thumb.className = 'kefe-switch-thumb'; track.appendChild(thumb);
    power.append(state, track);
    power.addEventListener('click', e => { e.stopPropagation(); setEnabled(!enabled); });

    const tab = document.createElement('button'); tab.type = 'button'; tab.className = 'kefe-btn';
    tab.setAttribute('role', 'tab'); tab.dataset.visualiser = 'haze-glow'; tab.dataset.icon = '◍';
    tab.setAttribute('aria-controls', view.id); tab.setAttribute('aria-label', 'Haze Glow visualiser');
    tab.title = 'Haze Glow visualiser'; tab.textContent = 'Haze Glow'; tab.setAttribute('aria-selected', 'false');
    const option = document.createElement('div'); option.className = 'kefe-vis-option'; option.append(tab, power); nav.appendChild(option);

    tab.addEventListener('click', () => {
      form.querySelectorAll('.kefe-vis-view').forEach(v => { v.hidden = v !== view; });
      nav.querySelectorAll('.kefe-vis-option [role="tab"]').forEach(b => { const selected = b === tab; b.classList.toggle('primary', selected); b.setAttribute('aria-selected', String(selected)); });
      const heading = document.getElementById('kefeVisualiserHeading'), description = document.getElementById('kefeVisualiserDescription');
      if (heading) heading.textContent = 'Haze Glow'; if (description) description.textContent = '';
      const row = document.querySelector('.kefe-visualiser-preset-row'); if (row) row.hidden = true;
      setActive(true); window.dispatchEvent(new CustomEvent('kefe-visualiser-select', { detail: { id: 'haze-glow' } }));
    });
    function onSelect(event) { if (event.detail?.id === 'haze-glow') return; view.hidden = true; setActive(false); }
    window.addEventListener('kefe-visualiser-select', onSelect);
    window.addEventListener('resize', resize); window.addEventListener('kefe-stage-resize', resize);
    /* The shared loop scheduler resumes its own loops on focus; restart ours too in case
       the engine was enabled while the tab was hidden and no loop was running yet. */
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && shown() && renderer) { last = 0; loop?.start(); }
    });

    ui = { power, state, status, fields, meterBars };
    loop = window.kefeResilience?.createRenderLoop?.(step, { onError: err => { error = err; setEnabled(false); console.error('[KEFE Haze Glow render]', err); } }) || null;
    /* Warm the module import without opening a WebGL context. */
    loadCore().then(module => { core = module; if (shown()) start(); }).catch(() => {});
    syncUI();

    window.kefeHazeGlow = {
      setEnabled, setActive,
      isReady: () => !!(renderer && supported === true && !contextLost && canvas && canvas.width > 1 && canvas.height > 1),
      getState: () => ({
        enabled: shown() && supported !== false,
        power: enabled && !error && supported !== false,
        active, ready: !!(renderer && supported === true && !contextLost),
        settings: { ...cfg }
      }),
      canvas: () => canvas
    };
  }

  function syncUI() {
    if (canvas) canvas.style.display = shown() ? 'block' : 'none';
    if (ui) {
      const unavailable = !!error || supported === false;
      ui.power.disabled = unavailable;
      ui.state.textContent = unavailable ? 'Unavailable' : (enabled ? 'On' : 'Off');
      ui.power.classList.toggle('is-on', enabled && !unavailable);
      ui.power.setAttribute('aria-checked', String(enabled && !unavailable));
    }
  }
  function start() {
    if (!shown()) return;
    if (!renderer) ensureRenderer();
    if (document.hidden || !renderer) return;
    last = 0; loop?.start();
  }
  function setEnabled(value) {
    enabled = !!value;
    if (enabled && !error) start(); else loop?.stop();
    syncUI();
  }
  function setActive(value) {
    active = !!value;
    if (shown()) start(); else loop?.stop();
    syncUI();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
