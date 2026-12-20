// Writes the app icons (a gold casting circle and star on night sky) as PNGs with no dependencies.
// Run with `npm run icons`; the PNGs are committed, so this only needs running when the look changes.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SKY = [20, 16, 42];
const GOLD = [232, 196, 120];

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** Coverage (0..1) of the icon's gold marks at a point in a unit square, centred on 0.5. */
function gold(x, y) {
  const dx = x - 0.5;
  const dy = y - 0.5;
  const r = Math.hypot(dx, dy);
  const ring = Math.abs(r - 0.3) < 0.022;
  // A five-pointed star drawn as one stroke: points on the ring, joined every second point.
  const pts = [...Array(5)].map((_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI * 2) / 5;
    return [0.5 + 0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a)];
  });
  let star = false;
  for (let i = 0; i < 5; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % 5];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    if (Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay))) < 0.014) star = true;
  }
  return ring || star;
}

function icon(size, file) {
  const rows = [];
  const ss = 4;
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * 3);
    for (let px = 0; px < size; px++) {
      let hit = 0;
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) if (gold((px + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size)) hit++;
      const k = hit / (ss * ss);
      for (let c = 0; c < 3; c++) row[1 + px * 3 + c] = Math.round(SKY[c] * (1 - k) + GOLD[c] * k);
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  writeFileSync(new URL(`../public/icons/${file}`, import.meta.url), png);
}

icon(192, 'icon-192.png');
icon(512, 'icon-512.png');
icon(180, 'apple-touch-icon.png');
