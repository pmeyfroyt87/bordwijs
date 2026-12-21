// Draws the Bordwijs icon (a plate divided into portions) and writes the PNG
// files in public/icons. No dependencies: shapes are computed per pixel with
// 4x4 supersampling and encoded with Node's built-in zlib.
//
//   npm run icons

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const OUT = new URL('../public/icons/', import.meta.url);

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const BG_TOP = hex('#3a8462');
const BG_BOTTOM = hex('#285f44');
const RIM = hex('#ece7dc');
const PLATE = hex('#fbfaf6');
const SLICES = [
  { from: 0, to: 130, color: hex('#e08a2c') },
  { from: 130, to: 245, color: hex('#7fb894') },
  { from: 245, to: 360, color: hex('#f1c75b') },
];

/** Colour at a point in unit coordinates (0..1, origin top left). */
function colorAt(x, y) {
  const px = x - 0.5;
  const py = y - 0.5;
  const d = Math.hypot(px, py);
  // Soft shadow below the plate
  const shadow = Math.hypot(px, py - 0.02);
  let c = BG_TOP.map((t, i) => t + (BG_BOTTOM[i] - t) * y);
  if (shadow < 0.35 && d >= 0.34) c = c.map((v) => v * 0.85);
  if (d < 0.34) c = RIM;
  if (d < 0.29) c = PLATE;
  if (d < 0.225) {
    const angle = ((Math.atan2(px, -py) * 180) / Math.PI + 360) % 360; // clockwise from the top
    const inGap = SLICES.some(({ from }) => {
      const a = (from * Math.PI) / 180;
      const ux = Math.sin(a);
      const uy = -Math.cos(a);
      return px * ux + py * uy > 0 && Math.abs(px * uy - py * ux) < 0.009;
    });
    if (!inGap) c = SLICES.find((s) => angle >= s.from && angle < s.to).color;
  }
  return c;
}

function render(size) {
  const samples = 4;
  const rows = [];
  for (let j = 0; j < size; j++) {
    const row = Buffer.alloc(1 + size * 3); // filter byte + RGB
    for (let i = 0; i < size; i++) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const c = colorAt((i + (sx + 0.5) / samples) / size, (j + (sy + 0.5) / samples) / size);
          sum[0] += c[0];
          sum[1] += c[1];
          sum[2] += c[2];
        }
      }
      for (let k = 0; k < 3; k++) row[1 + i * 3 + k] = Math.round(sum[k] / (samples * samples));
    }
    rows.push(row);
  }
  return png(size, Buffer.concat(rows));
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size, raw) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type: RGB, no transparency (iOS shows transparency as black)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
for (const [name, size] of [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  // The plate stays inside the central 80% circle, so the same drawing works as a maskable icon.
  ['icon-maskable-512.png', 512],
]) {
  writeFileSync(new URL(name, OUT), render(size));
  console.log(`public/icons/${name} (${size}x${size})`);
}
