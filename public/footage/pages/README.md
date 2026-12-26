# Bundled live pages

Four standalone interactive visuals that ship with Kefe Studio. They appear in
the Footage library's **Live pages** section and open full screen in a new tab
through `pageMediaUrl(slug)` in `src/features/backgrounds/footageCatalog.ts`.

| Page | Slug | What it is |
| --- | --- | --- |
| TC-90 Hi-Fi | `tc-90-hi-fi` | Vintage hi-fi music player and audio visualiser with a working turntable, album art, spectrum and VU meters. Upload audio or use the built-in demo groove. |
| Fale night and day | `fale-night-day` | WebGL motion wallpaper of a Samoan fale that follows the real clock — daylight, thunderstorm rain, drifting clouds and a candlelit night. Silent, with on-page controls for rain, sky location and time preview. |
| To Sua visualiser | `to-sua-visualiser` | Full-screen audio-reactive screen saver built from a photograph of the To Sua Ocean Trench in Samoa. Foliage sways, the pool ripples, and the camera drifts to a built-in demo track, microphone or tab audio. |
| KEFE Players | `kefe-players` | Three music-player skins — Vinyl, Walkman and Neu — with transport controls, volume and drag-and-drop playback of audio files you provide. |

## Notes

- Every Footage library card embeds a **live example** of its page — the real
  HTML file, lazy-loaded and decorative (pointer events pass through); the
  "Open live page" link is where you go to interact. With reduced motion
  enabled, cards fall back to a static labelled tile.
- Each page is a single self-contained HTML file: styles, scripts and imagery
  are embedded, so nothing extra is fetched at runtime. Outbound links inside
  the pages are credits or searches, opened only when you click them.
- Live pages are **not** canvas backgrounds: they cannot be applied to a
  project or exported with a composition. The library's detail view says so
  explicitly.
- Filenames are lowercase kebab-case and match the catalogue slug; the
  catalogue references pages by slug only, so renaming a file means updating
  its `pageSlug` in `footageCatalog.ts`.

## Licence

Original work created for Kefe Studio. No third-party footage is bundled; the
photograph embedded in the To Sua page is attribution-credited on the page
itself.
