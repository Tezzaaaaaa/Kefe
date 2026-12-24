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
  description: 'A detailed, animated record deck in a three-quarter studio view. The vinyl spins, the tonearm tracks inward and the platter responds subtly to the music.',
  category: 'Visual assets',
  controls: [
    { key: 'deckColor', label: 'Deck finish', type: 'color', default: '#252a30', group: 'Appearance' },
    { key: 'labelColor', label: 'Record label', type: 'color', default: '#d34d35', group: 'Appearance' },
    { key: 'speed', label: 'Rotation speed', type: 'slider', min: 0, max: 100, step: 1, default: 42, format: (v: number) => `${Math.round(v)}%`, group: 'Motion' },
    { key: 'audioResponse', label: 'Audio response', type: 'switch', default: true, group: 'Motion' },
    { key: 'grain', label: 'Film grain', type: 'slider', min: 0, max: 100, step: 1, default: 8, group: 'Finish' },
    { key: 'vignette', label: 'Vignette', type: 'slider', min: 0, max: 100, step: 1, default: 32, group: 'Finish' },
  ],
  defaultConfig: { deckColor: '#252a30', labelColor: '#d34d35', speed: 42, audioResponse: true, grain: 8, vignette: 32 },
  draw(frame) {
    const { ctx, width, height, time, audio } = frame;
    const deck = readString(frame.config, 'deckColor', '#252a30');
    const label = readString(frame.config, 'labelColor', '#d34d35');
    const speed = readNumber(frame.config, 'speed', 42) / 100;
    const audioOn = readBoolean(frame.config, 'audioResponse', true);
    const pulse = audioOn ? Math.min(1, audio.bass * 0.55 + audio.beat * 0.45) : 0;
    const motion = frame.reduceMotion ? 0 : 1;

    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#111820');
    bg.addColorStop(0.55, '#202a32');
    bg.addColorStop(1, '#080c11');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const halo = ctx.createRadialGradient(width * 0.5, height * 0.43, 0, width * 0.5, height * 0.43, width * 0.62);
    halo.addColorStop(0, `rgba(170,190,205,${0.12 + pulse * 0.07})`);
    halo.addColorStop(1, 'rgba(80,100,120,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);

    // A low studio surface gives the deck a grounded, three-quarter view.
    ctx.save();
    ctx.translate(width * 0.08, height * 0.08);
    ctx.scale(width * 0.84, height * 0.82);
    const polygon = (points: [number, number][], fill: string | CanvasGradient | CanvasPattern, stroke?: string) => {
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.0035; ctx.stroke(); }
    };

    const shadow = ctx.createRadialGradient(0.5, 0.65, 0.08, 0.5, 0.65, 0.58);
    shadow.addColorStop(0, 'rgba(0,0,0,0.72)');
    shadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(-0.05, 0.12, 1.1, 0.9);

    const table = ctx.createLinearGradient(0, 0.65, 0, 1);
    table.addColorStop(0, '#343b40');
    table.addColorStop(1, '#10161b');
    polygon([[0,0.79],[1,0.79],[1,1],[0,1]], table);
    polygon([[0.035,0.25],[0.94,0.19],[0.985,0.83],[0.075,0.91]], '#090d11');
    polygon([[0.075,0.21],[0.94,0.16],[0.975,0.78],[0.09,0.86]], deck, 'rgba(220,230,235,0.18)');
    polygon([[0.09,0.86],[0.975,0.78],[0.985,0.83],[0.075,0.91]], '#080b0e');
    polygon([[0.94,0.16],[0.975,0.78],[0.985,0.83],[0.95,0.22]], '#11171c');

    // Brushed-metal inset platter and rotating black vinyl.
    ctx.save();
    ctx.translate(0.46, 0.51);
    ctx.rotate(-0.035);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.ellipse(0.008, 0.018, 0.325, 0.302, 0, 0, Math.PI * 2); ctx.fill();
    const metal = ctx.createLinearGradient(-0.3, -0.2, 0.3, 0.25);
    metal.addColorStop(0, '#aab3b8'); metal.addColorStop(0.45, '#414a50'); metal.addColorStop(1, '#171d22');
    ctx.fillStyle = metal;
    ctx.beginPath(); ctx.ellipse(0, 0, 0.316, 0.292, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(235,242,245,0.45)'; ctx.lineWidth = 0.004;
    ctx.beginPath(); ctx.ellipse(0, 0, 0.305, 0.281, 0, 0, Math.PI * 2); ctx.stroke();

    const rotation = time * (0.35 + speed * 3.1) * motion;
    ctx.save();
    ctx.rotate(rotation);
    const record = ctx.createRadialGradient(-0.09, -0.11, 0.01, 0, 0, 0.282);
    record.addColorStop(0, '#34383b'); record.addColorStop(0.45, '#080a0c'); record.addColorStop(1, '#171b1f');
    ctx.fillStyle = record;
    ctx.beginPath(); ctx.ellipse(0, 0, 0.282, 0.26, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 13; i += 1) {
      const r = 0.105 + i * 0.013;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(205,215,220,0.17)' : 'rgba(255,255,255,0.075)';
      ctx.lineWidth = 0.0015 + (i % 2) * 0.0007;
      ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.922, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = label;
    ctx.beginPath(); ctx.ellipse(0, 0, 0.092, 0.085, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.002;
    ctx.beginPath(); ctx.ellipse(0, 0, 0.076, 0.07, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(20,20,20,0.75)';
    ctx.beginPath(); ctx.ellipse(0, 0, 0.031, 0.029, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#c8d0d4';
    ctx.beginPath(); ctx.ellipse(0, 0, 0.012, 0.011, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Tonearm assembly; the stylus slowly follows the groove toward the label.
    const track = (time * 0.008 * motion) % 1;
    const armX = 0.785 - track * 0.035;
    const armY = 0.355 + track * 0.07;
    ctx.fillStyle = '#0b1014';
    ctx.beginPath(); ctx.ellipse(0.82, 0.27, 0.073, 0.067, 0, 0, Math.PI * 2); ctx.fill();
    const baseMetal = ctx.createRadialGradient(0.8, 0.24, 0.005, 0.82, 0.27, 0.075);
    baseMetal.addColorStop(0, '#dce2e4'); baseMetal.addColorStop(0.5, '#69757b'); baseMetal.addColorStop(1, '#20282e');
    ctx.fillStyle = baseMetal;
    ctx.beginPath(); ctx.ellipse(0.82, 0.27, 0.057, 0.052, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b9c3c8'; ctx.lineWidth = 0.018; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0.82, 0.27); ctx.lineTo(armX, armY); ctx.stroke();
    ctx.strokeStyle = '#252e34'; ctx.lineWidth = 0.009;
    ctx.beginPath(); ctx.moveTo(0.82, 0.27); ctx.lineTo(armX, armY); ctx.stroke();
    ctx.fillStyle = '#c4cdd1';
    ctx.beginPath(); ctx.ellipse(armX, armY, 0.025, 0.018, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#080b0e';
    ctx.beginPath(); ctx.arc(armX - 0.018, armY + 0.014, 0.006, 0, Math.PI * 2); ctx.fill();

    // Controls and status lights on the lower-right deck edge.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i === 1 ? '#cbd2d5' : '#69747a';
      ctx.beginPath(); ctx.arc(0.83 + i * 0.047, 0.69, 0.012, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 0.003;
      ctx.beginPath(); ctx.arc(0.83 + i * 0.047, 0.69, 0.017, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = pulse > 0.08 ? `rgba(255,85,65,${0.55 + pulse * 0.4})` : '#a64a3c';
    ctx.beginPath(); ctx.arc(0.79, 0.69, 0.006 + pulse * 0.004, 0, Math.PI * 2); ctx.fill();

    // Soft reflections across the plinth keep the surfaces dimensional.
    const sheen = ctx.createLinearGradient(0.08, 0.18, 0.8, 0.8);
    sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
    sheen.addColorStop(0.35, 'rgba(255,255,255,0.025)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.18)');
    polygon([[0.075,0.21],[0.94,0.16],[0.975,0.78],[0.09,0.86]], sheen);
    ctx.restore();

    // A quiet audio halo sits behind the object rather than obscuring it.
    if (pulse > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = `rgba(224,115,92,${pulse * 0.24})`;
      ctx.lineWidth = Math.max(1, width * 0.002);
      ctx.beginPath(); ctx.ellipse(width * 0.47, height * 0.51, width * (0.26 + pulse * 0.012), height * (0.22 + pulse * 0.012), 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    grainOverlay(frame);
    vignette(ctx, width, height, readNumber(frame.config, 'vignette', 32));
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
  description: 'A bundled original 4K loop playing as the backdrop — silent, seamless and exported with the composition.',
  category: 'Motion loops',
  controls: [
    {
      key: 'loop',
      label: 'Clip',
      type: 'select',
      default: LOOP_OPTIONS[0]?.value ?? 'aurora-veil',
      options: LOOP_OPTIONS,
      hint: 'Ten original loops ship with Kefe Studio; none need a download.',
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
 * Synthwave Horizon — an original, deterministic outrun landscape.
 * The grid scrolls in a seamless cycle; mountain silhouettes and sun remain
 * compositionally fixed. Audio energy gently drives the horizon glow.
 */
const synthwaveHorizon: BackgroundRenderer = {
  kind: 'background',
  id: 'synthwave-horizon',
  name: 'Synthwave Horizon',
  description: 'A retro-futurist sunset, layered mountain silhouettes and an endless neon perspective grid. Rendered locally.',
  category: 'Visual assets',
  controls: [
    { key: 'skyColor', label: 'Sky', type: 'color', default: '#09051f' },
    { key: 'pinkColor', label: 'Neon pink', type: 'color', default: '#ff3ca6' },
    { key: 'blueColor', label: 'Neon blue', type: 'color', default: '#36d9ff' },
    { key: 'gridIntensity', label: 'Grid intensity', type: 'slider', min: 0, max: 100, step: 1, default: 72, format: (v: number) => Math.round(v) + '%' },
    { key: 'motion', label: 'Grid speed', type: 'slider', min: 0, max: 100, step: 1, default: 42, format: (v: number) => Math.round(v) + '%' },
    { key: 'audio', label: 'Audio response', type: 'switch', default: true },
    { ...grainControl, default: 5 },
    { ...vignetteControl, default: 24 },
  ],
  defaultConfig: {
    skyColor: '#09051f',
    pinkColor: '#ff3ca6',
    blueColor: '#36d9ff',
    gridIntensity: 72,
    motion: 42,
    audio: true,
    grain: 5,
    vignette: 24,
  },
  draw(frame) {
    const { ctx, width, height, time, audio } = frame;
    const sky = readString(frame.config, 'skyColor', '#09051f');
    const pink = readString(frame.config, 'pinkColor', '#ff3ca6');
    const blue = readString(frame.config, 'blueColor', '#36d9ff');
    const intensity = readNumber(frame.config, 'gridIntensity', 72) / 100;
    const motion = frame.reduceMotion ? 0 : readNumber(frame.config, 'motion', 42) / 100;
    const audioOn = readBoolean(frame.config, 'audio', true);
    const beat = audioOn ? Math.max(0, Math.min(1, audio.level * 0.65 + audio.beat * 0.35)) : 0;
    const horizon = height * 0.59;

    const skyGradient = ctx.createLinearGradient(0, 0, 0, height);
    skyGradient.addColorStop(0, sky);
    skyGradient.addColorStop(0.58, '#241044');
    skyGradient.addColorStop(1, '#10091f');
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, width, height);

    const halo = ctx.createRadialGradient(width * 0.5, horizon * 0.82, 0, width * 0.5, horizon * 0.82, width * 0.58);
    halo.addColorStop(0, withAlpha(pink, 0.34 + beat * 0.18));
    halo.addColorStop(0.42, withAlpha(pink, 0.12 + beat * 0.08));
    halo.addColorStop(1, withAlpha(pink, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, horizon + height * 0.12);

    const sunRadius = Math.min(width * 0.145, height * 0.235);
    const sunX = width * 0.5;
    const sunY = horizon * 0.69;
    ctx.save();
    ctx.shadowColor = pink;
    ctx.shadowBlur = Math.min(width, height) * (0.035 + beat * 0.025);
    const sun = ctx.createLinearGradient(0, sunY - sunRadius, 0, sunY + sunRadius);
    sun.addColorStop(0, '#ffe0a8');
    sun.addColorStop(0.34, '#ff9b9e');
    sun.addColorStop(1, pink);
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = 'destination-out';
    const stripeGap = Math.max(2, sunRadius * 0.075);
    for (let y = sunY + sunRadius * 0.12; y < sunY + sunRadius; y += stripeGap * 1.7) {
      const thickness = Math.max(2, (y - sunY) / sunRadius * stripeGap);
      ctx.fillRect(sunX - sunRadius - 2, y, sunRadius * 2 + 4, thickness);
    }
    ctx.restore();

    const mountain = (seed: number, amplitude: number, colour: string, offset: number) => {
      const random = mulberry32(seed);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(0, horizon);
      const steps = 18;
      for (let i = 0; i <= steps; i += 1) {
        const x = (i / steps) * width;
        const peak = horizon * 0.91 - random() * amplitude;
        ctx.lineTo(x, peak + offset);
      }
      ctx.lineTo(width, horizon + height * 0.04);
      ctx.closePath();
      ctx.fill();
    };
    mountain(0x71a1, height * 0.13, '#17102f', 0);
    mountain(0x92b3, height * 0.09, '#100b25', height * 0.035);

    const horizonGlow = ctx.createLinearGradient(0, horizon - height * 0.025, 0, horizon + height * 0.12);
    horizonGlow.addColorStop(0, withAlpha(pink, 0));
    horizonGlow.addColorStop(0.22, withAlpha(pink, intensity * (0.62 + beat * 0.28)));
    horizonGlow.addColorStop(1, withAlpha(blue, 0));
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, horizon - height * 0.025, width, height * 0.14);

    const phase = ((time * (0.12 + motion * 0.72)) % 1 + 1) % 1;
    ctx.save();
    ctx.lineWidth = Math.max(1, width * 0.0011);
    ctx.shadowColor = blue;
    ctx.shadowBlur = Math.min(width, height) * 0.012 * intensity;
    ctx.strokeStyle = withAlpha(blue, 0.42 * intensity);
    const vanishingX = width * 0.5;
    const bottom = height * 1.04;
    for (let i = -12; i <= 12; i += 1) {
      const bottomX = vanishingX + (i / 12) * width * 1.25;
      ctx.beginPath();
      ctx.moveTo(vanishingX, horizon);
      ctx.lineTo(bottomX, bottom);
      ctx.stroke();
    }
    ctx.shadowColor = pink;
    ctx.shadowBlur = Math.min(width, height) * 0.009 * intensity;
    ctx.strokeStyle = withAlpha(pink, 0.52 * intensity);
    for (let i = 0; i <= 22; i += 1) {
      const depth = ((i / 22 + phase) % 1);
      const eased = depth * depth;
      const y = horizon + eased * (height - horizon) * 1.08;
      ctx.globalAlpha = 0.22 + depth * 0.78;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();

    const groundShade = ctx.createLinearGradient(0, horizon, 0, height);
    groundShade.addColorStop(0, 'rgba(8,4,25,0.05)');
    groundShade.addColorStop(1, 'rgba(5,3,18,0.48)');
    ctx.fillStyle = groundShade;
    ctx.fillRect(0, horizon, width, height - horizon);

    grainOverlay(frame);
    vignette(ctx, width, height, readNumber(frame.config, 'vignette', 24));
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
