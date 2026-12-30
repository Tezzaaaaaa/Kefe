/**
 * The single registration point for the content catalogue.
 *
 * Call `ensureRenderersRegistered()` once before rendering the app. Adding a
 * new effect, background or visualiser means implementing the renderer
 * interface and appending it to the relevant list here — no shell changes.
 */
import {
  defaultBackground,
  defaultLyricEffect,
  defaultVisualiser,
  registerBackground,
  registerLyricEffect,
  registerVisualiser,
  getLyricEffect,
  getVisualiser,
} from '@/engine/registries';
import type { NormaliseContext } from '@/domain/migrations';
import { IMPORTED_EFFECTS } from './effects/renderers/imported';
import { Y2K_EFFECTS } from './effects/renderers/studio/y2k';
import { INKBLEED_STUDIO_EFFECTS } from './effects/renderers/studio/inkbleed';
import { LYRIC_FX_EFFECTS } from './effects/renderers/studio/lyricFx';
import { ZOHRAN_EFFECTS } from './effects/renderers/studio/zohran';
import { GSAP_EFFECTS } from './effects/renderers/gsap/treatments';
import { ACID_GLOW_EFFECT } from './effects/renderers/acidGlow';
import { ECHO_DASH_EFFECT } from './effects/renderers/echoDash';
import { INK_BLEED_EFFECT } from './effects/renderers/inkBleed';
import { JELLY_EFFECT } from './effects/renderers/jelly';
import { RANSOM_NOTE_EFFECT } from './effects/renderers/ransomNote';
import { RISO_SKATE_EFFECT } from './effects/renderers/risoSkate';
import { ZOOM_BURST_EFFECT } from './effects/renderers/zoomBurst';
import { NEON_FLOW_EFFECT } from './effects/renderers/neonFlow';
import { POP_STACK_EFFECT } from './effects/renderers/popStack';
import { CORE_EFFECTS } from './effects/renderers/core';
import { APPLE_MUSIC_LYRICS_EFFECT } from './effects/renderers/appleMusicLyrics';
import { EDITORIAL_EFFECTS } from './effects/renderers/editorial';
import { SIGNATURE_EFFECTS } from './effects/renderers/signature';
import { KARAOKE_EFFECTS } from './effects/renderers/karaoke';
import { PREMIUM_OPENING_EFFECTS } from './effects/renderers/premiumOpeners';
import { BACKGROUND_RENDERERS } from './backgrounds/renderers';
import { VISUALISER_RENDERERS } from './visualisers/renderers';
import { SUITE_VISUALISERS } from './visualisers/scenes';
import { IMPORTED_VISUALISERS } from './visualisers/imported';

const REMOVED_LYRIC_TREATMENT_NAMES = new Set([
  'cyber equalizer',
  'cinematic noir',
  'liquid chrome',
  'romantic script',
  'editorial',
  'gothic atmosphere',
  'paper & brush',
  'brutalist pop',
  'clean minimal',
  'cyber weave',
  'volumetric fog',
  'gravity well',
  'crystal glass',
  'matrix stream',
  'tunnel zoom',
  's target',
  'laser horizon',
  'acrux serif',
  'redline',
  'thermal heat',
  'acid fluid',
  'ferrofluid pulse',
  'embossed metal',
  'liquid ink',
  'distressed ink',
]);

function isRemovedLyricTreatment(renderer: { id: string; name: string }): boolean {
  const name = renderer.name.trim().toLowerCase();
  if (name === 'liquid chrome') return renderer.id !== 'y2k-liquid-chrome';
  return REMOVED_LYRIC_TREATMENT_NAMES.has(name);
}

let done = false;

export function ensureRenderersRegistered(): void {
  if (done) return;
  // Studio treatments converted from the supplied standalone studios lead the
  // library: Y2K emblems, Inkbleed print presets, Lyric FX scenes, Zohran posters.
  for (const renderer of [...Y2K_EFFECTS, ...INKBLEED_STUDIO_EFFECTS, ...LYRIC_FX_EFFECTS, ...ZOHRAN_EFFECTS]) {
    if (!isRemovedLyricTreatment(renderer)) registerLyricEffect(renderer);
  }
  for (const renderer of [...IMPORTED_EFFECTS, ...GSAP_EFFECTS, ...PREMIUM_OPENING_EFFECTS, ACID_GLOW_EFFECT, JELLY_EFFECT, INK_BLEED_EFFECT, POP_STACK_EFFECT, NEON_FLOW_EFFECT, ECHO_DASH_EFFECT, RANSOM_NOTE_EFFECT, ZOOM_BURST_EFFECT, RISO_SKATE_EFFECT]) {
    if (!isRemovedLyricTreatment(renderer)) registerLyricEffect(renderer);
  }
  // Register the full lyric-treatment catalogue in the Effects Library.
  // Existing registrations keep their original renderer and visibility.
  for (const renderer of [...CORE_EFFECTS.map((item) => item.id === 'apple' ? APPLE_MUSIC_LYRICS_EFFECT : item), ...EDITORIAL_EFFECTS, ...SIGNATURE_EFFECTS]) {
    if (!isRemovedLyricTreatment(renderer.name) && !getLyricEffect(renderer.id)) registerLyricEffect(renderer);
  }
  // Karaoke is a separate, browsable family while sharing the exact same
  // renderer registry and canvas/export pipeline as every other treatment.
  for (const renderer of KARAOKE_EFFECTS) {
    if (!getLyricEffect(renderer.id)) registerLyricEffect(renderer);
  }
  for (const renderer of BACKGROUND_RENDERERS) registerBackground(renderer);
  for (const renderer of IMPORTED_VISUALISERS) registerVisualiser(renderer);
  // Register the complete visualiser catalogue in the Visualisers Library.
  for (const renderer of [...VISUALISER_RENDERERS, ...SUITE_VISUALISERS]) {
    if (getVisualiser(renderer.id)) continue;
    registerVisualiser(renderer);
  }
  done = true;
}

/**
 * Defaults used when migrating stored projects. Reading them from the live
 * registries keeps defaults defined in exactly one place.
 */
export function catalogueDefaults(): NormaliseContext {
  ensureRenderersRegistered();
  return {
    effectId: defaultLyricEffect().id,
    effectConfig: { ...defaultLyricEffect().defaultConfig },
    backgroundId: defaultBackground().id,
    backgroundConfig: { ...defaultBackground().defaultConfig },
    visualiserId: defaultVisualiser().id,
    visualiserConfig: { ...defaultVisualiser().defaultConfig },
  };
}
