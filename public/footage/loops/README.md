# Bundled motion loops

Ten original background loops rendered by Kefe Studio. They are the only
bundled video files in the app: no stock footage is downloaded or shipped.

| Loop | Slug | Mood |
| --- | --- | --- |
| Aurora veil | `aurora-veil` | teal and violet curtains over a starfield |
| Ocean caustics | `ocean-caustics` | sunlight refracting through deep water |
| Silk dunes | `silk-dunes` | dusk-coloured folds of silk |
| Nebula drift | `nebula-drift` | magenta and teal clouds in a starfield |
| Liquid chrome | `liquid-chrome` | polished silver waves |
| Golden haze | `golden-haze` | warm backlit bokeh |
| Polar night | `polar-night` | aurora ribbons over mountains and snow |
| Ember glow | `ember-glow` | embers rising through smoke |
| Prism mesh | `prism-mesh` | cyan, magenta and amber light fields |
| Moonlit ripple | `moonlit-ripple` | moonlight on slow water |

## Files

Each loop ships three files:

- `<slug>-4k.webm` — 3840×2160, 24 fps, 6 s, VP9, silent. The full-resolution master.
- `<slug>-preview.webm` — 960×540 VP9 encode used by the library cards.
- `<slug>-poster.jpg` — 1280×720 first frame, used as the `poster` and as the
  reduced-motion still.

## Seamless by construction

Every clip is generated from a pure function of a normalised phase in `[0, 1)`
(see `scripts/loops/generate.mjs`). Motion is driven by `sin`/`cos` of that
phase and wrapped particle positions, so the last rendered frame flows into the
first with no cut point. The posters are rendered at phase 0, the same frame the
loop returns to.

## Rebuilding

The clips are committed, so a normal install does not need any extra tooling.
To regenerate them:

```sh
npm install --no-save @napi-rs/canvas @ffmpeg-installer/ffmpeg
node scripts/loops/generate.mjs              # all ten
node scripts/loops/generate.mjs silk-dunes   # one
```

`LOOP_CRF` overrides the VP9 quality (default 33; higher is smaller and softer).
Rebuilding takes roughly 30–40 seconds per loop.

## Licence

Original work generated for Kefe Studio. No third-party footage, music or fonts
are embedded, and the files may be used freely inside Kefe Studio projects.
