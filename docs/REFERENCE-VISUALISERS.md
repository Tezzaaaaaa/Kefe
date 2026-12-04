# GIF-based reference visualisers

The Visualisers gallery includes **Prismatic Orb**, **Chrome Tiles**, **Kaleido Tunnel**, **Caustic Waves**, and **Cobalt Bloom**, alongside Chromatic Orb and Lattice Drive.

These are **lossless playback-based visualisers**, not procedural shader approximations. They preserve the supplied GIFs' geometry, textures, colours, motion, baked-in marks, original resolution and 40 ms frame durations:

| Scene | Source file supplied by the user | Size | Frames | Loop |
| --- | --- | --- | --- | --- |
| Prismatic Orb | `66B0BD1D-311A-4696-85C7-0CB9954FFE8E.gif` | 500 × 500 | 24 | 0.96 s |
| Chrome Tiles | `CE2BBF28-4C75-429E-921F-148B93E09C6E.gif` | 362 × 640 | 120 | 4.80 s |
| Kaleido Tunnel | `E70CF967-2C47-43FC-98C3-FC22CF68C4A3.gif` | 540 × 540 | 24 | 0.96 s |
| Caustic Waves | `7D6BBD70-E064-41E7-A480-E30B3FC84ED7.gif` | 500 × 500 | 72 | 2.88 s |
| Cobalt Bloom | `4D394894-C3B1-419D-A3CD-481C9F731F99.gif` | 500 × 500 | 24 | 0.96 s |

## Controls

- **Audio response**: shared KEFE FFT bass gently pulses scale (up to 2.5% at normal sensitivity); mids/highs lift brightness. No new audio graph or microphone permission is used. Pausing audio releases the response to neutral.
- **Playback speed**: 0.25–2×, default 1×. With a loaded track, animation phase follows media time, including pause, seek and clips; without a track the original animation loops as a preview.
- **Framing**: Original fits the entire source on black without stretching; Fill crops to the project aspect ratio. The original resolution still limits sharpness when enlarged.
- **Reference motion**: resets audio response to zero, speed to 1× and framing to Original. This preserves the reference animation without audio transformations. The source remains animated even with reduced-motion enabled; that preference suppresses the additional bass zoom.

Audio-reactive mode intentionally adds small changes to the reference. Use Reference motion for an unmodified comparison. The square/portrait references cannot fill every export ratio without cropping or letterboxing.

Settings are saved per scene. Selection and power use the existing project-persistence/gallery system. Only the selected, powered scene runs. Switching away releases its canvas backing store and decoded sheet references.

## Assets and export

`apps/web/app/visualiser/references/` contains lossless WebP atlases (8 frames each), posters and a manifest with original SHA-256 hashes and per-frame durations. Approximately 22 MB on disk; the runtime retains at most three sheets per active scene (about 24 MB of pixel data), rather than decoding all 264 full frames at once. The original GIF files are not duplicated in the repository.

The preview uses KEFE's managed render scheduler. Offline export explicitly awaits `prepareFrame(mediaTime)` after updating the shared offline spectrum, so it never relies on the wall-clock playback of an animated `<img>`. Audio state resets for each export attempt; sheet loads fail visibly and can be retried. The existing compositor, framing gestures and real-time export fallback use the same canvas.

To regenerate the assets from the original uploads (Pillow is a build-time tool, not an application dependency):

```sh
python -m pip install Pillow
python apps/web/scripts/prepare-reference-visualisers.py /path/to/original/gifs
```

The generator resolves GIF disposal/compositing and checks every encoded atlas pixel against the composited source. Browser regressions compare all 264 rendered frames pixel-for-pixel at native size, verify frame boundaries and looping, exercise desktop/mobile gallery registration, bounded caching and deterministic offline spectrum response, and encode an actual WebM with audio.

```sh
pnpm check
pnpm --filter @kefe/web exec playwright install --with-deps chromium
pnpm --filter @kefe/web exec node scripts/browser-reference-motion.cjs
```

## Media provenance

These animations were supplied by the user as implementation references. The uploads did not specify their original author or a redistribution licence. Embedded marks are preserved; no ownership or MIT licence for this media is inferred. Confirm the necessary media rights before public distribution. The source filenames and hashes are recorded in `manifest.json`.
