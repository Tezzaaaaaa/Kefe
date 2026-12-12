/* KEFE Type Pairings — editorial typography on textured paper.
   Lyrics are set in ONE typeface (eight to choose from, each the display face of a pairing);
   the pairing itself — display face with an overlapping script/accent face — is used only for
   the opening title card (song title + artist). Ink on cream stock with printed-ink texture;
   words ink in as they are sung. Deterministic: preview and export render identical frames. */
(() => {
  'use strict';
  const U = window.kefeEffectUtils;
  const E = window.kefeEffects = window.kefeEffects || {};
  if (!U) { console.error('[typepair] effects/core.js is required'); return; }

  const SETTINGS_KEY = 'kefe.typepair.settings.v1';
  const DEFAULTS = { typeface: 'didone', pairing: 'auto', paper: 'cream', ink: '#1f7a64', texture: 55 };
  const PAPERS = {
    cream: { top: '#f4eee1', low: '#ebe3d1', fibre: '120,100,60' },
    blush: { top: '#f6e9e4', low: '#ecd7d0', fibre: '130,90,80' },
    stone: { top: '#e9e8e4', low: '#d9d7d0', fibre: '90,90,80' },
    night: { top: '#15181a', low: '#0b0d0e', fibre: '255,255,255' }
  };
  const INKS = [['#1f7a64', 'Teal green'], ['#1b2a4a', 'Navy'], ['#8a2a2f', 'Oxblood'], ['#17181a', 'Black'], ['#e8e2d0', 'Bone']];
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, Number(value) || 0));
  const validColor = value => /^#[0-9a-f]{6}$/i.test(String(value || ''));
  const hash = value => { const n = Math.sin(value * 12.9898 + 78.233) * 43758.5453; return n - Math.floor(n); };

  /* Each pairing: display face (a) and accent face (b), how b sits on a, plus weights and case. */
  const PAIRINGS = [
    { id: 'didone',   name: 'Didone + Script',
      a: { label: 'Didone Black Italic', font: '"Playfair Display Black", Georgia, serif', weight: 900, style: 'italic', upper: true, track: -.02 },
      b: { font: '"Great Vibes", cursive', weight: 400, upper: false, scale: .78, draw: true },
      bx: .5, by: .36, bAlign: 'right', rot: -.03 },
    { id: 'geometric', name: 'Geometric + Script',
      a: { label: 'Geometric Bold', font: 'Jost, "Futura", sans-serif', weight: 700, upper: true, track: .02 },
      b: { font: 'Allura, cursive', weight: 400, upper: false, scale: .95, draw: true },
      bx: .08, by: .5, bAlign: 'center', rot: -.05 },
    { id: 'swash',    name: 'Grotesque + Swash',
      a: { label: 'Grotesque Heavy', font: '"Inter Tight", Helvetica, Arial, sans-serif', weight: 800, upper: true, track: 0, rows: 2 },
      b: { font: '"Pinyon Script", cursive', weight: 400, upper: false, scale: 1.05, draw: true },
      bx: -.5, by: -.52, bAlign: 'left', rot: -.02 },
    { id: 'stroke',   name: 'Outline + Brush',
      a: { label: 'Condensed Outline', font: '"Bebas Neue", Impact, sans-serif', weight: 400, upper: true, track: .01, outline: true },
      b: { font: 'Yellowtail, cursive', weight: 400, upper: false, scale: .95, draw: true },
      bx: 0, by: .08, bAlign: 'center', rot: -.07, plate: true },
    { id: 'retro',    name: 'Heavy Sans + Retro Script',
      a: { label: 'Rounded Heavy Sans', font: 'Montserrat, Helvetica, sans-serif', weight: 800, upper: false, track: -.03 },
      b: { font: 'Courgette, cursive', weight: 400, upper: false, scale: .42, draw: true },
      bx: -.5, by: .58, bAlign: 'left', rot: -.035 },
    { id: 'brush',    name: 'Brush Script + Caps',
      a: { label: 'Brush Script', font: '"Kaushan Script", cursive', weight: 400, upper: false, track: 0, rot: -.08, scale: 1.12 },
      b: { font: 'Montserrat, Helvetica, sans-serif', weight: 700, upper: true, scale: .24, track: .42 },
      bx: 0, by: .56, bAlign: 'center', rot: 0 },
    { id: 'deco',     name: 'Tall Deco + Light Caps',
      a: { label: 'Tall Deco Serif', font: '"Cormorant Garamond", Georgia, serif', weight: 500, upper: true, track: .03, stretchY: 1.32 },
      b: { font: 'Montserrat, Helvetica, sans-serif', weight: 300, upper: true, scale: .2, track: .36 },
      bx: 0, by: .34, bAlign: 'center', rot: 0 },
    { id: 'poster',   name: 'Serif Italic + Tracked Caps',
      a: { label: 'Serif Italic', font: '"DM Serif Display", Georgia, serif', weight: 400, style: 'italic', upper: false, track: -.01 },
      b: { font: 'Montserrat, Helvetica, sans-serif', weight: 700, upper: true, scale: .2, track: .3 },
      bx: .02, by: .46, bAlign: 'center', rot: -.055 }
  ];

  const normaliseSettings = value => {
    const next = { ...DEFAULTS, ...(value && typeof value === 'object' ? value : {}) };
    if (!PAIRINGS.some(pair => pair.id === next.typeface)) next.typeface = DEFAULTS.typeface;
    if (next.pairing !== 'auto' && !PAIRINGS.some(pair => pair.id === next.pairing)) next.pairing = 'auto';
    if (!PAPERS[next.paper]) next.paper = DEFAULTS.paper;
    next.ink = validColor(next.ink) ? next.ink.toLowerCase() : DEFAULTS.ink;
    next.texture = clamp(next.texture, 0, 100);
    return next;
  };
  const readSettings = () => {
    try { return normaliseSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')); }
    catch (_) { return { ...DEFAULTS }; }
  };
  window.kefeTypepairSettings = readSettings();

  const fontString = (face, size) => `${face.style === 'italic' ? 'italic ' : ''}${face.weight} ${Math.max(6, size).toFixed(1)}px ${face.font}`;
  const rgba = (hex, alpha) => {
    const v = validColor(hex) ? hex : DEFAULTS.ink;
    return `rgba(${parseInt(v.slice(1, 3), 16)},${parseInt(v.slice(3, 5), 16)},${parseInt(v.slice(5, 7), 16)},${clamp(alpha).toFixed(4)})`;
  };

  /* ------------------------------------------------------------ paper (cached) */
  const paperCache = new Map();
  function paperPlate(w, h, paperKey, texture) {
    const key = [w, h, paperKey, Math.round(texture / 10)].join('|');
    let canvas = paperCache.get(key);
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w)); canvas.height = Math.max(1, Math.ceil(h));
    const c = canvas.getContext('2d');
    if (c) {
      const paper = PAPERS[paperKey] || PAPERS.cream;
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, paper.top); g.addColorStop(1, paper.low);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      const t = clamp(texture / 100), unit = Math.min(w, h);
      /* Cold-press watercolour stock: soft mottling plus fibres. */
      const blots = Math.round(40 + t * 140);
      for (let i = 0; i < blots; i++) {
        const x = hash(i * 1.3) * w, y = hash(i * 2.7 + 5) * h, r = unit * (.03 + hash(i + 9) * .09);
        const rg = c.createRadialGradient(x, y, 0, x, y, r);
        const dark = hash(i + 4) > .5;
        rg.addColorStop(0, dark ? `rgba(${paper.fibre},${(.035 * t).toFixed(3)})` : `rgba(255,255,255,${(.05 * t).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = rg; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      const specks = Math.round(900 + t * 3200);
      for (let i = 0; i < specks; i++) {
        const s = .5 + hash(i + 3) * 1.6;
        c.fillStyle = hash(i + 6) > .5 ? `rgba(${paper.fibre},${(.05 + hash(i + 8) * .1 * t).toFixed(3)})` : `rgba(255,255,255,${(.08 + hash(i + 2) * .16 * t).toFixed(3)})`;
        c.fillRect(hash(i + 1) * w, hash(i + 7) * h, s * (hash(i + 5) > .8 ? 3 : 1), s);
      }
      const v = c.createRadialGradient(w / 2, h / 2, unit * .35, w / 2, h / 2, Math.max(w, h) * .75);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(40,30,10,.14)');
      c.fillStyle = v; c.fillRect(0, 0, w, h);
    }
    paperCache.set(key, canvas);
    if (paperCache.size > 8) paperCache.delete(paperCache.keys().next().value);
    return canvas;
  }

  /* ------------------------------------------------------------ layout */
  function splitLine(words) {
    if (words.length <= 1) return { a: words.slice(), b: [] };
    const mid = Math.ceil(words.length / 2);
    return { a: words.slice(0, mid), b: words.slice(mid) };
  }
  const caseOf = (text, face) => face.upper ? text.toUpperCase() : text;
  function setFace(ctx, face, size) {
    ctx.font = fontString(face, size);
    if ('letterSpacing' in ctx) ctx.letterSpacing = ((face.track || 0) * size).toFixed(2) + 'px';
  }
  function measureRun(ctx, words, face, size) {
    setFace(ctx, face, size);
    const gap = ctx.measureText(' ').width + (face.track || 0) * size;
    let total = 0;
    const widths = words.map(word => { const wd = ctx.measureText(caseOf(word.text, face)).width; total += wd; return wd; });
    return { widths, gap, width: total + gap * Math.max(0, words.length - 1) };
  }

  function layoutLockup(ctx, pair, parts, w, h, style, safe) {
    const unit = Math.min(w, h);
    const maxW = safe.width * .88;
    const maxH = safe.height * .78;
    let size = clamp((Number(style?.fontSize) || unit * .13) * 2.5, unit * .08, unit * .5) * (pair.a.scale || 1);
    let rows, bRun, aSize, bSize, box;
    for (let guard = 0; guard < 40; guard++) {
      aSize = size; bSize = size * (pair.b.scale || .8);
      const wantRows = parts.b.length ? (pair.a.rows || 1) : 1;
      rows = [parts.a];
      const aRun = measureRun(ctx, parts.a, pair.a, aSize);
      const need = Math.min(3, parts.a.length, Math.max(wantRows, Math.ceil(aRun.width / maxW)));
      if (need > 1) {
        rows = [];
        const per = parts.a.length / need;
        for (let r = 0; r < need; r++) rows.push(parts.a.slice(Math.round(r * per), Math.round((r + 1) * per)));
        rows = rows.filter(row => row.length);
      }
      const runs = rows.map(row => measureRun(ctx, row, pair.a, aSize));
      const aW = Math.max(...runs.map(run => run.width));
      bRun = parts.b.length ? measureRun(ctx, parts.b, pair.b, bSize) : null;
      const stretch = pair.a.stretchY || 1;
      const lineH = aSize * .92 * stretch;
      const aH = lineH * rows.length;
      const bW = bRun ? bRun.width : 0;
      const capTop = -aSize * .74 * stretch;
      const lastBase = (rows.length - 1) * lineH;
      const bbRel = bRun ? lastBase + pair.by * aSize * stretch : 0;
      const bottom = Math.max(lastBase + aSize * .2, bRun ? bbRel + bSize * .32 : 0);
      const totalH = bottom - capTop;
      const spread = Math.max(aW, bW) / 2;
      box = { aW, aH, lineH, runs, rows, bW, capTop, bbRel, totalH, width: spread * 2 };
      if (box.width <= maxW && totalH <= maxH) break;
      size *= .93;
      if (size < 12) break;
    }
    return { size: aSize, bSize, rows, bRun, box };
  }

  /* ------------------------------------------------------------ painting */
  function drawWords(ctx, words, run, face, size, x0, y, color, t, mode, extra) {
    /* mode 'ink': words fade/rise in when sung. mode 'draw': script words wipe on left to right. */
    let x = x0;
    setFace(ctx, face, size);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    words.forEach((word, i) => {
      const text = caseOf(word.text, face);
      const wd = run.widths[i];
      const sung = U.wordProgress(word, t, .1);
      const enter = U.smoother((t - (word.time - .1)) / .22);
      const alpha = (.16 + .84 * enter) * (extra.alpha ?? 1);
      if (alpha > .004) {
        ctx.save();
        const rise = mode === 'ink' ? (1 - enter) * size * .08 : 0;
        ctx.translate(x, y + rise);
        if (face.stretchY) ctx.scale(1, face.stretchY);
        let reveal = 1;
        if (mode === 'draw') {
          reveal = clamp(.12 + .88 * Math.max(sung.sweep, t >= word.endTime ? 1 : 0));
          if (t < word.time - .1) reveal = .12;
          ctx.beginPath(); ctx.rect(-size * .2, -size * 1.4, (wd + size * .4) * reveal, size * 2.2); ctx.clip();
        }
        ctx.globalAlpha = alpha;
        if (extra.outline) {
          ctx.lineWidth = Math.max(1, size * .014);
          ctx.strokeStyle = color; ctx.lineJoin = 'miter';
          ctx.strokeText(text, 0, 0);
        } else {
          ctx.fillStyle = color;
          ctx.fillText(text, 0, 0);
        }
        ctx.restore();
      }
      x += wd + run.gap;
    });
  }

  function computeScene(ctx, w, h, style, lines, time, settings) {
    const t = Number(time) || 0;
    const stack = U.lineStack(lines, t, .22, .24);
    const item = stack.find(entry => entry.role === 'cur') || stack[stack.length - 1];
    if (!item?.line) return null;
    const words = U.wordsFor(item.line, item.next).filter(word => word.text);
    if (!words.length) return null;
    const index = Number(item.index) || 0;
    void index;
    const pair = PAIRINGS.find(entry => entry.id === settings.typeface) || PAIRINGS[0];
    const safe = U.safeArea?.(w, h) || { left: w * .05, top: h * .05, width: w * .9, height: h * .9 };
    const parts = { a: words, b: [] }; /* lyrics: one typeface, no accent face */
    const lay = layoutLockup(ctx, pair, parts, w, h, style, safe);
    return { item, pair, parts, lay, safe, t, alpha: clamp(item.alpha == null ? 1 : item.alpha) };
  }

  function paintBackground(ctx, w, h, settings) {
    ctx.save();
    ctx.globalAlpha = 1;
    const paper = PAPERS[settings.paper] || PAPERS.cream;
    ctx.fillStyle = paper.top;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(paperPlate(w, h, settings.paper, settings.texture), 0, 0, w, h);
    ctx.restore();
  }

  function paintForeground(ctx, w, h, style, settings, scene) {
    if (!scene) return;
    const { pair, parts, lay, safe, t, alpha } = scene;
    const { box } = lay;
    const custom = style?.textColor && !/^#f{3}(f{3})?$/i.test(String(style.textColor)) ? style.textColor : settings.ink;
    const ink = validColor(custom) ? custom : settings.ink;
    const cx = safe.left + safe.width / 2;
    const y0 = safe.top + (safe.height - box.totalH) / 2 - box.capTop; /* baseline of display row 0 */
    const lineH = box.lineH;
    const enterLine = U.smoother((t - (Number(scene.item.line.time) || 0) + .08) / .25);
    const midY = y0 + box.capTop + box.totalH / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, midY);
    ctx.rotate((pair.a.rot || 0) * enterLine);
    ctx.translate(-cx, -midY);
    box.rows.forEach((row, rowIndex) => {
      const run = box.runs[rowIndex];
      drawWords(ctx, row, run, pair.a, lay.size, cx - run.width / 2, y0 + lineH * rowIndex, ink, t, 'ink', { outline: pair.a.outline, alpha: 1 });
    });
    ctx.restore();
    if (lay.bRun && parts.b.length) {
      const bw = lay.bRun.width;
      const left = pair.bAlign === 'left' ? cx + pair.bx * box.aW : pair.bAlign === 'right' ? cx + pair.bx * box.aW - bw : cx + pair.bx * box.aW - bw / 2;
      const baseline = y0 + box.bbRel;
      ctx.save();
      ctx.globalAlpha = alpha;
      const pivotX = left + bw / 2;
      ctx.translate(pivotX, baseline);
      ctx.rotate((pair.rot || 0) * enterLine);
      ctx.translate(-pivotX, -baseline);
      if (pair.plate) {
        const paper = PAPERS[settings.paper] || PAPERS.cream;
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineWidth = lay.bSize * .16;
        ctx.strokeStyle = paper.top;
        ctx.globalAlpha = alpha * .96;
        setFace(ctx, pair.b, lay.bSize);
        let px = left;
        parts.b.forEach((word, i) => { ctx.strokeText(caseOf(word.text, pair.b), px, baseline); px += lay.bRun.widths[i] + lay.bRun.gap; });
        ctx.restore();
      }
      drawWords(ctx, parts.b, lay.bRun, pair.b, lay.bSize, left, baseline, ink, t, pair.b.draw ? 'draw' : 'ink', { alpha: 1 });
      ctx.restore();
    }
    /* Printed-ink texture: paper-coloured speckle knocked out of the letters only. */
    const tex = clamp(settings.texture / 100);
    if (tex > .02) {
      const paper = PAPERS[settings.paper] || PAPERS.cream;
      const x = safe.left, y = y0 + box.capTop - lay.size * .3, ww = safe.width, hh = box.totalH + lay.size * .8;
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      const n = Math.round(500 + tex * 2200);
      for (let i = 0; i < n; i++) {
        const s = Math.max(.7, Math.min(w, h) * (.0007 + hash(i + 9) * .0016));
        ctx.fillStyle = `rgba(${paper.fibre.split(',').map(v => Math.min(255, Number(v) + 120)).join(',')},${(.35 + hash(i + 4) * .5).toFixed(2)})`;
        ctx.fillRect(x + hash(i * 1.7 + 3) * ww, y + hash(i * 2.3 + 8) * hh, s, s * (hash(i + 2) > .7 ? 2.4 : 1));
      }
      ctx.restore();
    }
  }

  function typepair(ctx, w, h, style, lines, time, _artwork, layer) {
    if (!Array.isArray(lines) || !lines.length || !ctx) return;
    const settings = window.kefeTypepairSettings || DEFAULTS;
    if (!layer?.foregroundOnly) paintBackground(ctx, w, h, settings);
    if (layer?.backgroundOnly) return;
    const scene = computeScene(ctx, w, h, style, lines, Number(time) || 0, settings);
    paintForeground(ctx, w, h, style, settings, scene);
  }
  /* Opening title card: the pairing lockup — song title in the display face, artist in the accent face. */
  function drawTitleCard(ctx, w, h, info) {
    const settings = window.kefeTypepairSettings || DEFAULTS;
    const title = String(info?.title || '').trim(), artist = String(info?.artist || info?.album || '').trim();
    if (!title && !artist) return false;
    /* 'auto' = the pairing built around the lyric typeface that is selected, so card and lyrics agree. */
    const basePair = PAIRINGS.find(entry => entry.id === (settings.pairing === 'auto' ? settings.typeface : settings.pairing)) || PAIRINGS[0];
    const pair = { ...basePair, plate: true, by: (basePair.by || 0) + (basePair.id === 'swash' ? 1.0 : .14), b: { ...basePair.b, scale: (basePair.b.scale || 1) * .78 } }; /* paper halo keeps the overlapping accent legible */
    const toWords = text => text.split(/\s+/).filter(Boolean).map(text => ({ text, time: -99, endTime: -98 }));
    const parts = { a: toWords(title || artist), b: title ? toWords(artist) : [] };
    const safe = U.safeArea?.(w, h) || { left: w * .05, top: h * .05, width: w * .9, height: h * .9 };
    const style = { fontSize: Math.min(w, h) * .13, textColor: '' };
    ctx.save();
    if (window.kefeVisualiserBehindEffects !== true) paintBackground(ctx, w, h, settings);
    const lay = layoutLockup(ctx, pair, parts, w, h, style, safe);
    paintForeground(ctx, w, h, style, settings, { item: { line: { time: -99 } }, pair, parts, lay, safe, t: 0, alpha: 1 });
    const detail = [info?.album, info?.year].map(v => String(v || '').trim()).filter(Boolean).join('  ·  ');
    if (detail && title) {
      const dSize = Math.max(11, Math.min(w, h) * .028);
      ctx.save();
      ctx.font = `600 ${dSize}px Montserrat, "Inter Tight", system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${dSize * .32}px`;
      ctx.fillStyle = style.textColor || settings.ink;
      ctx.globalAlpha *= .82;
      ctx.fillText(detail.toUpperCase(), w / 2, Math.min(safe.top + safe.height, h * .93) - dSize * .4);
      ctx.restore();
    }
    ctx.restore();
    return true;
  }
  typepair.drawTitleCard = drawTitleCard;
  typepair.kefeSplitBackground = true;
  E.typepair = typepair;

  /* ------------------------------------------------------------------ UI */
  function warmFonts() {
    if (!document.fonts?.load) return;
    const jobs = [];
    PAIRINGS.forEach(pair => [pair.a, pair.b].forEach(face => jobs.push(document.fonts.load(fontString(face, 48), 'Aa'))));
    Promise.all(jobs).then(() => window.kefeLyrics?.redraw?.()).catch(() => {});
  }
  function mountControls() {
    warmFonts();
    const gallery = document.getElementById('lyricEffectOptions');
    if (!gallery || document.getElementById('kefeTypepairControls')) return;
    const host = document.createElement('div');
    host.className = 'kefe-matchcut-controls kefe-typepair-controls';
    host.id = 'kefeTypepairControls';
    const title = document.createElement('div');
    title.className = 'kefe-matchcut-controls-title';
    title.textContent = 'Type Pairings look';
    host.appendChild(title);
    const save = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(window.kefeTypepairSettings)); } catch (_) {} window.kefeLyrics?.redraw?.(); };
    const addSelect = (key, label, options, wide = false) => {
      const wrap = document.createElement('label');
      wrap.className = 'kefe-matchcut-control' + (wide ? ' kefe-matchcut-control-wide' : '');
      const name = document.createElement('span'); name.textContent = label;
      const select = document.createElement('select'); select.className = 'kefe-select'; select.dataset.setting = key;
      select.setAttribute('aria-label', label);
      options.forEach(([value, text]) => { const option = document.createElement('option'); option.value = value; option.textContent = text; select.appendChild(option); });
      select.value = String(window.kefeTypepairSettings[key]);
      select.addEventListener('change', () => { window.kefeTypepairSettings[key] = select.value; save(); });
      wrap.append(name, select); host.appendChild(wrap);
    };
    const addRange = (key, label, min, max, step, suffix) => {
      const wrap = document.createElement('label');
      wrap.className = 'kefe-matchcut-control';
      const head = document.createElement('span');
      const name = document.createElement('b'); name.textContent = label;
      const output = document.createElement('output'); output.textContent = window.kefeTypepairSettings[key] + suffix;
      head.append(name, output);
      const input = document.createElement('input'); input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = window.kefeTypepairSettings[key];
      input.setAttribute('aria-label', label);
      input.addEventListener('input', () => { const value = Number(input.value); window.kefeTypepairSettings[key] = value; output.textContent = value + suffix; save(); });
      wrap.append(head, input); host.appendChild(wrap);
    };
    addSelect('typeface', 'Lyric typeface', PAIRINGS.map(pair => [pair.id, pair.a.label || pair.name.split(' + ')[0]]), true);
    addSelect('pairing', 'Title card pairing', [['auto', 'Match lyric typeface'], ...PAIRINGS.map(pair => [pair.id, pair.name])], true);
    addSelect('paper', 'Paper', [['cream', 'Cream'], ['blush', 'Blush'], ['stone', 'Stone'], ['night', 'Night']]);
    addSelect('ink', 'Ink', INKS);
    addRange('texture', 'Paper and ink texture', 0, 100, 1, '%');
    (gallery.closest('.kefe-lyric-effect-carousel') || gallery).insertAdjacentElement('afterend', host);
    const sync = () => { host.hidden = document.querySelector('.kefe-lyric-effect-option.active')?.dataset.effect !== 'typepair'; };
    window.addEventListener('kefe-effect-change', sync); sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountControls, { once: true });
  else mountControls();
})();
