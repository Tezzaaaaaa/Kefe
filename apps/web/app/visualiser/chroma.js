/* KEFE Chromatic Orb — the reference-faithful CHROMA renderer on the shared editor
   audio graph and export compositor. No second player or microphone is created. */
(function () {
  'use strict';

  const ID = 'chroma';
  const initDebug = window.__kefeChromaInitDebug = { loaded: true, attempts: 0, last: 'script-loaded' };
  const CANVAS_ID = 'kefeChromaCanvas';
  const defaults = { reactivity: 1, flow: 1, distortion: 0.42, glow: 0, palette: 0, autoRotate: true };
  const paletteNames = ['Spectrum', 'Acid', 'Heat', 'Glacier'];
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  const cfg = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem('kefe.chroma.v1') || 'null');
    if (saved && typeof saved === 'object') {
      ['reactivity', 'flow'].forEach(key => { if (Number.isFinite(saved[key])) cfg[key] = clamp(saved[key], 0, 2); });
      ['distortion', 'glow'].forEach(key => { if (Number.isFinite(saved[key])) cfg[key] = clamp(saved[key]); });
      if (Number.isInteger(saved.palette) && saved.palette >= 0 && saved.palette < paletteNames.length) cfg.palette = saved.palette;
      if (typeof saved.autoRotate === 'boolean') cfg.autoRotate = saved.autoRotate;
    }
  } catch (_) { /* Storage is optional. */ }

  let stage, canvas, renderer, loop, tab, view, power, powerState, presetSet;
  let enabled = false, active = false, rendererError = null, wasOffline = false, mounted = false;
  let bins = null;
  const smooth = { bass: 0, mid: 0, high: 0, level: 0 };
  const scope = window.kefeResilience?.createScope?.();
  const shown = () => enabled && active && !rendererError;
  const persist = () => { try { localStorage.setItem('kefe.chroma.v1', JSON.stringify(cfg)); } catch (_) {} };

  function reportError(error, title, message) {
    rendererError = error || new Error('Chromatic Orb could not initialise');
    loop?.stop();
    syncPowerUI();
    window.kefeResilience?.panelError('visualiser', {
      id: 'chroma-renderer',
      title: title || 'Chromatic Orb could not start',
      message: message || 'The reference animation or graphics renderer could not be loaded. Retry or choose another visualiser.',
      retryLabel: 'Retry',
      onRetry() { window.location.reload(); },
      continueLabel: 'Continue with Lattice Drive',
      onContinue() { document.querySelector('[data-visualiser="lattice-drive"]')?.click(); },
    });
  }

  function audioSample(dt) {
    const graph = window.kefeAudioGraph;
    const analyser = graph?.analyser?.();
    const target = { bass: 0, mid: 0, high: 0, level: 0 };
    let audible = false;
    if (analyser) {
      if (!bins || bins.length !== analyser.frequencyBinCount) bins = new Uint8Array(analyser.frequencyBinCount);
      const result = graph?.readFrequencyData
        ? graph.readFrequencyData(bins)
        : (analyser.getByteFrequencyData(bins), { ok: true, reason: 'running' });
      const media = document.getElementById('kefeAudio');
      audible = !!result?.ok && (result.reason === 'offline' || !media || !media.paused);
      if (audible) {
        const sampleRate = graph?.context?.()?.sampleRate || analyser.context?.sampleRate || 48000;
        const hzPerBin = sampleRate / (analyser.fftSize || 2048);
        const band = (low, high) => {
          const start = Math.max(1, Math.floor(low / hzPerBin));
          const end = Math.min(bins.length - 1, Math.ceil(high / hzPerBin));
          let sum = 0;
          for (let i = start; i <= end; i += 1) sum += bins[i];
          return sum / Math.max(1, end - start + 1) / 255;
        };
        target.bass = clamp(band(35, 180) * 1.8);
        target.mid = clamp(band(180, 2200) * 2.25);
        target.high = clamp(band(2200, 10000) * 3.2);
        target.level = clamp(target.bass * 0.45 + target.mid * 0.4 + target.high * 0.15);
      }
    }
    Object.keys(smooth).forEach(key => {
      const tau = target[key] > smooth[key] ? 0.055 : 0.18;
      smooth[key] += (target[key] - smooth[key]) * (1 - Math.exp(-dt / tau));
    });
    return { ...smooth, active: audible };
  }

  function isReady() {
    return !!(renderer?.ready && renderer.activeCanvas?.width > 1 && renderer.activeCanvas?.height > 1
      && (renderer.mode === '2d' || (renderer.gl && !renderer.gl.isContextLost())));
  }

  function step(now) {
    if (!shown() || document.hidden) return false;
    if (window.kefeFrameGate && !window.kefeFrameGate(now)) return true;
    const offline = !!window.kefeResilience?.isOffline?.();
    if (offline && !wasOffline) {
      renderer.time = 0;
      renderer.lastTime = 0;
    }
    wasOffline = offline;
    const previous = renderer.lastTime || now;
    const dt = Math.min(0.1, Math.max(0.001, (now - previous) / 1000));
    renderer.render(now, audioSample(dt));
    return true;
  }

  function syncPowerUI() {
    if (!renderer) return;
    const visible = shown();
    renderer.canvas.style.display = renderer.mode === 'webgl' && visible ? 'block' : 'none';
    renderer.activeCanvas.style.display = visible ? 'block' : 'none';
    if (power) {
      power.disabled = !!rendererError;
      powerState.textContent = rendererError ? 'Unavailable' : (enabled ? 'On' : 'Off');
      power.classList.toggle('is-on', enabled && !rendererError);
      power.setAttribute('aria-checked', String(enabled && !rendererError));
    }
  }

  function sync() {
    if (shown()) {
      loop?.start();
    } else {
      loop?.stop();
    }
    syncPowerUI();
    window.dispatchEvent(new CustomEvent('kefe-chroma-change', { detail: { id: ID, enabled: shown(), power: enabled && !rendererError, active } }));
  }

  function setEnabled(value) {
    enabled = !!value;
    if (enabled) rendererError = null;
    sync();
  }

  function setActive(value) {
    active = !!value;
    sync();
  }

  function field(label, key, min, max, interval, format) {
    const wrap = document.createElement('label');
    wrap.className = 'kefe-visualiser-field';
    const head = document.createElement('span');
    const name = document.createElement('b');
    const output = document.createElement('output');
    const input = document.createElement('input');
    name.textContent = label;
    input.type = 'range';
    input.min = min;
    input.max = max;
    input.step = interval;
    input.value = cfg[key];
    output.textContent = format(cfg[key]);
    head.append(name, output);
    wrap.append(head, input);
    input.addEventListener('input', () => {
      cfg[key] = Number(input.value);
      output.textContent = format(cfg[key]);
      persist();
    });
    return wrap;
  }

  function init() {
    initDebug.attempts++;
    if (mounted || window.kefeChroma) { initDebug.last = 'already-mounted'; return; }
    const tabs = document.querySelector('.kefe-vis-tabs');
    const form = document.querySelector('.kefe-visualiser-form');
    stage = document.querySelector('.kefe-stage');
    if (!tabs || !form || !stage) { initDebug.last = `missing-mountpoints:${!tabs ? 'tabs ' : ''}${!form ? 'form ' : ''}${!stage ? 'stage' : ''}`.trim(); return; }
    if (!window.ChromaRenderer || !window.gifuct) {
      initDebug.last = `missing-dependencies:${!window.ChromaRenderer ? 'renderer ' : ''}${!window.gifuct ? 'gifuct' : ''}`.trim();
      reportError(new Error('Chromatic Orb dependencies are unavailable'));
      return;
    }

    document.getElementById(CANVAS_ID)?.remove();
    canvas = document.createElement('canvas');
    canvas.id = CANVAS_ID;
    canvas.setAttribute('aria-label', 'Chromatic Orb visualiser output');
    Object.assign(canvas.style, {
      position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'none',
      opacity: '0.95', zIndex: '2', pointerEvents: 'none', borderRadius: '0', mixBlendMode: 'screen',
    });
    stage.insertBefore(canvas, document.getElementById('kefeCanvas') || null);
    try {
      /* This editor scene is the original orb; the bloom lives on the CHROMA
         home page. Name the scene so the renderer loads the right reference. */
      renderer = new window.ChromaRenderer(canvas, cfg, { interactions: false, scene: 'orb' });
      if (renderer.activeCanvas !== canvas) {
        renderer.activeCanvas.id = 'kefeChromaFallbackCanvas';
        renderer.activeCanvas.setAttribute('aria-label', 'Chromatic Orb compatibility visualiser output');
        Object.assign(renderer.activeCanvas.style, canvas.style);
      }
    } catch (error) {
      initDebug.last = 'renderer-constructor-error'; initDebug.error = String(error?.stack || error);
      reportError(error);
      return;
    }

    loop = window.kefeResilience?.createRenderLoop
      ? window.kefeResilience.createRenderLoop(step, { onError: error => reportError(error, 'Chromatic Orb stopped rendering', 'A graphics error interrupted Chromatic Orb.') })
      : { start() {}, stop() {}, dispose() {} };

    view = document.createElement('section');
    view.className = 'kefe-vis-view kefe-chroma-view';
    view.id = 'kefeVisChromaView';
    view.hidden = true;
    const intro = document.createElement('p');
    intro.className = 'kefe-meta';
    intro.textContent = 'The original folded rainbow ribbons. Bass pulses, mids twist and highs light the edges.';
    view.appendChild(intro);
    const controls = document.createElement('div');
    controls.className = 'kefe-visualiser-control-group';
    const heading = document.createElement('div');
    heading.className = 'kefe-label';
    heading.textContent = 'Motion and colour';
    controls.appendChild(heading);
    controls.appendChild(field('Audio reactivity', 'reactivity', 0, 2, 0.01, value => value.toFixed(2) + '×'));
    controls.appendChild(field('Flow speed', 'flow', 0, 2, 0.01, value => value.toFixed(2) + '×'));
    controls.appendChild(field('Ribbon distortion', 'distortion', 0, 1, 0.01, value => Math.round(value * 100) + '%'));
    controls.appendChild(field('Edge glow', 'glow', 0, 1, 0.01, value => Math.round(value * 100) + '%'));
    const auto = document.createElement('label');
    auto.className = 'kefe-slow-light-auto';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = cfg.autoRotate;
    const autoCopy = document.createElement('span');
    autoCopy.textContent = 'Play the original ribbon loop';
    checkbox.addEventListener('change', () => { cfg.autoRotate = checkbox.checked; persist(); });
    auto.append(checkbox, autoCopy);
    controls.appendChild(auto);
    view.appendChild(controls);
    form.appendChild(view);

    power = document.createElement('button');
    power.type = 'button';
    power.className = 'kefe-btn kefe-switch kefe-vis-option-power';
    power.setAttribute('role', 'switch');
    power.setAttribute('aria-checked', 'false');
    power.setAttribute('aria-label', 'Chromatic Orb Visualiser');
    powerState = document.createElement('span');
    powerState.className = 'kefe-switch-state';
    powerState.textContent = 'Off';
    const track = document.createElement('span');
    track.className = 'kefe-switch-track';
    track.setAttribute('aria-hidden', 'true');
    track.appendChild(document.createElement('span'));
    track.firstChild.className = 'kefe-switch-thumb';
    power.append(powerState, track);
    power.addEventListener('click', event => { event.stopPropagation(); setEnabled(!enabled); });

    const presetRow = document.querySelector('#kefeVisualiserPresetRow') || document.querySelector('.kefe-visualiser-preset-row');
    presetSet = document.createElement('div');
    presetSet.className = 'kefe-visualiser-preset-set';
    presetSet.id = 'kefeChromaPresetSet';
    presetSet.hidden = true;
    const palette = document.createElement('div');
    palette.className = 'kefe-shader-vis-presets';
    paletteNames.forEach((name, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'kefe-btn' + (index === cfg.palette ? ' primary' : '');
      button.textContent = name;
      button.dataset.palette = String(index);
      button.setAttribute('aria-pressed', String(index === cfg.palette));
      button.addEventListener('click', () => {
        cfg.palette = index;
        palette.querySelectorAll('button').forEach((item, itemIndex) => {
          item.classList.toggle('primary', itemIndex === index);
          item.setAttribute('aria-pressed', String(itemIndex === index));
        });
        persist();
      });
      palette.appendChild(button);
    });
    presetSet.appendChild(palette);
    presetRow?.appendChild(presetSet);

    const tabsList = tabs.querySelector('[role="tablist"]') || tabs;
    tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'kefe-btn';
    tab.setAttribute('role', 'tab');
    tab.dataset.visualiser = ID;
    tab.dataset.icon = '◉';
    tab.setAttribute('aria-controls', view.id);
    tab.setAttribute('aria-selected', 'false');
    tab.setAttribute('aria-label', 'Chromatic Orb visualiser');
    tab.title = 'Chromatic Orb visualiser';
    tab.textContent = 'Chromatic Orb';
    const option = document.createElement('div');
    option.className = 'kefe-vis-option';
    option.append(tab, power);
    tabsList.appendChild(option);

    tab.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('kefe-visualiser-select', { detail: { id: ID } }));
      form.querySelectorAll('.kefe-vis-view').forEach(n => { n.hidden = n !== view; });
      tabs.querySelectorAll('.kefe-vis-option [role="tab"]').forEach(button => {
        const selected = button === tab;
        button.classList.toggle('primary', selected);
        button.setAttribute('aria-selected', String(selected));
      });
      if (presetRow) {
        presetRow.hidden = false;
        presetRow.querySelectorAll('.kefe-visualiser-preset-set').forEach(set => { set.hidden = set !== presetSet; });
      }
      const title = document.getElementById('kefeVisualiserHeading');
      const description = document.getElementById('kefeVisualiserDescription');
      if (title) title.textContent = 'Chromatic Orb';
      if (description) description.textContent = '';
      setActive(true);
    });
    const onSelect = event => {
      if (event.detail?.id !== ID) {
        active = false;
        view.hidden = true;
        presetSet.hidden = true;
        tab.classList.remove('primary');
        tab.setAttribute('aria-selected', 'false');
        sync();
      }
    };
    const onResize = () => { if (shown()) renderer.resize(); };
    const onReady = () => {
      rendererError = null;
      window.kefeResilience?.clearPanelError('visualiser', 'chroma-renderer');
      syncPowerUI();
    };
    const onRendererError = event => {
      if (shown()) reportError(new Error(event.detail || 'Chromatic Orb renderer failed'));
    };
    if (scope) {
      scope.on(window, 'kefe-visualiser-select', onSelect);
      scope.on(window, 'resize', onResize);
      scope.on(window, 'kefe-stage-resize', onResize);
      scope.on(window, 'chroma-renderer-ready', onReady);
      scope.on(window, 'chroma-renderer-message', onRendererError);
      scope.add(() => { loop?.dispose(); });
    } else {
      window.addEventListener('kefe-visualiser-select', onSelect);
      window.addEventListener('resize', onResize);
      window.addEventListener('kefe-stage-resize', onResize);
      window.addEventListener('chroma-renderer-ready', onReady);
      window.addEventListener('chroma-renderer-message', onRendererError);
    }
    tabsList.addEventListener('click', event => {
      const clicked = event.target.closest('[role="tab"]');
      if (clicked && clicked !== tab) {
        active = false;
        presetSet.hidden = true;
        sync();
      }
    });

    window.kefeChroma = {
      setEnabled,
      setActive,
      isReady,
      canvas: () => renderer.activeCanvas,
      canvases: () => [renderer.canvas, renderer.activeCanvas].filter((item, index, all) => item && all.indexOf(item) === index),
      getState: () => ({
        enabled: shown(), power: enabled && !rendererError, active, ready: isReady(),
        frames: renderer.frames.length, duration: renderer.duration, frameIndex: renderer.frameIndex,
        time: renderer.time, settings: { ...cfg },
      }),
    };
    syncPowerUI();
    mounted = true;
    initDebug.last = 'mounted';
  }

  if (document.readyState !== 'loading') init();
  document.addEventListener('DOMContentLoaded', init, { once: true });
  window.addEventListener('load', init, { once: true });
  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('[data-workspace-tab="audio-visuals"]')) { initDebug.lastEvent = 'workspace-click'; requestAnimationFrame(init); }
  }, true);
})();
