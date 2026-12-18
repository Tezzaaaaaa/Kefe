# KEFE site-wide design audit

**Date:** 2026-12-18  
**Branch:** `audit/accessibility-firefox-docs`  
**Baseline:** `main` at `acb1eaaa7318c1ccc996c2b93f3d6481081b9933`  
**Status:** source, build, Chromium component, and Chromium/WebKit/Firefox review/export checks passed on the previous verified head. The latest legal-publication hardening changes are being retested. Eighteen responsive/theme/page screenshots are captured for published pages; unreviewed legal drafts are now excluded from production output. Open items requiring live Supabase operator information, physical iOS hardware, or assistive-technology testing are explicitly listed below.

## Audit method

Reviewed the actual production entry points, source ownership, account/privacy claims, responsive browser evidence, and CI screenshots. Used the [Checklist Design](https://www.checklist.design/) principles and WCAG 2.2 AA as review criteria. Automated layout assertions and a shadcn/Radix component wrapper are not proof of accessible rendered behavior.

## Actual production surfaces

- **Published entry point:** `apps/web/index.html`; redirects to `editor.html`. KEFE currently opens directly into the editor, not a marketing homepage.
- **Editor:** `apps/web/editor.source.html`; generated `editor.html` and bundled assets must not be hand-edited.
- **Additional published pages:** `launch-manifesto.html`, `apple-lyrics-standalone.html`, `legal/privacy.html`, and `legal/terms.html`.
- **Dormant landing experiment:** `apps/web/app/landing/landing.js` and `landing.css` are not referenced by the production entry/build inputs found during this audit. They are not the live landing page.
- **Editor surfaces:** shell, six-step flow, preview, timeline, workspace panels, toolbar, dialogs, settings, uploads, lyrics, visualiser/background pickers, account UI, and export.
- **Platform behavior:** PWA metadata, responsive layout, keyboard/focus, reduced motion, day/night themes, and small-screen/landscape behavior.

## Findings

### P0 — Release correctness

1. **Authentication is not project sync.** `apps/web/beui-src/shadcn-login.js` uses Supabase Auth for email/password sign-up and sign-in. The profile migration creates an RLS-protected profile table. Social OAuth is disabled (`SOCIAL_AUTH_ENABLED = false`). No project/media sync implementation or Supabase project-storage calls were found. The misleading “Sign in to sync” promise was removed and a regression assertion protects the “Project sync is not available yet” disclosure.
2. **Legal draft publication — production gate implemented, content still incomplete.** The privacy and terms drafts contain operator/contact/date placeholders and are not legal-approved. They are now excluded from Vite production inputs and the static-copy step; the publish workflow removes the previously generated public copies from Pages. A build regression fails if either draft appears in production output. Draft source remains under `apps/web/legal-src/` for local review. They must not be re-enabled until operator details, deployed Supabase settings, email-confirmation behaviour, retention/deletion controls, account-deletion process, exact data flows, and legal review are complete.
3. **Social sign-in is not available.** Google/Apple sign-in code is behind a false feature flag. Do not imply those providers can currently be used.
4. **Account claims require deployment verification.** Repository code alone cannot establish the live Supabase project's region, confirmation configuration, retention, deletion, or operational controls. Do not publish claims about these until verified by the operator.

### P1 — Design-system and information architecture

1. **Editor-first entry needs a deliberate first-run explanation.** The production entry opens directly into the editor. The initial state does provide a clear “Add your song” action and upload area, but does not explain the product's broader purpose or distinguish local project/media handling from the optional cloud account. Add concise first-use context without making the editor feel like a marketing page.
2. **Launch-manifesto hero hierarchy is visually unstable.** The 1440px and 390px screenshots show oversized animated “LOST” lettering covering the supporting headline/statement. The intended kinetic typography can remain dramatic, but the supporting message must stay readable throughout the animation and at narrow widths. Review the complete animation, not just the captured frame, before changing its scale or timing.
3. **Launch-manifesto theme-token collision — fixed.** Shared editor CSS had overridden the manifesto's generic background token. The manifesto now uses isolated `--lm-*` tokens, and the browser evidence test asserts the dark canvas and readable brand colour.
4. **CSS ownership is fragmented.** `editor.source.html` loads a long ordered stack including `styles.css`, `layout-lock.css`, `mobile-steps.css`, `shadcn-theme.css`, `shadcn-complete.css`, `editor-flow.css`, and `shadcn-sidebar.css`. `layout-lock.css` is a final structural authority with important overrides. Avoid another catch-all override layer; map surfaces to one owner and consolidate only with parity tests.
5. **Brand consistency.** The editor uses neutral shadcn-style surfaces and KEFE crimson; the manifesto has a dark cinematic direction and blue accent. Align logo, type, crimson, icon language, focus, and motion without forcing identical layouts or visual density.
6. **Day/night parity is not fully audited.** Both themes were captured at all seven editor viewport sizes. Legal drafts are excluded from the production screenshot matrix. Screenshot capture does not verify every hover, pressed, selected, disabled, focus-visible, loading, empty, success, and error state. Rendered contrast measurements remain outstanding.

### P1 — Responsive and interaction

1. **Short landscape viewport hides task context.** At 844 × 390, the initial editor screenshot shows the top shell, preview, transport, and step icons, while the step labels/title/hint are below the captured first view. Confirm the stepper remains understandable and reachable in actual landscape use; avoid relying on icon-only meaning.
2. **Mobile content and sticky actions need interaction testing.** The 390 × 844 first screen places the upload area and song details near the fixed bottom action bar. Static screenshots cannot establish whether all fields remain reachable while scrolling or when the keyboard opens. Verify on-device.
3. **Viewport-locked editor.** The editor uses a `100dvh` frame with internal scrolling. Verify browser chrome, safe areas, zoom/text enlargement, virtual keyboard, and long settings content on actual iOS hardware.
4. **Preview and timeline.** Test portrait/landscape media, export aspect ratios, fullscreen entry/exit, touch gestures, transport controls, and safe-area insets on actual iOS hardware.
5. **Dialogs and popovers.** Verify focus trap/restore, Escape, outside click, scroll lock, collision handling, nested surfaces, and keyboard operation.
6. **Dynamic controls.** Lyrics rows, effect controls, suggestions, and carousel items are generated at runtime. Confirm bridges mount/unmount without losing labels, focus, or event listeners.

### P2 — Content, accessibility, and polish

1. **Standalone lyrics page uses sample content.** The captured page visibly shows “Song title”, “Artist”, and placeholder lyric copy. Ensure the route is clearly presented as a demo/template and not mistaken for a real saved project.
2. **Privacy/terms content status.** Draft labels and placeholders are visible in the captured legal pages. This is not a cosmetic issue; see the P0 publication blocker.
3. **Motion.** The manifesto and standalone lyrics page use prominent motion/blur effects. Verify `prefers-reduced-motion`, pause controls, and that meaning is not dependent on animation.
4. **Keyboard and assistive technology.** Check landmarks, accessible names, tab order, visible focus, status/error announcements, slider semantics, carousel operation, and zoom/reflow with screen readers and keyboard-only operation.
5. **Performance and media.** Build/asset checks pass, but runtime profiling, network waterfalls, WebGL fallback, and real-device media loading have not been measured.

## Screenshot visual review

CI captures 18 screenshots: seven editor viewports (1440 × 900, 1280 × 800, 1024 × 768, 768 × 1024, 390 × 844, 375 × 667, and 844 × 390) in day and night themes, plus desktop/mobile captures of the manifesto and standalone lyrics page. The screenshots were inspected for first-view hierarchy, clipping, responsive composition, and visible content. The review identified the manifesto hero overlap, short-landscape loss of step context, and publicly reachable legal draft placeholders described above.

The screenshots are static first-view evidence. They do not prove keyboard operation, scroll reachability, full animation behavior, focus management, assistive-technology output, or physical-device Safari behavior. The full CI artifact is attached to workflow run 50280793982. The legal draft pages are no longer included in published-page screenshots because they are excluded from production output.

## Automated coverage and evidence

The successful CI run for commit `64cdf779d92e375a3a4670b477630025ed3a7939` completed dependency installation, `pnpm check` (type/source/build/asset checks), the full Playwright browser suite, responsive screenshot capture, and artifact upload. Subsequent legal-publication changes are pending a fresh CI run. The browser matrix runs the full component suite in Chromium and review/export regressions in Chromium, WebKit, and Firefox. CodeQL completed with no new alerts in changed code. The evidence artifact contains 22 screenshots and the built site.

CodeRabbit's automated review was skipped because manual review is required for this OSS repository; it is not a passing code review. No physical iPhone, VoiceOver/NVDA, or measured WCAG contrast coverage is claimed.

## Checklist register

| Area | Evidence completed | Remaining work |
|---|---|---|
| Production entry and first-use flow | Entry/redirect inspected; first-view screenshots reviewed | Add concise first-use product/local-vs-cloud context |
| Editor information architecture | 14 editor screenshots across seven sizes and two themes | Verify interactive states and landscape task context |
| Brand identity and consistency | Theme/token sources and manifesto screenshots reviewed | Align shared tokens and repair manifesto message overlap |
| Typography and readability | Rendered desktop/mobile screenshots reviewed | Review animation states, text enlargement, and measured contrast |
| Colour and contrast | Day/night screenshots and token sources inspected | Measure WCAG 2.2 AA text, control, and focus contrast |
| Components and interaction states | Chromium component suite passed | Manually verify remaining state coverage |
| Forms, uploads, and validation | Existing lyric/media browser regressions passed | Test all empty/error/success states and keyboard reachability |
| Dialogs, popovers, and focus | Existing implementation and component tests inspected | Full keyboard/focus verification |
| Desktop responsive behavior | 1440 × 900 and 1280 × 800 screenshots captured | Review additional populated editor states |
| Tablet responsive behavior | 1024 × 768 and 768 × 1024 screenshots captured | Verify landscape/portrait interaction |
| Mobile portrait and landscape | 390 × 844, 375 × 667, and 844 × 390 screenshots captured | Real iOS safe-area/keyboard testing; stepper context in landscape |
| Keyboard and screen-reader behavior | Source and automated tests inspected | Full keyboard and assistive-technology pass |
| Reduced motion | Source/test inventory reviewed | Test every moving surface in reduced-motion mode |
| Performance and media loading | Build/asset checks passed | Runtime profiling and network waterfall |
| SEO, metadata, and content | Published routes captured; legal drafts excluded from production by build/publish gate | Complete legal drafts and legal review before re-enabling; review metadata and demo labeling |
| Authentication and sync claims | UI copy corrected; live project region, profile RLS/trigger, empty storage and health checks verified | Verify email-confirmation, SMTP, retention/deletion settings and complete operator/legal publication requirements |
| Social OAuth claims | Feature flag confirmed disabled | Configure and verify providers before advertising availability |
| Regression and export workflows | Chromium/WebKit/Firefox review/export; full CI passed | Maintain green CI on subsequent changes |

## Required manual visual matrix

- Desktop: 1440 × 900 and 1280 × 800.
- Tablet: 1024 × 768 and 768 × 1024.
- Phone: 390 × 844 and 375 × 667.
- Phone landscape: 844 × 390.
- Editor themes: day and night.
- Browsers: Chromium, WebKit/Safari, Firefox for review/export coverage; full component suite remains Chromium-only.
- States: initial load, normal use, selected/active, empty, validation/error, dialogs/popovers, keyboard focus, and reduced motion.

## Implementation order

1. Keep legal drafts excluded from production until operator identity/contact details and legal review are supplied; verify remaining Supabase Auth settings in the dashboard.
2. Refine the first-use editor explanation and short-landscape step context.
3. Repair the manifesto hero overlap without losing its intended kinetic design.
4. Complete interactive state, keyboard, reduced-motion, contrast, and real-device checks.
5. Consolidate CSS only where screenshot and regression evidence proves parity.
6. Re-run source, build, Chromium, WebKit, and Firefox checks after implementation.
7. Update this register with evidence and unresolved limitations.

## Guardrails

- Keep work isolated on this branch until verification is complete.
- Do not hand-edit generated `apps/web/editor.html`, `apps/web/index.html`, or hashed assets.
- Do not rewrite renderers, lyric engines, media handling, or export internals as part of a visual pass.
- Preserve the Find Your Song carousel and working editor controls.
- Do not mark a checklist item complete without evidence from its relevant rendered state or automated test.
