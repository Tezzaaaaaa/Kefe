# KEFE — Lyric Visualiser

KEFE is a browser-based music visualiser and lyric-video editor for creating lyric videos and audio-reactive visualisations from your own audio or video. It combines a playback preview, timed lyric treatments, song artwork and metadata, visualiser scenes, and video export in one editor.

## Open KEFE

**[KEFE Home](https://tezzaaaaaa.github.io/Kefe/)** · **[Open CHROMA](https://tezzaaaaaa.github.io/Kefe/apps/web/index.html)** · **[Open Editor](https://tezzaaaaaa.github.io/Kefe/apps/web/editor.html)**

## CHROMA — audio-reactive sculpture

The web app's index opens **CHROMA**, a focused real-time visualiser built around the supplied 800 × 600 ribbon animation. A local GIF sequencer composites every one of its 88 frames, while WebGL re-samples that artwork so sound can move it:

- **Bass** advances and inflates the lace bloom.
- **Mids** twist the ribbon.
- **Treble** adds edge shimmer and glow.

The reference loop keeps its authored 3 cs cadence (2.64 s). A Canvas 2D compatibility renderer takes over when WebGL cannot initialise.

The transport is deliberately small: a built-in 112 BPM soundscape, a local audio file (MP3, WAV, M4A, AAC, FLAC, OGG, Opus, AIFF) with seeking, and microphone input. There is no recording or snapshot capture. Files and microphone audio stay on the device; microphone audio is never routed to the speakers and nothing is uploaded.

Visual controls live in shadcn/ui primitives: audio reactivity, bloom amount, colourway (Spectrum, Acid, Heat, Glacier), ribbon detail, edge glow and auto-rotate. Drag rotates the plate, scroll zooms it. Shortcuts are **Space** (play/pause), **H** (focus), **F** (fullscreen) and **R** (reset view).

### Standalone CHROMA download

`chroma-visualiser.html` is a complete, self-contained version of the visualiser. Download or copy that one file and open it in a modern browser; the reference GIF, the font, styles, decoder and application code are embedded, so no installation, server, internet connection or adjacent assets are required. Audio upload, the generative demo and the visual controls all work offline. Microphone access remains subject to browser permissions.

After changing the CHROMA source, regenerate the standalone document with:

```bash
pnpm --filter @kefe/web build:chroma
```

The generated document is rebuilt and audited by the test suite, so a stale download cannot ship:
`chroma-visualiser.html` is checked for zero external references and a byte-identical embedded reference GIF.

- **Repository:** [Tezzaaaaaa/Kefe](https://github.com/Tezzaaaaaa/Kefe)
- **Deployment:** GitHub Pages
- **Active branch:** `main`

## Current state

The editor foundation, lyric-effect system, canvas-based lyric/title-card composition and visualiser engines are implemented. KEFE remains under active development: connected workflows still need verification and refinement, particularly song identification, automatic artwork and lyrics retrieval, lyric timing and rendering, effect controls, visualiser settings, responsive behaviour and export.

The preview combines the lyric/title-card canvas with a dedicated visualiser canvas. The title card is designed to show the selected track's title, artist, album/year details and artwork, remain visible as the lyrics begin, and then move to a compact position above the lyrics. Behaviour can depend on the selected track, browser and available media services.

## Features

### Media and track details

- Load an audio or video file as the source media.
- Supported formats include MP3, M4A, WAV, AAC, FLAC, OGG, Opus, AIFF, CAF, MP4, MOV, M4V, WebM and AVI, subject to browser support.
- Add an optional background video.
- Search for tracks and albums, review the results and select the correct recording.
- Review or edit the track title, artist, album and year.
- Use available track metadata and album artwork when supplied by search results or external services.

### Lyrics and timing

- Load and edit timed lyrics.
- Adjust lyric timing with a global offset.
- Use the lyric timing editor to adjust line and word start times, create pickups and held words, split or merge lines, insert or delete content, undo edits and follow playback.
- Import enhanced LRC files with word-level timing tags.
- Download lyrics as LRC, SRT or timed JSON.
- Choose a lyric display mode: Line, Word or Chunk.
- Apply capitalisation options and independent style settings to each lyric effect.

### Lyric effects

The landing page also includes a curated **Lyric Effect Examples** gallery. Its latest addition is **Solange · Losing You**, an ambient Apple-style reference with album artwork and track metadata, a sharply focused lyric line, colourful blue/violet/amber lighting and softly blurred surrounding lyrics. The example artwork is an original SVG interpretation of the supplied visual reference, not the original album cover.

![Solange · Losing You — ambient lyric example](apps/web/app/effects/examples/solange-losing-you-reference.svg)

The editor includes six core lyric effects: **Apple**, **Dots**, **Chains**, **Match Cut**, **Film Grain**, and **Clean Minimal**. Chains recreates the gritty neon lyric-video treatment with oversized italic display type, word-by-word punch animations, procedural chain and barbed-wire artwork, grain, embers, and controls for colour, glow, motion, casing, reveal style, backdrop and a Smart Zoom phrase punch (camera-style push-in with a two-frame shake and an optional entry flash; turn it off for a static camera).

Match Cut recreates the cinematic editorial newspaper look as a photographed page: an extreme close-up of a tilted aged broadsheet full-bleed in frame (blackletter nameplate with a signal-red word, reversed-out navigation band, edition row, a pasted press photograph with caption slip and faux copy columns), with legible depth-of-field falloff at the fringes. The lyric line is set twice, as on a real page — a static heavy grotesque front-page headline (misregistered like a letterpress plate) and a light Didone serif running sentence across the middle. The page itself does not move; the only animation is the editor’s mark: a yellow highlighter sweeps word by word across the sung phrase and a hand-drawn navy marker ellipse scribbles itself around it, with the focal plane riding the marked word. Controls cover paper tint, marker colour, circle pen colour, match-cut punch, print grain, focus depth, reveal style, casing and backdrop (transparent mode draws only the words and mark).

Film Grain recreates the vintage projected-intertitle look: warm emulsion, 24 fps flicker, dust, scratches, gate weave, seam-splice flashes at line cuts, time-migrating light leaks, and words that burn in as they are sung — in a title-card layout or a lower-third subtitle layout. A shared **Film grain overlay** switch in the Lyric Effects panel layers the same animated treatment (including its own light leaks) over any visualiser/lyric combination, and exports receive it too.

Clean Minimal sets lyric lines as contemporary gallery-title cards: hairline Anton caps with wide tracking, a small accent motif that draws itself on per line (ring, bar or three dots, rotated by line index), tracked microcap kicker and footer colophon, and a drawn-on hairline rule. Words clip-wipe in from the left over an accent leading edge as they are sung (easeOutExpo), with pending words rendered as hairline outlines. Controls cover backdrop (light gallery / dark smoke / transparent), accent, ink, casing, tracking and reveal style.

Effects provide different animation and typography treatments. Available controls depend on the selected effect. Use the shared style controls for colours, text size, placement, outline and glow, with font overrides where available.

### Navigation

- One KEFE header bar holds the brand, a single Editor entry and the Settings, day/night and search actions; the repository link lives inside Settings.
- The editor uses one six-step flow on desktop and phones: Media, Lyrics, Lyric Effects, Background, Visualiser and Export. Desktop shows labelled step cards; phones use a compact progress rail with Back/Next navigation and a preview-size toggle. The header remains focused on editor-wide actions.

### Preview and visualiser

- Preview playback, scrub through the timeline and view the composition fullscreen.
- Switch the composition aspect ratio between 16:9, 9:16 and 1:1.
- Choose **Lattice Drive**, **Prismatic Orb** or **Chrome Tiles** in the Visualiser step. Lattice Drive flies through a 3D crystal lattice. The reference-motion modes preserve their supplied GIF frames and add adjustable audio response; see [reference visualisers](docs/REFERENCE-VISUALISERS.md). All use KEFE's shared audio analysis and export compositor.
- **Haze Glow** renders the grainy dusk pill gradient from the [Hazeglow generator](https://hazeglow.dev/generator): the pill swells and quickens on bass, its edge softens on mids and its grain lifts on highs, with audio response, drift speed, grain and softness controls plus a reset to the original generator link.
- **Fluted Glow**, **Grain Bands**, **Sphere Grid** and **Serpentine** are built on the four base images supplied with this request: reeded-glass refraction widens on bass, the grainy bands breathe and lift with live grain, the sphere grid swells in travelling waves, and the serpentine ribbons sway and ripple with the track — each with audio response, playback speed and framing controls.
- Use the available presets and controls for each visualiser.
- Visualiser output responds to source audio where supported and is included in video exports.

### Mobile editing sidebar

- On phones and small tablets the editor sections open in a sliding sidebar instead of a long stacked page.
- A bottom section dock switches between Media, Lyric Sync, Lyric Effects, Background, Visualisers and Export in one tap.
- An icon rail, grouped control tabs and collapsible control groups keep the active panel short, and the live native controls move with it.
- An expanding Tools menu holds the editor-wide actions (day/night mode, search, fullscreen preview and reset).
- The editor is built on shadcn/ui components integrated with existing editor state: sliders, checkboxes, selects, switches, buttons (including dynamic timing-row, suggestion, auto-sync, quick-reel, background-carousel and step-flow actions), icon tooltips, workspace tabs, the visualiser gallery, badges, cards, the suggestion progress loader, the toolbar popover shells and the settings and export-progress dialogs. The classic scripts keep owning state and events; shadcn/Radix bridges hydrate the native controls in place. The Find Your Song carousel and the standalone lyric demo preview remain the custom exceptions; see [migration status](docs/SHADCN-MIGRATION.md).

### Video formats and export

- Choose 720p, 1080p, 1440p (2K) or 2160p (4K) output, subject to browser and device limits.
- Export as WebM or MP4 (H.264/AAC where supported).
- Review the composition with the pre-export checklist and phone-size preview.

Export formats and encoding options depend on browser APIs, codec support, device performance and available resources. Test the rendered file before relying on it for publication.

## Quick start

1. Open [KEFE Home](https://tezzaaaaaa.github.io/Kefe/) and select **Start creating**, or go directly to the [KEFE Editor](https://tezzaaaaaa.github.io/Kefe/apps/web/editor.html). Media, lyrics, effects, visualisers, settings and export are all part of the same KEFE site.
2. In **Media**, load an audio or video file.
3. Use **Find your song** to search for and select the correct track, then check the metadata and artwork.
4. Load or review the lyrics and correct their timing where needed.
5. Choose a lyric effect and customise its typography and style.
6. Select a visualiser scene, adjust its parameters and set the aspect ratio.
7. Preview the composition, open **Export**, review the settings and render the video.

Track matches, artwork and synchronised lyrics depend on the selected track and the availability of external services or data. Automatic retrieval should be checked rather than assumed to have succeeded.

## Project structure

```text
apps/web/       Unified static editor/workspace (deployed via GitHub Pages)
apps/api/       Express API
packages/       Shared API spec, schemas, client and database packages
docs/           Architecture notes and design references
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the editor's file layout, key files and development commands.

## Local development and checks

Use Node **22.22.3** and pnpm **10.28.2** (pinned in the repository):

```bash
git clone https://github.com/Tezzaaaaaa/Kefe.git
cd Kefe
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm --filter @kefe/web dev   # open the Vite URL, normally http://localhost:5173/
pnpm check                  # typecheck, source tests, production build and asset checks
pnpm --filter @kefe/web test:browser:install
pnpm test:browser           # Chromium component/export checks and real WebKit regressions
```

The static editor needs no backend or database. Development serves editable source,
not committed bundles, and disables service-worker registration. See the architecture
notes for optional API setup (`PORT` is required), browser-test prerequisites, autosave
migration and recognition-proxy configuration. Never put provider tokens in the web build.

See [review fixes and verification](docs/REVIEW_FIXES.md) for the hardening changes
and the remaining platform-validation requirements.

## Licensing

KEFE-authored code and documentation are licensed under the [MIT License](LICENSE). This does **not** automatically cover third-party libraries, bundled fonts, artwork, trademarks or other assets. Review [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the current inventory and outstanding checks before redistribution.

## Releases and downloadable packages

The repository includes a GitHub Actions workflow that assembles the browser-based editor into **ZIP** and **tar.gz** packages and creates a **draft prerelease** for review. The draft is intentional: verify bundled-font ownership and third-party license notices in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) before publishing it publicly.

To prepare a draft, open **Actions → Package KEFE release → Run workflow** and enter a version such as `v0.1.0-beta.1`. The workflow attaches both archives to the draft release. KEFE is currently distributed as a static browser application, not as a public npm package; the workspace package manifests remain private.

## Development status

The next priority is verifying and refining the connected systems end to end: media identification, lyrics and artwork retrieval, consistent lyric/title-card layout across aspect ratios, effect controls, visualiser presets and parameters, mobile layout, and reliable export.

KEFE is a creative music visualiser and lyric-video editor, not a music chart application.
