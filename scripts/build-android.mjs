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

function resolveLocalBin(binName) {
  return path.join(
    rootDir,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? `${binName}.cmd` : binName,
  );
}

function ensureCapacitorInstalled() {
  const capBin = resolveLocalBin('cap');
  const capAndroidDir = path.join(rootDir, 'node_modules', '@capacitor', 'android');
  const capCoreDir = path.join(rootDir, 'node_modules', '@capacitor', 'core');

  if (!fs.existsSync(capBin) || !fs.existsSync(capAndroidDir) || !fs.existsSync(capCoreDir)) {
    console.error(
      'Capacitor Android dependencies are not installed in node_modules. Run "npm install" first, then retry.',
    );
    process.exit(1);
  }
}

function runBin(binName, args, cwd = rootDir, extraEnv = {}) {
  const localBin = resolveLocalBin(binName);
  const cmd = fs.existsSync(localBin) ? localBin : binName;
  try {
    execFileSync(cmd, args, {
      cwd,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...process.env, ...extraEnv },
    });
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      console.error(
        `Could not find "${binName}" in node_modules/.bin or PATH. Run "npm install" and retry.`,
      );
      process.exit(1);
    }
    throw err;
  }
}

function semverToVersionCode(version) {
  const m = String(version).trim().match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return 1;
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
}

function syncAndroidMetadataAndIcons() {
  // 1. Sync versionName, versionCode, and optional release signing into android/app/build.gradle
  const buildGradlePath = path.join(androidDir, 'app', 'build.gradle');
  if (fs.existsSync(buildGradlePath)) {
    let gradle = fs.readFileSync(buildGradlePath, 'utf8');
    const versionCode = semverToVersionCode(appVersion);
    gradle = gradle.replace(/\bversionCode\s+\d+/, `versionCode ${versionCode}`);
    gradle = gradle.replace(/\bversionName\s+"[^"]*"/, `versionName "${appVersion}"`);

    if (!gradle.includes('SHUTTLERANK_RELEASE_SIGNING')) {
      const signingAndBuildTypes = `    // SHUTTLERANK_RELEASE_SIGNING
    def releaseSigningProps = new Properties()
    def releaseSigningFile = rootProject.file('../android-signing.properties')
    if (releaseSigningFile.exists()) {
        releaseSigningFile.withInputStream { releaseSigningProps.load(it) }
    }
    def releaseStoreFile = System.getenv('ANDROID_KEYSTORE_PATH') ?: releaseSigningProps.getProperty('storeFile')
    def releaseStorePassword = System.getenv('ANDROID_KEYSTORE_PASSWORD') ?: releaseSigningProps.getProperty('storePassword')
    def releaseKeyAlias = System.getenv('ANDROID_KEY_ALIAS') ?: releaseSigningProps.getProperty('keyAlias')
    def releaseKeyPassword = System.getenv('ANDROID_KEY_PASSWORD') ?: releaseSigningProps.getProperty('keyPassword') ?: releaseStorePassword
    def hasReleaseSigning = [releaseStoreFile, releaseStorePassword, releaseKeyAlias].every { it != null && !it.toString().trim().isEmpty() }
    if (hasReleaseSigning) {
        signingConfigs {
            release {
                storeFile new File(releaseStoreFile).isAbsolute() ? file(releaseStoreFile) : rootProject.file('../' + releaseStoreFile)
                storePassword releaseStorePassword
                keyAlias releaseKeyAlias
                keyPassword releaseKeyPassword
            }
        }
    }
    buildTypes {
        release {
            if (hasReleaseSigning) {
                signingConfig signingConfigs.release
            }
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }`;
      gradle = gradle.replace(
        /\s*buildTypes\s*\{\s*release\s*\{[\s\S]*?\}\s*\}/,
        `\n${signingAndBuildTypes}`,
      );
    }

    fs.writeFileSync(buildGradlePath, gradle);
  }

  // 2. Sync adaptive icon background color to ShuttleRank court viridian (#0B6E4F)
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
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B6E4F</color>\n</resources>\n`,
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

function getJavacMajorVersion(javacBin) {
  const res = spawnSync(javacBin, ['-version'], { encoding: 'utf8' });
  if (res.status !== 0) return null;
  const output = `${res.stdout || ''}\n${res.stderr || ''}`;
  // Matches e.g. "javac 21.0.5" or "javac 17.0.12" or "javac 1.8.0_402"
  const m = output.match(/javac\s+(?:1\.)?(\d+)/i);
  return m ? Number(m[1]) : null;
}

function listSubdirs(dir) {
  try {
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() || d.isSymbolicLink())
      .map((d) => path.join(dir, d.name));
  } catch {
    return [];
  }
}

function findJdk21Home() {
  const javacExe = process.platform === 'win32' ? 'javac.exe' : 'javac';
  const inspectHome = (home) => {
    if (!home) return null;
    const javacPath = path.join(home, 'bin', javacExe);
    if (!fs.existsSync(javacPath)) return null;
    const major = getJavacMajorVersion(javacPath);
    return major ? { home, major } : null;
  };

  // 1. Respect JAVA_HOME if it already points to JDK 21+
  const envHome = inspectHome(process.env.JAVA_HOME);
  if (envHome && envHome.major >= 21) return envHome;

  // 2. Check javac on PATH (only if JAVA_HOME is not forcing an older JDK)
  const pathMajor = getJavacMajorVersion(javacExe);
  if (pathMajor && pathMajor >= 21 && !envHome) {
    return { home: null, major: pathMajor };
  }

  // 3. Auto-discover JDK 21+ in standard system & Android Studio JBR locations
  const candidates = [];
  if (process.platform === 'linux') {
    candidates.push(
      ...listSubdirs('/usr/lib/jvm'),
      ...listSubdirs(path.join(os.homedir(), '.sdkman', 'candidates', 'java')),
      path.join(os.homedir(), 'android-studio', 'jbr'),
      '/opt/android-studio/jbr',
      '/usr/local/android-studio/jbr',
      path.join(os.homedir(), '.local', 'share', 'JetBrains', 'Toolbox', 'apps', 'android-studio', 'jbr'),
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
      ...listSubdirs('/Library/Java/JavaVirtualMachines').map((d) => path.join(d, 'Contents', 'Home')),
      ...listSubdirs(path.join(os.homedir(), '.sdkman', 'candidates', 'java')),
    );
  } else if (process.platform === 'win32') {
    candidates.push(
      'C:\\Program Files\\Android\\Android Studio\\jbr',
      ...listSubdirs('C:\\Program Files\\Java'),
      ...listSubdirs('C:\\Program Files\\Eclipse Adoptium'),
      ...listSubdirs('C:\\Program Files\\Microsoft'),
    );
  }

  const found = [];
  for (const dir of candidates) {
    const info = inspectHome(dir);
    if (info && info.major >= 21) found.push(info);
  }

  // Prefer JDK 21 LTS first, then lowest >= 21
  found.sort((a, b) => (a.major === 21 ? -1 : b.major === 21 ? 1 : a.major - b.major));
  if (found.length > 0) return found[0];

  const detectedMajor = envHome?.major ?? pathMajor;
  return { home: null, major: detectedMajor };
}

function ensureGradlePrerequisites() {
  const jdk = findJdk21Home();
  if (!jdk.major || jdk.major < 21) {
    const detectedMsg = jdk.major ? `Detected JDK ${jdk.major}` : 'No JDK (javac) found';
    console.error(
      `${detectedMsg}, but Capacitor 8 requires JDK 21 to compile Android packages.\n` +
        'Install JDK 21 (e.g. "sudo dnf install java-21-openjdk-devel" on Fedora or "sudo apt install openjdk-21-jdk" on Ubuntu/Debian)\n' +
        'or point JAVA_HOME to a JDK 21 / Android Studio JBR installation before retrying.',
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

  return { sdkDir, javaHome: jdk.home, javaMajor: jdk.major };
}

// Step 0: Verify Capacitor dependencies are installed
ensureCapacitorInstalled();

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
const { sdkDir, javaHome, javaMajor } = ensureGradlePrerequisites();
const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const gradleTask =
  mode === 'apk'
    ? 'assembleDebug'
    : mode === 'apk:release'
      ? 'assembleRelease'
      : 'bundleRelease';

const gradleEnv = {
  ...process.env,
  ANDROID_HOME: sdkDir,
  ANDROID_SDK_ROOT: sdkDir,
};
if (javaHome) {
  gradleEnv.JAVA_HOME = javaHome;
  gradleEnv.PATH = `${path.join(javaHome, 'bin')}${path.delimiter}${process.env.PATH || ''}`;
}

console.log(
  `Running Gradle ${gradleTask} (JDK ${javaMajor}${javaHome ? `: ${javaHome}` : ''}, Android SDK: ${sdkDir})...`,
);
execFileSync(gradlew, [gradleTask], {
  cwd: androidDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: gradleEnv,
});

// Step 6: Copy output artifact to release/android/
const releaseAndroidDir = path.join(rootDir, 'release', 'android');
fs.mkdirSync(releaseAndroidDir, { recursive: true });

let builtFile = null;
let destFileName = '';
let isUnsignedRelease = false;

if (mode === 'apk') {
  builtFile = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
  destFileName = `${artifactBase}-android-debug.apk`;
} else if (mode === 'apk:release') {
  const signedApk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  const unsignedApk = path.join(
    androidDir,
    'app',
    'build',
    'outputs',
    'apk',
    'release',
    'app-release-unsigned.apk',
  );
  if (fs.existsSync(signedApk)) {
    builtFile = signedApk;
    destFileName = `${artifactBase}-android-release.apk`;
  } else if (fs.existsSync(unsignedApk)) {
    builtFile = unsignedApk;
    destFileName = `${artifactBase}-android-release-unsigned.apk`;
    isUnsignedRelease = true;
  }
} else {
  builtFile = path.join(androidDir, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab');
  destFileName = `${artifactBase}-android.aab`;
}

if (!builtFile || !fs.existsSync(builtFile)) {
  console.error(`Gradle succeeded, but expected output artifact was not found in ${androidDir}/app/build/outputs.`);
  process.exit(1);
}

const destPath = path.join(releaseAndroidDir, destFileName);
fs.copyFileSync(builtFile, destPath);
const sizeMb = (fs.statSync(destPath).size / (1024 * 1024)).toFixed(2);
console.log(`Built Android artifact (${sizeMb} MB) -> ${path.relative(rootDir, destPath)}`);

if (isUnsignedRelease) {
  console.warn(
    '\n[NOTE] This release APK is UNSIGNED — Android devices and emulators will reject it with "no certificate".\n' +
      '  • For emulator / local testing, run: npm run build:android:apk (auto-signed with the Android debug key)\n' +
      '  • For a signed release APK, create a keystore and configure android-signing.properties or ANDROID_KEYSTORE_* env vars (see README.md).',
  );
}
