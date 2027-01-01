/**
 * Y2K Lyric Logo Studio — the 26 exposed emblems from the supplied
 * "Kefe — Y2K Lyric Logo Studio (26 Emblems + FX)" canvas studio, converted
 * to native Kefe lyric treatments. Each emblem keeps its original palette,
 * geometry, shader/FX passes and per-emblem beat motion; the studio's
 * global backdrop/invert/sticker/motion/sub-caption controls become editor
 * controls, and its demo-audio kick becomes the frame audio bands.
 */
import type { ControlDefinition, LyricFrame, LyricRenderer } from '@/engine/contracts';
import { configFromControls, readBoolean, readNumber, readString } from '@/engine/contracts';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { alignmentX } from '../../shared';
import {
  applyRisographGrain, clamp, drawBackdrop, drawConcaveStar4,
  drawRoundRectPath, drawSparkle4, drawStar5Path, drawSteppedExtrusion, drawStickerText,
  drawUnitedLayerText, ensureFxSize,
  fitFontSize, getFisheyeCanvas, makeChromeGradient, makeOffscreen,
  resolveFont, updateHoloFoilTexture,
  type BackdropKind, type C,
} from './y2kShared';
import { drawStudioBackdrop, emblemLayer, LAYER_SIZE, PAD_3D, shade3D, type Finish3D } from './y2k3d';
import { softVignette } from '../../premiumFinish';

interface E {
  unit: number; t: number; kick: number; energy: number;
  text: string; upper: string; lower: string; sub: string;
  invert: boolean; useSticker: boolean; ink: string; sticker: string; backdrop: BackdropKind;
}

type DrawFn = (g: C, e: E) => void;

interface Def { srcId: string; name: string; num: string; defaultSub: string; fontStack: string; draw: DrawFn; }

const MONO_RISO = new Set(['netwrkz']);

/* Per-emblem studio motion (tx/ty/rot/sx/sy from kt/kk). */
function motionFor(id: string, kt: number, kk: number, unit: number): { tx: number; ty: number; rot: number; sx: number; sy: number } {
  let tx = 0; let ty = 0; let rot = 0; let sx = 1; let sy = 1;
  switch (id) {
    case 'krypton-orbit': ty = Math.sin(kt * 1.8) * unit * 0.014; rot = Math.sin(kt * 0.9) * 0.016; sx = sy = 1 + kk * 0.032; break;
    case 'cyber-studio': rot = kk > 0.35 ? -0.025 * kk : 0; tx = Math.sin(kt * 2.4) * unit * 0.008; sx = 1 + kk * 0.04; sy = 1 - kk * 0.015; break;
    case 'xenon-oval': tx = Math.sin(kt * 2.2) * unit * 0.016; sx = sy = 1 + kk * 0.03; break;
    case 'acid-smiley': ty = Math.sin(kt * 1.6) * unit * 0.016; sx = sy = 1 + kk * 0.028; break;
    case 'warehouse-strobe': tx = Math.sin(kt * 2.4) * unit * 0.014 + kk * unit * 0.012; sx = 1 + kk * 0.032; break;
    case 'adp-oval': rot = Math.sin(kt * 1.55) * 0.032; ty = Math.cos(kt * 1.55) * unit * 0.010; break;
    case 'billion-bucks': sx = sy = 1 + kk * 0.055; ty = -kk * unit * 0.014 + Math.sin(kt * 1.8) * unit * 0.008; break;
    case 'netwrkz': sx = 1 + Math.sin(kt * 2.1) * 0.022 + kk * 0.038; sy = 1 + kk * 0.022; break;
    case 'liquid-chrome': case 'holographic-foil': ty = Math.sin(kt * 1.3) * unit * 0.011; sx = sy = 1 + kk * 0.028; break;
    case 'fisheye-sphere': ty = Math.sin(kt * 1.45) * unit * 0.015; sx = sy = 1 + Math.sin(kt * 1.45) * 0.018 + kk * 0.035; break;
    case 'aqua-gel': ty = Math.sin(kt * 1.65) * unit * 0.018; sx = 1 + kk * 0.026; sy = 1 + kk * 0.018; break;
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
      // Halo and a soft floor shadow ground the sphere in the studio backdrop.
      g.save();
      const halo = g.createRadialGradient(0, 0, drawR * 0.2, 0, 0, drawR * 1.55);
      halo.addColorStop(0, invert ? 'rgba(90,140,255,0.20)' : 'rgba(120,130,160,0.15)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = halo;
      g.fillRect(-drawR * 1.55, -drawR * 1.55, drawR * 3.1, drawR * 3.1);
      g.fillStyle = invert ? 'rgba(0,0,0,0.45)' : 'rgba(20,22,34,0.20)';
      g.beginPath();
      g.ellipse(0, drawR * 1.04, drawR * 0.82, drawR * 0.15, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
      if (fish) g.drawImage(fish, -drawR, -drawR, drawR * 2, drawR * 2);
      else {
        g.beginPath(); g.arc(0, 0, drawR, 0, Math.PI * 2);
        g.fillStyle = invert ? '#0d0d10' : '#f4f3f6'; g.fill();
        g.font = resolveFont('900', '', unit * 0.12, fam); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = invert ? '#f4f3f6' : '#0d0d10'; g.fillText(text.toUpperCase(), 0, 0);
      }
      // Crisp specular kiss clipped to the limb, over the baked sphere shading.
      g.save();
      g.beginPath(); g.arc(0, 0, drawR, 0, Math.PI * 2); g.clip();
      const kiss = g.createRadialGradient(-drawR * 0.38, -drawR * 0.44, 0, -drawR * 0.38, -drawR * 0.44, drawR * 0.6);
      kiss.addColorStop(0, 'rgba(255,255,255,0.22)');
      kiss.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = kiss;
      g.fillRect(-drawR, -drawR, drawR * 2, drawR * 2);
      g.restore();
      g.save(); g.beginPath(); g.arc(0, 0, drawR, 0, Math.PI * 2);
      g.globalAlpha = 0.9;
      g.strokeStyle = invert ? '#ffffff' : '#141318'; g.lineWidth = unit * 0.008; g.stroke(); g.restore();
    },
  },
  {
    srcId: 'aqua-gel', name: 'Aqua Gel', num: '56', defaultSub: 'AQUA',
    fontStack: '"Plus Jakarta Sans", "Inter", "Fredoka", sans-serif',
    draw(g, e) {
      const { unit, t, kick, text, invert } = e;
      const fam = '"Plus Jakarta Sans", "Inter", "Fredoka", sans-serif';
      const canvasW = unit * 1.18;
      const canvasH = unit * 0.46;
      const off = makeOffscreen(canvasW, canvasH);
      if (!off) return;
      const { ctx: layer, canvas } = off;
      const fs = fitFontSize(layer, text, canvasW * 0.94, '700', '', fam, unit * 0.205, unit * 0.075);
      layer.clearRect(0, 0, canvasW, canvasH);
      layer.font = resolveFont('700', '', fs, fam);
      layer.textAlign = 'center';
      layer.textBaseline = 'middle';
      layer.fillStyle = invert ? '#e8f5ff' : '#eaffff';
      layer.shadowColor = 'rgba(64,205,255,0.38)';
      layer.shadowBlur = unit * 0.025;
      layer.fillText(text, canvasW / 2, canvasH / 2);

      // The lyric stays legible while a moving optical lens magnifies the
      // actual glyph pixels beneath it — not a second, unrelated text layer.
      const lensR = unit * (0.185 + kick * 0.006);
      const lensD = lensR * 2;
      const zoom = 1.58 + kick * 0.10;
      const travel = Math.sin(t * 0.72) * canvasW * 0.235;
      const lensX = travel;
      const lensY = Math.sin(t * 0.48) * unit * 0.012;
      g.save();
      g.globalAlpha *= 0.98;
      g.drawImage(canvas, -canvasW / 2, -canvasH / 2, canvasW, canvasH);
      g.restore();

      g.save();
      g.translate(lensX, lensY);
      g.beginPath();
      g.arc(0, 0, lensR, 0, Math.PI * 2);
      g.clip();
      const sourceD = lensD / zoom;
      const sourceX = canvasW / 2 + lensX - sourceD / 2;
      const sourceY = canvasH / 2 + lensY - sourceD / 2;
      g.drawImage(
        canvas,
        Math.max(0, Math.min(canvasW - sourceD, sourceX)),
        Math.max(0, Math.min(canvasH - sourceD, sourceY)),
        sourceD,
        sourceD,
        -lensR,
        -lensR,
        lensD,
        lensD,
      );

      // Layered cool refraction and soft internal reflections.
      const glass = g.createLinearGradient(-lensR, -lensR, lensR, lensR);
      glass.addColorStop(0, 'rgba(255,255,255,0.34)');
      glass.addColorStop(0.34, 'rgba(160,235,255,0.10)');
      glass.addColorStop(0.72, 'rgba(67,190,255,0.16)');
      glass.addColorStop(1, 'rgba(255,255,255,0.28)');
      g.fillStyle = glass;
      g.fillRect(-lensR, -lensR, lensD, lensD);
      const sheen = g.createLinearGradient(-lensR, -lensR * 0.85, lensR * 0.35, lensR * 0.25);
      sheen.addColorStop(0, 'rgba(255,255,255,0.56)');
      sheen.addColorStop(0.42, 'rgba(255,255,255,0.12)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sheen;
      g.fillRect(-lensR, -lensR, lensD, lensD);
      g.restore();

      // Polished double rim, chromatic edge light and a restrained drop shadow.
      g.save();
      g.shadowColor = 'rgba(18,155,220,0.42)';
      g.shadowBlur = unit * (0.045 + kick * 0.012);
      g.lineWidth = unit * 0.012;
      g.strokeStyle = 'rgba(255,255,255,0.94)';
      g.beginPath();
      g.arc(lensX, lensY, lensR - g.lineWidth * 0.5, 0, Math.PI * 2);
      g.stroke();
      g.shadowBlur = 0;
      g.lineWidth = unit * 0.004;
      g.strokeStyle = 'rgba(82,205,255,0.82)';
      g.beginPath();
      g.arc(lensX, lensY, lensR * 0.91, 0, Math.PI * 2);
      g.stroke();
      g.restore();

      // A tiny moving highlight sells the curved glass surface.
      g.save();
      g.translate(lensX, lensY);
      g.rotate(-0.48 + Math.sin(t * 0.55) * 0.08);
      g.strokeStyle = 'rgba(255,255,255,0.78)';
      g.lineWidth = Math.max(1.5, unit * 0.006);
      g.lineCap = 'round';
      g.beginPath();
      g.arc(0, 0, lensR * 0.78, Math.PI * 1.18, Math.PI * 1.62);
      g.stroke();
      g.restore();
    },
  },

];

function controlsFor(def: Def): ControlDefinition[] {
  return [
    { key: 'finish', label: '3D finish', type: 'select', default: 'gloss', options: [
      { value: 'gloss', label: 'Gloss 3D' }, { value: 'chrome', label: 'Liquid chrome' }, { value: 'candy', label: 'Candy' }, { value: 'flat', label: 'Original flat' },
    ], group: '3D' },
    { key: 'depth', label: 'Depth', type: 'slider', default: 0.6, min: 0.1, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, group: '3D' },
    { key: 'tilt', label: '3D turn', type: 'slider', default: 0.6, min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, group: '3D' },
    { key: 'backdrop', label: 'Backdrop', type: 'select', default: 'studio', options: [
      { value: 'studio', label: 'Y2K 3D studio' },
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
      const backdropRaw = readString(cfg, 'backdrop', 'studio');
      const studio = backdropRaw === 'studio';
      const backdrop: BackdropKind = backdropRaw === 'black' || backdropRaw === 'paper' ? backdropRaw : 'cloud';
      const finish = readString(cfg, 'finish', 'gloss');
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
      if (studio) drawStudioBackdrop(g, w, h, tRaw);
      else {
        drawBackdrop(g, w, h, tRaw, backdrop);
        if (!isMono) applyRisographGrain(g, w, h, tRaw, !frame.reduceMotion, backdrop);
      }
      // Entry spring from the line start.
      const startMs = frame.line.startMs ?? 0;
      const p = frame.line.upcoming ? 1 : clamp((frame.time * 1000 - startMs) / 450, 0, 1);
      const spring = p >= 1 ? 1 : 1 - Math.pow(2, -7 * p) * Math.cos(p * Math.PI * 2.2);
      const entryScale = 0.90 + spring * 0.10;
      const entryAlpha = Math.min(1, p * 2.4);
      const baseUnit = Math.min(w, h) * clamp(frame.typography.sizePct / 7.2, 0.55, 1.7);
      // The 3D versions sit larger, without widening past the frame.
      const unit = finish === 'flat' ? baseUnit : Math.min(baseUnit * 1.22, w * 0.82);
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
      const layer = finish === 'flat' ? null : emblemLayer();
      let solid: HTMLCanvasElement | null = null;
      const box3d = unit * 1.28;
      if (layer) {
        const dg = layer.ctx;
        dg.save();
        dg.translate(LAYER_SIZE / 2, LAYER_SIZE / 2);
        dg.scale(LAYER_SIZE / box3d, LAYER_SIZE / box3d);
        dg.lineJoin = 'round'; dg.lineCap = 'round'; dg.miterLimit = 2;
        // Flat soft halos read as a grey box once lit, so skip them in 3D.
        def.draw(dg, { ...e, backdrop: 'black' });
        dg.restore();
        const turn = readNumber(cfg, 'tilt', 0.6);
        // Backing-store pixels per logical unit, so HD exports stay sharp.
        const density = Math.hypot(g.getTransform?.().a ?? 1, g.getTransform?.().b ?? 0);
        solid = shade3D(box3d * PAD_3D * density, {
          finish: finish as Finish3D,
          yaw: turn * (0.14 + Math.sin(t * 0.9) * 0.3 + kick * 0.06),
          pitch: turn * (-0.16 + Math.sin(t * 0.7) * 0.1),
          depth: 0.02 + readNumber(cfg, 'depth', 0.6) * 0.17,
          time: t, kick,
        });
      }
      if (solid) {
        // Ground the 3D emblem with a soft cast shadow on the backdrop.
        g.save();
        g.shadowColor = 'rgba(13, 13, 16, 0.22)';
        g.shadowBlur = Math.max(2, unit * 0.05);
        g.shadowOffsetX = 0;
        g.shadowOffsetY = Math.max(1, unit * 0.025);
        g.drawImage(solid, -box3d * PAD_3D / 2, -box3d * PAD_3D / 2, box3d * PAD_3D, box3d * PAD_3D);
        g.restore();
      } else {
        // Flat finish: render to a generous offscreen so every emblem — not
        // just a chosen few — sits on the stage with a soft contact shadow.
        const box = Math.max(64, Math.ceil(unit * 1.9));
        const off = makeOffscreen(box, box);
        if (off) {
          const dg = off.ctx;
          dg.clearRect(0, 0, box, box);
          dg.save(); dg.translate(box / 2, box / 2);
          def.draw(dg, e);
          dg.restore();
          g.save();
          g.shadowColor = 'rgba(13, 13, 16, 0.22)';
          g.shadowBlur = Math.max(2, unit * 0.04);
          g.shadowOffsetX = 0; g.shadowOffsetY = Math.max(1, unit * 0.02);
          g.drawImage(off.canvas, -box / 2, -box / 2, box, box);
          g.restore();
        } else def.draw(g, e);
      }
      g.restore();
      if (isMono && !studio) applyRisographGrain(g, w, h, tRaw, !frame.reduceMotion, backdrop);
      softVignette(g, w, h, 0.12);
    },
  };
}

export const Y2K_EFFECTS: LyricRenderer[] = DEFS.map(makeRenderer);
