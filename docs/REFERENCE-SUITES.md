# Reference suites → Studio catalogue

Four supplied demos were integrated as native canvas renderers:

| Reference file | What it contains | What Studio gained |
| --- | --- | --- |
| `lyric-effect-suite.html` | Three hero lyric effects (Freehand, Neon 3D, Title sequence) built with DOM/CSS and three.js | 3 treatments |
| `lyric-effects-studio.html` | A gallery of 46 CSS lyric-effect cards | 9 treatments picked for visual range |
| `visualiser-suite.html` | 30 audio-reactive scenes across Plasma, Grey Orb, Original and Ethereal groups | 9 visualiser engines |
| `Vintage vinyl record player.html` | A canvas cutaway of a Dual 701 turntable | 1 visualiser |

The demos cannot run inside a composition: they are standalone pages with their own `<html>`,
CSS animations, iframes/srcdoc and (for the neon tube) a three.js scene. Studio therefore
re-creates the effects in `renderScene`'s 2D canvas contract. Lyric treatments are original
canvas re-creations; the visualiser suite is different — several scenes are direct ports whose
fragment/vertex shader text is taken from the supplied files (noted per row below), and the
Solar Ring grain frames are extracted from `ring.html` into `public/visualisers/solar-ring/`.
The two source modules are `src/features/effects/renderers/signature.ts` and
`src/features/visualisers/scenes.ts`.

## Lyric treatments

| Studio name | Category | Source | Port notes |
| --- | --- | --- | --- |
| Freehand | Signature | `lyric-effect-suite` · Freehand | Uses the demo's own stroke-glyph table (51 keys) with its jitter, per-letter rotation/scale, centripetal Catmull-Rom resampling, multi-pass draw and 380 ms arrow write-on. Text is uppercased and indented like the source |
| Neon 3D | Signature | `lyric-effect-suite` · Neon 3D | Software reproduction of the three.js tube: the demo's neon glyph table, centripetal splines, magenta palette, outer bloom / tube wall / white core passes and additive glow on its own dark plate. No three.js is bundled |
| Title Sequence | Signature | Supplied title-card GIF | One word per card with a radial twirl in and out, over yellow, black, green, white and cyan |
| Kinetic Pop | Kinetic | `lyric-effects-studio` · #06 | Spring pop per word, nudged by the beat |
| Typewriter | Kinetic | `lyric-effects-studio` · #07 | Character reveal with a blinking block cursor |
| Typewriter Fill | Kinetic | Swash Motion · Typewriter Fill | Sequential letter-by-letter writing; each line stretches to full width and lines share the frame height, followed by a nearest-neighbour pixelation pass and a separate bloom pass |
| Scrawl | Signature | SVGator · Handwriting / Writing Animation · centreline reveal | Connected Meow Script lettering is raster-skeletonised to centreline paths, then revealed in writing order through the original glyph contours with length-weighted stroke timing, rounded joins and a subtle wet-ink lead |
| Chromatic Split | Optical | `lyric-effects-studio` · #11 | Warm/cool channel passes offset around clean type; separation widens on the beat |
| Anamorphic Streak | Optical | `lyric-effects-studio` · #31 | Horizontal lens streak with a travelling hot spot and a soft bloom behind the type |
| Cyber HUD | Retro | `lyric-effects-studio` · #19 | Targeting brackets, ticks, scan line, REC state and a real progress readout |
| CRT Phosphor | Retro | `lyric-effects-studio` · #35 | Colour fringing, scanlines, rolling band, flicker and phosphor glow |
| Aurora Wave | Atmospheric | `lyric-effects-studio` · #36 | Gradient-filled type over flowing aurora ribbons with three palettes |
| Velvet Shadow | Atmospheric | `lyric-effects-studio` · #29 | Layered soft shadows lift velvet-gradient type off the stage |

Treatments expose 3–6 schema-driven controls (palette, amount, motion, switches); visualisers
expose 6–8 (palette, scale/radius, sensitivity, glow, grain/density, opacity). Defaults are
enforced by `tests/registry.test.ts`; every treatment is exercised against seven lyric states
(active, first, last, empty, upcoming, no lyrics, very long line) plus audio and reduced motion.

## Cinema Titles and Spectral Tunnel Studio

The two additionally supplied lyric studios are also native Canvas2D treatments, not embedded
pages. The six Cinema Titles cards are `gothic`, `cracked`, `a24`, `highway`, `panel` and `summit`.
The eleven Spectral Tunnel entries are `spectral`, `collage`, `rain`, `mural`, `rosehill`,
`alpine`, `beach`, `meadow`, `linen`, `poster-bloom` and `groove`. The source's `lotus` alias
resolves to `mural`; the source's bare `bloom` preset is named `poster-bloom` because Kefe's
legacy hidden motion renderer already owns `bloom`.

Their 23 extracted photographic and ephemera plates live in `public/effects/` and are loaded as
local assets with procedural fallbacks while decoding. The shared layout, tracked-text, image,
grain and finishing helpers are in `renderers/referenceSuiteShared.ts`. Preset-specific type
stacks use Kefe's bundled OFL faces (with local system fallbacks); the treatment font manifest
preloads those faces for catalogue thumbnails, editor preview and export. Standalone studio
features such as iframe srcdoc, remote LRCLIB/font requests, uploaded custom fonts and the
standalone export UI are intentionally not part of the composition runtime.

## Visualisers

| Studio name | Category | Suite scene(s) | Port notes |
| --- | --- | --- | --- |
| Plasma Eye | Plasma | `plasma-eye` | **Real WebGL port**: the demo's own eye fragment shader, 64-band spectrum and 512-sample wave textures, bloom/blur/composite chain and the reference Sensitivity / Hue speed / Glow controls |
| Energy Wave | Plasma | `plasma-wave` | **Real WebGL port** of the demo's wave shader through the same pipeline: 30 strands, bow-tie envelope, spikes, braided stereo core, bloom and grain |
| Grey Orb / Spectral Spikes | Object | `grey-classic`, `grey-spikes` | **Real WebGL ports**: the reference displaced-sphere vertex shaders and woven-halftone fragment shaders run on the suite's shared stage with a 128×112 sphere, the reference camera (38°, z 3.45/4.05) and its audio envelopes |
| Radial Op-Art | Optical | `grey-opart` | The reference spiral grid: many counter-rotating concentric spiral discs on black, each swelling with its spectrum band, with invert and print grain |
| Solar Ring | Object | `ring` (Solar Ring) | **Port of the reference grain study**: eight extracted grain frames at 300 px, the dithered hue LUT, gamma fade, beat-spawned echo rings with hue-rotate tint, and the reference Hue / Spread / Echo / Tint / Speed / Flow / Grain / Fade / Glow / Pulse / Gain controls |
| Capsule | Object | `capsule` | The reference's default Ribbon preset: a mint wireframe mesh with peaks driven by the real waveform, volumetric row offsets, cross-mesh, bloom and star dust, plus Circle and Extrude presets |
| Fluid Aurora | Ethereal | `e0`–`e7` and the Ethereal presets | Ethereal Morph (the default) is a smooth drifting mesh gradient matching the reference; Halo/Slow are meshes, while Fluid/Glass keep the curtain and contour treatment and Green Dust adds particles |
| Fluid Ink | Fluid | `e5` (Fluid Ink) | **Port of the reference GPU stable-fluids engine**: half-float velocity/dye buffers, vorticity confinement, 18-pass Jacobi pressure solve, dye advection and the reference bloom/vignette display pass, with its six modes (Ink Bloom, Vortex, Marbling, Liquid Chrome, Deep Ocean, Kaleidoscope) and six palettes |
| Suite 2 | Mixed | `e2`, `e9`, `e12`, `e17`, `e18`, `e20`, `e19` | Fractal Glass, Silk Fold, Halo Drift, HarpLight, Ribbon Wave, Nova Burst and Tide Layers use the reference suite-2 shader text verbatim (Ribbon Wave is the reference's generated 69-segment ribbon shader) |
| Vinyl Turntable | Object | `Vintage vinyl record player.html` | Top-down platter, grooves, rotating label, specular sweep, tonearm pivoting onto the groove, and bass wobble. **Visual only** — the turntable does not play audio |
| Lattice Tunnel | Spatial | `tunnel` | Dense warm-red perspective lattice with ring outlines, radial strands, depth fog, ripples and a bright bass-driven mouth |

`lattice-drive` (Lattice Drive) already existed in Studio and was not duplicated; the suite's
`drive` scene therefore maps to the existing renderer.

### Coverage, precisely

- The 30 suite entries resolve to nine engines above plus the pre-existing Lattice Drive. The
  Ethereal family is one engine with presets rather than fourteen catalogue duplicates; six of its
  presets are exposed today.
- The Grey Orb group's two sphere variants are separate shader paths: both use the reference
  displaced-sphere geometry pipeline, with the spikes variant running its own ridge shader.
- Plasma Eye and Energy Wave now run the reference GLSL verbatim in a WebGL pipeline
  (`plasmaShaders.ts`, `plasmaPipeline.ts`), including its bloom/composite chain.
- Grey Orb and Solar Ring are no longer re-creations: the sphere shaders and the ring's grain
  frames are shipped, as is the Fluid Ink solver. Lattice Tunnel remains a canvas port of the
  reference look, and the neon lyric tube is a software reproduction. The document does not claim
  pixel-identical output where the renderer differs (for example, the suite's three.js camera
  interaction is replaced by the suite's automatic drift).

## Deliberately not ported

The remaining 34 CSS cards in `lyric-effects-studio.html` are not in this build. They are mostly
small DOM-effect variations (for example VHS tracking, matrix stream, holo flare,
vaporwave grid). Adding one means writing a canvas renderer and controls, not copying a class:
`docs/EXTENDING.md` has the recipe. The other eight Ethereal presets use the same engine as Fluid
Aurora and can be exposed by appending to `auroraPresets`.

## Rules preserved from the demos

- Audio reactions come from the real `AudioBands` analyser data. With no audio attached the
  renderers show an honest quiet state, not a canned loop.
- Reduced-motion mode stops orbiting, spin, drift and flicker in every ported renderer.
- Nothing is loaded at runtime from the reference pages: no iframes, injected `<style>`,
  `eval`, remote images or font files. `tests/suite-integration.test.tsx` asserts this.
- Studio's typography settings still own the size, tracking, casing and colour of every lyric
  treatment. Freehand adds two optional lettering fonts (Permanent Marker and Caveat Brush, loaded
  from Google Fonts, with local fallbacks) because the demo's hand-cut look depends on a marker
  face; it also offers "Project typography" to opt out. The demos' other bespoke font families
  were not added.

## Film reference: Margin Note

One treatment was rebuilt from a supplied clip (`ari.gif`, a 44-second excerpt of a lyric video)
rather than from one of the HTML demos. The reference shows a small monospaced sleeve line —
`10 we can't be friends (wait for your love)` — pinned in the top-left, and lyrics hand-written
underneath in a thin warm-white marker: lines accumulate down the frame, each one wiped in from the
left by a soft pen head, and a retired block breaks up into dust instead of fading out.

| Studio name | Category | Source | Port notes |
| --- | --- | --- | --- |
| Margin Note | Signature | `ari.gif` (supplied clip) | `src/features/effects/renderers/imported/marginNote.ts`. Waiting for the Sunrise (Google Fonts, with Caveat and system script fallbacks) is condensed to 86% to match the reference hand's narrow letterforms; the caption is JetBrains Mono at 2.5% of stage height with the reference's tracking. The pen head is a soft `destination-in` gradient sweeping left to right; the dust is a built-in noise-tile set painted with `destination-out`, stepped in eighths, so the dissolve is deterministic and repeated playthroughs match |

The reference's own timing was measured from the GIF frames: rows sit 6.5% of the stage height
apart, the first row's baseline is a little above centre, the caption sits 2.35 rows above it, and a
line writes on in roughly 0.9 s. Kefe cannot know where a song's verse ends, so the pad fills to the
`Notes kept` limit and then scrolls the oldest note off the top as it dusts away, rather than
clearing a whole block the way the reference does between sections.

The clip itself is not bundled: the effect runs over whatever background the project supplies.
