/* KEFE Film Grain Overlay — shared animated analog-film treatment.
   Paints deterministic 24 fps grain, flicker, dust, scratches, warmth and a vignette
   over the composite. Used by the preview overlay and by offline/online exports. */
(function () {
  'use strict';

  var KEY = 'kefe.filmgrain.overlay.v1';
  var DEFAULTS = {
    on: false,
    intensity: 55,
    flicker: 35,
    scratches: 45,
    warmth: 32,
    vignette: 48
  };
  var clamp = function (value, min, max) {
    min = min == null ? 0 : min; max = max == null ? 1 : max;
    return Math.max(min, Math.min(max, Number(value) || 0));
  };
  var hash = function (value) {
    var n = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
    return n - Math.floor(n);
  };
  function normalise(value) {
    var next = Object.assign({}, DEFAULTS, value && typeof value === 'object' ? value : {});
    next.on = next.on === true;
    next.intensity = clamp(next.intensity, 0, 100);
    next.flicker = clamp(next.flicker, 0, 100);
    next.scratches = clamp(next.scratches, 0, 100);
    next.warmth = clamp(next.warmth, 0, 100);
    next.vignette = clamp(next.vignette, 0, 100);
    return next;
  }
  function readSettings() {
    try { return normalise(JSON.parse(localStorage.getItem(KEY) || 'null')); }
    catch (_) { return Object.assign({}, DEFAULTS); }
  }
  var settings = readSettings();
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (_) {}
  }

  function radial(ctx, x, y, r0, r1) {
    return typeof ctx.createRadialGradient === 'function' ? ctx.createRadialGradient(x, y, r0, x, y, r1) : null;
  }
  function paint(ctx, w, h, time) {
    if (!ctx || !w || !h || !settings.on) return false;
    var t = Number(time) || 0;
    var frame = Math.floor(t * 24);
    var seedBase = frame * 97.13;
    var intensity = settings.intensity / 100;
    var flicker = settings.flicker / 100;
    var scratches = settings.scratches / 100;
    var warmth = settings.warmth / 100;
    var vignette = settings.vignette / 100;
    var unit = Math.min(w, h);

    ctx.save();

    /* A faint amber emulsion wash keeps digital black from feeling sterile. */
    if (warmth > .01) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(255,214,148,' + (warmth * .055).toFixed(4) + ')';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(48,24,9,' + (warmth * .075).toFixed(4) + ')';
      ctx.fillRect(0, 0, w, Math.max(1, h * .035));
      ctx.fillRect(0, h - Math.max(1, h * .035), w, Math.max(1, h * .035));
    }

    /* Frame-to-frame luminance flicker, quantised to 24 fps like motion film. */
    if (flicker > .01) {
      var pulse = hash(seedBase + 1.7);
      var dip = Math.pow(pulse, 2.35) * flicker;
      if (dip > .025) {
        ctx.fillStyle = 'rgba(0,0,0,' + (dip * .22).toFixed(4) + ')';
        ctx.fillRect(0, 0, w, h);
      }
      if (hash(seedBase + 8.31) > .955) {
        ctx.fillStyle = 'rgba(255,246,220,' + (.025 + flicker * .075).toFixed(4) + ')';
        ctx.fillRect(0, 0, w, h);
      }
    }

    /* Dust, hair and vertical scratches ride the same 24 fps frame grid. */
    var scratchCount = Math.round(scratches * 7);
    for (var i = 0; i < scratchCount; i++) {
      var x = hash(seedBase + i * 17.73 + 3.1) * w;
      var local = .18 + hash(seedBase + i * 9.11 + 5.4) * .82;
      var alpha = (.018 + hash(seedBase + i * 5.27 + 7.8) * .085) * scratches * local;
      var width = Math.max(.45, (hash(seedBase + i * 3.31 + 11.2) > .86 ? 1.8 : .8) * (unit / 720));
      ctx.strokeStyle = hash(seedBase + i * 13.7) > .34
        ? 'rgba(235,232,214,' + alpha.toFixed(4) + ')'
        : 'rgba(0,0,0,' + (alpha * 1.7).toFixed(4) + ')';
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x + Math.sin(i + seedBase) * unit * .002, -h * .02);
      ctx.lineTo(x + Math.sin(i * 2.3 + seedBase) * unit * .006, h * 1.02);
      ctx.stroke();
    }

    var dustCount = Math.round(4 + scratches * 26);
    for (var d = 0; d < dustCount; d++) {
      var dx = hash(seedBase + d * 4.73 + 21) * w;
      var dy = hash(seedBase + d * 7.19 + 23) * h;
      var radius = (.35 + hash(seedBase + d * 11.3 + 29) * 1.75) * (unit / 720);
      var dark = hash(seedBase + d * 15.7 + 31) > .42;
      ctx.fillStyle = dark
        ? 'rgba(3,2,1,' + ((.12 + scratches * .35) * (.35 + hash(seedBase + d + 2) * .65)).toFixed(4) + ')'
        : 'rgba(255,248,226,' + ((.18 + scratches * .42) * (.35 + hash(seedBase + d + 4) * .65)).toFixed(4) + ')';
      ctx.beginPath();
      ctx.ellipse(dx, dy, radius * (1.2 + hash(seedBase + d + 6) * 2.5), radius, hash(seedBase + d + 8) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    /* A rare curled hair crossing the frame; sparse enough to stay film, not dirt. */
    if (scratches > .28 && hash(seedBase + 44.2) > .91) {
      var hx = hash(seedBase + 51.7) * w;
      var hy = hash(seedBase + 57.3) * h;
      ctx.strokeStyle = 'rgba(12,9,6,' + (.18 + scratches * .18).toFixed(4) + ')';
      ctx.lineWidth = Math.max(.7, unit * .0011);
      ctx.beginPath();
      ctx.moveTo(hx - unit * .045, hy + unit * .012);
      ctx.quadraticCurveTo(hx, hy - unit * .028, hx + unit * .055, hy + unit * .006);
      ctx.stroke();
    }

    /* Animated silver/black grain. Dots are plotted directly so the overlay is
       deterministic offline and does not depend on pattern APIs. */
    var grainCount = Math.round(420 + intensity * 1750);
    for (var g = 0; g < grainCount; g++) {
      var gx = hash(seedBase + g * 1.918 + 71) * w;
      var gy = hash(seedBase + g * 3.113 + 73) * h;
      var light = hash(seedBase + g * 4.271 + 79) > .48;
      var alpha = (.028 + hash(seedBase + g * 5.719 + 83) * .16) * (.25 + intensity * .75);
      ctx.fillStyle = light
        ? 'rgba(255,248,232,' + alpha.toFixed(4) + ')'
        : 'rgba(0,0,0,' + (alpha * 1.25).toFixed(4) + ')';
      var size = hash(seedBase + g * 6.331 + 89) > .82 ? 2 : 1;
      ctx.fillRect(gx, gy, size, size);
    }

    /* Edge falloff: hot corners, dark gate, heavy outer vignette. */
    if (vignette > .01) {
      var grad = radial(ctx, w / 2, h / 2, unit * .28, Math.max(w, h) * .72);
      if (grad) {
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(.68, 'rgba(0,0,0,' + (vignette * .18).toFixed(4) + ')');
        grad.addColorStop(1, 'rgba(0,0,0,' + (vignette * .62).toFixed(4) + ')');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }
    }
    ctx.restore();
    return true;
  }

  /* ------------------------------ preview overlay ------------------------------ */
  var overlay = null;
  var raf = 0;
  function stage() { return document.querySelector('.kefe-stage'); }
  function ensureOverlay() {
    var host = stage();
    if (!host) return null;
    if (!overlay) {
      overlay = document.createElement('canvas');
      overlay.id = 'kefeFilmGrainOverlay';
      overlay.className = 'kefe-film-grain-overlay';
      overlay.setAttribute('aria-hidden', 'true');
      host.appendChild(overlay);
    } else if (overlay.parentElement !== host) {
      host.appendChild(overlay);
    }
    return overlay;
  }
  function clearOverlay() {
    if (!overlay) return;
    var ctx = overlay.getContext('2d');
    if (ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, overlay.width, overlay.height); }
    overlay.style.display = 'none';
  }
  function syncPreview(time) {
    var canvas = ensureOverlay();
    if (!canvas) return;
    if (!settings.on) { clearOverlay(); return; }
    var host = canvas.parentElement;
    var dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    var w = Math.max(2, Math.round((host.clientWidth || 320) * dpr));
    var h = Math.max(2, Math.round((host.clientHeight || 180) * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    canvas.style.display = 'block';
    var ctx = canvas.getContext('2d');
    if (ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h); paint(ctx, w, h, time == null ? performance.now() / 1000 : time); }
  }
  function loop() {
    if (settings.on) syncPreview(performance.now() / 1000);
    else clearOverlay();
    raf = window.requestAnimationFrame(loop);
  }

  /* ------------------------------------- UI ------------------------------------ */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function slider(label, get, set, min, max, suffix) {
    var wrap = el('label', 'kefe-visualiser-field kefe-film-grain-field');
    var head = el('span'), name = el('b', null, label), output = el('output');
    head.append(name, output);
    var input = document.createElement('input');
    input.type = 'range'; input.min = String(min); input.max = String(max); input.step = '1'; input.value = String(get());
    input.setAttribute('aria-label', label);
    function sync() { output.textContent = Math.round(get()) + suffix; input.value = String(Math.round(get())); }
    input.addEventListener('input', function () { set(Number(input.value)); output.textContent = Math.round(get()) + suffix; persist(); syncPreview(); });
    wrap.append(head, input); sync(); wrap.sync = sync;
    return wrap;
  }
  function toggle(label, get, set) {
    var row = el('div', 'kefe-visualiser-spin-row kefe-film-grain-toggle');
    var btn = el('button', 'kefe-btn kefe-switch', ''); btn.type = 'button';
    var state = el('span', 'kefe-switch-state'), track = el('span', 'kefe-switch-track'); track.setAttribute('aria-hidden', 'true'); track.appendChild(el('span', 'kefe-switch-thumb')); btn.append(state, track);
    row.appendChild(el('span', 'kefe-label', label));
    function sync() {
      var on = !!get();
      state.textContent = on ? 'On' : 'Off';
      btn.setAttribute('role', 'switch'); btn.setAttribute('aria-label', label); btn.setAttribute('aria-checked', String(on)); btn.classList.toggle('is-on', on);
    }
    btn.addEventListener('click', function () { set(!get()); sync(); persist(); syncPreview(); window.kefeLyrics?.redraw?.(); });
    row.appendChild(btn); sync(); row.sync = sync;
    return row;
  }
  var syncers = [];
  function reg(node) { if (node.sync) syncers.push(node.sync); return node; }
  function buildUi() {
    var panel = document.querySelector('[data-panel-view="effects"] .kefe-form');
    if (!panel || document.getElementById('kefeFilmGrainOverlayGroup')) return;
    var group = el('details', 'kefe-visualiser-control-group kefe-style-disclosure kefe-film-grain-overlay-group');
    group.id = 'kefeFilmGrainOverlayGroup';
    group.appendChild(el('summary', null, 'Film grain overlay'));
    var body = el('div', 'kefe-film-grain-controls');
    body.append(
      reg(toggle('Film grain', function () { return settings.on; }, function (v) { settings.on = !!v; })),
      reg(slider('Grain', function () { return settings.intensity; }, function (v) { settings.intensity = v; }, 0, 100, '%')),
      reg(slider('Flicker', function () { return settings.flicker; }, function (v) { settings.flicker = v; }, 0, 100, '%')),
      reg(slider('Scratches / dust', function () { return settings.scratches; }, function (v) { settings.scratches = v; }, 0, 100, '%')),
      reg(slider('Warmth', function () { return settings.warmth; }, function (v) { settings.warmth = v; }, 0, 100, '%')),
      reg(slider('Vignette', function () { return settings.vignette; }, function (v) { settings.vignette = v; }, 0, 100, '%'))
    );
    var note = el('p', 'kefe-meta kefe-film-grain-note', 'Layers over the visualiser, lyrics and title card. Exported video receives the same treatment.');
    body.appendChild(note);
    group.appendChild(body);
    var anchor = document.getElementById('kefeStyleGroup');
    if (anchor && anchor.nextSibling) panel.insertBefore(group, anchor.nextSibling);
    else panel.appendChild(group);
    syncers.forEach(function (fn) { fn(); });
  }

  window.kefeFilmGrain = {
    paint: paint,
    sync: syncPreview,
    isEnabled: function () { return settings.on; },
    state: function () { return Object.assign({}, settings); },
    applyState: function (value) {
      settings = normalise(Object.assign({}, settings, value || {}));
      persist(); syncers.forEach(function (fn) { fn(); }); syncPreview(); window.kefeLyrics?.redraw?.();
      return Object.assign({}, settings);
    }
  };

  function boot() {
    buildUi();
    ensureOverlay();
    syncPreview();
    window.addEventListener('kefe-stage-resize', function () { syncPreview(); });
    window.addEventListener('resize', function () { syncPreview(); });
    if (!raf && window.requestAnimationFrame) raf = window.requestAnimationFrame(loop);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
})();
