import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const sourceIconPath = path.join(rootDir, 'public', 'app-icon.png');

if (!fs.existsSync(sourceIconPath)) {
  throw new Error(`Missing master icon source at ${sourceIconPath}`);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shuttlerank-icons-'));

function renderPng(size, { rounded = true } = {}) {
  const outPath = path.join(tmpDir, `icon-${size}-${rounded ? 'round' : 'square'}.png`);
  if (!rounded) {
    execFileSync('convert', [
      sourceIconPath,
      '-filter',
      'Lanczos',
      '-resize',
      `${size}x${size}!`,
      '-strip',
      `PNG32:${outPath}`,
    ]);
    return fs.readFileSync(outPath);
  }

  const radius = Math.max(2, Math.round(size * 0.2));
  const maxCoord = size - 1;
  execFileSync('convert', [
    sourceIconPath,
    '-filter',
    'Lanczos',
    '-resize',
    `${size}x${size}!`,
    '-alpha',
    'set',
    '(',
    '+clone',
    '-alpha',
    'extract',
    '-draw',
    `fill black polygon 0,0 0,${radius} ${radius},0 fill white circle ${radius},${radius} ${radius},0`,
    '(',
    '+clone',
    '-flip',
    ')',
    '-compose',
    'Multiply',
    '-composite',
    '(',
    '+clone',
    '-flop',
    ')',
    '-compose',
    'Multiply',
    '-composite',
    ')',
    '-alpha',
    'off',
    '-compose',
    'CopyOpacity',
    '-composite',
    '-define',
    `png:exclude-chunks=date,time`,
    '-strip',
    `PNG32:${outPath}`,
  ]);

  // Ensure crisp outer edge without stray semi-opaque border artifacts
  void maxCoord;
  return fs.readFileSync(outPath);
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

try {
  const publicDir = path.join(rootDir, 'public');
  const desktopIconsDir = path.join(rootDir, 'desktop', 'icons');
  const extIconsDir = path.join(rootDir, 'extension', 'icons');
  fs.mkdirSync(publicDir, { recursive: true });
  fs.mkdirSync(desktopIconsDir, { recursive: true });
  fs.mkdirSync(extIconsDir, { recursive: true });

  const png16 = renderPng(16, { rounded: true });
  const png32 = renderPng(32, { rounded: true });
  const png48 = renderPng(48, { rounded: true });
  const png128 = renderPng(128, { rounded: true });
  const png128Square = renderPng(128, { rounded: false });
  const png180Square = renderPng(180, { rounded: false });
  const png256 = renderPng(256, { rounded: true });
  const png512 = renderPng(512, { rounded: true });

  // Web & Browser Favicons + Brand Icon
  const webIco = createIco([
    { size: 16, png: png16 },
    { size: 32, png: png32 },
    { size: 48, png: png48 },
  ]);
  fs.writeFileSync(path.join(publicDir, 'favicon-16x16.png'), png16);
  fs.writeFileSync(path.join(publicDir, 'favicon-32x32.png'), png32);
  fs.writeFileSync(path.join(publicDir, 'favicon.ico'), webIco);
  fs.writeFileSync(path.join(rootDir, 'favicon.ico'), webIco);
  fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), png180Square);
  fs.writeFileSync(path.join(publicDir, 'brand-icon.png'), png128Square);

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

  console.log(
    'Generated web favicons, brand icon, desktop icons (PNG/ICO/ICNS), and Chrome extension icons from public/app-icon.png.',
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
