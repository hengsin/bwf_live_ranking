import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const ebBin = path.join(
  rootDir,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'electron-builder.cmd' : 'electron-builder',
);

const args = ['--win', '--x64', '--config', 'electron-builder.yml', ...process.argv.slice(2)];

const hasExplicitSignFlag = args.some((a) => a.includes('win.signAndEditExecutable'));

if (process.platform !== 'win32' && !hasExplicitSignFlag) {
  const wineCheck =
    spawnSync('which', ['wine'], { stdio: 'ignore' }).status === 0 ||
    spawnSync('which', ['wine64'], { stdio: 'ignore' }).status === 0;
  if (!wineCheck) {
    console.log(
      'Wine not found on PATH; passing -c.win.signAndEditExecutable=false for cross-platform Windows build.',
    );
    args.push('-c.win.signAndEditExecutable=false');
  }
}

execFileSync(ebBin, args, {
  cwd: rootDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
