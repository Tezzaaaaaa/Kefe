
## Locked editor rules (owner's decision, Dec 2026)

- The editor preview scrolls with the page. Never pin it (`sticky`/`fixed`) or lock the page to the viewport.
- There is no compact preview view. Do not add a preview size toggle back.
- `apps/web/scripts/smoke-editor-flow.mjs` and `browser-shadcn-tabs.cjs` enforce this. Change them only if the owner asks.
