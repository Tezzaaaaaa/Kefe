# Third-party notices and font licence index

The root `LICENSE` applies to KEFE-authored code and documentation only. It does not relicense fonts, third-party software, artwork, logos, trademarks, or other bundled assets.

## Bundled third-party fonts

The applicable licence text is stored beside each bundled font file under `apps/web/fonts/`.

| Font family | Bundled font directory | Licence file | Licence |
|---|---|---|---|
| Open Sans | `open-sans/` | `OFL.txt` | SIL Open Font License 1.1 |
| Archivo Narrow | `archivo-narrow/` | `OFL.txt` | SIL Open Font License 1.1 |
| Homemade Apple | `homemade-apple/` | `LICENSE.txt` | Apache License 2.0 |
| Courier Prime | `courier-prime/` | `OFL.txt` | SIL Open Font License 1.1 |
| Inter Tight | `inter-tight/` | `OFL.txt` | SIL Open Font License 1.1 |
| Momo Trust Display | `momo-trust-display/` | `OFL.txt` | SIL Open Font License 1.1 |
| Anton | `anton/` | `OFL.txt` | SIL Open Font License 1.1 |
| VT323 | `vt323/` | `OFL.txt` | SIL Open Font License 1.1 |
| Bricolage Grotesque | `bricolage-grotesque/` | `OFL.txt` | SIL Open Font License 1.1 |
| Baloo 2 | `baloo2/` | `OFL.txt` | SIL Open Font License 1.1 |
| Bangers | `bangers/` | `OFL.txt` | SIL Open Font License 1.1 |
| Urbanist | `urbanist/` | `OFL.txt` | SIL Open Font License 1.1 |
| Boogaloo | `boogaloo/` | `OFL.txt` | SIL Open Font License 1.1 |
| Monoton | `monoton/` | `OFL.txt` | SIL Open Font License 1.1 |
| Big Shoulders Stencil Display | `big-shoulders-stencil/` | `OFL.txt` | SIL Open Font License 1.1 |
| Frijole | `frijole/` | `OFL.txt` | SIL Open Font License 1.1 |
| UnifrakturMaguntia | `unifrakturmaguntia/` | `OFL.txt` | SIL Open Font License 1.1 |
| Special Elite | `special-elite/` | `LICENSE.txt` | Apache License 2.0 |

The OFL and Apache licence files were copied from the corresponding family directories in the official Google Fonts repository. Each licence file retains its upstream copyright and licence text.

Official source index: https://github.com/google/fonts

UnifrakturMaguntia ships unmodified under its upstream filename (`UnifrakturMaguntia-Book.ttf`). The KEFE stylesheet labels its `@font-face` family "Kefe Blackletter" purely as a CSS handle; this does not rename or modify the font, and the upstream Reserved Font Name notice in `unifrakturmaguntia/OFL.txt` is retained unchanged.

## Font provenance hold

Six previously bundled merged fonts (AuraSerif, BlockParty, Kefe Tracklist Cursive, VogueNoir, BubblegumDisplay, and Boulder) have been removed from the application and release bundle because their source-font identities and licence conditions could not be verified. The app now uses licensed bundled fonts or system fallbacks in those roles. Do not reintroduce these font files until the source licences, copyright notices, and any Reserved Font Names have been verified and recorded.

## Runtime third-party software

The production editor bundles React, React DOM and Radix UI for its migrated components. It does not bundle an animation runtime or WebGL library. Some optional features use network services:

- **Transformers.js 2.17.2** (`@xenova/transformers`, Apache-2.0), loaded from a versioned jsDelivr URL only when you press **Auto-sync** in the lyric timing editor. The speech-recognition model (`Xenova/whisper-*`) and optional Charsiu ONNX model are downloaded from Hugging Face on first use. Audio decoding and inference run locally in the browser; the audio is not uploaded. Model files retain the licence published on their Hugging Face model cards. **Model snapshots are not yet pinned to immutable repository commits**; verify and pin those revisions before claiming reproducible model assets in a public release.
- The **iTunes Search API**, **LRCLIB**, and optional **AudD** proxy are network services, not bundled software; see the privacy notice for what each request sends.

Build tooling and other workspace dependencies retain their own licences; see the package manifests and `pnpm-lock.yaml`.

## System font fallback

SF Pro Display, Georgia, and Trebuchet MS are referenced as system font fallbacks; KEFE does not bundle those font files here. This notice does not grant rights to Apple's font software or trademarks.


## shadcn/ui components

`apps/web/components/ui/` contains components adapted from the shadcn/ui New York registry
(https://github.com/shadcn-ui/ui), using Radix UI React primitives where applicable. React,
React DOM and Radix UI are bundled in the editor. Their dependency licences are
available in the installed packages.

MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Bundled third-party software

| Package | Location | Licence | Purpose |
|---|---|---|---|
| Mediabunny 1.66.5 (Vanilagy) | npm dependencies, bundled into the editor | MPL-2.0 | Encodes and muxes MP4/WebM video and audio tracks; verifies completed exports |
| @mediabunny/aac-encoder 1.66.5 (Vanilagy) | npm dependency, bundled into the editor | MPL-2.0; bundled FFmpeg AAC encoder under LGPL-2.1-or-later | AAC-LC encoding fallback for browsers without native AAC encoding |
| mp4-muxer 5.2.2 (Vanilagy) | `apps/web/app/vendor/mp4-muxer/` | MIT (`LICENSE` beside the file) | Retained vendor copy; no longer used by the active export pipeline |
| webm-muxer 5.1.4 (Vanilagy) | `apps/web/app/vendor/webm-muxer/` | MIT (`LICENSE` beside the file) | Retained vendor copy; no longer used by the active export pipeline |
| gifuct-js 2.1.2 (Matt Way) | `apps/web/app/vendor/gifuct/` | MIT (`LICENSE.txt` beside the file) | Parses and decompresses the CHROMA reference GIF locally |
| Hazeglow 0.6.1 (Jakub Šalmík) | `apps/web/app/vendor/hazeglow/` | MIT (`LICENSE` beside the file) | WebGL2 gradient renderer behind the Haze Glow visualiser; configuration authored at hazeglow.dev/generator |
| js-binary-schema-parser 2.0.3 (Matt Way) | Bundled in `apps/web/app/vendor/gifuct/gifuct.min.js` | MIT (`js-binary-schema-parser-LICENSE.txt` beside the file) | Binary GIF parsing dependency |

## User-supplied visualiser reference media

The lossless animation atlases and posters in `apps/web/app/visualiser/references/`
were derived from two user-supplied GIFs. The CHROMA animation and thumbnail in
`apps/web/app/chroma/` were derived from another user-supplied GIF. Their original
authorship and media licences were not provided; the repository software licence
does not establish rights to these animations. Embedded marks are retained. See
[media provenance and source hashes](docs/REFERENCE-VISUALISERS.md) for the
reference-motion assets and confirm redistribution permission before public distribution.

The four base JPEGs in `apps/web/app/visualiser/bases/` (Fluted Glow, Grain Bands,
Sphere Grid and Serpentine) were supplied by the user as still images and ship
unmodified; the audio-reactive treatments are applied at runtime. Their original
authorship and licences were not provided either; confirm redistribution permission
before public distribution.


Mediabunny and its AAC encoder extension are used unmodified under MPL-2.0. The AAC extension includes a single-threaded WebAssembly build of FFmpeg's AAC-LC encoder under LGPL-2.1-or-later; the upstream package includes the applicable FFmpeg licence files and build provenance. Source: https://github.com/Vanilagy/mediabunny and https://mediabunny.dev/guide/extensions/aac-encoder.
