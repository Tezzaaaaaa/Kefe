/* KEFE Match Cut — cinematic editorial lyric typography.
   A photographed front page as the instrument of the cut: a dark room bleeds away
   into an extreme close-up of a tilted, aged broadsheet. The lyric line is set twice,
   the way a real page carries it — once as a heavy grotesque front-page headline
   (printed, static, misregistered like a letterpress plate) and once as a light
   old-style serif running sentence across the middle of the page. The only motion
   is the editor's mark: a yellow highlighter sweeps across the active phrase and a
   dark-navy marker ellipse scribbles itself around it, and the depth of field
   follows the mark. Offline export is deterministic: blurred and sharp plates are
   cached, the focus mask is a pure function of time and active-word geometry. */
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
    dof: 55,
    backdrop: 'broadsheet',
    reveal: 'words',
    casing: 'original'
  };
  const PAPERS = {
    newsprint: { top: '#f2ecdd', mid: '#e7dfcd', low: '#c6bda6', ink: '#211d17', stain: '#8a7a52' },
    sepia:     { top: '#f0e5c6', mid: '#e3d3ac', low: '#c0ab82', ink: '#261b10', stain: '#77562c' },
    slate:     { top: '#e7ebef', mid: '#d2d8df', low: '#a6b0bb', ink: '#151c26', stain: '#45566e' }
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
    next.dof = clamp(next.dof, 0, 100);
    if (!['broadsheet', 'columns', 'none'].includes(next.backdrop)) next.backdrop = DEFAULTS.backdrop;
    if (!['words', 'line'].includes(next.reveal)) next.reveal = DEFAULTS.reveal;
    if (!['original', 'upper', 'lower'].includes(next.casing)) next.casing = DEFAULTS.casing;
    return next;
  };
  const readSettings = () => {
    try { return normaliseSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')); }
    catch (_) { return { ...DEFAULTS }; }
  };
  window.kefeMatchcutSettings = readSettings();

  function hash(value) {
    const n = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
    return n - Math.floor(n);
  }
  function paperInkA(paper, alpha) {
    const hex = PAPERS[paper]?.ink || PAPERS.newsprint.ink;
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${clamp(alpha).toFixed(4)})`;
  }
  function hexA(hex, alpha) {
    const value = validColor(hex) ? hex : DEFAULTS.highlight;
    const r = parseInt(value.slice(1, 3), 16), g = parseInt(value.slice(3, 5), 16), b = parseInt(value.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${clamp(alpha).toFixed(4)})`;
  }
  function setDisplayFont(ctx, size, style) {
    const contract = window.KEFE_TYPE?.effects?.matchcut || {};
    const family = style?.kefeMotionFont || contract.family || 'Anton';
    ctx.font = `400 ${Math.max(12, Number(size) || 48)}px "${family}", "Archivo Narrow", Arial, sans-serif`;
  }
  function setBodyFont(ctx, size) {
    ctx.font = `400 ${Math.max(9, Number(size) || 24)}px Georgia, Georgia, "Times New Roman", serif`;
  }
  function setHeadlineFont(ctx, size, style) {
    const contract = window.KEFE_TYPE?.effects?.matchcut || {};
    const family = style?.kefeMotionFont || contract.family || 'Anton';
    ctx.font = `400 ${Math.max(10, Number(size) || 64)}px "${family}", "Archivo Narrow", Arial, sans-serif`;
  }
  function setBlackletterFont(ctx, size) {
    ctx.font = `400 ${Math.max(10, Number(size) || 46)}px "Kefe Blackletter", Georgia, serif`;
  }
  function setSerifFont(ctx, size, weight) {
    ctx.font = `${weight || 700} ${Math.max(7, Number(size) || 11)}px Georgia, Georgia, "Times New Roman", serif`;
  }
  function activeColor(style, settings) {
    const custom = window.kefeStyle?.state?.(style?.effect || 'matchcut')?.textColor;
    if (validColor(custom)) return custom.toLowerCase();
    return settings.backdrop === 'none' ? '#f2efe6' : (PAPERS[settings.paper] || PAPERS.newsprint).ink;
  }
  function applyCasing(text, casing) {
    const source = String(text || '');
    if (casing === 'upper') return source.toUpperCase();
    if (casing === 'lower') return source.toLowerCase();
    return source;
  }
  /* On transparent backdrops the default navy pencil would be invisible; fall back
     to a light pencil blue unless the user picked a custom pen colour. */
  function activePen(style, settings) {
    const customPen = settings.pen !== DEFAULTS.pen ? settings.pen : null;
    if (customPen) return customPen;
    return settings.backdrop === 'none' ? '#a9c3ff' : settings.pen;
  }

  /* ---------------------------------------------------------------- backdrop */
  function pageScaleFor(w, h) {
    /* The page plate is drawn rotated by -.031 rad with a -.045 shear. A rectangle
       of aspect w/h rotated by θ needs scale ≥ (w/h)·sinθ + cosθ to keep its corners
       past the frame edges; add overscan for the shear and the breathing camera. */
    const theta = .031, shear = .045;
    const needed = (w / h) * Math.sin(theta) + Math.cos(theta) + shear * (w / h) * .5;
    return Math.max(1.02, needed * 1.035);
  }
  const plateCache = new Map();
  const blurCache = new Map();
  const backdropCache = new Map();
  const sharpCache = new Map();
  let tempCanvas = null;
  let tempCtx = null;
  function reuseTemp(w, h) {
    const tw = Math.max(1, Math.ceil(w)), th = Math.max(1, Math.ceil(h));
    if (!tempCanvas || tempCanvas.width !== tw || tempCanvas.height !== th) {
      tempCanvas = document.createElement('canvas');
      tempCanvas.width = tw; tempCanvas.height = th;
      tempCtx = tempCanvas.getContext('2d');
    }
    tempCtx.setTransform(1, 0, 0, 1, 0, 0);
    tempCtx.globalAlpha = 1;
    tempCtx.globalCompositeOperation = 'source-over';
    tempCtx.clearRect(0, 0, tw, th);
    return tempCanvas;
  }
  function drawTextColumn(ctx, x, y, w, maxY, paper, seedBase) {
    let seed = seedBase, lineY = y, sinceParaBreak = 0, paraBreak = 5 + Math.floor(hash(seedBase + 999) * 4);
    const lineH = Math.max(3.2, (maxY - y) / 16);
    const barH = Math.max(1.4, lineH * .52);
    while (lineY < maxY) {
      const paraStart = sinceParaBreak === 0;
      const indent = paraStart ? w * .085 : 0;
      const width = (w - indent) * (.58 + hash(seed) * .4);
      ctx.fillStyle = paperInkA(paper, .34 + hash(seed + 1) * .18);
      ctx.fillRect(x + indent, lineY, width, barH);
      seed += 1; sinceParaBreak += 1; lineY += lineH;
      if (sinceParaBreak >= paraBreak) {
        sinceParaBreak = 0; paraBreak = 5 + Math.floor(hash(seed + 555) * 4); lineY += lineH * .72;
      }
    }
  }

  /* Desaturated colour press photograph — a quiet figure by a window. */
  function drawPressPhoto(ctx, x, y, w, h, paper, theme, seedBase) {
    const s = (k) => hash(seedBase + k * 1.71);
    ctx.save();
    /* Pasted-photo white border, then the image inside it. */
    const pad = Math.max(4, w * .018);
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(-.021);
    ctx.translate(-w / 2, -h / 2);
    ctx.fillStyle = '#f6f2e6';
    ctx.shadowColor = 'rgba(15,12,8,.5)';
    ctx.shadowBlur = h * .09;
    ctx.shadowOffsetY = h * .035;
    ctx.fillRect(-pad, -pad, w + pad * 2, h + pad * 2);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    const ix = 0, iy = 0;
    ctx.beginPath();
    ctx.rect(ix, iy, w, h);
    ctx.clip();
    /* Room: cool wall right, warm lamplight left. */
    const bg = ctx.createLinearGradient(0, iy, 0, iy + h);
    bg.addColorStop(0, '#6d675b');
    bg.addColorStop(.5, '#57524a');
    bg.addColorStop(1, '#37342d');
    ctx.fillStyle = bg;
    ctx.fillRect(ix, iy, w, h);
    const key = ctx.createRadialGradient(x + 0 + w * .78, h * .16, 0, x + w * .78, h * .16, h * .8);
    key.addColorStop(0, 'rgba(238,228,204,.5)');
    key.addColorStop(.55, 'rgba(238,228,204,.13)');
    key.addColorStop(1, 'rgba(238,228,204,0)');
    ctx.fillStyle = key;
    ctx.fillRect(ix, iy, w, h);
    /* A window frame far left, blown out. */
    ctx.fillStyle = 'rgba(236,232,218,.28)';
    ctx.fillRect(ix, iy + h * .06, w * .14, h * .66);
    ctx.fillStyle = 'rgba(60,56,48,.5)';
    ctx.fillRect(ix + w * .065, iy + h * .06, Math.max(1.5, w * .008), h * .66);
    /* Figure: three-quarter back view, head slightly turned to the window. */
    const fx = w * .55, shoulderY = h * .56, floorY = h * 1.05;
    /* Coat. */
    ctx.fillStyle = '#3b362d';
    ctx.beginPath();
    ctx.moveTo(fx - w * .36, floorY);
    ctx.quadraticCurveTo(fx - w * .33, h * .63, fx - w * .16, shoulderY);
    ctx.quadraticCurveTo(fx - w * .02, h * .505, fx + w * .14, shoulderY + h * .012);
    ctx.quadraticCurveTo(fx + w * .31, h * .63, fx + w * .31, floorY);
    ctx.closePath();
    ctx.fill();
    /* Coat lit edge (warm key). */
    ctx.strokeStyle = 'rgba(226,214,190,.35)';
    ctx.lineWidth = Math.max(1.2, h * .012);
    ctx.beginPath();
    ctx.moveTo(fx + w * .13, shoulderY + h * .02);
    ctx.quadraticCurveTo(fx + w * .3, h * .63, fx + w * .3, floorY - h * .05);
    ctx.stroke();
    /* Neck and head in profile toward the window. */
    ctx.fillStyle = '#96694b';
    ctx.beginPath();
    ctx.moveTo(fx - w * .05, h * .43);
    ctx.lineTo(fx + w * .06, h * .43);
    ctx.lineTo(fx + w * .075, h * .565);
    ctx.lineTo(fx - w * .065, h * .565);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.translate(fx + w * .005, h * .345);
    ctx.rotate(.4);
    ctx.fillStyle = '#8a5f43';
    ctx.beginPath();
    ctx.ellipse(0, 0, w * .088, h * .112, 0, 0, Math.PI * 2);
    ctx.fill();
    /* Face highlight plane toward the window. */
    ctx.fillStyle = 'rgba(214,180,146,.55)';
    ctx.beginPath();
    ctx.ellipse(-w * .028, h * .004, w * .045, h * .088, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    /* Hair mass. */
    ctx.fillStyle = '#241f19';
    ctx.beginPath();
    ctx.ellipse(fx + w * .012, h * .29, w * .062, h * .052, .18, 0, Math.PI * 2);
    ctx.fill();
    /* Shirt collar hint. */
    ctx.fillStyle = '#cfc8b4';
    ctx.beginPath();
    ctx.moveTo(fx - w * .045, h * .525);
    ctx.lineTo(fx + w * .055, h * .525);
    ctx.lineTo(fx + w * .005, h * .575);
    ctx.closePath();
    ctx.fill();
    /* Halftone screen, subtle. */
    const step = Math.max(3.2, w / 19);
    for (let yy = step * .5; yy < h; yy += step) {
      for (let xx = step * .5; xx < w; xx += step) {
        ctx.fillStyle = `rgba(24,21,17,${(.1 + s(xx + yy) * .15).toFixed(4)})`;
        ctx.beginPath();
        ctx.arc(xx, yy, Math.max(.4, step * .19 * (.55 + hash(xx * .13 + yy * .29) * .8)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    /* Aged plate scratches. */
    ctx.strokeStyle = 'rgba(240,236,220,.12)';
    for (let i = 0; i < 4; i++) {
      ctx.lineWidth = Math.max(.5, h * .0014);
      ctx.beginPath();
      const sy = h * (.12 + s(i + 8) * .7);
      ctx.moveTo(s(i + 3) * w * .3, sy);
      ctx.lineTo(w * (.55 + s(i + 5) * .4), sy + (s(i + 7) - .5) * h * .05);
      ctx.stroke();
    }
    /* Fade the print: low-contrast curves like newsprint absorption. */
    ctx.fillStyle = 'rgba(226,220,200,.12)';
    ctx.fillRect(ix, iy, w, h);
    ctx.restore();
  }

  /* The un-animated printed page: nameplate, edition matter, fold, copy furniture,
     photo band, grain. Independent of the lyric line, so it caches cleanly. */
  function makePlate(w, h, settings) {
    const paper = settings.paper;
    const theme = PAPERS[paper] || PAPERS.newsprint;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const unit = Math.min(w, h);
    const ink = theme.ink;
    const margin = Math.round(w * .055);

    /* Aged paper: broad tonal mottling, laid rules, one coffee ring. */
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, theme.top);
    base.addColorStop(.46, theme.mid);
    base.addColorStop(1, theme.low);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const x = hash(i + 3) * w, y = hash(i + 23) * h, r = unit * (.15 + hash(i + 41) * .38);
      const blotch = ctx.createRadialGradient(x, y, 0, x, y, r);
      blotch.addColorStop(0, paperInkA(paper, .03 + hash(i + 9) * .055));
      blotch.addColorStop(1, paperInkA(paper, 0));
      ctx.fillStyle = blotch;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.strokeStyle = 'rgba(101,74,38,.10)';
    ctx.lineWidth = unit * .004;
    ctx.beginPath();
    ctx.ellipse(w * .82, h * .575, unit * .052, unit * .048, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(101,74,38,.06)';
    ctx.lineWidth = unit * .0022;
    ctx.beginPath();
    ctx.ellipse(w * .82, h * .575, unit * .037, unit * .034, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = paperInkA(paper, .02);
    const laid = Math.max(5, Math.round(h * .0082));
    for (let yy = laid; yy < h; yy += laid) ctx.fillRect(0, yy, w, 1);

    /* Vertical centre fold, softened. */
    const crease = ctx.createLinearGradient(w * .5 - w * .013, 0, w * .5 + w * .013, 0);
    crease.addColorStop(0, 'rgba(0,0,0,0)');
    crease.addColorStop(.5, 'rgba(0,0,0,.13)');
    crease.addColorStop(.52, 'rgba(255,255,255,.14)');
    crease.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = crease;
    ctx.fillRect(w * .5 - w * .013, 0, w * .026, h);

    /* Masthead block: heavy rule, blackletter nameplate, edition row, nav band. */
    ctx.fillStyle = ink;
    ctx.fillRect(margin, h * .034, w - margin * 2, Math.max(2.6, h * .005));
    ctx.fillRect(margin, h * .0455, w - margin * 2, Math.max(.9, h * .0016));
    const mastheadY = h * .084;
    const plateBlack = 'THE KEFE', plateRed = 'GAZETTE';
    let plateSize = h * .058;
    setBlackletterFont(ctx, plateSize);
    while (plateSize > h * .026 && ctx.measureText(plateBlack + ' ' + plateRed).width > w * .78) {
      plateSize -= 2; setBlackletterFont(ctx, plateSize);
    }
    const total = ctx.measureText(plateBlack + ' ' + plateRed).width;
    let cursorX = w / 2 - total / 2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = .96;
    ctx.fillStyle = ink;
    ctx.fillText(plateBlack + ' ', cursorX, mastheadY);
    cursorX += ctx.measureText(plateBlack + ' ').width;
    ctx.fillStyle = '#a63a28';
    ctx.fillText(plateRed, cursorX, mastheadY);
    ctx.globalAlpha = 1;

    setSerifFont(ctx, h * .0122, 700);
    ctx.fillStyle = paperInkA(paper, .82);
    const microY = h * .1205;
    ctx.textAlign = 'left';   ctx.fillText('VOL. MCMLII — No. 47', margin + 2, microY);
    ctx.textAlign = 'center'; ctx.fillText('LATE CITY EDITION', w / 2, microY);
    ctx.textAlign = 'right';  ctx.fillText('PRICE: ONE LINE', w - margin - 2, microY);
    ctx.fillStyle = ink;
    ctx.fillRect(margin, h * .132, w - margin * 2, Math.max(1.4, h * .0024));

    const navY = h * .1405, navH = h * .0255;
    ctx.fillStyle = ink;
    ctx.fillRect(margin, navY, w - margin * 2, navH);
    setSerifFont(ctx, navH * .5, 700);
    ctx.fillStyle = theme.top;
    ctx.textAlign = 'center';
    U.fillTrackedText(ctx, 'NEWS   ·   LYRICS   ·   BUSINESS   ·   SPORT   ·   WEATHER   ·   TRAVEL', w / 2, navY + navH * .55, navH * .24);

    /* Bottom band: double rule, press photo with caption slip (broadsheet) or two
       dense copy columns, then column-furniture microcaps. */
    const bandY = h * .715;
    const bandBottom = h * .905;
    ctx.fillStyle = ink;
    ctx.fillRect(margin, bandY, w - margin * 2, Math.max(1.6, h * .003));
    ctx.fillRect(margin, bandY + h * .008, w - margin * 2, Math.max(.8, h * .0015));
    const broadsheet = settings.backdrop === 'broadsheet';
    let copyX = margin;
    if (broadsheet) {
      const photoW = w * .27, photoH = (bandBottom - bandY) * .66;
      const photoX = margin + w * .004, photoY = bandY + h * .021;
      drawPressPhoto(ctx, photoX, photoY, photoW, photoH, paper, theme, 5.1);
      copyX = photoX + photoW + w * .03;
      const caption = 'PHOTO — THE SCENE, UNCHANGED';
      setSerifFont(ctx, h * .0112, 700);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const captionW = ctx.measureText(caption).width;
      const captionY = photoY + photoH + h * .0125;
      ctx.globalAlpha = .96;
      ctx.fillStyle = theme.top;
      ctx.fillRect(margin - h * .004, captionY - h * .0112, captionW + h * .009, h * .0224);
      ctx.strokeStyle = ink;
      ctx.globalAlpha = .6;
      ctx.lineWidth = Math.max(.7, h * .0011);
      ctx.strokeRect(margin - h * .004, captionY - h * .0112, captionW + h * .009, h * .0224);
      ctx.globalAlpha = 1;
      ctx.fillStyle = paperInkA(paper, .85);
      ctx.fillText(caption, margin, captionY);
    }
    const copyW = (w - margin) - copyX;
    ctx.fillStyle = paperInkA(paper, .72);
    const subH = Math.max(1.8, h * .0105);
    ctx.fillRect(copyX, bandY + h * .019, copyW * .52, subH);
    ctx.fillRect(copyX, bandY + h * .0365, copyW * .34, subH * .6);
    const colGap = w * .014;
    const colW = (copyW - colGap) / 2;
    drawTextColumn(ctx, copyX, bandY + h * .055, colW, bandBottom, paper, 17.3);
    drawTextColumn(ctx, copyX + colW + colGap, bandY + h * .055, colW, bandBottom, paper, 41.9);

    /* Column furniture microcaps below the photo band. */
    setSerifFont(ctx, h * .0095, 700);
    ctx.fillStyle = paperInkA(paper, .5);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('CLASSIFIED · WEATHER · OBITUARIES · CROSSWORD', margin + 1, h * .935);
    ctx.textAlign = 'right';
    ctx.fillText('ESTABLISHED 1926', w - margin - 1, h * .935);

    /* Deterministic print grain. */
    const grain = clamp(settings.texture / 100);
    const dots = Math.round(650 + grain * 1650);
    for (let i = 0; i < dots; i++) {
      const light = hash(i * 3 + 11) > .5;
      ctx.fillStyle = light
        ? `rgba(255,255,255,${(.02 + hash(i + 7) * .05 * grain).toFixed(4)})`
        : paperInkA(paper, .05 + hash(i + 9) * .13 * grain);
      const size = .5 + hash(i + 21) * 1.6;
      ctx.fillRect(hash(i + 3) * w, hash(i + 13) * h, size, size);
    }

    /* Gentle plate-edge darkening. */
    const vignette = ctx.createRadialGradient(w / 2, h * .42, unit * .24, w / 2, h * .46, Math.max(w, h) * .68);
    vignette.addColorStop(0, 'rgba(20,17,12,0)');
    vignette.addColorStop(.75, 'rgba(20,17,12,.14)');
    vignette.addColorStop(1, 'rgba(20,17,12,.34)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    return canvas;
  }
  function plate(w, h, settings) {
    const key = `${w}x${h}|${settings.paper}|${settings.backdrop}|${settings.texture}`;
    let canvas = plateCache.get(key);
    if (!canvas) {
      canvas = makePlate(w, h, settings);
      plateCache.set(key, canvas);
      if (plateCache.size > 6) plateCache.delete(plateCache.keys().next().value);
    }
    return canvas;
  }
  /* The blurred sibling of the plate used for the out-of-focus field. */
  function blurredPlate(w, h, settings) {
    const key = `${w}x${h}|${settings.paper}|${settings.backdrop}|${settings.texture}|dof${settings.dof}`;
    let canvas = blurCache.get(key);
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const radius = 1.6 + (settings.dof / 100) * 6.4;
    ctx.save();
    try { ctx.filter = `blur(${radius.toFixed(2)}px)`; } catch (_) { /* hard edge fallback */ }
    /* Overdraw slightly so blurred edges bleed inward instead of going transparent. */
    ctx.drawImage(plate(w, h, settings), -radius * 2, -radius * 2, w + radius * 4, h + radius * 4);
    ctx.restore();
    blurCache.set(key, canvas);
    if (blurCache.size > 4) blurCache.delete(blurCache.keys().next().value);
    return canvas;
  }
  function sharpPlate(w, h, settings) {
    const key = `${w}x${h}|${settings.paper}|${settings.backdrop}|${settings.texture}`;
    let canvas = sharpCache.get(key);
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    ctx.drawImage(plate(w, h, settings), 0, 0, w, h);
    sharpCache.set(key, canvas);
    if (sharpCache.size > 6) sharpCache.delete(sharpCache.keys().next().value);
    return canvas;
  }

  /* Full-bleed page on a near-black warm table: the reference is the page itself. */
  function makeBackdrop(w, h, settings) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const unit = Math.min(w, h);
    const pageScale = pageScaleFor(w, h);
    const dof = clamp(settings.dof / 100);

    ctx.fillStyle = '#0b0806';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h * .51);
    ctx.rotate(-.031);
    ctx.transform(1, 0, -.045, 1, 0, 0);
    ctx.scale(pageScale, pageScale);
    /* Soft cast shadow pooling under the sheet. */
    ctx.shadowColor = 'rgba(0,0,0,.85)';
    ctx.shadowBlur = unit * .08;
    ctx.shadowOffsetY = unit * .02;
    ctx.drawImage(blurredPlate(w, h, settings), -w / 2, -h / 2, w, h);
    ctx.restore();

    /* Warm sensor grade and a photographer's falloff into black corners. */
    ctx.fillStyle = 'rgba(72,48,28,.075)';
    ctx.fillRect(0, 0, w, h);
    const vignette = ctx.createRadialGradient(w / 2, h * .45, unit * .26, w / 2, h * .5, Math.max(w, h) * .71);
    vignette.addColorStop(0, 'rgba(8,6,5,0)');
    vignette.addColorStop(.58, `rgba(8,6,5,${(.18 + dof * .1).toFixed(3)})`);
    vignette.addColorStop(.82, `rgba(7,5,4,${(.4 + dof * .12).toFixed(3)})`);
    vignette.addColorStop(1, `rgba(5,4,3,${(.68 + dof * .12).toFixed(3)})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    /* Top lamp roll-off. */
    const top = ctx.createLinearGradient(0, 0, 0, h * .1);
    top.addColorStop(0, 'rgba(0,0,0,.34)');
    top.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, w, h * .1);
    return canvas;
  }
  function backdrop(w, h, settings) {
    const key = `${w}x${h}|${settings.paper}|${settings.backdrop}|${settings.texture}|${settings.dof}|scene`;
    let canvas = backdropCache.get(key);
    if (!canvas) {
      canvas = makeBackdrop(w, h, settings);
      backdropCache.set(key, canvas);
      if (backdropCache.size > 6) backdropCache.delete(backdropCache.keys().next().value);
    }
    return canvas;
  }
  /* Focus follows the marked phrase: the sharp centre rides the active word. */
  function paintBackdrop(ctx, w, h, time, settings, focus) {
    if (settings.backdrop === 'none') return;
    const motion = settings.motion / 100;
    const t = Number(time) || 0;
    const breathe = 1.012 + .0032 * Math.sin(t * .42) * motion;
    const px = focus?.x ?? w / 2, py = focus?.y ?? h * .5;
    ctx.save();
    ctx.translate(w / 2 + Math.sin(t * .17) * w * .0028 * motion, h / 2 + Math.cos(t * .13) * h * .0026 * motion);
    ctx.scale(breathe, breathe);
    ctx.drawImage(backdrop(w, h, settings), -w / 2, -h / 2, w, h);
    /* In-focus disc for the marked phrase, feathered so no seam shows. */
    const unit = Math.min(w, h);
    const fx = px, fy = py;
    const temp = reuseTemp(w, h);
    const tctx = tempCtx;
    tctx.save();
    tctx.translate(w / 2, h * .51);
    tctx.rotate(-.031);
    tctx.transform(1, 0, -.045, 1, 0, 0);
    const pageScale = pageScaleFor(w, h);
    tctx.scale(pageScale, pageScale);
    tctx.drawImage(sharpPlate(w, h, settings), -w / 2, -h / 2, w, h);
    tctx.restore();
    tctx.globalCompositeOperation = 'destination-in';
    const r0 = unit * (.16 + .02 * Math.sin(t * .5));
    const r1 = unit * Math.max(.4, .46 - (settings.dof / 100) * .12);
    const mask = tctx.createRadialGradient(fx, fy, r0 * .32, fx, fy, r1);
    mask.addColorStop(0, 'rgba(0,0,0,1)');
    mask.addColorStop(.55, 'rgba(0,0,0,.92)');
    mask.addColorStop(.82, 'rgba(0,0,0,.34)');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    tctx.fillStyle = mask;
    tctx.fillRect(0, 0, w, h);
    tctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(temp, -w / 2, -h / 2, w, h);
    ctx.restore();

    /* Sparse warm dust in the lamp cone. */
    const count = Math.round(8 + settings.texture * .1);
    for (let i = 0; i < count; i++) {
      const speed = 3 + hash(i + 81) * 7;
      const x = (hash(i + 5) * w + t * speed * (.3 + motion * .5)) % w;
      const y = (hash(i + 27) * h - t * speed * .2 + h * 2) % h;
      const flicker = .3 + .7 * Math.abs(Math.sin(t * (.6 + hash(i + 41) * 1.6) + i));
      ctx.fillStyle = `rgba(226,208,168,${(.05 + hash(i + 73) * .08) * flicker})`;
      ctx.beginPath(); ctx.arc(x, y, .55 + hash(i + 61) * 1.35, 0, Math.PI * 2); ctx.fill();
    }
  }

  /* ------------------------------------------------------------------- text */
  /* Irregular highlighter band: jittered upper/lower edges, rounded dry-brush
     ends, drawn as a single hand-swiped path. */
  function highlightSwipe(ctx, x, y, w, h, seed) {
    const j = k => (hash(seed + k * 1.37) - .5) * h * .34;
    const segments = 6;
    ctx.beginPath();
    ctx.moveTo(x + j(1) * .5, y + h * .08 + j(2));
    for (let i = 1; i <= segments; i++) {
      const px = x + (w * i) / segments;
      ctx.lineTo(px + j(3 + i) * .35, y + h * .06 + j(11 + i) * .8);
    }
    ctx.quadraticCurveTo(x + w + h * .24 + j(7), y + h * .42, x + w + h * .02 + j(8), y + h + j(9) * .4);
    for (let i = segments; i >= 1; i--) {
      const px = x + (w * i) / segments;
      ctx.lineTo(px + j(23 + i) * .35, y + h * .94 + j(31 + i) * .8);
    }
    ctx.quadraticCurveTo(x - h * .22 + j(10), y + h * .58, x + j(12) * .5, y + h * .1 + j(13) * .5);
    ctx.closePath();
  }
  function ellipseLoop(ctx, cx, cy, rx, ry, seed, from, to, wobble) {
    const steps = 46;
    const span = to - from;
    if (span <= .02) return;
    for (let i = 0; i <= steps; i++) {
      const ang = from + span * (i / steps);
      const wob = Math.sin(ang * 3 + seed) * wobble + Math.sin(ang * 7 + seed * 1.7) * wobble * .55;
      const px = cx + (rx + wob) * Math.cos(ang);
      const py = cy + (ry + wob) * Math.sin(ang);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
  }

  function paintWords(ctx, w, h, style, lines, time, settings, scene) {
    ctx.save();
    const t = Number(time) || 0;
    const { stack, item, line, words, lineIndex } = scene;
    const ink = activeColor(style, settings);
    const highlight = validColor(settings.highlight) ? settings.highlight : DEFAULTS.highlight;
    const pen = activePen(style, settings);
    const motion = settings.motion / 100;
    const lineAlpha = clamp(item.alpha == null ? 1 : item.alpha);
    const lineStart = Number(line.time) || 0;
    const transparent = settings.backdrop === 'none' || !settings.backdrop;

    /* ---------- 1) printed grotesque headline (static inside the line) ---------- */
    const headlineAll = applyCasing(words.map(word => word.text).join(' '), 'upper');
    /* Excerpt whole words only: one long word is shrunk, never chopped. */
    const excerpt = headlineAll.length > 26 ? headlineAll.slice(0, 27).replace(/\s+\S*$/, '') : headlineAll;
    const headlineText = excerpt.length > 26 ? headlineAll.split(' ')[0] : excerpt;
    const maxHeadW = w * .9;
    let headlineSize = Math.min(h * .128, w * .115);
    setHeadlineFont(ctx, headlineSize, style);
    while (headlineSize > 10 && ctx.measureText(headlineText).width > maxHeadW) {
      headlineSize -= 2; setHeadlineFont(ctx, headlineSize, style);
    }
    const headY = h * .262;
    /* Letterpress misregistration: a faint red plate offset from the ink. */
    ctx.globalAlpha = lineAlpha * .17;
    ctx.fillStyle = '#a8432c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(headlineText, w / 2 + Math.max(1.2, headlineSize * .014), headY + headlineSize * .012);
    ctx.globalAlpha = lineAlpha * .9;
    ctx.fillStyle = ink;
    ctx.fillText(headlineText, w / 2, headY);
    /* Headline underline rule: the "continued on page 12" furniture. */
    const ruleW = Math.min(maxHeadW * .82, ctx.measureText(headlineText).width * .92);
    ctx.globalAlpha = lineAlpha * .85;
    ctx.fillRect(w / 2 - ruleW / 2, headY + headlineSize * .56, ruleW, Math.max(1.4, h * .0026));

    /* ---------- 2) the serif running sentence, fully printed, marked by hand ---------- */
    const body = scene.body;
    const blockH = body.rows.length * body.lineH;
    const centerY = h * .475;
    const top = centerY - blockH / 2 + body.lineH / 2;
    setBodyFont(ctx, body.size);
    ctx.globalAlpha = lineAlpha * .96;
    ctx.fillStyle = transparent ? ink : paperInkSoft(settings.paper);

    /* Marker sweep first so it sits behind the ink. */
    const revealLine = settings.reveal === 'line';
    body.rows.forEach((row, rowIndex) => {
      let x = w / 2 - row.width / 2;
      row.words.forEach((word) => {
        const wordWidth = ctx.measureText(word.text).width;
        const active = t >= word.time && t < word.endTime;
        const done = t >= word.endTime;
        const seed = lineIndex * 131.7 + rowIndex * 17.3 + word.wordIndex * 7.9;
        const hlAlpha = revealLine
          ? (done || active ? Math.max(0, .92 * (1 - (t - word.endTime) / 2.4)) : 0)
          : (active ? .92 : (done ? .12 : 0));
        if (hlAlpha > .01) {
          const progress = U.wordProgress(word, t, .1);
          const sweep = revealLine ? 1 : (active ? Math.max(.16, progress.sweep) : 1);
          const hh = body.size * .8;
          const hx = x - body.size * .09, hw = wordWidth + body.size * .18;
          ctx.save();
          ctx.translate(x + wordWidth / 2, top + rowIndex * body.lineH);
          ctx.transform(1, 0, -.05, 1, 0, 0);
          ctx.translate(-(x + wordWidth / 2), -(top + rowIndex * body.lineH));
          ctx.beginPath();
          ctx.rect(hx - body.size * .06, top + rowIndex * body.lineH - hh, (hw + body.size * .12) * sweep, hh * 2);
          ctx.clip();
          ctx.globalCompositeOperation = transparent ? 'source-over' : 'multiply';
          ctx.globalAlpha = hlAlpha * lineAlpha;
          ctx.fillStyle = highlight;
          highlightSwipe(ctx, hx, top + rowIndex * body.lineH - hh / 2, hw, hh, seed);
          ctx.fill();
          ctx.restore();
          ctx.globalCompositeOperation = 'source-over';
        }
        x += wordWidth + body.gap;
      });
    });

    /* Printed words. */
    body.rows.forEach((row, rowIndex) => {
      let x = w / 2 - row.width / 2;
      row.words.forEach((word) => {
        const wordWidth = ctx.measureText(word.text).width;
        const seed = lineIndex * 71.3 + rowIndex * 9.1 + word.wordIndex * 3.7;
        ctx.save();
        ctx.translate(x + wordWidth / 2, top + rowIndex * body.lineH);
        ctx.rotate((hash(seed) - .5) * .0075);
        ctx.translate(-(x + wordWidth / 2), -(top + rowIndex * body.lineH));
        ctx.globalAlpha = lineAlpha * (transparent ? .97 : .94);
        ctx.fillStyle = transparent ? ink : paperInkSoft(settings.paper);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(word.text, x, top + rowIndex * body.lineH);
        ctx.restore();
        x += wordWidth + body.gap;
      });
    });

    /* The match-cut circle: hand-scribbled navy ellipse over the marked word. */
    if (!revealLine) {
      const flatWords = body.rows.flatMap(row => row.words.map(word => ({ ...word, rowIndex: row.rowIndex })));
      const activeWord = flatWords.find(word => t >= word.time && t < word.endTime);
      if (activeWord) {
        const wordWidth = ctx.measureText(activeWord.text).width;
        const cx = activeWord.x + wordWidth / 2, cy = top + activeWord.rowIndex * body.lineH + body.size * .02;
        const ep = U.smoother((t - activeWord.time) / .4);
        if (ep > .02) {
          const rx = wordWidth / 2 + body.size * .42, ry = body.size * .9;
          const wobble = body.size * .04;
          const arc = Math.PI * 2 * 1.09;
          ctx.save();
          ctx.strokeStyle = pen;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.globalAlpha = lineAlpha * .92;
          ctx.lineWidth = Math.max(1.8, body.size * .062);
          ctx.beginPath();
          ellipseLoop(ctx, cx, cy, rx, ry, activeWord.seed * 1.7, -Math.PI / 2, -Math.PI / 2 + arc * ep, wobble);
          ctx.stroke();
          ctx.globalAlpha = lineAlpha * .34;
          ctx.lineWidth = Math.max(.8, body.size * .018);
          ctx.beginPath();
          ellipseLoop(ctx, cx + body.size * .02, cy + body.size * .012, rx + body.size * .055, ry + body.size * .05, activeWord.seed * 2.3 + 5, Math.PI * .36, Math.PI * .36 + arc * .7 * ep, wobble * .85);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    /* ---------- 3) closing furniture under the sentence ---------- */
    const ruleY = h * .655;
    const blockLeft = w * .08, blockRight = w * .92;
    ctx.globalAlpha = lineAlpha * .8;
    ctx.fillStyle = transparent ? ink : paperInkA(settings.paper, 1);
    ctx.fillRect(blockLeft, ruleY, blockRight - blockLeft, Math.max(1.4, h * .0026));
    ctx.globalAlpha = lineAlpha * .55;
    ctx.fillRect(blockLeft, ruleY + h * .0052, (blockRight - blockLeft) * .62, Math.max(.8, h * .0013));
    setSerifFont(ctx, Math.max(7.5, h * .011), 700);
    ctx.globalAlpha = lineAlpha * .66;
    ctx.fillStyle = transparent ? ink : paperInkA(settings.paper, .9);
    ctx.textAlign = 'left';
    ctx.fillText('KEFE PRESS · LYRIC DIVISION', blockLeft, ruleY + h * .0185);
    ctx.textAlign = 'right';
    ctx.fillText(`LINE ${String(lineIndex + 1).padStart(2, '0')} — LATE CITY EDITION`, blockRight, ruleY + h * .0185);

    ctx.restore();

    /* Cut-in flash. */
    if (motion > .05) {
      const flashT = t - lineStart;
      if (flashT >= 0 && flashT < .12) {
        ctx.fillStyle = `rgba(255,250,234,${((1 - flashT / .12) * .22 * motion).toFixed(4)})`;
        ctx.fillRect(0, 0, w, h);
      }
    }
  }

  /* Soft body-ink for the printed running sentence. */
  function paperInkSoft(paper) {
    const hex = PAPERS[paper]?.ink || PAPERS.newsprint.ink;
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},.92)`;
  }

  /* Shared scene computation: words, layout and focus for one frame. Pure function of time. */
  function computeScene(ctx, w, h, style, lines, time, settings) {
    const t = Number(time) || 0;
    const stack = U.lineStack(lines, t, .2, .22);
    const item = stack.find(entry => entry.role === 'cur') || stack[stack.length - 1];
    if (!item?.line) return null;
    const line = item.line;
    let words = U.wordsFor(line, item.next);
    if (!words.length) return null;
    words = words.map(word => ({ ...word, text: applyCasing(word.text, settings.casing) })).filter(word => word.text);
    if (!words.length) return null;
    const lineIndex = Number(item.index) || 0;

    /* Body sentence layout: large old-style serif, at most three rows. */
    const safe = U.safeArea?.(w, h) || { left: w * .06, top: h * .36, width: w * .88, height: h * .34 };
    const baseBody = Math.max(20, Math.min(w, h) * .075);
    const setBody = (target, size) => setBodyFont(target, size);
    const bodyLayout = U.fitWordRows(ctx, words, {
      setFont: setBody, size: baseBody, minSize: 14,
      maxWidth: safe.width * .96, maxHeight: safe.height * 1.6,
      gapEm: .21, lineHeight: 1.26, maxLines: 3, headroom: 1.02
    });
    setBodyFont(ctx, bodyLayout.size);
    /* Pre-measure absolute word boxes inside each row. */
    let flatIndex = 0;
    bodyLayout.rows.forEach((row, rowIndex) => {
      let x = w / 2 - row.width / 2;
      row.rowIndex = rowIndex;
      row.words.forEach((word) => {
        const wordWidth = ctx.measureText(word.text).width;
        word.wordIndex = flatIndex;
        word.x = x;
        word.rowIndex = rowIndex;
        word.width = wordWidth;
        word.seed = lineIndex * 131.7 + rowIndex * 17.3 + flatIndex * 7.9;
        x += wordWidth + bodyLayout.gap;
        flatIndex += 1;
      });
    });
    const rowsFlat = bodyLayout.rows.flatMap(row => row.words);
    /* Focus for the DOF pull: the word currently being sung, else line centre. */
    const activeWord = rowsFlat.find(word => t >= word.time && t < word.endTime) || rowsFlat[Math.min(rowsFlat.length - 1, Math.floor(rowsFlat.length / 2))];
    const blockH = bodyLayout.rows.length * bodyLayout.lineH;
    const centerY = h * .475;
    const top = centerY - blockH / 2 + bodyLayout.lineH / 2;
    const body = { ...bodyLayout, rows: bodyLayout.rows };
    const focus = activeWord ? { x: activeWord.x + activeWord.width / 2, y: top + activeWord.rowIndex * bodyLayout.lineH } : { x: w / 2, y: centerY };
    return { stack, item, line, words, lineIndex, body, top, focus };
  }

  function matchcut(ctx, w, h, style, lines, time, _artwork, layer) {
    if (!Array.isArray(lines) || !lines.length || !ctx) return;
    const settings = window.kefeMatchcutSettings || DEFAULTS;
    const t = Number(time) || 0;
    const scene = computeScene(ctx, w, h, style, lines, t, settings);
    if (!scene) { if (!layer?.foregroundOnly && settings.backdrop !== 'none') paintBackdrop(ctx, w, h, t, settings, null); return; }
    if (!layer?.foregroundOnly) paintBackdrop(ctx, w, h, t, settings, scene.focus);
    if (!layer?.backgroundOnly) paintWords(ctx, w, h, style, lines, t, settings, scene);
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
    const addSelect = (key, label, options, wide = false) => {
      const wrap = document.createElement('label');
      wrap.className = 'kefe-matchcut-control' + (wide ? ' kefe-matchcut-control-wide' : '');
      const name = document.createElement('span'); name.textContent = label;
      const select = document.createElement('select'); select.className = 'kefe-select'; select.dataset.setting = key;
      select.setAttribute('aria-label', label);
      options.forEach(([value, text]) => { const option = document.createElement('option'); option.value = value; option.textContent = text; select.appendChild(option); });
      select.value = String(window.kefeMatchcutSettings[key]);
      select.addEventListener('change', () => {
        window.kefeMatchcutSettings[key] = select.value;
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(window.kefeMatchcutSettings)); } catch (_) {}
        window.kefeLyrics?.redraw?.();
      });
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
        window.kefeMatchcutSettings[key] = value; output.textContent = value + suffix;
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(window.kefeMatchcutSettings)); } catch (_) {}
        window.kefeLyrics?.redraw?.();
      });
      wrap.append(head, input); host.appendChild(wrap);
    };
    addSelect('paper', 'Paper', [
      ['newsprint', 'Newsprint'], ['sepia', 'Aged sepia'], ['slate', 'Blue press']
    ]);
    addSelect('highlight', 'Marker', [
      ['#ffe83d', 'Yellow marker'], ['#ff8ad4', 'Editor pink'], ['#8adeff', 'Pencil blue'], ['#b8f26d', 'Chalk green']
    ]);
    addSelect('pen', 'Circle pen', [
      ['#1f3a93', 'Press blue'], ['#d6258f', 'Magenta pencil'], ['#c23b2e', 'Red pencil'], ['#1e1a16', 'Ink black']
    ]);
    addSelect('casing', 'Letter case', [['upper', 'UPPERCASE'], ['original', 'Original'], ['lower', 'lowercase']]);
    addRange('motion', 'Match-cut punch', 0, 100, 1, '%');
    addRange('texture', 'Print grain', 0, 100, 1, '%');
    addRange('dof', 'Focus depth', 0, 100, 1, '%');
    addSelect('backdrop', 'Backdrop', [['broadsheet', 'Broadsheet + photo'], ['columns', 'Text columns'], ['none', 'None']], true);
    addSelect('reveal', 'Reveal', [['words', 'Word by word'], ['line', 'Whole line']], true);
    (gallery.closest('.kefe-lyric-effect-carousel') || gallery).insertAdjacentElement('afterend', host);
    const sync = () => { host.hidden = document.querySelector('.kefe-lyric-effect-option.active')?.dataset.effect !== 'matchcut'; };
    window.addEventListener('kefe-effect-change', sync); sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountControls, { once: true });
  else mountControls();
})();
