# shadcn migration status

KEFE's editor controls and surfaces are now shadcn/ui components: the classic
scripts still own state and events, and shadcn/ui (Radix) bridges hydrate or adopt
the native controls in place. The Find Your Song carousel remains excluded from component migration at the user's request. The contextual toolbar settings panel now uses the shadcn/ui Radix Popover for anchoring, collision handling, portal layering and dismissal; KEFE retains its existing settings-proxy content and state forwarding.
The editor remains a hybrid application: classic scripts own media, rendering, state and event lifecycles, while React/Radix shadcn/ui components progressively enhance and adopt interface controls. The older `shadcn-*` filenames and `data-slot` attributes are not by themselves evidence that a control is a shadcn component.
shadcn.io patterns use shadcn/ui primitives; the migrated components here are
adapted from shadcn/ui and use Radix UI.

## Migrated

- Editor and settings range sliders use the shadcn/ui Slider, with KEFE's colour
  tokens expressed in CSS instead of Tailwind. The bridge keeps the original
  inputs, events and settings API for the legacy editor. The playback timeline
  also uses Slider for seeking, with its original range retained as a backing API.
- Single-select controls in editor panels, including dynamically added lyric
  and effect controls, use shadcn/ui Select through a native-value bridge.
  Intentionally hidden backing selects and multiple selects are not replaced.
- Editor checkbox inputs (including lyric follow, embedded artwork, Slow Light
  auto-scenes and export review) use shadcn/ui Checkbox, bridged to their
  original inputs and events.
- Editor lyric, background, style and visualiser-gallery switches use shadcn/ui
  Switch, bridged to their existing state handlers. Hidden visualiser engine
  buttons remain backing controls.
- Workspace and section navigation use shadcn/ui Tabs, while the existing
  editor panel content remains in the legacy DOM. The visualiser gallery uses
  shadcn/ui Tabs, Card and Switch, delegating to its existing engine controls.
- The settings dialog uses shadcn/ui Dialog, Accordion, Button, Select, Switch
  and Slider, backed by the existing settings store. Export progress uses
  shadcn/ui Dialog, Progress and Button; the recorder remains unchanged.
- Playback transport and volume, export, header, lyric studio and lyric and
  background effect choice buttons, preview effect navigation, toolbar launcher and
  cluster buttons, lyric-style colour
  inputs and swatches, plus the lyric textarea and timing inputs, are hydrated
  as shadcn/ui Button, Textarea and
  Input without replacing the original native elements or listeners. The timing
  editor uses shadcn/ui Card; its dynamic rows are cleaned up and remounted when
  the editor rebuilds them.
- The toolbar popovers use shadcn/ui Slider for layer, text size, background
  darkness and safe-area controls, RadioGroup for segmented choices, Select for
  option menus, Checkbox for preferences, and Button/Input for their action,
  colour and nudge controls. The lyric panel exposes the complete style surface —
  outline width/colour, glow size/strength/colour, horizontal/vertical offsets,
  the colour-target segment with per-target colour inputs and hex entry, plus the
  style-reset and lyrics quick-action chips — all forwarding to the original
  style layer. The visualiser panel mirrors the selected engine's power switch,
  preset row and every tunable slider and writes edits back to the engine
  controls. Their popover shells remain custom.
- The standalone lyric demo uses shadcn/ui Accordion, Slider, Select, Checkbox,
  Button, Input and Textarea while retaining its renderer and native state.
- The privacy and terms pages use shadcn/ui Card and Alert; privacy also uses
  Table. Policy text and draft warnings remain available without JavaScript.
- Editor notifications use shadcn/ui Alert and Button while retaining the
  `window.kefeAlert` API, severity announcements and timed dismissal.
- Lyric display modes and alignment use shadcn/ui RadioGroup with the original
  controls as backing state, including the legacy toolbar and programmatic API.
  Autosave excludes regenerated lyric timing rows in new snapshots, while still
  accepting older version 1 snapshots.
- A catch-all Button bridge (`shadcn-button-bridge.js`) hydrates every remaining
  native editor button as shadcn/ui Button in place, including controls classic
  scripts create at runtime: the six-step flow (dots, Back/Next, preview toggle),
  lyric timing row and word actions, track suggestions, auto-sync, quick reel,
  background-carousel pick/nav, the lyrics tool bar, section disclosures and the
  resilience banner. Icon-only buttons also receive a real Radix Tooltip. The
  bridge skips controls owned by other bridges, unmounts cleanly when a button is
  removed, and re-hydrates buttons that are re-appended.
- Playback transport (play/restart) now carries Radix Tooltip alongside Button.
- Background-carousel power switches use shadcn/ui Switch through the same
  backing-button bridge as the editor and visualiser switches.
- The floating toolbar's panel popover shells are adopted into shadcn/ui (Radix)
  Popover (`shadcn-toolbar-popovers.js`): positioning, collision, portalling and
  the dismiss layer come from the component while the toolbar keeps its panel
  lifetime, focus restore and outside-pointer dismissal. The panel node, its
  `role="dialog"` and its controls are retained unchanged.
- The quick reel, background-carousel cards and lyrics tool bar carry shadcn/ui
  Card semantics; the step counter, carousel counter/kind chips and effect-search
  status are live shadcn/ui Badge; the suggestion loader is a real Radix Progress
  mirrored from the native fill (`shadcn-surfaces.js`).
- `app/ui/shadcn-complete.css` is the final design layer: display:contents
  component hosts, the new Card surfaces, Badge/Progress sizing, the Radix
  Popover toolbar shells, shadcn ScrollArea-style scrollbars and focus rings, all
  on the existing `--shad-*` tokens so day and night stay in parity.

## Remaining

- The Find Your Song carousel is still excluded from component migration at the
  user's request; its shell already uses Card, Badge and Button semantics.
- The standalone lyric demo still uses a custom preview and surrounding layout; its controls are already enhanced with shadcn/ui components.
- Desktop and mobile layout rhythm still belongs to the KEFE DOM
  (`layout-lock.css`, `mobile-steps.css`); it is now fully expressed in shadcn
  tokens and components rather than legacy chrome.
- For each migration, replace the implementation with the appropriate shadcn/ui
  or shadcn.io component, preserve the existing state/events until the editor
  logic can be decoupled, and test pointer, keyboard, focus, accessibility,
  mobile layout, dynamic controls and the production build. Do not count a
  restyled or tagged native control as a completed component migration.


## Current completion work

The contextual settings panel opened from the floating toolbar is now adopted into
the shared shadcn/ui Radix Popover. Radix owns its anchor positioning, viewport
collision handling, portal and dismiss layer. The original KEFE panel contents,
control proxies, source-event forwarding, project persistence and toolbar context
selection remain the source of truth. The browser regression suite now checks the
popover's viewport bounds and Escape dismissal at desktop and mobile viewports.

This is a focused migration step, not a claim that the entire editor is 100%
shadcn/ui. The remaining major work is the visual shell and layout: replace bespoke
toolbar chrome, stepper surfaces, panel/form wrappers and legacy visual treatments
with the corresponding shadcn/ui components while preserving the editor's fixed
viewport, six-step workflow and mobile preview layout. Each structural migration
must include keyboard/focus, touch, responsive, dynamic-control and production
build verification before it is considered complete.
