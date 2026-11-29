import esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const outDir = path.join(rootDir, 'dist-extension');
const extSrcDir = path.join(rootDir, 'extension');

// 1. Build React SPA into dist-extension/ using vite.extension.config.ts
const viteBin = path.join(
  rootDir,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'vite.cmd' : 'vite',
);
execFileSync(viteBin, ['build', '--config', 'vite.extension.config.ts'], {
  cwd: rootDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

// 2. Bundle MV3 background service worker (pure Web-standard BWF Live Engine)
await esbuild.build({
  entryPoints: [path.join(extSrcDir, 'background.ts')],
  outfile: path.join(outDir, 'background.js'),
  bundle: true,
  platform: 'browser',
  target: 'chrome120',
  format: 'esm',
  sourcemap: false,
  minify: true,
});

// 3. Copy manifest.json (synced with package.json version) and extension icons into dist-extension/
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(extSrcDir, 'manifest.json'), 'utf8'));
if (pkg.version) {
  manifest.version = String(pkg.version);
}
fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
const iconsSrc = path.join(extSrcDir, 'icons');
const iconsOut = path.join(outDir, 'icons');
if (fs.existsSync(iconsSrc)) {
  fs.cpSync(iconsSrc, iconsOut, { recursive: true, force: true });
}

console.log('Built Chrome Extension (MV3) -> dist-extension/');
