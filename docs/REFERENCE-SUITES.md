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
re-creates the visual ideas in `renderScene`'s 2D canvas contract. **No demo code, CSS, shader,
font file or image was copied** — only the techniques and, where the demo named an effect, the
name. The two source modules are `src/features/effects/renderers/signature.ts` and
`src/features/visualisers/scenes.ts`.

## Lyric treatments

| Studio name | Category | Source | Port notes |
| --- | --- | --- | --- |
| Freehand | Signature | `lyric-effect-suite` · Freehand | Uses the demo's own stroke-glyph table (51 keys) with its jitter, per-letter rotation/scale, centripetal Catmull-Rom resampling, multi-pass draw and 380 ms arrow write-on. Text is uppercased and indented like the source |
| Neon 3D | Signature | `lyric-effect-suite` · Neon 3D | Software reproduction of the three.js tube: the demo's neon glyph table, centripetal splines, magenta palette, outer bloom / tube wall / white core passes and additive glow on its own dark plate. No three.js is bundled |
| Title Sequence | Signature | `lyric-effect-suite` · Title sequence | 4.5 s cinematic build with six themes (golden, ice, noir, emerald, crimson, mono): per-letter blur/scale in, RGB split, 380 px rule, sweep flare and grain |
| Kinetic Pop | Kinetic | `lyric-effects-studio` · #06 | Spring pop per word, nudged by the beat |
| Typewriter | Kinetic | `lyric-effects-studio` · #07 | Character reveal with a blinking block cursor |
| Chromatic Split | Optical | `lyric-effects-studio` · #11 | Warm/cool channel passes offset around clean type; separation widens on the beat |
| Anamorphic Streak | Optical | `lyric-effects-studio` · #31 | Horizontal lens streak with a travelling hot spot and a soft bloom behind the type |
| Liquid Ink | Atmospheric | `lyric-effects-studio` · #13 | Radial ink clouds drift behind a per-word liquid wobble |
| Cyber HUD | Retro | `lyric-effects-studio` · #19 | Targeting brackets, ticks, scan line, REC state and a real progress readout |
| CRT Phosphor | Retro | `lyric-effects-studio` · #35 | Colour fringing, scanlines, rolling band, flicker and phosphor glow |
| Aurora Wave | Atmospheric | `lyric-effects-studio` · #36 | Gradient-filled type over flowing aurora ribbons with three palettes |
| Velvet Shadow | Atmospheric | `lyric-effects-studio` · #29 | Layered soft shadows lift velvet-gradient type off the stage |

Treatments expose 3–6 schema-driven controls (palette, amount, motion, switches); visualisers
expose 6–8 (palette, scale/radius, sensitivity, glow, grain/density, opacity). Defaults are
enforced by `tests/registry.test.ts`; every treatment is exercised against seven lyric states
(active, first, last, empty, upcoming, no lyrics, very long line) plus audio and reduced motion.

## Visualisers

| Studio name | Category | Suite scene(s) | Port notes |
| --- | --- | --- | --- |
| Plasma Eye | Plasma | `plasma-eye` | **Real WebGL port**: the demo's own eye fragment shader, 64-band spectrum and 512-sample wave textures, bloom/blur/composite chain and the reference Sensitivity / Hue speed / Glow controls |
| Energy Wave | Plasma | `plasma-wave` | **Real WebGL port** of the demo's wave shader through the same pipeline: 30 strands, bow-tie envelope, spikes, braided stereo core, bloom and grain |
| Halftone Orb | Object | `grey-classic`, `grey-spikes` | Large shaded dot globe with a fine moiré contour skin, directional light, spectrum-driven dot size and a dark body, in the reference Grey Orb spirit |
| Radial Op-Art | Optical | `grey-opart` | The reference spiral grid: many counter-rotating concentric spiral discs on black, each swelling with its spectrum band, with invert and print grain |
| Solar Ring | Object | `ring` (Solar Ring) | The reference grainy sun: hot yellow-orange body, soft crescent shadow, lit rim, drifting sparks and heavy film grain over a warm field |
| Capsule | Object | `capsule` | The reference's default Ribbon preset: a mint wireframe mesh with peaks driven by the real waveform, volumetric row offsets, cross-mesh, bloom and star dust, plus Circle and Extrude presets |
| Fluid Aurora | Ethereal | `e0`–`e7` and the Ethereal presets | Ethereal Morph (the default) is a smooth drifting mesh gradient matching the reference; Halo/Slow are meshes, while Fluid/Glass keep the curtain and contour treatment and Green Dust adds particles |
| Vinyl Turntable | Object | `Vintage vinyl record player.html` | Top-down platter, grooves, rotating label, specular sweep, tonearm pivoting onto the groove, and bass wobble. **Visual only** — the turntable does not play audio |
| Lattice Tunnel | Spatial | `tunnel` | Dense warm-red perspective lattice with ring outlines, radial strands, depth fog, ripples and a bright bass-driven mouth |

`lattice-drive` (Lattice Drive) already existed in Studio and was not duplicated; the suite's
`drive` scene therefore maps to the existing renderer.

### Coverage, precisely

- The 30 suite entries resolve to nine engines above plus the pre-existing Lattice Drive. The
  Ethereal family is one engine with presets rather than fourteen catalogue duplicates; six of its
  presets are exposed today.
- The Grey Orb group's two sphere variants are both represented by Halftone Orb's dot-size and
  activity response; there is no separate shader path.
- Plasma Eye and Energy Wave now run the reference GLSL verbatim in a WebGL pipeline
  (`plasmaShaders.ts`, `plasmaPipeline.ts`), including its bloom/composite chain.
- Grey Orb's three.js split view, the GIF-frame Solar Ring/Tunnel scenes and the Ethereal three.js
  scenes cannot be re-hosted without shipping their assets and renderer, so those entries are
  recognisable canvas re-creations of the dominant look. The three.js neon tube is likewise a
  software reproduction. The document does not claim these are pixel-identical.

## Deliberately not ported

The remaining 34 CSS cards in `lyric-effects-studio.html` are not in this build. They are mostly
small DOM-effect variations (for example VHS tracking, matrix stream, holo flare, thermal heat,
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
