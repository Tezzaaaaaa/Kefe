# Third-party notices

The root `LICENSE` (MIT) covers KEFE-authored code and documentation. It does not relicense
third-party software, fonts, artwork, trademarks or network services.

## Bundled fonts

All typefaces are **self-hosted**: the `.woff2`/`.otf`/`.ttf` files ship in `src/assets/fonts/`
with their upstream licence text beside them, and `src/design/fonts.css` declares each face once.
No font is requested from a third-party CDN at runtime.

Only SIL Open Font License 1.1, Apache-2.0 and CC0 1.0 families are bundled — no personal-use,
demo or trial cuts. The default source is **Google Fonts** (`https://fonts.google.com/`), files vendored
from the official Fontsource builds of that catalogue; **Velvetyne Type Foundry**
(`https://velvetyne.fr/`) and **The League of Moveable Type**
(`https://www.theleagueofmoveabletype.com/`) contribute their own designs on top of it, as does
**Typodermic Fonts** (`https://typodermicfonts.com/public-domain/`).

The full family-by-family table — foundry, licence, weights, subsets and how each face is loaded —
is generated into [`docs/FONTS.md`](docs/FONTS.md) by `npm run fonts:sync` and verified by
`npm run fonts:audit`.

### Typodermic public-domain faces (CC0 1.0)

Fourteen Typodermic families ship under the CC0 1.0 Universal public-domain dedication: Blue
Highway, Anklepants, Mesmerize, 1980 Portable, 256 Bytes, Adriator, Angerpoise Lampshade, Manbow
Solid, Mango, Metal Lord, Minisystem, Neuropol, 6809 Chargen and NK57 Monospace.

"To the extent possible under law, Raymond Larabie has waived all copyright and related or
neighboring rights to the fonts in this archive. This work is published from: Japan." — from the
licence document shipped with the official public-domain package. No attribution is required;
Kefe credits the foundry anyway. The files were converted losslessly to WOFF2 from the OTF release
in that package; regenerate them with `npm run fonts:vendor:typodermic`.

Two further families are committed as their own files rather than through Fontsource:

- **Techna Sans** by Carl Enlund (SIL OFL 1.1) — `src/assets/fonts/techna-sans/`, used by the
  LyricFX treatments.
- **Risaltyp** by gluk (SIL OFL 1.1 with Reserved Font Name Risaltyp) —
  `src/assets/fonts/risaltyp/`, used by the Riso Skate treatment.

The standalone player pages under `public/footage/pages/` (TC-90 Hi-Fi and the visualisers) are
iframed on demand and keep their own stylesheets; they self-host copies of Inter and IBM Plex Mono
in `public/footage/pages/fonts/` under the same OFL-1.1 terms, so no page in the repository reaches
for a font CDN.

The Fontshare families (Satoshi, Clash Display, Cabinet Grotesk, Chillax, Ranade) are **not**
shipped: they are closed-source under the ITF Free Font License, which forbids redistributing the
files and forbids offering them as selectable fonts in a design tool such as this one. The picker
ids still resolve to licence-clean replacements (see `docs/FONTS.md`).

## Runtime dependencies

| Package | Licence |
| --- | --- |
| React, React DOM | MIT |
| Radix UI primitives (`@radix-ui/react-*`) | MIT |
| `class-variance-authority` | Apache License 2.0 |
| `clsx` | MIT |
| `tailwind-merge` | MIT |
| `lucide-react` | ISC |
| GSAP (`gsap`) | GSAP Standard "no charge" licence — **not** MIT, see below |

The production bundle contains these packages via the versions pinned in `package-lock.json`.
Their full licence texts are published with each package in `node_modules` after `npm ci`; GSAP's
package only links to its licence.

### GSAP

Copyright 2008-2026, GreenSock. All rights reserved. Subject to the terms at
<https://gsap.com/standard-license>.

The lyric treatments in the GSAP category bundle GSAP's core with CustomEase, CustomBounce,
MotionPathPlugin and Physics2DPlugin, unmodified. KEFE's MIT licence does not extend to them: anyone
who reuses this repository has to meet GSAP's terms as well. Two of those terms matter most here
(read on 2026-12-22):

- **Use.** GSAP is free on any website, web application or digital interface, commercial ones
  included. Not permitted without written consent is "any implementation and/or use of GSAP Products
  in tools that allow users to build visual animations without code that encourages, induces, or
  materially assists in creating a solution that competes with Webflow's visual animation building
  capabilities". The licence FAQ welcomes visual tools that do not directly compete, and offers
  <https://gsap.com/contact> for anyone unsure which side they are on.
- **Notices.** They may not be removed, so `vite.config.ts` keeps licence comments in the production
  bundle.

## Build and test tooling

Vite, Vitest, TypeScript, ESLint, Tailwind CSS, Playwright, Testing Library, jsdom and
`fake-indexeddb` are development-only dependencies and retain their own licences (MIT or
Apache-2.0). They are not part of the deployed bundle except for the compiled output of Vite
and Tailwind.

## Network services

- **LRCLIB** (`lrclib.net`) — optional synced-lyrics lookup. Only the track title and artist are
  sent; lyrics remain the property of their owners and are used under LRCLIB's terms.
- **Pexels** — stock-footage entries are reviewed search links that open in a new tab. No clips are
  bundled or downloaded by the app.

## Brand artwork

The KEFE wordmark and app icons in `public/brand/` are official KEFE artwork, copied byte-for-byte
from the previous implementation and not redrawn. They are trademarks of their owner and are not
licensed for reuse by the MIT licence.
