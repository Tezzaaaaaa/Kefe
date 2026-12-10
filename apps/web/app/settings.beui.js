(() => {
  'use strict';

  const STORAGE_KEY = 'kefe.settings.v1';

  // key, label, hint, type, default, options
  const SCHEMA = [
    { group: 'Playback', items: [
      { key: 'titleCard', label: 'Show title card', hint: 'Show track artwork and details at the start of the video.', type: 'toggle', def: true }
    ]},
    { group: 'Visualisers', items: [
      { key: 'fftPower', label: 'Audio analysis detail', hint: 'Higher values capture more frequency detail but use more processing power.', type: 'range', def: 11, min: 9, max: 12, step: 1, fmt: v => String(Math.pow(2, v)) }
    ]},
    { group: 'Export', items: [
      { key: 'aspect', label: 'Preview and export aspect ratio', hint: 'Sets the canvas shape used by the preview and exported video.', type: 'select', def: '16:9', options: [['16:9', '16:9 · Landscape'], ['9:16', '9:16 · Portrait'], ['1:1', '1:1 · Square']] },
      { key: 'exportResolution', label: 'Export resolution', hint: 'Default output resolution for rendered videos.', type: 'select', def: '1080', options: [['720', '720p'], ['1080', '1080p'], ['1440', '1440p · 2K'], ['2160', '2160p · 4K']] },
      { key: 'exportFormat', label: 'Export format', hint: 'Default video file format. Actual availability depends on browser codec support.', type: 'select', def: 'webm', options: [['webm', 'WebM'], ['mp4', 'MP4']] }
    ]}
  ];

  const defaults = {};
  SCHEMA.forEach(g => g.items.forEach(i => { defaults[i.key] = i.def; }));

  let values = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved && typeof saved === 'object') {
      Object.keys(defaults).forEach(k => {
        if (!(k in saved)) return;
        if (typeof saved[k] === typeof defaults[k]) values[k] = saved[k];
      });
    }
  } catch (_) {}

  const listeners = [];
  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(values)); } catch (_) {}
  }
  function set(key, value) {
    if (!(key in defaults) || values[key] === value) return;
    values[key] = value;
    persist();
    listeners.slice().forEach(fn => { try { fn(key, value); } catch (e) { console.warn('[KEFE settings]', e); } });
  }

  window.kefeSettings = {
    get: key => values[key],
    set,
    all: () => ({ ...values }),
    defaults: () => ({ ...defaults }),
    schema: () => SCHEMA.map(group => ({ group: group.group, items: group.items.map(({ key, label, hint, type, def, min, max, step, options }) => ({ key, label, hint, type, def, min, max, step, options })) })),
    reset() { Object.keys(defaults).forEach(k => set(k, defaults[k])); },
    onChange(fn) { if (typeof fn === 'function') listeners.push(fn); }
  };

})();
