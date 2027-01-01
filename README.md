# Kefe Studio

A browser-based studio for creating lyric videos, animated typography and audio-reactive visuals.

Build a composition from your music, shape the lyrics, layer visual treatments and visualisers, then export the finished video or a still.

## What you can make

- **Lyric videos** — timed lyrics, LRC/SRT import and export, typography controls and a library of animated treatments.
- **Visualisers** — audio-reactive scenes with live previews, adjustable settings and saved library ordering.
- **Backgrounds** — procedural visuals, supplied video loops and interactive live pages.
- **Music players** — TC-90 Hi-Fi and Motion Audio Visualiser.
- **Projects** — create, duplicate, organise, autosave, back up and restore compositions.
- **Export** — render video or save a PNG poster.

## Quick start

Requires Node.js 22.12.x and npm 10.

```bash
git clone https://github.com/Tezzaaaaaa/Kefe.git
cd Kefe
npm install
npm run dev
```

Open the local URL printed by Vite (normally [http://localhost:5173](http://localhost:5173)).

## Typography

Every typeface is self-hosted as a `.woff2` in `src/assets/fonts/` and declared once in the
generated `src/design/fonts.css` — no Google Fonts or Fontshare `<link>`, so there is no
third-party request, CORS surface or 404. Google Fonts is the default source, with Velvetyne Type
Foundry, The League of Moveable Type and Typodermic's CC0 public-domain collection added on top;
only SIL OFL 1.1, Apache-2.0 and CC0 1.0 families ship. Fonts are downloaded on demand (three core faces at first paint, everything else when a
treatment preview scrolls into view or you pick it), and every family carries a metric-matched
fallback so a swap never moves a line.

```bash
npm run fonts:sync    # vendor fonts + regenerate CSS, data and docs (after editing scripts/font-sources.json)
npm run fonts:audit   # fail on a non-commercial licence, missing file, duplicate face or external host
npm run fonts:vendor:typodermic   # refresh the CC0 public-domain faces from the official package
```

See [`docs/TYPOGRAPHY.md`](docs/TYPOGRAPHY.md) for the source policy and
[`docs/FONTS.md`](docs/FONTS.md) for the per-family licence table.

## Checks

```bash
npm run check
```

Run the browser tests separately:

```bash
npx playwright install chromium
npm run test:e2e
```

## How it works

Kefe runs locally in your browser. Projects, imported media, preferences and saved presets stay in the current browser profile; there is no Kefe account, cloud sync or application backend. Optional synced-lyric lookup uses [LRCLIB](https://lrclib.net/) and sends track search text only — never the audio file.

The editor uses one composition renderer for preview and export, keeping the finished output aligned with what you see while editing.

## Project layout

```
src/
  app/          App shell, routing and providers
  data/         Local project and media storage
  design/       Design tokens and UI primitives
  domain/       Project model and migrations
  engine/       Audio analysis and composition renderer
  features/     Editor, libraries, lyrics, media and export
public/         Brand assets and bundled media
docs/           Architecture, media and development notes
tests/          Unit, integration and accessibility tests
e2e/            Playwright browser tests
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Media support](docs/MEDIA-SUPPORT.md)
- [Adding renderers and features](docs/EXTENDING.md)
- [Brand assets](docs/BRAND.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## Licence

Kefe application source is MIT licensed. Third-party dependencies and assets retain their own terms; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
