# Kefe Studio

Kefe is a local-first, browser-based lyric-video studio built with React, TypeScript and Canvas. Create timed lyric compositions, shape their typography and visual treatment, layer backgrounds and audio-reactive visualisers, then export a recorded video or a still poster.

The application is designed to run in the browser without an application backend. Projects and imported media stay in the current browser profile; the only optional network feature is synced-lyric lookup through LRCLIB.

## What Kefe does

- **Projects:** create, search, rename, duplicate, delete, back up and restore compositions.
- **Media:** import an audio track or a video background. Files are validated and decoded by the browser before they are saved locally.
- **Lyrics:** write and edit timed lines, import or export LRC, SRT and JSON, shift timing, and distribute lines across a duration.
- **Lyric treatments:** browse visual treatments, adjust their generated controls, and save reusable typography-and-treatment presets.
- **Typography:** configure font family, weight, size, spacing, alignment, casing, colour and position.
- **Backgrounds:** combine procedural backgrounds with an imported project video.
- **Visualisers:** add configurable audio-reactive graphics driven by the live audio analyser. **Moji Dance** adds WebGL-rendered, perspective typography with per-letter rotation, depth, squash and beat response, plus a 4K offscreen render path and a Canvas fallback.
- **Preview and playback:** scrub and play the composition on a shared scene renderer.
- **Export:** record the composition through the browser's canvas capture and MediaRecorder APIs, or export a PNG poster.
- **Settings:** change the theme, reduced-motion behaviour, review local storage usage and explicitly clear Kefe's local data.

The editor is organised into six steps: **Media, Lyrics, Effects & type, Background, Visualiser and Export**.

## Footage library

The current Footage library intentionally contains one Kefe-made procedural preset and four bundled live pages:

| Preset | Description |
| --- | --- |
| **Synthwave Horizon** | Neon sunset, layered mountain silhouettes and a perspective grid, with audio-reactive glow. |

| Live page | Description |
| --- | --- |
| **TC-90 Hi-Fi** | A vintage hi-fi music player and audio visualiser with a working turntable, album art, spectrum and VU meters. Upload your own songs or play the built-in demo groove. |
| **Fale night and day** | Motion wallpaper of a Samoan fale following the real clock — daylight, storms, dripping thatch and a candlelit night. |
| **To Sua visualiser** | Full-screen audio-reactive screen saver built from a photograph of the To Sua Ocean Trench, driven by a demo track, microphone or tab audio. |
| **KEFE Players** | Three music-player skins — Vinyl, Walkman and Neu — with drag-and-drop playback of your own audio files. |

The procedural preset is rendered locally by Kefe; it is not a downloaded video clip. The live pages are standalone HTML files bundled under `public/footage/pages/` — each library card embeds a live example of the page running, and the link opens it full screen in a new tab rather than as an in-project background. The repository also contains legacy bundled loop assets and renderer code, but those are not presented as selectable entries in the current Footage library.

## Media support

Audio import includes MP3, WAV, M4A/AAC, FLAC, OGG Vorbis, Opus and AIFF, plus audio-only MP4 or WebM containers where the browser can decode them. Video import supports MP4, WebM and MOV as a visual background. The maximum file size is **250 MB**.

Actual codec support depends on the browser and operating system. For example, Chromium may reject AIFF or ALAC that Safari can decode. Imported video is used as a visual background; its audio track is not used by the editor's playback or visualiser. Decoded audio is held in memory, so long tracks can require substantial RAM.

See [Media support and limitations](docs/MEDIA-SUPPORT.md) for the tested codec matrix, failure behaviour and known limits.

## Synced lyrics and privacy

When enabled, Kefe can look up synced lyrics through the public LRCLIB service. It uses track metadata read from ID3 tags or an `Artist - Title` filename; it does **not** transcribe audio. Only the lookup text is sent. The audio or video file is never uploaded. A match can be reviewed and replaced when lyrics already exist, and the lookup can be retried or undone. This feature can be disabled in Settings.

Kefe has no account system, application server, cloud sync, collaboration service or analytics. Projects, imported media, preferences and saved presets remain in the current browser profile. Clearing browser site data can remove them.

Project backups are JSON documents and deliberately exclude media blobs. Restoring a backup creates a **new** project; re-import its audio or video separately. Exported videos and posters are downloaded as files and are not stored in the project database.

## Getting started

Requirements:

- Node.js **22.12.x** (the package engine range is `>=22.12 <23`).
- npm 10.
- A current Chromium, Firefox or Safari browser. Available codecs and recording formats vary by browser.

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

Vite serves the app at [http://localhost:5173](http://localhost:5173).

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm run build` | Type-check and create the production build in `dist/`. |
| `npm run preview` | Preview the production build locally. |
| `npm run typecheck` | Run the strict TypeScript check. |
| `npm run lint` | Run ESLint. |
| `npm test` | Run the Vitest suite in jsdom. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run test:e2e` | Run the Playwright browser tests. |
| `npm run check` | Run typecheck, lint, unit/integration tests and production build. |

Install the Playwright browser once before running the real-browser suite:

```bash
npx playwright install chromium
npm run test:e2e
```

The standard `npm run check` gate does not run Playwright; it runs the TypeScript check, ESLint, Vitest and production build.

## Architecture

Kefe is a client-side single-page application with hash-based routing, so routes work on static hosting without server rewrite rules.

```
src/
  app/         application shell, routing, providers and error boundary
  design/      design tokens, global styles and reusable UI primitives
  domain/      project document model, defaults and schema migrations
  data/        IndexedDB storage and project repository
  engine/      renderer contracts, clocks, audio analysis, text and scene composition
  features/    editor, projects, libraries, lyrics, media, export and settings
  lib/         shared utilities
public/
  brand/       official KEFE wordmark, app icons and animated wordmark
  footage/     bundled media assets, including legacy loop files
  visualisers/ visualiser reference assets
docs/          architecture, brand, media, extension and verification documentation
tests/         Vitest unit, integration and accessibility suites
e2e/           Playwright browser tests
```

The dependency direction is deliberate: the app wires features together; features depend on engine contracts, domain types and data services; the engine does not import concrete feature renderers. Renderers register through a central feature registry.

The composition engine uses one `renderScene` path for the live preview, catalogue thumbnails and poster/video output. Its layer order is background, optional visualiser, then lyric treatment, followed by the stage finish. This keeps preview and export visually consistent. Audio-reactive effects read analyser data from the imported audio track; without audio, they receive a quiet idle signal.

Project documents are versioned and migrated when read. IndexedDB is accessed through the project repository, which owns project and media-blob persistence. Autosave is debounced and queued so edits made during a save are not discarded.

For implementation details, see:

- [Architecture](docs/ARCHITECTURE.md)
- [Brand assets and usage](docs/BRAND.md)
- [Media support](docs/MEDIA-SUPPORT.md)
- [Adding renderers and features](docs/EXTENDING.md)
- [Reference-suite implementations](docs/REFERENCE-SUITES.md)
- [Verification record](docs/VERIFICATION.md)
- [Deployment](docs/DEPLOYMENT.md)

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘K` (macOS) / `Ctrl+K` | Open the command palette. |
| `Space` | Toggle playback when focus is not in a text field or dialog. |
| `Home` | Return playback to the beginning. |
| `←` / `→` | Seek by one second. |
| `Shift+←` / `Shift+→` | Seek by five seconds. |
| `⌘S` (macOS) / `Ctrl+S` | Save the current project. |

## Verification

The repository's verification record documents a run on **22 December 2026** using Node 22.22.3 and npm 10.9.8: TypeScript and ESLint completed cleanly, the production build succeeded, and Vitest reported **1,157 passing tests across 31 files**. The record also documents a Playwright run and manual renderer checks in that environment. These are dated results, not a claim that every later change has been re-tested; see [docs/VERIFICATION.md](docs/VERIFICATION.md) for scope and detail.

GitHub Actions runs the project check on pushes to `main` and pull requests. The Pages workflow builds and deploys the static app.

## Third-party material and licensing

The application source is licensed under the MIT License; see [LICENSE](LICENSE). Third-party dependencies and assets retain their own terms. Google Fonts are requested at runtime with local system fallbacks; font files are not vendored. GSAP is included for selected lyric treatments and is **not MIT-licensed**. Review [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) before redistributing or building on the project.

The official KEFE brand artwork is retained from the previous implementation and protected by checksum tests. See [docs/BRAND.md](docs/BRAND.md).

## Licence

MIT for the application source. Third-party components and material remain subject to their respective licences.
