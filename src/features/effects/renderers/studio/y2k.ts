/**
 * Y2K Lyric Logo Studio — the 26 exposed emblems from the supplied
 * "Kefe — Y2K Lyric Logo Studio (26 Emblems + FX)" canvas studio, converted
 * to native Kefe lyric treatments. Each emblem keeps its original palette,
 * geometry, shader/FX passes and per-emblem beat motion; the studio's
 * global backdrop/invert/sticker/motion/sub-caption controls become editor
 * controls, and its demo-audio kick becomes the frame audio bands.
 */
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { alignmentX } from '../../shared';
import {
  applyRisographGrain, clamp, drawBackdrop, drawConcaveStar4, drawMetalFlaredWord,
  drawRoundRectPath, drawSparkle4, drawStar5Path, drawSteppedExtrusion, drawStickerText,
  drawTaperedArc, drawTrackedLocal, drawUnitedLayerText, drawWireSphere, ensureFxSize,
  fitFontSize, getCachedNormalField, getFisheyeCanvas, makeChromeGradient, makeOffscreen,
  resolveFont, shadeAcidChromeField, updateHoloFoilTexture,
  type BackdropKind, type C,
} from './y2kShared';

interface E {
  unit: number; t: number; kick: number; energy: number;
  text: string; upper: string; lower: string; sub: string;
  invert: boolean; useSticker: boolean; ink: string; sticker: string; backdrop: BackdropKind;
}

type DrawFn = (g: C, e: E) => void;

interface Def { srcId: string; name: string; num: string; defaultSub: string; fontStack: string; draw: DrawFn; }

const MONO_RISO = new Set(['netwrkz']);
const DROP_SHADOW = new Set(['krypton-orbit', 'cyber-studio', 'acid-smiley', 'gcl-race', 'billion-bucks', 's-target']);

/* Per-emblem studio motion (tx/ty/rot/sx/sy from kt/kk). */
function motionFor(id: string, kt: number, kk: number, unit: number): { tx: number; ty: number; rot: number; sx: number; sy: number } {
  let tx = 0; let ty = 0; let rot = 0; let sx = 1; let sy = 1;
  switch (id) {
    case 'krypton-orbit': ty = Math.sin(kt * 1.8) * unit * 0.014; rot = Math.sin(kt * 0.9) * 0.016; sx = sy = 1 + kk * 0.032; break;
    case 'cyber-studio': rot = kk > 0.35 ? -0.025 * kk : 0; tx = Math.sin(kt * 2.4) * unit * 0.008; sx = 1 + kk * 0.04; sy = 1 - kk * 0.015; break;
    case 'acrux-serif': sx = sy = 1 + Math.sin(kt * 1.4) * 0.018 + kk * 0.025; rot = Math.sin(kt * 0.85) * 0.018; break;
    case 'xenon-oval': tx = Math.sin(kt * 2.2) * unit * 0.016; sx = sy = 1 + kk * 0.03; break;
    case 'acid-smiley': ty = Math.sin(kt * 1.6) * unit * 0.016; sx = sy = 1 + kk * 0.028; break;
    case 'laser-horizon': ty = Math.sin(kt * 2.1) * unit * 0.009; sx = sy = 1 + kk * 0.035; break;
    case 'warehouse-strobe': tx = Math.sin(kt * 2.4) * unit * 0.014 + kk * unit * 0.012; sx = 1 + kk * 0.032; break;
    case 'jonda-metal': { const thump = kk > 0.4 ? Math.sin(kt * 62) * kk * unit * 0.010 : 0; tx = thump; sx = sy = 1 + kk * 0.068; break; }
    case 'adp-oval': rot = Math.sin(kt * 1.55) * 0.032; ty = Math.cos(kt * 1.55) * unit * 0.010; break;
    case 'gcl-race': rot = -0.015 + Math.sin(kt * 2.0) * 0.018; tx = Math.sin(kt * 2.0) * unit * 0.014 + kk * unit * 0.010; break;
    case 'billion-bucks': sx = sy = 1 + kk * 0.055; ty = -kk * unit * 0.014 + Math.sin(kt * 1.8) * unit * 0.008; break;
    case 's-target': sx = sy = 1 + Math.sin(kt * 1.5) * 0.016 - kk * 0.02; break;
    case 'hyper-flare': sx = sy = 1 + kk * 0.025; ty = Math.sin(kt * 1.6) * unit * 0.008; break;
    case 'netwrkz': sx = 1 + Math.sin(kt * 2.1) * 0.022 + kk * 0.038; sy = 1 + kk * 0.022; break;
    case 'redline': tx = Math.sin(kt * 3.0) * unit * 0.012 + kk * unit * 0.012; rot = -0.012 - kk * 0.022; break;
    case 'discoceria': ty = Math.sin(kt * 1.6) * unit * 0.012; sx = sy = 1 + kk * 0.035; break;
    case 'csp-globe': ty = Math.sin(kt * 1.35) * unit * 0.012; sx = sy = 1 + kk * 0.032; break;
    case 'liquid-chrome': case 'holographic-foil': ty = Math.sin(kt * 1.3) * unit * 0.011; sx = sy = 1 + kk * 0.028; break;
    case 'acid-melt': sx = 1 + Math.sin(kt * 1.25) * 0.018 + kk * 0.022; sy = 1 - Math.sin(kt * 1.25) * 0.016 + kk * 0.018; ty = Math.sin(kt * 1.0) * unit * 0.012; break;
    case 'lcd-matrix': ty = Math.sin(kt * 1.1) * unit * 0.005; sx = sy = 1 + kk * 0.014; break;
    case 'tdr-tech': tx = kk > 0.45 ? Math.sin(kt * 48) * kk * unit * 0.006 : 0; sx = sy = 1 + kk * 0.022; break;
    case 'fisheye-sphere': ty = Math.sin(kt * 1.45) * unit * 0.015; sx = 1 + Math.sin(kt * 1.45) * 0.018 + kk * 0.035; break;
    case 'aqua-gel': ty = Math.sin(kt * 1.65) * unit * 0.018; sx = 1 + kk * 0.026; sy = 1 + kk * 0.018; break;
    case 'gothic-chrome': ty = Math.sin(kt * 1.15) * unit * 0.012; sx = sy = 1 + kk * 0.028; break;
    case 'rave-hazard': rot = Math.sin(kt * 2.2) * 0.012; sx = sy = 1 + kk * 0.042; break;
    default: ty = Math.sin(kt * 1.35) * unit * 0.011; sx = sy = 1 + kk * 0.04;
  }
  return { tx, ty, rot, sx, sy };
}

const DEFS: Def[] = [
  {
    srcId: 'netwrkz', name: 'NETWRKZ', num: '07', defaultSub: 'NETWORK',
    fontStack: '"Syncopate", "Orbitron", sans-serif',
    draw(g, e) {
      const { unit, t, kick, upper, ink, sticker, useSticker } = e;
      const fs = fitFontSize(g, upper, unit * 0.82, '700', '', '"Syncopate", "Orbitron", sans-serif', unit * 0.132, unit * 0.044);
      drawStickerText(g, upper, 0, 0, resolveFont('700', '', fs, '"Syncopate", "Orbitron", sans-serif'), ink, sticker, sticker, 0, useSticker ? unit * 0.022 : 0, useSticker);
      drawSparkle4(g, unit * 0.16, 0, unit * (0.042 + kick * 0.015), t * 0.6, sticker, ink, unit * 0.010);
    },
  },
  {
    srcId: 'redline', name: 'REDLINE', num: '09', defaultSub: 'MOTORSPORT  /  PERFORMANCE',
    fontStack: '"Barlow Condensed", "Teko", "Oxanium", sans-serif',
    draw(g, e) {
      const { unit, t, kick, upper, sub } = e;
      const red = '#f1263d';
      const w = unit * 0.94; const h = unit * 0.39;
      const left = -w * 0.5; const top = -h * 0.5;
      g.save();
      // A compact race-number panel: hard chamfers, layered rails and a
      // single clean wordmark keep the treatment legible at every preview size.
      g.beginPath();
      g.moveTo(left, top + h * 0.12); g.lineTo(left + w * 0.055, top);
      g.lineTo(w * 0.91, top); g.lineTo(w * 0.5, top + h * 0.22);
      g.lineTo(w * 0.455, top + h); g.lineTo(left, top + h);
      g.lineTo(left + w * 0.035, top + h * 0.52); g.closePath();
      const plate = g.createLinearGradient(0, top, 0, top + h);
      plate.addColorStop(0, '#ff5368'); plate.addColorStop(0.42, '#ed1735'); plate.addColorStop(1, '#a90820');
      g.fillStyle = plate; g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.72)'; g.lineWidth = unit * 0.004; g.stroke();
      // Bright race-red plate with a clean white upper rail and dark telemetry trim.
      g.fillStyle = '#ffffff'; g.fillRect(left + unit * 0.012, top + unit * 0.025, w * 0.78, unit * 0.008);
      g.fillStyle = 'rgba(35,0,8,0.34)'; g.fillRect(left + unit * 0.012, top + unit * 0.045, w * 0.78, unit * 0.0025);
      // Dark number panel provides contrast against the red body.
      g.beginPath(); g.moveTo(left + unit * 0.014, top + h * 0.19);
      g.lineTo(left + w * 0.205, top + h * 0.19); g.lineTo(left + w * 0.17, top + h * 0.84);
      g.lineTo(left + unit * 0.014, top + h * 0.84); g.closePath();
      g.fillStyle = '#171a21'; g.fill();
      g.fillStyle = '#fff'; g.font = resolveFont('900', '', unit * 0.065, '"Barlow Condensed", sans-serif');
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('09', left + w * 0.105, top + h * 0.51);
      // Tight italic wordmark, optically centred in the available lane.
      const tx = w * 0.105; const tw = w * 0.69;
      const fs = fitFontSize(g, upper, tw, '900', 'italic', '"Barlow Condensed", "Teko", "Oxanium", sans-serif', unit * 0.205, unit * 0.052);
      g.save(); g.translate(tx, top + h * 0.51); g.transform(1, -0.012, -0.075, 1, 0, 0);
      g.font = resolveFont('900', 'italic', fs, '"Barlow Condensed", "Teko", "Oxanium", sans-serif');
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.shadowColor = 'rgba(255,30,58,0.78)'; g.shadowBlur = unit * (0.012 + kick * 0.022);
      g.lineWidth = unit * 0.026; g.strokeStyle = '#050609'; g.strokeText(upper, 0, 0);
      const wordGrad = g.createLinearGradient(0, -fs * 0.55, 0, fs * 0.55);
      wordGrad.addColorStop(0, '#ffffff'); wordGrad.addColorStop(0.62, '#f2f3f5'); wordGrad.addColorStop(1, '#b9bec7');
      g.fillStyle = wordGrad; g.fillText(upper, 0, 0);
      g.shadowBlur = 0; g.strokeStyle = '#ff2948'; g.lineWidth = unit * 0.0025; g.strokeText(upper, 0, 0);
      g.restore();
      // Directional speed marks live in the plate margin, never over the title.
      for (let i = 0; i < 3; i++) {
        const x = left + w * (0.28 + i * 0.025);
        g.beginPath(); g.moveTo(x, top + h * 0.79); g.lineTo(x + unit * 0.018, top + h * 0.91);
        g.strokeStyle = i === 0 ? '#fff' : red; g.lineWidth = unit * 0.0035; g.stroke();
      }
      const caption = (sub || 'MOTORSPORT / PERFORMANCE').toUpperCase();
      g.font = resolveFont('700', '', unit * 0.021, '"Oxanium", sans-serif');
      g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillStyle = '#d6d7db';
      g.fillText(caption, w * 0.455, top + h * 0.94, w * 0.58);
      // Moving rev marker.
      const rev = left + w * (0.28 + 0.43 * (0.5 + 0.5 * Math.sin(t * 2.1)));
      g.fillStyle = red; g.fillRect(rev, top + h * 0.91, w * 0.045, unit * 0.006);
      g.restore();
    },
  },
  {
    srcId: 'discoceria', name: 'Discoceria', num: '21', defaultSub: 'THE NIGHT IS YOURS',
    fontStack: '"Syne", "Bungee", "Orbitron", sans-serif',
    draw(g, e) {
      const { unit, t, kick, energy, upper, sub } = e;
      const r = unit * (0.145 + kick * 0.006);
      // Club-light rays sit behind a single, crisp mirror ball.
      g.save(); g.translate(0, -unit * 0.17);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + t * 0.08;
        g.beginPath(); g.moveTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1);
        g.lineTo(Math.cos(a) * r * (2.1 + 0.12 * Math.sin(t * 1.7 + i)), Math.sin(a) * r * (2.1 + 0.12 * Math.sin(t * 1.7 + i)));
        g.strokeStyle = ['rgba(255,76,205,.52)','rgba(77,220,255,.46)','rgba(255,220,112,.40)'][i % 3];
        g.lineWidth = unit * 0.004; g.stroke();
      }
      const halo = g.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.05, 0, 0, r * 2.0);
      halo.addColorStop(0, 'rgba(255,255,255,0.32)'); halo.addColorStop(0.42, 'rgba(158,111,255,0.18)'); halo.addColorStop(1, 'rgba(158,111,255,0)');
      g.fillStyle = halo; g.beginPath(); g.arc(0, 0, r * 2, 0, Math.PI * 2); g.fill();
      drawWireSphere(g, 0, 0, r, t * (0.9 + energy * 0.55), 0.30, '#211b35', '#e9e3ff', unit * 0.007, [-0.72,-0.46,-0.2,0.08,0.36,0.64], 12, false);
      g.beginPath(); g.arc(0, 0, r * 1.08, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = unit * 0.004; g.stroke();
      // Four moving specular tiles.
      for (let i = 0; i < 4; i++) {
        const a = t * 0.8 + i * Math.PI / 2;
        g.beginPath(); g.arc(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, unit * (0.009 + kick * 0.003), 0, Math.PI * 2);
        g.fillStyle = '#fff'; g.fill();
      }
      g.restore();
      // Stacked club wordmark with deliberate hierarchy.
      const fam = '"Syne", "Bungee", sans-serif';
      const fs = fitFontSize(g, upper, unit * 0.86, '900', '', fam, unit * 0.128, unit * 0.045);
      g.save(); g.font = resolveFont('900', '', fs, fam); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(181,121,255,0.42)'; g.shadowBlur = unit * (0.014 + kick * 0.018);
      g.lineJoin = 'round'; g.strokeStyle = '#181321'; g.lineWidth = unit * 0.032; g.strokeText(upper, 0, unit * 0.075);
      const grad = g.createLinearGradient(0, unit * 0.01, 0, unit * 0.15);
      grad.addColorStop(0, '#fff'); grad.addColorStop(0.45, '#e7d8ff'); grad.addColorStop(1, '#a78bfa');
      g.fillStyle = grad; g.fillText(upper, 0, unit * 0.075); g.shadowBlur = 0;
      const label = (sub || 'THE NIGHT IS YOURS').toUpperCase();
      g.font = resolveFont('800', '', unit * 0.026, '"Oxanium", sans-serif');
      const labelW = Math.min(unit * 0.62, g.measureText(label).width + unit * 0.06);
      drawRoundRectPath(g, -labelW / 2, unit * 0.175, labelW, unit * 0.052, unit * 0.026);
      g.fillStyle = '#1b1726'; g.fill(); g.strokeStyle = '#a98bff'; g.lineWidth = unit * 0.0035; g.stroke();
      g.fillStyle = '#f6efff'; g.textAlign = 'center'; g.fillText(label, 0, unit * 0.201);
      g.restore();
    },
  },
  {
    srcId: 'csp-globe', name: 'CSP Globe', num: '33', defaultSub: 'GLOBAL CREATIVE NETWORK',
    fontStack: '"Michroma", "Orbitron", "Oxanium", sans-serif',
    draw(g, e) {
      const { unit, t, kick, energy, upper, sub } = e;
      const r = unit * (0.155 + kick * 0.004);
      // Orbital grid, illuminated meridians and a moving satellite node.
      g.save(); g.translate(0, -unit * 0.17);
      const glow = g.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.04, 0, 0, r * 1.9);
      glow.addColorStop(0, 'rgba(81,218,255,0.26)'); glow.addColorStop(1, 'rgba(81,218,255,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(0, 0, r * 1.9, 0, Math.PI * 2); g.fill();
      drawWireSphere(g, 0, 0, r, t * (0.38 + energy * 0.72), 0.48, '#0c2639', '#aeeaff', unit * 0.006, [-0.76,-0.54,-0.30,0,0.30,0.54,0.76], 14, false);
      g.beginPath(); g.arc(0, 0, r * 1.04, 0, Math.PI * 2); g.strokeStyle = '#d9f8ff'; g.lineWidth = unit * 0.004; g.stroke();
      g.save(); g.rotate(-0.28);
      g.beginPath(); g.ellipse(0, 0, r * 1.72, r * 0.54, 0, 0, Math.PI * 2);
      g.strokeStyle = '#3bd7ff'; g.lineWidth = unit * 0.008; g.stroke();
      const a = t * 0.92;
      g.beginPath(); g.arc(Math.cos(a) * r * 1.72, Math.sin(a) * r * 0.54, unit * (0.012 + kick * 0.003), 0, Math.PI * 2);
      g.fillStyle = '#fff'; g.shadowColor = '#39d8ff'; g.shadowBlur = unit * 0.03; g.fill(); g.shadowBlur = 0;
      g.restore(); g.restore();
      const fam = '"Michroma", "Orbitron", sans-serif';
      const fs = fitFontSize(g, upper, unit * 0.86, '800', '', fam, unit * 0.108, unit * 0.038);
      g.save(); g.font = resolveFont('800', '', fs, fam); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.strokeStyle = '#07131e'; g.lineWidth = unit * 0.034; g.strokeText(upper, 0, unit * 0.075);
      const grad = g.createLinearGradient(0, unit * 0.015, 0, unit * 0.14);
      grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.46, '#9beaff'); grad.addColorStop(1, '#3a9ec4');
      g.fillStyle = grad; g.fillText(upper, 0, unit * 0.075);
      g.fillStyle = '#6ddcf8'; g.font = resolveFont('700', '', unit * 0.024, '"Orbitron", sans-serif');
      const label = (sub || 'GLOBAL CREATIVE NETWORK').toUpperCase();
      const track = Math.min(unit * 0.012, unit * 0.7 / Math.max(1, label.length));
      drawTrackedLocal(g, label, 0, unit * 0.18, track, '#b9efff', null, 0);
      g.restore();
    },
  },
  {
    srcId: 'liquid-chrome', name: 'Liquid Chrome', num: '34', defaultSub: 'LIQUID METAL',
    fontStack: '"Orbitron", "Syncopate", sans-serif',
    draw(g, e) {
      const { unit, t, kick, upper, invert, ink: _ink, sticker, useSticker } = e;
      void _ink;
      const fam = '"Orbitron", "Syncopate", sans-serif';
      const fs = fitFontSize(g, upper, unit * 0.78, '900', 'italic', fam, unit * 0.172, unit * 0.052);
      const fontStr = resolveFont('900', 'italic', fs, fam);
      const boxW = unit * 0.96; const boxH = unit * 0.44;
      const { rw, rh } = ensureFxSize(boxW, boxH);
      const off = makeOffscreen(rw, rh);
      if (off) {
        const fx = off.ctx;
        fx.save(); fx.setTransform(1, 0, 0, 1, 0, 0); fx.clearRect(0, 0, rw, rh);
        fx.translate(rw / 2, rh / 2); fx.scale(rw / boxW, rh / boxH);
        fx.transform(1, -0.02, -0.10, 1, 0, 0);
        fx.font = fontStr; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.lineJoin = 'round'; fx.lineCap = 'round';
        const hSpan = fs * 0.52;
        fx.fillStyle = makeChromeGradient(fx, hSpan, t, kick, invert);
        fx.fillText(upper, 0, 0);
        fx.globalCompositeOperation = 'source-atop';
        fx.beginPath();
        fx.moveTo(-unit * 0.5, unit * 0.01 + Math.sin(t * 1.4) * unit * 0.01);
        fx.bezierCurveTo(-unit * 0.16, -unit * 0.025 + Math.cos(t * 1.1) * unit * 0.015, unit * 0.16, unit * 0.04 + Math.sin(t * 1.2) * unit * 0.015, unit * 0.5, -unit * 0.005);
        fx.lineTo(unit * 0.5, unit * 0.25); fx.lineTo(-unit * 0.5, unit * 0.25); fx.closePath();
        const lowerWave = fx.createLinearGradient(0, -unit * 0.02, 0, hSpan);
        lowerWave.addColorStop(0.0, 'rgba(20, 22, 30, 0.72)'); lowerWave.addColorStop(0.18, 'rgba(130, 138, 158, 0.36)');
        lowerWave.addColorStop(0.62, 'rgba(240, 226, 236, 0.42)'); lowerWave.addColorStop(1.0, 'rgba(90, 96, 114, 0.38)');
        fx.fillStyle = lowerWave; fx.fill();
        fx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; fx.lineWidth = unit * 0.012; fx.strokeText(upper, -unit * 0.003, -unit * 0.005);
        const sheenPos = ((t * 0.40 + kick * 0.08) % 1.5) - 0.75;
        const sheenX = sheenPos * unit * 0.95;
        const sheen = fx.createLinearGradient(sheenX - unit * 0.11, -hSpan, sheenX + unit * 0.11, hSpan);
        sheen.addColorStop(0.0, 'rgba(255,255,255,0)'); sheen.addColorStop(0.5, `rgba(255,255,255,${(0.52 + kick * 0.28).toFixed(2)})`); sheen.addColorStop(1.0, 'rgba(255,255,255,0)');
        fx.fillStyle = sheen; fx.fillRect(-unit * 0.55, -unit * 0.25, unit * 1.1, unit * 0.5);
        fx.restore();
      }
      g.save(); g.font = fontStr; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.save(); g.transform(1, -0.02, -0.10, 1, 0, unit * 0.018); g.fillStyle = 'rgba(18, 17, 26, 0.30)'; g.fillText(upper, 0, 0); g.restore();
      g.save(); g.transform(1, -0.02, -0.10, 1, 0, 0); g.globalAlpha = 0.36; g.lineWidth = unit * 0.016;
      g.strokeStyle = '#3ef0ff'; g.strokeText(upper, -unit * 0.0055, -unit * 0.002);
      g.strokeStyle = '#ff44c8'; g.strokeText(upper, unit * 0.0055, unit * 0.002); g.restore();
      g.save(); g.transform(1, -0.02, -0.10, 1, 0, 0);
      if (useSticker) { g.strokeStyle = sticker; g.lineWidth = unit * 0.056; g.strokeText(upper, 0, 0); }
      g.strokeStyle = '#1c1b22'; g.lineWidth = unit * 0.024; g.strokeText(upper, 0, 0); g.restore();
      if (off) g.drawImage(off.canvas, -boxW / 2, -boxH / 2, boxW, boxH);
      else { g.save(); g.transform(1, -0.02, -0.10, 1, 0, 0); g.fillStyle = '#c8d4e6'; g.fillText(upper, 0, 0); g.restore(); }
      const tw1 = 0.78 + 0.34 * Math.sin(t * 3.5) + kick * 0.42;
      const tw2 = 0.72 + 0.30 * Math.cos(t * 2.8) + kick * 0.36;
      drawSparkle4(g, -unit * 0.30, -unit * 0.082, unit * 0.056 * tw1, t * 0.22, '#ffffff', '#1c1b22', unit * 0.011);
      drawSparkle4(g, unit * 0.31, -unit * 0.068, unit * 0.036 * tw2, -t * 0.25, '#f0f5ff', '#1c1b22', unit * 0.009);
      drawSparkle4(g, unit * 0.04, -unit * 0.092, unit * 0.026 * tw1, t * 0.35, '#ffffff', null, 0);
      g.restore();
    },
  },
  {
    srcId: 'holographic-foil', name: 'Holo Foil', num: '35', defaultSub: 'IRIDESCENT',
    fontStack: '"Zen Dots", "Bungee", "Orbitron", sans-serif',
    draw(g, e) {
      const { unit, t, kick, upper, invert, ink, sticker, useSticker } = e;
      const fam = '"Zen Dots", "Bungee", "Orbitron", sans-serif';
      const fs = fitFontSize(g, upper, unit * 0.76, '400', '', fam, unit * 0.158, unit * 0.048);
      const fontStr = resolveFont('400', '', fs, fam);
      const boxW = unit * 0.94; const boxH = unit * 0.42;
      const { rw, rh } = ensureFxSize(boxW, boxH);
      const off = makeOffscreen(rw, rh);
      if (off) {
        const fx = off.ctx;
        fx.save(); fx.setTransform(1, 0, 0, 1, 0, 0); fx.clearRect(0, 0, rw, rh);
        fx.translate(rw / 2, rh / 2); fx.scale(rw / boxW, rh / boxH);
        fx.font = fontStr; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.lineJoin = 'round'; fx.lineCap = 'round';
        fx.fillStyle = '#fff'; fx.fillText(upper, 0, 0);
        fx.globalCompositeOperation = 'source-in';
        const tex = updateHoloFoilTexture(t, kick, invert);
        if (tex) fx.drawImage(tex, -boxW / 2, -boxH / 2, boxW, boxH);
        fx.globalCompositeOperation = 'source-atop';
        fx.save(); fx.rotate(-0.62);
        const sx = ((t * 0.34) % 1.4 - 0.7) * unit;
        fx.fillStyle = 'rgba(255, 255, 255, 0.36)'; fx.fillRect(sx - unit * 0.032, -unit * 0.45, unit * 0.028, unit * 0.9);
        fx.fillStyle = 'rgba(255, 255, 255, 0.22)'; fx.fillRect(sx + unit * 0.018, -unit * 0.45, unit * 0.012, unit * 0.9);
        fx.restore();
        fx.strokeStyle = 'rgba(255,255,255,0.68)'; fx.lineWidth = unit * 0.012; fx.strokeText(upper, -unit * 0.002, -unit * 0.004);
        fx.restore();
      }
      g.save(); g.font = fontStr; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.save(); g.shadowColor = invert ? 'rgba(130, 100, 255, 0.48)' : 'rgba(255, 130, 220, 0.46)'; g.shadowBlur = unit * (0.045 + kick * 0.02);
      g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillText(upper, 0, 0); g.restore();
      if (useSticker) {
        g.strokeStyle = ink; g.lineWidth = unit * 0.074; g.strokeText(upper, 0, unit * 0.006);
        g.strokeStyle = sticker; g.lineWidth = unit * 0.048; g.strokeText(upper, 0, 0);
      }
      g.strokeStyle = '#1c1b22'; g.lineWidth = unit * 0.018; g.strokeText(upper, 0, 0);
      if (off) g.drawImage(off.canvas, -boxW / 2, -boxH / 2, boxW, boxH);
      else { g.fillStyle = '#d9c8ff'; g.fillText(upper, 0, 0); }
      const g1 = 0.84 + 0.28 * Math.sin(t * 3.1) + kick * 0.34;
      const g2 = 0.84 + 0.28 * Math.cos(t * 2.6) + kick * 0.34;
      drawSparkle4(g, -unit * 0.31, -unit * 0.095, unit * 0.058 * g1, t * 0.2, '#ffffff', '#1c1b22', unit * 0.011);
      drawSparkle4(g, unit * 0.32, unit * 0.085, unit * 0.046 * g2, -t * 0.25, '#ffffff', '#1c1b22', unit * 0.010);
      g.restore();
    },
  },
  {
    srcId: 'acid-melt', name: 'Acid Melt', num: '37', defaultSub: 'LIQUID ACID',
    fontStack: '"Unbounded", "Syne", sans-serif',
    draw(g, e) {
      const { unit, t, kick, upper } = e;
      const fam = '"Unbounded", "Syne", sans-serif';
      const fs = fitFontSize(g, upper, unit * 0.84, '900', '', fam, unit * 0.195, unit * 0.052);
      const font = resolveFont('900', '', fs, fam);
      const y = -unit * 0.018;
      g.save(); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'round';
      const measured = g.measureText(upper).width;
      // Build one connected liquid silhouette: the drips overlap the glyph
      // baseline instead of hanging below it as separate decorations.
      g.shadowColor = 'rgba(145,255,0,0.58)'; g.shadowBlur = unit * (0.022 + kick * 0.022);
      g.lineWidth = unit * 0.048; g.strokeStyle = '#10170a'; g.strokeText(upper, 0, y + unit * 0.012);
      g.fillStyle = '#10170a'; g.fillText(upper, 0, y + unit * 0.012);
      const dripCount = Math.max(4, Math.min(7, Math.ceil(upper.length * 0.48)));
      const dripBase = y + fs * 0.325;
      for (let i = 0; i < dripCount; i++) {
        const fraction = (i + 0.5) / dripCount;
        const x = -measured * 0.40 + measured * 0.80 * fraction;
        const pulse = 0.5 + 0.5 * Math.sin(t * 1.18 + i * 1.61);
        const dropH = unit * (0.045 + pulse * 0.070 + kick * 0.022);
        const dropW = unit * (0.010 + (i % 3) * 0.004);
        const rootY = dripBase - unit * 0.012;
        g.beginPath();
        g.moveTo(x - dropW, rootY);
        g.bezierCurveTo(x - dropW * 0.95, rootY + dropH * 0.28, x - dropW * 0.52, rootY + dropH * 0.82, x, rootY + dropH);
        g.bezierCurveTo(x + dropW * 0.52, rootY + dropH * 0.82, x + dropW * 0.95, rootY + dropH * 0.28, x + dropW, rootY);
        g.closePath();
        const dropGrad = g.createLinearGradient(x - dropW, rootY, x + dropW, rootY + dropH);
        dropGrad.addColorStop(0, '#dfff65'); dropGrad.addColorStop(0.48, '#83d500'); dropGrad.addColorStop(1, '#4c8500');
        g.fillStyle = dropGrad; g.fill();
        g.strokeStyle = '#547f08'; g.lineWidth = unit * 0.0025; g.stroke();
      }
      // Main face: acid-lime enamel with a darker lower meniscus.
      g.strokeStyle = '#557f08'; g.lineWidth = unit * 0.018; g.strokeText(upper, 0, y);
      const grad = g.createLinearGradient(0, y - fs * 0.58, 0, y + fs * 0.58);
      grad.addColorStop(0, '#f5ffbd'); grad.addColorStop(0.16, '#d6ff4a');
      grad.addColorStop(0.43, '#83d900'); grad.addColorStop(0.62, '#c9f53a');
      grad.addColorStop(0.86, '#6cae00'); grad.addColorStop(1, '#eaff88');
      g.fillStyle = grad; g.fillText(upper, 0, y);
      // Restrained inner highlight and a travelling wet reflection.
      g.save(); g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,255,220,0.18)';
      g.fillText(upper, -unit * 0.001, -unit * 0.004);
      const sweepX = ((t * 0.16) % 1.35 - 0.65) * unit;
      const shine = g.createLinearGradient(sweepX - unit * 0.09, -fs, sweepX + unit * 0.09, fs);
      shine.addColorStop(0, 'rgba(255,255,255,0)'); shine.addColorStop(0.46, 'rgba(255,255,255,0.04)');
      shine.addColorStop(0.5, 'rgba(255,255,255,0.62)'); shine.addColorStop(0.54, 'rgba(255,255,255,0.03)');
      shine.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = shine; g.fillText(upper, 0, y);
      g.restore();
      // Small specular beads finish the lowest drops without adding clutter.
      for (let i = 0; i < dripCount; i++) {
        const fraction = (i + 0.5) / dripCount;
        const x = -measured * 0.40 + measured * 0.80 * fraction;
        const pulse = 0.5 + 0.5 * Math.sin(t * 1.18 + i * 1.61);
        const dropH = unit * (0.045 + pulse * 0.070 + kick * 0.022);
        const dropW = unit * (0.010 + (i % 3) * 0.004);
        g.beginPath(); g.ellipse(x - dropW * 0.22, dripBase + dropH * 0.68, dropW * 0.18, dropH * 0.10, -0.4, 0, Math.PI * 2);
        g.fillStyle = 'rgba(255,255,220,0.72)'; g.fill();
      }
      g.restore();
    },
  },
  {
    srcId: 'krypton-orbit', name: 'Krypton Orbit', num: '38', defaultSub: 'ORBIT',
    fontStack: '"Fredoka", "Nunito", "Rubik", sans-serif',
    draw(g, e) {
      const { unit, t, kick, lower, invert, useSticker } = e;
      const rx = unit * 0.42; const ry = unit * 0.142;
      const tilt = 0.25 + Math.sin(t * 1.1) * 0.03;
      const orbCol = invert ? '#2fa5ff' : '#e84855';
      const rimCol = invert ? '#e84855' : '#2fa5ff';
      const blk = '#0d0d10';
      const fFam = '"Fredoka", "Nunito", "Rubik", sans-serif';
      const fs = fitFontSize(g, lower, unit * 0.70, '800', '', fFam, unit * 0.195, unit * 0.06);
      const items = [{ text: lower, font: resolveFont('800', '', fs, fFam), track: -fs * 0.025 }];
      g.save(); g.rotate(tilt);
      g.beginPath(); g.ellipse(0, 0, rx, ry, 0, Math.PI, Math.PI * 2);
      g.strokeStyle = orbCol; g.lineWidth = unit * 0.014; g.lineCap = 'round'; g.stroke();
      g.restore();
      if (useSticker) drawUnitedLayerText(g, items, rimCol, unit * 0.088, rimCol);
      drawUnitedLayerText(g, items, blk, unit * 0.042, blk);
      drawUnitedLayerText(g, items, null, 0, '#ffffff');
      g.save(); g.rotate(tilt);
      g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI);
      g.strokeStyle = orbCol; g.lineWidth = unit * 0.014; g.stroke();
      const speed = 0.45 + kick * 0.25;
      for (const baseA of [-2.05, 0.42, 2.38]) {
        const a = baseA + t * speed;
        g.beginPath(); g.arc(Math.cos(a) * rx, Math.sin(a) * ry, unit * (0.021 + kick * 0.005), 0, Math.PI * 2);
        g.fillStyle = orbCol; g.fill();
      }
      g.restore();
    },
  },
  {
    srcId: 'cyber-studio', name: 'Cyber Studio', num: '39', defaultSub: 'STUDIO',
    fontStack: '"Oxanium", "Michroma", "Orbitron", sans-serif',
    draw(g, e) {
      const { unit, t, kick, lower, sub, invert, useSticker } = e;
      const subTxt = sub.toUpperCase();
      const yel = invert ? '#0d0d10' : '#f7ee19';
      const blk = invert ? '#f7ee19' : '#0d0d10';
      const skew = -0.25;
      const mainFam = '"Oxanium", "Michroma", "Orbitron", sans-serif';
      const fsMain = fitFontSize(g, lower, unit * 0.72, '800', '', mainFam, unit * 0.175, unit * 0.056);
      const fsSub = fitFontSize(g, subTxt, unit * 0.34, '800', '', '"Orbitron", "Oxanium", sans-serif', unit * 0.054, unit * 0.032);
      const items = [
        { text: lower, x: 0, y: -unit * 0.035, font: resolveFont('800', '', fsMain, mainFam), skew, track: -fsMain * 0.02 },
        { text: subTxt, x: unit * 0.125, y: unit * 0.072, font: resolveFont('800', '', fsSub, '"Orbitron", "Oxanium", sans-serif'), skew, track: fsSub * 0.08 },
      ];
      if (useSticker) drawUnitedLayerText(g, items, yel, unit * 0.078, yel, unit * 0.012, unit * 0.015);
      drawSteppedExtrusion(g, items, blk, unit * 0.036, 5, unit * 0.0048, unit * 0.0056);
      drawUnitedLayerText(g, items, blk, unit * 0.034, blk);
      drawUnitedLayerText(g, items, null, 0, '#ffffff');
      const sr1 = unit * (0.076 + kick * 0.018); const sr2 = unit * (0.084 + kick * 0.020);
      drawConcaveStar4(g, -unit * 0.34, unit * 0.072, sr1, 0.16 + Math.sin(t * 2.2) * 0.08, yel, blk, unit * 0.016, 0.13);
      drawConcaveStar4(g, unit * 0.34, -unit * 0.095, sr2, -0.14 + Math.cos(t * 2.0) * 0.08, yel, blk, unit * 0.016, 0.13);
    },
  },
  {
    srcId: 'acrux-serif', name: 'Acrux Serif', num: '40', defaultSub: 'ULTRA',
    fontStack: '"Cinzel", "Playfair Display", "Orbitron", Georgia, serif',
    draw(g, e) {
      const { unit, t, upper, sub, invert } = e;
      const subTxt = sub.toUpperCase();
      const red = invert ? '#ffffff' : '#c21d30';
      const blk = '#0d0d10';
      const wht = invert ? '#c21d30' : '#ffffff';
      const rock = Math.sin(t * 0.9) * 0.02;
      g.save(); g.translate(-unit * 0.19, unit * 0.005); g.rotate(-0.18 + rock);
      const drawCrescent = (fillCol: string | null, strokeCol: string | null, lw: number, ox: number, oy: number) => {
        g.save(); g.translate(ox, oy);
        g.beginPath();
        g.ellipse(0, 0, unit * 0.215, unit * 0.165, -0.22, Math.PI * 0.42, Math.PI * 1.68);
        g.ellipse(unit * 0.042, -unit * 0.008, unit * 0.175, unit * 0.130, -0.22, Math.PI * 1.68, Math.PI * 0.42, true);
        g.closePath(); g.lineJoin = 'round';
        if (strokeCol && lw > 0) { g.strokeStyle = strokeCol; g.lineWidth = lw; g.stroke(); }
        if (fillCol) { g.fillStyle = fillCol; g.fill(); }
        g.restore();
      };
      drawCrescent(blk, blk, unit * 0.026, unit * 0.008, unit * 0.010);
      drawCrescent(red, blk, unit * 0.016, 0, 0);
      drawCrescent(wht, null, 0, unit * 0.004, -unit * 0.004);
      drawCrescent(null, red, unit * 0.006, 0, 0);
      g.restore();
      const serFam = '"Cinzel", "Playfair Display", Georgia, serif';
      const fsMain = fitFontSize(g, upper, unit * 0.62, '900', '', serFam, unit * 0.145, unit * 0.052);
      const fsSub = fitFontSize(g, subTxt, unit * 0.24, '900', '', '"Orbitron", sans-serif', unit * 0.036, unit * 0.024);
      const items = [
        { text: upper, x: unit * 0.04, y: -unit * 0.01, font: resolveFont('900', '', fsMain, serFam), track: fsMain * 0.02 },
        { text: subTxt, x: unit * 0.24, y: unit * 0.072, font: resolveFont('900', '', fsSub, '"Orbitron", sans-serif'), track: fsSub * 0.26 },
      ];
      drawSteppedExtrusion(g, items, blk, unit * 0.028, 3, unit * 0.004, unit * 0.005);
      drawUnitedLayerText(g, items, wht, unit * 0.022, wht);
      drawUnitedLayerText(g, items, blk, unit * 0.008, red);
    },
  },
  {
    srcId: 'xenon-oval', name: 'Xenon Oval', num: '41', defaultSub: 'XENON',
    fontStack: '"Anton", "Oswald", "Teko", sans-serif',
    draw(g, e) {
      const { unit, t, kick, lower, invert } = e;
      const lav = invert ? '#0d0d10' : '#938ee8';
      const blk = invert ? '#938ee8' : '#0d0d10';
      const ovalTilt = -0.17 + Math.sin(t * 1.2) * 0.018;
      g.save(); g.rotate(ovalTilt);
      g.beginPath(); g.ellipse(unit * 0.01, unit * 0.012, unit * 0.365, unit * 0.145, 0, 0, Math.PI * 2);
      g.fillStyle = blk; g.fill();
      g.beginPath(); g.ellipse(0, 0, unit * 0.365, unit * 0.145, 0, 0, Math.PI * 2);
      g.fillStyle = lav; g.fill(); g.strokeStyle = blk; g.lineWidth = unit * 0.014; g.stroke();
      g.beginPath(); g.ellipse(0, 0, unit * 0.315, unit * 0.118, 0, -Math.PI * 0.88, -Math.PI * 0.16);
      g.strokeStyle = '#ffffff'; g.lineWidth = unit * 0.018; g.lineCap = 'round'; g.stroke();
      g.beginPath(); g.ellipse(0, 0, unit * 0.315, unit * 0.118, 0, Math.PI * 0.12, Math.PI * 0.82); g.stroke();
      g.restore();
      const fFam = '"Anton", "Oswald", "Teko", sans-serif';
      const fs = fitFontSize(g, lower, unit * 0.82, '700', '', fFam, unit * 0.215, unit * 0.068);
      const items = [{ text: lower, font: resolveFont('700', '', fs, fFam), skew: -0.32, track: -fs * 0.02 }];
      drawSteppedExtrusion(g, items, blk, unit * 0.036, 5, unit * 0.0046, unit * 0.0056);
      drawUnitedLayerText(g, items, blk, unit * 0.032, blk);
      drawUnitedLayerText(g, items, null, 0, '#ffffff');
      const sp = 1 + kick * 0.25;
      drawConcaveStar4(g, -unit * 0.16, -unit * 0.105, unit * 0.030 * sp, 0, '#ffffff', null, 0, 0.15);
      drawConcaveStar4(g, unit * 0.03, unit * 0.132, unit * 0.026 * sp, 0, '#ffffff', null, 0, 0.15);
    },
  },
  {
    srcId: 'acid-smiley', name: 'Acid Smiley', num: '42', defaultSub: '130 BPM',
    fontStack: '"Rubik", "Fredoka", "Bungee", "Orbitron", sans-serif',
    draw(g, e) {
      const { unit, t, kick, upper, sub, invert, text } = e;
      void text;
      const yel = invert ? '#0d0d10' : '#eaff00';
      const blk = invert ? '#eaff00' : '#0d0d10';
      const safeTxt = upper;
      const meta = sub.toUpperCase();
      const fFam = '"Rubik", "Fredoka", "Bungee", sans-serif';
      const fs = fitFontSize(g, safeTxt, unit * 0.51, '900', '', fFam, unit * 0.20, unit * 0.062);
      const items = [{ text: safeTxt, font: resolveFont('900', '', fs, fFam), track: -fs * 0.02 }];
      const drawSmiley = (cx: number, cy: number, r: number, rot: number) => {
        g.save(); g.translate(cx, cy); g.rotate(rot);
        g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = yel; g.fill();
        g.strokeStyle = blk; g.lineWidth = Math.max(2, r * 0.14); g.stroke();
        g.fillStyle = blk;
        g.beginPath(); g.ellipse(-r * 0.28, -r * 0.22, r * 0.10, r * 0.19, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(r * 0.28, -r * 0.22, r * 0.10, r * 0.19, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(0, -r * 0.02, r * 0.54, 0.22 * Math.PI, 0.78 * Math.PI);
        g.strokeStyle = blk; g.lineWidth = Math.max(2, r * 0.12); g.lineCap = 'round'; g.stroke();
        g.restore();
      };
      const smR = unit * (0.095 + kick * 0.016);
      const wobble = Math.sin(t * 2.4) * 0.22;
      drawSmiley(-unit * 0.37, -unit * 0.01, smR * 0.94, -0.18 + wobble);
      drawSmiley(unit * 0.37, -unit * 0.01, smR * 0.94, 0.18 - wobble);
      drawSteppedExtrusion(g, items, blk, unit * 0.036, 5, unit * 0.005, unit * 0.006);
      drawUnitedLayerText(g, items, blk, unit * 0.034, blk);
      drawUnitedLayerText(g, items, null, 0, yel);
      g.font = resolveFont('800', '', Math.max(7, unit * 0.028), '"Orbitron", sans-serif');
      g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = blk;
      g.fillText(`ACID // ${meta}`, 0, unit * 0.125);
    },
  },
  {
    srcId: 'laser-horizon', name: 'Laser Horizon', num: '43', defaultSub: 'TRANCE',
    fontStack: '"Syncopate", "Orbitron", "Michroma", sans-serif',
    draw(g, e) {
      const { unit, t, kick, upper, invert } = e;
      const bw = unit * 0.84; const bh = unit * 0.42;
      const x0 = -bw / 2; const y0 = -bh / 2;
      const horizY = y0 + bh * 0.56;
      const safeTxt = upper;
      drawRoundRectPath(g, x0, y0, bw, bh, unit * 0.024);
      const bgGrad = g.createLinearGradient(0, y0, 0, y0 + bh);
      if (invert) { bgGrad.addColorStop(0, '#f4f6ff'); bgGrad.addColorStop(0.56, '#ffd6ec'); bgGrad.addColorStop(1, '#d6f5ff'); }
      else { bgGrad.addColorStop(0, '#0b071c'); bgGrad.addColorStop(0.56, '#230a38'); bgGrad.addColorStop(1, '#08182e'); }
      g.fillStyle = bgGrad; g.fill();
      g.save(); drawRoundRectPath(g, x0, y0, bw, bh, unit * 0.024); g.clip();
      const sunR = unit * (0.145 + kick * 0.014);
      const sunGrad = g.createLinearGradient(0, horizY - sunR, 0, horizY + sunR * 0.1);
      sunGrad.addColorStop(0, '#ff2a85'); sunGrad.addColorStop(0.55, '#ff9e00'); sunGrad.addColorStop(1, '#00f0ff');
      g.beginPath(); g.arc(0, horizY - unit * 0.01, sunR, Math.PI, Math.PI * 2); g.closePath();
      g.fillStyle = sunGrad; g.fill();
      g.strokeStyle = invert ? 'rgba(13,13,28,0.45)' : 'rgba(0,240,255,0.62)';
      g.lineWidth = Math.max(1, unit * 0.0045);
      g.beginPath();
      const gridPhase = (t * 0.75) % 1;
      for (let i = 0; i < 6; i++) {
        const p = (i + gridPhase) / 6;
        const gy = horizY + Math.pow(p, 1.85) * (y0 + bh - horizY);
        g.moveTo(x0, gy); g.lineTo(x0 + bw, gy);
      }
      for (let i = -5; i <= 5; i++) { g.moveTo(i * unit * 0.045, horizY); g.lineTo(i * unit * 0.18, y0 + bh); }
      g.stroke();
      g.strokeStyle = '#ff2a85'; g.lineWidth = unit * 0.009;
      g.beginPath(); g.moveTo(x0, horizY); g.lineTo(x0 + bw, horizY); g.stroke();
      const fFam = '"Syncopate", "Orbitron", "Michroma", sans-serif';
      const fs = fitFontSize(g, safeTxt, bw * 0.86, '700', '', fFam, unit * 0.125, unit * 0.046);
      g.font = resolveFont('700', '', fs, fFam);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      if (!invert) { g.strokeStyle = 'rgba(11,7,28,0.72)'; g.lineWidth = unit * 0.028; g.strokeText(safeTxt, 0, horizY - unit * 0.02); }
      g.strokeStyle = invert ? '#0b071c' : '#00f0ff'; g.lineWidth = unit * 0.015; g.strokeText(safeTxt, 0, horizY - unit * 0.02);
      g.fillStyle = invert ? '#0b071c' : '#ffffff'; g.fillText(safeTxt, 0, horizY - unit * 0.02);
      const glX = x0 + ((t * 0.45) % 1.4 - 0.2) * bw;
      g.fillStyle = `rgba(255,255,255,${(0.18 + kick * 0.24).toFixed(2)})`;
      g.fillRect(glX, y0, unit * 0.022, bh);
      g.restore();
      drawRoundRectPath(g, x0, y0, bw, bh, unit * 0.024);
      g.strokeStyle = invert ? '#0b071c' : '#00f0ff'; g.lineWidth = unit * 0.008; g.stroke();
    },
  },
  {
    srcId: 'warehouse-strobe', name: 'Warehouse Strobe', num: '45', defaultSub: '174 BPM',
    fontStack: '"Barlow Condensed", "Anton", "Orbitron", sans-serif',
    draw(g, e) {
      const { unit, t, kick, upper, sub, invert } = e;
      const bg = invert ? '#f4f4f8' : '#09090d';
      const fg = invert ? '#09090d' : '#ffffff';
      const vio = '#7c3aed';
      const bw = unit * 0.82; const bh = unit * 0.40;
      const x0 = -bw / 2; const y0 = -bh / 2;
      const safeTxt = upper;
      const meta = sub.toUpperCase();
      drawRoundRectPath(g, x0, y0, bw, bh, unit * 0.016);
      g.fillStyle = bg; g.fill();
      g.save(); drawRoundRectPath(g, x0, y0, bw, bh, unit * 0.016); g.clip();
      const beamOff = ((t * unit * 0.14) % (bw * 0.9)) - bw * 0.45;
      g.fillStyle = invert ? 'rgba(124,58,237,0.22)' : `rgba(124,58,237,${(0.28 + kick * 0.35).toFixed(2)})`;
      g.beginPath();
      g.moveTo(beamOff - unit * 0.12, y0); g.lineTo(beamOff + unit * 0.10, y0);
      g.lineTo(beamOff - unit * 0.10, y0 + bh); g.lineTo(beamOff - unit * 0.32, y0 + bh);
      g.closePath(); g.fill();
      if (kick > 0.25) {
        g.fillStyle = `rgba(255,255,255,${(kick * 0.15).toFixed(2)})`;
        g.beginPath();
        g.moveTo(-beamOff + unit * 0.02, y0); g.lineTo(-beamOff + unit * 0.10, y0);
        g.lineTo(-beamOff - unit * 0.12, y0 + bh); g.lineTo(-beamOff - unit * 0.20, y0 + bh);
        g.closePath(); g.fill();
      }
      const fFam = '"Barlow Condensed", "Anton", sans-serif';
      const fs = fitFontSize(g, safeTxt, bw * 0.86, '900', '', fFam, unit * 0.24, unit * 0.08);
      g.font = resolveFont('900', '', fs, fFam);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = vio; g.fillText(safeTxt, unit * 0.010, unit * 0.008);
      g.fillStyle = fg; g.fillText(safeTxt, 0, 0);
      g.font = resolveFont('700', '', Math.max(7, unit * 0.024), '"Orbitron", monospace');
      g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = vio;
      g.fillText(`WAREHOUSE // ${meta}`, x0 + unit * 0.032, y0 + unit * 0.024);
      g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillStyle = fg;
      g.fillText('SOUND SYSTEM', x0 + bw - unit * 0.032, y0 + bh - unit * 0.022);
      g.restore();
      drawRoundRectPath(g, x0, y0, bw, bh, unit * 0.016);
      g.strokeStyle = fg; g.lineWidth = unit * 0.008; g.stroke();
    },
  },
  {
    srcId: 'jonda-metal', name: 'Jonda Metal', num: '46', defaultSub: 'HEAVY METAL',
    fontStack: '"Cinzel", "Oranienbaum", Georgia, serif',
    draw(g, e) {
      const { unit, t, kick, upper, sub, invert } = e;
      drawMetalFlaredWord(g, upper, unit, true, invert);
      const caption = (sub || 'HEAVY METAL').toUpperCase();
      g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = resolveFont('700', '', unit * 0.025, '"Cinzel", Georgia, serif');
      const ruleW = unit * 0.66;
      g.strokeStyle = invert ? 'rgba(20,22,30,.62)' : 'rgba(224,231,242,.72)';
      g.lineWidth = unit * 0.003;
      g.beginPath(); g.moveTo(-ruleW / 2, unit * 0.255); g.lineTo(ruleW / 2, unit * 0.255); g.stroke();
      g.fillStyle = invert ? '#252a35' : '#dce2ec';
      g.fillText(caption, 0, unit * 0.292);
      const x = -ruleW / 2 + ((t * 0.26 + kick * 0.08) % 1) * ruleW;
      const glint = g.createLinearGradient(x - unit * 0.06, 0, x + unit * 0.06, 0);
      glint.addColorStop(0, 'rgba(255,255,255,0)'); glint.addColorStop(0.5, 'rgba(255,255,255,0.95)'); glint.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = glint; g.lineWidth = unit * 0.012;
      g.beginPath(); g.moveTo(x - unit * 0.05, unit * 0.255); g.lineTo(x + unit * 0.05, unit * 0.255); g.stroke();
      g.restore();
    },
  },
  {
    srcId: 'adp-oval', name: 'adp Oval', num: '47', defaultSub: 'ADP',
    fontStack: '"Bungee", "Rubik", sans-serif',
    draw(g, e) {
      const { unit, t, kick, lower, invert } = e;
      const gld = invert ? '#0d0d10' : '#e6c229';
      const blk = '#0d0d10';
      const tilt = -0.17 + Math.sin(t * 1.4) * 0.022;
      g.save(); g.rotate(tilt);
      g.beginPath(); g.ellipse(0, 0, unit * 0.375, unit * 0.16, 0, 0, Math.PI * 2);
      g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = blk; g.lineWidth = unit * 0.018; g.stroke();
      g.beginPath(); g.ellipse(0, 0, unit * 0.325, unit * 0.128, 0, -Math.PI * 0.92, -Math.PI * 0.18);
      g.strokeStyle = gld; g.lineWidth = unit * 0.032; g.lineCap = 'round'; g.stroke();
      g.beginPath(); g.ellipse(0, 0, unit * 0.325, unit * 0.128, 0, Math.PI * 0.08, Math.PI * 0.82); g.stroke();
      g.restore();
      const fFam = '"Bungee", "Rubik", sans-serif';
      const fs = fitFontSize(g, lower, unit * 0.72, '900', '', fFam, unit * 0.21, unit * 0.064);
      const items = [{ text: lower, font: resolveFont('900', '', fs, fFam), skew: -0.32, track: -fs * 0.04 }];
      drawSteppedExtrusion(g, items, blk, unit * 0.036, 6, unit * 0.005, unit * 0.0062);
      drawUnitedLayerText(g, items, blk, unit * 0.030, blk);
      drawUnitedLayerText(g, items, null, 0, gld);
      const sp = 1 + kick * 0.28;
      drawConcaveStar4(g, -unit * 0.25, unit * 0.115, unit * 0.036 * sp, 0, '#ffffff', blk, unit * 0.006, 0.14);
      drawConcaveStar4(g, unit * 0.27, -unit * 0.105, unit * 0.032 * sp, 0, '#ffffff', blk, unit * 0.006, 0.14);
    },
  },
  {
    srcId: 'gcl-race', name: 'GCL Race', num: '48', defaultSub: 'RACE',
    fontStack: '"Audiowide", "Russo One", "Orbitron", sans-serif',
    draw(g, e) {
      const { unit, kick, upper, invert } = e;
      const red = invert ? '#0d0d10' : '#f24857';
      const blk = '#0d0d10';
      g.save(); g.rotate(-0.15);
      g.beginPath(); g.ellipse(0, 0, unit * 0.375, unit * 0.155, 0, 0, Math.PI * 2);
      g.fillStyle = red; g.fill();
      g.beginPath(); g.ellipse(0, 0, unit * 0.34, unit * 0.128, 0, 0, Math.PI * 2);
      g.fillStyle = blk; g.fill();
      g.restore();
      const fFam = '"Audiowide", "Russo One", "Orbitron", sans-serif';
      const fs = fitFontSize(g, upper, unit * 0.62, '700', '', fFam, unit * 0.165, unit * 0.052);
      const items = [{ text: upper, font: resolveFont('700', '', fs, fFam), sx: 1.08, skew: -0.26 }];
      drawSteppedExtrusion(g, items, blk, unit * 0.032, 3, unit * 0.004, unit * 0.005);
      drawUnitedLayerText(g, items, '#ffffff', unit * 0.024, '#ffffff');
      drawUnitedLayerText(g, items, null, 0, red);
      const sp = 1 + kick * 0.25;
      drawConcaveStar4(g, -unit * 0.25, unit * 0.102, unit * 0.034 * sp, 0, '#ffffff', null, 0, 0.14);
      drawConcaveStar4(g, unit * 0.24, -unit * 0.112, unit * 0.038 * sp, 0, '#ffffff', null, 0, 0.14);
    },
  },
  {
    srcId: 'billion-bucks', name: 'Billion Bucks', num: '50', defaultSub: 'BUCKS',
    fontStack: '"Barlow Condensed", "Kanit", "Teko", sans-serif',
    draw(g, e) {
      const { unit, t, kick, upper, text, sub, invert, useSticker } = e;
      const subTxt = sub.toUpperCase();
      const blu = invert ? '#0d0d10' : '#28a2f7';
      const blk = '#0d0d10';
      const words = text.trim().split(/\s+/).filter(Boolean);
      const topTxt = words.length > 1 ? words.slice(0, -1).join(' ').toUpperCase() : upper;
      const botTxt = words.length > 1 ? words[words.length - 1]!.toUpperCase() : subTxt;
      const stars = [
        { x: unit * 0.23, y: -unit * 0.06, r: unit * 0.135, rot: 0.28 },
        { x: unit * 0.11, y: -unit * 0.13, r: unit * 0.062, rot: -0.2 },
        { x: unit * 0.02, y: -unit * 0.145, r: unit * 0.044, rot: 0.15 },
      ];
      for (const s of stars) {
        const r = s.r * (1 + kick * 0.12);
        drawStar5Path(g, s.x + unit * 0.018, s.y + unit * 0.022, r, r * 0.42, unit * 0.005, s.rot + Math.sin(t * 1.4) * 0.04);
        g.fillStyle = blk; g.fill();
        drawStar5Path(g, s.x, s.y, r, r * 0.42, unit * 0.005, s.rot + Math.sin(t * 1.4) * 0.04);
        g.fillStyle = blu; g.fill();
      }
      const fFam = '"Barlow Condensed", "Kanit", "Teko", sans-serif';
      const fsTop = fitFontSize(g, topTxt, unit * 0.62, '900', 'italic', fFam, unit * 0.14, unit * 0.052);
      const fsBot = fitFontSize(g, botTxt, unit * 0.58, '900', 'italic', fFam, unit * 0.14, unit * 0.052);
      const items = [
        { text: topTxt, x: -unit * 0.03, y: -unit * 0.056, font: resolveFont('900', 'italic', fsTop, fFam), skew: -0.14 },
        { text: botTxt, x: -unit * 0.05, y: unit * 0.056, font: resolveFont('900', 'italic', fsBot, fFam), skew: -0.14 },
      ];
      drawSteppedExtrusion(g, items, blk, unit * 0.056, 6, unit * 0.0052, unit * 0.0062);
      if (useSticker) drawUnitedLayerText(g, items, blu, unit * 0.064, blu);
      drawUnitedLayerText(g, items, blk, unit * 0.034, blk);
      drawUnitedLayerText(g, items, null, 0, '#ffffff');
    },
  },
  {
    srcId: 's-target', name: 'S Target', num: '51', defaultSub: 'TARGET',
    fontStack: '"Audiowide", "Orbitron", sans-serif',
    draw(g, e) {
      const { unit, kick, upper, invert } = e;
      const mag = invert ? '#0d0d10' : '#f275b8';
      const fillMag = invert ? '#ffffff' : '#f56eb8';
      const blk = '#0d0d10';
      g.save(); g.rotate(-0.21);
      g.beginPath(); g.ellipse(0, 0, unit * 0.30, unit * 0.155, 0, 0, Math.PI * 2);
      g.fillStyle = blk; g.fill();
      g.beginPath(); g.ellipse(0, 0, unit * 0.255, unit * 0.118, 0, 0, Math.PI * 2);
      g.strokeStyle = mag; g.lineWidth = unit * 0.011; g.stroke();
      const reachX = unit * (0.44 + kick * 0.035); const reachY = unit * (0.28 + kick * 0.025);
      const needle = (x1: number, y1: number, x2: number, y2: number) => {
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
        g.strokeStyle = mag; g.lineWidth = unit * 0.013; g.lineCap = 'round'; g.stroke();
      };
      needle(-reachX, 0, -unit * 0.21, 0); needle(unit * 0.21, 0, reachX, 0);
      needle(0, -reachY, 0, -unit * 0.11); needle(0, unit * 0.11, 0, reachY);
      g.restore();
      const fFam = '"Audiowide", "Orbitron", sans-serif';
      const fs = fitFontSize(g, upper, unit * 0.56, '900', '', fFam, unit * 0.185, unit * 0.056);
      const items = [{ text: upper, font: resolveFont('900', '', fs, fFam), skew: -0.28 }];
      drawSteppedExtrusion(g, items, blk, unit * 0.036, 5, unit * 0.0046, unit * 0.0056);
      drawUnitedLayerText(g, items, blk, unit * 0.032, blk);
      drawUnitedLayerText(g, items, null, 0, fillMag);
      drawUnitedLayerText(g, items, 'rgba(255,255,255,0.45)', unit * 0.006, null, -unit * 0.004, -unit * 0.005);
    },
  },
  {
    srcId: 'hyper-flare', name: 'Hyper Flare', num: '52', defaultSub: 'FLARE',
    fontStack: '"Chakra Petch", "Exo 2", "Kanit", sans-serif',
    draw(g, e) {
      const { unit, t, kick, upper, invert } = e;
      const red = invert ? '#0d0d10' : '#f24b55';
      const blk = '#0d0d10';
      g.save(); g.translate(-unit * 0.21, 0); g.rotate(0.24 + Math.sin(t * 0.9) * 0.02);
      const sp = 1 + kick * 0.08;
      g.beginPath();
      g.moveTo(0, -unit * 0.165 * sp);
      g.lineTo(unit * 0.042, -unit * 0.045);
      g.lineTo(unit * 0.145 * sp, -unit * 0.01);
      g.lineTo(unit * 0.048, unit * 0.038);
      g.lineTo(-unit * 0.055 * sp, unit * 0.31 * sp);
      g.lineTo(-unit * 0.068, unit * 0.048);
      g.lineTo(-unit * 0.16 * sp, unit * 0.022);
      g.lineTo(-unit * 0.046, -unit * 0.035);
      g.closePath(); g.fillStyle = blk; g.fill();
      g.restore();
      const fFam = '"Chakra Petch", "Exo 2", "Kanit", sans-serif';
      const fs = fitFontSize(g, upper, unit * 0.68, '700', 'italic', fFam, unit * 0.15, unit * 0.052);
      const items = [{ text: upper, x: unit * 0.02, y: -unit * 0.012, font: resolveFont('700', 'italic', fs, fFam), skew: -0.14 }];
      drawUnitedLayerText(g, items, blk, unit * 0.046, blk);
      drawUnitedLayerText(g, items, '#ffffff', unit * 0.022, '#ffffff');
      drawUnitedLayerText(g, items, null, 0, red);
    },
  },
  {
    srcId: 'lcd-matrix', name: 'LCD Matrix', num: '53', defaultSub: '192kbps',
    fontStack: '"Silkscreen", "VT323", monospace',
    draw(g, e) {
      const { unit, t, kick, energy, text, sub, invert } = e;
      const bezelOuter = invert ? '#1e2420' : '#1b201e';
      const screenBg = invert ? '#150e06' : '#0a1510';
      const screenBg2 = invert ? '#1f150a' : '#0e2017';
      const ledLit = invert ? '#ffb833' : '#4eff78';
      const ledDim = invert ? 'rgba(255,184,51,0.11)' : 'rgba(78,255,120,0.09)';
      const bloomCol = invert ? 'rgba(255,184,51,0.45)' : 'rgba(78,255,120,0.45)';
      const meta = sub.slice(0, 12);
      const lcdW = unit * 0.84; const lcdH = unit * 0.34;
      const x0 = -lcdW / 2; const y0 = -lcdH / 2;
      drawRoundRectPath(g, x0 - unit * 0.022, y0 - unit * 0.024, lcdW + unit * 0.044, lcdH + unit * 0.048, unit * 0.026);
      const bGrad = g.createLinearGradient(0, y0 - unit * 0.024, 0, y0 + lcdH + unit * 0.024);
      bGrad.addColorStop(0, '#3a423e'); bGrad.addColorStop(0.5, bezelOuter); bGrad.addColorStop(1, '#0c0f0e');
      g.fillStyle = bGrad; g.fill(); g.strokeStyle = '#070908'; g.lineWidth = unit * 0.008; g.stroke();
      drawRoundRectPath(g, x0, y0, lcdW, lcdH, unit * 0.014);
      const sGrad = g.createLinearGradient(0, y0, 0, y0 + lcdH);
      sGrad.addColorStop(0, screenBg); sGrad.addColorStop(0.55, screenBg2); sGrad.addColorStop(1, screenBg);
      g.fillStyle = sGrad; g.fill();
      g.save(); drawRoundRectPath(g, x0, y0, lcdW, lcdH, unit * 0.014); g.clip();
      const cols = 44; const rows = 14;
      const cellW = lcdW / cols; const cellH = lcdH / rows;
      g.fillStyle = ledDim;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        g.fillRect(x0 + c * cellW + cellW * 0.16, y0 + r * cellH + cellH * 0.16, cellW * 0.68, cellH * 0.68);
      }
      const fam = '"Silkscreen", "VT323", monospace';
      g.font = resolveFont('700', '', Math.max(7, unit * 0.028), fam);
      g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = ledLit;
      g.fillText('PLAY ►  STEREO', x0 + unit * 0.032, y0 + unit * 0.022);
      g.textAlign = 'right';
      g.fillText(meta.toUpperCase(), x0 + lcdW - unit * 0.032, y0 + unit * 0.022);
      const vuCount = 5;
      for (let side = -1; side <= 1; side += 2) {
        for (let i = 0; i < vuCount; i++) {
          const wave = 0.25 + 0.55 * Math.abs(Math.sin(t * (3.2 + i * 0.85) + side * 1.1 + i));
          const lvl = Math.min(1, wave * 0.65 + kick * 0.55 + energy * 0.35);
          const litSegs = Math.max(1, Math.round(lvl * 6));
          const bx = side < 0 ? x0 + unit * 0.032 + i * unit * 0.015 : x0 + lcdW - unit * 0.032 - (vuCount - i) * unit * 0.015;
          for (let s = 0; s < litSegs; s++) {
            g.fillStyle = ledLit;
            g.fillRect(bx, y0 + lcdH - unit * 0.032 - s * unit * 0.018, unit * 0.010, unit * 0.012);
          }
        }
      }
      // Sample the pixel font on a tiny offscreen and redraw as LED dots.
      const sampleW = 42; const sampleH = 12;
      const src = makeOffscreen(sampleW, sampleH);
      let pxData: Uint8ClampedArray | null = null;
      if (src) {
        const lg = src.ctx;
        lg.clearRect(0, 0, sampleW, sampleH);
        const safeTxt = text.toUpperCase();
        const lfs = fitFontSize(lg, safeTxt, sampleW * 0.94, '700', '', fam, 10.5, 5.5);
        lg.font = resolveFont('700', '', lfs, fam);
        lg.textAlign = 'center'; lg.textBaseline = 'middle'; lg.fillStyle = '#fff';
        lg.fillText(safeTxt, sampleW / 2, sampleH / 2 + 0.5);
        try { pxData = lg.getImageData(0, 0, sampleW, sampleH).data; } catch { pxData = null; }
      }
      const drawX0 = -lcdW * 0.34; const drawY0 = -lcdH * 0.22;
      const dw = (lcdW * 0.68) / sampleW; const dh = (lcdH * 0.56) / sampleH;
      g.save(); g.shadowColor = bloomCol; g.shadowBlur = unit * (0.014 + kick * 0.010); g.fillStyle = ledLit;
      if (pxData) {
        for (let r = 0; r < sampleH; r++) for (let c = 0; c < sampleW; c++) {
          const a = pxData[(r * sampleW + c) * 4 + 3]!;
          if (a > 90) g.fillRect(drawX0 + c * dw + dw * 0.12, drawY0 + r * dh + dh * 0.12, dw * 0.78, dh * 0.78);
        }
      } else {
        g.font = resolveFont('700', '', unit * 0.09, fam); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(text.toUpperCase(), 0, 0);
      }
      g.restore();
      g.fillStyle = 'rgba(0,0,0,0.22)';
      for (let sy = y0; sy < y0 + lcdH; sy += Math.max(2, unit * 0.010)) g.fillRect(x0, sy, lcdW, Math.max(1, unit * 0.004));
      g.restore();
    },
  },
  {
    srcId: 'tdr-tech', name: 'tDR Tech', num: '54', defaultSub: 'ケフェ',
    fontStack: '"Michroma", "Audiowide", "Syne", "Noto Sans JP", "Orbitron", sans-serif',
    draw(g, e) {
      const { unit, t, upper, sub, invert } = e;
      const bg = invert ? '#0d0e12' : '#f7f7f5';
      const fg = invert ? '#f7f7f5' : '#0d0e12';
      const acc = '#ff3b1d';
      const kata = sub.slice(0, 8);
      const bw = unit * 0.80; const bh = unit * 0.40;
      const bx = -bw / 2; const by = -bh / 2;
      g.fillStyle = bg; g.fillRect(bx, by, bw, bh);
      g.strokeStyle = fg; g.lineWidth = unit * 0.008; g.strokeRect(bx, by, bw, bh);
      g.fillStyle = acc;
      g.fillRect(bx, by, unit * 0.036, bh);
      g.fillRect(bx + unit * 0.036, by, bw * 0.38, unit * 0.016);
      const ch = unit * 0.026;
      g.strokeStyle = fg; g.lineWidth = unit * 0.005; g.beginPath();
      for (const [cx, cy] of [[bx - ch * 0.6, by - ch * 0.6], [bx + bw + ch * 0.6, by - ch * 0.6], [bx - ch * 0.6, by + bh + ch * 0.6], [bx + bw + ch * 0.6, by + bh + ch * 0.6]] as Array<[number, number]>) {
        g.moveTo(cx - ch * 0.5, cy); g.lineTo(cx + ch * 0.5, cy);
        g.moveTo(cx, cy - ch * 0.5); g.lineTo(cx, cy + ch * 0.5);
      }
      g.stroke();
      g.font = resolveFont('700', '', Math.max(7, unit * 0.026), '"Orbitron", "Inter", monospace');
      g.textAlign = 'right'; g.textBaseline = 'top'; g.fillStyle = fg;
      g.fillText('SYS//002  TDR-2000™', bx + bw - unit * 0.026, by + unit * 0.026);
      g.fillStyle = acc;
      g.fillText('STEREO · LIVE', bx + bw - unit * 0.026, by + unit * 0.058);
      const safeTxt = upper;
      const fsMain = fitFontSize(g, safeTxt, bw * 0.66, '800', '', '"Michroma", "Audiowide", "Syne", sans-serif', unit * 0.145, unit * 0.05);
      g.font = resolveFont('800', '', fsMain, '"Michroma", "Audiowide", "Syne", sans-serif');
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = fg;
      g.fillText(safeTxt, bx + unit * 0.068, -unit * 0.02);
      g.font = resolveFont('900', '', unit * 0.056, '"Noto Sans JP", sans-serif');
      g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = acc;
      g.fillText(kata, bx + bw - unit * 0.028, -unit * 0.015);
      g.strokeStyle = fg; g.lineWidth = unit * 0.005; g.beginPath();
      g.moveTo(bx + unit * 0.036, by + bh - unit * 0.092); g.lineTo(bx + bw, by + bh - unit * 0.092); g.stroke();
      const bcX = bx + unit * 0.068; const bcY = by + bh - unit * 0.072; const bcH = unit * 0.050;
      const bars = [2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 1, 3, 2, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2];
      let cx = bcX; g.fillStyle = fg;
      for (let i = 0; i < bars.length; i++) {
        const bwBar = bars[i]! * unit * 0.0052;
        if (i % 2 === 0) g.fillRect(cx, bcY, bwBar, bcH);
        cx += bwBar + unit * 0.004;
      }
      const scanFrac = (Math.sin(t * 2.2) * 0.5 + 0.5);
      g.fillStyle = acc;
      g.fillRect(bcX + scanFrac * (cx - bcX), bcY - unit * 0.004, unit * 0.006, bcH + unit * 0.008);
      g.font = resolveFont('700', '', Math.max(7, unit * 0.024), '"Inter", sans-serif');
      g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillStyle = fg;
      g.fillText('TOKYO · BRISBANE · 002', bx + bw - unit * 0.028, by + bh - unit * 0.022);
    },
  },
  {
    srcId: 'fisheye-sphere', name: 'Fisheye Sphere', num: '55', defaultSub: 'OPTIC',
    fontStack: '"Anton", sans-serif',
    draw(g, e) {
      const { unit, t, kick, text, sub, invert } = e;
      const s = Math.max(150, Math.min(360, Math.round(unit * 0.72)));
      const bend = 0.88 + Math.sin(t * 1.4) * 0.04 + kick * 0.08;
      const rollX = Math.sin(t * 0.65);
      const fam = '"Anton", sans-serif';
      const fish = getFisheyeCanvas(text, sub || 'OPTIC', s, bend, invert, rollX, fam);
      const drawR = unit * 0.35;
      if (fish) g.drawImage(fish, -drawR, -drawR, drawR * 2, drawR * 2);
      else {
        g.beginPath(); g.arc(0, 0, drawR, 0, Math.PI * 2);
        g.fillStyle = invert ? '#0d0d10' : '#f4f3f6'; g.fill();
        g.font = resolveFont('900', '', unit * 0.12, fam); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = invert ? '#f4f3f6' : '#0d0d10'; g.fillText(text.toUpperCase(), 0, 0);
      }
      g.save(); g.beginPath(); g.arc(0, 0, drawR, 0, Math.PI * 2);
      g.strokeStyle = invert ? '#ffffff' : '#0d0d10'; g.lineWidth = unit * 0.012; g.stroke(); g.restore();
    },
  },
  {
    srcId: 'aqua-gel', name: 'Aqua Gel', num: '56', defaultSub: 'AQUA',
    fontStack: '"Plus Jakarta Sans", "Inter", "Fredoka", sans-serif',
    draw(g, e) {
      const { unit, t, kick, text, invert } = e;
      const safeTxt = text;
      const pillW = unit * 0.72; const pillH = unit * 0.28;
      const r = pillH / 2;
      const x0 = -pillW / 2; const y0 = -pillH / 2;
      g.save();
      g.shadowColor = invert ? 'rgba(60,70,84,0.42)' : 'rgba(18,132,240,0.48)';
      g.shadowBlur = unit * (0.065 + kick * 0.018); g.shadowOffsetY = unit * 0.028;
      drawRoundRectPath(g, x0, y0, pillW, pillH, r);
      g.fillStyle = invert ? '#596370' : '#0f74d8'; g.fill();
      g.restore();
      drawRoundRectPath(g, x0, y0, pillW, pillH, r);
      const bodyGrad = g.createLinearGradient(0, y0, 0, y0 + pillH);
      if (invert) { bodyGrad.addColorStop(0, '#303740'); bodyGrad.addColorStop(0.52, '#626c78'); bodyGrad.addColorStop(0.84, '#b8c3d0'); bodyGrad.addColorStop(1, '#e6eef7'); }
      else { bodyGrad.addColorStop(0, '#0c4fa3'); bodyGrad.addColorStop(0.42, '#1d83e8'); bodyGrad.addColorStop(0.80, '#44d8ff'); bodyGrad.addColorStop(1, '#b8f7ff'); }
      g.fillStyle = bodyGrad; g.fill();
      g.strokeStyle = invert ? '#2c333c' : '#1b5c9e'; g.lineWidth = unit * 0.008; g.stroke();
      g.save(); drawRoundRectPath(g, x0, y0, pillW, pillH, r); g.clip();
      const shimX = Math.sin(t * 0.9) * pillW * 0.08;
      const specW = pillW * 0.90; const specH = pillH * 0.50;
      const specGrad = g.createLinearGradient(0, y0 + unit * 0.008, 0, y0 + specH);
      specGrad.addColorStop(0, 'rgba(255,255,255,0.84)'); specGrad.addColorStop(0.55, 'rgba(255,255,255,0.34)'); specGrad.addColorStop(1, 'rgba(255,255,255,0.06)');
      drawRoundRectPath(g, -specW / 2 + shimX, y0 + pillH * 0.045, specW, specH, specH / 2);
      g.fillStyle = specGrad; g.fill();
      const glowGrad = g.createRadialGradient(0, y0 + pillH * 0.92, unit * 0.02, 0, y0 + pillH * 0.92, pillW * 0.48);
      glowGrad.addColorStop(0, `rgba(255,255,255,${(0.45 + kick * 0.25).toFixed(2)})`); glowGrad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = glowGrad; g.fillRect(x0, y0 + pillH * 0.48, pillW, pillH * 0.52);
      g.restore();
      const fFam = '"Plus Jakarta Sans", "Inter", "Fredoka", sans-serif';
      const fs = fitFontSize(g, safeTxt, pillW * 0.72, '700', '', fFam, unit * 0.125, unit * 0.048);
      g.font = resolveFont('700', '', fs, fFam);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(0,22,52,0.42)'; g.fillText(safeTxt, 0, unit * 0.008);
      g.fillStyle = '#ffffff'; g.fillText(safeTxt, 0, 0);
    },
  },
  {
    srcId: 'gothic-chrome', name: 'Gothic Chrome', num: '57', defaultSub: 'CHROME',
    fontStack: '"UnifrakturMaguntia", "Cinzel Decorative", Georgia, serif',
    draw(g, e) {
      const { unit, t, kick, text, invert, backdrop } = e;
      const mw = 360; const mh = 180; const mUnit = mh;
      const safeTxt = text;
      const fam = '"UnifrakturMaguntia", "Cinzel Decorative", Georgia, serif';
      const field = getCachedNormalField(`goth-ch|${safeTxt}`, mw, mh, (mg, w, h) => {
        const fs = fitFontSize(mg, safeTxt, w * 0.76, '700', '', fam, mUnit * 0.56, mUnit * 0.18);
        mg.font = resolveFont('700', '', fs, fam);
        drawTrackedLocal(mg, safeTxt, w / 2, h * 0.50, fs * 0.045, '#fff', '#fff', 1.2);
      }, { metaballChoke: false, radii: [1, 3, 6], weights: [0.46, 0.34, 0.20], bumpScale: 13.5, domePow: 0.76 });
      const drawW = unit * 0.88; const drawH = drawW * (mh / mw);
      g.save(); g.strokeStyle = invert ? '#181a24' : '#c8d6ea'; g.lineWidth = unit * 0.009; g.lineCap = 'round';
      for (const side of [-1, 1]) {
        g.beginPath(); g.moveTo(side * unit * 0.33, -unit * 0.04);
        g.quadraticCurveTo(side * unit * 0.44, -unit * 0.02, side * unit * 0.42, unit * 0.06); g.stroke();
      }
      g.restore();
      if (backdrop !== 'black') {
        g.save();
        const halo = g.createRadialGradient(0, 0, unit * 0.06, 0, 0, unit * 0.42);
        halo.addColorStop(0, 'rgba(14,16,24,0.34)'); halo.addColorStop(1, 'rgba(14,16,24,0)');
        g.fillStyle = halo; g.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
        g.restore();
      }
      const shaded = field ? shadeAcidChromeField(field, t * 0.9, kick, invert, 13.5) : null;
      if (shaded) g.drawImage(shaded, -drawW / 2, -drawH / 2, drawW, drawH);
      else {
        const fs = fitFontSize(g, safeTxt, drawW * 0.76, '700', '', fam, unit * 0.2, unit * 0.05);
        g.font = resolveFont('700', '', fs, fam); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#c8d6ea'; g.fillText(safeTxt, 0, 0);
      }
      const sp = 1 + kick * 0.45;
      drawConcaveStar4(g, -unit * 0.16, -unit * 0.09, unit * 0.028 * sp, 0, '#ffffff', null, 0, 0.12);
      drawConcaveStar4(g, unit * 0.21, unit * 0.075, unit * 0.022 * sp, 0.2, '#ffffff', null, 0, 0.12);
    },
  },
  {
    srcId: 'rave-hazard', name: 'Rave Hazard', num: '58', defaultSub: '2000',
    fontStack: '"Barlow Condensed", "Anton", "Chakra Petch", sans-serif',
    draw(g, e) {
      const { unit, t, kick, upper, sub, invert } = e;
      const yel = invert ? '#ffffff' : '#ffe000';
      const blk = '#0d0d10';
      const safeTxt = upper;
      const badge = sub.toUpperCase().slice(0, 6);
      const bw = unit * 0.80; const bh = unit * 0.36;
      const bx = -bw / 2; const by = -bh / 2;
      g.fillStyle = blk;
      drawRoundRectPath(g, bx + unit * 0.014, by + unit * 0.018, bw, bh, unit * 0.016); g.fill();
      g.save(); drawRoundRectPath(g, bx, by, bw, bh, unit * 0.016);
      g.fillStyle = yel; g.fill(); g.clip();
      const stripeW = unit * 0.036;
      const scroll = ((t * unit * 0.08 + kick * unit * 0.03) % (stripeW * 2));
      g.fillStyle = blk; g.beginPath();
      for (let sx = bx - bh - stripeW * 2 + scroll; sx < bx + bw + bh + stripeW * 2; sx += stripeW * 2) {
        g.moveTo(sx, by); g.lineTo(sx + stripeW, by);
        g.lineTo(sx + stripeW - bh, by + bh); g.lineTo(sx - bh, by + bh);
        g.closePath();
      }
      g.fill(); g.restore();
      drawRoundRectPath(g, bx, by, bw, bh, unit * 0.016);
      g.strokeStyle = blk; g.lineWidth = unit * 0.012; g.stroke();
      const inW = bw * 0.88; const inH = bh * 0.62;
      g.fillStyle = blk; g.fillRect(-inW / 2, -inH / 2, inW, inH);
      g.strokeStyle = yel; g.lineWidth = unit * 0.008; g.strokeRect(-inW / 2, -inH / 2, inW, inH);
      g.font = resolveFont('700', '', Math.max(7, unit * 0.025), '"Chakra Petch", "Orbitron", sans-serif');
      g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = yel;
      g.fillText('WARNING // STEREO RAVE SPEC', 0, -inH / 2 + unit * 0.016);
      const fFam = '"Barlow Condensed", "Anton", "Chakra Petch", sans-serif';
      const fs = fitFontSize(g, safeTxt, inW * 0.90, '900', 'italic', fFam, unit * 0.145, unit * 0.052);
      g.font = resolveFont('900', 'italic', fs, fFam);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
      g.fillText(safeTxt, 0, unit * 0.016);
      const sx = bx + bw - unit * 0.045; const sy = by + unit * 0.042;
      const sr = unit * (0.082 + kick * 0.012);
      g.save(); g.translate(sx, sy); g.rotate(-0.18 + Math.sin(t * 2.0) * 0.08);
      const pts = 12; g.beginPath();
      for (let i = 0; i < pts * 2; i++) {
        const a = (i * Math.PI) / pts; const r = i % 2 === 0 ? sr : sr * 0.72;
        if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.fillStyle = invert ? '#ff3b1d' : '#ff2e4c'; g.fill();
      g.strokeStyle = blk; g.lineWidth = unit * 0.008; g.stroke();
      g.font = resolveFont('900', '', Math.max(7, unit * 0.032), '"Anton", sans-serif');
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
      g.fillText(badge, 0, unit * 0.002);
      g.restore();
    },
  },
];

function controlsFor(def: Def): ControlDefinition[] {
  return [
    { key: 'backdrop', label: 'Backdrop', type: 'select', default: 'cloud', options: [
      { value: 'cloud', label: 'Cloud sky' }, { value: 'black', label: 'Black' }, { value: 'paper', label: 'Paper' },
    ], group: 'Studio' },
    { key: 'invertInk', label: 'Invert ink', type: 'switch', default: false, group: 'Studio' },
    { key: 'stickerOutline', label: 'Sticker outline', type: 'switch', default: true, group: 'Studio' },
    { key: 'motion', label: 'Motion', type: 'select', default: 'dynamic', options: [
      { value: 'dynamic', label: 'Dynamic' }, { value: 'calm', label: 'Calm' }, { value: 'off', label: 'Off' },
    ], group: 'Studio' },
    { key: 'subText', label: 'Sub-caption', type: 'text', default: def.defaultSub, group: 'Studio' },
  ];
}

function makeRenderer(def: Def): LyricRenderer {
  const controls = controlsFor(def);
  return {
    kind: 'lyric',
    id: `y2k-${def.srcId}`,
    name: def.name,
    description: `Y2K emblem ${def.num} — ${def.name.toLowerCase()} lyric logo from the Y2K studio sheet, with its original backdrop, ink and beat motion.`,
    category: 'Typography',
    fontStack: def.fontStack,
    previewCycle: 3.2,
    controls,
    defaultConfig: configFromControls(controls),
    draw(frame: LyricFrame) {
      const { ctx: g, width: w, height: h } = frame;
      if (w <= 0 || h <= 0) return;
      ensureStackLoaded(def.fontStack);
      const cfg = frame.config;
      const backdropRaw = readString(cfg, 'backdrop', 'cloud');
      const backdrop: BackdropKind = backdropRaw === 'black' || backdropRaw === 'paper' ? backdropRaw : 'cloud';
      const invert = readBoolean(cfg, 'invertInk', false);
      const useSticker = readBoolean(cfg, 'stickerOutline', true);
      const motionMode = readString(cfg, 'motion', 'dynamic');
      const sub = readString(cfg, 'subText', def.defaultSub) || def.defaultSub;
      const mMult = frame.reduceMotion || motionMode === 'off' ? 0 : motionMode === 'calm' ? 0.38 : 1;
      const tRaw = frame.reduceMotion ? 0 : frame.time;
      const kickRaw = frame.reduceMotion ? 0 : clamp(frame.audio.beat * 0.85 + frame.audio.bass * 0.35, 0, 1);
      const energyRaw = frame.reduceMotion ? 0 : clamp(frame.audio.level, 0, 1);
      const t = tRaw * (mMult > 0 ? mMult : 0.0001);
      const kick = kickRaw * mMult;
      const energy = energyRaw * mMult;
      const text = (frame.line.text || frame.line.nextText || 'kefe').trim() || 'kefe';
      // Ink palette: charcoal/paper swapped on black backdrop, inverted on request.
      let primary = '#1c1b22'; let secondary = '#f4f3f6';
      if (backdrop === 'black') { primary = '#f4f3f6'; secondary = '#1c1b22'; }
      const ink = invert ? secondary : primary;
      const sticker = invert ? primary : secondary;
      const isMono = MONO_RISO.has(def.srcId);
      drawBackdrop(g, w, h, tRaw, backdrop);
      if (!isMono) applyRisographGrain(g, w, h, tRaw, !frame.reduceMotion, backdrop);
      // Entry spring from the line start.
      const startMs = frame.line.startMs ?? 0;
      const p = frame.line.upcoming ? 1 : clamp((frame.time * 1000 - startMs) / 450, 0, 1);
      const spring = p >= 1 ? 1 : 1 - Math.pow(2, -7 * p) * Math.cos(p * Math.PI * 2.2);
      const entryScale = 0.90 + spring * 0.10;
      const entryAlpha = Math.min(1, p * 2.4);
      const unit = Math.min(w, h) * clamp(frame.typography.sizePct / 7.2, 0.55, 1.7);
      const m = motionFor(def.srcId, t, kick, unit);
      const cx = alignmentX(frame.typography.align, w);
      const cy = frame.typography.position === 'upper' ? h * 0.3 : frame.typography.position === 'lower' ? h * 0.72 : h * 0.5;
      const e: E = {
        unit, t, kick, energy,
        text, upper: text.toUpperCase(), lower: text.toLowerCase(), sub,
        invert, useSticker, ink, sticker, backdrop,
      };
      g.save();
      g.globalAlpha = entryAlpha;
      g.translate(cx + m.tx, cy + m.ty);
      g.rotate(m.rot * mMult);
      g.scale(m.sx * entryScale, m.sy * entryScale);
      g.lineJoin = 'round'; g.lineCap = 'round'; g.miterLimit = 2;
      if (DROP_SHADOW.has(def.srcId)) {
        const box = Math.max(64, Math.ceil(unit * 1.28));
        const off = makeOffscreen(box, box);
        if (off) {
          const dg = off.ctx;
          dg.clearRect(0, 0, box, box);
          dg.save(); dg.translate(box / 2, box / 2);
          def.draw(dg, e);
          dg.restore();
          g.save();
          g.shadowColor = 'rgba(13, 13, 16, 0.25)';
          g.shadowBlur = Math.max(2, unit * 0.032);
          g.shadowOffsetX = 0; g.shadowOffsetY = Math.max(1, unit * 0.016);
          g.drawImage(off.canvas, -box / 2, -box / 2, box, box);
          g.restore();
        } else def.draw(g, e);
      } else def.draw(g, e);
      g.restore();
      if (isMono) applyRisographGrain(g, w, h, tRaw, !frame.reduceMotion, backdrop);
    },
  };
}

export const Y2K_EFFECTS: LyricRenderer[] = DEFS.map(makeRenderer);
