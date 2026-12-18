# KEFE site-wide design audit

**Date:** 2026-12-18  
**Branch:** `audit/accessibility-firefox-docs`  
**Baseline:** `main` at `acb1eaaa7318c1ccc996c2b93f3d6481081b9933`  
**Status:** automated Chromium, WebKit and Firefox review/export regressions passed; responsive screenshot evidence is attached to CI; physical-device and full assistive-technology checks remain open.

## Audit method

Use [Checklist Design](https://www.checklist.design/) to review the real product entry points, components, user flows, content, and brand consistency. Supplement it with WCAG 2.2 AA, responsive layout, keyboard, and cross-browser checks. A component's shadcn class or Radix wrapper is not proof of accessible behavior; test the rendered control and its states.

## Actual production surfaces

- **Published entry point:** `apps/web/index.html`. The Vite build publishes this page, which redirects to `editor.html`; the product currently opens directly into the editor rather than a marketing homepage.
- **Editor:** `apps/web/editor.source.html`; the published `editor.html` and bundled assets are generated and must not be hand-edited.
- **Additional published pages:** `launch-manifesto.html`, `apple-lyrics-standalone.html`, `legal/privacy.html`, and `legal/terms.html`.
- **Dormant landing experiment:** `apps/web/app/landing/landing.js` and `landing.css` are not referenced by the production entry or build inputs found during this audit. They should not be treated as the live landing page or included in live-page acceptance criteria unless deliberately wired into the product.
- **Editor surfaces:** shell, six-step flow, preview, timeline, workspace panels, toolbar, dialogs, settings, uploads, lyrics, visualiser/background pickers, account UI, and export.
- **Platform behavior:** PWA metadata, responsive layout, keyboard/focus, reduced motion, day/night themes, and small-screen/landscape behavior.

## Findings

### P0 — Release correctness

1. **Authentication is not project sync.** `apps/web/beui-src/shadcn-login.js` uses Supabase Auth for email/password sign-up and sign-in. The profile migration creates an RLS-protected profile table. Social OAuth is explicitly disabled (`SOCIAL_AUTH_ENABLED = false`). No project/media sync implementation or Supabase project-storage calls were found. The misleading “Sign in to sync” and cross-device project-sync promise have been removed from the account UI; a regression assertion protects the new “Project sync is not available yet” disclosure.
2. **Privacy/legal source now reflects the account implementation; publication is still blocked on operator verification.** `apps/web/legal-src/privacy.html`, `docs/ARCHITECTURE.md`, and `docs/LEGAL-REVIEW.md` now distinguish Supabase email/password authentication and profile metadata from local-only project/media storage. The privacy source remains a noindex draft with operator/contact/date placeholders. Before publishing, verify the deployed Supabase project, email-confirmation behavior, region, retention/deletion controls, account-deletion process, and the exact data flows; complete the operator details and obtain legal review. Do not infer provider retention or deletion behavior from repository code.
3. **Social sign-in is not currently available.** Google/Apple sign-in code exists behind a feature flag, but the flag is false. UI, documentation, and product claims must not imply those providers can currently be used.
4. **Protect editor behavior during visual work.** The editor combines native DOM/classic scripts with React/Radix enhancements. Preserve existing `window.kefe*` APIs, native input/event behavior, local persistence, upload/drop handling, lyric timing, visualiser renderers, and export.

### P1 — Design-system and information architecture

1. **Production has no active marketing landing page.** The published entry redirects directly to the editor. The standalone launch manifesto is a separate route, not the home entry. Decide whether editor-first is intentional; if so, make the editor's first-run state carry the product explanation and onboarding burden.
2. **Launch-manifesto theme-token collision — fixed on this branch.** The Vite build injects the shared editor stylesheet into the standalone manifesto. Its generic `--bg` token was overridden by the editor's day-theme token, leaving a light page canvas behind white brand text. The manifesto now uses isolated `--lm-*` tokens, and the screenshot browser test asserts the intended dark background and readable brand colour.
3. **CSS ownership is fragmented.** `editor.source.html` loads a long ordered stack including `styles.css`, `layout-lock.css`, `mobile-steps.css`, `shadcn-theme.css`, `shadcn-complete.css`, `editor-flow.css`, and `shadcn-sidebar.css`. `layout-lock.css` is a final structural authority with important overrides. Do not add another catch-all override layer; map each surface to one owner and consolidate only with parity tests.
4. **One brand, two useful modes.** The editor uses neutral shadcn-style surfaces and KEFE crimson; the standalone manifesto has a separate dark cinematic direction and blue accent. Align logo, type, crimson, icon language, focus, and motion without forcing the same layout or visual density onto different jobs.
5. **Six-step hierarchy and density.** Check step title/count/hint, step navigation, workspace, preview, timeline, and toolbar as one composition. Keep the current task obvious, reveal advanced controls progressively, and retain a useful preview without hiding essential actions.
6. **Day/night parity.** Verify default, hover, pressed, selected, disabled, focus-visible, loading, empty, success, and error states in both themes. Measure semantic text/control contrast rather than judging colour by eye.

### P1 — Responsive and interaction

1. **Viewport-locked editor.** The editor uses a `100dvh` frame with internal scrolling. Verify short landscape viewports, mobile browser chrome, safe areas, zoom/text enlargement, virtual keyboard, and long settings content.
2. **Mobile stepper.** Automated layout checks assert the count, title, and hint remain visible on one horizontal line, with usable navigation targets and no horizontal overflow. Still verify screen-reader announcement and comprehension without colour.
3. **Preview and timeline.** Test portrait/landscape media, export aspect ratios, fullscreen entry/exit, touch gestures, transport controls, and safe-area insets on actual iOS hardware.
4. **Dialogs and popovers.** Verify focus trap/restore, Escape, outside click, scroll lock, collision handling, nested surfaces, and keyboard operation.
5. **Dynamic controls.** Lyrics rows, effect controls, suggestions, and carousel items are generated at runtime. Confirm bridges mount/unmount without losing labels, focus, or event listeners.

### P2 — Content, accessibility, and polish

1. **First-use comprehension.** Because the published entry opens the editor, the first screen must explain what KEFE does, what the next action is, and what is local versus cloud-backed.
2. **Content hierarchy.** Check heading order, line length, labels, link names, footer, metadata, favicon, page titles, and legal-page status across every published route.
3. **Motion.** Honor `prefers-reduced-motion`, keep any pause control operable, pause inactive/off-screen animation where practical, and never make motion necessary to understand the interface.
4. **Media and performance.** Check image/video dimensions, formats, lazy loading, poster frames, font loading, WebGL fallback, and page weight.
5. **Keyboard and assistive technology.** Check landmarks, accessible names, tab order, visible focus, status/error announcements, slider semantics, carousel operation, and zoom/reflow.

## Automated coverage and evidence

The repository already has a substantial Playwright suite. The CI workflow runs the source/type/build checks, every `browser-shadcn-*.cjs` test in Chromium, the responsive six-step layout check at 360, 390, 760, 768, and 1440 CSS pixels, then Chromium, WebKit and Firefox review/export regressions. Firefox is included in the browser install and regression matrix; the successful CI run completed the Chromium, WebKit and Firefox review/export jobs. The browser suite also exercises lyric import/reload/search races, media persistence, export capabilities, and motion behavior.

Automated tests do not replace a screenshot-based visual review or real-device Safari testing. The CI run associated with this audit passed source/type/build checks, the full browser regression suite, responsive screenshot capture, and artifact upload. Do not claim Firefox, physical iPhone, screen-reader, or measured WCAG contrast coverage unless those checks are actually performed.

## Checklist register

| Area | Current evidence | Remaining work |
|---|---|---|
| Production entry and first-use flow | Vite entry and publish workflow inspected | Decide whether editor-first is intentional; review first-run screen |
| Editor information architecture | Source review and six-step Playwright layout check | Visual review at desktop/tablet/mobile |
| Brand identity and consistency | Theme/token and manifesto source review | Formalize shared brand tokens and review rendered pages |
| Typography and readability | Font and type CSS inspected | Check actual rendering, wrapping, zoom, and long content |
| Colour and contrast | Day/night tokens inspected | Measure WCAG contrast for rendered text, controls, and focus |
| Components and interaction states | Existing source and component browser tests | Check remaining untested states visually |
| Forms, uploads, and validation | Existing browser regressions cover lyric/media paths | Review all empty/error/success states and labels |
| Dialogs, popovers, and focus | Radix implementation and component tests | Manual keyboard/focus verification |
| Desktop responsive behavior | Chromium viewport test at 1440px | Visual screenshot review |
| Tablet responsive behavior | Chromium viewport tests at 768px | Portrait/landscape visual review |
| Mobile portrait and landscape | Chromium layout tests at 360/390/760px | Real iOS safe-area/keyboard testing |
| Keyboard and screen-reader behavior | Some keyboard behavior covered by component tests | Full keyboard and assistive-technology pass |
| Reduced motion | Source behavior and browser regression inventory | Verify all moving surfaces in rendered page |
| Performance and media loading | Build/asset checks in CI | Runtime profiling and network waterfall |
| SEO, metadata, and content | Production entry and page metadata inspected | Review each published route |
| Authentication and sync claims | UI copy and regression assertions corrected; privacy, architecture and legal-review sources aligned | Verify live Supabase settings and complete operator/legal publication requirements |
| Social OAuth claims | Feature flag confirmed disabled | Configure and verify providers before advertising availability |
| Regression and export workflows | Playwright and source/build suites in CI; Chromium, WebKit and Firefox review/export runs | Require green CI and inspect failure logs if any |

## Required manual visual matrix

- Desktop: 1440 × 900 and 1280 × 800.
- Tablet: 1024 × 768 and 768 × 1024.
- Phone: 390 × 844 and 375 × 667.
- Phone landscape: 844 × 390.
- Editor themes: day and night.
- Browsers: Chromium, WebKit/Safari, Firefox for browser review/export coverage; full component suite remains Chromium-only.
- States: initial load, normal use, selected/active, empty, validation/error, dialogs/popovers, keyboard focus, and reduced motion.

Record screenshots and actionable defects with component/file references. Physical-device checks are still required for iOS Safari safe areas, keyboard behavior, and touch ergonomics.

## Implementation order

1. Confirm the production entry and establish reproducible browser/screenshot baselines.
2. Resolve auth/sync and privacy/legal inconsistencies before publishing account claims.
3. Define shared brand tokens and component-state rules.
4. Refine first-use/editor hierarchy, then responsive and accessibility defects.
5. Consolidate CSS only where screenshot and regression evidence proves parity.
6. Run all source, build, Chromium, WebKit and Firefox checks; review the production output.
7. Update this register with actual evidence and unresolved limitations.

## Guardrails

- Keep work isolated on this branch until verification is complete.
- Do not hand-edit generated `apps/web/editor.html`, `apps/web/index.html`, or hashed assets.
- Do not rewrite renderers, lyric engines, media handling, or export internals as part of a visual pass.
- Preserve the Find Your Song carousel and working editor controls.
- Do not mark a checklist item complete without evidence from its relevant rendered state or automated test.
