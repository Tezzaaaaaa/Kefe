"""Losslessly pack the user-supplied GIFs. Requires Pillow (build-time only).
Usage: python prepare-reference-visualisers.py /path/to/original/gifs
GIF disposal, compositing and frame durations are resolved by Pillow, not guessed.
Existing manifest entries whose source GIFs are not present in the input folder are
preserved if their packed sheets and poster already exist in DEST.
"""
import hashlib
import json
from pathlib import Path
import sys
from PIL import Image

DEST = Path(__file__).resolve().parents[1] / 'app/visualiser/references'
SOURCES = {
    'prismatic-orb': '66B0BD1D-311A-4696-85C7-0CB9954FFE8E.gif',
    'chrome-tiles': 'CE2BBF28-4C75-429E-921F-148B93E09C6E.gif',
    'kaleido-tunnel': 'E70CF967-2C47-43FC-98C3-FC22CF68C4A3.gif',
    'caustic-waves': '7D6BBD70-E064-41E7-A480-E30B3FC84ED7.gif',
    'cobalt-bloom': '4D394894-C3B1-419D-A3CD-481C9F731F99.gif',
}
DEST.mkdir(parents=True, exist_ok=True)
manifest_path = DEST / 'manifest.json'
existing = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
source_dir = Path(sys.argv[1])
manifest = {}
packed = 0
for name, filename in SOURCES.items():
    source = source_dir / filename
    if not source.exists():
        entry = existing.get(name)
        if not entry:
            raise FileNotFoundError(f'Missing source GIF {source} and no existing manifest entry for {name}')
        for asset in [*entry['sheets'], f'{name}-poster.webp']:
            if not (DEST / asset).exists():
                raise FileNotFoundError(f'Missing existing reference asset {DEST / asset}')
        manifest[name] = entry
        continue
    gif = Image.open(source)
    width, height = gif.size
    durations, sheets = [], []
    for start in range(0, gif.n_frames, 8):
        atlas = Image.new('RGBA', (width * 4, height * 2))
        for index in range(start, min(start + 8, gif.n_frames)):
            gif.seek(index)
            frame = gif.convert('RGBA')
            durations.append(gif.info.get('duration', 40))
            atlas.paste(frame, ((index - start) % 4 * width, (index - start) // 4 * height))
        sheet = f'{name}-{start // 8:02d}.webp'
        atlas.save(DEST / sheet, lossless=True, exact=True, method=6)
        # Verify the encoded atlas preserves every source pixel.
        with Image.open(DEST / sheet) as check:
            assert check.convert('RGBA').tobytes() == atlas.tobytes()
        sheets.append(sheet)
    gif.seek(0)
    gif.convert('RGB').save(DEST / f'{name}-poster.webp', lossless=True, method=6)
    manifest[name] = dict(width=width, height=height, frames=gif.n_frames,
                          columns=4, perSheet=8, durations=durations, sheets=sheets,
                          source=filename, sha256=hashlib.sha256(source.read_bytes()).hexdigest())
    packed += gif.n_frames
manifest_path.write_text(json.dumps(manifest, indent=2) + '\n')
print(f'Packed and pixel-verified {packed} frames; manifest totals {sum(v["frames"] for v in manifest.values())} frames')
