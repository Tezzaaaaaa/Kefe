# Architecture

## Goals and non-goals

Kefe Studio is a client-only creative tool. The architecture optimises for four things:

1. **The preview is the product.** One scene renderer draws both the live preview and every exported
   frame, so what you see is what gets recorded.
2. **Data is user data.** Persisted documents are migrated, never silently dropped; imports are
   validated; destructive actions are explicit and confirmed.
3. **No hidden services.** Nothing leaves the browser. Capabilities are detected, not assumed.
4. **Bounded work.** Thumbnails, analysers and render loops stop when they are not needed.

Non-goals: server rendering, accounts, real-time collaboration, a plugin marketplace, stock-media
distribution.

## Layers and dependency direction

```
        app  ──────────────►  features  ─────────►  engine
         │                        │                  │
         │                        ├──────────────►  domain
         │                        ├──────────────►  data
         │                        └──────────────►  lib
         └──────────────►  design (presentation only)
```

- `src/engine` defines contracts (`FrameBase`, `LyricFrame`, `AudioBands`, renderer interfaces),
  the composition clocks, the analyser, text layout and `renderScene`. It imports from `domain`
  and `lib` only. It has **no** import of a concrete renderer.
- `src/features/*` owns the catalogue: renderers, editors, translators between UI and documents.
  The reference-suite ports (`effects/renderers/signature.ts`, `visualisers/scenes.ts`) are plain
  canvas renderers under the same contract; no iframe, CSS injection or WebGL runtime is involved
  (`docs/REFERENCE-SUITES.md`).
  Features may import engine contracts and registries but never the reverse.
- `src/data` owns IndexedDB and blob storage. `ProjectRepository` is the only writer.
- `src/app` wires providers, routing and shell. It is the only layer that knows about all features.
- `src/design` is stateless presentation. Primitives never import features or data.

`tests/registry.test.ts` enforces the important invariant that every registered renderer's control
defaults agree with its `defaultConfig`, and that no renderer throws on edge-case frames.

## Document model and migrations

`src/domain/project.ts` defines the persisted shape (`schemaVersion: 2`): id/name/timestamps, aspect,
media reference, lyric lines in milliseconds, effect/background/visualiser layers with configs,
typography, export settings.

`src/domain/migrations.ts` turns *any* unknown record into a valid document:

- missing fields are filled from registry defaults;
- lyric lines are trimmed, empty lines removed, sorted by time, ids filled;
- numeric fields are finite-checked and clamped; enums are validated;
- a valid newer `schemaVersion` is refused with an explicit message (so an old build cannot destroy
  newer work), and a non-numeric schema marker is treated as corruption rather than a legacy file.

`ProjectRepository.list()` migrates each record independently and skips unreadable ones with a
warning, so a single corrupt row cannot take down the dashboard. Migration is idempotent, and
`migrateProject` is covered by tests for malformed input.

## Lyric lookup

`features/lyrics/lrclib.ts` is the only module that talks to the network. On import it reads
`TIT2`/`TPE1`/`TALB` from an ID3v2.3/2.4 header (first 1 MB), falls back to an `Artist - Title`
filename, then queries the public LRCLIB search endpoint. Records are scored by title, artist and
duration; only non-instrumental entries with synced LRC scoring at least 0.55 are accepted. The
resulting LRC is parsed by the same `parseLrc` used for file import, so timing and offset handling
have one implementation.

The import path is fire-and-forget by design: a slow or unreachable API never blocks the editor.
Auto-apply only happens when the project has no lyric lines yet; otherwise `lyricsLookup` exposes
the match with an explicit replace action. Undo restores the previous lyrics document. Failures
surface as `none` / `unsynced` / `error` with a retry, never as placeholder lyrics. The feature is
disabled in tests unless a test explicitly opts in, and can be turned off entirely in Settings;
only the query text leaves the browser, never media.

## Rendering pipeline

```
              ┌──────────── CompositionClock ────────────┐
 project ──►  │ audio clock (imported media) │ timer clock │ ──► time, playing
              └──────────────────┬────────────────────────┘
                                 │
              analyser ──► AudioBands (level, bass, mid, treble, beat, spectrum[32], wave[128])
                                 │
 typography ─┐                   ▼
 lyrics ─────┼────────────► renderScene(ctx, frame, renderers) ──► canvas
 layers ─────┘
```

- **One scene function.** `renderScene` draws background → optional video → visualiser → lyric
  treatment. Preview, thumbnails (via `previewFrames`) and poster export all call the same
  renderers, so there is no second "export look".
- **Clocks.** With media, an `AudioFileClock` wraps `AudioContext`/`decodeAudioData` and exposes an
  analyser plus a media stream for recording. Without media (or when decoding fails), a timer clock
  keeps the editorial tools usable. Transport state is shared, so the UI never pretends to play.
- **Text.** `engine/text.ts` performs deterministic wrapping, tracking, casing and line layout;
  renderers receive measured lines, not browser layout surprises.
- **Determinism.** Grain comes from one cached 128 px tile; dot masks are cached with a small LRU;
  visualiser geometry is computed from time and bands rather than random state that would differ
  between preview and recording. GSAP treatments never run on GSAP's own clock: each line gets a
  paused timeline over plain objects, and every draw seeks it to the frame's time.
- **Accessibility of motion.** `reduceMotion` (system preference OR the app setting) is passed into
  every renderer, which is expected to damp gratuitous movement.

Preview canvas sizing follows the project aspect and export resolution while staying within the
container; thumbnails are fixed at 640×360 and capped at 20 fps, animate only while intersecting
the viewport and the tab is visible, and cancel their animation frame on unmount.

## State, routing and services

- Hash routing (`#/projects`, `#/library/footage`, `#/editor/:id`) keeps deep links working on any
  static host. `ROUTE_TITLES` drives `document.title`.
- Providers: `PreferencesProvider` (theme, reduced motion, sidebar), `ServicesProvider`
  (repository singleton), toast + tooltip providers.
- Editors hold a local draft and patch the document through one `patch()` function. Autosave is
  debounced (600 ms) and **queued**: edits that arrive during a save are drained afterwards, so the
  last keystroke is never lost. `beforeunload` warns while a save is pending.
- Media import stores the blob in IndexedDB (`assets` store) and the metadata on the document.
  Replacing media deletes the previous blob; deleting a project deletes its blobs; duplicate copies
  the blob so the two projects are independent.
- Settings can clear all `kefe-studio:*` keys and the IndexedDB database behind an explicit
  confirmation dialog.

## Export pipeline

1. `recordingCapabilities()` checks `MediaRecorder`, canvas capture and container support at
   runtime. Unsupported environments get a reason, not a disabled-looking button that lies.
2. The scene renders into an offscreen-compatible canvas at the chosen resolution; the canvas stream
   is combined with cloned audio tracks from the audio clock.
3. `MediaRecorder` records in real time with the chosen bitrate. Progress is measured against the
   composition duration; a safety stop prevents an endless recording.
4. Cancelling tears down the recorder and rejects with `RecordingCancelledError`. Empty output is an
   error ("produced no data"), never a zero-byte "success".
5. Poster export renders the current frame to PNG at export dimensions.

Size shown before recording is labelled as an estimate (bitrate × duration + audio).

## Testing strategy

- **Unit:** lyric parsing/serialisation/timing, migrations, document helpers, preset storage, media
  validation, text wrapping/layout, format helpers, format detection and size estimation.
- **Audio engine:** `AudioFileClock` is exercised against a fake Web Audio implementation — decode,
  play/pause/seek, volume clamping, analyser bands, capture stream, end notification and disposal.
- **Integration (jsdom):** repository CRUD with `fake-indexeddb`, backup import/export, recorder
  lifecycle with a fake `MediaRecorder`, media import through the real file input (blob stored,
  metadata probed, removal cleans up), catalogue integrity, settings/preferences, and the real
  `<App />` — creating a project, editing and autosaving lyrics, switching steps and treatments,
  filtering the library, opening projects, and verifying the honest "recording unavailable" path.
- **Browser E2E (optional):** `e2e/studio.spec.ts` drives a real Chromium against the dev server —
  canvas preview, Web Audio decode of an uploaded WAV, reload persistence, MediaRecorder download,
  poster PNG and the command palette. It is deliberately outside `npm run check` because it needs
  a browser binary.
- **Contrast:** `tests/contrast.test.ts` parses `tokens.css` and computes WCAG contrast for text on
  every surface, status badges over their soft tints, and filled controls in both themes. axe-core
  runs against the dashboard, library, settings, projects and editor steps; jsdom has no layout
  engine, so axe's own colour rule is disabled in favour of the token audit.
- **Brand:** `tests/brand.test.tsx` pins the official KEFE artwork to upstream MD5 checksums,
  checks the web manifest's declared icon sizes against the real PNG headers, and asserts the
  shell renders the wordmark. `docs/BRAND.md` records provenance and the upstream file that is
  not shipped because it is invalid XML.
- **Static:** strict TypeScript including tests, ESLint with hooks rules, production build.

No test weakens a product rule to pass; when a test exposed a real defect (unlabelled slider thumb,
misleading `<dl>` markup, heading order on Settings, a renderer default mismatch, lenient schema
parsing, a missing IntersectionObserver fallback), the product code was fixed.

## Performance notes

- Route-level code splitting keeps the entry chunk at ~464 kB (145 kB gzip); the editor — the
  heaviest route — is a separate ~95 kB chunk.
- One analyser and one render loop exist per editor; thumbnails are independent and cheap.
- Blobs are stored once and referenced by id; backups deliberately exclude media.
- The renderer registry is declarative, so adding a treatment does not add a code path to the shell.
- GSAP adds 81 kB (32 kB gzip) to the `vendor` chunk, which loads with the shell. Its timelines are
  cached per line, 24 at most.

## Colour tokens and contrast

Dark and light themes share one semantic palette. Where a single red could not both carry white
button text and remain readable as text on a near-black surface, the palette splits it:
`--brand` / `--danger` are text colours, `--brand-solid` / `--danger-solid` (plus hover variants) are
filled control surfaces. `text-tertiary` was deliberately lightened (dark theme) and darkened
(light theme) after the contrast audit showed it below 4.5:1 at 11–12px. The audit is a test, so a
future token change that breaks AA fails CI rather than shipping.

## Deliberate constraints

- No dark-pattern "upgrade" surfaces; nothing is paywalled.
- No telemetry, no remote logging, no error reporting endpoint.
- No date/time-dependent fake content; the demo catalogue is clearly labelled as guidance.
