# Brand assets

Kefe Studio uses the **official KEFE artwork** — the wordmark, the square app mark and the
installable-app icons. Nothing here is redrawn, recoloured, re-lettered or generated.

## Provenance

The files in `public/brand/` are byte-for-byte copies of the previous web implementation's
`apps/web/app/brand/` directory (branch `main`, commit `4ac4d4a`, before the Studio replacement). MD5 checksums are asserted by
`tests/brand.test.tsx`, so an accidental edit or re-export fails the test suite.

| File | MD5 | Use |
| --- | --- | --- |
| `favicon.svg` | `2c8683f9fbc561a0d5eb54c54741209a` | Browser icon, collapsed sidebar mark, SVG manifest icon |
| `logo.svg` | `4ba2f681c66bdf41a6be3e5dd3baf9a4` | Wordmark on light surfaces (black + `#3070D0`) |
| `logo-light.svg` | `3b1bc0cc5ce5a1dff4f2a65096b33787` | Wordmark on dark surfaces (`#F4F4F6` + `#3070D0`) |
| `icon-192.png` | `beffaf513e433554129e416a3aa206b6` | PWA icon, 192 × 192 |
| `icon-512.png` | `d0f6fec259e0f7d9485b975fbfa0afc9` | PWA icon, 512 × 512 |
| `icon-maskable-512.png` | `5e93e7595999552b379bef5da528811f` | Maskable PWA icon, 512 × 512 |
| `apple-touch-icon.png` | `a339ec5a9c42bf07cc5665c8d7183941` | iOS home-screen icon, 180 × 180 |

The official palette appears only inside the artwork: cream tile `#F6F6F3`, black letterforms,
off-white wordmark `#F4F4F6`, and the play triangle in KEFE blue `#3070D0`. The Studio UI keeps
its own accessible token palette (`src/design/tokens.css`); the logo blue is not used as an
interface accent, and the logo is never tinted to match a theme.

### Not shipped: `wordmark.svg`

The previous implementation's `wordmark.svg` is **invalid XML** — it opens one `<g>` element but
closes two, so parsers stop at `mismatched tag: line 6, column 4`. It cannot be used as-is, and
repairing it would mean altering an official asset, so it is deliberately omitted. The wordmark
lockup needed by the shell is the valid `logo.svg` / `logo-light.svg` pair. If upstream repairs the
file, copy it in and add its checksum to the test.

## Animated wordmark

The home page plays the supplied light/dark KEFE intros as its default wordmark. Sources:

| File | Use |
| --- | --- |
| `kefe-logo.jpg` | Supplied still master (1170 × 600); the UI uses the vector equivalent below |
| `kefe-animated-light.gif` / `kefe-animated-dark.gif` | Provided intros, cropped vertically and resized to 560 × 146 for the web |
| `kefe-animated-light.webp` / `kefe-animated-dark.webp` | Transparent animated derivatives of the same frames, served first; the GIF is the `<picture>` fallback |

The animation is decoded from the supplied GIFs; no motion is invented. `KefeAnimatedLogo` picks the
light or dark variant from the theme, and falls back to the static vector wordmark when reduced
motion is on or both animation files fail. The static wordmark, favicon and app icons remain the
official vector artwork — the supplied still is the same lockup, so it is not replaced with a raster.

## Where it is used

- `index.html` links `/brand/favicon.svg`, the 180 px Apple touch icon and `/manifest.webmanifest`.
- `public/manifest.webmanifest` declares "Kefe Studio", a standalone display mode, and all four
  icons (two any-purpose PNGs, one maskable PNG, one SVG). `tests/brand.test.tsx` checks that every
  icon exists and that the PNG dimensions match the declared `sizes`.
- `src/app/shell/KefeLogo.tsx` renders the wordmark in the sidebar lockup next to the word
  "Studio". Both colourways are in the DOM and swapped by `[data-theme]` in `src/design/globals.css`,
  so the correct artwork is painted before React mounts. The images are `aria-hidden`; the home
  button carries the accessible name "Kefe Studio home".
- When the sidebar is collapsed, the square app mark stands in for the wordmark at 28 px.
- UI icons are the **Lucide** set, the same icon library the product's `app/ui/icons.js` registry
  renders. Studio imports `lucide-react` and sets a 1.8 stroke weight in `globals.css` to match the
  upstream renderer's optical weight. No custom or substituted icon set is used.

## Rules

- Keep the intrinsic aspect ratio (wordmark 1162 × 440; app mark 1:1). Set a height and let the
  width follow.
- Do not recolour, outline, add shadows to, crop or rotate the artwork.
- Use the wordmark when the product name is needed; use the square mark only where a compact icon
  is required (collapsed sidebar, favicon, installable app).
- Do not place the wordmark on a background that removes the contrast of the black or off-white
  letterforms; the two colourways exist for exactly that reason.
