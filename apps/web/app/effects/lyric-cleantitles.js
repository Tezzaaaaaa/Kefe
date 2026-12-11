/* KEFE Clean Minimal — clean minimal title cards for lyrics.
   Design language distilled from a contemporary minimal motion-title aesthetic:
   condensed display caps, hairline rules, tracked microcap credits, a small
   geometric accent, generous negative space. Deterministic canvas reimplementation;
   no downloaded assets. Two finished palettes (light "gallery" paper and dark
   "smoke") plus a transparent mode, with one restrained accent colour. */
(() => {
  'use strict';
  const U = window.kefeEffectUtils;
  const E = window.kefeEffects = window.kefeEffects || {};
  if (!U) { console.error('[cleanminimal] effects/core.js is required'); return; }

  const SETTINGS_KEY = 'kefe.cleanminimal.settings.v1';
  const DEFAULTS = {
    backdrop: 'gallery',   // 'gallery' | 'smoke' | 'none'
    accent: 'signal',      // 'signal' | 'gold' | 'mono'
    reveal: 'words',       // 'words' | 'line'
    casing: 'upper',       // 'upper' | 'original'
    tracking: 14,          // 0..100 -> 0..0.14em letter-spacing on the display caps
    ink: 'auto'            // 'auto' | 'light' | 'dark' — auto follows the backdrop; Ivory for transparent over dark footage
  };
  const PALETTES = {
    gallery: { top: '#f8f6ef', mid: '#efede4', low: '#ddd9cd', ink: '#17150f', paper: true },
    smoke:   { top: '#1a1b1f', mid: '#121318', low: '#08090c', ink: '#ece9e0', paper: false }
  };
  const ACCENTS = { signal: '#cf4b32', gold: '#e0b13e' };
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, Number(value) || 0));
  /* easeOutExpo: near-instant attack, long settle — the pack's entrance curve. */
  const easeOutExpo = value => { const p = clamp(value); return p >= 1 ? 1 : 1 - Math.pow(2, -10 * p); };
  const validColor = value => /^#[0-9a-f]{6}$/i.test(String(value || ''));
  const normaliseSettings = value => {
    const next = { ...DEFAULTS, ...(value && typeof value === 'object' ? value : {}) };
    if (!PALETTES[next.backdrop] && next.backdrop !== 'none') next.backdrop = DEFAULTS.backdrop;
    if (!['signal', 'gold', 'mono'].includes(next.accent)) next.accent = DEFAULTS.accent;
    if (!['words', 'line'].includes(next.reveal)) next.reveal = DEFAULTS.reveal;
    if (!['upper', 'original'].includes(next.casing)) next.casing = DEFAULTS.casing;
    next.tracking = Math.round(clamp(next.tracking, 0, 100));
    if (!['auto', 'light', 'dark'].includes(next.ink)) next.ink = DEFAULTS.ink;
    return next;
  };
  const readSettings = () => {
    try { return normaliseSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')); }
    catch (_) { return { ...DEFAULTS }; }
  };
  window.kefeCleanMinimalSettings = readSettings();

  const hash = value => {
    const n = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
    return n - Math.floor(n);
  };
  function hexToRgb(hex) {
    const value = validColor(hex) ? hex : '#17150f';
    return [parseInt(value.slice(1, 3), 16), parseInt(value.slice(3, 5), 16), parseInt(value.slice(5, 7), 16)];
  }
  function rgba(hex, alpha) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${clamp(alpha).toFixed(4)})`;
  }
  function mix(hex, target, amount) {
    const a = hexToRgb(hex), b = hexToRgb(target), t = clamp(amount);
    const ch = i => Math.round(a[i] + (b[i] - a[i]) * t).toString(16).padStart(2, '0');
    return `#${ch(0)}${ch(1)}${ch(2)}`;
  }
  function paletteOf(settings) { return PALETTES[settings.backdrop] || PALETTES.gallery; }
  function accentOf(settings, ink) {
    if (settings.accent === 'mono') return ink;
    return ACCENTS[settings.accent] || ACCENTS.signal;
  }
  function activeInk(style, settings) {
    const custom = window.kefeStyle?.state?.(style?.effect || 'cleanminimal')?.textColor;
    if (validColor(custom)) return custom.toLowerCase();
    if (settings.ink === 'light') return '#ece9e0';
    if (settings.ink === 'dark') return '#17150f';
    if (settings.backdrop === 'smoke') return '#ece9e0';
    if (settings.backdrop === 'gallery') return '#17150f';
    return '#f2efe6';
  }
  function applyCasing(text, casing) {
    const source = String(text || '');
    return casing === 'upper' ? source.toUpperCase() : source;
  }
  function setDisplayFont(ctx, size, style) {
    const contract = window.KEFE_TYPE?.effects?.cleanminimal || {};
    const family = style?.kefeMotionFont || contract.family || 'Anton';
    ctx.font = `${contract.weight || 400} ${Math.max(12, Number(size) || 48)}px "${family}", "Archivo Narrow", Arial, sans-serif`;
  }
  function setMicroFont(ctx, size, weight) {
    ctx.font = `${weight || 700} ${Math.max(7, Number(size) || 10)}px "Inter Tight", "Open Sans", Arial, sans-serif`;
  }

  /* ---------------------------------------------------------------- backdrop */
  const backdropCache = new Map();
  function makeBackdrop(w, h, settings) {
    const palette = paletteOf(settings);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const unit = Math.min(w, h);

    /* Seamless paper / smoke gradient. */
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, palette.top);
    base.addColorStop(.46, palette.mid);
    base.addColorStop(1, palette.low);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    /* Paper grain: a static scatter of single pixels and a few short fibres. */
    const dots = 1500;
    for (let i = 0; i < dots; i++) {
      const dark = hash(i * 3.11 + 7) > .42;
      ctx.fillStyle = dark
        ? (palette.paper ? `rgba(30,26,18,${(.02 + hash(i + 11) * .05).toFixed(4)})` : `rgba(236,233,224,${(.015 + hash(i + 11) * .045).toFixed(4)})`)
        : (palette.paper ? `rgba(255,255,255,${(.35 + hash(i + 13) * .4).toFixed(4)})` : `rgba(255,255,255,${(.03 + hash(i + 13) * .06).toFixed(4)})`);
      const x = hash(i * 1.71 + 3) * w, y = hash(i * 2.13 + 5) * h;
      ctx.fillRect(x, y, hash(i + 17) > .9 ? 2 : 1, 1);
    }
    const fibres = 26;
    for (let i = 0; i < fibres; i++) {
      const x = hash(i * 5.7 + 41) * w, y = hash(i * 7.3 + 43) * h;
      const len = unit * (.008 + hash(i * 9.1 + 47) * .02);
      const angle = hash(i * 11.3 + 53) * Math.PI;
      ctx.strokeStyle = palette.paper
        ? `rgba(30,26,18,${(.025 + hash(i + 59) * .035).toFixed(4)})`
        : `rgba(236,233,224,${(.018 + hash(i + 59) * .03).toFixed(4)})`;
      ctx.lineWidth = Math.max(.6, unit * .0011);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      ctx.stroke();
    }

    /* Broad, soft falloff in the corners — an unprinted sheet under studio light. */
    const vignette = ctx.createRadialGradient(w / 2, h / 2, unit * .28, w / 2, h / 2, Math.max(w, h) * .74);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(.72, palette.paper ? 'rgba(20,17,10,.07)' : 'rgba(0,0,0,.24)');
    vignette.addColorStop(1, palette.paper ? 'rgba(20,17,10,.17)' : 'rgba(0,0,0,.5)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    return canvas;
  }
  function backdrop(w, h, settings) {
    const key = `${w}x${h}|${settings.backdrop}`;
    let canvas = backdropCache.get(key);
    if (!canvas) {
      canvas = makeBackdrop(w, h, settings);
      backdropCache.set(key, canvas);
      if (backdropCache.size > 6) backdropCache.delete(backdropCache.keys().next().value);
    }
    return canvas;
  }
  function paintBackdrop(ctx, w, h, settings) {
    if (settings.backdrop === 'none') return;
    ctx.drawImage(backdrop(w, h, settings), 0, 0, w, h);
  }

  /* ------------------------------------------------------------------- text */
  function paintTitle(ctx, w, h, style, lines, time, settings) {
    const t = Number(time) || 0;
    const ink = activeInk(style, settings);
    const accent = accentOf(settings, ink);
    const stack = U.lineStack(lines, t, .3, .3);
    const item = stack.find(entry => entry.role === 'cur') || stack[stack.length - 1];
    if (!item?.line) return;
    const line = item.line;
    let words = U.wordsFor(line, item.next);
    if (!words.length) return;
    words = words.map(word => ({ ...word, text: applyCasing(word.text, settings.casing) })).filter(word => word.text);
    if (!words.length) return;
    const lineIndex = Number(item.index) || 0;
    const total = Array.isArray(lines) ? lines.length : lineIndex + 1;
    const lineAlpha = clamp(item.alpha == null ? 1 : item.alpha);
    const lineStart = Number(line.time) || 0;
    const punch = easeOutExpo((t - lineStart) / .34);

    const safe = U.safeArea?.(w, h) || { left: w * .05, top: h * .05, width: w * .9, height: h * .9, right: w * .95, bottom: h * .95 };
    const unit = Math.min(w, h);
    const base = Math.max(26, (Number(style?.fontSize) || unit * .112));
    const maxWidth = safe.width * .88;
    const maxHeight = safe.height * .46;
    const maxLines = w >= h ? 3 : 5;
    const trackEm = (settings.tracking / 100) * .14;
    const prevLetterSpacing = (() => { try { return ctx.letterSpacing; } catch (_) { return undefined; } })();
    const set = (target, size) => {
      try { target.letterSpacing = `${(size * trackEm).toFixed(2)}px`; } catch (_) { /* older engines */ }
      setDisplayFont(target, size, style);
    };
    const layout = U.fitWordRows(ctx, words, {
      setFont: set, size: base, minSize: 18, maxWidth, maxHeight,
      gapEm: .2, lineHeight: 1.14, maxLines, headroom: 1.04
    });
    set(ctx, layout.size);
    const size = layout.size, lineH = layout.lineH;
    const blockH = layout.rows.length * lineH;
    const blockW = Math.min(safe.width * .92, Math.max(unit * .2, ...layout.rows.map(row => row.width)) + size * .12);
    const blockLeft = w / 2 - blockW / 2;

    /* Vertical budget for the whole composition, centred on the optical middle. */
    const kickerSize = Math.max(8.5, unit * .0195);
    const microSize = Math.max(7, unit * .016);
    const tickW = unit * .058, tickH = Math.max(2.4, unit * .0072);
    const gapTickKicker = kickerSize * 1.62;
    const gapKickerBlock = size * .3;
    const gapBlockRule = size * .38;
    const ruleH = Math.max(1.1, unit * .0016);
    const gapRuleFooter = microSize * 2.05;
    const totalH = tickH + gapTickKicker + kickerSize + gapKickerBlock + blockH + gapBlockRule + ruleH + gapRuleFooter + microSize;
    let cursorY = h * .5 - totalH / 2;
    const tickY = cursorY + tickH / 2;
    cursorY += tickH + gapTickKicker;
    const kickerY = cursorY + kickerSize / 2;
    cursorY += kickerSize + gapKickerBlock;
    const rowsTop = cursorY;
    cursorY += blockH + gapBlockRule;
    const ruleY = cursorY + ruleH / 2;
    const footerY = ruleY + ruleH / 2 + gapRuleFooter + microSize / 2;

    const enterOffset = (1 - punch) * unit * .012;
    const drawOn = easeOutExpo((t - lineStart - .12) / .55);
    ctx.save();
    ctx.translate(0, enterOffset);

    /* Accent motif above the kicker — ring, bar or dots, rotated by line index.
       Each one draws itself on over the first beat of the line. */
    const motif = lineIndex % 3;
    const motifP = easeOutExpo((t - lineStart - .05) / .5);
    ctx.save();
    if (motif === 0) {
      ctx.globalAlpha = lineAlpha * .96;
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.6, unit * .0034);
      ctx.beginPath();
      const radius = tickH * .92;
      ctx.arc(w / 2, tickY, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * motifP);
      ctx.stroke();
      ctx.globalAlpha = lineAlpha * .9;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(w / 2, tickY, radius * .22 * motifP, 0, Math.PI * 2);
      ctx.fill();
    } else if (motif === 1) {
      const grow = tickW * motifP;
      ctx.globalAlpha = lineAlpha * .96;
      ctx.fillStyle = accent;
      ctx.fillRect(w / 2 - grow / 2, tickY - tickH / 2, grow, tickH);
    } else {
      for (let i = 0; i < 3; i++) {
        const dp = clamp((motifP * 1.6 - i * .38) / 1);
        if (dp <= .01) continue;
        const dx = (i - 1) * tickW * .42;
        ctx.globalAlpha = lineAlpha * .96 * dp;
        ctx.fillStyle = i === 1 ? ink : accent;
        ctx.beginPath();
        ctx.arc(w / 2 + dx, tickY, Math.max(.6, tickH * .58 * (.35 + .65 * dp)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    /* Kicker: tracked microcaps with flanking hairlines, e.g. N° 02 / 12. */
    const kickerTrack = kickerSize * .38;
    const kicker = `N° ${String(lineIndex + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    setMicroFont(ctx, kickerSize, 800);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const kickerWidth = ctx.measureText(kicker).width + kickerTrack * (kicker.length - 1);
    const hairGap = kickerSize * .9;
    const hairLen = Math.max(unit * .03, Math.min(blockW * .3, unit * .16));
    const hairGrow = hairLen * drawOn;
    ctx.globalAlpha = lineAlpha * .62;
    ctx.strokeStyle = rgba(ink, 1);
    ctx.lineWidth = Math.max(.75, unit * .0013);
    ctx.beginPath();
    ctx.moveTo(w / 2 - kickerWidth / 2 - hairGap - hairGrow, kickerY);
    ctx.lineTo(w / 2 - kickerWidth / 2 - hairGap, kickerY);
    ctx.moveTo(w / 2 + kickerWidth / 2 + hairGap, kickerY);
    ctx.lineTo(w / 2 + kickerWidth / 2 + hairGap + hairGrow, kickerY);
    ctx.stroke();
    ctx.globalAlpha = lineAlpha * .78;
    ctx.fillStyle = rgba(ink, 1);
    U.fillTrackedText(ctx, kicker, w / 2, kickerY, kickerTrack);

    /* Display rows: pending words are hairline outlines; the sung word is solid
       ink with an accent progress bar; past words settle into solid ink. */
    set(ctx, size);
    layout.rows.forEach((row, rowIndex) => {
      let x = w / 2 - row.width / 2;
      const rowCenterY = rowsTop + rowIndex * lineH + lineH / 2;
      row.words.forEach((word, wordIndex) => {
        const wordWidth = ctx.measureText(word.text).width;
        const progress = U.wordProgress(word, t, .14);
        const active = t >= word.time && t < word.endTime;
        const done = t >= word.endTime;
        const wordEnter = settings.reveal === 'line' ? punch : easeOutExpo((t - (word.time - .16)) / .3);
        const wipe = easeOutExpo((t - (word.time - .16)) / .34);
        /* Only a word that is arriving moves; waiting words hold their row so they never collide with the one above. */
        const rise = wordEnter > .001 ? (1 - wordEnter) * size * .2 : 0;
        const cx = x + wordWidth / 2;
        const cy = rowCenterY - rise;
        const alpha = lineAlpha * (.24 + .76 * wordEnter);
        if (alpha <= .006) { x += wordWidth + layout.gap; return; }
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const revealAll = settings.reveal === 'line';
        /* Clip-wipe: the word uncovers left-to-right behind a crisp rect mask. */
        const wiping = !revealAll && wipe > 0 && wipe < .999;
        if (wiping) {
          ctx.beginPath();
          ctx.rect(x - size * .04, rowCenterY - lineH * .82, (wordWidth + size * .08) * wipe + size * .02, lineH * 1.64);
          ctx.clip();
        }
        if (!revealAll && !active && !done) {
          /* Pending: hairline outline, never a filled block. */
          ctx.globalAlpha = alpha * .22;
          ctx.fillStyle = rgba(ink, 1);
          ctx.fillText(word.text, x, cy);
          ctx.globalAlpha = alpha * .62;
          ctx.strokeStyle = rgba(ink, 1);
          ctx.lineWidth = Math.max(.8, size * .011);
          ctx.lineJoin = 'round';
          ctx.strokeText(word.text, x, cy);
        } else {
          /* Sung / settling: solid ink with a whisper of depth below the cap line. */
          if (done) {
            /* A whisper of depth offset opposite the backdrop luminance. */
            const [ir, ig, ib] = hexToRgb(ink);
            const inkIsLight = (ir * .2126 + ig * .7152 + ib * .0722) > 140;
            ctx.globalAlpha = alpha * .32;
            ctx.fillStyle = rgba(mix(ink, inkIsLight ? '#000000' : '#ffffff', .18), 1);
            ctx.fillText(word.text, x, cy + size * .014);
          }
          ctx.globalAlpha = active ? alpha : alpha * .94;
          ctx.fillStyle = rgba(ink, 1);
          ctx.fillText(word.text, x, cy);
        }
        /* Accent progress bar under the word being sung. */
        if (active && progress.sweep > .004) {
          const barH = Math.max(2, size * .03);
          const barY = rowCenterY + size * .4;
          ctx.globalAlpha = lineAlpha * .92;
          ctx.fillStyle = accent;
          ctx.fillRect(x, barY - barH / 2, wordWidth * progress.sweep, barH);
        }
        /* Accent leading edge riding the wipe front. */
        if (wiping) {
          const frontX = x - size * .04 + (wordWidth + size * .08) * wipe + size * .01;
          ctx.globalAlpha = lineAlpha * (1 - wipe) * .9;
          ctx.fillStyle = accent;
          ctx.fillRect(frontX - Math.max(.8, size * .011), rowCenterY - lineH * .52, Math.max(1.1, size * .014), lineH * 1.04);
        }
        ctx.restore();
        x += wordWidth + layout.gap;
      });
    });

    /* Hairline rule with a short accent leading edge — the pack's signature,
       drawn on left-to-right as the line lands. */
    const ruleGrow = Math.max(0, blockW * drawOn);
    ctx.globalAlpha = lineAlpha * .8;
    ctx.fillStyle = rgba(ink, 1);
    ctx.fillRect(blockLeft, ruleY - ruleH / 2, ruleGrow, ruleH);
    const accentW = Math.min(blockW * .16, ruleGrow);
    const accentH = Math.max(2.2, ruleH * 2.6);
    ctx.globalAlpha = lineAlpha * .95;
    ctx.fillStyle = accent;
    ctx.fillRect(blockLeft, ruleY - accentH / 2, accentW, accentH);

    /* Footer credits: microcap left/right, like a colophon. */
    const microTrack = microSize * .32;
    setMicroFont(ctx, microSize, 700);
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = lineAlpha * .58;
    ctx.fillStyle = rgba(ink, 1);
    ctx.textAlign = 'left';
    U.fillTrackedText(ctx, 'KEFE', blockLeft, footerY, microTrack);
    ctx.textAlign = 'right';
    U.fillTrackedText(ctx, 'MINIMAL TITLES', blockLeft + blockW, footerY, microTrack);

    ctx.restore();
    try { ctx.letterSpacing = prevLetterSpacing === undefined ? '0px' : prevLetterSpacing; } catch (_) { try { ctx.letterSpacing = '0px'; } catch (_) { /* older engines */ } }
  }

  function cleanminimal(ctx, w, h, style, lines, time, _artwork, layer) {
    if (!Array.isArray(lines) || !lines.length || !ctx) return;
    const settings = window.kefeCleanMinimalSettings || DEFAULTS;
    if (!layer?.foregroundOnly) paintBackdrop(ctx, w, h, settings);
    if (!layer?.backgroundOnly) paintTitle(ctx, w, h, style, lines, time, settings);
  }
  /* The style layer keeps the opaque artwork out of foreground glow/outline passes. */
  cleanminimal.kefeSplitBackground = true;
  E.cleanminimal = cleanminimal;

  /* ------------------------------------------------------------------ UI */
  function mountControls() {
    const gallery = document.getElementById('lyricEffectOptions');
    if (!gallery || document.getElementById('kefeCleanMinimalControls')) return;
    const host = document.createElement('div');
    host.className = 'kefe-cleanminimal-controls';
    host.id = 'kefeCleanMinimalControls';
    const title = document.createElement('div');
    title.className = 'kefe-cleanminimal-controls-title';
    title.textContent = 'Clean Minimal look';
    host.appendChild(title);
    const addSelect = (key, label, options, wide = false) => {
      const wrap = document.createElement('label');
      wrap.className = 'kefe-cleanminimal-control' + (wide ? ' kefe-cleanminimal-control-wide' : '');
      const name = document.createElement('span'); name.textContent = label;
      const select = document.createElement('select'); select.className = 'kefe-select'; select.dataset.setting = key;
      select.setAttribute('aria-label', label);
      options.forEach(([value, text]) => { const option = document.createElement('option'); option.value = value; option.textContent = text; select.appendChild(option); });
      select.value = String(window.kefeCleanMinimalSettings[key]);
      select.addEventListener('change', () => {
        window.kefeCleanMinimalSettings[key] = select.value;
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(window.kefeCleanMinimalSettings)); } catch (_) {}
        window.kefeLyrics?.redraw?.();
      });
      wrap.append(name, select); host.appendChild(wrap);
    };
    const addRange = (key, label, min, max, step, suffix) => {
      const wrap = document.createElement('label');
      wrap.className = 'kefe-cleanminimal-control';
      const head = document.createElement('span');
      const name = document.createElement('b'); name.textContent = label;
      const output = document.createElement('output'); output.textContent = window.kefeCleanMinimalSettings[key] + suffix;
      head.append(name, output);
      const input = document.createElement('input'); input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = window.kefeCleanMinimalSettings[key];
      input.setAttribute('aria-label', label);
      input.addEventListener('input', () => {
        const value = Number(input.value);
        window.kefeCleanMinimalSettings[key] = value; output.textContent = value + suffix;
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(window.kefeCleanMinimalSettings)); } catch (_) {}
        window.kefeLyrics?.redraw?.();
      });
      wrap.append(head, input); host.appendChild(wrap);
    };
    addSelect('backdrop', 'Backdrop', [
      ['gallery', 'Gallery (light)'], ['smoke', 'Smoke (dark)'], ['none', 'None (transparent)']
    ]);
    addSelect('accent', 'Accent', [
      ['signal', 'Signal red'], ['gold', 'Ochre gold'], ['mono', 'Mono (ink only)']
    ]);
    addSelect('ink', 'Ink', [
      ['auto', 'Auto (backdrop)'], ['light', 'Ivory (light ink)'], ['dark', 'Charcoal (dark ink)']
    ]);
    addSelect('casing', 'Letter case', [['upper', 'UPPERCASE'], ['original', 'Original']]);
    addRange('tracking', 'Tracking', 0, 100, 1, '%');
    addSelect('reveal', 'Reveal', [['words', 'Word by word'], ['line', 'Whole line']], true);
    (gallery.closest('.kefe-lyric-effect-carousel') || gallery).insertAdjacentElement('afterend', host);
    const sync = () => { host.hidden = document.querySelector('.kefe-lyric-effect-option.active')?.dataset.effect !== 'cleanminimal'; };
    window.addEventListener('kefe-effect-change', sync); sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountControls, { once: true });
  else mountControls();
})();
