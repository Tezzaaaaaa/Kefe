/* KEFE Match Cut — the "text match cut".
   One word is pinned to the exact same spot, wrapped in a yellow highlighter box, while
   the newspaper page behind it hard-cuts to a different layout on every beat (~10 cuts
   a second). Every page carries the pinned word at the same position and size, so the
   eye reads the cut as the world changing around a fixed word. Each sung word pins a new
   word; the paper creases stay put so the sheet feels steady while the text churns.
   Pure function of time: offline export renders the same frames as the preview. */
(() => {
  'use strict';
  const U = window.kefeEffectUtils;
  const E = window.kefeEffects = window.kefeEffects || {};
  if (!U) { console.error('[matchcut] effects/core.js is required'); return; }

  const SETTINGS_KEY = 'kefe.matchcut.settings.v1';
  const DEFAULTS = {
    paper: 'newsprint',
    highlight: '#ffe83d',
    pen: '#1f3a93',
    motion: 55,
    texture: 60,
    zoom: 45,
    backdrop: 'broadsheet',
    casing: 'original',
    caption: 'on'
  };
  const PAPERS = {
    newsprint: { top: '#f4eedf', mid: '#ebe3d0', low: '#d3c9b0', ink: '#1f1b15', aged: '#d9c79b' },
    sepia:     { top: '#f1e6c8', mid: '#e5d5ae', low: '#c9b385', ink: '#2a1d10', aged: '#cdb27a' },
    slate:     { top: '#e9edf1', mid: '#d6dce3', low: '#b2bbc6', ink: '#141b25', aged: '#c3c9cf' }
  };
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, Number(value) || 0));
  const validColor = value => /^#[0-9a-f]{6}$/i.test(String(value || ''));
  const normaliseSettings = value => {
    const next = { ...DEFAULTS, ...(value && typeof value === 'object' ? value : {}) };
    if (!PAPERS[next.paper]) next.paper = DEFAULTS.paper;
    next.highlight = validColor(next.highlight) ? next.highlight.toLowerCase() : DEFAULTS.highlight;
    next.pen = validColor(next.pen) ? next.pen.toLowerCase() : DEFAULTS.pen;
    next.motion = clamp(next.motion, 0, 100);
    next.texture = clamp(next.texture, 0, 100);
    next.zoom = clamp(next.zoom, 0, 100);
    if (!['broadsheet', 'columns', 'none'].includes(next.backdrop)) next.backdrop = DEFAULTS.backdrop;
    if (!['original', 'upper', 'lower'].includes(next.casing)) next.casing = DEFAULTS.casing;
    if (!['on', 'off'].includes(next.caption)) next.caption = DEFAULTS.caption;
    return next;
  };
  const readSettings = () => {
    try { return normaliseSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')); }
    catch (_) { return { ...DEFAULTS }; }
  };
  window.kefeMatchcutSettings = readSettings();

  const hash = value => { const n = Math.sin(value * 12.9898 + 78.233) * 43758.5453; return n - Math.floor(n); };
  const rgba = (hex, alpha) => {
    const value = validColor(hex) ? hex : '#000000';
    return `rgba(${parseInt(value.slice(1, 3), 16)},${parseInt(value.slice(3, 5), 16)},${parseInt(value.slice(5, 7), 16)},${clamp(alpha).toFixed(4)})`;
  };
  const applyCasing = (text, casing) => casing === 'upper' ? String(text || '').toUpperCase() : casing === 'lower' ? String(text || '').toLowerCase() : String(text || '');

  const SERIF = 'Georgia, "Times New Roman", serif';
  const setBody = (ctx, size, weight = 400) => { ctx.font = `${weight} ${Math.max(6, size).toFixed(1)}px ${SERIF}`; };
  const setHead = (ctx, size, style) => {
    const family = style?.kefeMotionFont || window.KEFE_TYPE?.effects?.matchcut?.family || 'Anton';
    ctx.font = `400 ${Math.max(8, size).toFixed(1)}px "${family}", "Archivo Narrow", Arial, sans-serif`;
  };

  /* Filler copy: plain newspaper words, so the pages read as real columns of type. */
  const FILLER = 'the of and to in a is that for it as was with be by on not he this are or his from at which but have an had they you were their one all we can her has there been if more when will would who so no out up said what its about than into them only other new some could time these two may then do first any my now such like our over man me even most made after also did many before must through back years where much your way well down should because each just those people how too little state good very make world still own see men work long get here between both life being under never day same another know while last might us great old year off come since against go came right used take three';
  const FILLER_WORDS = FILLER.split(/\s+/);
  const NAMES = ['Harlow', 'Mercer', 'Wexford', 'Ashby', 'Calloway', 'Thornton', 'Ellery', 'Brandt', 'Lowell', 'Kessler'];
  const HEADLINES = ['Late City Edition', 'Council Votes Again', 'Markets Slide On Rumour', 'Storm Warning Issued', 'Court Hears Final Plea', 'Record Crowd Gathers', 'Talks Stall Overnight', 'Harbour Plans Revised'];

  const widthCache = new Map();
  function measure(ctx, text) {
    const key = ctx.font + '|' + text;
    let value = widthCache.get(key);
    if (value === undefined) {
      value = ctx.measureText(text).width;
      if (widthCache.size > 6000) widthCache.clear();
      widthCache.set(key, value);
    }
    return value;
  }

  /* ---------------------------------------------------------------- paper plate (cached) */
  const plateCache = new Map();
  function makePlate(w, h, paperKey, aged, texture) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const c = canvas.getContext('2d');
    if (!c) return canvas;
    const paper = PAPERS[paperKey] || PAPERS.newsprint;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, aged ? paper.aged : paper.top);
    g.addColorStop(.5, aged ? paper.low : paper.mid);
    g.addColorStop(1, aged ? paper.aged : paper.low);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const unit = Math.min(w, h), grain = clamp(texture / 100);
    /* Paper fibre: fixed deterministic specks. */
    const specks = Math.round(700 + grain * 2600);
    for (let i = 0; i < specks; i++) {
      c.fillStyle = hash(i * 3.1) > .5 ? `rgba(255,255,255,${.05 + hash(i + 2) * .12 * grain})` : `rgba(70,50,20,${.03 + hash(i + 5) * .08 * grain})`;
      const s = .6 + hash(i + 9) * 1.6;
      c.fillRect(hash(i + 1) * w, hash(i + 7) * h, s, s);
    }
    /* Fold creases stay in the same place on every cut — the steady thing the text churns over. */
    const crease = (x0, y0, x1, y1) => {
      c.strokeStyle = 'rgba(60,45,20,.16)'; c.lineWidth = Math.max(1, unit * .0016);
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = Math.max(1, unit * .0012);
      c.beginPath(); c.moveTo(x0 + 2, y0); c.lineTo(x1 + 2, y1); c.stroke();
    };
    crease(w * .5, 0, w * .5, h);
    crease(0, h * .5, w, h * .5);
    const v = c.createRadialGradient(w / 2, h / 2, unit * .25, w / 2, h / 2, Math.max(w, h) * .72);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(40,28,10,.34)');
    c.fillStyle = v;
    c.fillRect(0, 0, w, h);
    return canvas;
  }
  function plate(w, h, paperKey, aged, texture) {
    const key = [w, h, paperKey, aged, Math.round(texture / 10)].join('|');
    let canvas = plateCache.get(key);
    if (!canvas) {
      canvas = makePlate(w, h, paperKey, aged, texture);
      plateCache.set(key, canvas);
      if (plateCache.size > 8) plateCache.delete(plateCache.keys().next().value);
    }
    return canvas;
  }

  /* ---------------------------------------------------------------- one page */
  /* 14 layouts. The pinned word's row is shared by every one; only the world around it changes. */
  const LAYOUTS = [
    { cols: 1, body: .46, gap: 1.2, head: false, photo: false },
    { cols: 2, body: .40, gap: 1.6, head: true, photo: false },
    { cols: 3, body: .34, gap: 1.0, head: false, photo: true },
    { cols: 1, body: .58, gap: 2.2, head: false, photo: false },
    { cols: 2, body: .50, gap: 1.0, head: true, photo: true },
    { cols: 3, body: .42, gap: 1.8, head: true, photo: false },
    { cols: 1, body: .36, gap: 1.4, head: false, photo: true },
    { cols: 2, body: .34, gap: 2.0, head: false, photo: false },
    { cols: 3, body: .50, gap: 1.2, head: true, photo: false },
    { cols: 1, body: .64, gap: 1.0, head: true, photo: false },
    { cols: 2, body: .56, gap: 1.8, head: false, photo: true },
    { cols: 3, body: .30, gap: 1.4, head: false, photo: false },
    { cols: 2, body: .44, gap: 1.2, head: true, photo: false },
    { cols: 1, body: .52, gap: 1.8, head: false, photo: true }
  ];

  function pickWord(seed, extra) {
    const r = hash(seed);
    if (extra.length && r < .1) return extra[Math.floor(hash(seed + .5) * extra.length) % extra.length];
    if (r > .975) return NAMES[Math.floor(hash(seed + .7) * NAMES.length) % NAMES.length];
    return FILLER_WORDS[Math.floor(hash(seed + .3) * FILLER_WORDS.length) % FILLER_WORDS.length];
  }

  /* Fill [x0,x1] with words and justify to the full measure. align: 'justify' | 'left' | 'right'. */
  function setRow(ctx, ink, x0, x1, y, seed, extra, align, upper) {
    const width = x1 - x0;
    if (width < 24) return;
    const space = measure(ctx, ' ');
    const words = [];
    let total = 0;
    for (let i = 0; i < 40; i++) {
      let word = pickWord(seed * 1.37 + i * 3.91, extra);
      if (upper && i === 0) word = word[0].toUpperCase() + word.slice(1);
      const wWidth = measure(ctx, word);
      if (words.length && total + space * words.length + wWidth > width) break;
      words.push({ word, wWidth });
      total += wWidth;
    }
    if (!words.length) return;
    const natural = total + space * (words.length - 1);
    const gap = align === 'justify' && words.length > 1 ? Math.min(space * 2.6, (width - total) / (words.length - 1)) : space;
    const used = total + gap * (words.length - 1);
    let x = align === 'right' ? x1 - used : x0;
    void natural;
    ctx.fillStyle = ink;
    for (const item of words) { ctx.fillText(item.word, x, y); x += item.wWidth + gap; }
  }

  function paintPage(ctx, scene, cut, settings, style) {
    const { w, h, cx, cy, wordWidth, fontSize, extra } = scene;
    const layout = LAYOUTS[cut.layout % LAYOUTS.length];
    const paper = PAPERS[settings.paper] || PAPERS.newsprint;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    const bodySize = Math.max(7, fontSize * layout.body);
    const lineH = bodySize * 1.24;
    setBody(ctx, bodySize);
    const space = measure(ctx, ' ');
    const inkA = rgba(paper.ink, .86);
    const pad = fontSize * .22;
    /* The column holding the pinned word: wide enough to hold it plus running text either side. */
    const sideL = bodySize * (3 + hash(cut.seed + 1) * 10 * layout.gap / 1.4);
    const sideR = bodySize * (3 + hash(cut.seed + 2) * 10 * layout.gap / 1.4);
    let colL = cx - wordWidth / 2 - pad - sideL;
    let colR = cx + wordWidth / 2 + pad + sideR;
    const colW = colR - colL;
    const gutter = bodySize * 1.5;
    const columns = [];
    const spread = Math.max(1, layout.cols);
    /* Columns tile outward from the word's column until they leave the frame. */
    for (let i = -spread - 1; i <= spread + 1; i++) columns.push({ l: colL + i * (colW + gutter), r: colR + i * (colW + gutter), home: i === 0 });
    const topRow = Math.floor((0 - cy) / lineH) - 1, botRow = Math.ceil((h - cy) / lineH) + 1;
    columns.forEach((col, ci) => {
      if (col.r < -10 || col.l > w + 10) return;
      const headBlock = layout.head && !col.home && (ci + cut.layout) % 2 === 0;
      for (let k = topRow; k <= botRow; k++) {
        const y = cy + k * lineH + bodySize * .34; /* baseline so row 0 is centred on cy */
        if (col.home && Math.abs(k) * lineH < fontSize * .74 + bodySize * .3) {
          setRow(ctx, inkA, col.l, cx - wordWidth / 2 - pad - space * .6, y, cut.seed * 7 + ci + k * 2.3, extra, 'justify', false);
          setRow(ctx, inkA, cx + wordWidth / 2 + pad + space * .6, col.r, y, cut.seed * 11 + ci + k * 3.1, extra, 'justify', false);
          continue;
        }
        /* Paragraph breaks and headline blocks make the page read like real newsprint. */
        const para = hash(cut.seed * .91 + ci * 5.3 + Math.floor(k / 7) * 3.7);
        if (k % 7 === 6 && para > .35) continue;
        if (headBlock && k >= -6 && k <= -3 && settings.backdrop === 'broadsheet') {
          if (k === -6) {
            const hs = bodySize * 2.7;
            setHead(ctx, hs, style);
            ctx.fillStyle = rgba(paper.ink, .92);
            const title = HEADLINES[Math.floor(hash(cut.seed + ci * 3.3) * HEADLINES.length) % HEADLINES.length].toUpperCase();
            ctx.fillText(title, col.l, y + hs * .5, col.r - col.l);
            setBody(ctx, bodySize);
          }
          continue;
        }
        if (layout.photo && settings.backdrop === 'broadsheet' && !col.home && k >= 2 && k <= 6) {
          if (k === 2) {
            const px = col.l, py = y - lineH * .8, pw = Math.min(col.r - col.l, bodySize * 16), ph = lineH * 4.6;
            ctx.fillStyle = rgba(paper.ink, .78);
            ctx.fillRect(px, py, pw, ph);
            const gg = ctx.createLinearGradient(px, py, px, py + ph);
            gg.addColorStop(0, 'rgba(255,255,255,.28)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = gg;
            ctx.fillRect(px, py, pw, ph);
            ctx.fillStyle = rgba(paper.ink, .86);
          }
          continue;
        }
        const indent = para > .8 && k % 7 === 0 ? bodySize * 1.4 : 0;
        setRow(ctx, inkA, col.l + indent, col.r, y, cut.seed * 13 + ci * 29 + k * 1.7, extra, k % 9 === 8 ? 'left' : 'justify', k % 7 === 0);
      }
    });
    ctx.restore();
  }

  /* ---------------------------------------------------------------- scene */
  function computeScene(ctx, w, h, style, lines, time, settings) {
    const t = Number(time) || 0;
    const stack = U.lineStack(lines, t, .2, .22);
    const item = stack.find(entry => entry.role === 'cur') || stack[stack.length - 1];
    if (!item?.line) return null;
    const words = U.wordsFor(item.line, item.next)
      .map(word => ({ ...word, text: applyCasing(word.text, settings.casing) }))
      .filter(word => word.text);
    if (!words.length) return null;
    /* Pinned word: the one being sung, held until the next word starts. */
    let index = U.activeWordIndex(words, t);
    if (index < 0) index = 0;
    const word = words[index];
    const safe = U.safeArea(w, h);
    const unit = Math.min(w, h);
    const base = Number(style?.fontSize) > 0 ? Number(style.fontSize) * 1.15 : unit * .15;
    let fontSize = clamp(base, unit * .06, unit * .3);
    ctx.save();
    const fit = () => { setBody(ctx, fontSize, 700); return measure(ctx, word.text); };
    let wordWidth = fit();
    const maxWidth = safe.width * .86;
    while (wordWidth > maxWidth && fontSize > 10) { fontSize = Math.max(10, fontSize * .94); wordWidth = fit(); }
    ctx.restore();
    const cx = w / 2, cy = safe.top + safe.height * .46;
    const dur = Math.max(.12, word.endTime - word.time);
    const u = Math.max(0, t - word.time);
    /* Cut rhythm: ~10 cuts per second at the default speed; a touch of swing keeps it from feeling mechanical. */
    const speed = .5 + settings.motion / 100;
    const cutDur = Math.max(.045, .105 / speed);
    const k = Math.floor(u / cutDur);
    const wordSeed = index * 17 + (Number(item.index) || 0) * 101;
    const layout = (k * 5 + Math.floor(hash(wordSeed) * 14)) % LAYOUTS.length;
    const cut = { k, layout, seed: wordSeed * 3.17 + k * 1.91 + layout * .37, age: (u - k * cutDur) / cutDur, aged: k > 0 && k % 7 === 6 };
    const extra = words.map(entry => entry.text.toLowerCase()).filter(text => text.length > 2 && text !== word.text.toLowerCase());
    const zoom = 1 + settings.zoom / 100 * .09 * clamp(u / Math.max(.4, dur));
    return { stack, item, words, index, word, w, h, cx, cy, fontSize, wordWidth, cut, extra, zoom, t };
  }

  function withZoom(ctx, scene, fn) {
    ctx.save();
    ctx.translate(scene.cx, scene.cy);
    ctx.scale(scene.zoom, scene.zoom);
    ctx.translate(-scene.cx, -scene.cy);
    fn();
    ctx.restore();
  }

  function highlightBox(scene) {
    const pad = scene.fontSize * .2;
    return { x: scene.cx - scene.wordWidth / 2 - pad, y: scene.cy - scene.fontSize * .74, w: scene.wordWidth + pad * 2, h: scene.fontSize * 1.34 };
  }

  function paintBackground(ctx, w, h, style, settings, scene) {
    const paper = PAPERS[settings.paper] || PAPERS.newsprint;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = paper.mid;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(plate(w, h, settings.paper, !!scene?.cut.aged, settings.texture), 0, 0, w, h);
    if (scene && settings.backdrop !== 'none') {
      withZoom(ctx, scene, () => paintPage(ctx, scene, scene.cut, settings, style));
    }
    if (scene) {
      /* Highlighter: multiplied over the page so the paper shows through, rough-edged like a real swipe. */
      withZoom(ctx, scene, () => {
        const box = highlightBox(scene);
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = settings.highlight;
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.fillStyle = rgba(settings.highlight, .55);
        ctx.fillRect(box.x - box.h * .05, box.y + box.h * .08, box.w + box.h * .1, box.h * .78);
        ctx.globalCompositeOperation = 'source-over';
      });
      /* Cut flash: the new page lands a hair brighter, then settles. */
      const flash = Math.max(0, 1 - scene.cut.age * 3.2) * .07;
      if (flash > .002) { ctx.fillStyle = `rgba(255,255,255,${flash.toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
    }
    ctx.restore();
  }

  function paintForeground(ctx, w, h, style, settings, scene) {
    if (!scene) return;
    const paper = PAPERS[settings.paper] || PAPERS.newsprint;
    const color = style?.textColor && !/^#f{3}(f{3})?$/i.test(style.textColor) ? style.textColor : paper.ink;
    ctx.save();
    withZoom(ctx, scene, () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      setBody(ctx, scene.fontSize, 700);
      ctx.fillStyle = color;
      ctx.fillText(scene.word.text, scene.cx, scene.cy + scene.fontSize * .02);
    });
    if (settings.caption === 'on') {
      /* Running line: a paper label under the pinned word so the full lyric stays readable. */
      const safe = U.safeArea(w, h);
      const unit = Math.min(w, h);
      let size = clamp(scene.fontSize * .34, unit * .028, unit * .05);
      const text = scene.words.map(word => word.text).join(' ');
      setBody(ctx, size, 400);
      let width = measure(ctx, text);
      const maxW = safe.width * .92;
      while (width > maxW && size > 9) { size *= .95; setBody(ctx, size, 400); width = measure(ctx, text); }
      const labelH = size * 1.9, labelW = Math.min(maxW, width) + size * 1.6;
      const y = Math.min(safe.bottom - labelH, scene.cy + scene.fontSize * 1.5);
      ctx.globalAlpha = 1;
      ctx.fillStyle = rgba(paper.mid, .94);
      ctx.fillRect(w / 2 - labelW / 2, y, labelW, labelH);
      ctx.strokeStyle = rgba(paper.ink, .5);
      ctx.lineWidth = Math.max(1, size * .06);
      ctx.strokeRect(w / 2 - labelW / 2, y, labelW, labelH);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      let x = w / 2 - Math.min(maxW, width) / 2;
      const space = measure(ctx, ' ');
      scene.words.forEach((word, i) => {
        const ww = measure(ctx, word.text);
        ctx.fillStyle = i === scene.index ? rgba(paper.ink, 1) : rgba(paper.ink, i < scene.index ? .72 : .42);
        if (i === scene.index) {
          ctx.fillStyle = rgba(settings.highlight, 1);
          ctx.fillRect(x - size * .15, y + labelH * .2, ww + size * .3, labelH * .6);
          ctx.fillStyle = rgba(paper.ink, 1);
        }
        ctx.fillText(word.text, x, y + labelH / 2);
        x += ww + space;
      });
    }
    ctx.restore();
  }

  function matchcut(ctx, w, h, style, lines, time, _artwork, layer) {
    if (!Array.isArray(lines) || !lines.length || !ctx) return;
    const settings = window.kefeMatchcutSettings || DEFAULTS;
    const scene = computeScene(ctx, w, h, style, lines, Number(time) || 0, settings);
    if (!layer?.foregroundOnly) paintBackground(ctx, w, h, style, settings, scene);
    if (!layer?.backgroundOnly) paintForeground(ctx, w, h, style, settings, scene);
  }
  /* The style layer keeps the opaque newsprint out of foreground glow/outline passes. */
  matchcut.kefeSplitBackground = true;
  E.matchcut = matchcut;

  /* ------------------------------------------------------------------ UI */
  function mountControls() {
    const gallery = document.getElementById('lyricEffectOptions');
    if (!gallery || document.getElementById('kefeMatchcutControls')) return;
    const host = document.createElement('div');
    host.className = 'kefe-matchcut-controls';
    host.id = 'kefeMatchcutControls';
    const title = document.createElement('div');
    title.className = 'kefe-matchcut-controls-title';
    title.textContent = 'Match Cut look';
    host.appendChild(title);
    const save = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(window.kefeMatchcutSettings)); } catch (_) {} window.kefeLyrics?.redraw?.(); };
    const addSelect = (key, label, options, wide = false) => {
      const wrap = document.createElement('label');
      wrap.className = 'kefe-matchcut-control' + (wide ? ' kefe-matchcut-control-wide' : '');
      const name = document.createElement('span'); name.textContent = label;
      const select = document.createElement('select'); select.className = 'kefe-select'; select.dataset.setting = key;
      select.setAttribute('aria-label', label);
      options.forEach(([value, text]) => { const option = document.createElement('option'); option.value = value; option.textContent = text; select.appendChild(option); });
      select.value = String(window.kefeMatchcutSettings[key]);
      select.addEventListener('change', () => { window.kefeMatchcutSettings[key] = select.value; save(); });
      wrap.append(name, select); host.appendChild(wrap);
    };
    const addRange = (key, label, min, max, step, suffix) => {
      const wrap = document.createElement('label');
      wrap.className = 'kefe-matchcut-control';
      const head = document.createElement('span');
      const name = document.createElement('b'); name.textContent = label;
      const output = document.createElement('output'); output.textContent = window.kefeMatchcutSettings[key] + suffix;
      head.append(name, output);
      const input = document.createElement('input'); input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = window.kefeMatchcutSettings[key];
      input.setAttribute('aria-label', label);
      input.addEventListener('input', () => {
        const value = Number(input.value);
        window.kefeMatchcutSettings[key] = value; output.textContent = value + suffix; save();
      });
      wrap.append(head, input); host.appendChild(wrap);
    };
    addSelect('paper', 'Paper', [['newsprint', 'Newsprint'], ['sepia', 'Aged sepia'], ['slate', 'Blue press']]);
    addSelect('highlight', 'Highlighter', [['#ffe83d', 'Yellow'], ['#ff8ad4', 'Pink'], ['#8adeff', 'Blue'], ['#b8f26d', 'Green']]);
    addSelect('casing', 'Letter case', [['upper', 'UPPERCASE'], ['original', 'Original'], ['lower', 'lowercase']]);
    addSelect('caption', 'Show full line', [['on', 'On'], ['off', 'Off']]);
    addRange('motion', 'Cut speed', 0, 100, 1, '%');
    addRange('zoom', 'Push-in', 0, 100, 1, '%');
    addRange('texture', 'Paper grain', 0, 100, 1, '%');
    addSelect('backdrop', 'Page', [['broadsheet', 'Broadsheet + headlines'], ['columns', 'Text columns'], ['none', 'Blank paper']], true);
    (gallery.closest('.kefe-lyric-effect-carousel') || gallery).insertAdjacentElement('afterend', host);
    const sync = () => { host.hidden = document.querySelector('.kefe-lyric-effect-option.active')?.dataset.effect !== 'matchcut'; };
    window.addEventListener('kefe-effect-change', sync); sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountControls, { once: true });
  else mountControls();
})();
