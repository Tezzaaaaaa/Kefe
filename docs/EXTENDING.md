# Extending Kefe Studio

Everything below is additive: new content registers itself; the shell, persistence and export
pipeline do not need to change. All examples assume TypeScript strictness is on (it is) and that
`npm run check` passes before you call it done.

## Add a lyric treatment

1. Create the renderer next to its peers, e.g. `src/features/effects/renderers/mine.ts`:

```ts
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { drawBlock, prepareLine } from '../shared';

export const STENCIL: LyricRenderer = {
  kind: 'lyric',
  id: 'stencil',
  name: 'Stencil',
  description: 'Hard-edged stencil lettering with a stepped reveal.',
  category: 'Editorial',
  controls: [
    { key: 'spacing', label: 'Blade gap', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.2 },
    { key: 'invert', label: 'Invert fill', type: 'switch', default: false },
  ],
  defaultConfig: { spacing: 0.2, invert: false },
  draw(frame: LyricFrame) {
    const prepared = prepareLine(frame, { maxWidthFraction: 0.82, maxLines: 3 });
    if (!prepared.visible) return;
    // draw with frame.ctx; use frame.typography, frame.line.progress, frame.audio
    drawBlock(frame, prepared, { align: 'center' });
  },
};
```

2. Register it in `src/features/registry.ts` (append to `CORE_EFFECTS`/`EDITORIAL_EFFECTS`, or add a
   new array). The editor, library and migration defaults pick it up automatically.
3. Rules the tests enforce (`tests/registry.test.ts`):
   - `id` unique, `kind: 'lyric'`, real `name`/`description`/`category`;
   - **every control's `default` must equal the matching `defaultConfig` value** — the inspector is
     generated from controls, so a mismatch means a config that never saves;
   - sliders declare numeric `min`/`max`; selects declare `options`;
   - `draw` must not throw for: first/last frame, empty text, upcoming, no lyrics, very long lines,
     reduced motion, or a loud analyser.
4. Use `frame.reduceMotion` to damp movement, and `frame.audio` rather than any global state.

## Add a GSAP treatment

Treatments in `src/features/effects/renderers/gsap/` are choreographed with GSAP timelines. `type.ts`
splits the line into letters, words or rows, `timeline.ts` builds and seeks the timeline, and
`treatment()` in `treatments.ts` adds the category, the line timing and the reduced-motion fade. A
complete one, to add to `treatments.ts` and its `GSAP_EFFECTS` list:

```ts
const dominoes = treatment({
  id: 'gsap-dominoes',
  name: 'Dominoes',
  description: 'Letters tip upright one after another.',
  controls: [
    { key: 'enter', label: 'Entrance', type: 'slider', min: 0.4, max: 3, step: 0.1, default: 1.2, format: seconds, hint: SHORTENED },
  ],
  play(cue) {
    const block = layoutType(cue.frame, 'letters');
    if (!block) return;
    const spans = fitSpans(cue.total, readNumber(cue.config, 'enter', 1.2), 0.4);
    const count = block.units.length;

    const { timeline, parts } = choreograph(keyOf('dominoes', count, cue.total, spans.enter), (tl) => {
      const letters = block.units.map(() => ({ rotation: -90, alpha: 0 }));
      const spread = spans.enter * 0.6;
      const stagger = delays(count, spread, 'start');
      tl.to(letters, { rotation: 0, duration: spans.enter - spread, ease: 'back.out', stagger }, 0);
      tl.to(letters, { alpha: 1, duration: 0.1 * spans.pace, stagger }, 0);
      tl.to(letters, { alpha: 0, duration: spans.exit }, spans.exitAt);
      return letters;
    });
    timeline.time(cue.time, true);

    castShadow(cue.frame, block.size);
    block.units.forEach((unit, index) => {
      drawUnit(cue.ctx, block.size, unit, { ...REST, ...parts[index]! }, cue.color, 0);
    });
  },
});
```

A frame must depend only on the time it is given, because playback, scrubbing, posters and the
recorder share it. So:

- Animate plain objects inside `choreograph`, seek with `timeline.time(...)`, then draw. Never start
  a free-running `gsap.to(...)`, and leave out plugins that need the DOM.
- Put everything the build reads into `keyOf(...)`. A forgotten value shows up as a stale frame.
- Never let two tweens drive one property at the same moment; the result would depend on the
  direction of the seek.
- Order pieces with `delays(...)`. GSAP's own `from: 'random'` differs on every build.
- For pieces by the hundred, take `delays` and `easing` without a timeline, as Mosaic does.

`tests/gsap-treatments.test.ts` picks up every treatment in the category and checks, at each
control's extremes, that a frame depends on nothing but its time and inputs. Add the id to its list,
and update the count in `tests/suite-integration.test.tsx`.

## Add a background or visualiser

Same pattern with `kind: 'background' | 'visualiser'` in
`src/features/backgrounds/renderers.ts`, `src/features/visualisers/renderers.ts` and
`src/features/visualisers/scenes.ts`. Signature treatments live in
`src/features/effects/renderers/signature.ts`. Backgrounds draw
under everything; visualisers draw above the backdrop and below the type. Check the catalogue test:
every registered background except `project-video` must be reachable from the footage library, so
add a `procedural(...)` entry in `src/features/backgrounds/footageCatalog.ts` (bundled clips use
`bundledLoop(...)`, which points at the `motion-loop` background and the files under
`public/footage/loops/`):

```ts
procedural(
  'assets-stencil',
  'assets',
  'Minimal textures',
  'Stencil Field',
  'Cut-paper geometry with a slow parallax drift. Rendered locally.',
  'stencil-bg', // must match the background id
),
```

External entries use `external(id, section, category, title, searchTerm, description, options)` and
must remain honest: a Pexels **search** URL, the licence line, and no invented file size, duration
or download endpoint. Never add bundled stock media.

Bundled live pages are one self-contained HTML file each in `public/footage/pages/`, listed with a
`kind: 'page'` entry (a `pageSlug`; `pageMediaUrl(slug)` builds the base-aware link). They open
full screen in a new tab and are honest about it — never give them a `presetId`, and keep the
detail view's note that they do not apply as an in-project background.

## Add an editor step

1. Extend `EditorStep` in `src/features/editor/EditorContext.tsx`.
2. Add the step definition (id, label, short label, description, icon) to `STEPS` in
   `EditorPage.tsx`; the step rail and inspector navigation are generated from it.
3. Create `src/features/editor/steps/MyStep.tsx` using `useEditor()` for `project`, `patch`, `clock`,
   `seek`, `video`, `repository` and `setStep`.
4. Render it in the editor's step switch. Keep controls functional: no placeholder buttons.
5. Add coverage in `tests/app.test.tsx` style (navigate to the step, exercise one real interaction).

## Change the schema

1. Bump `PROJECT_SCHEMA_VERSION` in `src/domain/project.ts` and add the field with a default.
2. Extend `migrateProject` in `src/domain/migrations.ts`. Treat missing values as legacy, clamp
   numbers, validate enums, and never throw for an old-but-valid document.
3. If the change cannot be represented losslessly in an old build, keep refusing newer versions —
   the repository relies on that to avoid destroying newer work.
4. Add a case to `tests/migrations.test.ts` for both the upgrade and a malformed value, and make
   sure `tests/repository.test.ts` still round-trips through IndexedDB.

## Add a typeface

1. Add the family to `src/features/typography/fonts.ts` with a CSS stack and, if it is a Google font,
   add it to the stylesheet link in `index.html`.
2. Font files are not vendored; the stack must degrade sensibly offline.
3. Check `nearestWeight` behaviour for the weights you expose.

## Exchanging projects with other tools

The stable integration surface is the project document / backup format:

```jsonc
{
  "format": "kefe-studio-project",
  "schemaVersion": 2,
  "exportedAt": "2026-12-20T00:00:00.000Z",
  "project": { /* ProjectDocument, media: null */ },
  "note": "Media files are not included..."
}
```

`importProjectBackup` accepts either that envelope or a bare `ProjectDocument`, migrates it, and
always creates a **new** project with a "(restored)" suffix; media must be re-imported. Build any
external bridge against this documented shape rather than reaching into `src/` internals or the
IndexedDB schema.

## House rules

- One-way dependencies (`features → engine/domain/data → lib`); never import a feature from the
  engine or from `design`.
- Every visible control must do something real. If a capability is missing, explain it in the UI.
- No invented media, licences, durations, availability or performance numbers.
- Run `npm run check`; do not relax a test or a type to make it pass.
