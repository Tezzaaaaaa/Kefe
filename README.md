# Kefe Studio

A local-first lyric-video workspace for the browser. Compose timed lyrics over typography,
procedural backgrounds and audio-reactive visuals, then record a real video file with your track
mixed in.

This repository is the KEFE web application. It replaces the previous hand-rolled editor with a
React + TypeScript Studio built in this tree: a project dashboard, a six-step editor, 111 lyric
treatments, eleven backgrounds, 35 visualisers and browser-side export. Nothing is loaded from the
old implementation at runtime; the only carried-over material is the **official KEFE brand
artwork** (wordmark, app mark and installable-app icons), copied byte-for-byte rather than redrawn.
See `docs/BRAND.md`.

```
npm install
npm run dev          # http://localhost:5173
npm run check        # typecheck + lint + unit/integration tests + production build
```

## Media support

Audio: MP3, WAV (16/24-bit), M4A/AAC, FLAC, OGG Vorbis, Opus, AIFF, and audio tracks inside MP4 or
WebM. Video: MP4 (H.264/AAC), WebM (VP9/Opus) and MOV as a visual background. Files are capped at
250 MB and decoded before they are stored.

Codec support follows the browser, not this project: AIFF/ALAC work in Safari but not Chromium,
WMA is unsupported, and long compressed tracks can exhaust memory because decoded PCM is held in
RAM. The tested matrix, failure behaviour and limits are documented in
[`docs/MEDIA-SUPPORT.md`](docs/MEDIA-SUPPORT.md).

## Honest status

| Area | State |
| --- | --- |
| Dashboard, projects, search, backups, restore | Working, persisted in IndexedDB |
| Media import (audio + video, drag-drop, validation) | Working; decoded by the browser, 250 MB cap |
| Lyrics editor, LRC/SRT/JSON import-export, timing tools | Working |
| Automatic synced-lyrics lookup | Working for tracks LRCLIB knows: ID3 title/artist (or `Artist - Title` filename) is queried on import, timed lines and offset are applied, and a no-match/failure state is shown with retry and undo. This is a metadata match, **not** audio transcription. Toggle in Settings |
| 111 lyric treatments, eleven backgrounds, 35 visualisers | Working, all configurable from generated inspectors; the signature suites are canvas ports of the supplied reference demos (`docs/REFERENCE-SUITES.md`), and the six in the GSAP category are choreographed with [GSAP](https://gsap.com) |
| Live preview and playback | Working, with and without imported media |
| Video export | Working where the browser supports `MediaRecorder` + canvas capture; formats are filtered by runtime support |
| Poster PNG export | Working |
| Footage library | **Ten bundled 4K motion loops and procedural backgrounds in-app**, plus curated external search links for stock — no automatic downloads |
| Brand | Official KEFE wordmark and app icons, byte-for-byte from the product repo, wired into the shell, favicon, Apple touch icon and web manifest — plus the supplied light/dark animated wordmark on the home page (transparent WebP with GIF fallback) |
| E2E in a real browser | Playwright suite provided (`e2e/`); **not executed in this environment** (no browser binary); see `docs/VERIFICATION.md` |

Things this application deliberately does **not** do:

- It does not bundle or download stock footage. Each stock entry is a reviewed Pexels search URL that
  opens in a new tab; the licence line says "review each clip" because that is the actual obligation.
- It does not fake a render. If recording is unsupported or produces no data, the export fails with a
  message and no file is produced.
- It never uploads audio or video. There are no accounts, no servers, no analytics. The one outbound
  request is the optional LRCLIB lyric lookup: only the track title and artist (from ID3 tags or the
  filename) are sent, never the media. Turn it off in Settings. It is a catalogue match, so a track
  LRCLIB does not know gets an explicit "no synced lyrics found" state instead of invented lyrics.
- It does not offer cloud sync, collaboration, waveform editing or automatic beat detection. "Beat"
  in the render engine is a transient/onset pulse derived from the analyser, not musical beat tracking.

## Using the studio

The application is organised around a persistent workspace shell:

- **Studio** is the dashboard: it shows local project totals, recent compositions and entry points into the libraries.
- **Projects** is the searchable project manager, with sorting, project creation, duplication, rename, deletion, backup export and backup restore.
- **Footage** combines ten bundled 4K motion loops, procedural backgrounds rendered by Kefe, and curated external Pexels searches. External footage is not hosted, downloaded or licensed by Kefe; choose and import each clip yourself.
- **Lyric treatments** and **Visualisers** are browsable catalogues. Selecting an item can create a project with that renderer applied.
- **Settings** controls appearance, reduced motion, local storage and keyboard help. It also reports browser storage usage and offers an explicit clear-local-data action.

### The editor

Open or create a project to enter the six-step composition editor:

1. **Media** — import or replace an audio track or video background. Files are validated and decoded by the browser before they are stored locally.
2. **Lyrics** — write, import, export and time lyric lines. LRC, SRT and JSON are supported; optional LRCLIB matching uses track metadata, not audio transcription.
3. **Effects & type** — choose a lyric treatment, adjust its generated controls and typography, and save or apply reusable treatment presets.
4. **Background** — select a procedural background or use an imported project video, then adjust its controls.
5. **Visualiser** — enable an audio-reactive layer, choose a renderer and tune its controls. Without an audio track it receives an idle signal.
6. **Export** — record the composition as a video where the browser supports canvas capture and MediaRecorder, or export the current frame as a PNG.

The editor places the live composition preview, playback transport and lyric timeline alongside a composition inspector. On smaller screens these areas stack vertically; on larger screens the preview and inspector sit side by side. The project name, save state and aspect ratio are available in the editor header. The preview and export use the same scene renderer.

### Navigation and editing shortcuts

- `⌘K` on macOS or `Ctrl+K` elsewhere opens the command palette.
- `Space` toggles playback when focus is not inside a text field or dialog.
- `Home` returns playback to the beginning.
- `←` / `→` seek by one second; hold `Shift` to seek by five seconds.
- `⌘S` / `Ctrl+S` saves the current project immediately.

### Local storage and portability

Projects, imported media, preferences and saved presets belong to the current browser profile on the current device. They do not automatically appear on another browser or device, and clearing browser site data can remove them. Use project backups to move composition documents between devices, but note that **backups do not include the imported audio or video**; media must be imported again after restoring. Exported video and PNG files are downloaded separately and are not part of the project database.

## Requirements

- Node **22.12–22.x** (the repo pins an engines range; npm 10 is what was used).
- A current Chromium, Firefox or Safari. Recording quality and available containers differ by
  browser and are detected at runtime rather than promised in advance.
- Audio/video codecs are whatever the browser can decode. A file that fails to decode is rejected
  with the browser's reason instead of being stored as a broken asset.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server on `0.0.0.0:5173` |
| `npm run build` | Typecheck, then build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` with strict settings (`noUncheckedIndexedAccess`) |
| `npm run lint` | ESLint 9 with TypeScript and React Hooks rules |
| `npm test` | Vitest (jsdom) — 323 tests across 27 files |
| `npm run test:e2e` | Playwright (real Chromium) — 5 specs; requires `npx playwright install chromium` |
| `npm run check` | The full gate used before delivery |

Latest verified results: typecheck clean, lint clean (0 warnings), production build clean and
323/323 jsdom tests passing. The Playwright specs are not part of `npm run check` because this
sandbox has no browser. See `docs/VERIFICATION.md` for the exact commands and what they do and do
not prove.

## Deployment

The production build is a static bundle in `dist/`, served from the repository root on GitHub
Pages. `.github/workflows/deploy.yml` builds with `VITE_BASE_PATH=/<repo>/` and publishes through
the Pages actions; `.github/workflows/ci.yml` runs `npm run check` on every pull request and on
`main`. Set **Settings → Pages → Source** to **GitHub Actions** once, then every push to `main`
publishes. Local `npm run build` keeps the root base so `npm run preview` works unchanged.
If the site is blank, see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md): a branch-based Pages source
serves the unbuilt shell instead of the artifact.

## How it is put together

```
src/
  app/         shell, routing, providers, error boundary
  design/      tokens, global CSS, primitives (button, field, dialog, menu, toast, slider…)
  domain/      project documents, defaults, schema migrations
  data/        IndexedDB access + project repository (blobs, projects, assets)
  engine/      render contracts, clocks, analyser, text layout, scene renderer, registries
  features/    editor, projects, libraries, typography, backgrounds, visualisers,
               effects, lyrics, media, export, settings
  lib/         small framework-free utilities (ids, formatting, hooks, download)
tests/         Vitest suites + jsdom canvas/media shims
public/brand/  official KEFE logo, animated home-page wordmark, favicon and PWA icons
docs/          architecture, brand guide, reference-suite map, extension guide, verification record
```

Dependencies point one way: `app → features → engine/domain/data → lib`, with `design`
used only for presentation. The engine never imports a concrete effect, background or
visualiser; features register renderers against the contracts in `src/engine/contracts.ts`.
Read `docs/ARCHITECTURE.md` for the reasoning and `docs/EXTENDING.md` for recipes.

## Real-browser tests

```bash
npx playwright install chromium   # one-time download
npm run test:e2e                  # starts the dev server on port 4173
```

`e2e/studio.spec.ts` covers the flows jsdom cannot: real canvas painting, real Web Audio
decoding of an uploaded WAV, persistence across a reload, a real MediaRecorder download, poster
download and command-palette navigation. These specs type-check with the app and are listed by
`npx playwright test --list`, but **were not executed in this build environment** — no browser
binary is installed and the sandbox blocks browser downloads.

## Data, fonts and third-party material

- Projects, imported media and type presets live in this browser only
  (IndexedDB + `localStorage`). Clearing site data removes them; Settings can do it explicitly.
- Typefaces are loaded from Google Fonts at runtime with CSS fallbacks. Font files are not
  redistributed here. Offline, the UI and canvas still run, but type falls back to system fonts.
- Stock footage links point at Pexels search pages. Pexels' licence applies to each clip you choose
  and review; Kefe Studio neither sublicenses nor downloads that material.
- Backgrounds, treatments and visualisers are canvas code written for this project. Twelve
  treatments and nine visualiser engines re-create the supplied `lyric-effect-suite.html`,
  `lyric-effects-studio.html`, `visualiser-suite.html` and vinyl-player references; their stroke-glyph
  tables were transcribed from the demos' inline data. Plasma Eye and Energy Wave run the
  reference GLSL verbatim through a small WebGL pipeline (`src/features/visualisers/plasma*.ts`);
  other shader scenes are canvas re-creations and Neon 3D is a software reproduction of its
  three.js tube. No iframe, CSS injection, bundled three.js or image asset is used
  (`docs/REFERENCE-SUITES.md`).
- Six treatments are animated with GSAP, which is bundled. It is free, also for commercial use, but
  **not** MIT: its licence rules out no-code animation tools that compete with Webflow. Read
  [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) before building on this repository.

## Licence

MIT for the application source (`LICENSE`). Third-party material keeps its own terms, as described
above.
