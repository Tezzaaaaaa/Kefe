/* KEFE — six-step editor navigation.

   Presents the six original editor sections as one guided flow on desktop and mobile. The stepper
   drives the existing settings adapter; the preview-size control and optional media-to-lyrics
   advance remain phone-only. No editor panels or state are duplicated. */
(() => {
  'use strict';

  /* Background and Visualisers share one backing section; the step attribute scopes their
     respective slots so they remain distinct steps without moving or cloning editor controls. */
  const STEPS = [
    { id: 'media', section: 'media', short: 'Media', title: 'Add your song', hint: 'Drop a track or video to begin', glyph: 'music' },
    { id: 'lyrics', section: 'lyric-sync', short: 'Lyrics', title: 'Check your lyrics', hint: 'Line and word timing', glyph: 'text' },
    { id: 'style', section: 'lyric-effects', short: 'Effects', label: 'Lyric Effects', title: 'Choose a lyric effect', hint: 'Pick how words move', glyph: 'spark' },
    { id: 'background', section: 'background', short: 'Background', title: 'Set the background', hint: 'Colour, motion or your own film', glyph: 'image' },
    { id: 'visualiser', section: 'background', short: 'Visualiser', title: 'Add a visualiser', hint: 'Reference motion for the beat', glyph: 'waves' },
    { id: 'export', section: 'export', short: 'Export', title: 'Export your video', hint: 'Render the finished frame', glyph: 'download' },
  ];
  /* One 20×20 glyph per step. Mono line icons keep the compact bar readable at 40px. */
  const GLYPHS = {
    music: 'M8 4v10.5a2.2 2.2 0 1 1-1.6-2.1M8 4l6-1.4v3.2M14 5.8V15a2.2 2.2 0 1 1-1.6-2.1',
    text: 'M4 7h12M4 11h8M4 15h10',
    spark: 'M10 3.5l1.6 4.2 4.4 1.6-4.4 1.6L10 15l-1.6-4.1L4 9.3l4.4-1.6z',
    image: 'M3.5 5.5h13v9h-13zM3.5 12l3.4-3 3 2.6 2.2-1.9 4.4 3.4M12.6 8.3h.01',
    waves: 'M3 8c2-3.2 4-3.2 6 0s4 3.2 6 0M3 13c2-3.2 4-3.2 6 0s4 3.2 6 0',
    download: 'M10 3.5v8m0 0-3-3m3 3 3-3M4 14.5v1a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-1',
  };
  const glyph = name => '<svg class="kefe-step-glyph" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="' + (GLYPHS[name] || GLYPHS.spark) + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const PHONE = window.matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 520px)');
  const AUTO_ADVANCE_DELAY = 1100;

  let panel = null;
  let header = null;
  let nav = null;
  let index = 0;
  let mediaTouched = false;
  let autoTimer = 0;
  let autoFlashTimer = 0;

  const $ = (selector, root = document) => root.querySelector(selector);

  function currentSectionId() {
    const workspace = panel && panel.querySelector('.kefe-workspace:not([hidden])');
    return (workspace && workspace.dataset.activeSection) || STEPS[0].section;
  }

  function isReady(step) {
    if (step.id === 'media') {
      const audio = document.getElementById('kefeAudio');
      return !!(audio && (audio.currentSrc || audio.getAttribute('src')));
    }
    if (step.id === 'lyrics') {
      const lyrics = document.getElementById('lyricsInput');
      return !!(lyrics && lyrics.value.trim());
    }
    return false;
  }

  function render() {
    if (!header || !nav) return;
    const step = STEPS[index];
    header.querySelectorAll('.kefe-step-dot').forEach((dot, i) => {
      dot.classList.toggle('is-current', i === index);
      dot.classList.toggle('is-done', i < index);
      if (i === index) dot.setAttribute('aria-current', 'step'); else dot.removeAttribute('aria-current');
    });
    $('.kefe-step-count', header).textContent = 'Step ' + (index + 1) + ' of ' + STEPS.length;
    $('.kefe-step-title', header).textContent = step.title;
    const hint = $('.kefe-step-hint', header);
    if (hint) hint.textContent = step.hint || '';
    /* The rail under every step fills to the current position in one gesture, so the
       bar reads as a single journey rather than six unrelated buttons. */
    header.style.setProperty('--kefe-step-progress', String(index / (STEPS.length - 1)));
    header.setAttribute('aria-label', 'Editing steps, step ' + (index + 1) + ' of ' + STEPS.length);

    const last = index === STEPS.length - 1;
    const back = $('.kefe-step-back', nav);
    const next = $('.kefe-step-next', nav);
    nav.classList.toggle('is-last', last);
    back.disabled = index === 0;
    back.textContent = 'Back';
    back.setAttribute('aria-label', index === 0 ? 'No previous step' : 'Back to ' + (STEPS[index - 1].label || STEPS[index - 1].short));
    next.hidden = last;
    if (!last) {
      next.textContent = 'Next · ' + STEPS[index + 1].short;
      next.setAttribute('aria-label', 'Continue to ' + (STEPS[index + 1].label || STEPS[index + 1].short));
      next.classList.toggle('is-ready', isReady(step));
    }
  }

  function goTo(target, options) {
    const next = Math.max(0, Math.min(STEPS.length - 1, target));
    const adapter = window.kefeSettingsPanelAdapter;
    if (!adapter) return;
    window.clearTimeout(autoTimer);
    index = next;
    document.documentElement.dataset.kefeStep = STEPS[index].id;
    adapter.activateSection(STEPS[index].section);
    const columns = panel.querySelector(':scope > .kefe-settings-columns');
    if (columns) columns.scrollTop = 0;
    render();
    if (options && options.auto) flash();
  }

  function flash() {
    header.classList.add('is-auto');
    window.clearTimeout(autoFlashTimer);
    autoFlashTimer = window.setTimeout(() => header.classList.remove('is-auto'), 1600);
  }

  /* The adapter owns which section is shown; follow it when something else (the toolbar, a
     restored project) switches section so the step header never disagrees with the screen. */
  function syncFromPanel() {
    const section = currentSectionId();
    if (STEPS[index].section === section) return;
    const found = STEPS.findIndex(step => step.section === section);
    if (found >= 0) {
      index = found;
      document.documentElement.dataset.kefeStep = STEPS[index].id;
      render();
    }
  }

  function setPreviewLarge(large) {
    document.documentElement.classList.toggle('kefe-preview-large', large);
    const button = $('.kefe-step-preview', header);
    /* aria-pressed describes the large state, and the label describes the action. */
    button.setAttribute('aria-pressed', String(large));
    button.textContent = large ? 'Compact preview' : 'Bigger preview';
    button.title = large ? 'Show the compact preview' : 'Expand the preview';
    button.hidden = false;
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('kefe-stage-resize'));
  }

  function build() {
    header = document.createElement('div');
    header.className = 'kefe-step-header';
    header.setAttribute('role', 'group');
    header.setAttribute('aria-label', 'Editing steps');
    const dots = STEPS.map((step, i) =>
      '<button type="button" class="kefe-step-dot" data-step="' + i + '" aria-label="Step ' + (i + 1) + ': ' + (step.label || step.short) + '">' +
        '<span class="kefe-step-rail" aria-hidden="true"><span class="kefe-step-rail-fill"></span></span>' +
        '<span class="kefe-step-top"><span class="kefe-step-glyph-host">' + glyph(step.glyph) + '</span><span class="kefe-step-number">' + (i + 1) + '</span></span>' +
        '<span class="kefe-step-label">' +
          (step.label && step.label !== step.short
            ? '<span class="kefe-step-label-full">' + step.label + '</span><span class="kefe-step-label-short">' + step.short + '</span>'
            : step.label || step.short) +
        '</span>' +
      '</button>'
    ).join('');
    header.innerHTML =
      '<div class="kefe-step-progress" role="list">' + dots + '</div>' +
      '<div class="kefe-step-line">' +
        '<div class="kefe-step-text"><span class="kefe-step-count"></span><strong class="kefe-step-title" aria-live="polite"></strong><span class="kefe-step-hint"></span></div>' +
        '<button type="button" class="kefe-step-preview" aria-pressed="true">Bigger preview</button>' +
      '</div>';

    nav = document.createElement('div');
    nav.className = 'kefe-step-nav';
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', 'Step navigation');
    nav.innerHTML =
      '<button type="button" class="kefe-step-back">Back</button>' +
      '<button type="button" class="kefe-step-next">Next</button>';

    panel.insertBefore(header, panel.firstChild);
    panel.appendChild(nav);

    header.addEventListener('click', event => {
      const dot = event.target.closest('.kefe-step-dot');
      if (dot) { goTo(Number(dot.dataset.step)); return; }
      if (event.target.closest('.kefe-step-preview')) {
        setPreviewLarge(!document.documentElement.classList.contains('kefe-preview-large'));
      }
    });
    nav.addEventListener('click', event => {
      if (event.target.closest('.kefe-step-back')) goTo(index - 1);
      else if (event.target.closest('.kefe-step-next')) goTo(index + 1);
    });
  }

  function watch() {
    new MutationObserver(syncFromPanel).observe(panel, {
      subtree: true, attributes: true, attributeFilter: ['hidden', 'data-active-section'],
    });

    /* Only a real upload or pick on the Media step arms auto-advance, so a restored project
       never jumps steps on load. */
    panel.addEventListener('change', event => {
      if (STEPS[index].id === 'media' && event.target.closest('#mediaInput')) mediaTouched = true;
    }, true);
    panel.addEventListener('click', event => {
      if (STEPS[index].id === 'media' && event.target.closest('#kefeSuggestionList, #kefeSuggestions, [data-kefe-carousel], .kefe-carousel')) mediaTouched = true;
    }, true);

    window.addEventListener('kefe-lyrics-changed', event => {
      render();
      const source = event.detail && event.detail.source;
      if (source !== 'load' || !PHONE.matches || !mediaTouched || STEPS[index].id !== 'media') return;
      window.clearTimeout(autoTimer);
      autoTimer = window.setTimeout(() => {
        if (STEPS[index].id === 'media') { mediaTouched = false; goTo(1, { auto: true }); }
      }, AUTO_ADVANCE_DELAY);
    });

    const audio = document.getElementById('kefeAudio');
    if (audio) audio.addEventListener('loadedmetadata', render);
    const lyrics = document.getElementById('lyricsInput');
    if (lyrics) lyrics.addEventListener('input', render);
  }

  function start(attempt) {
    panel = document.getElementById('kefe-settings-panel');
    if (!panel || !window.kefeSettingsPanelAdapter) {
      if (attempt < 150) window.setTimeout(() => start(attempt + 1), 100);
      return;
    }
    if (panel.querySelector('.kefe-step-header')) return;
    build();
    watch();
    const found = STEPS.findIndex(step => step.section === currentSectionId());
    index = found >= 0 ? found : 0;
    document.documentElement.dataset.kefeStep = STEPS[index].id;
    /* Large preview is the default; the toggle only opts into the compact size. */
    if (!document.documentElement.dataset.kefePreview) {
      document.documentElement.dataset.kefePreview = 'large';
      setPreviewLarge(true);
    }
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => start(0), { once: true });
  else start(0);
})();
