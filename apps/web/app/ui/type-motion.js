/* KEFE — Type & Motion layer.
   A Readymag-style set of typography and animation controls that works on top of every lyric effect:
     · Text styles   saved bundles of font, colour, outline, glow, shadow and box (built-in + your own, global across effects)
     · Shadow / Box  drop shadow and a background box behind the lyric block
     · Motion        a stepped animation (move / opacity / rotate / scale) with speed curves, bezier paths,
                     a pivot point and cycle / reverse looping
   Motion is timed from the playhead only (never wall-clock or audio analysis), so the preview and the export
   render the same frame the same way.
   Hooks into window.kefeStyle.post() through window.kefeTypeMotion (isActive / measure / under / present). */
(function () {
  'use strict';
  var KEY = 'kefe.typemotion.v1';
  var STYLES_KEY = 'kefe.typestyles.v1';
  var MAX_STEPS = 20;

  /* ---------- speed curves ---------- */
  var C1 = 1.70158, C2 = C1 * 1.525, C3 = C1 + 1;
  var EASINGS = {
    linear: { label: 'Linear', fn: function (t) { return t; } },
    in: { label: 'Ease in', fn: function (t) { return t * t * t; } },
    out: { label: 'Ease out', fn: function (t) { return 1 - Math.pow(1 - t, 3); } },
    inout: { label: 'Ease in and out', fn: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; } },
    inback: { label: 'Ease in back', fn: function (t) { return C3 * t * t * t - C1 * t * t; } },
    outback: { label: 'Ease out back', fn: function (t) { return 1 + C3 * Math.pow(t - 1, 3) + C1 * Math.pow(t - 1, 2); } },
    inoutback: { label: 'Ease in and out back', fn: function (t) {
      return t < 0.5 ? (Math.pow(2 * t, 2) * ((C2 + 1) * 2 * t - C2)) / 2 : (Math.pow(2 * t - 2, 2) * ((C2 + 1) * (t * 2 - 2) + C2) + 2) / 2;
    } },
    custom: { label: 'Custom curve', fn: null }
  };
  function cubicBezier(x1, y1, x2, y2) {
    var cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    var cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    function sx(t) { return ((ax * t + bx) * t + cx) * t; }
    function sy(t) { return ((ay * t + by) * t + cy) * t; }
    function dx(t) { return (3 * ax * t + 2 * bx) * t + cx; }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var t = x, i, d;
      for (i = 0; i < 8; i++) { d = sx(t) - x; if (Math.abs(d) < 1e-5) return sy(t); var s = dx(t); if (Math.abs(s) < 1e-6) break; t -= d / s; }
      var lo = 0, hi = 1; t = x;
      for (i = 0; i < 24; i++) { d = sx(t) - x; if (Math.abs(d) < 1e-5) break; if (d > 0) hi = t; else lo = t; t = (lo + hi) / 2; }
      return sy(t);
    };
  }
  function easeFor(step) {
    if (step.ease === 'custom') { var c = step.curve || [0.25, 0.1, 0.25, 1]; return cubicBezier(c[0], c[1], c[2], c[3]); }
    return (EASINGS[step.ease] || EASINGS.out).fn;
  }

  /* ---------- state ---------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function num(v, lo, hi, d) { v = Number(v); if (!isFinite(v)) v = d; return Math.max(lo, Math.min(hi, v)); }
  function newStep(over) {
    return Object.assign({ dur: 0.6, delay: 0, ease: 'out', curve: [0.25, 0.1, 0.25, 1], path: 0, x: 0, y: 0, rotate: 0, opacity: 100, scale: 100 }, over || {});
  }
  function newRest() { return { x: 0, y: 0, rotate: 0, opacity: 100, scale: 100 }; }
  function defaults() {
    return {
      shadow: { on: false, color: '#000000', x: 0, y: 8, blur: 22, opacity: 60 },
      box: { on: false, color: '#000000', opacity: 55, padX: 34, padY: 20, radius: 22 },
      motion: { on: false, trigger: 'line', speed: 1, loop: 'off', origin: [0.5, 0.5], start: newRest(), steps: [newStep()] }
    };
  }
  function normStep(s) {
    s = Object.assign(newStep(), s && typeof s === 'object' ? s : {});
    s.dur = num(s.dur, 0.05, 20, 0.6); s.delay = num(s.delay, 0, 20, 0);
    if (!EASINGS[s.ease]) s.ease = 'out';
    s.curve = Array.isArray(s.curve) && s.curve.length === 4 ? s.curve.map(function (v, i) { return num(v, i % 2 ? -1 : 0, i % 2 ? 2 : 1, 0.5); }) : [0.25, 0.1, 0.25, 1];
    s.path = num(s.path, -100, 100, 0);
    s.x = num(s.x, -600, 600, 0); s.y = num(s.y, -600, 600, 0); s.rotate = num(s.rotate, -720, 720, 0);
    s.opacity = num(s.opacity, 0, 100, 100); s.scale = num(s.scale, 0, 400, 100);
    return s;
  }
  function normalise(value) {
    var d = defaults(), v = value && typeof value === 'object' ? value : {};
    var out = d;
    ['shadow', 'box'].forEach(function (k) { if (v[k] && typeof v[k] === 'object') out[k] = Object.assign(d[k], v[k]); });
    out.shadow.opacity = num(out.shadow.opacity, 0, 100, 60); out.shadow.blur = num(out.shadow.blur, 0, 120, 22);
    out.shadow.x = num(out.shadow.x, -80, 80, 0); out.shadow.y = num(out.shadow.y, -80, 80, 8);
    out.box.opacity = num(out.box.opacity, 0, 100, 55); out.box.padX = num(out.box.padX, 0, 160, 34);
    out.box.padY = num(out.box.padY, 0, 160, 20); out.box.radius = num(out.box.radius, 0, 120, 22);
    if (v.motion && typeof v.motion === 'object') {
      var m = Object.assign(d.motion, v.motion);
      m.on = !!m.on;
      m.trigger = m.trigger === 'song' ? 'song' : 'line';
      m.loop = ['off', 'cycle', 'reverse'].indexOf(m.loop) >= 0 ? m.loop : 'off';
      m.speed = num(m.speed, 0.1, 4, 1);
      m.origin = Array.isArray(m.origin) && m.origin.length === 2 ? [num(m.origin[0], 0, 1, 0.5), num(m.origin[1], 0, 1, 0.5)] : [0.5, 0.5];
      m.start = Object.assign(newRest(), m.start && typeof m.start === 'object' ? m.start : {});
      var rest = normStep(m.start); m.start = { x: rest.x, y: rest.y, rotate: rest.rotate, opacity: rest.opacity, scale: rest.scale };
      m.steps = (Array.isArray(m.steps) && m.steps.length ? m.steps : [newStep()]).slice(0, MAX_STEPS).map(normStep);
      out.motion = m;
    }
    return out;
  }
  var byEffect = {};
  var activeEffect = 'apple';
  try { var current = document.querySelector('#lyricEffectOptions [data-effect].active'); if (current && current.dataset.effect) activeEffect = current.dataset.effect; } catch (e) { /* DOM not ready */ }
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && saved.version === 1 && saved.effects) Object.keys(saved.effects).forEach(function (id) { byEffect[id] = normalise(saved.effects[id]); });
  } catch (e) { /* storage unavailable */ }
  function stateFor(id) { return byEffect[id || activeEffect] || (byEffect[id || activeEffect] = defaults()); }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify({ version: 1, effects: byEffect })); } catch (e) { /* ignore */ } }
  function redraw() { try { if (window.kefeLyrics) window.kefeLyrics.redraw(); } catch (e) { /* ignore */ } }

  /* ---------- motion evaluation ---------- */
  function totalLength(steps) { return steps.reduce(function (n, s) { return n + s.delay + s.dur; }, 0); }
  function evaluate(m, t) {
    var total = totalLength(m.steps);
    if (total <= 0) return m.start;
    if (m.loop === 'cycle') t = t % total;
    else if (m.loop === 'reverse') { t = t % (total * 2); if (t > total) t = total * 2 - t; }
    else t = Math.min(t, total);
    t = Math.max(0, t);
    var prev = m.start, cursor = 0;
    for (var i = 0; i < m.steps.length; i++) {
      var s = m.steps[i], from = prev, begin = cursor + s.delay, end = begin + s.dur;
      if (t < begin) return from;
      if (t < end) {
        var p = easeFor(s)((t - begin) / s.dur);
        var out = {
          rotate: from.rotate + (s.rotate - from.rotate) * p,
          opacity: from.opacity + (s.opacity - from.opacity) * p,
          scale: from.scale + (s.scale - from.scale) * p
        };
        var mx = s.x - from.x, my = s.y - from.y;
        var ox = from.x + mx * p, oy = from.y + my * p;
        if (s.path) {
          /* Curved path: bend the straight line through a perpendicular control point (quadratic bezier). */
          var bulge = s.path / 100, cx = from.x + mx / 2 - my * bulge, cy = from.y + my / 2 + mx * bulge, q = 1 - p;
          ox = q * q * from.x + 2 * q * p * cx + p * p * s.x;
          oy = q * q * from.y + 2 * q * p * cy + p * p * s.y;
        }
        out.x = ox; out.y = oy;
        return out;
      }
      prev = { x: s.x, y: s.y, rotate: s.rotate, opacity: s.opacity, scale: s.scale };
      cursor = end;
    }
    return prev;
  }
  function motionTime(m, frame) {
    if (!frame || !isFinite(Number(frame.time))) return null;
    if (m.trigger === 'song') return Number(frame.time) * m.speed;
    var U = window.kefeEffectUtils, a = U && U.activeLine ? U.activeLine(frame.lines || [], Number(frame.time)) : null;
    if (!a) return null;
    return Math.max(0, Number(frame.time) - Number(a.line.time)) * m.speed;
  }

  /* ---------- hooks used by style-layer.post ---------- */
  var probe = null, probeCtx = null;
  var SCAN = 8;
  /* Bounding box of the painted lyric foreground in canvas pixels, found on a downscaled copy. */
  function measure(layer, w, h) {
    var sw = Math.max(1, Math.ceil(w / SCAN)), sh = Math.max(1, Math.ceil(h / SCAN));
    if (!probe) { probe = document.createElement('canvas'); }
    if (probe.width !== sw || probe.height !== sh) { probe.width = sw; probe.height = sh; probeCtx = null; }
    if (!probeCtx) probeCtx = probe.getContext('2d', { willReadFrequently: true });
    if (!probeCtx) return null;
    probeCtx.setTransform(1, 0, 0, 1, 0, 0); probeCtx.clearRect(0, 0, sw, sh);
    probeCtx.drawImage(layer, 0, 0, sw, sh);
    var data;
    try { data = probeCtx.getImageData(0, 0, sw, sh).data; } catch (e) { return null; }
    var x0 = sw, y0 = sh, x1 = -1, y1 = -1;
    for (var y = 0; y < sh; y++) {
      for (var x = 0; x < sw; x++) {
        if (data[(y * sw + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
    }
    if (x1 < 0) return null;
    return { x: x0 * SCAN, y: y0 * SCAN, w: (x1 - x0 + 1) * SCAN, h: (y1 - y0 + 1) * SCAN };
  }
  function hexRgba(hex, alpha) {
    var m = /^#([0-9a-f]{6})$/i.exec(hex || ''); var n = m ? parseInt(m[1], 16) : 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + Math.max(0, Math.min(1, alpha)) + ')';
  }
  function roundRect(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  var shade = null;
  function under(target, layer, w, h, id, bounds) {
    var st = stateFor(id), u = Math.min(w, h) / 720;
    if (st.box.on && bounds) {
      var px = st.box.padX * u, py = st.box.padY * u;
      target.save();
      target.fillStyle = hexRgba(st.box.color, st.box.opacity / 100);
      roundRect(target, bounds.x - px, bounds.y - py, bounds.w + px * 2, bounds.h + py * 2, st.box.radius * u);
      target.fill();
      target.restore();
    }
    if (st.shadow.on) {
      if (!shade) shade = document.createElement('canvas');
      if (shade.width !== w || shade.height !== h) { shade.width = w; shade.height = h; }
      var g = shade.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
      g.drawImage(layer, 0, 0);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = st.shadow.color; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
      target.save();
      try { target.filter = 'blur(' + Math.max(0, st.shadow.blur * u) + 'px)'; } catch (e) { /* filter unsupported */ }
      target.globalAlpha = st.shadow.opacity / 100;
      target.drawImage(shade, st.shadow.x * u, st.shadow.y * u);
      target.restore();
    }
  }
  function present(ctx, composed, w, h, frame, id, bounds, offset) {
    var m = stateFor(id).motion, t = m.on ? motionTime(m, frame) : null;
    if (t == null) { ctx.drawImage(composed, 0, 0); return; }
    var v = evaluate(m, t), u = Math.min(w, h) / 720;
    var ox = (bounds ? bounds.x + bounds.w * m.origin[0] : w / 2) + (offset ? offset.dx : 0);
    var oy = (bounds ? bounds.y + bounds.h * m.origin[1] : h / 2) + (offset ? offset.dy : 0);
    var alpha = Math.max(0, Math.min(1, v.opacity / 100)), scale = Math.max(0, v.scale / 100);
    if (alpha <= 0.001 || scale <= 0.0001) return;
    ctx.save();
    try {
      ctx.globalAlpha = alpha;
      ctx.translate(ox + v.x * u, oy + v.y * u);
      ctx.rotate(v.rotate * Math.PI / 180);
      ctx.scale(scale, scale);
      ctx.translate(-ox, -oy);
      ctx.drawImage(composed, 0, 0);
    } finally { ctx.restore(); }
  }
  function isActive(id) { var st = byEffect[id || activeEffect]; return !!(st && (st.shadow.on || st.box.on || st.motion.on)); }

  /* ---------- text styles ---------- */
  var BUILTIN_STYLES = [
    { id: 'clean', name: 'Clean', builtin: true, style: { textColor: '#ffffff', outline: { on: false }, glow: { on: false } }, tm: { shadow: { on: true, color: '#000000', x: 0, y: 6, blur: 24, opacity: 45 }, box: { on: false } } },
    { id: 'neon', name: 'Neon', builtin: true, style: { textColor: '#ffffff', glow: { on: true, color: '#ff3d71', blur: 32, strength: 90 }, outline: { on: false } }, tm: { shadow: { on: false }, box: { on: false } } },
    { id: 'poster', name: 'Poster', builtin: true, style: { textColor: '#ffffff', outline: { on: true, color: '#000000', width: 6 }, glow: { on: false } }, tm: { shadow: { on: true, color: '#000000', x: 6, y: 8, blur: 0, opacity: 100 }, box: { on: false } } },
    { id: 'subtitle', name: 'Subtitle', builtin: true, style: { textColor: '#ffffff', outline: { on: false }, glow: { on: false } }, tm: { shadow: { on: false }, box: { on: true, color: '#000000', opacity: 70, padX: 30, padY: 16, radius: 14 } } },
    { id: 'frosted', name: 'Soft box', builtin: true, style: { textColor: '#111113', outline: { on: false }, glow: { on: false } }, tm: { shadow: { on: true, color: '#000000', x: 0, y: 10, blur: 30, opacity: 25 }, box: { on: true, color: '#ffffff', opacity: 88, padX: 38, padY: 22, radius: 30 } } },
    { id: 'kefe', name: 'Kefe red', builtin: true, style: { textColor: '#ffffff', outline: { on: false }, glow: { on: true, color: '#ef3f38', blur: 26, strength: 80 } }, tm: { shadow: { on: true, color: '#000000', x: 0, y: 6, blur: 18, opacity: 40 }, box: { on: false } } }
  ];
  function readUserStyles() { try { var v = JSON.parse(localStorage.getItem(STYLES_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function writeUserStyles(list) { try { localStorage.setItem(STYLES_KEY, JSON.stringify(list)); } catch (e) { /* ignore */ } }
  function fontSelect() { return document.getElementById('fontOverride'); }
  function snapshotStyle() {
    var ks = window.kefeStyle, base = ks && ks.state ? ks.state() : {}, tm = clone(stateFor());
    var font = fontSelect() ? fontSelect().value : '';
    return { style: { textColor: base.textColor || '', accentColor: base.accentColor || '', inactiveColor: base.inactiveColor || '', scale: base.scale, outline: base.outline, glow: base.glow }, tm: { shadow: tm.shadow, box: tm.box }, font: font };
  }
  function applyStyle(def) {
    var ks = window.kefeStyle, cur = ks && ks.state ? ks.state() : null;
    if (cur && def.style) {
      var next = clone(cur);
      Object.keys(def.style).forEach(function (k) {
        if (def.style[k] && typeof def.style[k] === 'object') next[k] = Object.assign({}, next[k], def.style[k]);
        else if (def.style[k] != null) next[k] = def.style[k];
      });
      ks.applyState(next);
    }
    if (def.tm) {
      var st = stateFor();
      ['shadow', 'box'].forEach(function (k) { if (def.tm[k]) st[k] = Object.assign({}, defaults()[k], def.tm[k]); });
      byEffect[activeEffect] = normalise(st); persist();
    }
    var fs = fontSelect();
    if (fs && typeof def.font === 'string') {
      var has = Array.prototype.some.call(fs.options, function (o) { return o.value === def.font; });
      if (has && fs.value !== def.font) { fs.value = def.font; fs.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    syncAll(); redraw();
  }

  /* ---------- motion presets ---------- */
  var PRESETS = [
    { id: 'fade', name: 'Fade in', m: { trigger: 'line', loop: 'off', start: { opacity: 0 }, steps: [{ dur: 0.5, ease: 'out' }] } },
    { id: 'rise', name: 'Slide up', m: { trigger: 'line', loop: 'off', start: { y: 46, opacity: 0 }, steps: [{ dur: 0.6, ease: 'out' }] } },
    { id: 'pop', name: 'Pop', m: { trigger: 'line', loop: 'off', start: { scale: 60, opacity: 0 }, steps: [{ dur: 0.55, ease: 'outback' }] } },
    { id: 'swing', name: 'Swing', m: { trigger: 'line', loop: 'off', start: { rotate: -8, y: 24, opacity: 0 }, steps: [{ dur: 0.7, ease: 'outback' }] } },
    { id: 'pulse', name: 'Pulse', m: { trigger: 'line', loop: 'cycle', start: { scale: 100 }, steps: [{ dur: 0.45, ease: 'inout', scale: 106 }, { dur: 0.45, ease: 'inout', scale: 100 }] } },
    { id: 'drift', name: 'Drift', m: { trigger: 'song', loop: 'reverse', speed: 0.2, start: { x: -22 }, steps: [{ dur: 3, ease: 'inout', x: 22 }] } },
    { id: 'breathe', name: 'Breathe', m: { trigger: 'song', loop: 'reverse', speed: 0.35, start: { scale: 98 }, steps: [{ dur: 3, ease: 'inout', scale: 104 }] } },
    { id: 'orbit', name: 'Orbit', m: { trigger: 'song', loop: 'cycle', speed: 0.25, start: { x: 0, y: 0 }, steps: [{ dur: 2, ease: 'inout', x: 20, y: -14, path: 70 }, { dur: 2, ease: 'inout', x: 0, y: 0, path: 70 }] } }
  ];
  function applyPreset(p) {
    var st = stateFor(), m = defaults().motion;
    m.on = true; m.trigger = p.m.trigger; m.loop = p.m.loop; m.speed = p.m.speed || 1;
    m.start = Object.assign(newRest(), p.m.start);
    m.steps = p.m.steps.map(function (s) { return normStep(s); });
    st.motion = normalise({ motion: m }).motion; persist(); syncAll(); rebuildSteps(); redraw();
  }

  /* ---------- UI ---------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var syncers = [], stepSync = [];
  function reg(node) { if (node.sync) syncers.push(node.sync); return node; }
  function syncAll() { syncers.concat(stepSync).forEach(function (fn) { try { fn(); } catch (e) { /* node detached */ } }); }
  function changed() { persist(); redraw(); }
  function group(title, open) {
    var g = el('details', 'kefe-visualiser-control-group kefe-style-disclosure kefe-tm-group');
    g.appendChild(el('summary', null, title)); if (open) g.open = true; return g;
  }
  function slider(label, get, set, min, max, step, fmt) {
    var wrap = el('label', 'kefe-visualiser-field'), head = el('span'), out = el('output');
    head.append(el('b', null, label), out);
    var input = document.createElement('input'); input.type = 'range'; input.min = min; input.max = max; input.step = step;
    function sync() { input.value = get(); out.textContent = fmt(get()); }
    input.addEventListener('input', function () { set(Number(input.value)); out.textContent = fmt(Number(input.value)); changed(); });
    wrap.append(head, input); sync(); wrap.sync = sync; return wrap;
  }
  function toggle(label, get, set, after) {
    var row = el('div', 'kefe-visualiser-spin-row'), btn = el('button', 'kefe-btn kefe-switch', ''); btn.type = 'button';
    var st = el('span', 'kefe-switch-state'), track = el('span', 'kefe-switch-track'); track.setAttribute('aria-hidden', 'true'); track.appendChild(el('span', 'kefe-switch-thumb')); btn.append(st, track);
    row.appendChild(el('span', 'kefe-label', label));
    function sync() { var on = !!get(); st.textContent = on ? 'On' : 'Off'; btn.setAttribute('role', 'switch'); btn.setAttribute('aria-label', label); btn.setAttribute('aria-checked', String(on)); btn.classList.toggle('is-on', on); }
    btn.addEventListener('click', function () { set(!get()); sync(); changed(); if (after) after(); });
    row.appendChild(btn); sync(); row.sync = sync; return row;
  }
  function colour(label, get, set) {
    var row = el('div', 'kefe-visualiser-spin-row kefe-style-color-row'), input = document.createElement('input');
    input.type = 'color'; input.className = 'kefe-style-color'; input.setAttribute('aria-label', label + ' colour');
    row.appendChild(el('span', 'kefe-label', label));
    function sync() { input.value = get(); }
    input.addEventListener('input', function () { set(input.value); changed(); });
    row.appendChild(input); sync(); row.sync = sync; return row;
  }
  function select(label, options, get, set) {
    var row = el('label', 'kefe-visualiser-field kefe-tm-select'), head = el('span'), sel = document.createElement('select');
    sel.className = 'kefe-tm-native'; sel.setAttribute('aria-label', label);
    head.appendChild(el('b', null, label));
    options.forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; sel.appendChild(op); });
    function sync() { sel.value = get(); }
    sel.addEventListener('change', function () { set(sel.value); changed(); });
    row.append(head, sel); sync(); row.sync = sync; return row;
  }
  function chips(items, onPick) {
    var wrap = el('div', 'kefe-tm-chips'); wrap.setAttribute('role', 'group');
    items.forEach(function (it) {
      var b = el('button', 'kefe-btn kefe-tm-chip', it.name); b.type = 'button'; b.dataset.id = it.id;
      b.addEventListener('click', function () { onPick(it); });
      if (it.onRemove) {
        var x = el('span', 'kefe-tm-chip-x', '×'); x.setAttribute('role', 'button'); x.setAttribute('aria-label', 'Delete style ' + it.name); x.title = 'Delete style';
        x.addEventListener('click', function (e) { e.stopPropagation(); it.onRemove(); });
        b.appendChild(x);
      }
      wrap.appendChild(b);
    });
    return wrap;
  }
  function pivot() {
    var wrap = el('div', 'kefe-visualiser-field kefe-tm-pivot-field'), head = el('span'); head.appendChild(el('b', null, 'Pivot point'));
    var grid = el('div', 'kefe-tm-pivot'); grid.setAttribute('role', 'radiogroup'); grid.setAttribute('aria-label', 'Pivot point');
    var cells = [];
    [0, 0.5, 1].forEach(function (py) { [0, 0.5, 1].forEach(function (px) {
      var b = el('button', 'kefe-tm-pivot-dot'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', (py === 0 ? 'Top ' : py === 1 ? 'Bottom ' : 'Middle ') + (px === 0 ? 'left' : px === 1 ? 'right' : 'centre'));
      b.addEventListener('click', function () { stateFor().motion.origin = [px, py]; sync(); changed(); });
      grid.appendChild(b); cells.push({ b: b, px: px, py: py });
    }); });
    function sync() { var o = stateFor().motion.origin; cells.forEach(function (c) { var on = c.px === o[0] && c.py === o[1]; c.b.setAttribute('aria-checked', String(on)); c.b.classList.toggle('is-on', on); }); }
    wrap.append(head, grid); sync(); wrap.sync = sync; return wrap;
  }

  var stylesHost = null, stepsHost = null, motionBody = null;
  function rebuildStyles() {
    if (!stylesHost) return;
    stylesHost.textContent = '';
    var users = readUserStyles().map(function (s) {
      return Object.assign({}, s, { onRemove: function () { writeUserStyles(readUserStyles().filter(function (x) { return x.id !== s.id; })); rebuildStyles(); } });
    });
    stylesHost.appendChild(chips(BUILTIN_STYLES.concat(users), applyStyle));
  }
  function stepCard(i) {
    var m = stateFor().motion, st = function () { return stateFor().motion.steps[i]; };
    var card = el('div', 'kefe-tm-step');
    var head = el('div', 'kefe-tm-step-head'); head.appendChild(el('span', 'kefe-label', 'Step ' + (i + 1)));
    var actions = el('span', 'kefe-tm-step-actions');
    var dup = el('button', 'kefe-btn kefe-style-mini', 'Duplicate'); dup.type = 'button';
    dup.disabled = m.steps.length >= MAX_STEPS;
    dup.addEventListener('click', function () { var s = stateFor().motion.steps; if (s.length < MAX_STEPS) { s.splice(i + 1, 0, normStep(clone(s[i]))); rebuildSteps(); changed(); } });
    var del = el('button', 'kefe-btn kefe-style-mini', 'Remove'); del.type = 'button'; del.disabled = m.steps.length <= 1;
    del.addEventListener('click', function () { var s = stateFor().motion.steps; if (s.length > 1) { s.splice(i, 1); rebuildSteps(); changed(); } });
    actions.append(dup, del); head.appendChild(actions); card.appendChild(head);
    var fx = function (v) { return function (n) { return n + v; }; };
    var curveBox = el('div', 'kefe-tm-curve');
    card.append(
      select('Speed curve', Object.keys(EASINGS).map(function (k) { return [k, EASINGS[k].label]; }), function () { return st().ease; }, function (v) { st().ease = v; curveBox.hidden = v !== 'custom'; }),
      curveBox,
      slider('Duration', function () { return st().dur; }, function (v) { st().dur = v; }, 0.05, 6, 0.05, function (v) { return v.toFixed(2) + 's'; }),
      slider('Delay', function () { return st().delay; }, function (v) { st().delay = v; }, 0, 6, 0.05, function (v) { return v.toFixed(2) + 's'; }),
      slider('Move X', function () { return st().x; }, function (v) { st().x = v; }, -300, 300, 1, fx('px')),
      slider('Move Y', function () { return st().y; }, function (v) { st().y = v; }, -300, 300, 1, fx('px')),
      slider('Path curve', function () { return st().path; }, function (v) { st().path = v; }, -100, 100, 1, function (v) { return v === 0 ? 'Straight' : v + '%'; }),
      slider('Opacity', function () { return st().opacity; }, function (v) { st().opacity = v; }, 0, 100, 1, fx('%')),
      slider('Rotate', function () { return st().rotate; }, function (v) { st().rotate = v; }, -360, 360, 1, fx('°')),
      slider('Scale', function () { return st().scale; }, function (v) { st().scale = v; }, 0, 300, 1, fx('%'))
    );
    ['x1', 'y1', 'x2', 'y2'].forEach(function (n, k) {
      curveBox.appendChild(slider('Curve ' + n, function () { return st().curve[k]; }, function (v) { st().curve[k] = v; }, k % 2 ? -1 : 0, k % 2 ? 2 : 1, 0.01, function (v) { return v.toFixed(2); }));
    });
    curveBox.hidden = st().ease !== 'custom';
    card.querySelectorAll('label.kefe-visualiser-field').forEach(function (n) { if (n.sync) stepSync.push(n.sync); });
    return card;
  }
  function rebuildSteps() {
    if (!stepsHost) return;
    stepsHost.textContent = ''; stepSync = [];
    var m = stateFor().motion;
    m.steps.forEach(function (_, i) { stepsHost.appendChild(stepCard(i)); });
    var add = el('button', 'kefe-btn shad-btn shad-btn--outline', 'Add step (' + m.steps.length + '/' + MAX_STEPS + ')'); add.type = 'button';
    add.dataset.slot = 'button'; add.dataset.variant = 'outline'; add.dataset.size = 'default';
    add.disabled = m.steps.length >= MAX_STEPS;
    add.addEventListener('click', function () {
      var s = stateFor().motion.steps; if (s.length >= MAX_STEPS) return;
      var last = s[s.length - 1]; s.push(normStep({ x: last.x, y: last.y, rotate: last.rotate, opacity: last.opacity, scale: last.scale }));
      rebuildSteps(); changed();
    });
    stepsHost.appendChild(add);
    if (motionBody) motionBody.hidden = !m.on;
  }
  function replayLine() {
    var api = window.kefeLyrics, U = window.kefeEffectUtils; if (!api || !U) return;
    var time = api.time ? Number(api.time()) : 0;
    var a = U.activeLine(api.lines(), isFinite(time) ? time : 0);
    api.seek(a ? Number(a.line.time) : 0);
  }

  function buildUi() {
    var host = document.getElementById('kefeStyleGroup');
    if (!host || document.getElementById('kefeTypeMotion')) return false;
    var wrap = el('div'); wrap.id = 'kefeTypeMotion'; wrap.style.display = 'grid'; wrap.style.gap = '14px';
    wrap.appendChild(Object.assign(el('div', 'kefe-label', 'Type & motion'), { style: 'margin-top:4px' }));

    /* Text styles */
    var styles = group('Text styles', true);
    stylesHost = el('div'); styles.appendChild(stylesHost);
    var saveRow = el('div', 'kefe-tm-save');
    var nameInput = document.createElement('input'); nameInput.type = 'text'; nameInput.maxLength = 28; nameInput.placeholder = 'Name this style'; nameInput.className = 'kefe-tm-name'; nameInput.setAttribute('aria-label', 'Text style name');
    var saveBtn = el('button', 'kefe-btn kefe-style-mini', 'Save current'); saveBtn.type = 'button';
    saveBtn.addEventListener('click', function () {
      var name = nameInput.value.trim(); if (!name) { nameInput.focus(); return; }
      var list = readUserStyles(), snap = snapshotStyle(); snap.id = 'u' + Date.now().toString(36); snap.name = name;
      list.push(snap); writeUserStyles(list.slice(-24)); nameInput.value = ''; rebuildStyles();
    });
    saveRow.append(nameInput, saveBtn); styles.appendChild(saveRow);
    styles.appendChild(Object.assign(el('p', 'kefe-tm-note', 'Styles carry font, size, colours, outline, glow, shadow and box. They are shared by every effect.')));

    /* Shadow and box */
    var shadow = group('Shadow and box');
    shadow.append(
      reg(toggle('Drop shadow', function () { return stateFor().shadow.on; }, function (v) { stateFor().shadow.on = v; })),
      reg(colour('Shadow colour', function () { return stateFor().shadow.color; }, function (v) { stateFor().shadow.color = v; })),
      reg(slider('Shadow X', function () { return stateFor().shadow.x; }, function (v) { stateFor().shadow.x = v; }, -60, 60, 1, function (v) { return v + 'px'; })),
      reg(slider('Shadow Y', function () { return stateFor().shadow.y; }, function (v) { stateFor().shadow.y = v; }, -60, 60, 1, function (v) { return v + 'px'; })),
      reg(slider('Shadow blur', function () { return stateFor().shadow.blur; }, function (v) { stateFor().shadow.blur = v; }, 0, 100, 1, function (v) { return v + 'px'; })),
      reg(slider('Shadow opacity', function () { return stateFor().shadow.opacity; }, function (v) { stateFor().shadow.opacity = v; }, 0, 100, 1, function (v) { return v + '%'; })),
      reg(toggle('Text box', function () { return stateFor().box.on; }, function (v) { stateFor().box.on = v; })),
      reg(colour('Box colour', function () { return stateFor().box.color; }, function (v) { stateFor().box.color = v; })),
      reg(slider('Box opacity', function () { return stateFor().box.opacity; }, function (v) { stateFor().box.opacity = v; }, 0, 100, 1, function (v) { return v + '%'; })),
      reg(slider('Box padding X', function () { return stateFor().box.padX; }, function (v) { stateFor().box.padX = v; }, 0, 120, 1, function (v) { return v + 'px'; })),
      reg(slider('Box padding Y', function () { return stateFor().box.padY; }, function (v) { stateFor().box.padY = v; }, 0, 120, 1, function (v) { return v + 'px'; })),
      reg(slider('Box corners', function () { return stateFor().box.radius; }, function (v) { stateFor().box.radius = v; }, 0, 100, 1, function (v) { return v + 'px'; }))
    );

    /* Motion */
    var motion = group('Motion');
    motion.append(reg(toggle('Animate lyrics', function () { return stateFor().motion.on; }, function (v) { stateFor().motion.on = v; }, function () { if (motionBody) motionBody.hidden = !stateFor().motion.on; })));
    motionBody = el('div'); motionBody.style.display = 'grid'; motionBody.style.gap = '12px'; motionBody.hidden = !stateFor().motion.on;
    var presetHost = chips(PRESETS, applyPreset);
    var replay = el('button', 'kefe-btn kefe-style-mini', 'Replay line'); replay.type = 'button'; replay.addEventListener('click', replayLine);
    var presetRow = el('div', 'kefe-tm-presets'); presetRow.append(presetHost, replay);
    stepsHost = el('div', 'kefe-tm-steps');
    var startBox = el('div', 'kefe-tm-step kefe-tm-start');
    startBox.appendChild(el('span', 'kefe-label', 'Start position'));
    var sv = function (k) { return function () { return stateFor().motion.start[k]; }; };
    var ss = function (k) { return function (v) { stateFor().motion.start[k] = v; }; };
    startBox.append(
      reg(slider('Move X', sv('x'), ss('x'), -300, 300, 1, function (v) { return v + 'px'; })),
      reg(slider('Move Y', sv('y'), ss('y'), -300, 300, 1, function (v) { return v + 'px'; })),
      reg(slider('Opacity', sv('opacity'), ss('opacity'), 0, 100, 1, function (v) { return v + '%'; })),
      reg(slider('Rotate', sv('rotate'), ss('rotate'), -360, 360, 1, function (v) { return v + '°'; })),
      reg(slider('Scale', sv('scale'), ss('scale'), 0, 300, 1, function (v) { return v + '%'; }))
    );
    motionBody.append(
      presetRow,
      reg(select('Plays', [['line', 'On each line'], ['song', 'Follows the song']], function () { return stateFor().motion.trigger; }, function (v) { stateFor().motion.trigger = v; })),
      reg(slider('Speed', function () { return stateFor().motion.speed; }, function (v) { stateFor().motion.speed = v; }, 0.1, 4, 0.05, function (v) { return v.toFixed(2) + 'x'; })),
      reg(select('Loop', [['off', 'Off'], ['cycle', 'Cycle'], ['reverse', 'Reverse']], function () { return stateFor().motion.loop; }, function (v) { stateFor().motion.loop = v; })),
      reg(pivot()),
      startBox, stepsHost
    );
    motion.appendChild(motionBody);

    wrap.append(styles, shadow, motion);
    var reset = host.querySelector('.shad-btn--outline');
    if (reset && reset.parentNode === host) host.insertBefore(wrap, reset); else host.appendChild(wrap);
    var resetTm = el('button', 'kefe-btn shad-btn shad-btn--outline', 'Reset type & motion'); resetTm.type = 'button';
    resetTm.dataset.slot = 'button'; resetTm.dataset.variant = 'outline'; resetTm.dataset.size = 'default';
    resetTm.addEventListener('click', function () { byEffect[activeEffect] = defaults(); persist(); rebuildSteps(); syncAll(); redraw(); });
    wrap.appendChild(resetTm);
    rebuildStyles(); rebuildSteps(); syncAll();
    return true;
  }

  window.kefeTypeMotion = {
    isActive: isActive, measure: measure, under: under, present: present,
    state: function (id) { return clone(stateFor(id)); },
    apply: function (value, id) { byEffect[id || activeEffect] = normalise(value); persist(); syncAll(); rebuildSteps(); redraw(); },
    evaluate: evaluate, easings: Object.keys(EASINGS), cubicBezier: cubicBezier,
    styles: function () { return BUILTIN_STYLES.concat(readUserStyles()).map(function (s) { return { id: s.id, name: s.name }; }); },
    presets: function () { return PRESETS.map(function (p) { return { id: p.id, name: p.name }; }); }
  };
  window.addEventListener('kefe-effect-change', function (event) {
    var id = event.detail && event.detail.effect; if (!id || id === activeEffect) return;
    activeEffect = String(id); stateFor(); rebuildSteps(); syncAll();
  });
  function boot() { if (buildUi()) return; var tries = 0, timer = setInterval(function () { if (buildUi() || ++tries > 60) clearInterval(timer); }, 250); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
