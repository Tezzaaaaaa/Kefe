/* KEFE — safe-area guarantee. Effects lay out their own text, then toolbar size/position, saved
   layouts and motion can still push it past the safe line. This measures where a lyric line actually
   lands and returns one scale + shift that keeps it inside. It is computed once per line (from the
   line's settled frames) so the text never wobbles, and preview and export get the same answer. */
(() => {
  'use strict';
  const cache = new Map();
  let full = null, small = null;
  const canvas = (c, w, h) => {
    const out = c || document.createElement('canvas');
    if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
    return out;
  };

  /* Spare room around the canvas, so lettering pushed off the edge can still be measured and brought back. */
  const PAD = 0.25;

  /* Union of the solid pixels over the sample frames, as fractions of the canvas. Soft glows and
     shadows (low alpha) are ignored on purpose: only the lettering has to stay inside. */
  function measure(render, times, W, H) {
    const px = Math.round(W * PAD), py = Math.round(H * PAD), FW = W + px * 2, FH = H + py * 2;
    const scale = Math.min(1, 640 / Math.max(FW, FH));
    const sw = Math.max(1, Math.round(FW * scale)), sh = Math.max(1, Math.round(FH * scale));
    full = canvas(full, FW, FH);
    small = canvas(small, sw, sh);
    const f = full.getContext('2d'), s = small.getContext('2d', { willReadFrequently: true });
    let x0 = sw, y0 = sh, x1 = -1, y1 = -1;
    for (const time of times) {
      f.setTransform(1, 0, 0, 1, 0, 0);
      f.clearRect(0, 0, FW, FH);
      f.save();
      f.translate(px, py);
      render(f, time);
      f.restore();
      s.clearRect(0, 0, sw, sh);
      s.drawImage(full, 0, 0, sw, sh);
      const data = s.getImageData(0, 0, sw, sh).data;
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          if (data[(y * sw + x) * 4 + 3] < 40) continue;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return null;
    const fx = v => (v / sw * FW - px) / W, fy = v => (v / sh * FH - py) / H;
    return { x0: fx(x0), y0: fy(y0), x1: fx(x1 + 1), y1: fy(y1 + 1) };
  }

  /* horizontalOnly is for scrolling stacks (Apple), which fade out at the top and bottom by design. */
  function solve(box, inset, W, H, horizontalOnly) {
    const slack = 0.004, lo = inset - slack, hi = 1 - inset + slack;
    if (!box || (box.x0 >= lo && box.x1 <= hi && (horizontalOnly || (box.y0 >= lo && box.y1 <= hi)))) return null;
    const room = 1 - inset * 2, bw = box.x1 - box.x0, bh = box.y1 - box.y0;
    const k = Math.min(1, room / bw, horizontalOnly ? 1 : room / bh);
    const place = (a, size) => {
      const wanted = a + (size - size * k) / 2;
      return Math.min(Math.max(wanted, inset), 1 - inset - size * k);
    };
    return {
      k,
      x: (place(box.x0, bw) - box.x0 * k) * W,
      y: horizontalOnly ? H * (1 - k) / 2 : (place(box.y0, bh) - box.y0 * k) * H,
    };
  }

  function fit({ key, render, times, width, height, inset, horizontalOnly }) {
    if (!cache.has(key)) {
      cache.set(key, solve(measure(render, times, width, height), inset, width, height, horizontalOnly));
      if (cache.size > 400) cache.delete(cache.keys().next().value);
    }
    return cache.get(key);
  }
  const clear = () => cache.clear();
  /* Any control can change layout; fonts arriving late do too. */
  if (typeof document !== 'undefined') {
    ['input', 'change', 'click', 'pointerup'].forEach(type => document.addEventListener(type, clear, true));
    document.fonts?.addEventListener?.('loadingdone', clear);
  }
  window.kefeSafeFit = { fit, solve, clear, PAD };
})();
