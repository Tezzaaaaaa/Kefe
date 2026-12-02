# Review fixes and verification

Implemented on 2026-12-02. Generated Pages HTML and bundles are intentionally not
edited by hand; the guarded publisher generates them from verified source.

| Review item | Implementation and regression coverage |
| --- | --- |
| Reference visualiser syntax | Fixed the parse error; syntax gate covers all first-party web JS and inline template scripts. Browser checks verify the three reference engines register. |
| Lossless lyric autosave | Version 3 stores a versioned canonical model, including word ends and manual line ends, alongside editable text. Versions 1/2 remain readable. Structured/legacy tests and real LRC/TTML/manual-hold reload checks cover restoration. Lyric display settings also survive effect restoration. |
| Background video persistence | Browse, drop and remove use the canonical file input's change event. Unit and browser tests exercise IndexedDB, replacement and reload after removal. |
| Pre-merge web checks | Pull requests run shared source, build, Chromium and genuine WebKit checks. Existing component tests now target current visible controls; the semantic baseline reflects desktop workspaces and mobile guided steps. The 320px header overflow found by these checks is fixed. |
| Unknown export duration | Numeric validation no longer treats null as zero. Verified engine duration is used only when available; unverified output is rejected. |
| Delayed lyric requests | Model edits and imports invalidate pending lookup work. Browser tests delay lookup responses, then type, edit the studio or import newer lyrics. |
| Export cancellation | Abort signals propagate through codec support, probes, flushes, verification and inspection. Encoders and inspection resources are cleaned up. A browser regression cancels during inspection and confirms that even a late successful result cannot deliver a download. Real moving-background/audio export and frozen-background rejection remain covered. |
| Cache ownership | Worker activation removes only obsolete `kefe-shell-vN` caches; unrelated application/model caches are tested and preserved. |
| Editable source development | Public development routes serve source templates; React bridges use Vite modules while classic scripts remain unchanged and reload on edits. Development does not register the production worker. HTTP and genuine browser regressions cover source boot, preview hosts and relative API proxying. |
| Lyric timestamp/subtitle edges | Timestamp rounding carries into the next minute/hour. SRT combines simultaneous rounded starts and caps dense cues at the next start, preserving text without overlapping cues. |
| iOS Now Playing artwork | Cached artwork is reused on metadata updates. URL/track revisions reject stale completions after clear or track changes; failed downloads can retry. XCTest covers the extracted artwork lifecycle state, and the simulator workflow runs it. |
| Publisher races | Publication is serialized and uses the exact checked artifact. Its source SHA must still match main immediately before publication. A final racing push fails safely, without rebasing or force-pushing stale output. Release packaging uses the same verified-artifact gate. |
| Tooling and setup | Node, pnpm, Vite, TypeScript, Prettier and Playwright versions are pinned. Root test/check commands aggregate checks. README, architecture and iOS instructions document setup, API requirements and optional recognition; safe environment examples contain no provider credentials. |

## Local validation

- `pnpm install --frozen-lockfile`: passed.
- `pnpm check`: passed, including **158 first-party JS files, 10 inline scripts,
  22 source-test scripts**, typechecking, production build and built-asset checks.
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
