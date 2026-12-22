/// <reference types="gsap" />
/**
 * GSAP as a seekable playhead for canvas treatments.
 *
 * GSAP normally runs on its own clock. Here the same draw path serves live
 * preview, scrubbing, posters, thumbnails and the recorded export, so a frame
 * may depend only on the time it is given. Timelines are therefore always
 * paused, tween plain objects instead of DOM nodes, and are seeked once per
 * draw. Only the DOM-free core and plugins are imported.
 */
import { gsap } from 'gsap/gsap-core';
import { CustomBounce } from 'gsap/CustomBounce';
import { CustomEase } from 'gsap/CustomEase';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { Physics2DPlugin } from 'gsap/Physics2DPlugin';
import { hashNoise } from '../../shared';

gsap.registerPlugin(CustomEase, CustomBounce, MotionPathPlugin, Physics2DPlugin);

export type Timeline = gsap.core.Timeline;

export interface Choreography<Parts> {
  timeline: Timeline;
  /** The plain objects the timeline tweens; read them after seeking. */
  parts: Parts;
}

const choreographies = new Map<string, Choreography<unknown>>();
/** Enough for a library full of thumbnails; a whole song would hold tens of MB. */
export const MAX_CHOREOGRAPHIES = 24;

/**
 * Build a timeline once per `key` and reuse it. The key must name everything
 * the build reads: item count, line length and every relevant setting.
 */
export function choreograph<Parts>(key: string, build: (timeline: Timeline) => Parts): Choreography<Parts> {
  const cached = choreographies.get(key) as Choreography<Parts> | undefined;
  if (cached) {
    // Re-insert so the map stays ordered from least to most recently used.
    choreographies.delete(key);
    choreographies.set(key, cached);
    return cached;
  }

  const timeline = gsap.timeline({ paused: true });
  const parts = build(timeline);
  // Tweens record their start values the first time they render. Playing
  // through once, in order, pins those values, so a seek gives the same frame
  // whichever direction it came from.
  timeline.progress(1, true).progress(0, true);
  // Detached from GSAP's root timeline: never ticked, and free to be collected.
  gsap.globalTimeline.remove(timeline);

  const choreography = { timeline, parts };
  choreographies.set(key, choreography);
  if (choreographies.size > MAX_CHOREOGRAPHIES) {
    const oldest = choreographies.keys().next().value;
    if (oldest !== undefined) choreographies.delete(oldest);
  }
  return choreography;
}

export interface Spans {
  total: number;
  /** 1 when everything fits as asked, lower when a short line rushes it. */
  pace: number;
  enter: number;
  exit: number;
  /** When the exit starts, in seconds from the start of the line. */
  exitAt: number;
}

/**
 * Entrance and exit lengths for one line. On a short line both are squeezed, so
 * the finished line always holds for at least 30% of it and can be read.
 */
export function fitSpans(total: number, enter: number, exit: number): Spans {
  const pace = Math.min(1, (total * 0.7) / Math.max(0.001, enter + exit));
  return { total, pace, enter: enter * pace, exit: exit * pace, exitAt: total - exit * pace };
}

export type Order = 'start' | 'center' | 'edges' | 'end' | 'random';

/** Per-item start delays for GSAP's `stagger`, spread across `amount` seconds. */
export function delays(
  count: number,
  amount: number,
  from: Order,
  grid?: [rows: number, columns: number],
): (index: number) => number {
  if (from === 'random') {
    // GSAP shuffles with Math.random(), which would reorder every rebuild.
    const ranked = Array.from({ length: count }, (_, index) => index).sort((a, b) => hashNoise(a + 1) - hashNoise(b + 1));
    const rank = new Map(ranked.map((item, position) => [item, position]));
    return (index) => (count > 1 ? ((rank.get(index) ?? 0) / (count - 1)) * amount : 0);
  }
  const items = new Array<number>(count).fill(0);
  const spread = gsap.utils.distribute({ amount, from, grid });
  return (index) => spread(index, items[index], items);
}

/** A GSAP ease as a plain function of progress. */
export const easing = (name: string): ((progress: number) => number) => gsap.parseEase(name);

const bounces = new Set<string>();

/** A bounce and its matching squash curve, for a strength between 0 and 1. */
export function bounceEase(strength: number): { drop: string; squash: string } {
  const percent = Math.round(Math.max(0.1, Math.min(0.9, strength)) * 100);
  const drop = `kefe-bounce-${percent}`;
  const squash = `${drop}-squash`;
  if (!bounces.has(drop)) {
    CustomBounce.create(drop, { strength: percent / 100, squash: 2.5, squashID: squash });
    bounces.add(drop);
  }
  return { drop, squash };
}
