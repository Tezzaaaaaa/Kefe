# Verification record

Recorded on **2026-12-22** in this environment: Node `v22.22.3`, npm `10.9.8`. The repository ships
no browser; a one-off Chromium 158 unpacked under `/tmp` (GPU emulated in software) was used for the
manual renderer checks and the Playwright run below.

## Commands and results

| Command | Result |
| --- | --- |
| `npx tsc -p tsconfig.app.json --noEmit` | exit 0, no diagnostics (app **and** tests) |
| `npx eslint .` | exit 0, 0 errors, 0 warnings |
| `npm run build` | exit 0; `index` 515.67 kB (162.24 gzip), `react` 223.49 kB (69.40 gzip), `vendor` 162.96 kB (60.75 gzip), `radix` 111.52 kB (35.82 gzip), editor 94.92 kB (28.04 gzip), CSS 51.61 kB (10.39 gzip); 1908 modules |
| `npx vitest run` | exit 0; **31 files, 1157 tests passed** (~80 s) |
| `npm run dev -- --port 5173 --host 0.0.0.0` | boots in ~260 ms; `GET /`, `/src/main.tsx`, `/src/features/editor/EditorPage.tsx`, `/brand/favicon.svg` all return 200 |

Test files:

| File | Tests | What it proves |
| --- | --- | --- |
| `lrc.test.ts` | 12 | Timestamp parsing (incl. malformed), LRC/SRT round trips, offset, distribution, reconciliation, shifting |
| `migrations.test.ts` | 7 | Legacy upgrades, malformed values, media normalisation, config filtering, corrupt and newer schemas |
| `project.test.ts` | 5 | Default document isolation, typography defaults, even export dimensions |
| `repository.test.ts` | 9 | CRUD, rename validation, duplicate (independent blob), media replace/detach, persistence, corrupt-record skipping, legacy write-back |
| `registry.test.ts` | 933 | Catalogue integrity + every renderer against 7 edge-case frames each, plus audio/reduced-motion |
| `capabilities.test.ts` | 4 | Runtime format filtering, unavailable reasons, size estimate |
| `recorder.test.ts` | 5 | Real chunks → result, cancel → no file, empty output → error, missing audio track, too-short guard |
| `transfer.test.ts` | 5 | Backup envelope, restore-as-new, raw documents, invalid/newer files, filename slugs |
| `presets.test.ts` | 4 | Newest-first, replace-by-name, validation, corrupted storage |
| `catalogue.test.ts` | 12 | Unique ids, honest https links/licence text, procedural preset coverage, bundled live pages on disk, filter semantics |
| `app.test.tsx` | 5 | Dashboard, create → edit lyrics → autosave persisted, treatment/background switching, honest export gate, project search/open |
| `library.test.tsx` | 9 | Search/filter/reset, safe external links, bundled live-page links, create a project from a procedural background |
| `transport.test.tsx` | 4 | Play/pause without media, loop state, return-to-start, Space shortcut outside vs inside inputs, keyboard volume slider, timeline keyboard seek (1 s / 5 s / Home) |
| `utils.test.ts` | 11 | Clock/byte/timecode formatting, media MIME + extension validation and limits, word wrap, casing, anchors, colour conversion, lyric view resolution |
| `audio.test.ts` | 7 | AudioFileClock decode/metadata, decode errors, play/pause/seek/clamp, volume, analyser bands, capture stream, ended event, disposal |
| `media-import.test.tsx` | 8 | Real file input → decoded metadata shown, blob stored and autosaved, unsupported file rejected with no storage, removal deletes the blob, multi-file warning, automatic LRCLIB apply + undo, honest miss, explicit replace, audio-only MP4 falls back from video probing |
| `settings.test.tsx` | 3 | Theme applies + persists, reduce-motion persists, clear-all-data deletes projects/assets/preferences but keeps unrelated keys |
| `contrast.test.ts` | 8 | WCAG contrast arithmetic on design tokens for both themes: text on every surface, status badges on soft tints, filled-button labels, focus rings |
| `command-palette.test.tsx` | 3 | Ctrl+K opens the palette, search filters, Enter navigates, actions run, Escape closes, empty query state |
| `effects-presets.test.tsx` | 3 | Preset save/apply/delete, treatment reset, library query + category filter, project created with the chosen treatment |
| `visualisers.test.tsx` | 2 | Category-filtered library, project created with the chosen visualiser, on/off toggle, switching renderer, keyboard slider edit to config |
| `lyrics-editor.test.tsx` | 3 | Write/distribute/shift/delete timed lines with persisted timing, timed LRC import, global offset, timing preserved when inserting a line |
| `suite-integration.test.tsx` | 5 | Ported ids and categories registered, library search/category wiring, project created from Solar Ring, marker fonts requested, source scan proves no iframe/script/eval/remote asset |
| `brand.test.tsx` | 9 | Official artwork is byte-for-byte upstream (MD5), placeholder icon removed, favicon/touch-icon/manifest wired, manifest icon files exist at their declared sizes, wordmark rendered in the sidebar |
| `lettering.test.ts` | 11 | Stroke-glyph coverage and reference-suite lettering data |
| `gsap-treatments.test.ts` | 51 | Each GSAP treatment draws the same frame whichever way the playhead arrived and whatever was drawn before, rests where the shared typography puts the line, holds it on quick lines, is gone before the next one, has no dead control and only fades under reduced motion |
| `hourglass.test.ts` | 4 | All five Hourglass Bloom modes registered, reference palettes and controls intact, every mode draws with and without reduced motion |
| `backdrop.test.ts` | 7 | Colour alpha parsing, opaque full-frame stages dropped over a visualiser while veils and vignettes stay, no full-frame clear, layer order in `renderScene`, and every treatment keeping its own colours with and without a visualiser |
| `lrclib.test.ts` | 10 | ID3v2.3 tag decoding, filename query cleanup, duration-aware record scoring, found/unsynced/none/error results with an injected fetch |
| `accessibility.test.tsx` | 3 | axe-core (WCAG 2.0/2.1/2.2 A+AA tags + best practice) across dashboard, libraries, settings, projects and four editor steps |
| `visualisers-fidelity.test.ts` | 4 | Green Dust replaced by the Blue Satin preset, Silk Road opening on the Lumina palette, every rebuilt visualiser drawing without WebGL or loaded assets, Fluid Ink's reference palette and mode presets |

## Defects found and fixed while testing

These were real product bugs, not test adjustments:

1. **Unlabelled slider thumbs.** `aria-label` sat on the Radix root while `role="slider"` lives on the
   thumb, and `aria-labelledby` pointed at a hidden label that was not rendered. axe flagged it; the
   naming now sits on the thumb.
2. **Invalid definition-list markup** in the footage cards (`<dl>` with `<div>` children). Replaced
   with a `<ul>`/`<li>` metadata list.
3. **Heading order** on Settings (h1 → h3). `SectionLabel` gained an `as` prop; settings sections are
   h2.
4. **Renderer default drift**: three background and five visualiser controls showed a default that
   differed from their actual config. Fixed and now enforced by a test.
5. **Contrast failures at token level**: `text-tertiary` measured 3.25–4.17:1 on dark surfaces and
   2.96–3.75:1 on light ones; several status colours over their soft tints and white text on filled
   red buttons were also below 4.5:1. The palette was reworked (readable text reds vs filled-control
   reds; brighter dark tertiary, darker light tertiary and secondary; darker light success/warning)
   and `tests/contrast.test.ts` now enforces AA in both themes.
6. **Video WebM misclassified as audio**: validation checked the audio extension list before MIME,
   so `video/webm` was stored as an audio asset. MIME now wins, and ambiguous extensions default to
   video; covered by `utils.test.ts`.
7. **Lenient schema parsing**: `schemaVersion: "banana"` was silently treated as a legacy document
   and turned into an empty project. It is now rejected as corrupt while genuinely missing markers
   still migrate.
8. **No IntersectionObserver fallback** in `RendererThumb`: environments without it crashed the
   library route. It now renders a still frame instead.
9. **Catalogue project creation was miswired**: the library passed the display title where the hook
   expected an entry id, so every project was named "New composition" and the per-card loading state
   never matched. Both library pages now pass `(id, title, patch)`.
10. Dead, unreachable `configFor` helper in the registry removed.
11. **Audio-only MP4/WebM rejected as video**: ambiguous containers were always probed as video, so an
    AAC/Opus-only file failed with "could not read usable metadata". Import now retries the file as
    audio and reports when it did so.
12. **Replacement could lose the old asset**: `attachMedia` deleted the previous blob before the new
    project document was saved, so a failed save left the project pointing at a deleted asset. The old
    blob is now removed only after the save succeeds, and a failed replacement cleans up its new blob.
13. **Gradient colours never reached the canvas over a visualiser.** `trackGradient` handed treatments
    a `Proxy` around each gradient to record its alpha stops, but a canvas accepts only its own
    object as a fill — silently, keeping the previous colour. 19 treatments drew their text or shapes
    in the wrong colour, some leaked full-frame washes of that leftover colour, and the shared
    vignette never appeared while a visualiser was on. It now decorates the native gradient's
    `addColorStop` and returns the gradient itself; `tests/backdrop.test.ts` paints every treatment
    with and without a visualiser and compares the colours.

## GSAP treatments in a real browser

Checked by hand on 2026-12-22 in headless Chromium 158, whose GPU is emulated in software. These are
one-off scripts, not part of `npm run check`:

- the resting frame matched `drawBlock` to within 2 of 255 colour levels across 11 typography
  variants (Trampoline with its string off), and 2,400 random seeks gave the same picture as playing
  in order;
- 700 frames drawn on a reused canvas showed nothing left over from earlier frames. An earlier
  Trampoline did: a straight stroke with a blurred shadow made Chromium skip clearing the canvas, so
  its string now has a plain dark rim;
- Flight Path and Trampoline were recorded from the Export step as 720p WebM and played back. Both
  clips froze for about 11 seconds and then ran at a few frames per second. One of `Void` did the
  same: the emulated GPU could not keep up. Smooth export is therefore unproven here.

Real GPUs, Firefox and Safari have not been tried.

## Colours over a visualiser in a real browser

The bug behind `backdrop.test.ts`'s colour test was also checked by hand on 2026-12-22 in the same
headless Chromium 158. These are one-off scripts, not part of `npm run check`:

- Over all 35 visualisers at ten frames per treatment, 105 of 111 treatments set a colour the canvas
  refused before the fix (2,602 times in 1,110 frames); after it, none do.
- All 105 older treatments now look different over a visualiser, mostly because the shared vignette
  renders again: the share of the visualiser still showing through at 1, 2 and 3 s fell from a median
  of 94% to 79%, the darkest case (Slam Type) is 56%, and no opaque stage came back.
- Edge contrast of the words at 2.5 s over the 35 visualisers: the median rose for 16 treatments
  (Slam Type 101.6 → 249.6, Script 30.7 → 64.2, Gold Foil 18.1 → 37.3, Nebula Burn 6.8 → 25.1) and
  fell for one — Ember Reveal, 50.7 → 35.3, which was not reworked further. For Light Sweep, Aurora,
  Holographic, Spotlight and Thermal Heat it depends on the backdrop: clearly better over 13–15
  visualisers, clearly worse over 8–9 bright ones where the accidental black used to stand out.
  Void's median was flat (42.1 → 41.4).
- Void, the default treatment, now paints a body in its own stage colour (`#151b2e` at 90%) behind
  the words already sung. On its own stage at most 0.41% of pixels shift by more than 12 of 255;
  over the brightest visualisers its edge contrast is higher than with the colour fix alone on 21 of
  22 (Ethereal Morph 1.84 → 2.60).
- Brat, Swash, Ink and Ferrofluid Pulse are dark by design and were left alone. Over Liquid Glass,
  nearly black at that moment, Brat is invisible and the other two barely visible — exactly as
  before the fix.
- The built app was driven end to end (new project, all defaults, timed lyrics): the preview and the
  exported poster show the treatment's own colours over the visualiser where `main` shows the
  accidental black, with no page errors.

## Browser E2E suite

`e2e/studio.spec.ts` contains five Playwright specs: studio → every editor step, real WAV upload →
probed metadata → reload persistence, real MediaRecorder clip download, poster PNG download, and
command-palette navigation. `npx playwright test --list` succeeds and reports all five.

Run here on 2026-12-22 against the dev server with Playwright driving the same one-off Chromium 158
(software GL): three passed — editor steps, command palette, poster PNG. Two failed: the WAV spec's
`8.0 kHz` label never appeared, and the clip-recording spec timed out after 60 s waiting for its
download. Both fail identically on unmodified `main` in this environment, so neither is caused by
the changes recorded here; the recording timeout is consistent with the software-GL slowness
described above.

The suite is not part of `npm run check`. On a normal workstation:

```bash
npx playwright install chromium
npm run test:e2e
```

No claim is made that the two failing specs pass; they are only shown to fail here for reasons that
predate these changes.

## What is **not** verified here

Be explicit about the gap rather than calling the build "tested end-to-end":

- **E2E only under software rendering.** The Playwright suite has now been run here — three of five
  passing, both failures reproducing on `main` (see above) — and only in headless Chromium with an
  emulated GPU; integration tests otherwise run in jsdom with mocked canvas/MediaRecorder. A manual
  headless Chromium matrix did exercise real `decodeAudioData` across WAV/MP3/M4A/FLAC/OGG/Opus/WebM/MP4
  and is recorded in `docs/MEDIA-SUPPORT.md`, but that matrix is not part of CI. Layout, pointer
  gestures, real fonts and real encoding remain unverified on a real GPU.
- **Video export is barely tried with real encoders.** The recorder state machine is tested with a
  fake `MediaRecorder`, and a few WebM clips were recorded by hand (above); actual codec behaviour
  (VP9/Opus, MP4 availability, audio/video sync drift, frame rate under load) needs a manual pass in
  Chrome, Firefox and Safari.
- **Colour contrast is checked at token level, not per rendered element.** `tests/contrast.test.ts`
  proves every semantic text/surface pair, badge tint and filled-button label meets 4.5:1 in both
  themes. It cannot see composited contexts: text at reduced opacity, scrims over video, gradients,
  or colours a browser fails to load. Those still need a visual pass.
- **No screen-reader run.** Roles/names are checked structurally; VoiceOver/NVDA behaviour, focus
  order after dialogs and live-region announcement quality still need manual confirmation.
- **Fonts load from Google Fonts.** Without network access, system fallbacks are used; visual
  fidelity of the type presets offline is untested.
- **No performance profiling on a device.** Thumbnail throttling and route splitting are design
  choices; actual CPU/GPU cost on low-end hardware was not measured.
- **No mobile/in-app browser testing** (iOS Safari, Android Chrome), including file-picker and
  recording behaviour.

## Manual checklist for a reviewer

1. `npm install && npm run dev`, open the printed URL.
2. Create a project; import an MP3 or MP4 (≤250 MB). Confirm the duration/analysis appears and that
   play/pause/seek behave.
3. Add lyrics; try "Distribute timing", nudge a line, export LRC and re-import it.
4. Visit each step; change every control and confirm the preview responds. Toggle reduced motion in
   Settings and confirm treatments calm down.
5. Export a poster, then record a short clip; confirm the downloaded file plays and contains audio.
   Try the same in a browser without `MediaRecorder` support (or block it in devtools) and confirm
   the UI explains why instead of offering a fake download.
6. Reload, and reopen the project: lyrics, configs and media must survive. Export a backup, delete
   the project, restore the backup, and confirm media is re-imported separately.
7. Keyboard-only pass: skip link, sidebar, step rail, sliders (arrows/Home/End), dialogs (Esc,
   focus return), command palette (⌘/Ctrl+K).
