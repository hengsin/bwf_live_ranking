import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const rootDir = path.resolve(import.meta.dirname, '..');

function distToSeg(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(px - ax, py - ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - bx, py - by);
  const t = c1 / c2;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function sdRoundRect(x, y, r) {
  const cx = Math.abs(x - 32) - (32 - r);
  const cy = Math.abs(y - 32) - (32 - r);
  return Math.hypot(Math.max(cx, 0), Math.max(cy, 0)) + Math.min(Math.max(cx, cy), 0) - r;
}

const segments = [
  [16, 48, 29, 35],
  [24, 40, 48, 16],
  [48, 16, 38, 13],
  [38, 13, 23, 28],
  [34, 30, 48, 16],
  [48, 16, 51, 26],
  [51, 26, 36, 41],
];

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crcBuf]);
}

function renderPng(size, samples = 3) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const rowOff = y * (size * 4 + 1);
    raw[rowOff] = 0;
    for (let x = 0; x < size; x++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const u = ((x + (sx + 0.5) / samples) / size) * 64;
          const v = ((y + (sy + 0.5) / samples) / size) * 64;
          if (sdRoundRect(u, v, 14) <= 0) {
            let white = Math.hypot(u - 17.5, v - 46.5) <= 5.5;
            if (!white) {
              for (const [ax, ay, bx, by] of segments) {
                if (distToSeg(u, v, ax, ay, bx, by) <= 2.15) {
                  white = true;
                  break;
                }
              }
            }
            if (white) {
              rAcc += 255;
              gAcc += 255;
              bAcc += 255;
              aAcc += 255;
            } else {
              rAcc += 200;
              gAcc += 16;
              bAcc += 46;
              aAcc += 255;
            }
          }
        }
      }
      const n = samples * samples;
      const a = Math.round(aAcc / n);
      const off = rowOff + 1 + x * 4;
      if (a > 0) {
        raw[off] = Math.round(rAcc / (aAcc / 255));
        raw[off + 1] = Math.round(gAcc / (aAcc / 255));
        raw[off + 2] = Math.round(bAcc / (aAcc / 255));
        raw[off + 3] = a;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createIco(pngBuffersWithSizes) {
  const count = pngBuffersWithSizes.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;
  for (const { size, png } of pngBuffersWithSizes) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffersWithSizes.map((x) => x.png)]);
}

function createIcns(entries) {
  const chunks = entries.map(({ type, png }) => {
    const hdr = Buffer.alloc(8);
    hdr.write(type, 0, 4, 'ascii');
    hdr.writeUInt32BE(png.length + 8, 4);
    return Buffer.concat([hdr, png]);
  });
  const totalLen = 8 + chunks.reduce((s, b) => s + b.length, 0);
  const fileHdr = Buffer.alloc(8);
  fileHdr.write('icns', 0, 4, 'ascii');
  fileHdr.writeUInt32BE(totalLen, 4);
  return Buffer.concat([fileHdr, ...chunks]);
}

const desktopIconsDir = path.join(rootDir, 'desktop', 'icons');
const extIconsDir = path.join(rootDir, 'extension', 'icons');
fs.mkdirSync(desktopIconsDir, { recursive: true });
fs.mkdirSync(extIconsDir, { recursive: true });

const png16 = renderPng(16, 4);
const png32 = renderPng(32, 4);
const png48 = renderPng(48, 3);
const png128 = renderPng(128, 3);
const png256 = renderPng(256, 2);
const png512 = renderPng(512, 2);

// Chrome Extension MV3 icons
fs.writeFileSync(path.join(extIconsDir, 'icon-16.png'), png16);
fs.writeFileSync(path.join(extIconsDir, 'icon-32.png'), png32);
fs.writeFileSync(path.join(extIconsDir, 'icon-48.png'), png48);
fs.writeFileSync(path.join(extIconsDir, 'icon-128.png'), png128);

// Standalone Desktop icons (Linux PNG, Windows multi-size ICO, macOS ICNS)
fs.writeFileSync(path.join(desktopIconsDir, 'icon.png'), png512);
fs.writeFileSync(
  path.join(desktopIconsDir, 'icon.ico'),
  createIco([
    { size: 16, png: png16 },
    { size: 32, png: png32 },
    { size: 48, png: png48 },
    { size: 256, png: png256 },
  ]),
);
fs.writeFileSync(
  path.join(desktopIconsDir, 'icon.icns'),
  createIcns([
    { type: 'ic07', png: png128 },
    { type: 'ic08', png: png256 },
    { type: 'ic09', png: png512 },
  ]),
);

console.log('Generated desktop icons (PNG/ICO/ICNS) and Chrome extension icons (16/32/48/128).');
