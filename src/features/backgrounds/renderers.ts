/**
 * Procedural background renderers.
 *
 * These draw in real time on the same canvas used for export. They are
 * deliberately procedural: no stock media is bundled with Kefe Studio, and
 * nothing here claims to be footage.
 */
import type { BackgroundRenderer, FrameBase } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { withAlpha } from '@/engine/text';
import { LOOP_OPTIONS } from './footageCatalog';
import { getLoopVideo, parkLoop, requestLoopPlay } from './loopVideo';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function vignette(ctx: CanvasRenderingContext2D, width: number, height: number, amount: number): void {
  if (amount <= 0) return;
  const gradient = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.2,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.75,
  );
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, amount / 100)})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function motionValue(frame: FrameBase): number {
  const motion = readNumber(frame.config, 'motion', 50) / 100;
  return frame.reduceMotion ? 0 : motion;
}

let noiseTile: HTMLCanvasElement | null = null;

function getNoiseTile(): HTMLCanvasElement | null {
  if (noiseTile) return noiseTile;
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = 128;
  tile.height = 128;
  const ctx = tile.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(128, 128);
  const random = mulberry32(0x9e3779b9);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = Math.floor(random() * 255);
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  noiseTile = tile;
  return tile;
}

function grainOverlay(frame: FrameBase): void {
  const amount = readNumber(frame.config, 'grain', 8);
  if (amount <= 0) return;
  const tile = getNoiseTile();
  if (!tile) return;
  const { ctx, width, height } = frame;
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = Math.min(0.35, amount / 220);
  ctx.globalCompositeOperation = 'overlay';
  // Shift the pattern each frame to create living grain without re-generating it.
  const offset = frame.reduceMotion ? 0 : (frame.time * 60) % 128;
  ctx.translate(-offset, -((frame.time * 97) % 128));
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width + 128, height + 128);
  ctx.restore();
}

const motionControl = {
  key: 'motion',
  label: 'Motion',
  type: 'slider' as const,
  min: 0,
  max: 100,
  step: 1,
  default: 55,
  format: (v: number) => `${Math.round(v)}%`,
};
const grainControl = {
  key: 'grain',
  label: 'Grain',
  type: 'slider' as const,
  min: 0,
  max: 100,
  step: 1,
  default: 10,
  format: (v: number) => `${Math.round(v)}%`,
};
const vignetteControl = {
  key: 'vignette',
  label: 'Vignette',
  type: 'slider' as const,
  min: 0,
  max: 100,
  step: 1,
  default: 35,
  format: (v: number) => `${Math.round(v)}%`,
};

const solid: BackgroundRenderer = {
  kind: 'background',
  id: 'solid',
  name: 'Solid',
  description: 'A single flat colour. Useful for type-led treatments and clean exports.',
  category: 'Core',
  controls: [{ key: 'color', label: 'Colour', type: 'color', default: '#111114' }],
  defaultConfig: { color: '#111114' },
  draw(frame) {
    frame.ctx.fillStyle = readString(frame.config, 'color', '#111114');
    frame.ctx.fillRect(0, 0, frame.width, frame.height);
  },
};

const nightGradient: BackgroundRenderer = {
  kind: 'background',
  id: 'night-gradient',
  name: 'Night Gradient',
  description:
    'Layered, slowly drifting light fields. The workhorse background for lyric-led compositions.',
  category: 'Ambient',
  controls: [
    { key: 'baseColor', label: 'Base', type: 'color', default: '#08090f' },
    { key: 'accentColor', label: 'Accent', type: 'color', default: '#2b2f52' },
    { key: 'glowColor', label: 'Glow', type: 'color', default: '#8b6b4a' },
    { ...motionControl, default: 45 },
    { ...grainControl, default: 9 },
    { ...vignetteControl, default: 40 },
  ],
  defaultConfig: {
    baseColor: '#08090f',
    accentColor: '#2b2f52',
    glowColor: '#8b6b4a',
    motion: 45,
    grain: 9,
    vignette: 40,
  },
  draw(frame) {
    const { ctx, width, height, time } = frame;
    const base = readString(frame.config, 'baseColor', '#08090f');
    const accent = readString(frame.config, 'accentColor', '#2b2f52');
    const glow = readString(frame.config, 'glowColor', '#8b6b4a');
    const motion = motionValue(frame);

    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    const drift = time * (0.06 + motion * 0.12);
    const blobs = [
      {
        x: width * (0.32 + 0.18 * Math.sin(drift * 0.9)),
        y: height * (0.3 + 0.1 * Math.cos(drift * 1.3)),
        r: Math.max(width, height) * 0.62,
        color: accent,
        alpha: 0.85,
      },
      {
        x: width * (0.74 + 0.12 * Math.cos(drift * 0.7)),
        y: height * (0.66 + 0.12 * Math.sin(drift * 1.1)),
        r: Math.max(width, height) * 0.5,
        color: glow,
        alpha: 0.5,
      },
    ];
    for (const blob of blobs) {
      const gradient = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
      gradient.addColorStop(0, withAlpha(blob.color, blob.alpha));
      gradient.addColorStop(0.55, withAlpha(blob.color, blob.alpha * 0.35));
      gradient.addColorStop(1, withAlpha(blob.color, 0));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }

    // A soft top-light keeps the composition from feeling bottom-heavy.
    const sheen = ctx.createLinearGradient(0, 0, 0, height);
    sheen.addColorStop(0, 'rgba(255,255,255,0.05)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);

    grainOverlay(frame);
    vignette(ctx, width, height, readNumber(frame.config, 'vignette', 40));
  },
};

const grainField: BackgroundRenderer = {
  kind: 'background',
  id: 'grain-field',
  name: 'Grain Field',
  description: 'Monochrome gradient with living film grain, dust and a deep vignette.',
  category: 'Visual assets',
  controls: [
    { key: 'baseColor', label: 'Black point', type: 'color', default: '#0c0c0d' },
    { key: 'accentColor', label: 'Highlight', type: 'color', default: '#3a3a3d' },
    { ...motionControl, default: 35 },
    { ...grainControl, default: 45 },
    { ...vignetteControl, default: 60 },
  ],
  defaultConfig: {
    baseColor: '#0c0c0d',
    accentColor: '#3a3a3d',
    motion: 35,
    grain: 45,
    vignette: 60,
  },
  draw(frame) {
    const { ctx, width, height, time } = frame;
    ctx.fillStyle = readString(frame.config, 'baseColor', '#0c0c0d');
    ctx.fillRect(0, 0, width, height);
    const accent = readString(frame.config, 'accentColor', '#3a3a3d');
    const motion = motionValue(frame);
    const cx = width * (0.5 + 0.06 * Math.sin(time * 0.2 * (0.4 + motion)));
    const cy = height * (0.42 + 0.05 * Math.cos(time * 0.17 * (0.4 + motion)));
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) * 0.8);
    gradient.addColorStop(0, withAlpha(accent, 0.9));
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    grainOverlay(frame);
    vignette(ctx, width, height, readNumber(frame.config, 'vignette', 60));
  },
};

const prismBloom: BackgroundRenderer = {
  kind: 'background',
  id: 'prism-bloom',
  name: 'Prism Bloom',
  description: 'Saturated colour blooms with a glassy falloff. Best under high-contrast type.',
  category: 'Visual assets',
  controls: [
    { key: 'baseColor', label: 'Base', type: 'color', default: '#0b0c10' },
    { key: 'accentColor', label: 'Bloom', type: 'color', default: '#3b2f6b' },
    { key: 'glowColor', label: 'Secondary', type: 'color', default: '#1f5f5b' },
    { ...motionControl, default: 60 },
    { ...grainControl, default: 7 },
    { ...vignetteControl, default: 30 },
  ],
  defaultConfig: {
    baseColor: '#0b0c10',
    accentColor: '#3b2f6b',
    glowColor: '#1f5f5b',
    motion: 60,
    grain: 7,
    vignette: 30,
  },
  draw(frame) {
    const { ctx, width, height, time } = frame;
    ctx.fillStyle = readString(frame.config, 'baseColor', '#0b0c10');
    ctx.fillRect(0, 0, width, height);
    const motion = motionValue(frame);
    const colours = [
      readString(frame.config, 'accentColor', '#3b2f6b'),
      readString(frame.config, 'glowColor', '#1f5f5b'),
    ];
    colours.forEach((colour, index) => {
      const phase = time * (0.12 + motion * 0.18) + index * 2.1;
      const x = width * (0.5 + 0.26 * Math.sin(phase));
      const y = height * (0.5 + 0.22 * Math.cos(phase * 0.8));
      const radius = Math.max(width, height) * (0.45 + 0.08 * Math.sin(phase * 1.4));
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, withAlpha(colour, 0.85));
      gradient.addColorStop(0.6, withAlpha(colour, 0.22));
      gradient.addColorStop(1, withAlpha(colour, 0));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    });
    grainOverlay(frame);
    vignette(ctx, width, height, readNumber(frame.config, 'vignette', 30));
  },
};


const vinylTurntable: BackgroundRenderer = {
  kind: 'background',
  id: 'vinyl-turntable',
  name: 'Vinyl Turntable',
  description: 'A premium, dimensional belt-drive record deck with machined metal, a detailed vinyl surface and a moving tonearm.',
  category: 'Visual assets',
  controls: [
    { key: 'deckColor', label: 'Plinth finish', type: 'color', default: '#252a30', group: 'Appearance' },
    { key: 'labelColor', label: 'Record label', type: 'color', default: '#bd4937', group: 'Appearance' },
    { key: 'speed', label: 'Rotation speed', type: 'slider', min: 0, max: 100, step: 1, default: 42, format: (v: number) => `${Math.round(v)}%`, group: 'Motion' },
    { key: 'audioResponse', label: 'Audio response', type: 'switch', default: true, group: 'Motion' },
    { key: 'grain', label: 'Film grain', type: 'slider', min: 0, max: 100, step: 1, default: 3, group: 'Finish' },
    { key: 'vignette', label: 'Vignette', type: 'slider', min: 0, max: 100, step: 1, default: 24, group: 'Finish' },
  ],
  defaultConfig: { deckColor: '#252a30', labelColor: '#bd4937', speed: 42, audioResponse: true, grain: 3, vignette: 24 },
  draw(frame) {
    const { ctx, width, height, time, audio } = frame;
    const deckColor = readString(frame.config, 'deckColor', '#252a30');
    const labelColor = readString(frame.config, 'labelColor', '#bd4937');
    const speed = readNumber(frame.config, 'speed', 42) / 100;
    const audioOn = readBoolean(frame.config, 'audioResponse', true);
    const pulse = audioOn ? Math.min(1, audio.bass * 0.65 + audio.beat * 0.35) : 0;
    const motion = frame.reduceMotion ? 0 : 1;
    const scale = Math.min(width, height);
    const px = (v: number) => v * scale;

    const backdrop = ctx.createLinearGradient(0, 0, width, height);
    backdrop.addColorStop(0, '#252a2e');
    backdrop.addColorStop(0.48, '#11171c');
    backdrop.addColorStop(1, '#080b0e');
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, width, height);

    const studioLight = ctx.createRadialGradient(width * 0.38, height * 0.26, 0, width * 0.38, height * 0.26, scale * 0.8);
    studioLight.addColorStop(0, 'rgba(211,224,231,0.19)');
    studioLight.addColorStop(0.42, 'rgba(120,143,157,0.06)');
    studioLight.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = studioLight;
    ctx.fillRect(0, 0, width, height);

    // Product-render composition: a perspective plinth with a real side wall,
    // chamfered corners, inset platter, hardware and a raised S-shaped arm.
    ctx.save();
    ctx.translate(width * 0.07, height * 0.07);
    ctx.scale(width * 0.86, height * 0.86);

    const path = (points: [number, number][]) => {
      ctx.beginPath();
      points.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
      ctx.closePath();
    };
    const fillPoly = (points: [number, number][], fill: string | CanvasGradient) => {
      path(points); ctx.fillStyle = fill; ctx.fill();
    };
    const ellipse = (x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, stroke?: string, line = 0.002) => {
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
    };

    // Contact shadow and feet.
    const contact = ctx.createRadialGradient(0.5, 0.69, 0.08, 0.5, 0.69, 0.56);
    contact.addColorStop(0, 'rgba(0,0,0,0.72)');
    contact.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = contact; ctx.fillRect(-0.08, 0.1, 1.16, 0.98);
    for (const [x, y] of [[0.16,0.82],[0.84,0.76],[0.91,0.3]] as [number,number][]) {
      ellipse(x, y, 0.045, 0.025, '#080b0e');
      ellipse(x, y - 0.008, 0.029, 0.014, '#353d42');
    }

    // Main plinth top and deep front/right fascia.
    const frontFace = ctx.createLinearGradient(0, 0.78, 0, 0.96);
    frontFace.addColorStop(0, '#343b40'); frontFace.addColorStop(0.28, '#171d22'); frontFace.addColorStop(1, '#070a0d');
    fillPoly([[0.055,0.22],[0.925,0.16],[0.985,0.78],[0.105,0.88]], '#080b0e');
    fillPoly([[0.105,0.88],[0.985,0.78],[0.985,0.91],[0.11,1]], frontFace);
    fillPoly([[0.925,0.16],[0.985,0.78],[0.985,0.91],[0.925,0.29]], '#11171c');

    const plinth = ctx.createLinearGradient(0.12, 0.16, 0.8, 0.88);
    plinth.addColorStop(0, '#69747b'); plinth.addColorStop(0.12, deckColor);
    plinth.addColorStop(0.56, '#171d22'); plinth.addColorStop(1, '#080c10');
    fillPoly([[0.075,0.2],[0.916,0.145],[0.965,0.765],[0.105,0.85]], plinth);
    path([[0.075,0.2],[0.916,0.145],[0.965,0.765],[0.105,0.85]]);
    ctx.strokeStyle = 'rgba(227,236,240,0.34)'; ctx.lineWidth = 0.004; ctx.stroke();
    path([[0.09,0.22],[0.905,0.17],[0.948,0.75],[0.12,0.83]]);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 0.008; ctx.stroke();

    // Satin top coat, bevel highlights and subtle brushed texture.
    const topSheen = ctx.createLinearGradient(0.08,0.18,0.8,0.8);
    topSheen.addColorStop(0,'rgba(255,255,255,0.17)');
    topSheen.addColorStop(0.22,'rgba(255,255,255,0.045)');
    topSheen.addColorStop(1,'rgba(0,0,0,0.19)');
    fillPoly([[0.075,0.2],[0.916,0.145],[0.965,0.765],[0.105,0.85]],topSheen);
    ctx.save(); ctx.globalAlpha = 0.12; ctx.strokeStyle = '#dce3e6'; ctx.lineWidth = 0.0008;
    for (let i=0;i<38;i++) { const y=0.25+i*0.014; ctx.beginPath(); ctx.moveTo(0.12,y); ctx.lineTo(0.92,y-0.055); ctx.stroke(); }
    ctx.restore();

    // Platter well, machined platter lip and concentric brushed rings.
    ctx.save(); ctx.translate(0.435,0.495); ctx.rotate(-0.065);
    ellipse(0.006,0.024,0.329,0.302,'rgba(0,0,0,0.72)');
    const platterEdge=ctx.createLinearGradient(-0.3,-0.25,0.3,0.25);
    platterEdge.addColorStop(0,'#d7dcde'); platterEdge.addColorStop(0.18,'#717b80'); platterEdge.addColorStop(0.52,'#252c31'); platterEdge.addColorStop(0.82,'#aab2b6'); platterEdge.addColorStop(1,'#343c41');
    ellipse(0,0,0.32,0.294,platterEdge,'rgba(235,241,244,0.7)',0.004);
    ellipse(0,0,0.306,0.281,'#151a1e','rgba(0,0,0,0.8)',0.003);
    for(let i=0;i<9;i++){ const rr=0.292-i*0.004; ellipse(0,0,rr,rr*0.92,'rgba(0,0,0,0)','rgba(224,231,234,0.12)',0.0012); }

    // Record body with specular arc and individually visible groove rings.
    const recordGrad=ctx.createRadialGradient(-0.095,-0.105,0.012,0.005,0.005,0.275);
    recordGrad.addColorStop(0,'#34393d'); recordGrad.addColorStop(0.35,'#090b0d'); recordGrad.addColorStop(0.8,'#171b1f'); recordGrad.addColorStop(1,'#050708');
    ellipse(0,0,0.278,0.255,recordGrad,'rgba(185,195,201,0.2)',0.0015);
    for(let i=0;i<25;i++){
      const rr=0.105+i*0.0067;
      ctx.beginPath(); ctx.ellipse(0,0,rr,rr*0.917,0,0,Math.PI*2);
      ctx.strokeStyle=i%4===0?'rgba(224,230,232,0.19)':'rgba(255,255,255,0.065)';
      ctx.lineWidth=i%4===0?0.0017:0.0009; ctx.stroke();
    }
    // A narrow moving reflection makes rotation legible without a cartoon shine.
    ctx.save(); ctx.rotate(time*(0.22+speed*2.8)*motion);
    const reflection=ctx.createLinearGradient(-0.22,-0.18,0.23,0.17);
    reflection.addColorStop(0,'rgba(255,255,255,0)');
    reflection.addColorStop(0.48,'rgba(255,255,255,0.02)');
    reflection.addColorStop(0.52,'rgba(255,255,255,0.2)');
    reflection.addColorStop(0.58,'rgba(255,255,255,0.015)');
    reflection.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=reflection; ctx.beginPath(); ctx.ellipse(0,0,0.276,0.253,0,0,Math.PI*2); ctx.fill();
    ctx.restore();

    // Printed centre label with fine typography and spindle.
    const labelGrad=ctx.createRadialGradient(-0.025,-0.03,0.005,0,0,0.093);
    labelGrad.addColorStop(0,'#e1a17d'); labelGrad.addColorStop(0.45,labelColor); labelGrad.addColorStop(1,'#57251f');
    ellipse(0,0,0.092,0.084,labelGrad,'rgba(255,255,255,0.48)',0.002);
    ellipse(0,0,0.075,0.069,'rgba(0,0,0,0)','rgba(255,230,210,0.28)',0.0012);
    ctx.fillStyle='rgba(255,239,220,0.72)'; ctx.font='600 0.012px Arial'; ctx.textAlign='center';
    ctx.fillText('STEREO  •  33 RPM',0,-0.012);
    ctx.fillStyle='rgba(255,239,220,0.55)'; ctx.font='0.009px Arial'; ctx.fillText('SIDE A',0,0.018);
    ellipse(0,0,0.012,0.011,'#d6dadd','#626b70',0.0015);
    ctx.restore();

    // Tonearm pivot, counterweight, arm tube, headshell and stylus.
    const progress=(time*0.004*motion)%1;
    const stylusX=0.705-progress*0.035;
    const stylusY=0.365+progress*0.065;
    ellipse(0.82,0.263,0.078,0.072,'#080b0d','rgba(255,255,255,0.12)',0.002);
    const pivot=ctx.createRadialGradient(0.795,0.238,0.004,0.82,0.263,0.071);
    pivot.addColorStop(0,'#eef1f2'); pivot.addColorStop(0.22,'#9ba5aa'); pivot.addColorStop(0.56,'#424c52'); pivot.addColorStop(1,'#11171c');
    ellipse(0.82,0.263,0.06,0.055,pivot,'rgba(230,238,241,0.55)',0.002);
    ellipse(0.82,0.263,0.027,0.025,'#293238','#c0c9cd',0.002);
    ellipse(0.82,0.263,0.009,0.008,'#dce1e3');
    // Counterweight sits behind the pivot on the arm axis.
    ctx.save(); ctx.translate(0.82,0.263); ctx.rotate(-0.62);
    ctx.strokeStyle='#aeb8bd'; ctx.lineWidth=0.022; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0.13,-0.018); ctx.stroke();
    const weight=ctx.createLinearGradient(0.1,-0.04,0.16,0.01);
    weight.addColorStop(0,'#e1e5e7'); weight.addColorStop(0.3,'#6b777d'); weight.addColorStop(1,'#252d32');
    ellipse(0.16,-0.02,0.043,0.033,weight,'#c4cdd1',0.002);
    ctx.restore();

    // Main tonearm tube with metallic highlight and separate headshell.
    ctx.lineCap='round'; ctx.lineJoin='round';
    ctx.strokeStyle='rgba(0,0,0,0.7)'; ctx.lineWidth=0.026;
    ctx.beginPath(); ctx.moveTo(0.82,0.263); ctx.quadraticCurveTo(0.79,0.31,0.75,0.34); ctx.lineTo(stylusX,stylusY); ctx.stroke();
    const armMetal=ctx.createLinearGradient(0.74,0.3,0.82,0.36);
    armMetal.addColorStop(0,'#f1f3f3'); armMetal.addColorStop(0.35,'#78858b'); armMetal.addColorStop(0.58,'#e1e6e8'); armMetal.addColorStop(1,'#414b51');
    ctx.strokeStyle=armMetal; ctx.lineWidth=0.014;
    ctx.beginPath(); ctx.moveTo(0.82,0.263); ctx.quadraticCurveTo(0.79,0.31,0.75,0.34); ctx.lineTo(stylusX,stylusY); ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,0.65)'; ctx.lineWidth=0.002;
    ctx.beginPath(); ctx.moveTo(0.814,0.26); ctx.quadraticCurveTo(0.78,0.31,0.75,0.337); ctx.stroke();
    ctx.save(); ctx.translate(stylusX,stylusY); ctx.rotate(0.22);
    fillPoly([[-0.012,-0.012],[0.045,-0.009],[0.052,0.014],[-0.018,0.018]],'#252d32');
    fillPoly([[-0.012,-0.012],[0.045,-0.009],[0.039,-0.018],[-0.015,-0.02]],'#aeb9be');
    ctx.strokeStyle='#e4e8e9'; ctx.lineWidth=0.002; ctx.beginPath(); ctx.moveTo(0.02,0.01); ctx.lineTo(0.012,0.028); ctx.stroke();
    ctx.restore();

    // Start/stop switch, speed selector, strobe marks and status LED.
    const buttonMetal=ctx.createLinearGradient(0,0.64,0,0.73);
    buttonMetal.addColorStop(0,'#e0e5e7'); buttonMetal.addColorStop(0.45,'#68747a'); buttonMetal.addColorStop(1,'#1a2227');
    ellipse(0.84,0.69,0.034,0.031,'#080c0f');
    ellipse(0.84,0.685,0.026,0.024,buttonMetal,'rgba(255,255,255,0.35)',0.002);
    ellipse(0.84,0.682,0.014,0.013,'#313b41');
    ellipse(0.91,0.68,0.021,0.019,'#11171b','#aab4b9',0.003);
    ellipse(0.91,0.68,0.009,0.008,'#c7d0d4');
    for(let i=0;i<12;i++){
      const angle=(i/12)*Math.PI*2;
      ellipse(0.435+Math.cos(angle)*0.315,0.495+Math.sin(angle)*0.288,0.0022,0.0022,'#d4dadd');
    }
    ctx.fillStyle=pulse>0.08?`rgba(255,75,54,${0.55+pulse*0.4})`:'#9d3f34';
    ctx.beginPath(); ctx.arc(0.78,0.69,0.007+pulse*0.003,0,Math.PI*2); ctx.fill();
    ctx.restore();

    // Fine audio-responsive studio rim light.
    if(pulse>0.01){
      ctx.save(); ctx.globalCompositeOperation='screen';
      ctx.strokeStyle=`rgba(206,126,95,${pulse*0.18})`; ctx.lineWidth=Math.max(1,px(0.002));
      ctx.beginPath(); ctx.ellipse(width*0.47,height*0.51,width*0.34,height*0.27,0,0,Math.PI*2); ctx.stroke();
      ctx.restore();
    }
    grainOverlay(frame);
    vignette(ctx,width,height,readNumber(frame.config,'vignette',24));
  },
};


const ambientRain: BackgroundRenderer = {
  kind: 'background',
  id: 'ambient-rain',
  name: 'Rain',
  description: 'Procedural rain streaks over a cool night gradient. Ambient, not footage.',
  category: 'Ambient',
  controls: [
    { key: 'baseColor', label: 'Sky', type: 'color', default: '#0a0e13' },
    { key: 'accentColor', label: 'Streak', type: 'color', default: '#9db4c6' },
    {
      key: 'density',
      label: 'Density',
      type: 'slider',
      min: 20,
      max: 320,
      step: 10,
      default: 160,
      format: (v: number) => `${Math.round(v)} drops`,
    },
    { key: 'speed', label: 'Fall speed', type: 'slider', min: 0, max: 100, step: 1, default: 55 },
    { ...grainControl, default: 12 },
    { ...vignetteControl, default: 45 },
  ],
  defaultConfig: {
    baseColor: '#0a0e13',
    accentColor: '#9db4c6',
    density: 160,
    speed: 55,
    grain: 12,
    vignette: 45,
  },
  draw(frame) {
    const { ctx, width, height, time } = frame;
    const base = readString(frame.config, 'baseColor', '#0a0e13');
    const streak = readString(frame.config, 'accentColor', '#9db4c6');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, 'rgba(255,255,255,0.045)');
    sky.addColorStop(0.55, 'rgba(255,255,255,0)');
    sky.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const density = Math.round(readNumber(frame.config, 'density', 160));
    const speed = (readNumber(frame.config, 'speed', 55) / 100) * (frame.reduceMotion ? 0.15 : 1);
    const random = mulberry32(0x51ed270b);
    ctx.lineCap = 'round';
    for (let i = 0; i < density; i += 1) {
      const x = random() * width;
      const phase = random();
      const length = height * (0.04 + random() * 0.12);
      const velocity = 0.45 + random() * 0.9;
      const y = ((phase + time * velocity * speed * 0.55) % 1.2) * (height + length) - length;
      const alpha = 0.08 + random() * 0.28;
      ctx.strokeStyle = withAlpha(streak, alpha);
      ctx.lineWidth = Math.max(1, width * 0.0011 * (0.6 + random()));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - length * 0.22, y + length);
      ctx.stroke();
    }

    // Haze band near the horizon.
    const haze = ctx.createLinearGradient(0, height * 0.55, 0, height);
    haze.addColorStop(0, 'rgba(157,180,198,0)');
    haze.addColorStop(1, 'rgba(157,180,198,0.09)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, width, height);

    grainOverlay(frame);
    vignette(ctx, width, height, readNumber(frame.config, 'vignette', 45));
  },
};

const ambientEmbers: BackgroundRenderer = {
  kind: 'background',
  id: 'ambient-embers',
  name: 'Embers',
  description: 'Drifting warm particles over deep shadow. Procedural ambience, not footage.',
  category: 'Ambient',
  controls: [
    { key: 'baseColor', label: 'Shadow', type: 'color', default: '#0b0705' },
    { key: 'accentColor', label: 'Ember', type: 'color', default: '#e08a3c' },
    {
      key: 'density',
      label: 'Particles',
      type: 'slider',
      min: 10,
      max: 220,
      step: 5,
      default: 70,
      format: (v: number) => `${Math.round(v)}`,
    },
    {
      key: 'glow',
      label: 'Glow',
      type: 'slider',
      min: 0,
      max: 100,
      step: 1,
      default: 55,
      format: (v: number) => `${Math.round(v)}%`,
    },
    { ...grainControl, default: 14 },
    { ...vignetteControl, default: 55 },
  ],
  defaultConfig: {
    baseColor: '#0b0705',
    accentColor: '#e08a3c',
    density: 70,
    glow: 55,
    grain: 14,
    vignette: 55,
  },
  draw(frame) {
    const { ctx, width, height, time } = frame;
    const base = readString(frame.config, 'baseColor', '#0b0705');
    const ember = readString(frame.config, 'accentColor', '#e08a3c');
    const glow = readNumber(frame.config, 'glow', 55) / 100;
    const density = Math.round(readNumber(frame.config, 'density', 70));
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    const floor = ctx.createRadialGradient(
      width * 0.5,
      height * 1.05,
      0,
      width * 0.5,
      height * 1.05,
      Math.max(width, height) * 0.9,
    );
    floor.addColorStop(0, withAlpha(ember, 0.35 * glow));
    floor.addColorStop(1, withAlpha(ember, 0));
    ctx.fillStyle = floor;
    ctx.fillRect(0, 0, width, height);

    const random = mulberry32(0x2f8f3a1);
    const speed = frame.reduceMotion ? 0.15 : 1;
    for (let i = 0; i < density; i += 1) {
      const seedX = random();
      const seedSpeed = 0.03 + random() * 0.07;
      const size = Math.min(width, height) * (0.0016 + random() * 0.005);
      const wander = Math.sin(time * 0.8 + random() * 10) * width * 0.02;
      const x = seedX * width + wander;
      const progress = (random() * 0.6 + time * seedSpeed * speed) % 1.25;
      const y = height * (1.05 - progress * 1.1);
      const alpha = Math.max(0, 1 - progress) * (0.25 + random() * 0.6);
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, size * 4);
      gradient.addColorStop(0, withAlpha(ember, alpha));
      gradient.addColorStop(0.4, withAlpha(ember, alpha * 0.35));
      gradient.addColorStop(1, withAlpha(ember, 0));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, size * 4, 0, Math.PI * 2);
      ctx.fill();
    }

    grainOverlay(frame);
    vignette(ctx, width, height, readNumber(frame.config, 'vignette', 55));
  },
};

const auroraBand: BackgroundRenderer = {
  kind: 'background',
  id: 'aurora-band',
  name: 'Aurora band',
  description: 'Drifting curtains of polar light over a twinkling starfield. Procedural, not footage.',
  category: 'Ambient',
  controls: [
    { key: 'baseColor', label: 'Sky', type: 'color', default: '#05070f' },
    { key: 'accentColor', label: 'Curtain', type: 'color', default: '#59f0c4' },
    { key: 'motion', label: 'Drift', type: 'slider', min: 0, max: 100, step: 1, default: 45 },
    { ...grainControl, default: 8 },
    { ...vignetteControl, default: 40 },
  ],
  defaultConfig: { baseColor: '#05070f', accentColor: '#59f0c4', motion: 45, grain: 8, vignette: 40 },
  draw(frame) {
    const { ctx, width, height, time } = frame;
    const base = readString(frame.config, 'baseColor', '#05070f');
    const accent = readString(frame.config, 'accentColor', '#59f0c4');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    // Fixed starfield with an optional slow twinkle.
    const stars = mulberry32(0xa11ce);
    for (let i = 0; i < 170; i += 1) {
      const x = stars() * width;
      const y = stars() * height * 0.82;
      const size = stars() < 0.85 ? 1 : 2;
      const phase = stars() * Math.PI * 2;
      const twinkle = frame.reduceMotion ? 0.7 : 0.5 + 0.5 * Math.sin(time * 1.6 + phase);
      ctx.fillStyle = `rgba(255,255,255,${Math.max(0.12, twinkle * 0.85).toFixed(3)})`;
      ctx.fillRect(x, y, size, size);
    }

    // Four sine-swept curtains, brightest overhead, sinking toward the horizon.
    const drift = (readNumber(frame.config, 'motion', 45) / 100) * (frame.reduceMotion ? 0 : 1);
    const t = time * (0.15 + drift * 0.55);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const horizon = height * 0.78;
    const rowStep = Math.max(4, Math.round(height / 90));
    for (let band = 0; band < 4; band += 1) {
      const seed = mulberry32(0x51f7 + band * 97);
      const baseX = width * (0.18 + band * 0.21) + (seed() - 0.5) * width * 0.08;
      const amplitude = width * (0.03 + seed() * 0.05);
      const halfWidth = width * (0.1 + seed() * 0.07);
      for (let y = 0; y < horizon; y += rowStep) {
        const rowPhase = y * 0.014 + t * 2 + band * 1.9;
        const centerX =
          baseX + Math.sin(rowPhase) * amplitude + Math.sin(rowPhase * 0.5 + band) * amplitude * 0.4;
        const vertical = Math.pow(1 - y / horizon, 1.4);
        const alpha = vertical * (0.1 + 0.1 * Math.abs(Math.sin(rowPhase * 0.7)));
        if (alpha <= 0.01) continue;
        const grad = ctx.createLinearGradient(centerX - halfWidth, 0, centerX + halfWidth, 0);
        grad.addColorStop(0, withAlpha(accent, 0));
        grad.addColorStop(0.5, withAlpha(accent, alpha));
        grad.addColorStop(1, withAlpha(accent, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(centerX - halfWidth, y, halfWidth * 2, rowStep + 1);
      }
    }
    ctx.restore();

    // Darkness gathers toward the ground.
    const sink = ctx.createLinearGradient(0, height * 0.45, 0, height);
    sink.addColorStop(0, 'rgba(0,0,0,0)');
    sink.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = sink;
    ctx.fillRect(0, height * 0.45, width, height * 0.55);

    grainOverlay(frame);
    vignette(ctx, width, height, readNumber(frame.config, 'vignette', 40));
  },
};

const lightRays: BackgroundRenderer = {
  kind: 'background',
  id: 'light-rays',
  name: 'Light rays',
  description: 'Volumetric shafts fanning from a high light source, with slow sway and drifting motes. Procedural.',
  category: 'Visual assets',
  controls: [
    { key: 'baseColor', label: 'Room', type: 'color', default: '#0b0d12' },
    { key: 'rayColor', label: 'Shaft', type: 'color', default: '#ffe3b0' },
    { key: 'count', label: 'Rays', type: 'slider', min: 3, max: 14, step: 1, default: 7, format: (v: number) => `${Math.round(v)} rays` },
    { key: 'motion', label: 'Sway', type: 'slider', min: 0, max: 100, step: 1, default: 50 },
    { ...grainControl, default: 10 },
    { ...vignetteControl, default: 45 },
  ],
  defaultConfig: { baseColor: '#0b0d12', rayColor: '#ffe3b0', count: 7, motion: 50, grain: 10, vignette: 45 },
  draw(frame) {
    const { ctx, width, height, time } = frame;
    const base = readString(frame.config, 'baseColor', '#0b0d12');
    const rayColour = readString(frame.config, 'rayColor', '#ffe3b0');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    const originX = width * 0.5;
    const originY = -height * 0.12;
    const glow = ctx.createRadialGradient(originX, originY, 0, originX, originY, Math.hypot(width, height) * 0.7);
    glow.addColorStop(0, withAlpha(rayColour, 0.2));
    glow.addColorStop(0.45, withAlpha(rayColour, 0.05));
    glow.addColorStop(1, withAlpha(rayColour, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    const count = Math.min(14, Math.max(3, Math.round(readNumber(frame.config, 'count', 7))));
    const sway = (readNumber(frame.config, 'motion', 50) / 100) * (frame.reduceMotion ? 0 : 1);
    const t = time * 0.18 * (0.3 + sway);
    const reach = Math.hypot(width, height) * 1.15;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const random = mulberry32(0x9a3b);
    for (let i = 0; i < count; i += 1) {
      const spread = 1.35 / count;
      const centre = (i - (count - 1) / 2) * spread;
      const angle = Math.PI / 2 + centre * 0.62 + Math.sin(t * 2 + i * 1.3) * 0.05 * (0.4 + sway);
      const strength = 0.05 + random() * 0.07;
      const endHalf = reach * (0.06 + (i % 3) * 0.02);
      ctx.save();
      ctx.translate(originX, originY);
      ctx.rotate(angle);
      const grad = ctx.createLinearGradient(0, 0, reach, 0);
      grad.addColorStop(0, withAlpha(rayColour, Math.min(0.35, strength * 2.2)));
      grad.addColorStop(0.5, withAlpha(rayColour, strength));
      grad.addColorStop(1, withAlpha(rayColour, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(reach, -endHalf);
      ctx.lineTo(reach, endHalf);
      ctx.lineTo(0, 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Motes drifting through the shafts.
    const motes = mulberry32(0xd07);
    ctx.save();
    for (let i = 0; i < 26; i += 1) {
      const px = motes() * width;
      const baseY = motes() * height;
      const speed = 0.2 + motes() * 0.5;
      const y = frame.reduceMotion ? baseY : ((baseY + time * speed * 8) % (height + 10)) - 5;
      ctx.fillStyle = withAlpha(rayColour, 0.08 + motes() * 0.2);
      ctx.fillRect(px + Math.sin(time + i) * 4, y, 1.5, 1.5);
    }
    ctx.restore();

    grainOverlay(frame);
    vignette(ctx, width, height, readNumber(frame.config, 'vignette', 45));
  },
};

const motionLoop: BackgroundRenderer = {
  kind: 'background',
  id: 'motion-loop',
  name: 'Motion loop',
  description: 'A bundled video loop playing as the backdrop — silent, seamless and exported with the composition.',
  category: 'Motion loops',
  controls: [
    {
      key: 'loop',
      label: 'Clip',
      type: 'select',
      default: LOOP_OPTIONS[0]?.value ?? 'aurora-veil',
      options: LOOP_OPTIONS,
      hint: 'Bundled clips; none need a download.',
    },
    {
      key: 'fit',
      label: 'Crop',
      type: 'select',
      default: 'cover',
      options: [
        { value: 'cover', label: 'Fill frame' },
        { value: 'contain', label: 'Fit inside' },
      ],
    },
    { key: 'dim', label: 'Dim', type: 'slider', min: 0, max: 100, step: 1, default: 0, format: (v: number) => `${Math.round(v)}%` },
  ],
  defaultConfig: { loop: LOOP_OPTIONS[0]?.value ?? 'aurora-veil', fit: 'cover', dim: 0 },
  draw(frame) {
    const { ctx, width, height } = frame;
    const requested = readString(frame.config, 'loop', LOOP_OPTIONS[0]?.value ?? 'aurora-veil');
    const known = LOOP_OPTIONS.some((option) => option.value === requested);
    const slug = known ? requested : (LOOP_OPTIONS[0]?.value ?? '');
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, 0, width, height);
    const video = getLoopVideo(slug);
    if (!video) return;
    if (frame.reduceMotion) {
      parkLoop(video);
    } else {
      requestLoopPlay(video);
    }
    if (video.readyState < 2 || video.videoWidth === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.font = '500 24px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Loop loading…', width / 2, height / 2);
      ctx.textAlign = 'left';
      return;
    }
    const cover = readString(frame.config, 'fit', 'cover') === 'cover';
    const scale = cover
      ? Math.max(width / video.videoWidth, height / video.videoHeight)
      : Math.min(width / video.videoWidth, height / video.videoHeight);
    const drawWidth = video.videoWidth * scale;
    const drawHeight = video.videoHeight * scale;
    ctx.drawImage(video, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    const dim = readNumber(frame.config, 'dim', 0) / 100;
    if (dim > 0) {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.9, dim)})`;
      ctx.fillRect(0, 0, width, height);
    }
  },
};

const projectVideo: BackgroundRenderer = {
  kind: 'background',
  id: 'project-video',
  name: 'Project video',
  description: 'The video imported into this project, cropped to fill the frame. No audio is used.',
  category: 'Footage',
  controls: [
    { key: 'fit', label: 'Crop', type: 'select', default: 'cover', options: [
      { value: 'cover', label: 'Fill frame' },
      { value: 'contain', label: 'Fit inside' },
    ] },
    { key: 'dim', label: 'Dim', type: 'slider', min: 0, max: 100, step: 1, default: 0, format: (v: number) => `${Math.round(v)}%` },
  ],
  defaultConfig: { fit: 'cover', dim: 0 },
  draw(frame) {
    const { ctx, width, height, video } = frame;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    if (!video || video.readyState < 2 || video.videoWidth === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.font = '500 24px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Video not ready', width / 2, height / 2);
      ctx.textAlign = 'left';
      return;
    }
    const cover = readString(frame.config, 'fit', 'cover') === 'cover';
    const scale = cover
      ? Math.max(width / video.videoWidth, height / video.videoHeight)
      : Math.min(width / video.videoWidth, height / video.videoHeight);
    const drawWidth = video.videoWidth * scale;
    const drawHeight = video.videoHeight * scale;
    ctx.drawImage(video, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    const dim = readNumber(frame.config, 'dim', 0) / 100;
    if (dim > 0) {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.9, dim)})`;
      ctx.fillRect(0, 0, width, height);
    }
  },
};

/** Whether a background requires an imported video to be meaningful. */
export function backgroundRequiresVideo(id: string): boolean {
  return id === 'project-video';
}

/** Whether a background renderer uses the `vignette` control. */
export function backgroundHasVignette(frame: FrameBase): boolean {
  return readBoolean(frame.config, 'vignette', false) !== false;
}


/**
 * Obscura Mesh — an original, locally rendered gradient treatment inspired by
 * the depth, soft colour fields and restrained texture of premium gradient art.
 * No remote assets, shaders or third-party runtime are required.
 */
const obscuraMesh: BackgroundRenderer = {
  kind: 'background',
  id: 'obscura-mesh',
  name: 'Obscura Mesh',
  description: 'Layered, softly blended colour fields with atmospheric depth and fine film grain.',
  category: 'Visual assets',
  controls: [
    { key: 'baseColor', label: 'Base', type: 'color', default: '#09090d' },
    { key: 'colorA', label: 'Colour one', type: 'color', default: '#65364f' },
    { key: 'colorB', label: 'Colour two', type: 'color', default: '#24515b' },
    { key: 'colorC', label: 'Highlight', type: 'color', default: '#c17a55' },
    {
      key: 'blend',
      label: 'Blend character',
      type: 'select',
      default: 'soft',
      options: [
        { value: 'soft', label: 'Soft bloom' },
        { value: 'veil', label: 'Atmospheric veil' },
        { value: 'prism', label: 'Prismatic' },
      ],
    },
    { ...motionControl, default: 28 },
    { ...grainControl, default: 16 },
    { ...vignetteControl, default: 28 },
  ],
  defaultConfig: {
    baseColor: '#09090d',
    colorA: '#65364f',
    colorB: '#24515b',
    colorC: '#c17a55',
    blend: 'soft',
    motion: 28,
    grain: 16,
    vignette: 28,
  },
  draw(frame) {
    const { ctx, width, height, time } = frame;
    const base = readString(frame.config, 'baseColor', '#09090d');
    const colours = [
      readString(frame.config, 'colorA', '#65364f'),
      readString(frame.config, 'colorB', '#24515b'),
      readString(frame.config, 'colorC', '#c17a55'),
    ];
    const blend = readString(frame.config, 'blend', 'soft');
    const motion = motionValue(frame);
    const phase = time * (0.035 + motion * 0.12);
    const scale = Math.max(width, height);

    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    // Broad, overlapping radial fields create a smooth mesh without banding.
    const fields = blend === 'veil'
      ? [
          { x: 0.18, y: 0.18, dx: 0.08, dy: 0.06, radius: 0.82, colour: colours[0]!, alpha: 0.78 },
          { x: 0.78, y: 0.34, dx: 0.07, dy: 0.09, radius: 0.88, colour: colours[1]!, alpha: 0.62 },
          { x: 0.48, y: 0.92, dx: 0.1, dy: 0.04, radius: 0.76, colour: colours[2]!, alpha: 0.48 },
        ]
      : blend === 'prism'
        ? [
            { x: 0.16, y: 0.55, dx: 0.11, dy: 0.08, radius: 0.72, colour: colours[0]!, alpha: 0.88 },
            { x: 0.84, y: 0.28, dx: 0.09, dy: 0.1, radius: 0.68, colour: colours[1]!, alpha: 0.78 },
            { x: 0.57, y: 0.92, dx: 0.12, dy: 0.05, radius: 0.7, colour: colours[2]!, alpha: 0.7 },
          ]
        : [
            { x: 0.27, y: 0.3, dx: 0.09, dy: 0.07, radius: 0.76, colour: colours[0]!, alpha: 0.84 },
            { x: 0.77, y: 0.62, dx: 0.08, dy: 0.09, radius: 0.72, colour: colours[1]!, alpha: 0.72 },
            { x: 0.42, y: 0.94, dx: 0.1, dy: 0.05, radius: 0.68, colour: colours[2]!, alpha: 0.58 },
          ];

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    fields.forEach((field, index) => {
      const angle = phase * (index % 2 === 0 ? 1 : -0.82) + index * 2.2;
      const x = width * (field.x + Math.sin(angle) * field.dx * motion);
      const y = height * (field.y + Math.cos(angle * 0.87) * field.dy * motion);
      const radius = scale * field.radius;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, withAlpha(field.colour, field.alpha));
      gradient.addColorStop(0.34, withAlpha(field.colour, field.alpha * 0.58));
      gradient.addColorStop(0.72, withAlpha(field.colour, field.alpha * 0.13));
      gradient.addColorStop(1, withAlpha(field.colour, 0));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    });
    ctx.restore();

    // A quiet directional wash adds depth while keeping the centre readable.
    const wash = ctx.createLinearGradient(0, 0, width, height);
    wash.addColorStop(0, 'rgba(255,255,255,0.045)');
    wash.addColorStop(0.48, 'rgba(255,255,255,0)');
    wash.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);

    grainOverlay(frame);
    vignette(ctx, width, height, readNumber(frame.config, 'vignette', 28));
  },
};



/**
 * Synthwave Horizon — premium outrun landscape, rendered locally.
 * Fixed art direction, layered atmospheric depth and seamless audio-reactive motion.
 */
const synthwaveHorizon: BackgroundRenderer = {
  kind: 'background',
  id: 'synthwave-horizon',
  name: 'Synthwave Horizon',
  description: 'A cinematic outrun sunset with atmospheric mountain layers, illuminated skyline, starfield and a deep perspective grid.',
  category: 'Visual assets',
  controls: [
    { key: 'skyColor', label: 'Sky', type: 'color', default: '#08051c' },
    { key: 'pinkColor', label: 'Neon pink', type: 'color', default: '#ff3b9d' },
    { key: 'blueColor', label: 'Neon blue', type: 'color', default: '#42dcff' },
    { key: 'gridIntensity', label: 'Grid intensity', type: 'slider', min: 0, max: 100, step: 1, default: 68, format: (v: number) => Math.round(v) + '%' },
    { key: 'motion', label: 'Grid speed', type: 'slider', min: 0, max: 100, step: 1, default: 38, format: (v: number) => Math.round(v) + '%' },
    { key: 'audio', label: 'Audio response', type: 'switch', default: true },
    { ...grainControl, default: 4 },
    { ...vignetteControl, default: 22 },
  ],
  defaultConfig: {
    skyColor: '#08051c',
    pinkColor: '#ff3b9d',
    blueColor: '#42dcff',
    gridIntensity: 68,
    motion: 38,
    audio: true,
    grain: 4,
    vignette: 22,
  },
  draw(frame) {
    const { ctx, width, height, time, audio } = frame;
    const sky = readString(frame.config, 'skyColor', '#08051c');
    const pink = readString(frame.config, 'pinkColor', '#ff3b9d');
    const blue = readString(frame.config, 'blueColor', '#42dcff');
    const intensity = readNumber(frame.config, 'gridIntensity', 68) / 100;
    const motion = frame.reduceMotion ? 0 : readNumber(frame.config, 'motion', 38) / 100;
    const audioOn = readBoolean(frame.config, 'audio', true);
    const beat = audioOn ? Math.max(0, Math.min(1, audio.level * 0.62 + audio.beat * 0.38)) : 0;
    const horizon = height * 0.585;
    const unit = Math.min(width, height);

    // Deep violet atmosphere with a warm dusk band and restrained upper-sky falloff.
    const skyGradient = ctx.createLinearGradient(0, 0, 0, height);
    skyGradient.addColorStop(0, sky);
    skyGradient.addColorStop(0.36, '#171039');
    skyGradient.addColorStop(0.67, '#45204f');
    skyGradient.addColorStop(1, '#10091f');
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, width, height);

    // Fine, deterministic stars; subtle twinkle never changes their positions.
    const starRandom = mulberry32(0x5a17c0de);
    for (let i = 0; i < 112; i += 1) {
      const x = starRandom() * width;
      const y = starRandom() * horizon * 0.72;
      const radius = 0.45 + starRandom() * Math.max(0.7, unit * 0.0011);
      const twinkle = 0.32 + 0.48 * (0.5 + 0.5 * Math.sin(time * (0.35 + starRandom() * 0.7) + i * 1.7));
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = i % 9 === 0 ? '#ffb9df' : '#d9d9ff';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Atmospheric haze and a broad horizon bloom.
    const haze = ctx.createLinearGradient(0, horizon - height * 0.24, 0, horizon + height * 0.16);
    haze.addColorStop(0, withAlpha(pink, 0));
    haze.addColorStop(0.55, withAlpha(pink, 0.075 + beat * 0.045));
    haze.addColorStop(0.82, withAlpha('#ff8bba', 0.12 + beat * 0.08));
    haze.addColorStop(1, withAlpha(blue, 0));
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizon - height * 0.24, width, height * 0.4);

    const halo = ctx.createRadialGradient(width * 0.5, horizon * 0.8, 0, width * 0.5, horizon * 0.8, width * 0.48);
    halo.addColorStop(0, withAlpha(pink, 0.25 + beat * 0.14));
    halo.addColorStop(0.46, withAlpha(pink, 0.1 + beat * 0.04));
    halo.addColorStop(1, withAlpha(pink, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, horizon + height * 0.18);

    // Large striped sun with a soft outer bloom and crisp horizontal cut-outs.
    const sunRadius = Math.min(width * 0.142, height * 0.235);
    const sunX = width * 0.5;
    const sunY = horizon * 0.69;
    ctx.save();
    ctx.shadowColor = pink;
    ctx.shadowBlur = unit * (0.045 + beat * 0.025);
    const sun = ctx.createLinearGradient(0, sunY - sunRadius, 0, sunY + sunRadius);
    sun.addColorStop(0, '#ffe7bd');
    sun.addColorStop(0.26, '#ffb2a8');
    sun.addColorStop(0.7, '#ff639f');
    sun.addColorStop(1, pink);
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 7; i += 1) {
      const y = sunY + sunRadius * (0.16 + i * 0.105);
      const thickness = Math.max(1.5, sunRadius * (0.018 + i * 0.004));
      ctx.fillRect(sunX - sunRadius - 2, y, sunRadius * 2 + 4, thickness);
    }
    ctx.restore();

    // Distant mountain silhouettes with fixed seeded profiles and atmospheric separation.
    const mountain = (seed: number, baseY: number, amplitude: number, colour: string, drift: number) => {
      const random = mulberry32(seed);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(0, horizon + height * 0.025);
      const steps = 42;
      for (let i = 0; i <= steps; i += 1) {
        const x = (i / steps) * width;
        const broad = Math.sin(i * 0.47 + seed) * amplitude * 0.2;
        const peak = baseY - random() * amplitude - broad;
        ctx.lineTo(x, peak + drift);
      }
      ctx.lineTo(width, horizon + height * 0.04);
      ctx.closePath();
      ctx.fill();
    };
    mountain(0x71a1, horizon * 0.88, height * 0.17, '#34204e', -height * 0.015);
    mountain(0x92b3, horizon * 0.94, height * 0.105, '#1d153b', height * 0.025);
    mountain(0x18f4, horizon * 0.98, height * 0.065, '#100d2a', height * 0.055);

    // Tiny distant city silhouette and warm window lights add a sense of scale.
    const cityY = horizon + height * 0.005;
    ctx.fillStyle = '#0d0a24';
    let cityX = 0;
    const cityRandom = mulberry32(0xc17a5e);
    while (cityX < width) {
      const buildingWidth = width * (0.006 + cityRandom() * 0.014);
      const buildingHeight = height * (0.018 + cityRandom() * 0.055);
      ctx.fillRect(cityX, cityY - buildingHeight, buildingWidth, buildingHeight + height * 0.012);
      if (buildingWidth > width * 0.012) {
        ctx.fillStyle = withAlpha('#ff9cbd', 0.42);
        for (let wy = cityY - buildingHeight + height * 0.009; wy < cityY - height * 0.006; wy += height * 0.014) {
          if (cityRandom() > 0.38) ctx.fillRect(cityX + buildingWidth * 0.28, wy, Math.max(1, buildingWidth * 0.12), Math.max(1, height * 0.003));
        }
        ctx.fillStyle = '#0d0a24';
      }
      cityX += buildingWidth + width * 0.002;
    }

    // Neon horizon seam and a fine reflected colour wash across the ground.
    const horizonGlow = ctx.createLinearGradient(0, horizon - height * 0.025, 0, horizon + height * 0.13);
    horizonGlow.addColorStop(0, withAlpha(pink, 0));
    horizonGlow.addColorStop(0.2, withAlpha(pink, intensity * (0.52 + beat * 0.3)));
    horizonGlow.addColorStop(0.55, withAlpha('#ff83bd', intensity * 0.18));
    horizonGlow.addColorStop(1, withAlpha(blue, 0));
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, horizon - height * 0.025, width, height * 0.15);

    // Perspective grid: smooth vanishing-point rays and a seamless scrolling cadence.
    const phase = ((time * (0.1 + motion * 0.62)) % 1 + 1) % 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, width, height - horizon);
    ctx.clip();
    const ground = ctx.createLinearGradient(0, horizon, 0, height);
    ground.addColorStop(0, '#160d31');
    ground.addColorStop(0.55, '#0a0821');
    ground.addColorStop(1, '#050516');
    ctx.fillStyle = ground;
    ctx.fillRect(0, horizon, width, height - horizon);

    const reflection = ctx.createRadialGradient(width * 0.5, horizon, 0, width * 0.5, horizon, width * 0.7);
    reflection.addColorStop(0, withAlpha(pink, 0.12 + beat * 0.08));
    reflection.addColorStop(1, withAlpha(pink, 0));
    ctx.fillStyle = reflection;
    ctx.fillRect(0, horizon, width, height - horizon);

    ctx.lineWidth = Math.max(1, width * 0.00105);
    ctx.shadowColor = blue;
    ctx.shadowBlur = unit * 0.012 * intensity;
    ctx.strokeStyle = withAlpha(blue, 0.46 * intensity);
    for (let i = -14; i <= 14; i += 1) {
      const bottomX = width * 0.5 + (i / 14) * width * 1.28;
      ctx.beginPath();
      ctx.moveTo(width * 0.5, horizon);
      ctx.lineTo(bottomX, height * 1.02);
      ctx.stroke();
    }

    ctx.shadowColor = pink;
    ctx.shadowBlur = unit * 0.009 * intensity;
    ctx.strokeStyle = withAlpha(pink, 0.55 * intensity);
    for (let i = 0; i <= 25; i += 1) {
      const depth = ((i / 25 + phase) % 1);
      const eased = depth * depth;
      const y = horizon + eased * (height - horizon) * 1.1;
      ctx.globalAlpha = (0.18 + depth * 0.72) * intensity;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // Foreground edge falloff and restrained finishing texture.
    const groundShade = ctx.createLinearGradient(0, horizon, 0, height);
    groundShade.addColorStop(0, 'rgba(8,4,25,0)');
    groundShade.addColorStop(1, 'rgba(3,2,13,0.5)');
    ctx.fillStyle = groundShade;
    ctx.fillRect(0, horizon, width, height - horizon);
    grainOverlay(frame);
    vignette(ctx, width, height, readNumber(frame.config, 'vignette', 22));
  },
};

export const BACKGROUND_RENDERERS: BackgroundRenderer[] = [
  solid,
  nightGradient,
  grainField,
  prismBloom,
  obscuraMesh,
  synthwaveHorizon,
  vinylTurntable,
  ambientRain,
  ambientEmbers,
  auroraBand,
  lightRays,
  motionLoop,
  projectVideo,
];
