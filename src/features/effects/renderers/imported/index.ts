import type { LyricRenderer } from '@/engine/contracts';
import { BRAT_EFFECT } from './brat';
import { RETRO_STACK_EFFECT } from '../retroStack';
import { SIGNATURE_BASE_EFFECTS } from './signature';
import { SIGNATURE_PREMIUM_EFFECTS } from './premium';
import { LYRICFX_EFFECTS } from './lyricfx';
import { CLASSIC_EFFECTS } from './classic';
import { MARGIN_NOTE_EFFECT } from './marginNote';
import { DRY_BRUSH_EFFECT } from './dryBrush';
import { KINETIC_SPRAY_EFFECT } from './kineticSpray';
import { LIQUID_CHROME_3D_EFFECT } from './liquidChrome';
import { CHRISTMAS_EFFECT } from './christmas';
import { NEW_YEAR_2027_EFFECT } from './newYear2027';
import { SCULPT_EFFECTS } from './sculpt13';
import { KINETIC_5_EFFECTS } from './kinetic5';

/**
 * The complete imported catalogue, in the reference studio's order:
 * Brat, Signature, LyricFX, then Classic, plus the treatments rebuilt from
 * supplied film references.
 */
export const IMPORTED_EFFECTS: LyricRenderer[] = [
  BRAT_EFFECT,
  RETRO_STACK_EFFECT,
  ...SIGNATURE_BASE_EFFECTS.filter((effect) => effect.id !== 'brat'),
  ...SIGNATURE_PREMIUM_EFFECTS,
  ...LYRICFX_EFFECTS,
  ...CLASSIC_EFFECTS,
  MARGIN_NOTE_EFFECT,
  DRY_BRUSH_EFFECT,
  KINETIC_SPRAY_EFFECT,
  LIQUID_CHROME_3D_EFFECT,
  CHRISTMAS_EFFECT,
  NEW_YEAR_2027_EFFECT,
  ...SCULPT_EFFECTS,
  ...KINETIC_5_EFFECTS,
];
