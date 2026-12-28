import { etherealMorph } from './scenes/ethereal';
import { MONOBLOOM_VISUALISERS } from './scenes/monobloom';
import { horizon } from './scenes/horizon';
import { burntReel } from './scenes/burntReel';
import { fluidInk } from './scenes/fluidInk';
import { greyOpArt, greyOrb, greySpikes } from './scenes/greySet';
import { plasmaEye, plasmaWave } from './scenes/plasma';
import { capsule } from './scenes/capsule';
import { latticeDrive, tunnel } from './scenes/lattice';
import { solarRing } from './scenes/solarRing';
import { glassLens } from './scenes/glassLens';
import { particleOrb } from './scenes/particleOrb';
import { liquidGlass } from './scenes/liquidGlass';
import { filamentFlow, gradientDots } from './scenes/shadersScenes';
import { fluidAurora, thinFilm } from './scenes/premiumTrio';
import { slowLight } from './scenes/slowLight';
import { silkRoad } from './scenes/silkRoad';
import { blueSatin } from './scenes/visualsMix';
import { bloomVeins, dotRibbon, particleVeins } from './scenes/hourglassParticles';
import { hourglassBloom, moireDisc } from './scenes/hourglass';
import {
  fractalGlass,
  haloDrift,
  harpLight,
  novaBurst,
  ribbonWave,
  silkFold,
  tideLayers,
} from './scenes/suite2';

/**
 * Scenes ported from the reference visualiser suites. The final five come from
 * the supplied `Hourglass bloom.html`: two shader modes and three canvas
 * modes, matching that file's Visual selector.
 */
export const IMPORTED_VISUALISERS = [
  etherealMorph,
  // Ported from the supplied `Monobloom suite.html` reference — five modes.
  ...MONOBLOOM_VISUALISERS,
  slowLight,
  blueSatin,
  silkRoad,
  thinFilm,
  fluidAurora,
  filamentFlow,
  gradientDots,
  horizon,
  liquidGlass,
  glassLens,
  particleOrb,
  burntReel,
  fluidInk,
  plasmaEye,
  plasmaWave,
  greyOrb,
  greySpikes,
  greyOpArt,
  tunnel,
  latticeDrive,
  capsule,
  solarRing,
  fractalGlass,
  haloDrift,
  silkFold,
  ribbonWave,
  harpLight,
  novaBurst,
  tideLayers,
  // Ported from the supplied `Hourglass bloom.html` reference.
  hourglassBloom,
  bloomVeins,
  particleVeins,
  moireDisc,
  dotRibbon,
];
