import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const mode = (process.argv[2] || 'sync').toLowerCase();
const validModes = new Set(['sync', 'apk', 'apk:release', 'aab']);
if (!validModes.has(mode)) {
  console.error(
    `Unknown Android build target "${mode}". Expected one of: sync, apk, apk:release, aab`,
  );
  process.exit(1);
}

const rootDir = path.resolve(import.meta.dirname, '..');
const androidDir = path.join(rootDir, 'android');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const appVersion = String(pkg.version || '1.0.0');
const artifactBase = `${String(pkg.name || 'shuttlerank-bwf-live')}-${appVersion}`;

function runBin(binName, args, cwd = rootDir, extraEnv = {}) {
  const localBin = path.join(
    rootDir,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? `${binName}.cmd` : binName,
  );
  const cmd = fs.existsSync(localBin) ? localBin : binName;
  execFileSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...extraEnv },
  });
}

function semverToVersionCode(version) {
  const m = String(version).trim().match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return 1;
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
}

function syncAndroidMetadataAndIcons() {
  // 1. Sync versionName and versionCode into android/app/build.gradle
  const buildGradlePath = path.join(androidDir, 'app', 'build.gradle');
  if (fs.existsSync(buildGradlePath)) {
    let gradle = fs.readFileSync(buildGradlePath, 'utf8');
    const versionCode = semverToVersionCode(appVersion);
    gradle = gradle.replace(/\bversionCode\s+\d+/, `versionCode ${versionCode}`);
    gradle = gradle.replace(/\bversionName\s+"[^"]*"/, `versionName "${appVersion}"`);
    fs.writeFileSync(buildGradlePath, gradle);
  }

  // 2. Sync adaptive icon background color to ShuttleRank crimson (#C8102E)
  const icBgPath = path.join(
    androidDir,
    'app',
    'src',
    'main',
    'res',
    'values',
    'ic_launcher_background.xml',
  );
  if (fs.existsSync(icBgPath)) {
    fs.writeFileSync(
      icBgPath,
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#C8102E</color>\n</resources>\n`,
    );
  }

  // 3. Copy ShuttleRank PNG icons into mipmap density buckets
  const sourceIcon = path.join(rootDir, 'desktop', 'icons', 'icon.png');
  const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
  if (fs.existsSync(sourceIcon) && fs.existsSync(resDir)) {
    const mipmaps = [
      'mipmap-mdpi',
      'mipmap-hdpi',
      'mipmap-xhdpi',
      'mipmap-xxhdpi',
      'mipmap-xxxhdpi',
    ];
    for (const bucket of mipmaps) {
      const bucketDir = path.join(resDir, bucket);
      if (!fs.existsSync(bucketDir)) continue;
      for (const targetName of [
        'ic_launcher.png',
        'ic_launcher_round.png',
        'ic_launcher_foreground.png',
      ]) {
        const dest = path.join(bucketDir, targetName);
        if (fs.existsSync(dest)) {
          fs.copyFileSync(sourceIcon, dest);
        }
      }
    }
  }
}

function findAndroidSdkDir() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(os.homedir(), 'Android', 'Sdk'),
    path.join(os.homedir(), 'Library', 'Android', 'sdk'),
    path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk'),
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }

  const localPropsPath = path.join(androidDir, 'local.properties');
  if (fs.existsSync(localPropsPath)) {
    const content = fs.readFileSync(localPropsPath, 'utf8');
    const match = content.match(/^sdk\.dir=(.+)$/m);
    if (match) {
      const parsed = match[1].trim().replace(/\\:/g, ':').replace(/\\\\/g, '\\');
      if (fs.existsSync(parsed)) return parsed;
    }
  }

  return null;
}

function ensureGradlePrerequisites() {
  const javaCheck = spawnSync('java', ['-version'], { stdio: 'ignore' });
  if (javaCheck.status !== 0) {
    console.error(
      'Java (JDK 17 or 21) is required to compile Android packages. Install a JDK and ensure "java" is on your PATH.',
    );
    process.exit(1);
  }

  const sdkDir = findAndroidSdkDir();
  if (!sdkDir) {
    console.error(
      'Android SDK not found. Install Android Studio or Android command-line tools and set ANDROID_HOME (e.g. export ANDROID_HOME=$HOME/Android/Sdk).',
    );
    process.exit(1);
  }

  const localPropsPath = path.join(androidDir, 'local.properties');
  if (!fs.existsSync(localPropsPath)) {
    const escaped = sdkDir.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
    fs.writeFileSync(localPropsPath, `sdk.dir=${escaped}\n`);
  }

  return sdkDir;
}

// Step 1: Build Vite web bundle into dist/
console.log('Building ShuttleRank web bundle for Android...');
runBin('vite', ['build']);

// Step 2: Scaffold android/ via Capacitor if it does not exist yet
if (!fs.existsSync(androidDir)) {
  console.log('Adding Capacitor Android platform -> android/...');
  runBin('cap', ['add', 'android']);
}

// Step 3: Sync version & ShuttleRank launcher icons into android/
syncAndroidMetadataAndIcons();

// Step 4: Copy dist/ assets and Capacitor plugins into android/
console.log('Syncing web assets & Capacitor plugins into android/...');
runBin('cap', ['sync', 'android']);

if (mode === 'sync') {
  console.log('Synced Android project -> android/ (open with: npx cap open android)');
  process.exit(0);
}

// Step 5: Compile APK or AAB via Gradle wrapper
const sdkDir = ensureGradlePrerequisites();
const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const gradleTask =
  mode === 'apk'
    ? 'assembleDebug'
    : mode === 'apk:release'
      ? 'assembleRelease'
      : 'bundleRelease';

console.log(`Running Gradle ${gradleTask} (Android SDK: ${sdkDir})...`);
execFileSync(gradlew, [gradleTask], {
  cwd: androidDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    ANDROID_HOME: sdkDir,
    ANDROID_SDK_ROOT: sdkDir,
  },
});

// Step 6: Copy output artifact to release/android/
const releaseAndroidDir = path.join(rootDir, 'release', 'android');
fs.mkdirSync(releaseAndroidDir, { recursive: true });

let candidateFiles = [];
let destFileName = '';

if (mode === 'apk') {
  candidateFiles = [
    path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
  ];
  destFileName = `${artifactBase}-android-debug.apk`;
} else if (mode === 'apk:release') {
  candidateFiles = [
    path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'),
    path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release-unsigned.apk'),
  ];
  destFileName = `${artifactBase}-android-release.apk`;
} else {
  candidateFiles = [
    path.join(androidDir, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab'),
  ];
  destFileName = `${artifactBase}-android.aab`;
}

const builtFile = candidateFiles.find((p) => fs.existsSync(p));
if (!builtFile) {
  console.error(`Gradle succeeded, but expected output artifact was not found in ${androidDir}/app/build/outputs.`);
  process.exit(1);
}

const destPath = path.join(releaseAndroidDir, destFileName);
fs.copyFileSync(builtFile, destPath);
const sizeMb = (fs.statSync(destPath).size / (1024 * 1024)).toFixed(2);
console.log(`Built Android artifact (${sizeMb} MB) -> ${path.relative(rootDir, destPath)}`);
