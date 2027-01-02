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
import type { LyricRenderer } from '@/engine/contracts';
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
import { VINTAGE_BUNDLE_EFFECT } from './effects/renderers/vintageBundle';
import { ZOOM_BURST_EFFECT } from './effects/renderers/zoomBurst';
import { NEON_FLOW_EFFECT } from './effects/renderers/neonFlow';
import { POP_STACK_EFFECT } from './effects/renderers/popStack';
import { CORE_EFFECTS } from './effects/renderers/core';
import { APPLE_MUSIC_LYRICS_EFFECT } from './effects/renderers/appleMusicLyrics';
import { EDITORIAL_EFFECTS } from './effects/renderers/editorial';
import { SIGNATURE_EFFECTS } from './effects/renderers/signature';
import { KARAOKE_EFFECTS } from './effects/renderers/karaoke';
import { BACKGROUND_RENDERERS } from './backgrounds/renderers';
import { CINEMA_EFFECTS } from './effects/renderers/cinema';
import { SPECTRAL_TUNNEL_EFFECT } from './effects/renderers/spectralTunnel';
import { PAPER_COLLAGE_EFFECT } from './effects/renderers/paperCollage';
import { RAIN_MARQUEE_EFFECT } from './effects/renderers/rainMarquee';
import { GILDED_MURAL_EFFECT } from './effects/renderers/gildedMural';
import { ROSEHILL_PRESS_EFFECT } from './effects/renderers/rosehillPress';
import { POSTER_PACK_EFFECTS } from './effects/renderers/posterPack';
import { VISUALISER_RENDERERS } from './visualisers/renderers';
import { SUITE_VISUALISERS } from './visualisers/scenes';
import { IMPORTED_VISUALISERS } from './visualisers/imported';

let done = false;

export function ensureRenderersRegistered(): void {
  if (done) return;
  // Studio treatments converted from the supplied standalone studios lead the
  // library: Y2K emblems, Inkbleed print presets, Lyric FX scenes, Zohran posters.
  // LyricFX-category entries are kinetic motions now (see engine/motions.ts):
  // hidden from the treatment catalogue but still resolvable so projects
  // saved against them keep rendering exactly as they did.
  const motionOnly = (renderer: LyricRenderer) => renderer.category === 'LyricFX';
  for (const renderer of [
    ...Y2K_EFFECTS,
    ...INKBLEED_STUDIO_EFFECTS,
    ...LYRIC_FX_EFFECTS,
    ...ZOHRAN_EFFECTS,
  ]) {
    registerLyricEffect(renderer, motionOnly(renderer));
  }
  for (const renderer of [...IMPORTED_EFFECTS, ...GSAP_EFFECTS, ACID_GLOW_EFFECT, JELLY_EFFECT, INK_BLEED_EFFECT, POP_STACK_EFFECT, NEON_FLOW_EFFECT, ECHO_DASH_EFFECT, RANSOM_NOTE_EFFECT, ZOOM_BURST_EFFECT, RISO_SKATE_EFFECT, VINTAGE_BUNDLE_EFFECT]) {
    registerLyricEffect(renderer, motionOnly(renderer));
  }
  // Register the full lyric-treatment catalogue in the Effects Library.
  // Existing registrations keep their original renderer and visibility.
  for (const renderer of [...CORE_EFFECTS.map((item) => item.id === 'apple' ? APPLE_MUSIC_LYRICS_EFFECT : item), ...EDITORIAL_EFFECTS, ...SIGNATURE_EFFECTS]) {
    if (!getLyricEffect(renderer.id)) registerLyricEffect(renderer, motionOnly(renderer));
  }
  // Karaoke is a separate, browsable family while sharing the exact same
  // renderer registry and canvas/export pipeline as every other treatment.
  for (const renderer of KARAOKE_EFFECTS) {
    if (!getLyricEffect(renderer.id)) registerLyricEffect(renderer, motionOnly(renderer));
  }
  // Native conversions of the two supplied reference suites. IDs are stable
  // project references; poster-bloom avoids the legacy hidden motion renderer
  // that already owns the bare `bloom` ID.
  for (const renderer of [
    ...CINEMA_EFFECTS,
    SPECTRAL_TUNNEL_EFFECT,
    PAPER_COLLAGE_EFFECT,
    RAIN_MARQUEE_EFFECT,
    GILDED_MURAL_EFFECT,
    ROSEHILL_PRESS_EFFECT,
    ...POSTER_PACK_EFFECTS,
  ]) {
    registerLyricEffect(renderer);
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
