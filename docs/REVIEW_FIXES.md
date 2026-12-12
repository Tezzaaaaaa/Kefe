# Review fixes and verification

Implemented on 2026-12-02. Generated Pages HTML and bundles are intentionally not
edited by hand; the guarded publisher generates them from verified source.

| Review item | Implementation and regression coverage |
| --- | --- |
| Reference visualiser syntax | Fixed the parse error; syntax gate covers all first-party web JS and inline template scripts. Browser checks verify the three reference engines register. |
| Lossless lyric autosave | Version 3 stores a versioned canonical model, including word ends and manual line ends, alongside editable text. Versions 1/2 remain readable. Structured/legacy tests and real LRC/TTML/manual-hold reload checks cover restoration. Lyric display settings also survive effect restoration. |
| Background video persistence | Browse, drop and remove use the canonical file input's change event. Unit and browser tests exercise IndexedDB, replacement and reload after removal. |
| Pre-merge web checks | Pull requests run shared source, build, Chromium and genuine WebKit checks. Existing component tests now target current visible controls; the semantic baseline reflects desktop workspaces and mobile guided steps. The 320px header overflow found by these checks is fixed. |
| Unknown export duration | Numeric validation no longer treats null as zero. (Superseded: export no longer measures the finished file at all.) |
| Delayed lyric requests | Model edits and imports invalidate pending lookup work. Browser tests delay lookup responses, then type, edit the studio or import newer lyrics. |
| Export cancellation | Abort signals propagate through codec support, probes and flushes. Encoders are cleaned up. A browser regression cancels during the final encode and confirms that a late successful result cannot deliver a download. Real moving- and still-background exports are covered. |
| Cache ownership | Worker activation removes only obsolete `kefe-shell-vN` caches; unrelated application/model caches are tested and preserved. |
| Editable source development | Public development routes serve source templates; React bridges use Vite modules while classic scripts remain unchanged and reload on edits. Development does not register the production worker. HTTP and genuine browser regressions cover source boot, preview hosts and relative API proxying. |
| Lyric timestamp/subtitle edges | Timestamp rounding carries into the next minute/hour. SRT combines simultaneous rounded starts and caps dense cues at the next start, preserving text without overlapping cues. |
| iOS Now Playing artwork | Cached artwork is reused on metadata updates. URL/track revisions reject stale completions after clear or track changes; failed downloads can retry. XCTest covers the extracted artwork lifecycle state, and the simulator workflow runs it. |
| Publisher races | Publication is serialized and uses the exact checked artifact. Its source SHA must still match main immediately before publication. A final racing push fails safely, without rebasing or force-pushing stale output. Release packaging uses the same verified-artifact gate. |
| Tooling and setup | Node, pnpm, Vite, TypeScript, Prettier and Playwright versions are pinned. Root test/check commands aggregate checks. README, architecture and iOS instructions document setup, API requirements and optional recognition; safe environment examples contain no provider credentials. |

## Local validation

- `pnpm install --frozen-lockfile`: passed.
- `pnpm check`: passed, including **158 first-party JS files, 10 inline scripts,
  27 source-test scripts**, typechecking, production build and built-asset checks.
- Chromium browser runner: **20 jobs passed**, including real export, cancellation,
  source-development boot and persistence. This sandbox used genuine Chromium 141
  via `CHROMIUM_EXECUTABLE_PATH`; CI installs Playwright's pinned browser builds.
- API production build: passed.
- Workflow YAML parsing and `git diff --check`: passed.

## Platform validation still required

WebKit downloads are blocked in this sandbox, and Xcode is unavailable. Genuine
WebKit regressions and iOS simulator XCTest are configured in CI but were **not
run locally**. A Chromium test with an iPhone user agent checks the download UI,
not Safari codec compatibility. Physical-iPhone playback/Live Activity and codec
checks remain necessary. Workflow parsing is not a substitute for a successful
hosted CI run; publishing itself was not invoked.

The production build still emits existing warnings about classic script tags and
Radix module directives. Classic scripts are copied explicitly by the build;
asset and runtime checks pass. The former monolithic layout baseline asserted
retired UI structures; current behavioral coverage resides in the dedicated
component/export/review scripts plus the semantic baseline, rather than the old
pixel-coordinate inventory.

## Follow-up review fixes (2026-12-09)

- The privacy notice now discloses project autosave in local storage and IndexedDB,
  including lyrics/timing and user-uploaded media, and explains Reset/browser-data
  deletion.
- The six merged fonts with unclear source licences were removed from source and
  shipped assets; licensed/system fallbacks replace them. Their provenance must be
  verified before any reintroduction.
- Catalogue lookup is limited to three query forms across two storefronts and
  aborts superseded requests. Lyric-model and auto-sync edge cases now have direct
  regression coverage.
- API CORS is off by default and accepts only exact `CORS_ORIGINS` entries; an
  integration test exercises allowed, denied and originless requests.
- CI installs Chromium and WebKit, runs both browser engines, and includes a short
  real export-or-clear-fallback regression. This Linux WebKit check is not physical
  iOS Safari validation.

**Open release check:** JS/CDN library URLs are versioned, but Transformers speech
models and the Charsiu ONNX model still resolve from mutable model-hub defaults.
The immutable Hugging Face commit revisions have not been verified; do not claim
reproducible model assets until they are pinned and reviewed. This environment
could not reach Hugging Face to resolve trustworthy commit IDs.

Validation for this follow-up: `pnpm check` and a fresh `pnpm typecheck && pnpm test`
passed. The WebKit/Chromium Playwright suite was not run locally because its browser
binaries are not installed in this sandbox.

## Editor toolbar completion and design polish (2026-12-12)

- The floating editor toolbar now exposes the complete lyric-style surface: outline
  width/colour, glow size/strength/colour, horizontal/vertical offsets, the
  colour-target RadioGroup with per-target colour inputs and hex entry, and the
  style-reset/lyrics quick-action chips. The visualiser panel mirrors the active
  engine's power switch, preset row and every tunable slider, with write-back to
  the source controls. All controls forward through the existing toolbar events and
  workspace-state context handling (`visualiser-*` actions included); effect-then-
  style ordering is preserved when applying saved snaps.
- Visual polish: toolbar panel spacing and scrollbars, compact form rhythm (the
  Find Your Song step now clears its panel head by a full gap), 10.5px field
  labels, and panel note/empty states — all on the existing `--shad-*` tokens so
  day and night stay in parity.
- Coverage: `browser-shadcn-toolbar.cjs` gained lyric-style and visualiser sections
  (every new query is panel-scoped because the sidebar exposes identically named
  controls; reset/lyrics chips run after the undo/redo block with the panel
  reopened; the visualiser section selects an engine before asserting the mirror).
  Cache-bust tag bumped to `toolbar-complete-20261212-1`.
- Validation: 45 source test scripts, the production build and the Chromium
  browser suite pass, except two failures that reproduce on the base commit with a
  clean baseline build: `browser-shadcn-settings.cjs` (power-flip assertion at
  line 150) and `browser-review.cjs` (expects a `chroma` visualiser tab that no
  source file registers). WebKit was not run — binaries are unavailable in this
  sandbox.
