# Media import support

Import is deliberately conservative: a file is stored only after the browser has proved it can read
it. Failures leave the existing composition media untouched.

## What is accepted

- **Audio**: MP3, WAV (16- and 24-bit), M4A/AAC, FLAC, OGG Vorbis, Opus, AIFF/AIF, and audio tracks
  inside WebM or MP4 containers.
- **Video**: MP4 (H.264/AAC), WebM (VP9/Opus) and MOV, imported as a visual background. The video's
  audio track is not used for playback or the visualiser.
- Files up to **250 MB**, and never an empty file.

The file is classified by MIME type first with an extension fallback. MP4 and WebM are ambiguous
containers, so if no usable video track can be read the import retries the same file as audio; this
also handles systems that label an audio-only file as `video/mp4` or `video/webm`.

## Browser codec support is the real limit

Web Audio's `decodeAudioData` only supports codecs the browser ships. Tested in Chromium 138
(Linux, headless) on 2026-12-21:

| Input | Result |
| --- | --- |
| WAV 16-bit / 24-bit | Imported as audio |
| MP3, M4A/AAC, FLAC, OGG Vorbis, Opus | Imported as audio |
| Audio-only MP4 (AAC) | Imported as audio (video probe falls back) |
| Audio-only WebM (Opus) | Imported as audio (video probe falls back) |
| MP4 H.264/AAC, WebM VP9/Opus | Imported as video |
| AIFF | Rejected by Chromium; Safari may decode it |
| ALAC in M4A | Rejected by Chromium; Safari may decode it |
| WMA | Rejected as unsupported |
| Empty, truncated or corrupt file | Rejected with a reason |

Other browsers and operating systems differ: Firefox often lacks AAC/M4A decoding, and Safari does
not decode OGG/Opus in every version. The import error names the format limitation rather than
claiming the file is corrupt.

## Known limits

- **Decoded audio lives in memory.** A one-hour stereo 44.1 kHz track becomes roughly 1.3 GB of
  float PCM after decoding. The 250 MB file cap does not bound that, so a long compressed file can
  still exhaust a phone's memory. Import is not streamed and there is no automatic downsampling.
- **DRM-protected files cannot be decoded** and are rejected.
- **The file stays local.** It is stored in IndexedDB; the app has no upload service.
- Video import reads metadata via an object URL and draws the video as a background; it does not
  extract or analyse the video's audio track.

## Failure behaviour

- Decode and metadata probing happen **before** the document is saved.
- The previous media blob is deleted only after the replacement document has saved, so a quota or
  save failure cannot leave a project pointing at a deleted asset.
- If a replacement fails at any stage, its new blob is cleaned up and the previous media stays.
- Errors appear in the Media step and as a persistent toast; there is no silent failure.
