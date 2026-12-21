# Third-party notices

The root `LICENSE` (MIT) covers KEFE-authored code and documentation. It does not relicense
third-party software, fonts, artwork, trademarks or network services.

## Runtime dependencies

| Package | Licence |
| --- | --- |
| React, React DOM | MIT |
| Radix UI primitives (`@radix-ui/react-*`) | MIT |
| `class-variance-authority` | Apache License 2.0 |
| `clsx` | MIT |
| `tailwind-merge` | MIT |
| `lucide-react` | ISC |

The production bundle contains these packages via the versions pinned in `package-lock.json`.
Their full licence texts are published with each package in `node_modules` after `npm ci`.

## Build and test tooling

Vite, Vitest, TypeScript, ESLint, Tailwind CSS, Playwright, Testing Library, jsdom and
`fake-indexeddb` are development-only dependencies and retain their own licences (MIT or
Apache-2.0). They are not part of the deployed bundle except for the compiled output of Vite
and Tailwind.

## Fonts

Typefaces are requested from **Google Fonts** at runtime; font files are not redistributed in this
repository. Each family keeps its upstream licence (generally the SIL Open Font License 1.1, with
some Apache-2.0 families such as Caveat Brush and Permanent Marker). Offline, the app falls back to
system fonts. See <https://fonts.google.com/> for per-family licence text.

## Network services

- **LRCLIB** (`lrclib.net`) — optional synced-lyrics lookup. Only the track title and artist are
  sent; lyrics remain the property of their owners and are used under LRCLIB's terms.
- **Pexels** — stock-footage entries are reviewed search links that open in a new tab. No clips are
  bundled or downloaded by the app.

## Brand artwork

The KEFE wordmark and app icons in `public/brand/` are official KEFE artwork, copied byte-for-byte
from the previous implementation and not redrawn. They are trademarks of their owner and are not
licensed for reuse by the MIT licence.
