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

// 3. Copy manifest.json and extension icons into dist-extension/
fs.copyFileSync(path.join(extSrcDir, 'manifest.json'), path.join(outDir, 'manifest.json'));
const iconsSrc = path.join(extSrcDir, 'icons');
const iconsOut = path.join(outDir, 'icons');
if (fs.existsSync(iconsSrc)) {
  fs.cpSync(iconsSrc, iconsOut, { recursive: true, force: true });
}

// 4. Add popup/side-panel sizing stylesheet for extension entry HTML
const extCss = `html, body {
  min-width: min(780px, 100vw);
  min-height: 580px;
}
`;
fs.writeFileSync(path.join(outDir, 'extension-shell.css'), extCss, 'utf8');

const indexPath = path.join(outDir, 'index.html');
if (fs.existsSync(indexPath)) {
  let html = fs.readFileSync(indexPath, 'utf8');
  if (!html.includes('extension-shell.css')) {
    html = html.replace(
      '</head>',
      '    <link rel="stylesheet" href="./extension-shell.css" />\n  </head>',
    );
    fs.writeFileSync(indexPath, html, 'utf8');
  }
}

console.log('Built Chrome Extension (MV3) -> dist-extension/');
