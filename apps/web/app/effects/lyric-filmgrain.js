/* KEFE Film Grain — vintage projected lyric intertitles.
   Deterministic canvas reimplementation of an analog 16mm/Super-8 overlay look:
   warm emulsion, flicker, weave, dust, scratches and frame perforations.
   No downloaded footage or font files beyond the bundled local set. */
(() => {
  'use strict';
  const U = window.kefeEffectUtils;
  const A = window.kefeFilmAnalog;
  const E = window.kefeEffects = window.kefeEffects || {};
  if (!U) { console.error('[filmgrain] effects/core.js is required'); return; }
  if (!A) { console.error('[filmgrain] effects/film-analog.js is required'); return; }

  const SETTINGS_KEY = 'kefe.filmgrain.settings.v1';
  const DEFAULTS = {
    tint: 'warm',
    flicker: 42,
    grain: 62,
    scratches: 45,
    gate: 32,
    backdrop: 'projection',
    reveal: 'words',
    casing: 'upper',
    leak: 45,
    hierarchy: 'title',
    stock: '16mm'
  };
  /* Grain size by stock: 35mm fine, 16mm visibly coarser, 8mm bold and chaotic. */
  const STOCK = { '35mm': { scale: .8 }, '16mm': { scale: 1.35 }, '8mm': { scale: 2.1 } };
  const TINTS = {
    warm:   { top: '#181510', mid: '#0d0b09', low: '#050403', ink: '#f7ecd3', glow: '#ffd88a', edge: '#3a2918' },
    amber:  { top: '#1e1208', mid: '#120a05', low: '#060302', ink: '#ffe0a6', glow: '#ffb85c', edge: '#43260e' },
    silver: { top: '#15161a', mid: '#0d0e12', low: '#040507', ink: '#eef2f6', glow: '#ccd7e8', edge: '#29303a' }
  };
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, Number(value) || 0));
  const validColor = value => /^#[0-9a-f]{6}$/i.test(String(value || ''));
  const normaliseSettings = value => {
    const next = { ...DEFAULTS, ...(value && typeof value === 'object' ? value : {}) };
    if (!TINTS[next.tint]) next.tint = DEFAULTS.tint;
    next.flicker = clamp(next.flicker, 0, 100);
    next.grain = clamp(next.grain, 0, 100);
    if (!['35mm', '16mm', '8mm'].includes(next.stock)) next.stock = DEFAULTS.stock;
    next.scratches = clamp(next.scratches, 0, 100);
    next.gate = clamp(next.gate, 0, 100);
    if (!['projection', 'frame', 'none'].includes(next.backdrop)) next.backdrop = DEFAULTS.backdrop;
    if (!['words', 'line'].includes(next.reveal)) next.reveal = DEFAULTS.reveal;
    if (!['original', 'upper', 'lower'].includes(next.casing)) next.casing = DEFAULTS.casing;
    next.leak = clamp(next.leak, 0, 100);
    if (!['title', 'subtitle'].includes(next.hierarchy)) next.hierarchy = DEFAULTS.hierarchy;
    return next;
  };
  const readSettings = () => {
    try { return normaliseSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')); }
    catch (_) { return { ...DEFAULTS }; }
  };
  window.kefeFilmgrainSettings = readSettings();

  const hash = A.hash;
  function tintOf(settings) { return TINTS[settings.tint] || TINTS.warm; }
  function inkRgba(tint, alpha) {
    const hex = tint.ink;
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${clamp(alpha).toFixed(4)})`;
  }
  function glowRgba(tint, alpha) {
    const hex = tint.glow;
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${clamp(alpha).toFixed(4)})`;
  }
  function setDisplayFont(ctx, size, style) {
    const contract = window.KEFE_TYPE?.effects?.filmgrain || {};
    const family = style?.kefeMotionFont || contract.family || 'Georgia';
    ctx.font = `${contract.weight || 400} ${Math.max(12, Number(size) || 48)}px "${family}", Georgia, "Times New Roman", serif`;
  }
  function setMonoFont(ctx, size, weight) {
    ctx.font = `${weight || 700} ${Math.max(7, Number(size) || 10)}px "Courier Prime", "Courier New", monospace`;
  }
  function activeTint(style, settings) {
    const custom = window.kefeStyle?.state?.(style?.effect || 'filmgrain')?.textColor;
    if (!validColor(custom)) return tintOf(settings);
    const hex = custom.toLowerCase();
    return { ...tintOf(settings), ink: hex };
  }
  function applyCasing(text, casing) {
    if (casing === 'upper') return String(text || '').toUpperCase();
    if (casing === 'lower') return String(text || '').toLowerCase();
    return String(text || '');
  }
  function mix(hex, target, amount) {
    const a = hex.replace('#', ''), b = target.replace('#', ''), t = clamp(amount);
    const ch = (i) => {
      const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
      return Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
    };
    return `#${ch(0)}${ch(2)}${ch(4)}`;
  }

  /* ---------------------------------------------------------------- backdrop */
  const backdropCache = new Map();
  function roundedRect(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
  function makeBackdrop(w, h, settings) {
    const tint = tintOf(settings);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const unit = Math.min(w, h);

    /* Emulsion base: broad, uneven projector-lamp falloff. */
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, tint.top);
    base.addColorStop(.42, tint.mid);
    base.addColorStop(1, tint.low);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) {
      const x = hash(i + 4) * w, y = hash(i + 19) * h, r = unit * (.16 + hash(i + 31) * .34);
      const blotch = ctx.createRadialGradient(x, y, 0, x, y, r);
      blotch.addColorStop(0, inkRgba(tint, .028 + hash(i + 2) * .045));
      blotch.addColorStop(1, inkRgba(tint, 0));
      ctx.fillStyle = blotch;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    /* Faint scanning/projector bands add a back-projected screen quality. */
    const bands = Math.max(10, Math.round(h / 42));
    for (let i = 0; i < bands; i++) {
      const y = (i + hash(i + 81)) * (h / bands);
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.006)' : 'rgba(0,0,0,.014)';
      ctx.fillRect(0, y, w, Math.max(1, h / bands * .44));
    }

    /* Frame mode adds a rounded gate and perforations without becoming a UI. */
    if (settings.backdrop === 'frame') {
      const inset = unit * .034;
      roundedRect(ctx, inset, inset, w - inset * 2, h - inset * 2, unit * .035);
      ctx.strokeStyle = inkRgba(tint, .23);
      ctx.lineWidth = Math.max(2, unit * .006);
      ctx.stroke();
      roundedRect(ctx, inset + unit * .008, inset + unit * .008, w - (inset + unit * .008) * 2, h - (inset + unit * .008) * 2, unit * .028);
      ctx.strokeStyle = 'rgba(0,0,0,.48)';
      ctx.lineWidth = Math.max(1, unit * .0025);
      ctx.stroke();
      const sprocketW = unit * .036, sprocketH = unit * .019, gap = unit * .034;
      for (let x = inset + gap; x < w - inset - sprocketW; x += sprocketW + gap * .82) {
        for (const y of [unit * .005, h - unit * .005 - sprocketH]) {
          roundedRect(ctx, x, y, sprocketW, sprocketH, sprocketH * .35);
          ctx.fillStyle = 'rgba(0,0,0,.72)';
          ctx.fill();
          ctx.strokeStyle = inkRgba(tint, .16);
          ctx.lineWidth = Math.max(.7, unit * .0012);
          ctx.stroke();
        }
      }
      /* Gate density: the emulsion runs denser toward the perforation bands than in
         the middle of the gate, like an uncoated edge on aged film stock. */
      const gateDensity = ctx.createLinearGradient(0, 0, 0, h);
      gateDensity.addColorStop(0, 'rgba(0,0,0,.38)');
      gateDensity.addColorStop(.09, 'rgba(0,0,0,.10)');
      gateDensity.addColorStop(.2, 'rgba(0,0,0,0)');
      gateDensity.addColorStop(.8, 'rgba(0,0,0,0)');
      gateDensity.addColorStop(.91, 'rgba(0,0,0,.10)');
      gateDensity.addColorStop(1, 'rgba(0,0,0,.38)');
      ctx.fillStyle = gateDensity;
      ctx.fillRect(0, 0, w, h);
    }

    /* Static grain embedded in the cached plate; animated grain is layered per frame. */
    const grain = clamp(settings.grain / 100);
    const dots = Math.round(700 + grain * 1900);
    for (let i = 0; i < dots; i++) {
      const light = hash(i * 2.91 + 17) > .49;
      ctx.fillStyle = light
        ? `rgba(255,246,225,${(.018 + hash(i + 7) * .055 * grain).toFixed(4)})`
        : `rgba(0,0,0,${(.035 + hash(i + 9) * .105 * grain).toFixed(4)})`;
      const size = hash(i + 21) > .84 ? 2 : 1;
      ctx.fillRect(hash(i + 3) * w, hash(i + 13) * h, size, size);
    }

    /* Corners burn out faster than the centre, like an uneven projector lamp. */
    const vignette = ctx.createRadialGradient(w / 2, h / 2, unit * .22, w / 2, h / 2, Math.max(w, h) * .72);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(.58, 'rgba(0,0,0,.18)');
    vignette.addColorStop(1, 'rgba(0,0,0,.68)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    return canvas;
  }
  function backdrop(w, h, settings) {
    const key = `${w}x${h}|${settings.tint}|${settings.backdrop}|${settings.grain}|${settings.scratches}`;
    let canvas = backdropCache.get(key);
    if (!canvas) {
      canvas = makeBackdrop(w, h, settings);
      backdropCache.set(key, canvas);
      if (backdropCache.size > 7) backdropCache.delete(backdropCache.keys().next().value);
    }
    return canvas;
  }
  function paintAnimatedAnalog(ctx, w, h, time, settings, tint, includeWash) {
    const t = Number(time) || 0;
    const seedBase = A.frameSeed(t, settings.tint.length * 13.7).seedBase;
    const intensity = settings.grain / 100;
    const scratches = settings.scratches / 100;

    if (includeWash) {
      /* Edge heating and faint lamp breathing. */
      const breathe = .028 + .022 * (.5 + .5 * Math.sin(t * .72));
      ctx.fillStyle = `rgba(255,203,121,${breathe.toFixed(4)})`;
      ctx.fillRect(0, 0, w, h);
      const left = ctx.createLinearGradient(0, 0, w * .085, 0);
      left.addColorStop(0, 'rgba(255,183,92,.10)'); left.addColorStop(1, 'rgba(255,183,92,0)');
      ctx.fillStyle = left; ctx.fillRect(0, 0, w * .085, h);
      const right = ctx.createLinearGradient(w, 0, w * .915, 0);
      right.addColorStop(0, 'rgba(255,183,92,.08)'); right.addColorStop(1, 'rgba(255,183,92,0)');
      ctx.fillStyle = right; ctx.fillRect(w * .915, 0, w * .085, h);
    }

    A.paintFlicker(ctx, w, h, seedBase, settings.flicker / 100);
    A.paintScratches(ctx, w, h, seedBase, scratches);
    A.paintDust(ctx, w, h, seedBase, scratches, tint.ink);

    A.paintGrainTiles(ctx, w, h, seedBase, intensity, 'frame', STOCK[settings.stock]?.scale);
    A.paintGrain(ctx, w, h, seedBase, intensity * .6, tint.ink);
    if (settings.leak > 0) A.paintLightLeak(ctx, w, h, t, settings.leak / 100);
  }
  function paintBackdrop(ctx, w, h, time, settings, lines) {
    if (settings.backdrop === 'none') return;
    const t = Number(time) || 0;
    const tint = tintOf(settings);
    const gate = settings.gate / 100;
    const frame = Math.floor(t * 24);
    const weaveX = (hash(frame * .77 + 3) - .5) * gate * Math.min(w, h) * .013;
    const weaveY = (hash(frame * 1.31 + 5) - .5) * gate * Math.min(w, h) * .0095;
    ctx.save();
    ctx.translate(w / 2 + weaveX, h / 2 + weaveY);
    ctx.rotate((hash(frame * .39 + 7) - .5) * gate * .0024);
    ctx.scale(1.026 + gate * .006 * Math.sin(t * .6), 1.026 + gate * .006 * Math.cos(t * .5));
    ctx.drawImage(backdrop(w, h, settings), -w / 2, -h / 2, w, h);
    ctx.restore();
    /* Projector lamp hotspot: the centre of the gate burns brighter than the corners. */
    const lamp = ctx.createRadialGradient(w / 2, h * .48, 0, w / 2, h * .48, Math.max(w, h) * .62);
    lamp.addColorStop(0, 'rgba(255,214,150,.2)'); lamp.addColorStop(.55, 'rgba(255,190,120,.07)'); lamp.addColorStop(1, 'rgba(255,170,100,0)');
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = lamp; ctx.fillRect(0, 0, w, h); ctx.restore();
    paintAnimatedAnalog(ctx, w, h, t, settings, tint, true);
    /* Splice flash: a two-frame warm exposure hit at each cut. Gated by the flicker
       control so the look can stay clean when splice artifacts are unwanted. */
    const flicker = settings.flicker / 100;
    if (flicker > .05) {
      const active = U.activeLine(lines, t);
      const cut = Number(active?.line?.time);
      const dt = Number.isFinite(cut) ? t - cut : Infinity;
      if (dt >= 0 && dt < .11) {
        const flash = Math.pow(1 - dt / .11, 2.6) * .32 * (.35 + .65 * flicker);
        ctx.save();
        ctx.fillStyle = `rgba(255,244,222,${flash.toFixed(4)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }
  }

  /* ------------------------------------------------------------------- text */
  function paintWords(ctx, w, h, style, lines, time, settings) {
    const t = Number(time) || 0;
    const tint = activeTint(style, settings);
    const frame = Math.floor(t * 24);
    const gate = settings.gate / 100;
    const stack = U.lineStack(lines, t, .2, .24);
    const item = stack.find(entry => entry.role === 'cur') || stack[stack.length - 1];
    if (!item?.line) return;
    const line = item.line;
    let words = U.wordsFor(line, item.next);
    if (!words.length) return;
    words = words.map(word => ({ ...word, text: applyCasing(word.text, settings.casing) })).filter(word => word.text);
    if (!words.length) return;
    const lineIndex = Number(item.index) || 0;
    const flicker = settings.flicker / 100;
    const globalFlicker = .91 + (hash(frame * 1.7 + lineIndex * .31) - .5) * .18 * flicker;
    const dropout = hash(frame * 2.9 + lineIndex * 7.1) > .965 ? .52 : 1;
    const lineAlpha = clamp(item.alpha == null ? 1 : item.alpha) * globalFlicker * dropout;
    const lineStart = Number(line.time) || 0;
    const punch = U.smoother((t - lineStart) / .22);

    const subtitle = settings.hierarchy === 'subtitle';
    const safe = U.safeArea?.(w, h) || { left: w * .05, top: h * .05, width: w * .9, height: h * .9 };
    const base = Math.max(22, (Number(style?.fontSize) || Math.min(w, h) * .115) * (subtitle ? .72 : 1.08));
    const maxWidth = safe.width * .86;
    const maxHeight = safe.height * (subtitle ? .34 : .5);
    const set = (target, size) => setDisplayFont(target, size, style);
    const layout = U.fitWordRows(ctx, words, {
      setFont: set, size: base, minSize: 18, maxWidth, maxHeight,
      gapEm: .19, lineHeight: .96, maxLines: 3, headroom: 1.05
    });
    setDisplayFont(ctx, layout.size, style);
    const blockH = layout.rows.length * layout.lineH;
    const centerY = subtitle ? h * .78 : h * .475;
    const top = centerY - blockH / 2 + layout.lineH / 2;
    const weaveX = (hash(frame * .77 + lineIndex * 2.1) - .5) * gate * Math.min(w, h) * .011;
    const weaveY = (hash(frame * 1.31 + lineIndex * 3.7 + 5) - .5) * gate * Math.min(w, h) * .008;
    const rotation = (hash(frame * .39 + lineIndex + 7) - .5) * gate * .0042 + (1 - punch) * -.008;

    ctx.save();
    ctx.translate(w / 2 + weaveX, centerY + weaveY);
    ctx.rotate(rotation);
    ctx.scale(.965 + .035 * punch, .965 + .035 * punch);
    ctx.translate(-w / 2, -centerY);

    if (!subtitle) {
    /* Small intertitle kicker with flanking hairlines (title-card layout only). */
    const kickerSize = Math.max(8, Math.min(w, h) * .0165);
    const kicker = 'A KEFE PICTURE';
    setMonoFont(ctx, kickerSize, 700);
    const tracking = kickerSize * .42;
    const kickerW = ctx.measureText(kicker).width + tracking * (kicker.length - 1);
    const kickerY = h * .205;
    ctx.globalAlpha = lineAlpha * .66;
    ctx.fillStyle = inkRgba(tint, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    U.fillTrackedText(ctx, kicker, w / 2, kickerY, tracking);
    ctx.fillRect(w / 2 - kickerW / 2 - w * .035, kickerY - Math.max(.5, kickerSize * .06), w * .021, Math.max(.8, kickerSize * .12));
    ctx.fillRect(w / 2 + kickerW / 2 + w * .014, kickerY - Math.max(.5, kickerSize * .06), w * .021, Math.max(.8, kickerSize * .12));
    }
    /* Restore the display face for measurement and word painting. */
    setDisplayFont(ctx, layout.size, style);

    /* Words: warm emulsion type; upcoming words ghosted, sung words burn in. */
    layout.rows.forEach((row, rowIndex) => {
      let x = w / 2 - row.width / 2;
      row.words.forEach((word, wordIndex) => {
        const wordWidth = ctx.measureText(word.text).width;
        const progress = U.wordProgress(word, t, .12);
        const active = t >= word.time && t < word.endTime;
        const done = t >= word.endTime;
        const wordEnter = settings.reveal === 'line' ? punch : U.smoother((t - (word.time - .13)) / .19);
        const seed = lineIndex * 113.7 + rowIndex * 19.1 + wordIndex * 5.3;
        const jitterX = (hash(seed + frame * .19) - .5) * gate * layout.size * .024;
        const jitterY = (hash(seed + frame * .23 + 3) - .5) * gate * layout.size * .019;
        const exposure = active ? .22 + .78 * progress.sweep : (done ? 1 : 0);
        const alpha = lineAlpha * (.34 + .66 * wordEnter) * (done ? .91 : .98);
        const cx = x + wordWidth / 2 + jitterX, cy = top + rowIndex * layout.lineH + jitterY;

        if (alpha <= .006) { x += wordWidth + layout.gap; return; }
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((hash(seed + 9) - .5) * .006);
        ctx.translate(-cx, -cy);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        /* Soft uneven projection edge behind the letterforms. */
        if (exposure > .02) {
          ctx.shadowColor = glowRgba(tint, .34 + exposure * .46);
          ctx.shadowBlur = layout.size * (.11 + exposure * .16);
          ctx.globalAlpha = alpha * (.28 + exposure * .42);
          ctx.fillStyle = glowRgba(tint, 1);
          ctx.fillText(word.text, x + jitterX, cy);
          ctx.shadowColor = 'transparent';
          ctx.shadowBlur = 0;
        }

        /* Halation: bright type bleeds a thin red-orange ring into the emulsion around it. */
        if (exposure > .05) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.shadowColor = `rgba(255,70,35,${(.55 * exposure).toFixed(3)})`;
          ctx.shadowBlur = Math.max(3, Math.min(w, h) * .009);
          ctx.globalAlpha = alpha * .55 * exposure;
          ctx.fillStyle = 'rgba(255,90,50,1)';
          ctx.fillText(word.text, x + jitterX, cy);
          ctx.restore();
        }
        /* Warm shadow plate, then the emulsion face. */
        ctx.globalAlpha = alpha * .48;
        ctx.fillStyle = '#000000';
        ctx.fillText(word.text, x + jitterX + layout.size * .009, cy + layout.size * .008);

        const face = ctx.createLinearGradient(0, cy - layout.size * .48, 0, cy + layout.size * .48);
        face.addColorStop(0, mix(tint.ink, '#ffffff', .52));
        face.addColorStop(.34, tint.ink);
        face.addColorStop(1, mix(tint.ink, '#000000', .28));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = face;
        ctx.fillText(word.text, x + jitterX, cy);

        /* Exposure bloom on the word currently being sung. */
        if (active && progress.pulse > .08) {
          ctx.globalAlpha = alpha * progress.pulse * .38;
          ctx.fillStyle = '#fffbe8';
          ctx.fillText(word.text, x + jitterX, cy);
        }
        ctx.restore();
        x += wordWidth + layout.gap;
      });
    });

    if (!subtitle) {
      /* Closing title-card double rule with a small reel marker. */
      const ruleY = top + (layout.rows.length - 1) * layout.lineH + layout.lineH * .61;
      const blockW = Math.min(safe.width * .72, Math.max(1, ...layout.rows.map(row => row.width)) + layout.size * .2);
      const blockLeft = w / 2 - blockW / 2;
      ctx.globalAlpha = lineAlpha * .48;
      ctx.fillStyle = inkRgba(tint, 1);
      ctx.fillRect(blockLeft, ruleY, blockW, Math.max(1.2, h * .0024));
      ctx.fillRect(blockLeft, ruleY + h * .0067, blockW, Math.max(.6, h * .0011));
      setMonoFont(ctx, Math.max(7, layout.size * .095), 400);
      ctx.globalAlpha = lineAlpha * .48;
      ctx.textAlign = 'left';
      ctx.fillText('KEFE REEL', blockLeft, ruleY + h * .0175);
      ctx.textAlign = 'right';
      ctx.fillText(`INTERTITLE ${String(lineIndex + 1).padStart(2, '0')}`, blockLeft + blockW, ruleY + h * .0175);
    }

    ctx.restore();
    /* Grain through the letters themselves, so the type is printed on the same emulsion as the frame. */
    A.paintGrainTiles(ctx, w, h, A.frameSeed(t, 3.3).seedBase, settings.grain / 100, 'atop', STOCK[settings.stock]?.scale);
  }

  function filmgrain(ctx, w, h, style, lines, time, _artwork, layer) {
    if (!Array.isArray(lines) || !lines.length || !ctx) return;
    const settings = window.kefeFilmgrainSettings || DEFAULTS;
    const t = Number(time) || 0;
    if (!layer?.foregroundOnly) paintBackdrop(ctx, w, h, t, settings, lines);
    if (!layer?.backgroundOnly) paintWords(ctx, w, h, style, lines, t, settings);
  }
  /* The style layer keeps the opaque projection plate out of foreground glow/outline passes. */
  filmgrain.kefeSplitBackground = true;
  E.filmgrain = filmgrain;

  /* ------------------------------------------------------------------ UI */
  function mountControls() {
    const gallery = document.getElementById('lyricEffectOptions');
    if (!gallery || document.getElementById('kefeFilmgrainControls')) return;
    const host = document.createElement('div');
    host.className = 'kefe-filmgrain-controls';
    host.id = 'kefeFilmgrainControls';
    const title = document.createElement('div');
    title.className = 'kefe-filmgrain-controls-title';
    title.textContent = 'Film Grain look';
    host.appendChild(title);
    const addSelect = (key, label, options, wide = false) => {
      const wrap = document.createElement('label');
      wrap.className = 'kefe-filmgrain-control' + (wide ? ' kefe-filmgrain-control-wide' : '');
      const name = document.createElement('span'); name.textContent = label;
      const select = document.createElement('select'); select.className = 'kefe-select'; select.dataset.setting = key;
      select.setAttribute('aria-label', label);
      options.forEach(([value, text]) => { const option = document.createElement('option'); option.value = value; option.textContent = text; select.appendChild(option); });
      select.value = String(window.kefeFilmgrainSettings[key]);
      select.addEventListener('change', () => {
        window.kefeFilmgrainSettings[key] = select.value;
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(window.kefeFilmgrainSettings)); } catch (_) {}
        window.kefeLyrics?.redraw?.();
      });
      wrap.append(name, select); host.appendChild(wrap);
    };
    const addRange = (key, label, min, max, step, suffix) => {
      const wrap = document.createElement('label');
      wrap.className = 'kefe-filmgrain-control';
      const head = document.createElement('span');
      const name = document.createElement('b'); name.textContent = label;
      const output = document.createElement('output'); output.textContent = window.kefeFilmgrainSettings[key] + suffix;
      head.append(name, output);
      const input = document.createElement('input'); input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = window.kefeFilmgrainSettings[key];
      input.setAttribute('aria-label', label);
      input.addEventListener('input', () => {
        const value = Number(input.value);
        window.kefeFilmgrainSettings[key] = value; output.textContent = value + suffix;
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(window.kefeFilmgrainSettings)); } catch (_) {}
        window.kefeLyrics?.redraw?.();
      });
      wrap.append(head, input); host.appendChild(wrap);
    };
    addSelect('tint', 'Emulsion', [
      ['warm', 'Warm stock'], ['amber', 'Amber stock'], ['silver', 'Silver stock']
    ]);
    addSelect('casing', 'Letter case', [['upper', 'UPPERCASE'], ['original', 'Original'], ['lower', 'lowercase']]);
    addSelect('stock', 'Film stock', [['35mm', '35mm (fine)'], ['16mm', '16mm (coarse)'], ['8mm', '8mm (heavy)']]);
    addRange('flicker', 'Flicker', 0, 100, 1, '%');
    addRange('grain', 'Grain', 0, 100, 1, '%');
    addRange('scratches', 'Scratches / dust', 0, 100, 1, '%');
    addRange('gate', 'Gate weave', 0, 100, 1, '%');
    addSelect('backdrop', 'Backdrop', [['projection', 'Projection plate'], ['frame', '16mm frame'], ['none', 'None']], true);
    addSelect('reveal', 'Reveal', [['words', 'Word by word'], ['line', 'Whole line']], true);
    addSelect('hierarchy', 'Layout', [['title', 'Title card'], ['subtitle', 'Subtitle']], true);
    addRange('leak', 'Light leaks', 0, 100, 1, '%');
    (gallery.closest('.kefe-lyric-effect-carousel') || gallery).insertAdjacentElement('afterend', host);
    const sync = () => { host.hidden = document.querySelector('.kefe-lyric-effect-option.active')?.dataset.effect !== 'filmgrain'; };
    window.addEventListener('kefe-effect-change', sync); sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountControls, { once: true });
  else mountControls();
})();
