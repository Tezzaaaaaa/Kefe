/**
 * Kinetic Spray — 90s urban stencil lettering sprayed on in real time.
 *
 * Rebuilt from the Kinetic Spray studio engine: a separate boxy-rounded
 * stencil glyph set (lowercase rides as 0.80× small-caps) is revealed
 * stroke-by-stroke over a seamless 3.2s cycle — 0–0.74 spray-on with a
 * settling drift, 0.74–0.92 hold, 0.92–1 clean fade — layered as a blurred
 * overspray cloud, a stochastic stipple aura, a chunky ink core and a live
 * misty aerosol burst at the nozzle tip. The lyric line's own progress drives
 * the cycle deterministically (line start = cycle start), so previews,
 * scrubbing and export all match.
 */
import type { LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber } from '@/engine/contracts';
import { clampNum, renderKineticSprayLayer } from './strokeEngine';
import { radialPool } from '../../premiumFinish';

export const KINETIC_SPRAY_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'kinetic-spray',
  name: 'Kinetic Spray',
  description:
    '90s urban stencil lettering sprayed on stroke-by-stroke: faded overspray cloud, stipple aura, chunky ink core and a live aerosol burst at the nozzle tip on a seamless 3.2s cycle.',
  category: 'Handwriting & Ink',
  previewCycle: 3.2,
  controls: [
    { key: 'spraySpeed', label: 'Spray speed', type: 'slider', min: 0.2, max: 2.5, step: 0.05, default: 1, group: 'Spray' },
    { key: 'sprayFade', label: 'Overspray fade', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.84, group: 'Spray' },
    { key: 'sprayGrain', label: 'Grain', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.86, group: 'Spray' },
    { key: 'spraySpread', label: 'Settle spread', type: 'slider', min: 0, max: 1.6, step: 0.01, default: 0.92, group: 'Spray' },
    { key: 'sprayWeight', label: 'Ink weight', type: 'slider', min: 0.6, max: 1.8, step: 0.02, default: 1.18, group: 'Spray' },
    { key: 'tiltBounce', label: 'Tilt / bounce', type: 'slider', min: 0, max: 1.2, step: 0.01, default: 0.72, group: 'Motion' },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.55, max: 1.45, step: 0.01, default: 1, group: 'Motion' },
    { key: 'beat', label: 'Demo beat', type: 'switch', default: false, group: 'Motion' },
    { key: 'invert', label: 'Invert (gallery white)', type: 'switch', default: false, group: 'Stage' },
  ],
  defaultConfig: {
    spraySpeed: 1,
    sprayFade: 0.84,
    sprayGrain: 0.86,
    spraySpread: 0.92,
    sprayWeight: 1.18,
    tiltBounce: 0.72,
    scale: 1,
    beat: false,
    invert: false,
  },
  draw(frame) {
    const { ctx, width, height } = frame;
    const invert = readBoolean(frame.config, 'invert', false);
    radialPool(ctx, width, height, invert
      ? [[0, '#ffffff'], [0.55, '#f4f3ef'], [1, '#e7e4dc']]
      : [[0, '#141416'], [0.6, '#050506'], [1, '#000000']]);
    const text = frame.line.text.trim();
    if (!text || frame.line.upcoming) return;

    const speed = Math.max(0.05, readNumber(frame.config, 'spraySpeed', 1));
    // Phase anchored to the line start, then advanced at spray speed; reduced
    // motion freezes the cycle at the fully-sprayed hold.
    const lineAge = Math.max(0, frame.time - frame.line.startMs / 1000);
    const phase = frame.reduceMotion ? 2.6 : 1.65 + lineAge * speed;
    const beatOn = readBoolean(frame.config, 'beat', false) && !frame.reduceMotion;
    const beatPulse = beatOn ? clampNum(frame.audio.bass * 0.7 + frame.audio.beat * 0.5, 0, 1) : 0;
    const scale = readNumber(frame.config, 'scale', 1) * (1 + beatPulse * 0.055);
    const rot = beatPulse * 0.018 * (Math.sin(frame.time * 2.94) > 0 ? 1 : -1);

    ctx.save();
    ctx.translate(width * 0.5, height * 0.5);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.translate(-width * 0.5, -height * 0.5);
    renderKineticSprayLayer(ctx, width, height, phase, {
      text: frame.line.text,
      tilt: readNumber(frame.config, 'tiltBounce', 0.72),
      seed: 14,
      invert,
      fade: readNumber(frame.config, 'sprayFade', 0.84),
      grain: readNumber(frame.config, 'sprayGrain', 0.86),
      spread: readNumber(frame.config, 'spraySpread', 0.92),
      weight: readNumber(frame.config, 'sprayWeight', 1.18),
    });
    ctx.restore();
  },
};
