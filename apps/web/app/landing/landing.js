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

  /* ── Hero prompt typing ────────────────────────────────────────────────────── */
  /* The reference page opens on an input with rotating example prompts. KEFE's
     hero does the same, then offers the same prompt in the studio. */

  const prompts = [
    'Make “Hold the light” feel like a slow sunrise…',
    'A lyric video for a 112 BPM night drive…',
    'Set my hook in chrome type over cobalt bloom…',
    'Give a chorus the weight of a film trailer…'
  ];
  const typingHost = $('[data-hero-prompt]');
  const studioInput = $('#quickLyrics');
  const heroForm = $('[data-hero-form]');
  const sharePrompt = () => {
    if (!studioInput) return;
    let idea = (typingHost?.textContent || prompts[0]).trim();
    /* Strip the prompt's trailing ellipsis, keep the hook in quotes when there is one. */
    const quoted = /["“](.+?)["”]/.exec(idea);
    idea = quoted ? quoted[1] : idea.replace(/…$/, '').trim();
    studioInput.value = idea;
    studioInput.dispatchEvent(new Event('input', { bubbles: true }));
    $('.lp-prompt')?.animate?.([
      { boxShadow: '0 0 0 0 rgba(226,59,52,.0)' },
      { boxShadow: '0 0 0 3px rgba(226,59,52,.4)' },
      { boxShadow: '0 0 0 0 rgba(226,59,52,.0)' }
    ], { duration: 1100, easing: 'ease-out' });
  };
  if (typingHost) {
    if (still()) {
      typingHost.textContent = prompts[0];
    } else {
      let index = 0, pos = 0, deleting = false, timer = 0;
      const tick = () => {
        const text = prompts[index];
        if (!deleting) {
          pos++;
          typingHost.textContent = text.slice(0, pos);
          if (pos >= text.length) { deleting = true; timer = window.setTimeout(tick, 2600); return; }
          timer = window.setTimeout(tick, 34 + Math.random() * 44);
        } else {
          pos -= 2;
          if (pos <= 0) { pos = 0; deleting = false; index = (index + 1) % prompts.length; timer = window.setTimeout(tick, 420); return; }
          typingHost.textContent = text.slice(0, pos);
          timer = window.setTimeout(tick, 16);
        }
      };
      timer = window.setTimeout(tick, 900);
      on(window, 'kefe-motion-change', () => {
        window.clearTimeout(timer);
        if (still()) typingHost.textContent = prompts[0]; else { index = 0; pos = 0; deleting = false; timer = window.setTimeout(tick, 200); }
      });
      document.addEventListener('visibilitychange', () => { if (document.hidden) window.clearTimeout(timer); });
    }
    on($('[data-hero-try]'), 'click', () => {
      if (studioInput) { studioInput.value = typingHost.textContent || prompts[0]; studioInput.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    /* Submitting the hero prompt shares what was typed with the quick studio and
       lets the form carry on to the editor. */
    on(heroForm, 'submit', () => sharePrompt());
    on(heroForm, 'click', event => {
      const chip = event.target.closest?.('[data-hero-chip]');
      if (chip) { typingHost.textContent = chip.dataset.heroChip; sharePrompt(); }
    });
    on($('[data-hero-share]'), 'click', event => { event.preventDefault(); sharePrompt(); });
  }

  /* ── Studio atmosphere swatches ────────────────────────────────────────────── */

  const swatches = $$('[data-swatch]');
  const colorInput = $('#quickColor');
  if (swatches.length && colorInput) {
    swatches.forEach(button => on(button, 'click', () => {
      colorInput.value = button.dataset.swatch;
      swatches.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
      colorInput.dispatchEvent(new Event('input', { bubbles: true }));
    }));
    on(colorInput, 'input', () => swatches.forEach(other => other.setAttribute('aria-pressed', String(other.dataset.swatch.toLowerCase() === colorInput.value.toLowerCase()))));
  }

  /* ── Quick studio preview ──────────────────────────────────────────────────── */
  /* Reuses the editor's own Apple and Dots renderers so the landing preview cannot
     drift from the product. Falls back to a centred line if either is missing. */

  const studio = (() => {
    const canvas = $('#quickPreview');
    const input = $('#quickLyrics');
    const counter = $('[data-studio-count]');
    const effectButtons = $$('[data-quick-effect]');
    const color = $('#quickColor');
    const upload = $('#quickBackground');
    const uploadNote = $('#quickBackgroundName');
    const speed = $('[data-studio-speed]');
    if (!canvas || !input) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const LINE = 3.4;
    let effect = 'apple', image = null, imageUrl = '', raf = 0, last = 0, time = 0, visible = true;
    const rows = () => input.value.split(/\n+/).map(v => v.trim()).filter(Boolean).slice(0, 8);
    /* Apple's renderer treats the line list as a scrolling stack: the sung line is
       centred, later lines sit below at a lower opacity. Keep every line visible by
       holding each one for its full window. */
    const linesFor = () => {
      const list = rows();
      const total = Math.max(1, list.length) * LINE;
      return list.map((text, i) => ({
        time: i * LINE,
        endTime: i * LINE + total - 0.08,
        text
      }));
    };
    const syncCount = () => {
      const list = rows();
      if (counter) counter.textContent = list.length ? `${list.length} line${list.length > 1 ? 's' : ''} in preview · loops` : 'Add a line to begin';
      if (speed) speed.textContent = list.length ? `${(list.length * LINE).toFixed(1)}s loop` : '16:9 · canvas';
    };
    const fallback = (list, at, w, h) => {
      const line = list.find(item => at >= item.time && at < item.endTime) || list[list.length - 1];
      if (!line) return;
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fafafa';
      ctx.font = `600 ${Math.max(22, Math.min(46, w * .072))}px "Inter Tight", Inter, system-ui, sans-serif`;
      ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 18;
      ctx.fillText(line.text, w / 2, h / 2, w * .86);
      ctx.restore();
    };
    const paint = (at) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      /* Effects draw in CSS pixels; scale the backing store so the box is the layout. */
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      if (image) {
        const scale = Math.max(rect.width / image.width, rect.height / image.height);
        ctx.drawImage(image, (rect.width - image.width * scale) / 2, (rect.height - image.height * scale) / 2, image.width * scale, image.height * scale);
        ctx.fillStyle = 'rgba(5,8,12,.42)'; ctx.fillRect(0, 0, rect.width, rect.height);
      } else {
        const bg = ctx.createLinearGradient(0, 0, rect.width, rect.height);
        bg.addColorStop(0, color?.value || '#24364b');
        bg.addColorStop(.55, '#111a26');
        bg.addColorStop(1, '#080c12');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, rect.width, rect.height);
        const haze = ctx.createRadialGradient(rect.width * .62, rect.height * .18, 0, rect.width * .62, rect.height * .18, rect.width * .7);
        haze.addColorStop(0, 'rgba(120,160,255,.16)'); haze.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = haze; ctx.fillRect(0, 0, rect.width, rect.height);
      }
      const list = linesFor();
      if (!list.length) return;
      const at2 = time % (list.length * LINE);
      const render = window.kefeEffects?.[effect];
      if (typeof render === 'function') {
        const style = effect === 'dotmatrix'
          ? { effect, fontSize: Math.min(76, rect.width * .082) }
          : { effect, fontSize: Math.min(92, rect.width * .078) };
        /* The studio canvas is sized in CSS pixels so the shared effects lay out exactly
           as they do in the editor's preview, regardless of device pixel ratio. */
        try { render(ctx, rect.width, rect.height, style, list, at2); return; } catch (error) { console.warn('[KEFE landing studio]', error); }
      }
      fallbackLine(list, at2, rect.width, rect.height);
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
    const setEffect = name => {
      effect = name;
      effectButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.quickEffect === name)));
      if (still()) paint(Math.min(1.6, (rows().length || 1) * LINE - .01));
    };
    effectButtons.forEach(button => on(button, 'click', () => setEffect(button.dataset.quickEffect)));
    on(input, 'input', () => { syncCount(); if (still()) paint(Math.min(1.6, (rows().length || 1) * LINE - .01)); else start(); });
    on(color, 'input', () => { if (!image && still()) paint(time); });
    on(upload, 'change', () => {
      const file = upload.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) { upload.value = ''; if (uploadNote) uploadNote.textContent = 'Choose an image file.'; return; }
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      imageUrl = URL.createObjectURL(file);
      image = new Image();
      image.onload = () => { if (uploadNote) uploadNote.textContent = file.name; paint(time); };
      image.onerror = () => { image = null; if (uploadNote) uploadNote.textContent = 'That image could not be loaded.'; paint(time); };
      image.src = imageUrl;
    });
    if ('ResizeObserver' in window) new ResizeObserver(() => paint(still() ? Math.min(1.6, (rows().length || 1) * LINE - .01) : time)).observe(canvas.parentElement);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) start(); else stop(); }, { rootMargin: '160px' }).observe(canvas);
    }
    on(reduced, 'change', () => { if (still()) { stop(); paint(Math.min(1.6, (rows().length || 1) * LINE - .01)); } else start(); });
    on(window, 'kefe-motion-change', () => { if (still()) { stop(); paint(Math.min(1.6, (rows().length || 1) * LINE - .01)); } else start(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
    on(window, 'pagehide', () => { stop(); if (imageUrl) URL.revokeObjectURL(imageUrl); }, { once: true });
    syncCount();
    setEffect('apple');
    paint(still() ? 1.6 : 0);
    start();
    return { paint, setEffect };
  })();

  /* ── Visualiser tabs ───────────────────────────────────────────────────────── */
  /* The three supplied references, unmodified apart from a 480 px delivery size.
     Each tab owns one animated WebP; it is attached when the tab is selected and
     detached when another tab takes over, so only one animation decodes at a time. */

  const tabs = $$('[data-demo-visualiser]');
  const stage = $('#visualiserDemoStage');
  if (tabs.length && stage) {
    const panels = new Map();
    $$('[data-visualiser-panel]', stage).forEach(panel => panels.set(panel.dataset.visualiserPanel, panel));
    const caption = $('#visualiserDemoTitle');
    const captionNote = $('#visualiserDemoDescription');
    const meta = $('#visualiserDemoMeta');
    const labels = {
      'kaleido-tunnel': ['Kaleido Tunnel', 'Twelve-fold mandala in a slow tunnel spin. 24 frames · 0.96 s loop.'],
      'caustic-waves': ['Caustic Waves', 'Light folded through water. 72 frames · 2.88 s loop.'],
      'cobalt-bloom': ['Cobalt Bloom', 'Ink blooming in cobalt. 24 frames · 0.96 s loop.']
    };
    let current = '';
    const setTab = id => {
      if (id === current) return;
      current = id;
      tabs.forEach(tab => {
        const active = tab.dataset.demoVisualiser === id;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        const dot = $('[data-tab-dot]', tab);
        if (dot) dot.dataset.on = String(active);
      });
      panels.forEach((panel, key) => {
        const active = key === id;
        panel.hidden = !active;
        panel.dataset.active = String(active);
        if (!active) return;
        /* The markup ships the poster still as `src`; the animated source lives in
           `data-src` and replaces it the first time the scene is shown, so only the
           scene in view ever pays for its animation. */
        const media = $('img[data-src]', panel);
        if (!media) return;
        const animated = media.dataset.src;
        if (animated && media.getAttribute('src') !== animated) {
          media.src = animated;
          media.dataset.animated = 'true';
        }
      });
      const [title, note] = labels[id] || ['', ''];
      if (caption) caption.textContent = title;
      if (captionNote) captionNote.textContent = note;
      if (meta) meta.textContent = `${title} · reference animation`;
      document.dispatchEvent(new CustomEvent('kefe-visualiser-select', { detail: { id } }));
    };
    /* Warm the other two scenes once the section is near the viewport so the tab
       switch feels instant without competing with the hero for bandwidth. */
    const warm = () => panels.forEach(panel => {
      const media = $('img[data-src]', panel);
      if (media?.dataset.src && !media.dataset.warmed) {
        media.dataset.warmed = 'true';
        const preload = new Image();
        preload.src = media.dataset.src;
      }
    });
    if (stage && 'IntersectionObserver' in window) {
      new IntersectionObserver(([entry], observer) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 2200 }); else setTimeout(warm, 900);
      }, { rootMargin: '320px' }).observe(stage);
    } else {
      setTimeout(warm, 1200);
    }
    tabs.forEach(tab => on(tab, 'click', () => setTab(tab.dataset.demoVisualiser)));
    const list = $('[role="tablist"]', stage.parentElement) || tabs[0].parentElement;
    on(list, 'keydown', event => {
      const map = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      const step = map[event.key];
      let next;
      if (step !== undefined) { const i = tabs.indexOf(document.activeElement); next = tabs[(i + step + tabs.length) % tabs.length]; }
      else if (event.key === 'Home') next = tabs[0];
      else if (event.key === 'End') next = tabs[tabs.length - 1];
      if (!next) return;
      event.preventDefault();
      next.focus(); setTab(next.dataset.demoVisualiser);
    });
    setTab(tabs[0].dataset.demoVisualiser);
  }

  /* ── Layer stack ──────────────────────────────────────────────────────────── */
  /* Scroll progress through the section opens the three layers along their own
     depth. Written once per frame as a single custom property so the CSS owns all
     of the motion and a paused page simply holds its current opening. */
  const stack = $('[data-stack]');
  if (stack) {
    const layers = $$('[data-layer]', stack);
    const readout = $('[data-stack-readout]', stack);
    const count = $('[data-stack-count]', stack);
    if (count) count.textContent = `${layers.length} layers · live`;
    let open = -1;
    let queued = 0;
    const measure = () => {
      queued = 0;
      const frame = stack.getBoundingClientRect();
      const travel = Math.max(1, window.innerHeight * .72);
      /* Reduced motion or a paused page keeps the stack fully open, so the layered
         composition is still visible — it just stops tracking the scrollbar. */
      const next = still() ? 1 : Math.max(0, Math.min(1, (window.innerHeight * .82 - frame.top) / travel));
      if (Math.abs(next - open) < .002) return;
      open = next;
      stack.style.setProperty('--lp-open', next.toFixed(4));
      if (readout) {
        readout.textContent = next < .08 ? 'Held in register'
          : next < .55 ? 'Separating the layers'
          : next < .95 ? 'Three layers in motion'
          : 'Every layer stays editable';
      }
    };
    const schedule = () => { if (!queued) queued = requestAnimationFrame(measure); };
    on(window, 'scroll', schedule, { passive: true });
    on(window, 'resize', schedule);
    on(window, 'kefe-motion-change', () => { open = -1; measure(); });
    measure();
    if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(stack);

    /* Background layer swap: the type and subject layers never move — only the
       scene behind them changes, which is the whole point of a layer stack. */
    const back = $('[data-stack-back]', stack);
    const frame = $('.lp-stack__frame', stack) || stack;
    const sources = $$('[data-stack-source]', stack);
    const swap = button => {
      if (!back || button.getAttribute('aria-pressed') === 'true') return;
      sources.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      const poster = button.dataset.poster;
      const animated = button.dataset.animated;
      frame.classList.add('is-swapping');
      window.setTimeout(() => {
        back.src = still() ? poster : (animated || poster);
        back.dataset.animated = String(!still());
        frame.classList.remove('is-swapping');
        const label = $('span', button)?.textContent?.trim() || 'visualiser';
        if (readout) readout.textContent = `Background layer · ${label}`;
      }, 180);
    };
    sources.forEach(button => on(button, 'click', () => swap(button)));
    /* Motion pause freezes the background layer back to its first frame. */
    on(window, 'kefe-motion-change', () => {
      if (!back) return;
      const active = sources.find(item => item.getAttribute('aria-pressed') === 'true') || sources[0];
      if (!active) return;
      back.src = still() ? active.dataset.poster : (active.dataset.animated || active.dataset.poster);
    });
    if (back && !still()) back.src = back.dataset.src || back.src;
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
      }, { rootMargin: '0px 0px -12% 0px', threshold: .04 });
      revealables.forEach(el => io.observe(el));
    } else {
      revealables.forEach(el => el.dataset.revealed = 'true');
    }
  }

  /* ── Sticky header state + year ───────────────────────────────────────────── */

  /* Key 3 in the hero is visually "Kaleido"; it should show the reference scene,
     not just swap a lyric line. */
  const heroKaleido = $('[data-hero-visualiser]');
  on(heroKaleido, 'click', () => {
    const tab = $('[data-demo-visualiser="kaleido-tunnel"]');
    if (tab) { tab.click(); $('#visualisers')?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' }); }
  });

  const header = $('.site-header');
  if (header) {
    const syncHeader = () => { header.dataset.elevated = String(window.scrollY > 12); };
    syncHeader();
    on(window, 'scroll', syncHeader, { passive: true });
  }
  const year = $('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());
})();
