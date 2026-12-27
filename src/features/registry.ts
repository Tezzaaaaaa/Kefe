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
import { GSAP_EFFECTS } from './effects/renderers/gsap/treatments';
import { ACID_GLOW_EFFECT } from './effects/renderers/acidGlow';
import { INK_BLEED_EFFECT } from './effects/renderers/inkBleed';
import { JELLY_EFFECT } from './effects/renderers/jelly';
import { CORE_EFFECTS } from './effects/renderers/core';
import { EDITORIAL_EFFECTS } from './effects/renderers/editorial';
import { SIGNATURE_EFFECTS } from './effects/renderers/signature';
import { BACKGROUND_RENDERERS } from './backgrounds/renderers';
import { VISUALISER_RENDERERS } from './visualisers/renderers';
import { SUITE_VISUALISERS } from './visualisers/scenes';
import { IMPORTED_VISUALISERS } from './visualisers/imported';

let done = false;

export function ensureRenderersRegistered(): void {
  if (done) return;
  for (const renderer of [...IMPORTED_EFFECTS, ...GSAP_EFFECTS, ACID_GLOW_EFFECT, JELLY_EFFECT, INK_BLEED_EFFECT]) registerLyricEffect(renderer);
  // Keep the previous catalogue resolvable for projects that already reference
  // it, without cluttering the new library. New ids win on collision.
  for (const renderer of [...CORE_EFFECTS, ...EDITORIAL_EFFECTS, ...SIGNATURE_EFFECTS]) {
    if (!getLyricEffect(renderer.id)) {
      // Typewriter Fill is a finished, user-selectable treatment; keep the
      // remaining legacy signature entries hidden until their library work is ready.
      registerLyricEffect(renderer, renderer.id !== 'typewriter-fill');
    }
  }
  for (const renderer of BACKGROUND_RENDERERS) registerBackground(renderer);
  for (const renderer of IMPORTED_VISUALISERS) registerVisualiser(renderer);
  for (const renderer of [...VISUALISER_RENDERERS, ...SUITE_VISUALISERS]) {
    if (getVisualiser(renderer.id)) continue;
    // Moji Dance is a supported, user-selectable visualiser; the remaining
    // catalogue renderers stay hidden until their library entries are ready.
    registerVisualiser(renderer, renderer.id !== 'moji-dance');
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
