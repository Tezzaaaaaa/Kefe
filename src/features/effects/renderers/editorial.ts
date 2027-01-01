/** Editorial + cinematic treatments: Chains, Film Grain and Type Pair. */
import type { LyricRenderer } from '@/engine/contracts';
import { filmGrain } from './filmGrain';
import { goldenHour, hatchSign } from './kineticType';

export const EDITORIAL_EFFECTS: LyricRenderer[] = [goldenHour, filmGrain, hatchSign];

