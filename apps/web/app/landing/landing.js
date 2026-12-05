/* KEFE — landing page interactions.

   One dependency-free module behind the DesignKit-inspired landing page:
   - WebGL liquid-chrome hero backdrop (falls back to a static gradient when WebGL
     is unavailable, so the page never loses its atmosphere);
   - hero typed prompt that writes the studio input, with a soft caret;
   - quick studio: live lyric canvas on Apple + Dots, deterministic poster frame
     for reduced motion;
   - visualiser tabs that stream the three reference animations (lossless
     animated WebP, decoded only while their tab is on screen);
   - scroll reveals, sticky-header state and a pause control.

   Everything is progressive: without JavaScript the page still renders, the
   posters stand in for the animations and the editor links work. */
(() => {
  'use strict';

  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || root.dataset.motion === 'paused';
  const on = (el, type, fn, opts) => el && el.addEventListener(type, fn, opts);
  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => [...scope.querySelectorAll(sel)];
  const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ── Motion switch ─────────────────────────────────────────────────────────── */

  const motionButton = $('[data-motion-pause]');
  if (motionButton) {
    const sync = () => {
      const paused = root.dataset.motion === 'paused';
      motionButton.setAttribute('aria-pressed', String(paused));
      motionButton.dataset.state = paused ? 'paused' : 'playing';
      $('[data-motion-label]', motionButton).textContent = paused ? 'Motion paused' : 'Pause motion';
    };
    sync();
    on(motionButton, 'click', () => {
      if (root.dataset.motion === 'paused') delete root.dataset.motion; else root.dataset.motion = 'paused';
      sync();
      window.dispatchEvent(new CustomEvent('kefe-motion-change'));
    });
    on(reduced, 'change', sync);
  }

  /* ── WebGL liquid-chrome backdrop ──────────────────────────────────────────── */
  /* A thin film of chromed liquid: four slow noise currents bend a vertical light
     sweep into the same oil-on-water bands as the studio. Vertically mirrored so
     the sweep has one clean horizon line behind the headline. */

  function mountChrome(canvas) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const vs = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
    const fs = `
      precision highp float;
      uniform vec2 R; uniform float T; uniform float MIRROR; uniform vec3 A; uniform vec3 B;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      float fbm(vec2 p){
        float v=0., a=.5;
        for(int i=0;i<3;i++){ v+=a*noise(p); p*=2.07; a*=.5; }
        return v;
      }
      /* Distant city-light palette: cobalt, ice, a single ember strand. */
      vec3 tint(float i){
        if(i<1.0) return vec3(.10,.34,1.0);
        if(i<2.0) return vec3(.26,.62,1.0);
        if(i<3.0) return vec3(.72,.90,1.0);
        if(i<4.0) return vec3(1.0,.42,.16);
        return vec3(.22,.30,.9);
      }
      void main(){
        vec2 uv=gl_FragCoord.xy/R;
        vec2 p=(uv-.5)*vec2(R.x/R.y,1.);
        p.y=abs(p.y*MIRROR);
        float t=T*.06;
        /* A single noise current bends the whole array of strands, so they read as
           one liquid sheet rather than straight lines. */
        float drag=fbm(vec2(p.x*1.35+t*.22,p.y*1.1-t*.1))-.5;
        float drag2=fbm(vec2(p.x*.7-t*.12,p.y*2.4+t*.16))-.5;
        vec3 col=vec3(.011,.013,.024);
        float glow=0.;
        for(int i=0;i<5;i++){
          float fi=float(i);
          float yc=.17+(fi-.0)*.105+sin(p.x*(1.5+fi*.42)+t*(.5+fi*.11)+fi*2.1)*.035;
          yc+=drag*(.17+fi*.02)+drag2*.05;
          float d=abs(p.y-yc);
          float w=.0105+fi*.0018;
          float core=exp(-d*d/(w*w));
          float halo=exp(-d*d/(w*w*23.));
          vec3 c=tint(fi);
          col+=c*core*.72;
          col+=c*halo*.2;
          glow+=core*(.55-fi*.05);
        }
        /* White-hot centre line where strands bunch, plus a low ambient wash. */
        col+=vec3(.85,.92,1.0)*pow(min(glow,1.2),3.2)*.22;
        col+=vec3(.04,.10,.34)*smoothstep(.15,-.5,-p.y)*.3;
        col+=vec3(.10,.10,.16)*smoothstep(.55,.05,length(p))*.0;
        /* Vignette concentrating the light behind the headline. */
        float vignette=smoothstep(1.35,.18,length(p*vec2(.55,.82)));
        col*=vignette;
        col=mix(vec3(.008,.009,.014),col,.96);
        gl_FragColor=vec4(col,1.);
      }`;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.warn('[KEFE landing] shader', gl.getShaderInfoLog(sh)); return null; }
      return sh;
    };
    const v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    const program = gl.createProgram();
    gl.attachShader(program, v); gl.attachShader(program, f); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = {
      a: gl.getAttribLocation(program, 'a'), R: gl.getUniformLocation(program, 'R'),
      T: gl.getUniformLocation(program, 'T'), MIRROR: gl.getUniformLocation(program, 'MIRROR'),
      A: gl.getUniformLocation(program, 'A'), B: gl.getUniformLocation(program, 'B')
    };
    gl.enableVertexAttribArray(loc.a);
    gl.vertexAttribPointer(loc.a, 2, gl.FLOAT, false, 0, 0);
    /* Two chromes: the live hero sheet (mirrored) and the closing panel (bare). */
    const mirror = canvas.dataset.chrome === 'closing' ? 1 : 2;
    gl.uniform1f(loc.MIRROR, mirror);
    gl.uniform3f(loc.A, .18, .42, 1);
    gl.uniform3f(loc.B, 1, .62, .32);
    let width = 0, height = 0, raf = 0, last = 0, t = 0, visible = true, contextLost = false;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); contextLost = true; cancelAnimationFrame(raf); canvas.dataset.fallback = 'true'; });
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, canvas.dataset.chrome === 'closing' ? 1.25 : 1.5);
      const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
      if (w === width && h === height) return true;
      width = canvas.width = w; height = canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(loc.R, w, h);
      return true;
    };
    const paint = (now, dt) => {
      t += dt;
      gl.uniform1f(loc.T, t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const step = now => {
      if (!visible || contextLost) { raf = 0; return; }
      const dt = last ? Math.min(.05, (now - last) / 1000) : .016;
      last = now;
      if (resize()) paint(now, dt);
      raf = requestAnimationFrame(step);
    };
    const start = () => { if (!raf && !contextLost && visible) { last = 0; raf = requestAnimationFrame(step); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };
    if (still()) { resize(); paint(0, 0); } else { resize(); start(); }
    on(reduced, 'change', () => { if (still()) { stop(); resize(); paint(0, 0); } else start(); });
    on(window, 'kefe-motion-change', () => { if (still()) { stop(); resize(); paint(0, 0); } else start(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) start(); else stop(); }, { rootMargin: '120px' }).observe(canvas);
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
    return { canvas, start, stop };
  }

  const chromeSheets = $$('canvas[data-chrome]');
  const chromeReady = chromeSheets.some(canvas => mountChrome(canvas));
  if (!chromeReady) root.dataset.chromeFallback = 'true';

  /* ── Lyric treatment deck ─────────────────────────────────────────────────── */
  /* Two cards, one in front. A swipe pushes the front card back and brings the
     other forward; arrows and dots do the same thing for anyone not swiping.
     Each card runs the editor's own Apple / Dots renderer on its own canvas, so
     the preview cannot drift from the product. */

  const deck = (() => {
    const root = $('[data-deck]');
    if (!root) return null;
    const stage = $('[data-deck-stage]', root);
    const cards = $$('[data-deck-card]', root);
    if (!stage || !cards.length) return null;
    const prev = $('[data-deck-prev]', root);
    const next = $('[data-deck-next]', root);
    const pager = $('[data-deck-pager]', root);
    const names = cards.map(card => $('.lp-deck__title', card)?.textContent?.trim() || card.dataset.deckCard);
    let current = 0;
    let visible = false;

    /* The demo lyric. One line at a time is how both renderers work, so the loop
       reads like a real focused-line treatment. */
    const LYRICS = ['Hold the light', 'Write it in the dark', 'Say it like a spark'];
    const LINE = 3.4;
    const lines = LYRICS.map((text, i) => ({
      time: i * LINE,
      endTime: i * LINE + LYRICS.length * LINE - 0.08,
      text
    }));
    const loopLength = LYRICS.length * LINE;

    const painters = cards.map(card => {
      const canvas = $('[data-deck-canvas]', card);
      const ctx = canvas?.getContext('2d');
      if (!ctx) return null;
      const effect = canvas.dataset.effect || 'apple';
      let raf = 0, last = 0, time = 0;
      const fallback = (at, w, h) => {
        const line = lines.find(item => at >= item.time && at < item.endTime) || lines[0];
        if (!line) return;
        ctx.save();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fafafa';
        ctx.font = `600 ${Math.max(18, Math.min(40, w * .07))}px "Inter Tight", Inter, system-ui, sans-serif`;
        ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 16;
        ctx.fillText(line.text, w / 2, h / 2, w * .86);
        ctx.restore();
      };
      const paint = at => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        /* Effects draw in CSS pixels; scale the backing store so the box is the layout. */
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, rect.width, rect.height);
        const bg = ctx.createLinearGradient(0, 0, rect.width, rect.height);
        if (effect === 'dotmatrix') {
          bg.addColorStop(0, '#141019'); bg.addColorStop(.55, '#0d0b12'); bg.addColorStop(1, '#08070b');
        } else {
          bg.addColorStop(0, '#1b2637'); bg.addColorStop(.55, '#121a26'); bg.addColorStop(1, '#080c12');
        }
        ctx.fillStyle = bg; ctx.fillRect(0, 0, rect.width, rect.height);
        const haze = ctx.createRadialGradient(rect.width * .68, rect.height * .2, 0, rect.width * .68, rect.height * .2, rect.width * .78);
        haze.addColorStop(0, effect === 'dotmatrix' ? 'rgba(255,120,90,.14)' : 'rgba(120,160,255,.18)');
        haze.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = haze; ctx.fillRect(0, 0, rect.width, rect.height);
        const at2 = at % loopLength;
        const render = window.kefeEffects?.[effect];
        if (typeof render === 'function') {
          const style = effect === 'dotmatrix'
            ? { effect, fontSize: Math.min(58, rect.width * .085) }
            : { effect, fontSize: Math.min(66, rect.width * .082) };
          try { render(ctx, rect.width, rect.height, style, lines, at2); return; } catch (error) { console.warn('[KEFE landing deck]', error); }
        }
        fallback(at2, rect.width, rect.height);
      };
      const step = now => {
        if (!visible || still()) { raf = 0; return; }
        const dt = last ? Math.min(.05, (now - last) / 1000) : 0;
        last = now; time += dt;
        paint(time);
        raf = requestAnimationFrame(step);
      };
      const start = () => { if (!raf && visible && !still()) { last = 0; raf = requestAnimationFrame(step); } };
      const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };
      const freeze = () => { stop(); paint(Math.min(1.6, loopLength - .01)); };
      if ('ResizeObserver' in window) new ResizeObserver(() => paint(still() ? 1.6 : time)).observe(canvas.parentElement);
      on(reduced, 'change', () => { if (still()) freeze(); else start(); });
      on(window, 'kefe-motion-change', () => { if (still()) freeze(); else start(); });
      document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
      on(window, 'pagehide', stop, { once: true });
      return { paint, start, stop, freeze, card };
    }).filter(Boolean);

    const paintDeck = () => {
      cards.forEach((card, i) => {
        /* Depth counts forward from the front card, wrapping: front 0, next 1. */
        const depth = (i - current + cards.length) % cards.length;
        card.dataset.depth = String(depth);
        card.dataset.front = String(depth === 0);
        card.style.setProperty('--deck-depth', String(depth));
        card.setAttribute('aria-hidden', String(depth !== 0));
        /* Keyboard and screen readers only reach the front card. */
        card.inert = depth !== 0;
      });
      $$('[data-deck-dot]', pager).forEach((dot, i) => dot.setAttribute('aria-current', String(i === current)));
      document.dispatchEvent(new CustomEvent('kefe-deck-select', { detail: { id: cards[current].dataset.deckCard, name: names[current] } }));
    };

    if (pager) {
      cards.forEach((card, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'lp-pager-dot';
        dot.dataset.deckDot = String(i);
        dot.setAttribute('aria-label', `Show ${names[i]}`);
        dot.addEventListener('click', () => go(i));
        pager.appendChild(dot);
      });
      pager.removeAttribute('aria-hidden');
      pager.setAttribute('role', 'group');
      pager.setAttribute('aria-label', 'Choose a lyric treatment');
    }

    let locked = false;
    function go(index) {
      if (locked) return;
      const target = (index + cards.length) % cards.length;
      current = target;
      paintDeck();
      locked = true;
      window.setTimeout(() => { locked = false; }, still() ? 0 : 620);
    }

    /* ── Drag / swipe ── */
    /* The deck follows the finger a little, then commits at a quarter of the card
       width. Vertical intent always stays with the page. */
    let dragging = false, decided = false, startX = 0, startY = 0, deltaX = 0, pid = null;
    const width = () => stage.getBoundingClientRect().width || 1;
    const begin = event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      dragging = true; decided = false; deltaX = 0;
      startX = event.clientX; startY = event.clientY; pid = event.pointerId;
      root.dataset.dragging = 'true';
    };
    const move = event => {
      if (!dragging || event.pointerId !== pid) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (!decided) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.15) { dragging = false; root.dataset.dragging = 'false'; return; }
        decided = true;
        stage.setPointerCapture?.(event.pointerId);
      }
      event.preventDefault();
      deltaX = dx;
      root.style.setProperty('--deck-pull', String(clamp(dx / width(), -.5, .5).toFixed(3)));
    };
    const end = () => {
      if (!dragging) { root.dataset.dragging = 'false'; return; }
      dragging = false;
      root.dataset.dragging = 'false';
      root.style.removeProperty('--deck-pull');
      const ratio = deltaX / width();
      if (decided && ratio <= -.18) go(current + 1);
      else if (decided && ratio >= .18) go(current - 1);
      deltaX = 0; decided = false;
    };
    on(stage, 'pointerdown', begin);
    on(stage, 'pointermove', move, { passive: false });
    on(stage, 'pointerup', end);
    on(stage, 'pointercancel', end);
    on(stage, 'lostpointercapture', end);
    on(stage, 'dragstart', event => event.preventDefault());
    on(prev, 'click', () => go(current - 1));
    on(next, 'click', () => go(current + 1));
    on(stage, 'keydown', event => {
      const stepMap = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 };
      const step = stepMap[event.key];
      if (step) { event.preventDefault(); go(current + step); }
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        painters.forEach(item => (visible ? item.start() : item.stop()));
      }, { rootMargin: '180px' }).observe(root);
    } else {
      visible = true;
    }
    on(window, 'resize', () => painters.forEach(item => item.paint(still() ? 1.6 : 0)));
    paintDeck();
    painters.forEach(item => item.paint(still() ? 1.6 : 0));
    return { go, get index() { return current; } };
  })();

  /* ── Hero starters ─────────────────────────────────────────────────────────── */
  /* No prompt box: each starter moves the page to the thing it names — the lyric
     deck for a treatment, the gallery for a visualiser — and selects it there. */

  $$('[data-hero-chip]').forEach(chip => on(chip, 'click', () => {
    const choice = chip.dataset.heroChip;
    if (choice === 'kaleido-tunnel') {
      $('#visualisers')?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
      /* The ring listens for this and brings the named card to the front; if the
         ring has not mounted yet, the click is simply a scroll. */
      document.dispatchEvent(new CustomEvent('kefe-ring-select', { detail: { id: choice } }));
      const card = $('[data-ring-card][data-visualiser-panel="kaleido-tunnel"]');
      if (card) card.click();
      return;
    }
    const card = $(`[data-deck-card="${choice}"]`);
    const index = card ? $$('[data-deck-card]', card.parentElement).indexOf(card) : 0;
    deck?.go(index);
    $('#lyrics')?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
  }));

  /* ── Visualiser orbit ──────────────────────────────────────────────────────── */
  /* Port of the supplied radial marquee. Cards sit on an ellipse in horizontal
     perspective: x = sin(a)·rx, y = (1 − cos(a))·ry − ry·.72, so the arc pushes
     forward at the bottom and falls away at the top. Depth is cos(a): the card at
     the bottom of the arc is the hero, and its size, opacity, shadow and stacking
     all derive from that one number. Motion is driven by rAF with a lissajous-free
     constant speed, eased in and out so pause-on-hover settles rather than snaps.
     The front card is always the lowest on the ring, so "next" moves it forward. */

  const orbit = $('[data-ring]');
  (function () {
    if (!orbit) return;
    const stage = $('[data-ring-stage]', orbit);
    const cards = $$('[data-ring-card]', orbit);
    if (!stage || cards.length < 2) return;
    const pager = $('[data-ring-pager]', orbit);
    const prev = $('[data-ring-prev]', orbit);
    const next = $('[data-ring-next]', orbit);
    const title = $('#ringTitle');
    const note = $('#ringNote');
    const notes = {
      'kaleido-tunnel': 'Twelve-fold mandala in a slow tunnel spin. 24 frames · 0.96 s loop.',
      'prismatic-orb': 'Faceted sphere turning through prismatic light. 24 frames · 0.96 s loop.',
      'caustic-waves': 'Light folded through water. 72 frames · 2.88 s loop.',
      'chrome-tiles': 'Liquid metal sliding in a vertical stack. 120 frames · 4.8 s loop.',
      'cobalt-bloom': 'Ink blooming in cobalt. 24 frames · 0.96 s loop.'
    };
    const FULL_TURN = Math.PI * 2;
    /* Card positions per second. The reference default (.12) is a 42 s lap, which
       reads as "broken" on a page someone scrolls past; .22 is a 22.7 s lap — still
       a drift, but the front visibly changes while you are looking at it. */
    const SPEED = .22;
    let phase = 0;                 /* current ring angle, radians */
    let target = 0;                /* where the ring is travelling to */
    let velocity = 1;                    /* 0..1 drift multiplier; eases, never snaps */
    let zero = 0;                  /* index of the card at the bottom of the arc */
    let width = 900;
    let freeze = false;
    let hovered = false;
    let pressed = false;
    let raf = 0;
    let last = 0;
    let settled = false;
    let queuedGuard = 0;

    /* Ring angles sit on a fixed grid of n slots; the front card is the one whose
       angle lands nearest the bottom (π/2 · 3, i.e. cos(a) ≈ 1 at the front). */
    const angleOf = index => (index / cards.length) * FULL_TURN;
    /* A card is at the front when angleOf(i) + phase ≡ 0 (mod 2π). Advancing
       `phase` therefore *decreases* each card's index at the front, so the phase
       that parks card `i` on the spot is −angleOf(i), wrapped. */
    const slotPhase = index => (((-angleOf(index)) % FULL_TURN) + FULL_TURN) % FULL_TURN;
    /* Shortest signed rotation between two phases. Takes `from` explicitly: a
       closure over the live `phase` would be re-evaluated every tween frame and
       the ring would chase its own tail instead of arriving. */
    const phaseDelta = (from, target) => {
      let d = ((target - from) % FULL_TURN + FULL_TURN) % FULL_TURN;
      if (d > FULL_TURN / 2) d -= FULL_TURN;
      return d;
    };

    /* Ring metrics, mirroring the supplied marquee. Cards orbit on an ellipse that
       faces the viewer: at the bottom of the arc a card is nearest (depth +1), at
       the top it is furthest (depth −1), and everything visual reads off depth.
       The reference drops y by a further .72·ry to lift the arc; that only balances
       when cards never wrap below the stage. Here the front card is held a little
       above the bottom edge instead, so the near card is never clipped by it. */
    let metrics = { cardW: 300, cardH: 372, rx: 250, ry: 150 };
    const measure = () => {
      width = stage.getBoundingClientRect().width || 900;
      const portrait = width < 540;
      /* Geometry, in the order the constraints actually bind:
         1. the card is a fraction of the stage, so it stays proportionate;
         2. the ring is as wide as containment allows, capped so five cards read as
            one cluster rather than a sparse hoop;
         3. ry is derived from a target stage height, not the other way round — a
            tall ring would push the section down the page for no gain. */
      const cardW = Math.min(portrait ? width * .42 : width * .23, portrait ? 190 : 300);
      const cardH = cardW * 1.24;
      const gap = portrait ? 14 : width < 820 ? 24 : 36;
      const spacing = (cardW + gap) / (2 * Math.sin(Math.PI / cards.length));
      const contain = width / 2 - cardW / 2 - 4;
      /* Widest lateral reach of a card centre around the ring. */
      const reach = Math.max(...Array.from({ length: cards.length }, (_, i) => Math.abs(Math.sin((i / cards.length) * Math.PI * 2))));
      /* On a phone the card is nearly as wide as the stage, so containment — not a
         comfortable-looking radius — decides rx. */
      const rx = Math.max(cardW * .55,
        Math.min(portrait ? cardW * 1.05 : Math.max(spacing, (contain * .92) / reach), contain));
      const targetHeight = Math.max(320, Math.min(680, Math.round(width * (portrait ? .92 : .5))));
      const ry = Math.max(cardH * .1, Math.min(cardH * .62, (targetHeight - cardH * .91) / 2));
      /* Envelope over a full revolution: at depth +1 the card sits at scale 1 and
         y = −.48ry; at depth −1 it is at scale .82 and y = +1.52ry. Sizing to those
         two extremes means no card is ever clipped while it travels. */
      const top = -ry * .48 - cardH / 2;
      const bottom = ry * 1.52 + cardH * .41;
      metrics = { cardW, cardH, rx, ry, shift: (top + bottom) / 2 };
      stage.style.setProperty('--orbit-card-w', `${cardW}px`);
      stage.style.setProperty('--orbit-card-h', `${cardH}px`);
      stage.style.height = `${Math.round(bottom - top)}px`;
      paint();
    };

    /* The reference uses y = (1 − cos a)·ry − .72ry, which parks the near card at
       +.28ry and the far one at −1.72ry. Centring the arc instead puts the near
       card at +.52ry and the far one at −1.48ry, so both halves of the ring stay
       inside the stage and nothing is cropped while it travels. */
    const paint = () => {
      const { rx, ry, shift } = metrics;
      cards.forEach((card, index) => {
        const angle = angleOf(index) + phase;
        const depth = Math.cos(angle);
        const x = Math.sin(angle) * rx;
        const y = (1 - depth) * ry - ry * .48 - shift;
        const scale = .82 + (depth + 1) * .09;
        card.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${(Math.sin(angle) * 14).toFixed(2)}deg) scale(${scale.toFixed(4)})`;
        card.style.opacity = String((.88 + depth * .12).toFixed(3));
        card.style.zIndex = String(Math.round((depth + 1) * 50));
        card.dataset.depth = depth.toFixed(3);
        card.style.setProperty('--ring-depth', depth.toFixed(3));
      });
    };

    /* Which slot currently owns the bottom of the arc: rotate phase so a card
       angle lands on -π/2. The nearest is the one we call "front". */
    const frontIndex = () => {
      let best = 0, bestDepth = -2;
      cards.forEach((card, index) => {
        const depth = Math.cos(angleOf(index) + phase);
        if (depth > bestDepth) { bestDepth = depth; best = index; }
      });
      return best;
    };

    const announce = index => {
      /* `zero` tracks the last card the *drift* crossed, which can already equal the
         card we are now settling on. Compare the DOM instead: the flag is the source
         of truth, so a real change is never skipped and a repeat is still cheap. */
      if (cards[index]?.dataset.front === 'true' && index === zero) return;
      zero = index;
      cards.forEach((card, i) => {
        const active = i === index;
        card.dataset.front = String(active);
        card.setAttribute('aria-current', active ? 'true' : 'false');
      });
      const id = cards[index].dataset.visualiserPanel;
      const label = cards[index].dataset.orbitLabel || id;
      if (title) title.textContent = label;
      if (note) note.textContent = notes[id] || '';
      $$('[data-ring-dot]', pager).forEach((dot, i) => dot.setAttribute('aria-current', String(i === index)));
      /* The front card's animation is the one that decodes first. */
      const media = $('img[data-src]', cards[index]);
      if (media?.dataset.src && media.getAttribute('src') !== media.dataset.src) media.src = media.dataset.src;
      document.dispatchEvent(new CustomEvent('kefe-visualiser-select', { detail: { id } }));
    };

    const step = now => {
      raf = 0;
      const delta = last ? Math.min(now - last, 64) : 16;
      last = now;
      const paused = freeze || still() || (hovered && !pressed) || pressed;
      /* Ease the multiplier rather than toggling it, so the ring coasts to a stop. */
      const want = paused ? 0 : 1;
      velocity += (want - velocity) * Math.min(delta / 220, 1);
      const drift = SPEED * FULL_TURN / cards.length / 1000;
      const cruising = !paused && velocity > .02;
      if (cruising) {
        phase += drift * delta * velocity;
        if (phase >= FULL_TURN) phase -= FULL_TURN;
        paint();
        const front = frontIndex();
        if (front !== zero) announce(front);
        raf = requestAnimationFrame(step);
        return;
      }
      /* Free-running motion looks best mid-travel, but it must never be *left*
         mid-travel: between two fronts no card is centred and the ring reads as a
         pile. Whenever it comes to rest we walk the nearest card onto the front. */
      velocity = 0;
      const target = frontIndex();
      const snap = phaseDelta(phase, slotPhase(target));
      if (Math.abs(snap) < .012) {
        phase = slotPhase(target);
        paint();
        settled = true;
        announce(target);
        return;
      }
      phase += snap * .22;
      paint();
      raf = requestAnimationFrame(step);
    };
    const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(step); } };

    if (pager) {
      cards.forEach((card, index) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'lp-ring__dot';
        dot.dataset.orbitDot = String(index);
        dot.setAttribute('aria-label', `Show ${card.dataset.orbitLabel || index + 1}`);
        dot.addEventListener('click', () => go(index));
        pager.appendChild(dot);
      });
    }

    /* Arrow / dot / keyboard all request the same thing: bring card index to the
       front. We walk the ring forward or back to the nearest arrival so a short
       move never spins the long way round. */
    let queued = 0;
    const go = index => {
      /* Stop the drift loop now, not on its next frame: it writes `phase` too, and a
         single stale frame between here and the first tween step makes the ring
         jump before it glides. `go` owns the loop until the tween finishes. */
      freeze = true;
      cancelAnimationFrame(raf);
      raf = 0;
      velocity = 0;
      /* The tween keeps its id in `queued`, never in `raf`: they were sharing one,
         so the cancel above killed the animation this call was about to start. */
      cancelAnimationFrame(queued);
      queued = 0;
      const total = cards.length;
      const target = index % total;
      const from = phase;
      const span = phaseDelta(from, slotPhase(target));
      /* Already at the front: nothing to tween, and the loop we just stopped has to
         be handed back or the ring goes dead. */
      if (Math.abs(span) < 1e-6) { phase = slotPhase(target); paint(); freeze = false; settled = true; announce(target); start(); return; }
      const to = from + span;
      const during = performance.now();
      /* Still 620 ms, but with a fallback: if the tab is throttled and rAF does not
         arrive, park on the exact slot after the same wall-clock budget so the ring
         never freezes between two positions. */
      const duration = still() ? 1 : 620;
      clearTimeout(queuedGuard);
      queuedGuard = setTimeout(() => {
        if (zero === target) return;
        phase = slotPhase(target);
        paint();
        zero = target;
        settled = true;
        announce(target);
      }, duration + 80);
      const ease = t => 1 - Math.pow(1 - t, 3);
      const animate = now => {
        const t = Math.min((now - during) / duration, 1);
        phase = from + span * ease(t);
        paint();
        if (t < 1) { queued = requestAnimationFrame(animate); return; }
        queued = 0;
        phase = slotPhase(target);
        paint();
        freeze = false;
        /* Parked on the card we were asked for, not on whichever is nearest. */
        zero = target;
        settled = true;
        announce(target);
        start();
      };
      queued = requestAnimationFrame(animate);
    };

    on(stage, 'pointerenter', () => { hovered = true; settled = false; start(); });
    on(stage, 'pointerleave', () => { hovered = false; pressed = false; settled = false; start(); });
    on(stage, 'pointerdown', () => { pressed = true; start(); });
    on(stage, 'pointerup', () => { pressed = false; start(); });
    on(stage, 'pointercancel', () => { pressed = false; start(); });
    /* A card click brings it forward; the ring decides the direction. */
    cards.forEach((card, index) => on(card, 'click', () => go(index)));
    on(prev, 'click', () => go(frontIndex() - 1 + cards.length));
    on(next, 'click', () => go(frontIndex() + 1));

    on(stage, 'keydown', event => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); go(frontIndex() + 1); }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); go(frontIndex() - 1 + cards.length); }
      if (event.key === 'Home') { event.preventDefault(); go(0); }
      if (event.key === 'End') { event.preventDefault(); go(cards.length - 1); }
    });

    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(stage);
    else on(window, 'resize', measure);
    on(window, 'kefe-motion-change', () => { if (still()) { paint(); } else start(); });
    on(reduced, 'change', () => { if (still()) paint(); else start(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else start(); });

    measure();
    announce(frontIndex());
    settled = true;
    start();
  })();

  /* ── Scroll reveals ───────────────────────────────────────────────────────── */

  const revealables = $$('[data-reveal]');
  if (revealables.length) {
    if (still()) {
      revealables.forEach(el => el.dataset.revealed = 'true');
    } else if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          const delay = Number(el.dataset.revealDelay || 0);
          window.setTimeout(() => { el.dataset.revealed = 'true'; }, delay);
          io.unobserve(el);
        });
      /* Threshold 0 so a block taller than the viewport still reveals: the old .04
         silently left any oversized section hidden for good. */
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });
      revealables.forEach(el => io.observe(el));
    } else {
      revealables.forEach(el => el.dataset.revealed = 'true');
    }
  }

  /* ── Sticky header state + year ───────────────────────────────────────────── */

  const header = $('.site-header');
  if (header) {
    const syncHeader = () => { header.dataset.elevated = String(window.scrollY > 12); };
    syncHeader();
    on(window, 'scroll', syncHeader, { passive: true });
  }
  const year = $('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());
})();
