# KEFE

**A browser-based lyric-video studio and audio-reactive visualiser.**

KEFE turns a song and its lyrics into a composed video. Bring your own audio, find or edit the lyrics, refine their timing, choose a typographic lyric treatment, build an animated visual backdrop, and export the finished composition from the browser.

The project includes a public design-led landing page, a six-step editor, a standalone CHROMA visualiser, and an iOS Lock Screen / Live Activity companion.

<p align="center">
  <a href="https://tezzaaaaaa.github.io/Kefe/"><strong>Visit KEFE</strong></a>
  ·
  <a href="https://tezzaaaaaa.github.io/Kefe/apps/web/editor.html"><strong>Open the editor</strong></a>
  ·
  <a href="https://github.com/Tezzaaaaaa/Kefe"><strong>View the source</strong></a>
</p>

---

## At a glance

| | |
| --- | --- |
| **Product** | Lyric-video editor and music visualiser |
| **Experience** | Browser-based; core editor needs no account or backend (optional local-only profile) |
| **Deployment** | GitHub Pages |
| **Rendering** | Canvas 2D, WebGL / WebGL2 and browser media APIs |
| **Editor UI** | Native browser controls progressively enhanced with React, Radix UI and shadcn/ui components |
| **Export** | Browser-side audio/video rendering and muxing; actual formats depend on browser codec support |
| **Repository licence** | MIT for KEFE-authored code and documentation; see [third-party notices](THIRD_PARTY_NOTICES.md) for assets and dependencies |

## Product areas

### 1. Landing page and examples

The public landing page at [tezzaaaaaa.github.io/Kefe](https://tezzaaaaaa.github.io/Kefe/) introduces the studio and links directly into the editor. It includes:

- A WebGL liquid-chrome hero treatment, with a static fallback when WebGL is unavailable.
- A live lyric-treatment deck that uses KEFE's own Apple and Dots renderers.
- A visualiser showcase built around reference animations and poster fallbacks.
- Product walkthrough sections for lyric composition, visualisers, use cases and export.
- Motion controls and reduced-motion handling.

The landing page is a product introduction and preview, not the editor itself. Open [the editor](https://tezzaaaaaa.github.io/Kefe/apps/web/editor.html) to work with your own media.

### 2. Six-step editor

The editor is organised as one guided workflow:

1. **Media** — add an audio or video source, inspect available track details and artwork, and manage the composition's source media.
2. **Lyrics** — find, import or edit lyrics; review the text and prepare it for timing.
3. **Effects** — choose a lyric treatment and configure its typography, animation and appearance.
4. **Background** — select and configure the visual background or background effects.
5. **Visualiser** — add an audio-reactive visualiser and adjust its response and presentation.
6. **Export** — configure the output, review the composition and render the video.

The desktop and mobile layouts share the same six-step flow. The mobile editor uses a compact step/navigation treatment and a preview-oriented layout. A floating toolbar provides quick access to common composition controls.

### 3. Lyric treatments

The effect roster is defined in `apps/web/app/effects/manifest.js`. The six registered treatments are:

| Effect | Treatment |
| --- | --- |
| **Apple** | Apple Music-inspired focused-line typography and transitions. |
| **Dots** | Lyrics formed from an animated matrix of dots and geometric light. |
| **Chains** | High-impact neon lyric punches with chain and barbed-wire visual texture. |
| **Match Cut** | Editorial newspaper-inspired typography, with a highlighted sung word and page-style composition. |
| **Film Grain** | Vintage projected intertitles with flicker, dust, scratches, light leaks and film movement. |
| **Clean Minimal** | Restrained title-card typography, fine rules, tracked details and a controlled accent. |

Effect-specific settings vary. Shared style and typography controls are available where supported; the selected renderer determines which additional controls are relevant.

The landing-page lyric examples are illustrative treatments. The editor's registered effect manifest is the source of truth for the available effect picker.

### 4. Lyrics, track information and timing

KEFE combines local file metadata, online catalogue/lyric lookup and manual editing:

- Reads embedded title, artist, album, year and artwork metadata from supported audio containers and tags, including ID3, MP4/M4A, FLAC, Ogg/Opus, WAV and AIFF variants handled by the metadata reader.
- Uses the iTunes Search API for track and artwork lookup.
- Searches LRCLIB for synced and plain lyrics, ranking likely matches against title, artist, album and duration.
- Supports lyric editing and timed-lyric workflows, including line and word timing adjustments.
- Imports and exports common timed lyric formats including LRC; the lyric studio also provides SRT and timed JSON downloads.
- Offers Auto-sync using browser-side speech recognition models, followed by lyric-to-recognition alignment.
- Includes an optional English phonetic forced-alignment path; this downloads a larger model on first use and has higher memory requirements.

Automatic matches and generated timings are suggestions, not guaranteed results. Check the selected recording and review the lyric timing before exporting.

**Auto-sync and privacy:** speech models and their supporting runtime are downloaded on demand. The current implementation decodes audio and runs recognition in the browser; the audio is not uploaded for this local inference workflow. Optional audio-recognition integrations are a separate, disabled-by-default configuration and may send audio to an external service if deliberately configured. See [Architecture](docs/ARCHITECTURE.md) and the [privacy notice](https://tezzaaaaaa.github.io/Kefe/apps/web/legal/privacy.html).

### 5. Backgrounds and visualisers

The editor separates background treatment from the audio-reactive visualiser layer. The visualiser code is organised under `apps/web/app/visualiser/`; shared audio analysis and rendering/export integration are handled by common modules.

Current source modules include:

- **Lattice Drive** — a WebGL2 three-dimensional lattice/particle field with configurable palette, geometry, motion, streaks and audio response.
- **Reference Motion** — playback of prepared visual reference sequences with poster assets and runtime motion controls.
- **Haze Glow** — a grainy gradient/pill treatment based on the Hazeglow renderer.
- **Base Motion** — shared motion handling for the supplied visual treatments.
- **Shader visualisers** — registered shader scenes including Emerald Silk, Filament and Prismatic Halo.
- **Background and audio overlay** — shared background rendering and Web Audio analysis used by preview and export.

The repository also contains reference visual sequences and supplied base imagery. Their source and redistribution status are documented in [Reference Visualisers](docs/REFERENCE-VISUALISERS.md) and [Third-party Notices](THIRD_PARTY_NOTICES.md). Do not assume that the MIT licence for KEFE code also licenses those media assets.

### 6. Preview and export

The editor composes lyrics, background media/effects, visualiser output and audio into a single composition. The export pipeline is designed around deterministic, timestamped offline rendering rather than capturing an opportunistic live preview.

The active export implementation uses browser media capabilities, WebCodecs where available, OfflineAudioContext for audio decoding/rendering, and Mediabunny for media encoding/muxing. The code includes codec selection, device-aware sizing/bitrate planning, progress reporting and cancellation handling.

Export availability and output formats depend on the browser, operating system, codec support, memory and device performance. A format shown by the interface is not a guarantee that every browser/device can encode it. Test the resulting file before publication; physical iPhone/iPad validation remains important for Safari-specific behaviour.

### 7. CHROMA — standalone visualiser

The repository includes a separate CHROMA / Spectrum Bloom visualiser at [apps/web/index.html](https://tezzaaaaaa.github.io/Kefe/apps/web/index.html). It is a real-time audio-reactive ribbon visualiser, distinct from the KEFE lyric-video editor.

Its standalone source is under `apps/web/app/chroma/`; the generated single-file version is `chroma-visualiser.html`. The standalone build embeds its required reference animation and application assets so it can be opened independently in a modern browser. Rebuild it after source changes with:

```bash
pnpm --filter @kefe/web build:chroma
```

### 8. iOS Lock Screen companion

The native SwiftUI companion in `apps/ios/` wraps the hosted editor in a WKWebView and bridges playback metadata and timed lyrics to iOS:

- Now Playing metadata and artwork.
- Native transport commands and playback position.
- ActivityKit Live Activity / Lock Screen presentation of the current and next lyric.
- A native timed-line scheduler that does not rely on WebView animation frames continuing while the phone is locked.

This is a companion integration, not a separate native lyric-video renderer. Live Activity updates are subject to iOS scheduling and throttling. The project is generated with XcodeGen and requires Xcode for simulator/device builds; test background playback and Live Activity behaviour on a physical iPhone before distribution. See [the iOS companion guide](apps/ios/README.md).

---

## How KEFE is built

KEFE is a pnpm monorepo. The main editor is a static browser application built with Vite. It deliberately retains a classic-script editor core and progressively enhances selected controls and views with React/Radix/shadcn components; it is not a fully React-rewritten application.

| Area | Location | Responsibility |
| --- | --- | --- |
| Public landing page | `index.html` | Product introduction, live previews and navigation |
| Browser editor | `apps/web/editor.source.html`, `apps/web/app/` | Editor shell, media, lyrics, effects, visualisers and export |
| UI components | `apps/web/components/ui/`, `apps/web/beui-src/` | shadcn/Radix components and bridges to existing editor controls |
| Settings | `apps/web/app/settings/`, `apps/web/app/settings.beui.js` | Settings panel and persisted editor preferences |
| Standalone CHROMA | `apps/web/app/chroma/`, `chroma-visualiser.html` | Ribbon visualiser and single-file build |
| iOS companion | `apps/ios/` | WKWebView bridge, Now Playing and Live Activity |
| Optional API | `apps/api/` | Express health endpoint and API foundation |
| Shared packages | `packages/` | OpenAPI spec, generated Zod schemas/client and Drizzle schema |
| Documentation | `docs/` | Architecture, visualiser references, migration and review notes |
| Automation | `.github/workflows/` | Checks, GitHub Pages publishing, release packaging and iOS CI |

### Important architecture notes

- `apps/web/editor.source.html` is the editable editor entry point. The published `apps/web/editor.html` and hashed `apps/web/assets/` are generated by CI; do not hand-edit generated output.
- The root `index.html` is the public landing page. `apps/web/index.html` is the separate CHROMA page. These are different entry points.
- The effect registry in `apps/web/app/effects/manifest.js` is the authoritative list of lyric effects. Renderers are loaded in a defined order by the editor source page.
- Classic editor scripts expose shared `window.kefe*` APIs. UI modules in `apps/web/beui-src/` progressively enhance existing controls; the native/editor state remains the source of truth for bridged controls.
- The editor can run without the optional Express API or PostgreSQL. The current API exposes a health endpoint; it does not provide account, billing, media-upload or recognition services.
- Generated files, asset provenance and external-service boundaries are described in the architecture and legal documentation. Read those documents before changing build or release behaviour.

For the detailed script load order, state flow, development rules and CI behaviour, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run locally

### Requirements

- Node.js **22.22.3** (the repository pins the version in `.node-version`; supported range is Node 22.12 through 22.x).
- pnpm **10.28.2** (pinned in the root `package.json`).
- Git.

Use Corepack to activate the pinned package manager:

```bash
corepack enable pnpm
pnpm --version
node --version
```

### Install and start the editor

```bash
git clone https://github.com/Tezzaaaaaa/Kefe.git
cd Kefe
pnpm install --frozen-lockfile
pnpm --filter @kefe/web dev
```

Open the Vite URL printed in the terminal, normally [http://localhost:5173](http://localhost:5173). The development server routes the editor source and enables hot reload for the enhancement modules. The core editor is static; no API server or database is required for normal editing.

### Run checks

From the repository root:

```bash
pnpm typecheck
pnpm test
pnpm check
```

- `pnpm typecheck` — TypeScript workspace and app checks.
- `pnpm test` — source-level syntax, smoke, unit and jsdom regression checks, plus the API package test.
- `pnpm check` — typecheck, tests, production web build and built-asset checks.

Browser regression tests use Playwright:

```bash
pnpm --filter @kefe/web test:browser:install
pnpm test:browser
```

The browser suite covers Chromium and WebKit in CI. Browser installation requires Playwright browser downloads and, on Linux, the relevant system libraries. WebKit in CI is not a substitute for testing on physical iOS Safari.

### Optional API

The Express API is separate from the static editor. It currently exposes a health route and is not required to run the editor.

```bash
cp apps/api/.env.example apps/api/.env
pnpm --filter @workspace/api-server dev
```

The API requires `PORT`; its health endpoint is `GET /api/healthz`. Database tooling is present in the workspace, but the current editor does not require PostgreSQL. See [Architecture](docs/ARCHITECTURE.md) before configuring optional services.

---

## Repository guide

```text
Kefe/
├── index.html                  # Public landing page
├── apps/
│   ├── web/
│   │   ├── editor.source.html  # Editable editor entry point
│   │   ├── editor.html         # Generated production editor
│   │   ├── app/
│   │   │   ├── effects/        # Lyric effect manifest and renderers
│   │   │   ├── lyrics/         # Metadata, lyric search, timing and auto-sync
│   │   │   ├── visualiser/     # Audio-reactive scenes and backgrounds
│   │   │   ├── export/         # Offline export engines
│   │   │   ├── landing/        # Landing-page interactions
│   │   │   ├── settings/       # Settings panel
│   │   │   ├── ui/             # Editor layout, toolbar and shared UI
│   │   │   └── chroma/         # CHROMA standalone visualiser
│   │   ├── beui-src/           # React/Radix/shadcn enhancement bridges
│   │   ├── components/ui/      # shadcn-style UI components
│   │   ├── fonts/              # Bundled fonts and adjacent licences
│   │   └── scripts/            # Build, smoke and browser regression scripts
│   ├── api/                    # Optional Express API
│   └── ios/                    # SwiftUI / ActivityKit companion
├── packages/
│   ├── api-spec/               # OpenAPI definition and generator config
│   ├── api-zod/                # Generated Zod schemas
│   ├── api-client-react/       # Generated React API client
│   └── db/                     # Drizzle schema/config
├── docs/                       # Architecture, legal, visualiser and migration docs
├── .github/workflows/          # CI, Pages publishing and release workflows
├── LICENSE
└── THIRD_PARTY_NOTICES.md
```

## Deployment and releases

- The public landing page is served from the repository root through GitHub Pages.
- The editor is built with Vite and published to the Pages source by the verified publish workflow.
- The publish workflow verifies the source revision before committing generated editor HTML, bundles, legal pages and assets. Generated output should not be edited manually.
- The release workflow is manually triggered from `main`, verifies the source revision, packages the browser application as ZIP and tar.gz archives, and creates a **draft prerelease** for review.
- The iOS workflow builds the XcodeGen project for the iOS Simulator and runs artwork-state tests when companion or bridge files change.

See the [GitHub Actions workflows](.github/workflows) and [Architecture](docs/ARCHITECTURE.md) for the exact automation contract.

## Privacy, services and licensing

### External services and local data

The core editor is designed to keep the editing workflow in the browser. Some optional capabilities use external services:

| Capability | Service / execution | Important note |
| --- | --- | --- |
| Track and artwork lookup | iTunes Search API | Search terms are sent to the catalogue service. |
| Lyric lookup | LRCLIB | Track metadata is used to find likely lyric matches. |
| Speech recognition / auto-sync | Transformers.js and downloaded Whisper models | Model downloads require network access; audio inference runs locally in the browser. |
| Optional audio recognition | User-configured AudD-compatible proxy | Disabled unless configured; audio is sent to the configured external endpoint when used. |
| Optional API | KEFE Express health API | Not required for the static editor. |

Project settings, lyrics/timing and uploaded media are persisted locally by the editor using browser storage. Clearing browser data or using the editor's reset controls can remove locally saved project state. Review the [privacy notice](https://tezzaaaaaa.github.io/Kefe/apps/web/legal/privacy.html) for the current data-handling description.

### Licensing

The root [MIT License](LICENSE) covers KEFE-authored code and documentation. It does not automatically cover third-party dependencies, fonts, reference animations, supplied imagery, trademarks or other assets.

- Bundled font families have individual licence files under `apps/web/fonts/`.
- Runtime dependencies and their licences are inventoried in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Some visualiser reference media and base imagery were supplied without source licence information. Confirm redistribution rights before repackaging or redistributing those assets.
- A draft prerelease is intentionally used so licensing and asset-provenance checks can be completed before public release.

Read [Third-party Notices](THIRD_PARTY_NOTICES.md) and [Legal Review](docs/LEGAL-REVIEW.md) before making a distribution or licensing claim.

## Documentation

- [Architecture and development guide](docs/ARCHITECTURE.md)
- [Reference visualiser assets and provenance](docs/REFERENCE-VISUALISERS.md)
- [shadcn migration status](docs/SHADCN-MIGRATION.md)
- [Review fixes and verification notes](docs/REVIEW_FIXES.md)
- [Legal review](docs/LEGAL-REVIEW.md)
- [Third-party notices and font licence index](THIRD_PARTY_NOTICES.md)
- [iOS Lock Screen companion](apps/ios/README.md)

---

**KEFE is a creative lyric-video studio and music visualiser — not a music chart application.**
