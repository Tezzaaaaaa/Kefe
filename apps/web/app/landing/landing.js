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
      $('[data-demo-visualiser="kaleido-tunnel"]')?.click();
      return;
    }
    const card = $(`[data-deck-card="${choice}"]`);
    const index = card ? $$('[data-deck-card]', card.parentElement).indexOf(card) : 0;
    deck?.go(index);
    $('#lyrics')?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
  }));

  /* ── Visualiser carousel ───────────────────────────────────────────────────── */
  /* The three supplied references, unmodified apart from a 480 px delivery size.
     They live side by side on one track, so the gallery can be swiped, dragged or
     stepped through with the arrows and the tab row — one animated WebP decodes at
     a time, because a slide only fetches its source once it comes into range. */

  const tabs = $$('[data-demo-visualiser]');
  const stage = $('#visualiserDemoStage');
  if (tabs.length && stage) {
    const viewport = $('[data-demo-viewport]', stage);
    const track = $('[data-demo-track]', stage);
    const prev = $('[data-demo-prev]', stage);
    const next = $('[data-demo-next]', stage);
    const pager = $('[data-demo-pager]', stage);
    const caption = $('#visualiserDemoTitle');
    const captionNote = $('#visualiserDemoDescription');
    const meta = $('#visualiserDemoMeta');
    const labels = {
      'kaleido-tunnel': ['Kaleido Tunnel', 'Twelve-fold mandala in a slow tunnel spin. 24 frames · 0.96 s loop.'],
      'caustic-waves': ['Caustic Waves', 'Light folded through water. 72 frames · 2.88 s loop.'],
      'cobalt-bloom': ['Cobalt Bloom', 'Ink blooming in cobalt. 24 frames · 0.96 s loop.']
    };
    const ids = tabs.map(tab => tab.dataset.demoVisualiser);
    const panels = new Map();
    $$('[data-visualiser-panel]', track).forEach((panel, index) => panels.set(panel.dataset.visualiserPanel, { panel, index }));
    let current = -1;
    let offset = 0;

    if (pager) {
      ids.forEach((id, index) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'lp-pager-dot';
        dot.dataset.demoDot = String(index);
        dot.setAttribute('aria-label', `Show ${labels[id]?.[0] || id}`);
        dot.addEventListener('click', () => setSlide(index));
        pager.appendChild(dot);
      });
      pager.removeAttribute('aria-hidden');
      pager.setAttribute('role', 'group');
      pager.setAttribute('aria-label', 'Choose a visualiser');
    }

    /* Paint the track at the current slide. A short transition gives the swipe its
       settle; while a finger is down we set the offset directly. */
    const paint = (animate = true) => {
      track.style.transition = animate && !still() ? 'transform .52s cubic-bezier(.22,.9,.2,1)' : 'none';
      track.style.transform = `translate3d(${-offset * 100}%, 0, 0)`;
    };

    const loadSlide = index => {
      const id = ids[index];
      const entry = panels.get(id);
      if (!entry) return;
      const media = $('img[data-src]', entry.panel);
      if (!media) return;
      const animated = media.dataset.src;
      if (animated && media.getAttribute('src') !== animated) {
        media.src = animated;
        media.dataset.animated = 'true';
      }
    };

    function setSlide(index, { focus = false, wrap = true } = {}) {
      /* Arrows and tabs wrap around; a swipe stops at the ends instead, matching the
         rubber-band the finger already felt while dragging. */
      let target = index;
      if (target < 0 || target >= ids.length) {
        if (!wrap) { offset = current; paint(); return; }
        target = (target + ids.length) % ids.length;
      }
      if (target === current) return;
      current = target;
      offset = target;
      tabs.forEach((tab, i) => {
        const active = i === target;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        const dot = $('[data-tab-dot]', tab);
        if (dot) dot.dataset.on = String(active);
        if (active && focus) tab.focus();
      });
      panels.forEach(({ panel, index: i }) => {
        const active = i === target;
        panel.dataset.active = String(active);
        panel.hidden = false;
        panel.setAttribute('aria-hidden', String(!active));
        panel.inert = !active;
      });
      $$('[data-demo-dot]', pager).forEach((dot, i) => dot.setAttribute('aria-current', String(i === target)));
      loadSlide(target);
      /* Neighbours animate too, so the first swipe in either direction is instant. */
      loadSlide((target + 1) % ids.length);
      loadSlide((target - 1 + ids.length) % ids.length);
      paint();
      const [title, note] = labels[ids[target]] || ['', ''];
      if (caption) caption.textContent = title;
      if (captionNote) captionNote.textContent = note;
      if (meta) meta.textContent = `${title} · ${target + 1} / ${ids.length}`;
      if (prev) prev.disabled = false;
      if (next) next.disabled = false;
      document.dispatchEvent(new CustomEvent('kefe-visualiser-select', { detail: { id: ids[target] } }));
    }

    /* ── Drag / swipe ── */
    let dragging = false, startX = 0, startY = 0, deltaX = 0, decided = false, pid = null;
    const width = () => viewport.getBoundingClientRect().width || 1;
    const begin = event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      dragging = true; decided = false; deltaX = 0;
      startX = event.clientX; startY = event.clientY; pid = event.pointerId;
      track.style.transition = 'none';
    };
    const move = event => {
      if (!dragging || event.pointerId !== pid) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (!decided) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        /* Vertical intent stays with the page — never hijack a normal scroll. */
        if (Math.abs(dy) > Math.abs(dx) * 1.15) { dragging = false; return; }
        decided = true;
        viewport.setPointerCapture?.(event.pointerId);
        viewport.dataset.dragging = 'true';
      }
      event.preventDefault();
      deltaX = dx;
      const pull = dx / width();
      /* Resist at the ends instead of scrolling into empty space. */
      const atStart = current === 0 && dx > 0;
      const atEnd = current === ids.length - 1 && dx < 0;
      const eased = (atStart || atEnd) ? pull * .28 : pull;
      track.style.transform = `translate3d(${-(offset - eased) * 100}%, 0, 0)`;
    };
    const end = () => {
      if (!dragging) { viewport.dataset.dragging = 'false'; return; }
      dragging = false;
      delete viewport.dataset.dragging;
      const ratio = deltaX / width();
      const threshold = decided ? .16 : .0001;
      if (ratio <= -threshold) setSlide(current + 1, { wrap: false });
      else if (ratio >= threshold) setSlide(current - 1, { wrap: false });
      else paint();
      deltaX = 0; decided = false;
    };
    on(viewport, 'pointerdown', begin);
    on(viewport, 'pointermove', move, { passive: false });
    on(viewport, 'pointerup', end);
    on(viewport, 'pointercancel', end);
    on(viewport, 'lostpointercapture', end);
    on(viewport, 'dragstart', event => event.preventDefault());
    /* Trackpad / touch horizontal scrolling inside the viewport on desktop. */
    let wheelLock = 0;
    on(viewport, 'wheel', event => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      if (Math.abs(event.deltaX) < 12) return;
      event.preventDefault();
      if (wheelLock) return;
      wheelLock = window.setTimeout(() => { wheelLock = 0; }, 420);
      setSlide(current + (event.deltaX > 0 ? 1 : -1));
    }, { passive: false });

    on(prev, 'click', () => setSlide(current - 1));
    on(next, 'click', () => setSlide(current + 1));
    tabs.forEach((tab, index) => on(tab, 'click', () => setSlide(index)));
    on(viewport, 'keydown', event => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (step) { event.preventDefault(); setSlide(current + step); return; }
      if (event.key === 'Home') { event.preventDefault(); setSlide(0); }
      if (event.key === 'End') { event.preventDefault(); setSlide(ids.length - 1); }
    });
    const list = $('[role="tablist"]', stage.parentElement) || tabs[0].parentElement;
    on(list, 'keydown', event => {
      const map = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      const step = map[event.key];
      let target;
      if (step !== undefined) { const i = tabs.indexOf(document.activeElement); target = tabs[(i + step + tabs.length) % tabs.length]; }
      else if (event.key === 'Home') target = tabs[0];
      else if (event.key === 'End') target = tabs[tabs.length - 1];
      if (!target) return;
      event.preventDefault();
      target.focus();
      setSlide(tabs.indexOf(target));
    });

    setSlide(0);
    on(window, 'resize', () => paint(false));
    on(window, 'kefe-motion-change', () => paint(false));

    /* Warm every scene once the gallery is near the viewport. */
    const warm = () => $$('img[data-src]', track).forEach(media => {
      if (media.dataset.src && !media.dataset.warmed) {
        media.dataset.warmed = 'true';
        const preload = new Image();
        preload.src = media.dataset.src;
      }
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry], observer) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 2200 }); else setTimeout(warm, 900);
      }, { rootMargin: '320px' }).observe(stage);
    } else {
      setTimeout(warm, 1200);
    }
  }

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
