import type { LyricRenderer } from '@/engine/contracts';
import { SIGNATURE_BASE_EFFECTS } from './signature';
import { SIGNATURE_PREMIUM_EFFECTS } from './premium';
import { LYRICFX_EFFECTS } from './lyricfx';
import { CLASSIC_EFFECTS } from './classic';

/**
 * The complete imported catalogue, in the reference studio's order:
 * 67 Signature, 34 LyricFX, 4 Classic.
 */
export const IMPORTED_EFFECTS: LyricRenderer[] = [
  ...SIGNATURE_BASE_EFFECTS,
  ...SIGNATURE_PREMIUM_EFFECTS,
  ...LYRICFX_EFFECTS,
  ...CLASSIC_EFFECTS,
];
