// Generates public/icon-192.png and public/icon-512.png
// No extra dependencies — pure Node.js + built-in zlib
// Run: node generate-icons.mjs

import { deflateSync } from 'zlib';
import { writeFileSync } from 'fs';

function crc32(buf) {
  let crc = 0xffffffff;
  for (const b of buf) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type);
  const crcBuf  = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function makeIcon(size) {
  const sig  = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR: width, height, bit-depth=8, color-type=2 (RGB)
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2;

  const cx = size / 2, cy = size / 2;
  const r  = size * 0.40;  // circle radius (80% of half-width)
  const r2 = r * r;

  // Build raw scanlines: each row = [filter=0, R, G, B, R, G, B, ...]
  const rowLen = 1 + size * 3;
  const raw = Buffer.alloc(rowLen * size);

  for (let y = 0; y < size; y++) {
    raw[y * rowLen] = 0; // filter: None
    for (let x = 0; x < size; x++) {
      const dx = x - cx, dy = y - cy;
      let pr, pg, pb;

      if (dx * dx + dy * dy <= r2) {
        // Brand gradient circle: #00e5a0 (green) → #4d9fff (blue), left → right
        const t = x / size;
        pr = Math.round(t * 77);
        pg = Math.round(229 - t * 70);
        pb = Math.round(160 + t * 95);
        // slight inner shadow at edge
        const edge = Math.sqrt(dx * dx + dy * dy) / r;
        if (edge > 0.88) {
          const s = (edge - 0.88) / 0.12;
          pr = Math.round(pr * (1 - s * 0.3));
          pg = Math.round(pg * (1 - s * 0.3));
          pb = Math.round(pb * (1 - s * 0.3));
        }
      } else {
        // Dark background: #0a0c18
        pr = 10; pg = 12; pb = 24;
      }

      const idx = y * rowLen + 1 + x * 3;
      raw[idx] = pr; raw[idx + 1] = pg; raw[idx + 2] = pb;
    }
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

writeFileSync('public/icon-192.png', makeIcon(192));
writeFileSync('public/icon-512.png', makeIcon(512));
console.log('✓ public/icon-192.png');
console.log('✓ public/icon-512.png');
