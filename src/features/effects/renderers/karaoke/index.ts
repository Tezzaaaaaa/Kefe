/** The twelve karaoke treatments, kept in one catalogue entry point. */
import type { LyricRenderer } from '@/engine/contracts';
import { APPLE_MUSIC_SING_EFFECT } from './appleSing';
import { CLASSIC_KARAOKE_EFFECT, PROGRESSIVE_FILL_EFFECT } from './classic';
import { CINEMATIC_LYRICS_EFFECT } from './cinematic';
import { DUAL_COLOUR_DUET_EFFECT } from './duet';
import { NEON_GLOW_EFFECT } from './glow';
import { BOUNCING_BALL_EFFECT, SYLLABLE_HIGHLIGHT_EFFECT, WORD_HIGHLIGHT_EFFECT } from './indicators';
import { TYPEWRITER_EFFECT, WORD_BOUNCE_EFFECT } from './motion';
import { SCROLLING_LYRICS_EFFECT } from './scrolling';

export const KARAOKE_EFFECTS: LyricRenderer[] = [
  CLASSIC_KARAOKE_EFFECT,
  PROGRESSIVE_FILL_EFFECT,
  BOUNCING_BALL_EFFECT,
  WORD_HIGHLIGHT_EFFECT,
  SYLLABLE_HIGHLIGHT_EFFECT,
  SCROLLING_LYRICS_EFFECT,
  APPLE_MUSIC_SING_EFFECT,
  NEON_GLOW_EFFECT,
  WORD_BOUNCE_EFFECT,
  TYPEWRITER_EFFECT,
  DUAL_COLOUR_DUET_EFFECT,
  CINEMATIC_LYRICS_EFFECT,
].map((renderer) => ({ ...renderer, category: 'LyricFX', wordSync: true }));
