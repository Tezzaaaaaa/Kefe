/**
 * Kinetic motions.
 *
 * The former LyricFX catalogue — treatments that were really motion systems
 * (masks, flips, wipes, pulses, scrambles) rather than distinct looks — now
 * lives here as optional kinetic motions. A motion is applied over whatever
 * lyric treatment the project already uses: the scene renders the treatment
 * to a surface, then a motion draws that surface back through its lifecycle
 * (entrance, hold and exit driven by line progress, continuous time and the
 * audio bands), swapping out the treatment's built-in kinetic motion without
 * touching its look. The original renderers stay registered (hidden) so
 * projects saved before the move keep rendering exactly as they did.
 */
import type { LayerConfig } from '@/domain/project';
import type { AudioBands, ControlDefinition } from './contracts';
import { readNumber } from './contracts';

export type KineticMotionKind =
  | 'fade' | 'rise' | 'fall' | 'slide' | 'elastic' | 'punch' | 'slam' | 'fly'
  | 'flip' | 'cylinder' | 'tumble' | 'spin' | 'spiral' | 'rock' | 'float'
  | 'breath' | 'pulse' | 'neonPulse' | 'tremor' | 'doppler' | 'bounceIdle'
  | 'settle' | 'bloom' | 'centre' | 'converge' | 'tracking' | 'skew'
  | 'odometer' | 'parallax' | 'marquee' | 'spark' | 'rollup' | 'appleSing'
  | 'echo' | 'resolve' | 'focus' | 'ember' | 'sweep' | 'aurora' | 'cinematic'
  | 'typewriter' | 'read' | 'glide' | 'karaokeSweep' | 'progressWipe'
  | 'liquid' | 'curtain' | 'iris' | 'diagonal' | 'pane' | 'peel' | 'spotlight'
  | 'blinds' | 'wave' | 'scramble' | 'scatter' | 'sliceOpen' | 'splitReveal'
  | 'splitFlap' | 'holo' | 'duet' | 'highlightBand' | 'highlightSteps';

export interface KineticMotionDefinition {
  /** Same id as the LyricFX renderer it was distilled from. */
  id: string;
  name: string;
  description: string;
  kind: KineticMotionKind;
  /** Motion amplitude multiplier, baked per motion. */
  intensity: number;
  /** RGB triplet for the sweep/aurora light bands. */
  tint?: string;
}

const KIND_BLURB: Record<KineticMotionKind, string> = {
  fade: 'A clean crossfade in and out over the line.',
  rise: 'Rises into place with a soft fade.',
  fall: 'Drops in and lands with a bounce.',
  slide: 'Slides in from the side and drifts away.',
  elastic: 'Springs in with a long elastic overshoot.',
  punch: 'Punches in from small with a back-ease pop.',
  slam: 'Slams in oversized and settles instantly.',
  fly: 'Flies in from deep space, easing out as it lands.',
  flip: 'Flips in over the horizontal axis.',
  cylinder: 'Rolls in around a vertical barrel axis.',
  tumble: 'Tumbles in with a three-dimensional turn.',
  spin: 'Spins a full turn as it arrives.',
  spiral: 'Spirals in from a turn and a distance.',
  rock: 'Rocks gently side to side like a held sign.',
  float: 'Drifts weightlessly, bobbing and tilting as it holds.',
  breath: 'Breathes slowly, swelling and settling.',
  pulse: 'Pulses with the beat throughout the line.',
  neonPulse: 'Pulses with the beat and a hot neon ghost.',
  tremor: 'Trembles and judders continuously.',
  doppler: 'Stretches and surges like something rushing past.',
  bounceIdle: 'Bounces lightly for as long as it is on screen.',
  settle: 'Settles down into place with a soft overshoot.',
  bloom: 'Blooms open from a smaller, faded state.',
  centre: 'Grows out from the centre of the stage.',
  converge: 'Converges from oversized down to rest.',
  tracking: 'Expands sideways as the letters spread apart.',
  skew: 'Skews in sideways with a speed slant.',
  odometer: 'Clicks upward in stepped increments.',
  parallax: 'Slides against a slow sideways drift.',
  marquee: 'Scrolls gently back and forth, looking for the beat.',
  spark: 'Crackles with electric jitter and beat kicks.',
  rollup: 'Unrolls upward into the line.',
  appleSing: 'Arrives word by word in stepped rises.',
  echo: 'Leaves a trailing ghost echo beneath it.',
  resolve: 'Resolves from a soft double-image into focus.',
  focus: 'Pulls focus from a soft oversized blur of itself.',
  ember: 'Kindles in through rising embers.',
  sweep: 'A band of light sweeps the line as it arrives.',
  aurora: 'Drifts in under slow aurora bands of colour.',
  cinematic: 'A slow cinematic push-in behind letterbox bars.',
  typewriter: 'Types itself in left to right behind a blinking cursor.',
  read: 'Reveals left to right like a reading line.',
  glide: 'Glides in behind a soft travelling mask.',
  karaokeSweep: 'Sweeps across the line for its whole duration.',
  progressWipe: 'Wipes in steadily across the full line timing.',
  liquid: 'Fills in from below with a liquid, wobbling surface.',
  curtain: 'Opens from the centre like a curtain.',
  iris: 'Opens as an expanding iris.',
  diagonal: 'Wipes in on a diagonal edge.',
  pane: 'Opens through a centre window pane.',
  peel: 'Peels in from one corner.',
  spotlight: 'Lives inside a drifting spotlight pool.',
  blinds: 'Arrives band by band like venetian blinds.',
  wave: 'Ripples in vertical strips, forever waving.',
  scramble: 'Scrambles in with slicing jitter and dropouts.',
  scatter: 'Scatters together from jittering slices.',
  sliceOpen: 'Splits open from the middle as it arrives.',
  splitReveal: 'Parts left and right from the centre seam.',
  splitFlap: 'Flaps in band by band, top to bottom.',
  holo: 'Shimmers in horizontal holographic bands.',
  duet: 'Two halves trade emphasis like a duet.',
  highlightBand: 'A highlight band travels the line as it is sung.',
  highlightSteps: 'Highlight steps across the line syllable by syllable.',
};

type MotionRow = [id: string, name: string, kind: KineticMotionKind, intensity?: number, tint?: string];

const ROWS: MotionRow[] = [
  // Signature set (formerly category LyricFX)
  ['slam-type', 'Slam Type', 'slam'],
  ['fly-through', 'Fly Through', 'fly'],
  ['crossfade', 'Crossfade', 'fade'],
  ['read-through', 'Read Through', 'read'],
  ['word-settle', 'Word Settle', 'settle'],
  ['ember-reveal', 'Ember Reveal', 'ember'],
  ['spark-question', 'Spark Question', 'spark'],
  ['spin', 'Spin', 'spin'],
  // Premium motion set
  ['typewriter', 'Typewriter', 'typewriter'],
  ['liquid-mask', 'Liquid Mask', 'liquid'],
  ['cinematic-3d', 'Cinematic 3D', 'tumble', 1.15],
  ['flip', 'Flip', 'flip'],
  ['line-slide', 'Line Slide', 'slide'],
  ['light-sweep', 'Light Sweep', 'sweep', 1, '180,220,255'],
  ['elastic', 'Elastic', 'elastic'],
  ['bloom', 'Bloom', 'bloom'],
  ['curtain', 'Curtain', 'curtain'],
  ['blinds', 'Blinds', 'blinds'],
  ['iris', 'Iris', 'iris'],
  ['diagonal-wipe', 'Diagonal Wipe', 'diagonal'],
  ['window-pane', 'Window Pane', 'pane'],
  ['roll-up', 'Roll-Up', 'rollup'],
  ['peel', 'Peel', 'peel'],
  ['slice-open', 'Slice Open', 'sliceOpen'],
  ['glide-mask', 'Glide Mask', 'glide'],
  ['blur-resolve', 'Blur Resolve', 'resolve'],
  ['wave', 'Wave', 'wave'],
  ['scramble', 'Scramble', 'scramble'],
  ['tracking', 'Tracking', 'tracking'],
  ['kerning-breath', 'Kerning Breath', 'breath'],
  ['center-stagger', 'Center Stagger', 'centre'],
  ['fall-down', 'Fall Down', 'fall'],
  ['rise-up', 'Rise Up', 'rise'],
  ['scatter', 'Scatter', 'scatter'],
  ['cylinder', 'Cylinder', 'cylinder'],
  ['depth-echo', 'Depth Echo', 'echo'],
  ['converge', 'Converge', 'converge'],
  ['3d-tumble', '3D Tumble', 'tumble', 1.4],
  ['parallax', 'Parallax', 'parallax'],
  ['holographic', 'Holographic', 'holo'],
  ['liquid-fill', 'Liquid Fill', 'liquid', 1.25],
  ['gold-foil', 'Gold Foil', 'sweep', 1, '250,204,21'],
  ['aurora', 'Aurora', 'aurora'],
  ['spotlight', 'Spotlight', 'spotlight'],
  ['split-flap', 'Split-Flap', 'splitFlap'],
  ['marquee', 'Marquee', 'marquee'],
  ['split-reveal', 'Split Reveal', 'splitReveal'],
  ['scale-punch', 'Scale Punch', 'punch'],
  ['beat-pulse', 'Beat Pulse', 'pulse'],
  ['skew-slide', 'Skew Slide', 'skew'],
  ['odometer', 'Odometer', 'odometer'],
  ['spiral', 'Spiral', 'spiral'],
  // LyricFX studio set
  ['karaoke-sweep', 'Karaoke Sweep', 'karaokeSweep'],
  ['line-focus', 'Line Focus', 'focus'],
  ['genre-theme', 'Genre Theme', 'pulse', 1.35],
  ['waveform-stretch', 'Waveform Stretch', 'wave', 1.6],
  ['zero-gravity', 'Zero Gravity', 'float', 1.3],
  ['harmony-split', 'Harmony Split', 'echo', 1.25],
  ['vinyl-groove', 'Vinyl Groove', 'rock', 1.2],
  ['seismic-tremor', 'Seismic Tremor', 'tremor', 1.4],
  ['spatial-doppler', 'Spatial Doppler', 'doppler', 1.3],
  // Karaoke set (filed under LyricFX)
  ['karaoke-classic', 'Classic Karaoke', 'progressWipe'],
  ['karaoke-progressive-fill', 'Progressive Fill', 'progressWipe', 1.2],
  ['karaoke-bouncing-ball', 'Bouncing Ball', 'bounceIdle'],
  ['karaoke-word-highlight', 'Word Highlight', 'highlightBand'],
  ['karaoke-syllable-highlight', 'Syllable Highlight', 'highlightSteps'],
  ['karaoke-scrolling', 'Scrolling Lyrics', 'parallax', 1.3],
  ['karaoke-apple-sing', 'Apple Music Sing', 'appleSing'],
  ['karaoke-neon-glow', 'Neon Glow', 'neonPulse'],
  ['karaoke-word-bounce', 'Word Bounce', 'bounceIdle', 1.15],
  ['karaoke-typewriter', 'Typewriter', 'typewriter'],
  ['karaoke-dual-colour-duet', 'Dual-Colour Duet', 'duet'],
  ['karaoke-cinematic', 'Cinematic Lyrics', 'cinematic'],
];

export const KINETIC_MOTIONS: KineticMotionDefinition[] = ROWS.map(
  ([id, name, kind, intensity, tint]) => ({
    id,
    name,
    description: KIND_BLURB[kind],
    kind,
    intensity: intensity ?? 1,
    ...(tint ? { tint } : {}),
  }),
);

const MOTION_BY_ID = new Map(KINETIC_MOTIONS.map((motion) => [motion.id, motion]));

export function getKineticMotion(id: string | undefined): KineticMotionDefinition | null {
  if (!id) return null;
  return MOTION_BY_ID.get(id) ?? null;
}

/** Shared motion controls, stored separately from the treatment's own config. */
export const MOTION_CONTROLS: ControlDefinition[] = [
  {
    key: 'motionSpeed', label: 'Motion speed', type: 'slider', min: 0.4, max: 2, step: 0.05, default: 1,
    format: (v) => `${v.toFixed(2)}×`, group: 'Kinetic motion',
  },
  {
    key: 'motionAmount', label: 'Motion amount', type: 'slider', min: 0, max: 1.8, step: 0.05, default: 1,
    format: (v) => `${Math.round(v * 100)}%`, group: 'Kinetic motion',
  },
];

export const DEFAULT_MOTION_CONFIG: LayerConfig = { motionSpeed: 1, motionAmount: 1 };

/* -------------------------------------------------------------- surface */

let surface: HTMLCanvasElement | null = null;

/** One reusable offscreen surface for motion compositing (same size as stage). */
export function getMotionSurface(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined' || width <= 0 || height <= 0) return null;
  surface ??= document.createElement('canvas');
  if (surface.width !== width || surface.height !== height) {
    surface.width = Math.round(width);
    surface.height = Math.round(height);
  }
  const ctx = surface.getContext('2d');
  return ctx ? { canvas: surface, ctx } : null;
}

/* -------------------------------------------------------------- helpers */

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeOutCubic = (x: number): number => 1 - (1 - x) ** 3;
const easeInCubic = (x: number): number => x ** 3;
const easeOutBack = (x: number, s = 1.9): number => {
  const u = x - 1;
  return 1 + (s + 1) * u ** 3 + s * u ** 2;
};
const easeOutElastic = (x: number): number => {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};
const easeOutBounce = (x: number): number => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
};
function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const SLICE_KINDS = new Set<KineticMotionKind>([
  'blinds', 'wave', 'scramble', 'scatter', 'sliceOpen', 'splitReveal', 'splitFlap', 'holo', 'duet',
]);
const CLIP_KINDS = new Set<KineticMotionKind>([
  'typewriter', 'read', 'glide', 'karaokeSweep', 'progressWipe', 'liquid',
  'curtain', 'iris', 'diagonal', 'pane', 'peel', 'spotlight',
]);
const GHOST_KINDS = new Set<KineticMotionKind>(['echo', 'resolve', 'focus', 'bloom', 'neonPulse']);

export interface KineticMotionFrame {
  /** Seconds since the current line began. */
  elapsed: number;
  /** 0..1 progress through the current line. */
  progress: number;
  audio: AudioBands;
  reduceMotion: boolean;
  config: LayerConfig;
}

interface Pose {
  dx: number; dy: number; sx: number; sy: number; rot: number; skew: number; alpha: number;
  ghostAlpha: number; ghostScale: number; ghostDy: number;
}

/**
 * Draw a rendered lyric-treatment surface back onto the stage through a
 * kinetic motion. Pure function of the frame (elapsed/progress/audio), so
 * previews, scrubbing and exports all agree.
 */
export function drawKineticMotion(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  motion: KineticMotionDefinition,
  frame: KineticMotionFrame,
  width: number,
  height: number,
): void {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const speed = Math.max(0.1, readNumber(frame.config, 'motionSpeed', 1));
  const amount = Math.max(0, readNumber(frame.config, 'motionAmount', 1));
  if (frame.reduceMotion || amount <= 0.001) {
    ctx.drawImage(source, 0, 0, w, h);
    return;
  }
  const amt = amount * motion.intensity;
  const kind = motion.kind;
  const p = clamp01(frame.progress);
  const te = Math.max(0, frame.elapsed) * speed;
  const beat = Math.max(0, Math.min(1, frame.audio.beat));
  const bass = Math.max(0, Math.min(1, frame.audio.bass));

  const enterSpan = kind === 'progressWipe' ? 1 : kind === 'karaokeSweep' ? 0.85 : kind === 'typewriter' ? 0.7 : 0.34;
  const erRaw = clamp01((p * speed) / enterSpan);
  const ee = easeOutCubic(erRaw);
  const xrRaw = clamp01((p - 0.82) / 0.18);
  const xr = easeInCubic(xrRaw);
  const inF = 1 - ee;
  const alphaEnv = (1 - xr) * (0.3 + 0.7 * ee);

  const drawWhole = (alpha: number, dx: number, dy: number, sx: number, sy: number, rot: number, skew: number) => {
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, alpha));
    ctx.translate(w / 2 + dx, h / 2 + dy);
    if (rot !== 0) ctx.rotate(rot);
    if (skew !== 0) ctx.transform(1, 0, Math.tan(skew), 1, 0, 0);
    ctx.scale(Math.max(0.02, sx), Math.max(0.02, sy));
    ctx.drawImage(source, -w / 2, -h / 2, w, h);
    ctx.restore();
  };

  const drawSlices = (drawBand: (index: number, bands: number) => { dx: number; dy: number; alpha: number; scaleY: number }) => {
    ctx.save();
    const bands = 14;
    for (let i = 0; i < bands; i += 1) {
      const sy0 = (i * h) / bands;
      const sh = h / bands + 1;
      const band = drawBand(i, bands);
      ctx.globalAlpha *= Math.max(0, Math.min(1, band.alpha));
      const dh = sh * band.scaleY;
      ctx.drawImage(source, 0, sy0, w, sh, band.dx, sy0 + band.dy + (sh - dh) / 2, w, dh);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  if (SLICE_KINDS.has(kind)) {
    const bucket = Math.floor(te * 10);
    if (kind === 'sliceOpen') {
      const off = inF * h * 0.16 * amt + xr * h * 0.05 * amt;
      ctx.save();
      ctx.globalAlpha *= Math.max(0, alphaEnv);
      ctx.drawImage(source, 0, 0, w, h / 2 + 1, 0, -off, w, h / 2 + 1);
      ctx.drawImage(source, 0, h / 2, w, h / 2, 0, h / 2 + off, w, h / 2);
      ctx.restore();
    } else if (kind === 'splitReveal') {
      const off = inF * w * 0.13 * amt;
      ctx.save();
      ctx.globalAlpha *= Math.max(0, alphaEnv);
      ctx.drawImage(source, 0, 0, w / 2 + 1, h, -off, 0, w / 2 + 1, h);
      ctx.drawImage(source, w / 2, 0, w / 2, h, w / 2 + off, 0, w / 2, h);
      ctx.restore();
    } else if (kind === 'duet') {
      const topA = (0.72 + 0.28 * Math.sin(te * Math.PI)) * alphaEnv;
      const botA = (0.72 + 0.28 * Math.sin(te * Math.PI + Math.PI)) * alphaEnv;
      ctx.save();
      ctx.globalAlpha *= Math.max(0, topA);
      ctx.drawImage(source, 0, 0, w, h / 2, 0, -h * 0.006 * amt * Math.sin(te * Math.PI), w, h / 2);
      ctx.globalAlpha = Math.max(0, botA);
      ctx.drawImage(source, 0, h / 2, w, h / 2, 0, h / 2 + h * 0.006 * amt * Math.sin(te * Math.PI), w, h / 2);
      ctx.restore();
    } else if (kind === 'wave') {
      ctx.save();
      ctx.globalAlpha *= Math.max(0, alphaEnv);
      const strips = 28;
      for (let i = 0; i < strips; i += 1) {
        const sx0 = (i * w) / strips;
        const sw = w / strips + 1;
        const dy = Math.sin(i * 0.55 + te * 4.2) * h * 0.014 * amt * (0.35 + 0.65 * ee) + inF * h * 0.03 * amt * Math.sin(i * 0.4);
        ctx.drawImage(source, sx0, 0, sw, h, sx0, dy, sw, h);
      }
      ctx.restore();
    } else if (kind === 'splitFlap') {
      drawSlices((i, bands) => {
        const local = easeOutCubic(clamp01(erRaw * 1.5 - (i / bands) * 0.5));
        return { dx: 0, dy: 0, alpha: alphaEnv, scaleY: Math.max(0.06, local) };
      });
    } else if (kind === 'holo') {
      drawSlices((i) => ({
        dx: Math.sin(i * 1.3 + te * 3) * w * 0.008 * amt * ee,
        dy: 0,
        alpha: alphaEnv,
        scaleY: 1,
      }));
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 16; i += 2) {
        ctx.fillStyle = i % 4 === 0 ? 'rgba(0,255,240,0.05)' : 'rgba(255,0,76,0.05)';
        const yBand = ((i / 16) * h + Math.sin(te * 2 + i) * h * 0.01) % h;
        ctx.fillRect(0, yBand, w, h / 16);
      }
      ctx.restore();
    } else {
      // blinds / scramble / scatter share band-offset mechanics.
      drawSlices((i) => {
        let dx = 0;
        let alpha = alphaEnv;
        if (kind === 'blinds') {
          dx = (i % 2 === 0 ? 1 : -1) * inF * w * 0.07 * amt;
        } else if (kind === 'scramble') {
          dx = (hash1(i * 3 + bucket * 7) - 0.5) * w * 0.05 * amt * (1 - ee * 0.75);
          if (hash1(i * 11 + bucket) > 0.92) alpha *= 0.4;
        } else {
          dx = (hash1(i * 5 + bucket) - 0.5) * w * 0.09 * amt * (1 - ee * 0.85);
          if (hash1(i * 13 + bucket * 3) > 0.9) alpha *= 0.5;
        }
        return { dx, dy: 0, alpha, scaleY: 1 };
      });
    }
    return;
  }

  if (CLIP_KINDS.has(kind)) {
    const reveal = kind === 'progressWipe' ? p : easeOutCubic(clamp01((p * speed) / enterSpan));
    ctx.save();
    ctx.globalAlpha *= Math.max(0, alphaEnv);
    ctx.beginPath();
    if (kind === 'typewriter' || kind === 'read' || kind === 'glide' || kind === 'karaokeSweep' || kind === 'progressWipe') {
      ctx.rect(0, 0, w * reveal, h);
    } else if (kind === 'liquid') {
      const edgeY = h * (1 - reveal);
      ctx.moveTo(0, h);
      ctx.lineTo(0, edgeY + Math.sin(te * 3) * h * 0.012 * amt);
      const steps = 24;
      for (let sIdx = 1; sIdx <= steps; sIdx += 1) {
        const x = (sIdx / steps) * w;
        ctx.lineTo(x, edgeY + Math.sin(x * 0.02 + te * 3.2) * h * 0.018 * amt);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
    } else if (kind === 'curtain') {
      const cw = w * reveal * (1 - xr * 0.6);
      ctx.rect((w - cw) / 2, 0, cw, h);
    } else if (kind === 'iris') {
      const radius = Math.max(w, h) * 0.78 * reveal * (1 - xr * 0.5);
      ctx.arc(w / 2, h / 2, Math.max(0.01, radius), 0, Math.PI * 2);
    } else if (kind === 'diagonal') {
      const ex = w * (reveal * 1.5 - 0.25);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.max(0, ex), 0);
      ctx.lineTo(Math.max(0, ex + h * 0.4), h);
      ctx.lineTo(0, h);
      ctx.closePath();
    } else if (kind === 'pane') {
      ctx.rect(0, (h - h * reveal) / 2, w, h * reveal);
      ctx.rect((w - w * reveal) / 2, 0, w * reveal, h);
    } else if (kind === 'peel') {
      const ex = w * (1 - reveal * 1.3);
      ctx.moveTo(ex, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(Math.max(0, ex - h * 0.35), h);
      ctx.closePath();
    } else {
      // spotlight: a pool that opens, then drifts while holding.
      const cx = w * (0.5 + 0.16 * Math.sin(te * 0.7) * ee);
      const cy = h * (0.5 + 0.1 * Math.cos(te * 0.53) * ee);
      const radius = Math.max(w, h) * (0.3 + 0.3 * reveal);
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    }
    ctx.clip();
    ctx.drawImage(source, 0, 0, w, h);
    ctx.restore();

    if (kind === 'typewriter' && reveal < 0.995) {
      const cursorOn = te % 1 < 0.62;
      ctx.save();
      ctx.fillStyle = `rgba(255,255,255,${cursorOn ? 0.9 : 0.25})`;
      ctx.fillRect(w * reveal - Math.max(2, w * 0.004), h * 0.32, Math.max(3, w * 0.006), h * 0.36);
      ctx.restore();
    }
    if ((kind === 'karaokeSweep' || kind === 'progressWipe' || kind === 'glide') && reveal > 0.01 && reveal < 0.999) {
      const ex = w * reveal;
      const bandW = w * 0.07;
      const grad = ctx.createLinearGradient(ex - bandW, 0, ex, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, 'rgba(255,255,255,0.16)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = grad;
      ctx.fillRect(ex - bandW, 0, bandW, h);
      ctx.restore();
    }
    return;
  }

  // Transform kinds (with optional ghost layer drawn first).
  const pose: Pose = {
    dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, skew: 0,
    alpha: alphaEnv, ghostAlpha: 0, ghostScale: 1, ghostDy: 0,
  };
  const back = easeOutBack(erRaw);
  switch (kind) {
    case 'fade':
      pose.alpha = ee * (1 - xr);
      break;
    case 'rise':
      pose.dy = h * 0.16 * amt * inF;
      break;
    case 'fall':
      pose.dy = -h * 0.22 * amt * (1 - easeOutBounce(erRaw));
      pose.rot = -0.04 * amt * inF;
      break;
    case 'slide':
      pose.dx = w * 0.22 * amt * inF;
      break;
    case 'elastic': {
      const s = lerp(0.55, 1, easeOutElastic(erRaw));
      pose.sx = Math.max(0.05, s);
      pose.sy = Math.max(0.05, s * 0.94);
      break;
    }
    case 'punch': {
      const s = lerp(0.45, 1, back);
      pose.sx = pose.sy = Math.max(0.05, s);
      break;
    }
    case 'slam':
      pose.sx = pose.sy = lerp(1.7, 1, ee);
      pose.rot = 0.03 * amt * inF;
      pose.skew = 0.05 * amt * inF;
      break;
    case 'fly':
      pose.sx = pose.sy = lerp(0.35, 1.06, ee);
      pose.dy = h * 0.08 * amt * inF;
      break;
    case 'flip':
      pose.sy = Math.max(0.05, Math.cos(inF * (Math.PI / 2)));
      break;
    case 'cylinder':
      pose.sx = Math.max(0.05, Math.cos(inF * (Math.PI / 2)));
      break;
    case 'tumble':
      pose.rot = -0.9 * amt * inF;
      pose.sx = pose.sy = 0.7 + 0.3 * ee;
      pose.dy = h * 0.06 * amt * inF;
      break;
    case 'spin':
      pose.rot = -Math.PI * 2 * amt * inF;
      break;
    case 'spiral':
      pose.rot = -2.2 * amt * inF;
      pose.sx = pose.sy = 0.55 + 0.45 * ee;
      break;
    case 'rock':
      pose.rot = (Math.sin(te * 1.1) * 0.028 * amt - 0.06 * amt * inF) * ee;
      pose.sx = pose.sy = 1 + 0.01 * Math.sin(te * 1.7) * amt * ee;
      break;
    case 'float':
      pose.dy = -h * 0.02 * amt * Math.sin(te * 0.9) * ee - h * 0.1 * amt * inF;
      pose.rot = Math.sin(te * 0.6) * 0.015 * amt * ee;
      break;
    case 'breath':
      pose.sx = pose.sy = 1 + 0.016 * amt * Math.sin(te * 1.4) * ee;
      pose.alpha = (1 - xr) * clamp01(erRaw * 2.5);
      break;
    case 'pulse':
      pose.sx = pose.sy = 1 + (beat * 0.045 + bass * 0.02) * amt * ee;
      pose.dy = h * 0.05 * amt * inF;
      break;
    case 'neonPulse':
      pose.sx = pose.sy = 1 + beat * 0.06 * amt * ee;
      pose.ghostAlpha = 0.3 * ee * (1 - xr);
      pose.ghostScale = 1.03 + beat * 0.02;
      break;
    case 'tremor': {
      const bucket = Math.floor(te * 24);
      pose.dx = (hash1(bucket * 3) - 0.5) * w * 0.006 * amt * (0.4 + 0.6 * ee);
      pose.dy = (hash1(bucket * 5) - 0.5) * h * 0.01 * amt * (0.4 + 0.6 * ee);
      pose.alpha *= hash1(bucket * 7) > 0.08 ? 1 : 0.55;
      break;
    }
    case 'doppler':
      pose.sx = 1 + Math.sin(te * 2) * 0.05 * amt * ee + beat * 0.03 * amt;
      pose.dx = Math.sin(te * 0.8) * w * 0.03 * amt * ee + w * 0.06 * amt * inF;
      break;
    case 'bounceIdle':
      pose.dy = -Math.abs(Math.sin(te * 3.4)) * h * 0.035 * amt * ee - beat * h * 0.02 * amt;
      break;
    case 'settle':
      pose.dy = h * 0.07 * amt * (1 - back);
      pose.sx = pose.sy = 0.96 + 0.04 * back;
      break;
    case 'bloom':
      pose.sx = pose.sy = lerp(0.72, 1, ee);
      pose.ghostAlpha = 0.25 * inF;
      pose.ghostScale = 1.06;
      break;
    case 'centre':
      pose.sx = pose.sy = lerp(0.85, 1, ee);
      break;
    case 'converge':
      pose.sx = pose.sy = lerp(1.35, 1, ee);
      break;
    case 'tracking':
      pose.sx = lerp(0.62, 1, ee);
      break;
    case 'skew':
      pose.skew = 0.35 * amt * inF;
      pose.dx = w * 0.1 * amt * inF;
      break;
    case 'odometer': {
      const steps = Math.floor(erRaw * 8) / 8;
      pose.dy = h * 0.14 * amt * (1 - steps);
      break;
    }
    case 'parallax':
      pose.dx = w * 0.1 * amt * inF + Math.sin(te * 0.5) * w * 0.012 * amt * ee;
      pose.dy = Math.sin(te * 0.7) * h * 0.03 * amt * ee;
      break;
    case 'marquee':
      pose.dx = Math.sin(te * 0.9) * w * 0.045 * amt * ee + w * 0.08 * amt * inF;
      break;
    case 'spark': {
      const bucket = Math.floor(te * 18);
      pose.dx = (hash1(bucket * 3) - 0.5) * w * 0.004 * amt * (0.5 + beat);
      pose.sx = pose.sy = 1 + beat * 0.03 * amt * ee;
      pose.alpha *= hash1(bucket * 5) > 0.12 ? 1 : 0.75;
      break;
    }
    case 'rollup':
      pose.dy = h * 0.18 * amt * inF;
      pose.sy = 0.55 + 0.45 * ee;
      break;
    case 'appleSing': {
      const steps = Math.floor(erRaw * 6) / 6;
      pose.dy = h * 0.08 * amt * (1 - easeOutBack(steps));
      pose.sx = pose.sy = 0.97 + 0.03 * steps;
      break;
    }
    case 'echo':
      pose.ghostAlpha = (0.22 + 0.12 * Math.sin(te * 2)) * ee * (1 - xr);
      pose.ghostScale = 1.01;
      pose.ghostDy = h * 0.035 * amt;
      pose.dy = h * 0.06 * amt * inF;
      break;
    case 'resolve':
      pose.sx = pose.sy = lerp(1.07, 1, ee);
      pose.ghostAlpha = 0.35 * inF;
      pose.ghostScale = 1.04;
      break;
    case 'focus':
      pose.sx = pose.sy = lerp(1.16, 1, ee);
      pose.ghostAlpha = 0.3 * inF;
      pose.ghostScale = 1.08;
      break;
    case 'cinematic':
      pose.sx = pose.sy = lerp(1.03, 1.1, p);
      pose.alpha = (1 - xr) * clamp01(erRaw * 2);
      break;
    case 'ember':
    case 'sweep':
    case 'aurora':
      pose.dy = h * 0.05 * amt * inF;
      pose.alpha = (1 - xr) * (0.4 + 0.6 * ee);
      break;
    default:
      pose.dy = h * 0.16 * amt * inF;
      break;
  }
  pose.dy += h * 0.04 * amt * xr;

  if (GHOST_KINDS.has(kind) && pose.ghostAlpha > 0.004) {
    drawWhole(pose.ghostAlpha, pose.dx, pose.dy + pose.ghostDy, pose.sx * pose.ghostScale, pose.sy * pose.ghostScale, pose.rot, pose.skew);
  }
  drawWhole(pose.alpha, pose.dx, pose.dy, pose.sx, pose.sy, pose.rot, pose.skew);

  // Live overlays that ride on top of the settled treatment.
  if (kind === 'sweep') {
    const bandX = ((te * 0.3) % 1.3 - 0.15) * w;
    const bandW = w * 0.4;
    const tint = motion.tint ?? '255,255,255';
    const grad = ctx.createLinearGradient(bandX, 0, bandX + bandW, 0);
    grad.addColorStop(0, `rgba(${tint},0)`);
    grad.addColorStop(0.5, `rgba(${tint},${(0.16 * alphaEnv).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${tint},0)`);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grad;
    ctx.fillRect(bandX, 0, bandW, h);
    ctx.restore();
  } else if (kind === 'aurora') {
    const colours = ['56,189,248', '167,139,250', '236,72,153'];
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 3; i += 1) {
      const yBand = h * (0.28 + i * 0.18 + 0.07 * Math.sin(te * 0.8 + i * 2.1));
      const grad = ctx.createLinearGradient(0, yBand, 0, yBand + h * 0.14);
      grad.addColorStop(0, `rgba(${colours[i]},0)`);
      grad.addColorStop(0.5, `rgba(${colours[i]},${(0.09 * alphaEnv).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${colours[i]},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, yBand, w, h * 0.14);
    }
    ctx.restore();
  } else if (kind === 'ember') {
    ctx.save();
    for (let i = 0; i < 26; i += 1) {
      const x = hash1(i * 7 + 1) * w;
      const rise = (hash1(i * 3 + 2) * h + te * (18 + hash1(i * 5) * 32)) % h;
      const y = h - rise;
      ctx.globalAlpha = (0.2 + 0.55 * hash1(i * 11)) * alphaEnv;
      ctx.fillStyle = i % 2 === 0 ? '#ffb066' : '#ffd29b';
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + hash1(i * 13) * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (kind === 'highlightBand' || kind === 'highlightSteps') {
    const stepped = kind === 'highlightSteps';
    const frac = stepped ? Math.floor(p * 8) / 8 : p;
    const bx = frac * w;
    const bandW = w * 0.16;
    const grad = ctx.createLinearGradient(bx - bandW, 0, bx, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(1, `rgba(255,255,255,${(0.15 * alphaEnv).toFixed(3)})`);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.fillRect(bx - bandW, 0, bandW, h);
    ctx.restore();
  } else if (kind === 'cinematic') {
    const barH = h * 0.075 * ee * (1 - xr);
    if (barH > 0.5) {
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
      ctx.restore();
    }
  }
}
