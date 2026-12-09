/* KEFE Match Cut — cinematic editorial lyric typography.
   A real-photographed-newspaper scene, drawn procedurally: a dark blurred room with warm
   bokeh, a tilted aged broadsheet in soft light, blackletter nameplate with a signal-red
   word, reversed-out nav bar, a halftone press photograph of a leaning sitter, faux copy
   columns, and heavy grotesque caps for the lyric line. Words ink themselves in as they
   are sung under a yellow highlighter sweep; a navy hand-drawn match-cut circle scribbles
   itself around the active word. Depth of field is composited from cached plates, so
   offline export is deterministic and byte-identical. */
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
    backdrop: 'broadsheet',
    reveal: 'words',
    casing: 'upper'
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

  function paperInkA(paper, alpha) {
    /* ink as a translucent rgba string, derived from the paper theme's ink colour */
    const hex = PAPERS[paper]?.ink || PAPERS.newsprint.ink;
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${clamp(alpha).toFixed(4)})`;
  }
  function paperInk(paper) { return (PAPERS[paper] || PAPERS.newsprint).ink; }
  function hexA(hex, alpha) {
    const value = validColor(hex) ? hex : DEFAULTS.highlight;
    const r = parseInt(value.slice(1, 3), 16), g = parseInt(value.slice(3, 5), 16), b = parseInt(value.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${clamp(alpha).toFixed(4)})`;
  }
  function hash(value) {
    const n = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
    return n - Math.floor(n);
  }
  function setDisplayFont(ctx, size, style) {
    const contract = window.KEFE_TYPE?.effects?.matchcut || {};
    const family = style?.kefeMotionFont || contract.family || 'Anton';
    ctx.font = `400 ${Math.max(12, Number(size) || 48)}px "${family}", "Archivo Narrow", Arial, sans-serif`;
  }
  function setBlackletterFont(ctx, size) {
    ctx.font = `400 ${Math.max(10, Number(size) || 46)}px "Kefe Blackletter", Georgia, serif`;
  }
  function setSerifFont(ctx, size, weight) {
    ctx.font = `${weight || 700} ${Math.max(7, Number(size) || 11)}px Georgia, "Times New Roman", serif`;
  }
  function setMonoFont(ctx, size, weight) {
    ctx.font = `${weight || 700} ${Math.max(7, Number(size) || 11)}px "Courier Prime", "Courier New", monospace`;
  }
  function activeColor(style, settings) {
    const custom = window.kefeStyle?.state?.(style?.effect || 'matchcut')?.textColor;
    if (validColor(custom)) return custom.toLowerCase();
    return settings.backdrop === 'none' ? '#f2efe6' : paperInk(settings.paper);
  }
  function applyCasing(text, casing) {
    if (casing === 'upper') return String(text || '').toUpperCase();
    if (casing === 'lower') return String(text || '').toLowerCase();
    return String(text || '');
  }

  /* ---------------------------------------------------------------- backdrop */
  /* The reference frames a real newspaper lying on a dark desk, photographed
     with a soft lens: dark blurred room, warm bokeh, tilted page, centre in
     focus, edges melting into falloff. We draw that scene procedurally. */
  const backdropCache = new Map();
  const plateCache = new Map();
  const roomCache = new Map();
  const sharpCache = new Map();

  function drawTextColumn(ctx, x, y, w, maxY, paper, seedBase) {
    let seed = seedBase, lineY = y, sinceParaBreak = 0, paraBreak = 5 + Math.floor(hash(seedBase + 999) * 4);
    const lineH = Math.max(3.2, (maxY - y) / 17);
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

  /* Halftone press photograph: a leaning sitter in profile — the human subject. */
  function drawPressPhoto(ctx, x, y, w, h, paper, theme, seedBase) {
    const s = (k) => hash(seedBase + k * 1.71);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    /* Mid-grey backdrop, slightly darker at the edges. */
    const bg = ctx.createLinearGradient(0, y, 0, y + h);
    bg.addColorStop(0, '#767267');
    bg.addColorStop(.52, '#55524a');
    bg.addColorStop(1, '#35332c');
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    /* Soft window key from upper right. */
    const key = ctx.createRadialGradient(x + w * .8, y + h * .18, 0, x + w * .8, y + h * .18, h * .78);
    key.addColorStop(0, 'rgba(240,234,214,.52)');
    key.addColorStop(.55, 'rgba(240,234,214,.14)');
    key.addColorStop(1, 'rgba(240,234,214,0)');
    ctx.fillStyle = key;
    ctx.fillRect(x, y, w, h);
    /* Silhouette: ink-dark, leaning forward, head pitched down. */
    ctx.fillStyle = '#201d17';
    const fx = x + w * .52, shoulderY = y + h * .545, floorY = y + h * 1.02;
    ctx.beginPath();
    ctx.moveTo(fx - w * .37, floorY);
    ctx.quadraticCurveTo(fx - w * .335, y + h * .62, fx - w * .155, shoulderY);
    ctx.quadraticCurveTo(fx - w * .02, y + h * .5, fx + w * .135, shoulderY + h * .012);
    ctx.quadraticCurveTo(fx + w * .315, y + h * .625, fx + w * .315, floorY);
    ctx.closePath();
    ctx.fill();
    /* Neck and collar. */
    ctx.beginPath();
    ctx.moveTo(fx - w * .055, y + h * .415);
    ctx.lineTo(fx + w * .075, y + h * .415);
    ctx.lineTo(fx + w * .09, y + h * .545);
    ctx.lineTo(fx - w * .075, y + h * .545);
    ctx.closePath();
    ctx.fill();
    /* Head pitched forward: ellipse rotated ~24° with a hint of a nose. */
    ctx.save();
    ctx.translate(fx + w * .005, y + h * .335);
    ctx.rotate(.42);
    ctx.beginPath();
    ctx.ellipse(0, 0, w * .093, h * .118, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * .075, h * .035);
    ctx.lineTo(w * .122, h * .078);
    ctx.lineTo(w * .072, h * .088);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    /* Coat collar highlight — a single pale edge where the key light catches the shoulder. */
    ctx.strokeStyle = 'rgba(238,232,212,.34)';
    ctx.lineWidth = Math.max(1, h * .012);
    ctx.beginPath();
    ctx.moveTo(fx - w * .155, shoulderY + h * .008);
    ctx.quadraticCurveTo(fx - w * .02, y + h * .5, fx + w * .14, shoulderY + h * .02);
    ctx.stroke();
    /* Halftone dot screen, coarser than the paper grain. */
    const step = Math.max(3.4, w / 17);
    for (let yy = y + step * .5; yy < y + h; yy += step) {
      for (let xx = x + step * .5; xx < x + w; xx += step) {
        ctx.beginPath();
        ctx.fillStyle = `rgba(20,18,14,${(.16 + s(xx + yy) * .2).toFixed(4)})`;
        ctx.arc(xx, yy, Math.max(.5, step * .21 * (.55 + hash(xx * .13 + yy * .29) * .8)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    /* Faint plate scratches. */
    ctx.strokeStyle = 'rgba(240,236,220,.13)';
    for (let i = 0; i < 4; i++) {
      ctx.lineWidth = Math.max(.5, h * .0016);
      ctx.beginPath();
      const sy = y + h * (.12 + s(i + 8) * .7);
      ctx.moveTo(x + s(i + 3) * w * .3, sy);
      ctx.lineTo(x + w * (.55 + s(i + 5) * .4), sy + (s(i + 7) - .5) * h * .05);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = theme.ink;
    ctx.lineWidth = Math.max(1.6, h * .0055);
    ctx.strokeRect(x, y, w, h);
  }

  /* The sharp plate: blackletter nameplate, edition row, nav bar, copy columns, print grain. */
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

    /* Aged paper with broad tonal mottling and laid rules. */
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, theme.top);
    base.addColorStop(.46, theme.mid);
    base.addColorStop(1, theme.low);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) {
      const x = hash(i + 3) * w, y = hash(i + 23) * h, r = unit * (.17 + hash(i + 41) * .4);
      const blotch = ctx.createRadialGradient(x, y, 0, x, y, r);
      blotch.addColorStop(0, paperInkA(paper, .03 + hash(i + 9) * .05));
      blotch.addColorStop(1, paperInkA(paper, 0));
      ctx.fillStyle = blotch;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fillStyle = paperInkA(paper, .02);
    const laid = Math.max(5, Math.round(h * .0082));
    for (let yy = laid; yy < h; yy += laid) ctx.fillRect(0, yy, w, 1);

    /* Vertical fold down the page centre. */
    const crease = ctx.createLinearGradient(w * .5 - w * .013, 0, w * .5 + w * .013, 0);
    crease.addColorStop(0, 'rgba(0,0,0,0)');
    crease.addColorStop(.5, 'rgba(0,0,0,.11)');
    crease.addColorStop(.52, 'rgba(255,255,255,.12)');
    crease.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = crease;
    ctx.fillRect(w * .5 - w * .013, 0, w * .026, h);

    /* Nameplate: thick/thin double rules, blackletter masthead with a signal-red word. */
    ctx.fillStyle = ink;
    ctx.fillRect(margin, h * .034, w - margin * 2, Math.max(2.6, h * .005));
    ctx.fillRect(margin, h * .0455, w - margin * 2, Math.max(.9, h * .0016));
    const mastheadY = h * .0865;
    const plateBlack = 'THE KEFE', plateRed = 'GAZETTE';
    let plateSize = h * .062;
    setBlackletterFont(ctx, plateSize);
    while (plateSize > h * .028 && ctx.measureText(plateBlack + ' ' + plateRed).width > w * .78) {
      plateSize -= 2; setBlackletterFont(ctx, plateSize);
    }
    const total = ctx.measureText(plateBlack + ' ').width + ctx.measureText(plateRed).width;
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

    /* Edition row in small serif caps between hairlines. */
    setSerifFont(ctx, h * .0128, 700);
    ctx.fillStyle = paperInkA(paper, .82);
    const microY = h * .1225;
    ctx.textAlign = 'left';   ctx.fillText('VOL. MCMLII — No. 47', margin + 2, microY);
    ctx.textAlign = 'center'; ctx.fillText('LATE CITY EDITION', w / 2, microY);
    ctx.textAlign = 'right';  ctx.fillText('PRICE: ONE LINE', w - margin - 2, microY);
    ctx.fillStyle = ink;
    ctx.fillRect(margin, h * .134, w - margin * 2, Math.max(1.4, h * .0024));

    /* Navigation bar: black band, reversed-out tracked microcaps. */
    const navY = h * .1418, navH = h * .0265;
    ctx.fillStyle = ink;
    ctx.fillRect(margin, navY, w - margin * 2, navH);
    setSerifFont(ctx, navH * .52, 700);
    ctx.fillStyle = theme.top;
    ctx.textAlign = 'center';
    const navTrack = navH * .24;
    U.fillTrackedText(ctx, 'NEWS   ·   LYRICS   ·   BUSINESS   ·   SPORT   ·   WEATHER   ·   TRAVEL', w / 2, navY + navH * .545, navTrack);

    /* Bottom band: separator rule, press photo with caption slip, two copy columns. */
    const bandY = h * .712;
    const bandBottom = h * .905;
    ctx.fillStyle = ink;
    ctx.fillRect(margin, bandY, w - margin * 2, Math.max(1.6, h * .003));
    const broadsheet = settings.backdrop === 'broadsheet';
    let copyX = margin;
    if (broadsheet) {
      const photoW = w * .292, photoH = (bandBottom - bandY) * .72;
      const photoX = margin, photoY = bandY + h * .020;
      drawPressPhoto(ctx, photoX, photoY, photoW, photoH, paper, theme, 5.1);
      copyX = photoX + photoW + w * .028;
      /* Caption slip overlapping the photo's lower edge. */
      const caption = 'PHOTO — THE SCENE, UNCHANGED';
      setSerifFont(ctx, h * .0112, 700);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const captionW = ctx.measureText(caption).width;
      const captionY = photoY + photoH + h * .0135;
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
    /* Column header bar + faux article copy. */
    const copyW = (w - margin) - copyX;
    ctx.fillStyle = paperInkA(paper, .72);
    const subH = Math.max(2, h * .011);
    ctx.fillRect(copyX, bandY + h * .018, copyW * .52, subH);
    ctx.fillRect(copyX, bandY + h * .036, copyW * .34, subH * .62);
    const colGap = w * .014;
    const colW = (copyW - colGap) / 2;
    drawTextColumn(ctx, copyX, bandY + h * .056, colW, bandBottom, paper, 17.3);
    drawTextColumn(ctx, copyX + colW + colGap, bandY + h * .056, colW, bandBottom, paper, 41.9);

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

  /* The blurred room behind the page. */
  function makeRoom(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const unit = Math.min(w, h);
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#1c1815');
    base.addColorStop(.45, '#131010');
    base.addColorStop(1, '#060505');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    /* Warm bokeh discs, deep out of focus. */
    const bokeh = [
      { x: .84, y: .12, r: .115, c: '214,183,110', a: .105 },
      { x: .68, y: .2, r: .05, c: '214,183,110', a: .12 },
      { x: .13, y: .23, r: .08, c: '196,150,120', a: .075 },
      { x: .08, y: .72, r: .12, c: '150,158,186', a: .06 },
      { x: .9, y: .66, r: .07, c: '214,183,110', a: .08 },
      { x: .3, y: .08, r: .045, c: '230,220,190', a: .06 }
    ];
    for (const b of bokeh) {
      const r = unit * b.r * 1.6;
      const g = ctx.createRadialGradient(w * b.x, h * b.y, 0, w * b.x, h * b.y, r);
      g.addColorStop(0, `rgba(${b.c},${b.a})`);
      g.addColorStop(.72, `rgba(${b.c},${(b.a * .45).toFixed(4)})`);
      g.addColorStop(1, `rgba(${b.c},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(w * b.x, h * b.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    /* Faint desk sheen lower left. */
    const sheen = ctx.createLinearGradient(0, h, w * .4, h * .55);
    sheen.addColorStop(0, 'rgba(120,100,84,.09)');
    sheen.addColorStop(1, 'rgba(120,100,84,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
    return canvas;
  }
  function room(w, h) {
    const key = `${w}x${h}`;
    let canvas = roomCache.get(key);
    if (!canvas) {
      canvas = makeRoom(w, h);
      roomCache.set(key, canvas);
      if (roomCache.size > 4) roomCache.delete(roomCache.keys().next().value);
    }
    return canvas;
  }

  /* Sharp plate with a feathered falloff so the DOF seam never reads as an edge. */
  function sharpCenter(w, h, settings) {
    const key = `${w}x${h}|${settings.paper}|${settings.backdrop}|${settings.texture}`;
    let canvas = sharpCache.get(key);
    if (canvas) return canvas;
    const source = plate(w, h, settings);
    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    ctx.drawImage(source, 0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.save();
    ctx.translate(w / 2, h * .47);
    ctx.scale(1.22, 1);
    const mask = ctx.createRadialGradient(0, 0, Math.min(w, h) * .19, 0, 0, Math.min(w, h) * .52);
    mask.addColorStop(0, 'rgba(0,0,0,1)');
    mask.addColorStop(.55, 'rgba(0,0,0,.94)');
    mask.addColorStop(.8, 'rgba(0,0,0,.38)');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mask;
    ctx.fillRect(-w, -h, w * 2, h * 2);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    sharpCache.set(key, canvas);
    if (sharpCache.size > 6) sharpCache.delete(sharpCache.keys().next().value);
    return canvas;
  }

  function makeBackdrop(w, h, settings) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const unit = Math.min(w, h);
    const portrait = h > w * 1.08;
    const pageScale = portrait ? 1.0 : 1.04;

    /* Room, then the tilted newspaper lying in it. */
    ctx.drawImage(room(w, h), 0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h * .5);
    ctx.rotate(-.042);
    ctx.transform(1, 0, -.052, 1, 0, 0);
    ctx.scale(pageScale, pageScale);
    /* Soft cast shadow under the sheet. */
    ctx.shadowColor = 'rgba(0,0,0,.72)';
    ctx.shadowBlur = unit * .06;
    ctx.shadowOffsetY = unit * .016;
    ctx.drawImage(plate(w, h, settings), -w / 2, -h / 2, w, h);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    /* Out-of-focus surround (drawn over the shadowed pass). */
    ctx.save();
    try { ctx.filter = 'blur(4.2px)'; } catch (_) { /* older engines: hard edge */ }
    ctx.drawImage(plate(w, h, settings), -w / 2, -h / 2, w, h);
    ctx.restore();
    /* In-focus centre with a feathered DOF blend. */
    ctx.drawImage(sharpCenter(w, h, settings), -w / 2, -h / 2, w, h);
    ctx.restore();

    /* Warm grade and a photographer's vignette. */
    ctx.fillStyle = 'rgba(64,44,26,.07)';
    ctx.fillRect(0, 0, w, h);
    const vignette = ctx.createRadialGradient(w / 2, h * .44, unit * .3, w / 2, h * .5, Math.max(w, h) * .72);
    vignette.addColorStop(0, 'rgba(10,8,6,0)');
    vignette.addColorStop(.62, 'rgba(10,8,6,.22)');
    vignette.addColorStop(1, 'rgba(8,6,5,.62)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    return canvas;
  }
  function backdrop(w, h, settings) {
    const key = `${w}x${h}|${settings.paper}|${settings.backdrop}|${settings.texture}|scene`;
    let canvas = backdropCache.get(key);
    if (!canvas) {
      canvas = makeBackdrop(w, h, settings);
      backdropCache.set(key, canvas);
      if (backdropCache.size > 6) backdropCache.delete(backdropCache.keys().next().value);
    }
    return canvas;
  }
  function paintBackdrop(ctx, w, h, time, settings) {
    if (settings.backdrop === 'none') return;
    const motion = settings.motion / 100;
    const breathe = 1.015 + .0035 * Math.sin(time * .45) * motion;
    ctx.save();
    ctx.translate(w / 2 + Math.sin(time * .19) * w * .0032 * motion, h / 2 + Math.cos(time * .14) * h * .003 * motion);
    ctx.scale(breathe, breathe);
    ctx.drawImage(backdrop(w, h, settings), -w / 2, -h / 2, w, h);
    ctx.restore();

    /* Sparse dust motes drifting through the light. */
    const count = Math.round(10 + settings.texture * .12);
    for (let i = 0; i < count; i++) {
      const speed = 3.5 + hash(i + 81) * 8;
      const x = (hash(i + 5) * w + time * speed * (.3 + motion * .5)) % w;
      const y = (hash(i + 27) * h - time * speed * .22 + h * 2) % h;
      const flicker = .3 + .7 * Math.abs(Math.sin(time * (.6 + hash(i + 41) * 1.6) + i));
      ctx.fillStyle = `rgba(214,199,166,${(.05 + hash(i + 73) * .09) * flicker})`;
      ctx.beginPath(); ctx.arc(x, y, .6 + hash(i + 61) * 1.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  /* ------------------------------------------------------------------- text */
  function markerPath(ctx, x, y, w, h, seed) {
    const j = k => (hash(seed + k * 1.37) - .5) * h * .2;
    ctx.beginPath();
    ctx.moveTo(x + h * .3 + j(1), y + j(2));
    ctx.lineTo(x + w - h * .22 + j(3), y + j(4));
    ctx.quadraticCurveTo(x + w + h * .1 + j(5), y + h * .5, x + w - h * .26 + j(6), y + h + j(7));
    ctx.lineTo(x + h * .26 + j(8), y + h + j(9));
    ctx.quadraticCurveTo(x - h * .12 + j(10), y + h * .5, x + h * .3 + j(11), y + j(12) * .4);
    ctx.closePath();
  }
  function ellipseLoop(ctx, cx, cy, rx, ry, seed, from, to, wobble) {
    const steps = Math.max(3, Math.floor(46));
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
  function paintWords(ctx, w, h, style, lines, time, settings) {
    const t = Number(time) || 0;
    const stack = U.lineStack(lines, t, .2, .22);
    const item = stack.find(entry => entry.role === 'cur') || stack[stack.length - 1];
    if (!item?.line) return;
    const line = item.line;
    let words = U.wordsFor(line, item.next);
    if (!words.length) return;
    words = words.map(word => ({ ...word, text: applyCasing(word.text, settings.casing) })).filter(word => word.text);
    if (!words.length) return;
    const lineIndex = Number(item.index) || 0;
    const paper = settings.paper;
    const ink = activeColor(style, settings);
    const highlight = validColor(settings.highlight) ? settings.highlight : DEFAULTS.highlight;
    const pen = validColor(settings.pen) ? settings.pen : DEFAULTS.pen;
    const motion = settings.motion / 100;
    const lineAlpha = clamp(item.alpha == null ? 1 : item.alpha);
    const lineStart = Number(line.time) || 0;
    const punch = U.smoother((t - lineStart) / .22);
    const punchScale = .93 + .07 * punch + motion * .012 * Math.sin(Math.PI * punch);
    const rot = (1 - punch) * -.014 * motion;

    const safe = U.safeArea?.(w, h) || { left: w * .05, top: h * .05, width: w * .9, height: h * .9 };
    const base = Math.max(28, (Number(style?.fontSize) || Math.min(w, h) * .12) * 1.16);
    const maxWidth = safe.width * .88;
    const maxHeight = safe.height * .5;
    const set = (target, size) => setDisplayFont(target, size, style);
    const layout = U.fitWordRows(ctx, words, {
      setFont: set, size: base, minSize: 20, maxWidth, maxHeight,
      gapEm: .17, lineHeight: .94, maxLines: 3, headroom: 1.06
    });
    setDisplayFont(ctx, layout.size, style);
    const blockH = layout.rows.length * layout.lineH;
    const centerY = h * .435;
    const top = centerY - blockH / 2 + layout.lineH / 2;
    const widest = Math.max(1, ...layout.rows.map(row => row.width));
    const blockW = Math.min(maxWidth, widest + layout.size * .16);
    const blockLeft = w / 2 - blockW / 2;

    ctx.save();
    ctx.translate(w / 2, centerY);
    ctx.rotate(rot);
    ctx.scale(punchScale, punchScale);
    ctx.translate(-w / 2, -centerY + (1 - punch) * h * .02);

    /* Kicker line with flanking rules, like a section eyebrow. */
    const kickerSize = Math.max(9, Math.min(w, h) * .0175);
    const kicker = 'SPECIAL LYRIC REPORT';
    setSerifFont(ctx, kickerSize, 700);
    const tracking = kickerSize * .38;
    const kickerW = ctx.measureText(kicker).width + tracking * (kicker.length - 1);
    const kickerY = h * .196;
    ctx.globalAlpha = lineAlpha * punch * .92;
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    U.fillTrackedText(ctx, kicker, w / 2, kickerY, tracking);
    const ruleHalf = Math.max(w * .055, w * .028);
    ctx.fillRect(w / 2 - kickerW / 2 - ruleHalf - w * .012, kickerY - Math.max(.6, kickerSize * .07), ruleHalf, Math.max(1.1, kickerSize * .15));
    ctx.fillRect(w / 2 + kickerW / 2 + w * .012, kickerY - Math.max(.6, kickerSize * .07), ruleHalf, Math.max(1.1, kickerSize * .15));
    /* Restore the display face and left alignment for measurement and word painting. */
    setDisplayFont(ctx, layout.size, style);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    /* Headline words: inked as sung, ghosted while waiting, marker sweep on the active word. */
    layout.rows.forEach((row, rowIndex) => {
      let x = w / 2 - row.width / 2;
      row.words.forEach((word, wordIndex) => {
        const wordWidth = ctx.measureText(word.text).width;
        const progress = U.wordProgress(word, t, .1);
        const active = t >= word.time && t < word.endTime;
        const done = t >= word.endTime;
        const lineEnter = U.smoother((t - lineStart) / .2);
        const wordEnter = settings.reveal === 'line' ? lineEnter : U.smoother((t - (word.time - .1)) / .17);
        const seed = lineIndex * 131.7 + rowIndex * 17.3 + wordIndex * 7.9;
        const alpha = lineAlpha * (.17 + .83 * wordEnter) * (done ? .97 : 1);
        const cx = x + wordWidth / 2, cy = top + rowIndex * layout.lineH;

        /* Marker highlight sweeps in behind the active word and lingers faintly after. */
        const hlAlpha = active ? .92 : (done ? .2 : 0);
        if (hlAlpha > .01 && wordEnter > .1) {
          const sweep = active ? Math.max(.14, progress.sweep) : 1;
          const hh = layout.size * .78;
          const hx = x - layout.size * .09, hw = wordWidth + layout.size * .18;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.transform(1, 0, -.055, 1, 0, 0);
          ctx.translate(-cx, -cy);
          ctx.beginPath();
          ctx.rect(hx - layout.size * .06, cy - hh, (hw + layout.size * .12) * sweep, hh * 2);
          ctx.clip();
          ctx.globalCompositeOperation = 'multiply';
          ctx.globalAlpha = hlAlpha * lineAlpha;
          ctx.fillStyle = highlight;
          markerPath(ctx, hx, cy - hh / 2, hw, hh, seed);
          ctx.fill();
          ctx.restore();
          ctx.globalCompositeOperation = 'source-over';
        }

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((hash(seed + 3) - .5) * .011);
        ctx.translate(-cx, -cy);
        /* One warm misregistered plate keeps the letterpress feel. */
        ctx.globalAlpha = alpha * .15;
        ctx.fillStyle = '#a8432c';
        ctx.fillText(word.text, x + layout.size * .008, cy + layout.size * .007);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = ink;
        ctx.fillText(word.text, x, cy);
        ctx.restore();

        /* The match-cut circle: a wobbly double loop drawn on over the first third of the word. */
        if (active) {
          const ep = U.smoother((t - word.time) / .3);
          if (ep > .02) {
            const cyE = cy + layout.size * .02;
            const rx = wordWidth / 2 + layout.size * .17, ry = layout.size * .55;
            const wobble = layout.size * .017;
            const arc = Math.PI * 2 * 1.07;
            ctx.save();
            ctx.strokeStyle = pen;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.globalAlpha = lineAlpha * .94;
            ctx.lineWidth = Math.max(2, layout.size * .031);
            ctx.beginPath();
            ellipseLoop(ctx, cx, cyE, rx, ry, seed * 1.7, -Math.PI / 2, -Math.PI / 2 + arc * ep, wobble);
            ctx.stroke();
            ctx.globalAlpha = lineAlpha * .36;
            ctx.lineWidth = Math.max(.8, layout.size * .011);
            ctx.beginPath();
            ellipseLoop(ctx, cx + layout.size * .012, cyE + layout.size * .008, rx + layout.size * .035, ry + layout.size * .03, seed * 2.3 + 5, Math.PI * .38, Math.PI * .38 + arc * .68 * ep, wobble * .8);
            ctx.stroke();
            ctx.restore();
          }
        }
        x += wordWidth + layout.gap;
      });
    });

    /* Closing double rule and dateline strip under the headline block. */
    const ruleY = top + (layout.rows.length - 1) * layout.lineH + layout.lineH * .58;
    ctx.globalAlpha = lineAlpha * .9;
    ctx.fillStyle = ink;
    ctx.fillRect(blockLeft, ruleY, blockW, Math.max(1.8, h * .0036));
    ctx.fillRect(blockLeft, ruleY + h * .0082, blockW, Math.max(.8, h * .0014));
    setSerifFont(ctx, Math.max(8, layout.size * .112), 700);
    ctx.globalAlpha = lineAlpha * .8;
    ctx.textAlign = 'left';
    ctx.fillText('KEFE PRESS · LYRIC DIVISION', blockLeft, ruleY + h * .0235);
    ctx.textAlign = 'right';
    ctx.fillText(`LINE ${String(lineIndex + 1).padStart(2, '0')} — LATE CITY EDITION`, blockLeft + blockW, ruleY + h * .0235);

    ctx.restore();

    /* A brief paper-white flash on the cut-in. */
    if (motion > .05) {
      const flashT = t - lineStart;
      if (flashT >= 0 && flashT < .12) {
        ctx.fillStyle = `rgba(255,255,255,${((1 - flashT / .12) * .28 * motion).toFixed(4)})`;
        ctx.fillRect(0, 0, w, h);
      }
    }
  }

  function matchcut(ctx, w, h, style, lines, time, _artwork, layer) {
    if (!Array.isArray(lines) || !lines.length || !ctx) return;
    const settings = window.kefeMatchcutSettings || DEFAULTS;
    const t = Number(time) || 0;
    if (!layer?.foregroundOnly) paintBackdrop(ctx, w, h, t, settings);
    if (!layer?.backgroundOnly) paintWords(ctx, w, h, style, lines, t, settings);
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
    addSelect('backdrop', 'Backdrop', [['broadsheet', 'Broadsheet + photo'], ['columns', 'Text columns'], ['none', 'None']], true);
    addSelect('reveal', 'Reveal', [['words', 'Word by word'], ['line', 'Whole line']], true);
    (gallery.closest('.kefe-lyric-effect-carousel') || gallery).insertAdjacentElement('afterend', host);
    const sync = () => { host.hidden = document.querySelector('.kefe-lyric-effect-option.active')?.dataset.effect !== 'matchcut'; };
    window.addEventListener('kefe-effect-change', sync); sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountControls, { once: true });
  else mountControls();
})();
