/* Re-stamp GIF frame delays without touching pixel data.
   Usage: node scripts/fix-gif-delay.mjs <file.gif> <centiseconds>
   The optimiser that produced spectrum-bloom.gif zeroed every Graphic Control
   Extension delay, which makes browsers fall back to 10 cs per frame and
   stretches the 2.64 s loop to 8.8 s. This rewrites only the delay field. */
import { readFileSync, writeFileSync } from "node:fs";

const [file, value = "3"] = process.argv.slice(2);
if (!file) {
  console.error("usage: node scripts/fix-gif-delay.mjs <file.gif> <centiseconds>");
  process.exit(1);
}
const delay = Math.max(0, Math.round(Number(value)));
if (!Number.isFinite(delay)) {
  console.error("delay must be a number of centiseconds");
  process.exit(1);
}

const bytes = readFileSync(file);
let offset = 6;
const width = bytes.readUInt16LE(offset);
const height = bytes.readUInt16LE(offset + 2);
const packed = bytes[offset + 4];
offset += 7;
if (packed & 0x80) offset += 3 * (1 << ((packed & 0x07) + 1));

let stamped = 0;
while (offset < bytes.length) {
  const block = bytes[offset];
  if (block === 0x21) {
    const label = bytes[offset + 1];
    offset += 2;
    if (label === 0xf9) {
      offset += 1;                        // block size (4)
      bytes.writeUInt16LE(delay, offset + 1);
      stamped += 1;
      offset += 4;
      offset += 1;                        // terminator
    } else {
      for (;;) {
        const size = bytes[offset];
        offset += 1;
        if (size === 0) break;
        offset += size;
      }
    }
  } else if (block === 0x2c) {
    offset += 1;
    const flags = bytes[offset + 8];
    offset += 9;
    if (flags & 0x80) offset += 3 * (1 << ((flags & 0x07) + 1));
    offset += 1;                          // LZW minimum code size
    for (;;) {
      const size = bytes[offset];
      offset += 1;
      if (size === 0) break;
      offset += size;
    }
  } else if (block === 0x3b) {
    break;
  } else {
    offset += 1;
  }
}

writeFileSync(file, bytes);
console.log(`${file}: ${stamped} frames stamped at ${delay} cs (${(stamped * delay / 100).toFixed(2)} s) — ${width}×${height}`);
