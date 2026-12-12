/* KEFE Chains — gritty neon lyric punches over procedural chain and barbed-wire art.
   The renderer is deterministic for offline export and intentionally uses no downloaded assets. */
(() => {
  'use strict';
  const U = window.kefeEffectUtils;
  const E = window.kefeEffects = window.kefeEffects || {};
  if (!U) { console.error('[chains] effects/core.js is required'); return; }

  const SETTINGS_KEY = 'kefe.chains.settings.v1';
  const DEFAULTS = {
    color: '#78ff2a',
    glow: 72,
    motion: 58,
    backdrop: 'chains',
    reveal: 'words',
    casing: 'original',
    texture: 52,
    zoom: 'phrase'
  };
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, Number(value) || 0));
  const validColor = value => /^#[0-9a-f]{6}$/i.test(String(value || ''));
  const normaliseSettings = value => {
    const next = { ...DEFAULTS, ...(value && typeof value === 'object' ? value : {}) };
    next.color = validColor(next.color) ? next.color.toLowerCase() : DEFAULTS.color;
    next.glow = clamp(next.glow, 0, 100);
    next.motion = clamp(next.motion, 0, 100);
    next.texture = clamp(next.texture, 0, 100);
    if (!['chains', 'wire', 'none'].includes(next.backdrop)) next.backdrop = DEFAULTS.backdrop;
    if (!['words', 'line'].includes(next.reveal)) next.reveal = DEFAULTS.reveal;
    if (!['original', 'upper', 'lower'].includes(next.casing)) next.casing = DEFAULTS.casing;
    if (!['phrase', 'off'].includes(next.zoom)) next.zoom = DEFAULTS.zoom;
    return next;
  };
  const readSettings = () => {
    try { return normaliseSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')); }
    catch (_) { return { ...DEFAULTS }; }
  };
  window.kefeChainsSettings = readSettings();

  function rgb(hex) {
    const value = validColor(hex) ? hex : DEFAULTS.color;
    return { r: parseInt(value.slice(1, 3), 16), g: parseInt(value.slice(3, 5), 16), b: parseInt(value.slice(5, 7), 16) };
  }
  function rgba(hex, alpha) {
    const c = rgb(hex);
    return `rgba(${c.r},${c.g},${c.b},${clamp(alpha).toFixed(4)})`;
  }
  function mix(hex, target, amount) {
    const a = rgb(hex), b = rgb(target), t = clamp(amount);
    const channel = (x, y) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
    return `#${channel(a.r, b.r)}${channel(a.g, b.g)}${channel(a.b, b.b)}`;
  }
  function hash(value) {
    const n = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
    return n - Math.floor(n);
  }
  function setFont(ctx, size, style) {
    const contract = window.KEFE_TYPE?.effects?.chains || {};
    const family = style?.kefeMotionFont || contract.family || 'Anton';
    ctx.font = `900 ${Math.max(12, Number(size) || 48)}px "${family}", "Arial Narrow", Impact, sans-serif`;
  }
  function activeColor(style, settings) {
    const custom = window.kefeStyle?.state?.(style?.effect || 'chains')?.textColor;
    return validColor(custom) ? custom.toLowerCase() : settings.color;
  }
  function applyCasing(text, casing) {
    if (casing === 'upper') return String(text || '').toUpperCase();
    if (casing === 'lower') return String(text || '').toLowerCase();
    return String(text || '');
  }

  /* ---------------------------------------------------------------- backdrop */
  const backdropCache = new Map();
  function drawLink(ctx, x, y, angle, size, color, alternate) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (alternate) ctx.scale(1, .72);
    const metal = ctx.createLinearGradient(0, -size * .34, 0, size * .34);
    metal.addColorStop(0, '#050607');
    metal.addColorStop(.24, '#697077');
    metal.addColorStop(.48, '#c1c7c9');
    metal.addColorStop(.62, '#3b4145');
    metal.addColorStop(1, '#08090a');
    ctx.lineWidth = Math.max(2, size * .145);
    ctx.strokeStyle = metal;
    ctx.shadowColor = 'rgba(0,0,0,.9)';
    ctx.shadowBlur = size * .22;
    ctx.shadowOffsetY = size * .08;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * .56, size * .31, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowColor = rgba(color, .24);
    ctx.shadowBlur = size * .18;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = Math.max(.7, size * .026);
    ctx.strokeStyle = 'rgba(235,242,240,.42)';
    ctx.beginPath();
    ctx.ellipse(0, 0, size * .51, size * .265, 0, Math.PI * 1.08, Math.PI * 1.72);
    ctx.stroke();
    ctx.restore();
  }
  function quadraticPoint(points, t) {
    const [a, b, c] = points, u = 1 - t;
    return {
      x: u * u * a[0] + 2 * u * t * b[0] + t * t * c[0],
      y: u * u * a[1] + 2 * u * t * b[1] + t * t * c[1],
      dx: 2 * u * (b[0] - a[0]) + 2 * t * (c[0] - b[0]),
      dy: 2 * u * (b[1] - a[1]) + 2 * t * (c[1] - b[1])
    };
  }
  function drawChainCurve(ctx, points, size, color) {
    const [a, , c] = points;
    const length = Math.hypot(c[0] - a[0], c[1] - a[1]) * 1.12;
    const count = Math.max(3, Math.round(length / (size * .82)));
    for (let i = 0; i < count; i++) {
      const p = quadraticPoint(points, (i + .5) / count);
      drawLink(ctx, p.x, p.y, Math.atan2(p.dy, p.dx), size, color, i % 2 === 1);
    }
  }
  function drawWire(ctx, points, color, width, seed) {
    const tick = Number.isFinite(Number(seed)) ? Math.floor(seed) : 0;
    const [a, , c] = points;
    const length = Math.hypot(c[0] - a[0], c[1] - a[1]) * 1.1;
    const steps = Math.max(24, Math.round(length / (width * 2.2)));
    const twist = width * 5.2; /* wavelength of the strand twist */
    const amp = width * 1.25;
    const strand = sign => {
      const path = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, p = quadraticPoint(points, t);
        const n = Math.hypot(p.dx, p.dy) || 1;
        const off = Math.sin(t * length / twist * Math.PI * 2) * amp * sign;
        path.push([p.x - p.dy / n * off, p.y + p.dx / n * off]);
      }
      return path;
    };
    const trace = path => { ctx.beginPath(); path.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke(); };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const s1 = strand(1), s2 = strand(-1);
    ctx.shadowColor = 'rgba(0,0,0,.85)';
    ctx.shadowBlur = width * 3;
    ctx.strokeStyle = '#050607';
    ctx.lineWidth = width * 2.3;
    trace(s1); trace(s2);
    ctx.shadowBlur = 0;
    ctx.lineWidth = width * 1.25;
    ctx.strokeStyle = '#6d7578'; trace(s1);
    ctx.strokeStyle = '#a9b0b2'; trace(s2);
    ctx.lineWidth = Math.max(.6, width * .32);
    ctx.strokeStyle = 'rgba(240,246,246,.55)'; trace(s1);
    /* Four-point barbs: a short twisted knot with two crossed spikes, evenly spaced. */
    const spacing = width * 17, barbs = Math.max(3, Math.round(length / spacing));
    for (let i = 1; i < barbs; i++) {
      const p = quadraticPoint(points, i / barbs);
      const ang = Math.atan2(p.dy, p.dx) + (hash(tick * .01 + i * 9.3) - .5) * .05;
      const len = width * 7.4;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.fillStyle = '#0a0c0d';
      ctx.beginPath(); ctx.ellipse(0, 0, width * 1.5, width * 1.9, 0, 0, Math.PI * 2); ctx.fill();
      for (const dir of [1, -1]) {
        const g = ctx.createLinearGradient(0, 0, dir * len * .9, dir * len);
        g.addColorStop(0, '#8e9698'); g.addColorStop(1, '#e3e8e8');
        ctx.fillStyle = g;
        for (const skew of [-1, 1]) {
          const tx = skew * len * .75, ty = dir * len;
          ctx.beginPath();
          ctx.moveTo(-width * .55 * skew, 0);
          ctx.lineTo(width * .55 * skew, dir * width * .3);
          ctx.lineTo(tx, ty);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.fillStyle = '#7f8789';
      ctx.beginPath(); ctx.ellipse(0, 0, width * 1.05, width * 1.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.shadowColor = rgba(color, .22);
    ctx.shadowBlur = width * 5;
    ctx.strokeStyle = rgba(color, .2);
    ctx.lineWidth = Math.max(.6, width * .3);
    trace(s2);
    ctx.restore();
  }
  function makeBackdrop(w, h, settings, color) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const unit = Math.min(w, h);
    ctx.fillStyle = '#040506';
    ctx.fillRect(0, 0, w, h);
    const ambient = ctx.createRadialGradient(w * .5, h * .46, 0, w * .5, h * .5, Math.max(w, h) * .7);
    ambient.addColorStop(0, '#181c1d');
    ambient.addColorStop(.42, '#0b0e0f');
    ambient.addColorStop(1, '#030405');
    ctx.fillStyle = ambient;
    ctx.fillRect(0, 0, w, h);

    /* Low smoke clouds keep the black from feeling flat without competing with the words. */
    for (let i = 0; i < 8; i++) {
      const x = hash(i + 4) * w, y = hash(i + 19) * h, r = unit * (.18 + hash(i + 31) * .3);
      const smoke = ctx.createRadialGradient(x, y, 0, x, y, r);
      smoke.addColorStop(0, `rgba(120,130,128,${.018 + hash(i + 2) * .025})`);
      smoke.addColorStop(1, 'rgba(80,90,88,0)');
      ctx.fillStyle = smoke;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    if (settings.backdrop !== 'none') {
      const link = unit * .094;
      if (settings.backdrop === 'chains') {
        drawChainCurve(ctx, [[-w * .12, h * .01], [w * .18, h * .2], [w * .54, h * .115]], link, color);
        drawChainCurve(ctx, [[w * .52, -h * .06], [w * .82, h * .13], [w * 1.12, h * .015]], link * .92, color);
        drawChainCurve(ctx, [[-w * .12, h * .99], [w * .18, h * .79], [w * .57, h * .91]], link * 1.08, color);
        drawChainCurve(ctx, [[w * .5, h * 1.07], [w * .82, h * .85], [w * 1.12, h * .97]], link, color);
        drawChainCurve(ctx, [[w * 1.04, h * .08], [w * .91, h * .42], [w * 1.06, h * .78]], link * .78, color);
      }
    }

    /* Fine deterministic grain; generated once per cached backdrop, not once per frame. */
    const grain = clamp(settings.texture / 100);
    const dots = Math.round(500 + grain * 1700);
    for (let i = 0; i < dots; i++) {
      const light = hash(i * 3 + 11) > .52;
      ctx.fillStyle = light ? `rgba(255,255,255,${.012 + hash(i + 7) * .045 * grain})` : `rgba(0,0,0,${.04 + hash(i + 9) * .12 * grain})`;
      const size = .5 + hash(i + 21) * 1.5;
      ctx.fillRect(hash(i + 3) * w, hash(i + 13) * h, size, size);
    }
    const vignette = ctx.createRadialGradient(w / 2, h / 2, unit * .2, w / 2, h / 2, Math.max(w, h) * .68);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(.72, 'rgba(0,0,0,.18)');
    vignette.addColorStop(1, 'rgba(0,0,0,.72)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    return canvas;
  }
  function backdrop(w, h, settings, color) {
    const key = `${w}x${h}|${settings.backdrop}|${settings.texture}|${color}`;
    let canvas = backdropCache.get(key);
    if (!canvas) {
      canvas = makeBackdrop(w, h, settings, color);
      backdropCache.set(key, canvas);
      if (backdropCache.size > 7) backdropCache.delete(backdropCache.keys().next().value);
    }
    return canvas;
  }
  const unitOf = (w, h) => Math.min(w, h);
  function paintBackdrop(ctx, w, h, time, settings, color, hit = 0, frame = null) {
    if (settings.backdrop === 'none') return;
    const motion = settings.motion / 100;
    ctx.save();
    const hitTick = Math.floor(time * 30);
    ctx.translate(w / 2 + Math.sin(time * .17) * w * .004 * motion + (hash(hitTick * 3.7) - .5) * w * .018 * hit * motion,
                  h / 2 + Math.cos(time * .13) * h * .004 * motion + (hash(hitTick * 5.9) - .5) * h * .018 * hit * motion);
    ctx.scale(1.035 + hit * .05 * motion, 1.035 + hit * .05 * motion);
    ctx.drawImage(backdrop(w, h, settings, color), -w / 2, -h / 2, w, h);
    const wire = Math.max(1.6, unitOf(w, h) * .0046);
    const tick = Math.floor(time * 18); /* film-gate flicker cadence, deterministic */
    ctx.translate(-w / 2, -h / 2); /* wire coordinates are canvas-space, the backdrop image is centred */
    drawWire(ctx, [[-w * .05, h * .17], [w * .26, h * .045], [w * .61, h * .19]], color, wire, tick);
    drawWire(ctx, [[w * .42, h * .86], [w * .72, h * .99], [w * 1.06, h * .81]], color, wire * .9, tick + 31);
    ctx.restore();

    /* Heavy smoke banks drifting across the dark. */
    for (let i = 0; i < 3; i++) {
      const sx = ((hash(i + 3) + time * (.008 + i * .004) * (.4 + motion)) % 1.4 - .2) * w;
      const sy = h * (.3 + hash(i + 8) * .5), sr = Math.min(w, h) * (.5 + hash(i + 12) * .35);
      const smoke = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      smoke.addColorStop(0, 'rgba(150,160,158,.075)'); smoke.addColorStop(1, 'rgba(150,160,158,0)');
      ctx.fillStyle = smoke; ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    }
    /* Wire strands frame the phrase top and bottom and snap tight on every hit. */
    if (frame && settings.backdrop !== 'none') {
      const span = Math.min(frame.safe.width, frame.width * 1.22 + frame.size * .6);
      const x0 = w / 2 - span / 2, x1 = w / 2 + span / 2;
      const gap = frame.size * .78;
      const sag = frame.size * (.16 * (1 - hit * .85));
      const jitter = (hash(Math.floor(time * 30) * 2.9) - .5) * frame.size * .05 * hit;
      const ww = Math.max(1.6, frame.unit * .0046);
      drawWire(ctx, [[x0, frame.cy - gap + jitter], [w / 2, frame.cy - gap - sag + jitter], [x1, frame.cy - gap + jitter]], color, ww, Math.floor(time * 18) + 7);
      drawWire(ctx, [[x0, frame.cy + gap - jitter], [w / 2, frame.cy + gap + sag - jitter], [x1, frame.cy + gap - jitter]], color, ww, Math.floor(time * 18) + 19);
      /* Sparks thrown off the wire on impact. */
      if (hit > .02) {
        const life = 1 - hit;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 22; i++) {
          const a = hash(frame.seed + i * 1.7) * Math.PI * 2, sp = .5 + hash(frame.seed + i * 3.1) * .9;
          const baseX = x0 + hash(frame.seed + i * 5.3) * (x1 - x0), baseY = frame.cy + (i % 2 ? gap : -gap);
          const d = frame.size * (.18 + life * 1.1) * sp;
          const px = baseX + Math.cos(a) * d, py = baseY + Math.sin(a) * d + life * life * frame.size * .35;
          ctx.strokeStyle = `rgba(255,${Math.round(210 - life * 110)},${Math.round(120 - life * 90)},${(hit * .95).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, frame.unit * .0035);
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - Math.cos(a) * frame.size * .09 * hit, py - Math.sin(a) * frame.size * .09 * hit); ctx.stroke();
        }
        ctx.restore();
      }
    }

    const haze = ctx.createRadialGradient(w * .5, h * .52, 0, w * .5, h * .52, Math.min(w, h) * .58);
    haze.addColorStop(0, rgba(color, .055 + settings.glow / 100 * .045));
    haze.addColorStop(.55, rgba(color, .018));
    haze.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    /* Floating embers/dust add the small signs of life seen in the reference. */
    const count = Math.round(24 + settings.texture * .38);
    for (let i = 0; i < count; i++) {
      const speed = 5 + hash(i + 81) * 16;
      const x = (hash(i + 5) * w + time * speed * (.2 + motion * .5)) % w;
      const y = (hash(i + 27) * h - time * speed * (.35 + motion * .65) + h * 2) % h;
      const flicker = .25 + .75 * Math.abs(Math.sin(time * (1.2 + hash(i + 41) * 2.8) + i));
      const radius = .45 + hash(i + 61) * 1.35;
      ctx.fillStyle = rgba(i % 5 === 0 ? mix(color, '#ffffff', .35) : color, (.08 + hash(i + 73) * .28) * flicker * motion);
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    }
  }

  /* ------------------------------------------------------------------- text */
  function paintWords(ctx, w, h, style, lines, time, settings, color) {
    const stack = U.lineStack(lines, time, .24, .2);
    const item = stack.find(entry => entry.role === 'cur') || stack[stack.length - 1];
    if (!item?.line) return;
    const line = item.line;
    let words = U.wordsFor(line, item.next);
    if (!words.length) return;
    words = words.map(word => ({ ...word, text: applyCasing(word.text, settings.casing) })).filter(word => word.text);
    if (!words.length) return;

    const safe = U.safeArea?.(w, h) || { left: w * .05, top: h * .05, width: w * .9, height: h * .9 };
    const base = Math.max(30, (Number(style?.fontSize) || Math.min(w, h) * .13) * 1.52);
    const maxWidth = safe.width * .84;
    const maxHeight = safe.height * .58;
    const set = (target, size) => setFont(target, size, style);
    const layout = U.fitWordRows(ctx, words, {
      setFont: set, size: base, minSize: 22, maxWidth, maxHeight,
      gapEm: .22, lineHeight: .98, maxLines: 4, headroom: 1.16
    });
    setFont(ctx, layout.size, style);
    const widest = Math.max(1, ...layout.rows.map(row => row.width));
    const widthFit = Math.min(1, maxWidth / widest);
    const blockH = layout.rows.length * layout.lineH;
    const centerY = h * .515;
    const top = centerY - blockH / 2 + layout.lineH / 2;
    const motion = settings.motion / 100;
    const glow = settings.glow / 100;
    const lineEnter = U.smoother((time - (Number(line.time) || 0)) / .26);
    const lineAlpha = clamp(item.alpha == null ? 1 : item.alpha);

    const zoomOn = settings.zoom === 'phrase';
    /* Smart Zoom: the phrase punches in ~12% and settles with a cubic ease-out-back
       overshoot, plus a seeded two-frame shake while the line is landing. */
    const c1 = 1.70158, c3 = c1 + 1;
    const backOut = p => { const q = clamp(p) - 1; return 1 + c3 * q * q * q + c1 * q * q; };
    const punch = zoomOn ? .12 * (1 - backOut(lineEnter)) : 0;
    const punchScale = 1 + punch;
    const sinceEnter = Math.max(0, time - (Number(line.time) || 0));
    const shakeAmp = zoomOn && motion > .05 ? Math.max(0, 1 - sinceEnter / .16) * layout.size * .028 * motion : 0;
    const shakeTick = Math.floor(time * 24);
    const shakeX = shakeAmp ? (hash(shakeTick * 7.3 + 11.1) - .5) * 2 * shakeAmp : 0;
    const shakeY = shakeAmp ? (hash(shakeTick * 5.1 + 47.7) - .5) * 2 * shakeAmp : 0;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.translate(w / 2 + shakeX, centerY + shakeY);
    ctx.scale(punchScale, punchScale);
    ctx.transform(1, 0, -.17, 1, 0, 0);
    ctx.scale(widthFit, 1);
    ctx.translate(-w / 2, -centerY);

    layout.rows.forEach((row, rowIndex) => {
      let x = w / 2 - row.width / 2;
      row.words.forEach((word, wordIndex) => {
        const wordWidth = ctx.measureText(word.text).width;
        const progress = U.wordProgress(word, time, .13);
        const active = time >= word.time && time < word.endTime;
        const entrance = settings.reveal === 'line'
          ? lineEnter
          : U.smoother((time - (word.time - .13)) / .2);
        let alpha = lineAlpha * (settings.reveal === 'line' ? lineEnter : .13 + .87 * entrance);
        if (settings.reveal === 'words' && time >= word.endTime) alpha *= .94;
        if (alpha <= .005) { x += wordWidth + layout.gap; return; }

        const pulse = active ? Math.sin(Math.PI * clamp(progress.raw)) : 0;
        const beat = Math.sin(time * 5.2 + wordIndex * .73 + rowIndex * .31);
        const scale = 1 + motion * (.115 * pulse + .018 * beat) - (entrance < .2 ? (1 - entrance) * .055 : 0);
        const lift = -motion * layout.size * (.025 * pulse + .006 * beat);
        const cx = x + wordWidth / 2, cy = top + rowIndex * layout.lineH;
        /* Per-word italic shear and rotation, seeded by word position: each word
           sits at its own angle, like hand-set gritty letterpress type. */
        const wSeed = (Number(line.time) || 0) * 3.1 + wordIndex * 13.7 + rowIndex * 7.9 + hash(wordIndex * 1.618) * 2.4;
        const wordShear = (hash(wSeed) - .5) * .075 * (.35 + motion * .65);
        const wordRot = (hash(wSeed + 91.7) - .5) * .055 * (.35 + motion * .65);
        /* Idle neon buzz: 24fps-seeded brightness wobble with occasional dropouts. */
        const buzzTick = Math.floor(time * 24);
        const buzz = hash(buzzTick * 7.3 + wordIndex * 1.71 + rowIndex * 3.7 + (Number(line.time) || 0));
        const dropout = buzz > .94 ? .45 : 1;
        const buzzAmp = (.86 + buzz * .14) * dropout;
        ctx.save();
        ctx.translate(cx, cy + lift);
        ctx.transform(1, 0, wordShear, 1, 0, 0);
        ctx.rotate(wordRot);
        ctx.scale(scale, scale);
        ctx.translate(-cx, -cy);
        ctx.globalAlpha = alpha * buzzAmp;

        /* Persistent faint chromatic fringe on every word; the active word beats harder. */
        const splitBase = layout.size * (.0035 + .004 * motion);
        const splitBeat = active && motion > .08 ? layout.size * .012 * motion * (1 + pulse) : 0;
        const split = splitBase + splitBeat;
        const fringeAlpha = alpha * (.055 + .05 * motion + (active ? (.12 + pulse * .22) * motion : 0));
        if (fringeAlpha > .004) {
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = fringeAlpha * buzzAmp;
          ctx.fillStyle = '#ff2d95';
          ctx.fillText(word.text, x - split, cy);
          ctx.fillStyle = '#22e6ff';
          ctx.fillText(word.text, x + split, cy);
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = alpha * buzzAmp;
        }

        if (glow > .01) {
          ctx.save();
          ctx.shadowColor = rgba(color, .95);
          ctx.shadowBlur = layout.size * (.12 + glow * .34);
          ctx.globalAlpha = alpha * (.34 + glow * .34) * buzzAmp;
          ctx.fillStyle = color;
          ctx.fillText(word.text, x, cy);
          ctx.restore();
        }

        const fill = ctx.createLinearGradient(0, cy - layout.size * .46, 0, cy + layout.size * .46);
        fill.addColorStop(0, mix(color, '#ffffff', .58));
        fill.addColorStop(.2, mix(color, '#ffffff', .12));
        fill.addColorStop(.62, color);
        fill.addColorStop(1, mix(color, '#000000', .24));
        ctx.fillStyle = fill;
        ctx.fillText(word.text, x, cy);
        ctx.lineWidth = Math.max(.8, layout.size * .007);
        ctx.strokeStyle = `rgba(255,255,255,${(.12 + pulse * .16) * buzzAmp})`;
        ctx.strokeText(word.text, x, cy);

        if (active && motion > .32) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x - layout.size * .04, cy - layout.size * .08, wordWidth + layout.size * .08, layout.size * .055);
          ctx.clip();
          ctx.globalAlpha = alpha * .34 * motion * buzzAmp;
          ctx.fillStyle = '#ffffff';
          ctx.fillText(word.text, x + Math.sin(time * 83 + wordIndex * 2.1) * layout.size * .012, cy);
          ctx.restore();
        }
        ctx.restore();
        x += wordWidth + layout.gap;
      });
    });
    ctx.restore();
  }

  /* ------------------------------------------------------------ word slam */
  /* Phrase chunks: one to two words, tiny words ride with the next so every slam carries weight. */
  function chunksFor(words) {
    const out = [];
    for (let i = 0; i < words.length; i++) {
      const chunk = [words[i]];
      const small = words[i].text.replace(/[^\p{L}\p{N}]/gu, '').length <= 3;
      if ((small || words[i].text.length <= 4) && words[i + 1]) { chunk.push(words[i + 1]); i++; }
      out.push({ words: chunk, time: chunk[0].time, endTime: chunk[chunk.length - 1].endTime, text: chunk.map(word => word.text).join(' ') });
    }
    return out;
  }
  function slamState(lines, time, settings) {
    const stack = U.lineStack(lines, time, .24, .2);
    const item = stack.find(entry => entry.role === 'cur') || stack[stack.length - 1];
    if (!item?.line) return null;
    const words = U.wordsFor(item.line, item.next)
      .map(word => ({ ...word, text: applyCasing(word.text, settings.casing) })).filter(word => word.text);
    if (!words.length) return null;
    const chunks = chunksFor(words);
    let index = 0;
    for (let i = 0; i < chunks.length; i++) if (time >= chunks[i].time - .02) index = i;
    const chunk = chunks[index];
    const since = Math.max(0, time - chunk.time);
    const hit = Math.max(0, 1 - since / .32);
    return { item, chunk, chunks, index, since, hit: hit * hit, alpha: clamp(item.alpha == null ? 1 : item.alpha) };
  }
  const easeOutExpo = p => p >= 1 ? 1 : 1 - Math.pow(2, -10 * p);
  function slamLayout(ctx, w, h, style, settings, state) {
    const safe = U.safeArea?.(w, h) || { left: w * .05, top: h * .05, width: w * .9, height: h * .9 };
    const unit = Math.min(w, h);
    const base = clamp((Number(style?.fontSize) || unit * .13) * 2.1, unit * .12, unit * .42);
    const maxW = safe.width * .84;
    let size = base;
    ctx.save();
    setFont(ctx, size, style);
    let width = ctx.measureText(state.chunk.text).width;
    while (width > maxW && size > 18) { size *= .94; setFont(ctx, size, style); width = ctx.measureText(state.chunk.text).width; }
    ctx.restore();
    return { safe, unit, size, width, cy: safe.top + safe.height * .5 };
  }
  /* Smart Zoom: key words (long words, the last phrase of a line) hit hard; filler hits lighter. */
  function emphasis(state) {
    const key = state.index === state.chunks.length - 1 || state.chunk.words.some(word => word.text.replace(/[^\p{L}\p{N}]/gu, '').length >= 5);
    return key ? 1 : .55;
  }
  function paintSlam(ctx, w, h, style, time, settings, color, state) {
    const { chunk, since, hit, alpha } = state;
    const lay = slamLayout(ctx, w, h, style, settings, state);
    const { safe, unit } = lay;
    let size = lay.size, width = lay.width;
    const motion = settings.motion / 100;
    const glow = settings.glow / 100;
    setFont(ctx, size, style);
    const cy = lay.cy;
    const dur = Math.max(.2, chunk.endTime - chunk.time);
    const zoomOn = settings.zoom === 'phrase';
    const p = clamp(since / .17);
    const slam = zoomOn ? (1 - easeOutExpo(p)) * (.9 * (.4 + motion * .6)) * emphasis(state) : 0;
    const hold = zoomOn ? .06 * clamp(since / dur) : 0; /* slow push between hits */
    const scale = 1 + slam + hold;
    const tick = Math.floor(time * 30);
    const amp = size * .045 * hit * motion;
    const sx = (hash(tick * 7.3 + chunk.time) - .5) * 2 * amp, sy = (hash(tick * 5.1 + chunk.time * 2) - .5) * 2 * amp;
    const tilt = (hash(chunk.time * 9.1) - .5) * .09 * (.4 + motion * .6);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setFont(ctx, size, style);
    ctx.translate(w / 2 + sx, cy + sy);
    ctx.rotate(tilt);
    ctx.transform(1, 0, -.17, 1, 0, 0);
    ctx.scale(scale, scale);
    const fringe = size * (.012 + .05 * hit * motion);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = alpha * (.25 + .55 * hit);
    ctx.fillStyle = '#ff2d95'; ctx.fillText(chunk.text, -fringe, 0);
    ctx.fillStyle = '#22e6ff'; ctx.fillText(chunk.text, fringe, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    if (glow > .01) {
      ctx.save();
      ctx.shadowColor = rgba(color, .95);
      ctx.shadowBlur = size * (.14 + glow * .4 + hit * .25);
      ctx.fillStyle = rgba(color, .6 + .3 * hit);
      ctx.fillText(chunk.text, 0, 0);
      ctx.restore();
    }
    const fill = ctx.createLinearGradient(0, -size * .46, 0, size * .46);
    fill.addColorStop(0, mix(color, '#ffffff', .62));
    fill.addColorStop(.25, mix(color, '#ffffff', .16));
    fill.addColorStop(.65, color);
    fill.addColorStop(1, mix(color, '#000000', .3));
    ctx.fillStyle = fill;
    ctx.fillText(chunk.text, 0, 0);
    ctx.lineWidth = Math.max(1, size * .012);
    ctx.strokeStyle = `rgba(255,255,255,${(.2 + hit * .5).toFixed(3)})`;
    ctx.strokeText(chunk.text, 0, 0);
    ctx.restore();
    if (hit > .02 && motion > .05) {
      ctx.save();
      ctx.fillStyle = `rgba(255,255,255,${(hit * hit * .22 * motion).toFixed(4)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  function chains(ctx, w, h, style, lines, time, _artwork, layer) {
    if (!Array.isArray(lines) || !lines.length || !ctx) return;
    const settings = window.kefeChainsSettings || DEFAULTS;
    const color = activeColor(style, settings);
    const t = Number(time) || 0;
    const slam = settings.reveal === 'words' ? slamState(lines, t, settings) : null;
    let frame = null;
    if (slam && !layer?.foregroundOnly) { frame = slamLayout(ctx, w, h, style, settings, slam); frame.seed = slam.chunk.time * 13.7; }
    if (!layer?.foregroundOnly) paintBackdrop(ctx, w, h, t, settings, color, slam ? slam.hit : 0, frame);
    if (!layer?.backgroundOnly && slam) { paintSlam(ctx, w, h, style, t, settings, color, slam); return; }
    if (!layer?.backgroundOnly) {
      paintWords(ctx, w, h, style, lines, t, settings, color);
      /* Optional entry flash: a two-frame white hit as the phrase lands. */
      if (settings.zoom === 'phrase' && settings.motion > 5) {
        const line = U.activeLine(lines, t)?.line;
        const lineStart = Number(line?.time) || 0;
        const dt = t - lineStart;
        if (dt >= 0 && dt < .15) {
          const flash = Math.pow(1 - dt / .15, 2.2) * .3 * (settings.motion / 100);
          ctx.save();
          ctx.fillStyle = `rgba(255,255,255,${flash.toFixed(4)})`;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      }
    }
  }
  /* The style layer can keep the opaque artwork behind its outline/glow/placement pass. */
  chains.kefeSplitBackground = true;
  E.chains = chains;

  /* ------------------------------------------------------------------ UI */
  function mountControls() {
    const gallery = document.getElementById('lyricEffectOptions');
    if (!gallery || document.getElementById('kefeChainsControls')) return;
    const host = document.createElement('div');
    host.className = 'kefe-chains-controls';
    host.id = 'kefeChainsControls';
    const title = document.createElement('div');
    title.className = 'kefe-chains-controls-title';
    title.textContent = 'Chains look';
    host.appendChild(title);
    const addSelect = (key, label, options, wide = false) => {
      const wrap = document.createElement('label');
      wrap.className = 'kefe-chains-control' + (wide ? ' kefe-chains-control-wide' : '');
      const name = document.createElement('span'); name.textContent = label;
      const select = document.createElement('select'); select.className = 'kefe-select'; select.dataset.setting = key;
      select.setAttribute('aria-label', label);
      options.forEach(([value, text]) => { const option = document.createElement('option'); option.value = value; option.textContent = text; select.appendChild(option); });
      select.value = String(window.kefeChainsSettings[key]);
      select.addEventListener('change', () => {
        window.kefeChainsSettings[key] = select.value;
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(window.kefeChainsSettings)); } catch (_) {}
        window.kefeLyrics?.redraw?.();
      });
      wrap.append(name, select); host.appendChild(wrap);
    };
    const addRange = (key, label, min, max, step, suffix) => {
      const wrap = document.createElement('label');
      wrap.className = 'kefe-chains-control';
      const head = document.createElement('span');
      const name = document.createElement('b'); name.textContent = label;
      const output = document.createElement('output'); output.textContent = window.kefeChainsSettings[key] + suffix;
      head.append(name, output);
      const input = document.createElement('input'); input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = window.kefeChainsSettings[key];
      input.setAttribute('aria-label', label);
      input.addEventListener('input', () => {
        const value = Number(input.value);
        window.kefeChainsSettings[key] = value; output.textContent = value + suffix;
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(window.kefeChainsSettings)); } catch (_) {}
        window.kefeLyrics?.redraw?.();
      });
      wrap.append(head, input); host.appendChild(wrap);
    };
    addSelect('color', 'Neon colour', [
      ['#78ff2a', 'Toxic green'], ['#ff6a00', 'Hot orange'], ['#32a7ff', 'Ice blue'],
      ['#ff2d55', 'Blood red'], ['#c77dff', 'Ultraviolet'], ['#f4f4f4', 'White']
    ]);
    addSelect('casing', 'Letter case', [['original', 'Original'], ['upper', 'UPPERCASE'], ['lower', 'lowercase']]);
    addRange('glow', 'Glow', 0, 100, 1, '%');
    addRange('motion', 'Punch / motion', 0, 100, 1, '%');
    addRange('texture', 'Grain / embers', 0, 100, 1, '%');
    addSelect('backdrop', 'Backdrop', [['chains', 'Chains + wire'], ['wire', 'Wire only'], ['none', 'None']], true);
    addSelect('reveal', 'Reveal', [['words', 'Word by word'], ['line', 'Whole line']], true);
    addSelect('zoom', 'Camera zoom', [['phrase', 'Phrase punch'], ['off', 'Off']], true);
    (gallery.closest('.kefe-lyric-effect-carousel') || gallery).insertAdjacentElement('afterend', host);
    const sync = () => { host.hidden = document.querySelector('.kefe-lyric-effect-option.active')?.dataset.effect !== 'chains'; };
    window.addEventListener('kefe-effect-change', sync); sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountControls, { once: true });
  else mountControls();
})();
