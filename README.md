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
