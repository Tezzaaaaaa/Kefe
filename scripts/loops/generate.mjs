/**
 * Generates the ten bundled motion loops in `public/footage/loops/`.
 *
 * Every clip is drawn from scratch here — no stock footage — at 3840×2160,
 * 24 fps for six seconds. Each design is a pure function of a normalised phase
 * in [0, 1), so the last frame flows into the first with no cut point.
 *
 * Optional dev dependencies (not part of the app bundle):
 *   npm install --no-save @napi-rs/canvas @ffmpeg-installer/ffmpeg
 *
 * Usage:
 *   node scripts/loops/generate.mjs               # all ten loops
 *   node scripts/loops/generate.mjs ocean-caustics
 *   node scripts/loops/generate.mjs stills        # quick 960×540 JPEGs in the OS temp dir
 *
 * Outputs per loop: `<slug>-4k.webm` (VP9 master), `<slug>-preview.webm`
 * (960×540 card preview) and `<slug>-poster.jpg` (1280×720 poster frame).
 * Committed clips are the source of truth; this script is how to rebuild them.
 */
import { createCanvas } from '@napi-rs/canvas';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const W = 3840, H = 2160, FPS = 24, SECONDS = 6, FRAMES = FPS * SECONDS;
const OUT = path.join('public', 'footage', 'loops');
const MASTER_CRF = process.env.LOOP_CRF || '33';
const TAU = Math.PI * 2;

function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function rgba(c, a) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function withA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n>>16)&255},${(n>>8)&255},${n&255},${a})`; }

let grainTile = null;
function makeGrain() {
  const c = createCanvas(512, 512); const x = c.getContext('2d');
  const img = x.createImageData(512, 512);
  for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = v; img.data[i+1] = v; img.data[i+2] = v; img.data[i+3] = 255; }
  x.putImageData(img, 0, 0); return c;
}
function finish(ctx, phase, grain = 0.035, vignette = 0.55) {
  if (!grainTile) grainTile = makeGrain();
  const pat = ctx.createPattern(grainTile, 'repeat');
  ctx.save(); ctx.globalAlpha = grain; ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H); ctx.restore();
  const v = ctx.createRadialGradient(W/2, H/2, H*0.28, W/2, H/2, Math.max(W,H)*0.78);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${vignette})`);
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
function softRibbon(ctx, opts) {
  const { col, cx, width, topFn, bottom, alpha, phase, columns = 150, wobble = 0.02 } = opts;
  const step = width / columns;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < columns; i++) {
    const u = (i + 0.5) / columns;
    const x = cx - width / 2 + u * width + Math.sin(phase + u * 7) * width * wobble;
    const top = topFn(u);
    const feather = Math.pow(Math.sin(Math.PI * u), 1.35) * (0.65 + 0.35 * Math.sin(phase * 2 + u * 9));
    if (feather <= 0.001) continue;
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, rgba(col, 0));
    g.addColorStop(0.22, rgba(col, alpha * feather));
    g.addColorStop(0.62, rgba(col, alpha * feather * 0.55));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - step, top, step * 2.2, bottom - top);
  }
  ctx.restore();
}

function glow(ctx, x, y, r, colour, alpha, stop = 0.5) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(colour, alpha));
  g.addColorStop(stop, rgba(colour, alpha * 0.28));
  g.addColorStop(1, rgba(colour, 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

const designs = {
  'aurora-veil'(ctx, p) {
    const ph = p * TAU;
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#02040c'); base.addColorStop(0.55, '#05131f'); base.addColorStop(1, '#020509');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      const x = hash(i) * W, y = hash(i + 9) * H * 0.78;
      const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(ph * 2 + hash(i + 3) * 10));
      ctx.fillStyle = `rgba(210,235,255,${0.16 * tw})`;
      const s = 2 + hash(i + 5) * 2.5;
      ctx.fillRect(x, y, s, s);
    }
    const bands = [
      { col: [70, 255, 185], base: 0.26, amp: 0.16, top: 0.02, a: 0.5, off: 0, freq: 3.1 },
      { col: [55, 200, 255], base: 0.5, amp: 0.2, top: 0.08, a: 0.38, off: 1.9, freq: 2.6 },
      { col: [165, 110, 255], base: 0.75, amp: 0.14, top: 0.14, a: 0.3, off: 3.7, freq: 3.7 },
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const b of bands) {
      const topAt = (u) => H * (b.top + 0.075 * Math.sin(ph + u * b.freq * TAU + b.off) + 0.035 * Math.sin(ph * 2 + u * 6 + b.off * 2));
      const cx = W * (b.base + 0.05 * Math.sin(ph * 0.8 + b.off));
      const width = W * (0.3 + b.amp * 0.5);
      softRibbon(ctx, { col: b.col, cx, width, topFn: topAt, bottom: H * 0.92, alpha: b.a * 0.55, phase: ph + b.off, wobble: 0.004 });
      glow(ctx, cx, H * 0.45, width * 0.8, b.col, b.a * 0.28, 0.5);
    }
    ctx.restore();
    const horizon = ctx.createRadialGradient(W * 0.5, H * 1.05, 0, W * 0.5, H * 1.05, W * 0.55);
    horizon.addColorStop(0, 'rgba(40,150,150,0.35)');
    horizon.addColorStop(1, 'rgba(40,150,150,0)');
    ctx.fillStyle = horizon; ctx.fillRect(0, 0, W, H);
    finish(ctx, p);
  },
  'ocean-caustics'(ctx, p) {
    const ph = p * TAU;
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#062b38'); base.addColorStop(0.5, '#031826'); base.addColorStop(1, '#01070e');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    glow(ctx, W * 0.28, -H * 0.12, W * 0.65, [190, 245, 255], 0.5);
    for (let layer = 0; layer < 3; layer++) {
      const speed = 1 + layer * 0.5;
      for (let i = 0; i < 26; i++) {
        const drift = (i / 26 + p * 0.35 * speed + layer * 0.13) % 1;
        const x0 = (drift * 1.4 - 0.2) * W;
        ctx.beginPath();
        for (let k = 0; k <= 32; k++) {
          const u = k / 32;
          const x = x0 + u * W * 0.55;
          const y = H * (0.12 + u * 0.82 + 0.055 * Math.sin(u * 9 + ph * 2 * speed + i) + 0.03 * Math.sin(u * 21 - ph * 3));
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(185,248,255,${0.09 + layer * 0.025})`;
        ctx.lineWidth = 2 + layer * 3;
        ctx.stroke();
      }
    }
    for (let i = 0; i < 9; i++) {
      const q = (p * 1 + i / 9) % 1;
      const cx = W * (0.3 + 0.4 * hash(i)), cy = H * (0.35 + 0.4 * hash(i + 2));
      ctx.strokeStyle = `rgba(180,240,255,${0.055 * (1 - q)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 40 + q * W * 0.4, 14 + q * H * 0.1, 0.2, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    glow(ctx, W * 0.2, -H * 0.2, W * 0.5, [220, 255, 250], 0.18);
    finish(ctx, p, 0.02);
  },
  'silk-dunes'(ctx, p) {
    const ph = p * TAU;
    const base = ctx.createLinearGradient(0, 0, W, H);
    base.addColorStop(0, '#3b2038'); base.addColorStop(0.5, '#22142c'); base.addColorStop(1, '#0d0a16');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    glow(ctx, W * 0.82, H * 0.1, W * 0.5, [255, 190, 160], 0.3);
    const layers = [
      { y: 0.28, amp: 0.07, f: 1.1, col: ['#5a3560', '#2a1838'], a: 0.9, off: 0 },
      { y: 0.42, amp: 0.06, f: 1.5, col: ['#8a4a76', '#3a1f46'], a: 0.9, off: 1.2 },
      { y: 0.56, amp: 0.055, f: 1.9, col: ['#c76f86', '#6a3050'], a: 0.92, off: 2.4 },
      { y: 0.7, amp: 0.05, f: 2.3, col: ['#e8a292', '#8c4a55'], a: 0.94, off: 3.6 },
      { y: 0.84, amp: 0.045, f: 2.7, col: ['#f5c7ad', '#b06a5c'], a: 0.96, off: 4.8 },
    ];
    for (const L of layers) {
      ctx.beginPath();
      ctx.moveTo(-10, H * 1.1);
      for (let i = 0; i <= 100; i++) {
        const u = i / 100;
        const y = H * (L.y + L.amp * Math.sin(u * L.f * TAU + ph + L.off) + 0.02 * Math.sin(u * 9 - ph * 2 + L.off));
        ctx.lineTo(u * W, y);
      }
      ctx.lineTo(W + 10, H * 1.1); ctx.closePath();
      const g = ctx.createLinearGradient(0, H * (L.y - L.amp), 0, H * 1.1);
      g.addColorStop(0, withA(L.col[0], 0.95 * L.a));
      g.addColorStop(0.25, withA(L.col[0], 0.85 * L.a));
      g.addColorStop(1, withA(L.col[1], 0.98 * L.a));
      ctx.fillStyle = g; ctx.fill();
      // crest sheen
      ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const u = i / 100;
        const y = H * (L.y + L.amp * Math.sin(u * L.f * TAU + ph + L.off) + 0.02 * Math.sin(u * 9 - ph * 2 + L.off));
        if (i === 0) ctx.moveTo(u * W, y); else ctx.lineTo(u * W, y);
      }
      ctx.strokeStyle = withA('#ffe9d6', 0.35); ctx.lineWidth = 3; ctx.stroke();
    }
    finish(ctx, p);
  },
  'nebula-drift'(ctx, p) {
    const ph = p * TAU;
    const base = ctx.createLinearGradient(0, 0, W, H);
    base.addColorStop(0, '#04030c'); base.addColorStop(0.5, '#0a0718'); base.addColorStop(1, '#02040a');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const clouds = [
      { col: [120, 70, 255], r: 0.55, ax: 0.2, ay: 0.14, sx: 1, sy: 2, off: 0 },
      { col: [255, 70, 170], r: 0.42, ax: 0.3, ay: 0.12, sx: 2, sy: 1, off: 1.7 },
      { col: [40, 220, 220], r: 0.36, ax: 0.24, ay: 0.18, sx: 1, sy: 1, off: 3.1 },
      { col: [255, 170, 90], r: 0.28, ax: 0.32, ay: 0.2, sx: 2, sy: 2, off: 4.6 },
      { col: [90, 140, 255], r: 0.46, ax: 0.26, ay: 0.14, sx: 3, sy: 1, off: 5.4 },
    ];
    for (const c of clouds) {
      const x = W * (0.5 + c.ax * Math.sin(ph * c.sx + c.off));
      const y = H * (0.5 + c.ay * Math.cos(ph * c.sy + c.off * 1.3));
      glow(ctx, x, y, W * c.r * 1.1, c.col, 0.8, 0.4);
      glow(ctx, x, y, W * c.r * 0.3, [255, 245, 255], 0.16, 0.4);
    }
    ctx.restore();
    for (let i = 0; i < 380; i++) {
      const x = hash(i) * W, y = hash(i + 7) * H;
      const tw = 0.4 + 0.6 * Math.sin(ph * 2 + hash(i + 4) * 12);
      ctx.fillStyle = `rgba(240,244,255,${0.5 * Math.max(0, tw)})`;
      ctx.fillRect(x, y, 2 + hash(i + 2) * 3, 2 + hash(i + 2) * 3);
    }
    // dust lanes
    ctx.save(); ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 2; i++) {
      const x = W * (0.4 + 0.2 * Math.sin(ph + i * 2));
      const y = H * (0.55 + 0.12 * Math.cos(ph * 2 + i));
      const g = ctx.createRadialGradient(x, y, 0, x, y, W * 0.32);
      g.addColorStop(0, 'rgba(2,2,8,0.35)'); g.addColorStop(1, 'rgba(2,2,8,0)');
      ctx.fillStyle = g; ctx.fillRect(x - W * 0.4, y - W * 0.4, W * 0.8, W * 0.8);
    }
    ctx.restore();
    finish(ctx, p, 0.035, 0.32);
  },
  'liquid-chrome'(ctx, p) {
    const ph = p * TAU;
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#cfd6dc'); base.addColorStop(0.45, '#6d737b'); base.addColorStop(0.75, '#22262b'); base.addColorStop(1, '#05070a');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    const layers = [
      { y: 0.2, amp: 0.09, f: 1.2, off: 0, light: '#f4f8fb', dark: '#3a3f46' },
      { y: 0.38, amp: 0.08, f: 1.6, off: 1.3, light: '#e8eef5', dark: '#161a1f' },
      { y: 0.56, amp: 0.075, f: 2, off: 2.6, light: '#b9c3cd', dark: '#0c0f13' },
      { y: 0.74, amp: 0.06, f: 2.4, off: 3.9, light: '#8f99a4', dark: '#06080b' },
    ];
    for (const L of layers) {
      ctx.beginPath(); ctx.moveTo(-10, H * 1.1);
      const pts = [];
      for (let i = 0; i <= 120; i++) {
        const u = i / 120;
        const y = H * (L.y + L.amp * Math.sin(u * L.f * TAU + ph + L.off) + 0.03 * Math.sin(u * 11 - ph * 3 + L.off));
        pts.push([u * W, y]); ctx.lineTo(u * W, y);
      }
      ctx.lineTo(W + 10, H * 1.1); ctx.closePath();
      const g = ctx.createLinearGradient(0, H * (L.y - L.amp * 1.5), 0, H * 1.1);
      g.addColorStop(0, L.light); g.addColorStop(0.12, L.dark); g.addColorStop(0.3, L.light);
      g.addColorStop(0.55, L.dark); g.addColorStop(0.8, L.light); g.addColorStop(1, L.dark);
      ctx.fillStyle = g; ctx.fill();
      ctx.beginPath();
      pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3; ctx.stroke();
    }
    const sheen = ctx.createLinearGradient(0, 0, W, H);
    sheen.addColorStop(0, 'rgba(255,255,255,0.06)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(255,255,255,0.05)');
    ctx.fillStyle = sheen; ctx.fillRect(0, 0, W, H);
    finish(ctx, p, 0.025);
  },
  'golden-haze'(ctx, p) {
    const ph = p * TAU;
    const base = ctx.createLinearGradient(0, 0, W * 0.4, H);
    base.addColorStop(0, '#3a1c08'); base.addColorStop(0.45, '#1e0d04'); base.addColorStop(1, '#080402');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    glow(ctx, W * (0.55 + 0.05 * Math.sin(ph)), H * (0.28 + 0.03 * Math.cos(ph)), W * 0.55, [255, 200, 120], 0.55);
    for (let i = 0; i < 34; i++) {
      const speed = 1 + (i % 3);
      const x = W * ((hash(i) + 0.03 * Math.sin(ph * speed + i)) % 1);
      const y = H * ((hash(i + 11) + 0.02 * Math.cos(ph * speed + i * 2)) % 1);
      const r = W * (0.02 + hash(i + 5) * 0.07);
      const a = 0.1 + hash(i + 8) * 0.2;
      glow(ctx, x, y, r, [255, 200, 135], a, 0.22);
    }
    // anamorphic leak as a soft diagonal bloom
    for (let i = 0; i < 5; i++) {
      const u = i / 4;
      glow(ctx, W * (0.18 + u * 0.7), H * (0.2 + u * 0.12), W * 0.2, [255, 210, 150], 0.14, 0.45);
    }
    ctx.restore();
    finish(ctx, p, 0.03, 0.45);
  },
  'polar-night'(ctx, p) {
    const ph = p * TAU;
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#03060e'); base.addColorStop(0.55, '#081525'); base.addColorStop(1, '#02050a');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 300; i++) {
      const x = hash(i) * W, y = hash(i + 5) * H * 0.85;
      const tw = 0.3 + 0.7 * Math.max(0, Math.sin(ph * 3 + hash(i + 2) * 11));
      ctx.fillStyle = `rgba(220,235,255,${0.2 * tw})`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const ribbons = [
      { col: [70, 255, 210], y: 0.24, amp: 0.1, a: 0.45, f: 2.6, off: 0 },
      { col: [120, 130, 255], y: 0.34, amp: 0.08, a: 0.32, f: 3.2, off: 2.2 },
    ];
    for (const r of ribbons) {
      softRibbon(ctx, {
        col: r.col,
        cx: W * 0.5,
        width: W * 0.92,
        topFn: (u) => H * (r.y + r.amp * Math.sin(u * r.f * TAU + ph + r.off) + 0.03 * Math.sin(u * 14 - ph * 2)),
        bottom: H * 0.72,
        alpha: r.a * 0.5,
        phase: ph + r.off,
        wobble: 0.008,
      });
    }
    ctx.restore();
    glow(ctx, W * 0.78, H * 0.16, W * 0.14, [220, 235, 255], 0.35, 0.3);
    // mountains
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let i = 0; i <= 70; i++) {
      const u = i / 70;
      const y = H * (0.79 + 0.06 * Math.sin(u * 5 + 0.4) + 0.04 * Math.sin(u * 17 + 2) + 0.02 * Math.sin(u * 41));
      ctx.lineTo(u * W, y);
    }
    ctx.lineTo(W, H); ctx.closePath();
    ctx.fillStyle = 'rgba(7,14,24,0.9)'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let i = 0; i <= 70; i++) {
      const u = i / 70;
      const y = H * (0.9 + 0.035 * Math.sin(u * 9 + 2.4) + 0.02 * Math.sin(u * 23));
      ctx.lineTo(u * W, y);
    }
    ctx.lineTo(W, H); ctx.closePath();
    ctx.fillStyle = 'rgba(2,5,9,0.98)'; ctx.fill();
    // snow
    for (let i = 0; i < 240; i++) {
      const cycles = 1 + (i % 3);
      const y = ((hash(i + 3) + p * cycles) % 1) * H;
      const x = hash(i) * W + Math.sin(ph * 2 + i) * 18;
      const s = 2 + hash(i + 8) * 3;
      ctx.fillStyle = `rgba(235,245,255,${0.25 + hash(i + 6) * 0.4})`;
      ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
    }
    finish(ctx, p);
  },
  'ember-glow'(ctx, p) {
    const ph = p * TAU;
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#060302'); base.addColorStop(0.6, '#120603'); base.addColorStop(1, '#220a03');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    glow(ctx, W * 0.5, H * 1.02, W * 0.7, [255, 110, 35], 0.42, 0.5);
    glow(ctx, W * 0.5, H * 0.98, W * 0.3, [255, 180, 80], 0.22, 0.5);
    glow(ctx, W * 0.18, H * 1.08, W * 0.3, [255, 60, 20], 0.2);
    // smoke veils
    for (let i = 0; i < 5; i++) {
      const x = W * (0.2 + hash(i) * 0.6 + 0.06 * Math.sin(ph + i));
      const y = H * (0.3 + hash(i + 3) * 0.5);
      const g = ctx.createRadialGradient(x, y, 0, x, y, W * 0.3);
      g.addColorStop(0, 'rgba(10,4,2,0.35)'); g.addColorStop(1, 'rgba(10,4,2,0)');
      ctx.fillStyle = g; ctx.fillRect(x - W * 0.35, y - W * 0.35, W * 0.7, W * 0.7);
    }
    for (let i = 0; i < 340; i++) {
      const cycles = 1 + (i % 3);
      const rise = ((hash(i + 12) + p * cycles) % 1);
      const y = H * (1.02 - rise * 0.9);
      const x = hash(i) * W + Math.sin(ph * 2 + hash(i + 3) * TAU + rise * 6) * W * 0.02;
      const r = (3 + hash(i + 5) * 12) * (1 - rise * 0.45);
      const a = 0.5 * (0.4 + hash(i + 7)) * (1 - rise * 0.55);
      glow(ctx, x, y, r * 5, [255, 150 + hash(i) * 80, 50], a, 0.22);
      ctx.fillStyle = `rgba(255,${230 + Math.floor(hash(i + 9) * 25)},180,${Math.min(0.95, a * 2.4)})`;
      ctx.beginPath(); ctx.arc(x, y, Math.max(2, r * 0.45), 0, TAU); ctx.fill();
    }
    ctx.restore();
    finish(ctx, p);
  },
  'prism-mesh'(ctx, p) {
    const ph = p * TAU;
    const base = ctx.createLinearGradient(0, 0, W, H);
    base.addColorStop(0, '#05060c'); base.addColorStop(0.5, '#0b0a18'); base.addColorStop(1, '#03040a');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const blobs = [
      { col: [70, 225, 255], x: 0.24, y: 0.3, sx: 1, sy: 2, off: 0, r: 0.45, a: 0.32 },
      { col: [255, 70, 190], x: 0.76, y: 0.3, sx: 2, sy: 1, off: 1.6, r: 0.4, a: 0.3 },
      { col: [255, 185, 90], x: 0.68, y: 0.76, sx: 1, sy: 1, off: 3.2, r: 0.36, a: 0.26 },
      { col: [140, 90, 255], x: 0.28, y: 0.74, sx: 2, sy: 2, off: 4.4, r: 0.42, a: 0.28 },
      { col: [110, 255, 180], x: 0.5, y: 0.5, sx: 3, sy: 1, off: 5.8, r: 0.3, a: 0.2 },
    ];
    for (const b of blobs) {
      const x = W * (b.x + 0.08 * Math.sin(ph * b.sx + b.off));
      const y = H * (b.y + 0.1 * Math.cos(ph * b.sy + b.off));
      glow(ctx, x, y, W * b.r * 1.1, b.col, b.a * 1.7, 0.5);
    }
    const sweep = ctx.createLinearGradient(0, 0, W, H);
    sweep.addColorStop(0, 'rgba(255,255,255,0)');
    sweep.addColorStop(0.5 + 0.1 * Math.sin(ph), 'rgba(255,255,255,0.05)');
    sweep.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sweep; ctx.fillRect(0, 0, W, H);
    ctx.restore();
    finish(ctx, p, 0.03, 0.3);
  },
  'moonlit-ripple'(ctx, p) {
    const ph = p * TAU;
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#02060f'); base.addColorStop(0.5, '#061426'); base.addColorStop(1, '#020810');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    glow(ctx, W * 0.72, H * 0.2, W * 0.2, [210, 225, 255], 0.5, 0.2);
    ctx.fillStyle = 'rgba(235,242,255,0.85)';
    ctx.beginPath(); ctx.arc(W * 0.72, H * 0.2, W * 0.032, 0, TAU); ctx.fill();
    // moon reflection as stacked soft glows
    for (let i = 0; i < 14; i++) {
      const u = i / 13;
      ctx.save();
      ctx.translate(W * 0.72 + Math.sin(ph * 2 + i) * W * 0.01, H * (0.3 + u * 0.68));
      ctx.scale(0.28, 1);
      glow(ctx, 0, 0, H * (0.1 - u * 0.05), [190, 215, 255], 0.12 * (1 - u * 0.6), 0.4);
      ctx.restore();
    }
    for (let i = 0; i < 44; i++) {
      const u = i / 44;
      const y = H * (0.3 + u * 0.7);
      const amp = 2 + 8 * u;
      ctx.beginPath();
      for (let k = 0; k <= 60; k++) {
        const x = (k / 60) * W;
        const wy = y + amp * Math.sin((k / 60) * 12 + ph * (1 + u * 2) + i * 0.6);
        if (k === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
      }
      ctx.strokeStyle = `rgba(160,200,240,${0.05 + 0.07 * u})`;
      ctx.lineWidth = 1 + u * 2; ctx.stroke();
    }
    const cx = W * 0.36, cy = H * 0.58;
    for (let i = 0; i < 14; i++) {
      const q = (p * 2 + i / 14) % 1;
      ctx.strokeStyle = `rgba(190,220,255,${0.12 * (1 - q)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 30 + q * W * 0.42, 8 + q * H * 0.14, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    for (let i = 0; i < 340; i++) {
      const x = hash(i) * W, y = hash(i + 5) * H * 0.55;
      ctx.fillStyle = `rgba(220,235,255,${0.1 + 0.14 * Math.max(0, Math.sin(ph * 2 + hash(i + 2) * 9))})`;
      ctx.fillRect(x, y, 2, 2);
    }
    finish(ctx, p);
  },
};

function poster(name, phase) {
  const c = createCanvas(1280, 720); const x = c.getContext('2d');
  x.save(); x.scale(1280 / W, 720 / H); designs[name](x, phase); x.restore();
  fs.writeFileSync(`${OUT}/${name}-poster.jpg`, c.toBuffer('image/jpeg', 82));
}

async function encode(name) {
  const master = `${OUT}/${name}-4k.webm`;
  const ff = spawn(ffmpeg.path, ['-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
    '-an', '-c:v', 'libvpx-vp9', '-crf', MASTER_CRF, '-b:v', '0', '-row-mt', '1', '-cpu-used', '5', '-deadline', 'realtime',
    '-pix_fmt', 'yuv420p', master], { stdio: ['pipe', 'ignore', 'inherit'] });
  const canvas = createCanvas(W, H); const ctx = canvas.getContext('2d');
  const started = Date.now();
  for (let i = 0; i < FRAMES; i++) {
    designs[name](ctx, i / FRAMES);
    const data = ctx.getImageData(0, 0, W, H).data;
    if (!ff.stdin.write(Buffer.from(data.buffer, data.byteOffset, data.byteLength))) await once(ff.stdin, 'drain');
    if (i % 24 === 0) console.log(name, i, Math.round((Date.now() - started) / 1000) + 's');
  }
  ff.stdin.end();
  await once(ff, 'close');
  poster(name, 0);
  const pv = spawn(ffmpeg.path, ['-y', '-i', master, '-vf', 'scale=960:540:flags=lanczos', '-an', '-c:v', 'libvpx-vp9', '-crf', '35', '-b:v', '0', '-row-mt', '1', '-cpu-used', '5', '-deadline', 'realtime', '-pix_fmt', 'yuv420p', `${OUT}/${name}-preview.webm`], { stdio: ['ignore', 'ignore', 'inherit'] });
  await once(pv, 'close');
  console.log(name, 'done', fs.statSync(master).size, fs.statSync(`${OUT}/${name}-preview.webm`).size);
}

const args = process.argv.slice(2);
if (args[0] === 'stills') {
  for (const [name, draw] of Object.entries(designs)) {
    const c = createCanvas(960, 540); const x = c.getContext('2d');
    x.save(); x.scale(960 / W, 540 / H); draw(x, 0.32); x.restore();
    fs.writeFileSync(path.join(os.tmpdir(), `loop-${name}.jpg`), c.toBuffer('image/jpeg', 85));
  }
} else {
  const names = args.length ? args : Object.keys(designs);
  for (const n of names) await encode(n);
}
