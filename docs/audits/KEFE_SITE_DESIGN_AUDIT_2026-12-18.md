# KEFE site-wide design audit

**Date:** 2026-12-18  
**Branch:** `design/sitewide-audit-2026-12-18`  
**Baseline:** current `main`  
**Status:** source-level audit in progress; visual/browser verification is still required before declaring the design pass complete.

## Audit method

Use [Checklist Design](https://www.checklist.design/) as the checklist source for pages, components, flows, content, and brand consistency. Apply its screen-by-screen and end-to-end approach to the public landing page and the editor. Supplement it with WCAG 2.2 AA checks and responsive/browser QA.

Do not treat the presence of a shadcn class, bridge, or data-slot attribute as proof that a component is implemented accessibly or behaves like the corresponding shadcn/ui primitive. Test the real rendered control and all of its states.

## Product surfaces in scope

- Public landing page: root `index.html` and `apps/web/app/landing/landing.js`.
- Editor source: `apps/web/editor.source.html` (published `editor.html` and built assets are generated; do not edit them directly).
- Editor shell, stepper, preview, timeline, workspace panels, toolbar, dialogs, settings, uploads, lyrics, visualiser/background pickers, and export.
- Standalone lyric demo and legal/privacy pages.
- Optional local profile and account-related messaging.
- PWA / small-screen presentation and reduced-motion behavior.

## Source-level findings

### P0 — Release gates / correctness

1. **Account and sync messaging is inconsistent with the implemented feature set.** `apps/web/beui-src/shadcn-login.js` uses Supabase Auth for email/password registration and sign-in, and the migration `supabase/migrations/20261213000100_kefe_profiles.sql` creates an RLS-protected profile table. Social sign-in is explicitly disabled (`SOCIAL_AUTH_ENABLED = false`). The account trigger says “Sign in to sync”, and the dialog promises profile/account sync across devices, but a repository search found no project/media sync implementation or Supabase project storage calls. Treat account authentication and project sync as separate capabilities; remove or qualify sync promises until the feature is implemented and verified.
2. **Privacy/legal copy is materially stale relative to authentication code.** `apps/web/legal-src/privacy.html` says there are no server accounts and describes only a device-local profile; `docs/ARCHITECTURE.md` and `docs/LEGAL-REVIEW.md` repeat the local-only account description. The privacy source is explicitly marked draft, contains operator/contact/date placeholders, and is `noindex`. It must be reconciled with Supabase Auth, profile metadata/table, email confirmation, authentication storage, and actual data flows before publication. Do not silently rewrite legal statements without confirming the deployed Supabase configuration and retention/deletion behavior.
3. **No complete rendered audit evidence yet.** The source files and existing test scripts can establish intended structure, but cannot establish actual visual quality, clipping, overlap, focus order, contrast in context, or device behavior. Capture a clean baseline at desktop, tablet, and phone sizes in both day and night themes before changing broad layout or theme rules.
4. **Preserve the native editor state and media pipeline.** The editor is still primarily native DOM and classic scripts with React/Radix enhancements. Keep existing `window.kefe*` APIs, native inputs/events, local persistence, upload/drop handling, lyric timing, visualiser renderers, and export behavior intact.

1. **No complete rendered audit evidence yet.** The source files and existing test scripts can establish intended structure, but cannot establish actual visual quality, clipping, overlap, focus order, contrast in context, or device behavior. Capture a clean baseline at desktop, tablet, and phone sizes in both day and night themes before changing broad layout or theme rules.
2. **Do not represent local profiles as cloud accounts.** `docs/ARCHITECTURE.md` says the optional profile is local-only and that server accounts/billing are not implemented. Any landing, login, or settings copy must match the real product capabilities.
3. **Preserve the native editor state and media pipeline.** The editor is still primarily native DOM and classic scripts with React/Radix enhancements. Keep existing `window.kefe*` APIs, native inputs/events, local persistence, upload/drop handling, lyric timing, visualiser renderers, and export behavior intact.

### P1 — High-priority design-system risks

1. **Multiple visual systems need reconciliation.** The landing page has its own visual direction and typography; the editor has a neutral shadcn-style dark/light theme with KEFE crimson as its primary accent. Define one brand-level palette, type scale, spacing scale, radii, elevation, motion, and icon rules, then map landing/editor-specific surfaces to those tokens rather than forcing identical layouts.
2. **Editor CSS ownership is fragmented.** `editor.source.html` loads a long ordered stylesheet stack, including `styles.css`, `layout-lock.css`, `mobile-steps.css`, `shadcn-theme.css`, `shadcn-complete.css`, `editor-flow.css`, and `shadcn-sidebar.css`. `layout-lock.css` explicitly uses structural `!important` rules as the final layout authority. Avoid adding another override layer; document ownership and consolidate only with screenshot and regression coverage.
3. **The landing and editor need a deliberate transition.** Check that logo treatment, primary crimson, typography, button language, focus styling, and motion feel like one product, while allowing the landing page to remain expressive and the editor to remain focused and utilitarian.
4. **Six-step editor density.** Audit the step header, workspace panel, toolbar, preview, timeline, and settings together. Ensure the current task is visually obvious, advanced controls are progressively disclosed, and the preview remains the dominant work surface without hiding essential actions.
5. **Day/night parity.** Check every component state in both themes: default, hover, pressed, selected, disabled, focus-visible, loading, empty, success, and error. Verify semantic colors and contrast rather than relying on appearance alone.

### P1 — Responsive and interaction risks

1. **Viewport-locked editor.** The editor uses a `100dvh` frame with hidden document overflow and internal workspace scrolling. Test short landscape viewports, browser chrome changes, iOS safe areas, zoom/text enlargement, virtual keyboard appearance, and long settings content.
2. **Mobile stepper.** At mobile breakpoints, the six labels/numbers are visually clipped and the progress rail becomes a sequence of bars. Verify accessible names, current-step announcement, touch target size, and whether users can identify each step without relying on colour.
3. **Preview and timeline.** Test portrait/landscape media, all export aspect ratios, fullscreen entry/exit, touch gestures, transport controls, and safe-area insets on iPhone.
4. **Popover/dialog behavior.** Verify collision handling, focus trap/restore, Escape, outside click, scroll locking, nested popovers, and keyboard operation.
5. **Dynamic controls.** Lyrics timing rows, effect controls, suggestions, and carousel items are generated at runtime. Verify that enhancement bridges mount/unmount cleanly and do not lose labels, focus, or event listeners.

### P2 — Landing page, content, and polish

1. **Five-second comprehension.** The hero should quickly answer what KEFE does, who it is for, and what action to take. The primary CTA should lead to the editor; supporting copy should not overstate cloud or AI capabilities.
2. **Product proof.** Check that example animations and lyric treatments demonstrate actual editor output, remain legible, have poster fallbacks, and do not compete with the primary message.
3. **Motion.** Keep the motion pause control, honor `prefers-reduced-motion`, pause off-screen/inactive animations where practical, and avoid motion that blocks reading or interaction.
4. **Content hierarchy.** Review heading order, line length, section rhythm, link labels, footer, metadata, favicon, and page titles across all public pages.
5. **Media quality/performance.** Audit image/video dimensions, formats, lazy loading, poster frames, font loading, WebGL fallback, and total page weight.

## Checklist register

| Area | Source review | Rendered review | Status |
|---|---|---|---|
| Brand identity and consistency | Partial | Not run | Open |
| Landing page hierarchy and CTA | Partial | Not run | Open |
| Editor information architecture | Partial | Not run | Open |
| Typography and readability | Partial | Not run | Open |
| Colour and contrast (WCAG) | Not measured | Not run | Open |
| Components and interaction states | Partial | Not run | Open |
| Forms, uploads, and validation | Not run | Not run | Open |
| Dialogs, popovers, and focus management | Partial | Not run | Open |
| Desktop responsive behavior | Partial | Not run | Open |
| Tablet responsive behavior | Not run | Not run | Open |
| Mobile portrait and landscape | Partial | Not run | Open |
| Keyboard and screen-reader behavior | Not measured | Not run | Open |
| Reduced motion | Partial | Not run | Open |
| Performance and media loading | Not measured | Not run | Open |
| SEO, metadata, and content | Partial | Not run | Open |
| Authentication, profile, and sync messaging | Source-confirmed; UI promises cross-device sync without project-sync code found; social OAuth disabled | Not run | P0 — reconcile product copy and privacy disclosures |
| Regression and export workflows | Test inventory only | Not run | Open |

## Required browser matrix

Capture and review the public landing page and editor in each applicable combination:

- Desktop: 1440 × 900 and 1280 × 800.
- Tablet: 1024 × 768 and 768 × 1024.
- Phone: 390 × 844 and 375 × 667.
- Phone landscape: 844 × 390.
- Editor themes: day and night.
- Browser checks: Chromium, WebKit/Safari, and Firefox where supported.

For each screen, inspect initial load, normal use, selected/active states, empty states, errors, dialogs/popovers, keyboard focus, and reduced motion. Record screenshots and actionable defects with file/component references.

## Implementation order

1. Establish screenshot and functional baselines before broad visual changes.
2. Define and document canonical brand/design tokens and component states.
3. Refine the landing page and editor shell to share the brand system.
4. Correct the highest-impact hierarchy, density, spacing, responsive, and accessibility defects.
5. Consolidate duplicated/overridden CSS only when visual and functional tests prove parity.
6. Run the complete test/build suite and browser matrix; review generated production output.
7. Update this register with evidence, resolved items, and remaining limitations.

## Guardrails

- Work on this branch; do not modify `main` directly.
- Do not hand-edit generated `apps/web/editor.html` or hashed assets.
- Do not rewrite renderers, lyric engines, media handling, or export internals as part of a visual pass.
- Do not remove the Find Your Song carousel or replace working editor controls just to make the component inventory look more uniform.
- Do not claim a checklist item is complete without evidence from its relevant rendered state or automated test.
