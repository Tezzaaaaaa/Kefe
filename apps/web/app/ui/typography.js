/* KEFE Visualiser — canonical typography system.
   Single source of truth for every font the app uses.
   Local fonts live in /fonts and are loaded via @font-face injected at boot.
   No remote font CDN dependency (except documented fallbacks). */
(() => {
  'use strict';

  /* ---------------------------------------------------------
     1. Font family registry
     --------------------------------------------------------- */
  const families = {
    ui:                  'Open Sans',
    apple:               'SF Pro Display',
    chains:              'Anton',
    matchcut:            'Anton', // heavy grotesque caps headline (matches the reference display face)
    blackletter:         'Kefe Blackletter', // masthead blackletter (OFL UnifrakturMaguntia)
    filmgrain:           'AuraSerif',
    cleanminimal:        'Anton',
    brat:                'Archivo Narrow',
    eternal:             'Homemade Apple',
    tracklist:           'Kefe Tracklist Cursive',
    aurora:              'Bricolage Grotesque',
    typewriter:          'Courier Prime',
    pulse:               'AuraSerif', // * KEFE original merged font
    rise:                'Boulder', // * KEFE original merged font
    instagram:           'Inter Tight',
    fadeup:              'BlockParty', // * KEFE original merged font
    decrypt:             'Inter',
    blur:                'VogueNoir', // * KEFE original merged font
    shiny:               'BubblegumDisplay', // * KEFE original merged font
    // New lyric effects
    barbie:              'Baloo 2',
    elasticpop:          'Bangers',
    flipcards:           'Urbanist',
    karaoke:             'Boogaloo',
    trailer:             'Kefe Tracklist Cursive',
    // Next batch (effects coming next)
    analogtv:            'VT323',
    fancy:               'Anton',
    glitch:              'Special Elite',
    splitflap:           'Big Shoulders Stencil Display',
    drop:                'Frijole',
    slide:               'Momo Trust Display',
    drift:               'Georgia',
    scrolllines:         'Trebuchet MS',
    randomize:            'Open Sans'
  };

  /* ---------------------------------------------------------
     2. Local @font-face definitions
        Paths are relative to the site root.
     --------------------------------------------------------- */
  const FONT_FACES = [
    // Open Sans (400/700/800) — already in fonts/open-sans
    { family: 'Open Sans', weight: 300, style: 'normal', file: 'fonts/open-sans/OpenSans-VariableFont_wdth-wght.woff2' },
    { family: 'Open Sans', weight: 400, style: 'normal', file: 'fonts/open-sans/OpenSans-VariableFont_wdth-wght.woff2' },
    { family: 'Open Sans', weight: 500, style: 'normal', file: 'fonts/open-sans/OpenSans-VariableFont_wdth-wght.woff2' },
    { family: 'Open Sans', weight: 600, style: 'normal', file: 'fonts/open-sans/OpenSans-VariableFont_wdth-wght.woff2' },
    { family: 'Open Sans', weight: 700, style: 'normal', file: 'fonts/open-sans/OpenSans-VariableFont_wdth-wght.woff2' },
    { family: 'Open Sans', weight: 800, style: 'normal', file: 'fonts/open-sans/OpenSans-VariableFont_wdth-wght.woff2' },
    { family: 'Open Sans', weight: 300, style: 'italic', file: 'fonts/open-sans/OpenSans-Italic-VariableFont_wdth-wght.woff2' },
    { family: 'Open Sans', weight: 400, style: 'italic', file: 'fonts/open-sans/OpenSans-Italic-VariableFont_wdth-wght.woff2' },
    { family: 'Open Sans', weight: 500, style: 'italic', file: 'fonts/open-sans/OpenSans-Italic-VariableFont_wdth-wght.woff2' },
    { family: 'Open Sans', weight: 600, style: 'italic', file: 'fonts/open-sans/OpenSans-Italic-VariableFont_wdth-wght.woff2' },
    { family: 'Open Sans', weight: 700, style: 'italic', file: 'fonts/open-sans/OpenSans-Italic-VariableFont_wdth-wght.woff2' },
    { family: 'Open Sans', weight: 800, style: 'italic', file: 'fonts/open-sans/OpenSans-Italic-VariableFont_wdth-wght.woff2' },
    // Archivo Narrow
    { family: 'Archivo Narrow', weight: 400, style: 'normal', file: 'fonts/archivo-narrow/ArchivoNarrow-VariableFont_wght.woff2' },
    { family: 'Archivo Narrow', weight: 500, style: 'normal', file: 'fonts/archivo-narrow/ArchivoNarrow-VariableFont_wght.woff2' },
    { family: 'Archivo Narrow', weight: 600, style: 'normal', file: 'fonts/archivo-narrow/ArchivoNarrow-VariableFont_wght.woff2' },
    { family: 'Archivo Narrow', weight: 700, style: 'normal', file: 'fonts/archivo-narrow/ArchivoNarrow-VariableFont_wght.woff2' },
    { family: 'Archivo Narrow', weight: 800, style: 'normal', file: 'fonts/archivo-narrow/ArchivoNarrow-VariableFont_wght.woff2' },
    { family: 'Archivo Narrow', weight: 900, style: 'normal', file: 'fonts/archivo-narrow/ArchivoNarrow-VariableFont_wght.woff2' },
    { family: 'Archivo Narrow', weight: 400, style: 'italic', file: 'fonts/archivo-narrow/ArchivoNarrow-Italic-VariableFont_wght.woff2' },
    { family: 'Archivo Narrow', weight: 500, style: 'italic', file: 'fonts/archivo-narrow/ArchivoNarrow-Italic-VariableFont_wght.woff2' },
    { family: 'Archivo Narrow', weight: 600, style: 'italic', file: 'fonts/archivo-narrow/ArchivoNarrow-Italic-VariableFont_wght.woff2' },
    { family: 'Archivo Narrow', weight: 700, style: 'italic', file: 'fonts/archivo-narrow/ArchivoNarrow-Italic-VariableFont_wght.woff2' },
    { family: 'Archivo Narrow', weight: 800, style: 'italic', file: 'fonts/archivo-narrow/ArchivoNarrow-Italic-VariableFont_wght.woff2' },
    { family: 'Archivo Narrow', weight: 900, style: 'italic', file: 'fonts/archivo-narrow/ArchivoNarrow-Italic-VariableFont_wght.woff2' },
    // Homemade Apple
    { family: 'Homemade Apple',    weight: 400, style: 'normal', file: 'fonts/homemade-apple/HomemadeApple-Regular.woff2' },
    // Kefe Tracklist Cursive
    { family: 'Kefe Tracklist Cursive', weight: 400, style: 'normal', file: 'fonts/kefe-tracklist-cursive/KefeTracklistCursive-Regular.woff2' },
    // Courier Prime
    { family: 'Courier Prime',     weight: 400, style: 'normal', file: 'fonts/courier-prime/CourierPrime-Regular.woff2' },
    { family: 'Courier Prime',     weight: 700, style: 'normal', file: 'fonts/courier-prime/CourierPrime-Bold.woff2' },
    // Inter Tight
    { family: 'Inter Tight', weight: 100, style: 'normal', file: 'fonts/inter-tight/InterTight-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 200, style: 'normal', file: 'fonts/inter-tight/InterTight-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 300, style: 'normal', file: 'fonts/inter-tight/InterTight-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 400, style: 'normal', file: 'fonts/inter-tight/InterTight-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 500, style: 'normal', file: 'fonts/inter-tight/InterTight-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 600, style: 'normal', file: 'fonts/inter-tight/InterTight-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 700, style: 'normal', file: 'fonts/inter-tight/InterTight-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 800, style: 'normal', file: 'fonts/inter-tight/InterTight-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 900, style: 'normal', file: 'fonts/inter-tight/InterTight-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 100, style: 'italic', file: 'fonts/inter-tight/InterTight-Italic-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 200, style: 'italic', file: 'fonts/inter-tight/InterTight-Italic-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 300, style: 'italic', file: 'fonts/inter-tight/InterTight-Italic-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 400, style: 'italic', file: 'fonts/inter-tight/InterTight-Italic-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 500, style: 'italic', file: 'fonts/inter-tight/InterTight-Italic-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 600, style: 'italic', file: 'fonts/inter-tight/InterTight-Italic-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 700, style: 'italic', file: 'fonts/inter-tight/InterTight-Italic-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 800, style: 'italic', file: 'fonts/inter-tight/InterTight-Italic-VariableFont_wght.woff2' },
    { family: 'Inter Tight', weight: 900, style: 'italic', file: 'fonts/inter-tight/InterTight-Italic-VariableFont_wght.woff2' },
    // Momo Trust Display
    { family: 'Momo Trust Display', weight: 400, style: 'normal', file: 'fonts/momo-trust-display/MomoTrustDisplay-Regular.woff2' },
    // New lyric-effect fonts
    { family: 'Anton', weight: 400, style: 'normal', file: 'fonts/anton/Anton-Regular.woff2' },
    { family: 'VT323', weight: 400, style: 'normal', file: 'fonts/vt323/VT323-Regular.woff2' },
    { family: 'AuraSerif', weight: 400, style: 'normal', file: 'fonts/aura-serif/AuraSerif.woff2' },
    { family: 'BlockParty', weight: 400, style: 'normal', file: 'fonts/block-party/BlockParty.woff2' },
    { family: 'Kefe Tracklist Cursive', weight: 400, style: 'normal', file: 'fonts/kefe-tracklist-cursive/KefeTracklistCursive-Regular.woff2' },
    { family: 'VogueNoir', weight: 400, style: 'normal', file: 'fonts/vogue-noir/VogueNoir.woff2' },
    // Kefe Blackletter — matchcut masthead (UnifrakturMaguntia, OFL)
    { family: 'Kefe Blackletter', weight: 400, style: 'normal', file: 'fonts/unifrakturmaguntia/UnifrakturMaguntia-Book.ttf' },
    { family: 'BubblegumDisplay', weight: 400, style: 'normal', file: 'fonts/bubblegum-display/BubblegumDisplay.woff2' },
    // Bricolage Grotesque
    { family: 'Bricolage Grotesque', weight: 200, style: 'normal', file: 'fonts/bricolage-grotesque/BricolageGrotesque-VariableFont_opsz-wdth-wght.woff2' },
    { family: 'Bricolage Grotesque', weight: 300, style: 'normal', file: 'fonts/bricolage-grotesque/BricolageGrotesque-VariableFont_opsz-wdth-wght.woff2' },
    { family: 'Bricolage Grotesque', weight: 400, style: 'normal', file: 'fonts/bricolage-grotesque/BricolageGrotesque-VariableFont_opsz-wdth-wght.woff2' },
    { family: 'Bricolage Grotesque', weight: 500, style: 'normal', file: 'fonts/bricolage-grotesque/BricolageGrotesque-VariableFont_opsz-wdth-wght.woff2' },
    { family: 'Bricolage Grotesque', weight: 600, style: 'normal', file: 'fonts/bricolage-grotesque/BricolageGrotesque-VariableFont_opsz-wdth-wght.woff2' },
    { family: 'Bricolage Grotesque', weight: 700, style: 'normal', file: 'fonts/bricolage-grotesque/BricolageGrotesque-VariableFont_opsz-wdth-wght.woff2' },
    { family: 'Bricolage Grotesque', weight: 800, style: 'normal', file: 'fonts/bricolage-grotesque/BricolageGrotesque-VariableFont_opsz-wdth-wght.woff2' },
    // Boulder — for Rise effect
    { family: 'Boulder',        weight: 400, style: 'normal', file: 'fonts/boulder/Boulder-Regular.woff2' },
    // Baloo 2 — for Barbie effect
    { family: 'Baloo 2',           weight: 800, style: 'normal', file: 'fonts/baloo2/Baloo2-800.woff2' },
    // Bangers — elasticpop
    { family: 'Bangers',        weight: 400, style: 'normal', file: 'fonts/bangers/Bangers-Regular.woff2' },
    // Monoton — retained for other typography choices; Trailer uses simple Open Sans lettering
    { family: 'Monoton',        weight: 400, style: 'normal', file: 'fonts/monoton/Monoton-Regular.woff2' },
    // Big Shoulders Stencil Display — splitflap
    { family: 'Big Shoulders Stencil Display', weight: 900, style: 'normal', file: 'fonts/big-shoulders-stencil/BigShouldersStencil-Black.woff2' },
    // Frijole — drop
    { family: 'Frijole',        weight: 400, style: 'normal', file: 'fonts/frijole/Frijole-Regular.woff2' },
    // Urbanist — flipcards
    { family: 'Urbanist',       weight: 800, style: 'normal', file: 'fonts/urbanist/Urbanist-VariableFont_wght.woff2' },
    // Special Elite — glitch
    { family: 'Special Elite',  weight: 400, style: 'normal', file: 'fonts/special-elite/SpecialElite-Regular.woff2' },
    // Boogaloo — karaoke
    { family: 'Boogaloo',       weight: 400, style: 'normal', file: 'fonts/boogaloo/Boogaloo-Regular.woff2' },
  ];

  /* ---------------------------------------------------------
     3. Inject @font-face rules once
     --------------------------------------------------------- */


  /* ---------------------------------------------------------
     4. Effect typography contracts
     --------------------------------------------------------- */
  const scale = { ratio: 1.25, micro: 10, caption: 12.5, label: 15.625, body: 19.53125, bodyLarge: 24.414, title: 30.518, display: 38.147, displayXL: 47.684 };

  const effects = {
    apple:      { family: families.apple,       weight: 700, min: 42, max: 150, lineHeight: 1.08, tracking: -.020, align: 'center', case: 'none',  opticalScale: 1.00 },
    chains:     { family: families.chains,      weight: 900, min: 42, max: 260, lineHeight: .98, tracking: -.020, align: 'center', case: 'none',  opticalScale: 1.00 },
    matchcut:   { family: families.matchcut,    weight: 400, min: 32, max: 230, lineHeight: .98, tracking: -.015, align: 'center', case: 'upper', opticalScale: 1.00 },
    filmgrain:  { family: families.filmgrain,   weight: 400, min: 30, max: 210, lineHeight: .96, tracking: .045,   align: 'center', case: 'upper', opticalScale: 1.00 },
    cleanminimal: { family: families.cleanminimal, weight: 400, min: 30, max: 210, lineHeight: 1.0, tracking: 0,    align: 'center', case: 'upper', opticalScale: 1.00 },
    textswap:   { family: families.ui,          weight: 750, min: 30, max: 180, lineHeight: 1.06, tracking: -.015, align: 'center', case: 'none', opticalScale: 1.00 },
    lyricpull:  { family: families.ui,          weight: 800, min: 32, max: 190, lineHeight: 1.12, tracking: -.02, align: 'center', case: 'none', opticalScale: 1.00 },
    sigfrost:   { family: families.ui,           weight: 650, min: 34, max: 150, lineHeight: .94, tracking: -.055, align: 'center', case: 'none', opticalScale: 1.00 },
    sigvoid:    { family: families.instagram,    weight: 800, min: 36, max: 160, lineHeight: .92, tracking: -.06, align: 'center', case: 'none', opticalScale: 1.00 },
    sigscript:  { family: families.eternal,      weight: 400, min: 34, max: 150, lineHeight: 1.12, tracking: -.025, align: 'center', case: 'none', opticalScale: .98 },
    sigbrat:    { family: families.brat,         weight: 400, min: 32, max: 150, lineHeight: .92, tracking: 0, align: 'center', case: 'lower', opticalScale: 1.00 },
    brat:       { family: families.brat,        weight: 700, min: 36, max: 150, lineHeight: .94,  tracking: -.055, align: 'center', case: 'none',  opticalScale: 1.04 },
    eternal:    { family: families.eternal,     weight: 400, min: 34, max: 150, lineHeight: 1,    tracking: .004,  align: 'left',   case: 'none',  opticalScale: .98 },
    pulse:      { family: families.pulse,       weight: 400, min: 38, max: 160, lineHeight: 1.05, tracking: .010,  align: 'center', case: 'none',  opticalScale: 1.00 },
    rise:       { family: families.rise,        weight: 400, min: 36, max: 160, lineHeight: 1.06, tracking: .005,  align: 'center', case: 'none',  opticalScale: 1.00 },
    aurora:     { family: families.aurora,      weight: 500, min: 38, max: 150, lineHeight: 1.05, tracking: -.006, align: 'center', case: 'none',  opticalScale: 1.00 },
    typewriter: { family: families.typewriter,  weight: 400, min: 32, max: 140, lineHeight: 1.02, tracking: .020,  align: 'center', case: 'none',  opticalScale: .98 },
    instagram:  { family: families.instagram,   weight: 800, min: 48, max: 150, lineHeight: .78,  tracking: -.035, align: 'center', case: 'upper', opticalScale: 1.00 },
    fadeup:     { family: families.fadeup,      weight: 400, min: 34, max: 150, lineHeight: 1.08, tracking: -.006, align: 'center', case: 'none',  opticalScale: .98 },
    decrypt:    { family: families.decrypt,     weight: 650, min: 30, max: 140, lineHeight: 1.10, tracking: -.012, align: 'center', case: 'none', opticalScale: 1.00 },
    blur:       { family: families.blur,        weight: 600, min: 30, max: 140, lineHeight: 1.14, tracking: -.010, align: 'center', case: 'none',  opticalScale: 1.00 },
    shiny:      { family: families.shiny,       weight: 800, min: 30, max: 150, lineHeight: 1.10, tracking: -.020, align: 'center', case: 'none',  opticalScale: 1.00 },
    drop:       { family: families.drop,        weight: 400, min: 36, max: 160, lineHeight: 1.06, tracking: -.006, align: 'center', case: 'none',  opticalScale: 1.00 },
    slide:      { family: families.slide,       weight: 400, min: 36, max: 160, lineHeight: 1.04, tracking: 0,      align: 'center', case: 'none',  opticalScale: 1.00 },
    drift:      { family: families.drift,       weight: 400, min: 36, max: 160, lineHeight: 1.06, tracking: .002,   align: 'center', case: 'none',  opticalScale: 1.00 },
    scrolllines:{ family: families.scrolllines, weight: 700, min: 34, max: 150, lineHeight: 1.02, tracking: -.015, align: 'center', case: 'none',  opticalScale: 1.00 },
    // New lyric effects
    barbie:     { family: families.barbie,      weight: 800, min: 44, max: 220, lineHeight: 1.05, tracking: 0,      align: 'center', case: 'none',  opticalScale: 1.00 },
    elasticpop: { family: families.elasticpop,  weight: 400, min: 36, max: 160, lineHeight: 1.1, tracking: 0.01,      align: 'center', case: 'none',  opticalScale: 1.00 },
    flipcards:  { family: families.flipcards,   weight: 800, min: 30, max: 140, lineHeight: 1.2, tracking: 0,      align: 'center', case: 'none',  opticalScale: 1.00 },
    karaoke:    { family: families.karaoke,     weight: 400, min: 40, max: 170, lineHeight: 1.05, tracking: 0,      align: 'center', case: 'none',  opticalScale: 1.00 },
    trailer:    { family: families.trailer,     weight: 400, min: 42, max: 150, lineHeight: 1.12, tracking: 0.004,     align: 'center', case: 'none', opticalScale: 1.00 },
    fancy:      { family: families.fancy,       weight: 900, min: 40, max: 220, lineHeight: 1.02, tracking: 0,      align: 'center', case: 'upper', opticalScale: 1.00 },
    glitch:     { family: families.glitch,      weight: 400, min: 40, max: 220, lineHeight: 1.02, tracking: 0,      align: 'center', case: 'upper', opticalScale: 1.00 },
    analogtv:   { family: families.analogtv,    weight: 400, min: 34, max: 200, lineHeight: 1.12, tracking: 0,      align: 'center', case: 'none',  opticalScale: 1.00 },
    splitflap:  { family: families.splitflap,   weight: 900, min: 44, max: 220, lineHeight: 1.02, tracking: 0.06,      align: 'center', case: 'upper', opticalScale: 1.00 },
    progressiveblur: { family: families.ui, weight: 700, min: 36, max: 180, lineHeight: 1.00, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    randomize: { family: families.randomize, weight: 700, min: 36, max: 160, lineHeight: 1.08, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },

    // Signature LyricFX — 50-effect pack
    sigkineticpunch: { family: families.fancy, weight: 900, min: 40, max: 220, lineHeight: 1.02, tracking: 0.02, align: 'center', case: 'none', opticalScale: 1.00 },
    sigelasticslam: { family: families.instagram, weight: 900, min: 36, max: 200, lineHeight: 1.02, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    siggravitylanding: { family: families.instagram, weight: 900, min: 36, max: 200, lineHeight: 1.02, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigmagnetrepulse: { family: families.flipcards, weight: 800, min: 34, max: 190, lineHeight: 1.04, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigwordcascade: { family: families.aurora, weight: 800, min: 34, max: 190, lineHeight: 1.05, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigmarqueerail: { family: families.instagram, weight: 800, min: 30, max: 170, lineHeight: 1.06, tracking: 0.16, align: 'center', case: 'upper', opticalScale: 1.00 },
    sigslotroll: { family: families.splitflap, weight: 900, min: 40, max: 210, lineHeight: 1.02, tracking: 0.06, align: 'center', case: 'upper', opticalScale: 1.00 },
    sigstompbeat: { family: families.fancy, weight: 900, min: 36, max: 200, lineHeight: 1.02, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigrubberstretch: { family: families.instagram, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    signeonatmosphere: { family: families.aurora, weight: 750, min: 36, max: 200, lineHeight: 1.05, tracking: 0.02, align: 'center', case: 'none', opticalScale: 1.00 },
    sigtubeignition: { family: families.aurora, weight: 800, min: 32, max: 180, lineHeight: 1.05, tracking: 0.12, align: 'center', case: 'upper', opticalScale: 1.00 },
    sighalobloom: { family: families.aurora, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0.07, align: 'center', case: 'none', opticalScale: 1.00 },
    sigemberrise: { family: families.aurora, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigultraviolet: { family: families.aurora, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigphosphor: { family: families.aurora, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigspotlight: { family: families.instagram, weight: 900, min: 34, max: 200, lineHeight: 1.03, tracking: 0.04, align: 'center', case: 'none', opticalScale: 1.00 },
    sigaurorawash: { family: families.aurora, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0.04, align: 'center', case: 'none', opticalScale: 1.00 },
    sigcandleflicker: { family: families.aurora, weight: 750, min: 34, max: 190, lineHeight: 1.04, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigterminalglitch: { family: families.analogtv, weight: 400, min: 30, max: 180, lineHeight: 1.06, tracking: 0.02, align: 'center', case: 'upper', opticalScale: 1.00 },
    sigvhstracking: { family: families.analogtv, weight: 400, min: 30, max: 180, lineHeight: 1.06, tracking: 0.04, align: 'center', case: 'upper', opticalScale: 1.00 },
    sigdatacorrupt: { family: families.analogtv, weight: 400, min: 30, max: 180, lineHeight: 1.06, tracking: 0.02, align: 'center', case: 'upper', opticalScale: 1.00 },
    sigcathodescan: { family: families.analogtv, weight: 400, min: 30, max: 180, lineHeight: 1.06, tracking: 0.02, align: 'center', case: 'upper', opticalScale: 1.00 },
    sigcamcorder: { family: families.analogtv, weight: 400, min: 28, max: 170, lineHeight: 1.08, tracking: 0.02, align: 'center', case: 'upper', opticalScale: 1.00 },
    sighexrain: { family: families.analogtv, weight: 400, min: 30, max: 180, lineHeight: 1.06, tracking: 0.02, align: 'center', case: 'upper', opticalScale: 1.00 },
    sigsignalloss: { family: families.analogtv, weight: 400, min: 30, max: 180, lineHeight: 1.06, tracking: 0.03, align: 'center', case: 'upper', opticalScale: 1.00 },
    sigbitcrush: { family: families.typewriter, weight: 700, min: 32, max: 180, lineHeight: 1.04, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigiridescent: { family: families.instagram, weight: 900, min: 34, max: 200, lineHeight: 1.03, tracking: 0.05, align: 'center', case: 'none', opticalScale: 1.00 },
    siggoldfoil: { family: families.fancy, weight: 900, min: 34, max: 200, lineHeight: 1.02, tracking: 0.07, align: 'center', case: 'none', opticalScale: 1.00 },
    sigchromemetal: { family: families.fancy, weight: 900, min: 34, max: 200, lineHeight: 1.02, tracking: 0.03, align: 'center', case: 'none', opticalScale: 1.00 },
    sigprismsplit: { family: families.fancy, weight: 900, min: 34, max: 200, lineHeight: 1.02, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigdiamondfacet: { family: families.instagram, weight: 900, min: 32, max: 190, lineHeight: 1.03, tracking: 0.08, align: 'center', case: 'none', opticalScale: 1.00 },
    sigrosequartz: { family: families.instagram, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0.04, align: 'center', case: 'none', opticalScale: 1.00 },
    sigobsidian: { family: families.instagram, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0.05, align: 'center', case: 'none', opticalScale: 1.00 },
    sigsodalite: { family: families.instagram, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0.05, align: 'center', case: 'none', opticalScale: 1.00 },
    sigmetaball: { family: families.barbie, weight: 900, min: 34, max: 200, lineHeight: 1.04, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    siginkbleed: { family: families.barbie, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0.05, align: 'center', case: 'none', opticalScale: 1.00 },
    sigwaterripple: { family: families.barbie, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0.05, align: 'center', case: 'none', opticalScale: 1.00 },
    sigmoltendrip: { family: families.barbie, weight: 900, min: 34, max: 200, lineHeight: 1.04, tracking: 0.03, align: 'center', case: 'none', opticalScale: 1.00 },
    sigmercurybead: { family: families.barbie, weight: 900, min: 34, max: 190, lineHeight: 1.04, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigsilkwave: { family: families.barbie, weight: 850, min: 34, max: 190, lineHeight: 1.05, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigpetalbloom: { family: families.barbie, weight: 850, min: 34, max: 190, lineHeight: 1.05, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigvaporbloom: { family: families.barbie, weight: 750, min: 32, max: 180, lineHeight: 1.06, tracking: 0.1, align: 'center', case: 'none', opticalScale: 1.00 },
    sigchromeextrusion: { family: families.fancy, weight: 900, min: 34, max: 200, lineHeight: 1.02, tracking: 0.03, align: 'center', case: 'none', opticalScale: 1.00 },
    sigletterflip: { family: families.fancy, weight: 900, min: 34, max: 200, lineHeight: 1.02, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigcardstack: { family: families.fancy, weight: 900, min: 34, max: 200, lineHeight: 1.02, tracking: 0.04, align: 'center', case: 'none', opticalScale: 1.00 },
    sigrackfocus: { family: families.fancy, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0.05, align: 'center', case: 'none', opticalScale: 1.00 },
    sigkaleidoscope: { family: families.aurora, weight: 900, min: 34, max: 190, lineHeight: 1.04, tracking: 0.05, align: 'center', case: 'none', opticalScale: 1.00 },
    sigorbitring: { family: families.aurora, weight: 850, min: 34, max: 190, lineHeight: 1.04, tracking: 0.06, align: 'center', case: 'none', opticalScale: 1.00 },
    sigtypewriter: { family: families.typewriter, weight: 700, min: 30, max: 170, lineHeight: 1.06, tracking: 0, align: 'center', case: 'none', opticalScale: 1.00 },
    sigluminaire: { family: families.blur, weight: 400, min: 36, max: 200, lineHeight: 1.02, tracking: 0.05, align: 'center', case: 'none', opticalScale: 1.00 },
    sigpresscycle: { family: families.instagram, weight: 900, min: 34, max: 190, lineHeight: 1.04, tracking: 0.01, align: 'center', case: 'none', opticalScale: 1.00 },
    sigcinemabars: { family: families.fancy, weight: 900, min: 34, max: 200, lineHeight: 1.02, tracking: 0.16, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-fade-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-slide-up': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-slide-down': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-slide-left': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-slide-right': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-scale-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-blur-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-flip-x': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-flip-y': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-rotate-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-bounce-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-elastic-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-zoom-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-zoom-out': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-skew-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-wipe-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-mask-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-reveal-up': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-drop-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-float-in': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-pulse': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-shake': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-wobble': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-jello': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-heartbeat': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-bounce-loop': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-flash': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-rubber-band': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-swing': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-tada': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-flip-loop': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-spin-loop': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-morph-text': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-letter-fade': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-number-slide': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-slide-cycle': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-bounce-cycle': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-rotate-cycle': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-zoom-cycle': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-wave': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-scramble': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-typewriter': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-binary': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-decrypt': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-cipher': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-matrix-rain': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-glitch-decode': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-noise': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-signal': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-resolve': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-count-up': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-percentage': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-money': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-year': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-leading-zero': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-decimal': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-progress': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-hex': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-answer': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-phone': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-gradient-text': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-neon': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-glitch-text': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-chrome': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-emboss': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-pressed': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-paper-cut': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-drop-cap': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-rainbow': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-glow': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-neon-green': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-monospace': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-wide': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-italic': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-underline': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-strikethrough': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-black-weight': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-case-cycle': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-lowercase-cycle': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-capitalize-cycle': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-magnet': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-pressure': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-hover-glow': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-scale-hover': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-expand': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-color-shift': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-italic-hover': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-underline-hover': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-tilt': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-fade': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-outline': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-lcd': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-split-flap': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-liquid-fill': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-fire': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-ice': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'ty-shadow-dance': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-karaoke-sweep': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-line-focus': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-smooth-glide': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-blur-unveil': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-neon-glow': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-kinetic-pop': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-typewriter': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-sustain-pulse': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-3d-tilt': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-genre-theme': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-chromatic-split': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-waveform-stretch': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-liquid-ink': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-laser-sweep': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-tunnel-zoom': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-particle-dissolve': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-strobe-shutter': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-zero-gravity': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-cyber-hud': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-harmony-split': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-holo-flare': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-vinyl-groove': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-matrix-stream': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-lightning-arc': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-neon-marquee': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-crystal-glass': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-thermal-heat': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-seismic-tremor': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-velvet-shadow': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-supernova-flare': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-anamorphic-streak': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-spatial-doppler': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-quantum-shift': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-biolumen-ripple': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-crt-phosphor': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-aurora-wave': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-prism-reflection': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-solar-plasma': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-gravity-well': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-volumetric-fog': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-ferrofluid-pulse': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-vhs-tracking': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-vaporwave-grid': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-cyber-weave': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-frost-bloom': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-golden-bokeh': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-kinetic-wave': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-nebula-burn': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-acid-liquid': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 },
    'lf-cyber-equalizer': { family: families.ui, weight: 700, min: 28, max: 170, lineHeight: 1.06, tracking: -.018, align: 'center', case: 'none', opticalScale: 1.00 }
  };

  /* ---------------------------------------------------------
     5. Wait for all fonts to be ready
     --------------------------------------------------------- */
  const checkFaces = FONT_FACES.map(f => `${f.weight} 1em "${f.family}"`);
  const ready = (async () => {
    if (!document.fonts || !document.fonts.ready) return true;
    const results = await Promise.all(checkFaces.map(face => document.fonts.load(face).then(() => true).catch(() => false)));
    const failed = checkFaces.filter((_, i) => !results[i]);
    if (failed.length === checkFaces.length) {
      console.warn('KEFE: no fonts loaded at all — check /fonts paths');
    } else if (failed.length) {
      // Not an error. Safari lazily resolves variable fonts and only
      // materialises the weights it's asked for. Reporting every deferral
      // as a failure is noise.
      console.info('[KEFE] ' + failed.length + ' font variants deferred (normal)');
    }
    return results.every(Boolean);
  })();

  window.KEFE_TYPE = Object.freeze({ scale, families, effects, ready, fontFaces: FONT_FACES });
  window.kefeTypographyReady = ready;
})();
