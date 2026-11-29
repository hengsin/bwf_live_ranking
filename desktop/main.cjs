const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');

process.env.SHUTTLERANK_EMBEDDED = 'true';
process.env.NODE_ENV = 'production';

const { startServer } = require(path.join(__dirname, '..', 'dist-desktop', 'server.cjs'));

const GITHUB_REPO = 'hengsin/bwf_live_ranking';
const RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases`;
const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

let mainWindow = null;
let runningServer = null;
let cachedUpdateInfo = null;
let lastUpdateCheckAt = 0;

function parseSemver(raw) {
  const cleaned = String(raw || '').trim().replace(/^v/i, '').split('-')[0];
  const parts = cleaned.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length === 0 || parts.some((n) => !Number.isFinite(n))) return null;
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isNewerVersion(latestRaw, currentRaw) {
  const latest = parseSemver(latestRaw);
  const current = parseSemver(currentRaw);
  if (!latest || !current) return false;
  for (let i = 0; i < 3; i++) {
    if (latest[i] > current[i]) return true;
    if (latest[i] < current[i]) return false;
  }
  return false;
}

async function checkForDesktopUpdate(force = false) {
  const currentVersion = app.getVersion();
  const now = Date.now();
  if (!force && cachedUpdateInfo && now - lastUpdateCheckAt < UPDATE_CHECK_INTERVAL_MS) {
    return cachedUpdateInfo;
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': `ShuttleRank-Desktop/${currentVersion}`,
  };

  let latestVersion = null;
  let releaseName = null;
  let releaseUrl = RELEASES_PAGE_URL;
  let publishedAt = null;

  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers,
      signal: AbortSignal.timeout(6000),
    });

    if (res.ok) {
      const data = await res.json();
      if (data && typeof data.tag_name === 'string') {
        latestVersion = data.tag_name.replace(/^v/i, '').trim();
        releaseName = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : data.tag_name;
        releaseUrl = typeof data.html_url === 'string' && data.html_url ? data.html_url : RELEASES_PAGE_URL;
        publishedAt = typeof data.published_at === 'string' ? data.published_at : null;
      }
    } else if (res.status === 404) {
      // Fallback to latest Git tag if no formal GitHub Release has been published yet
      const tagRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/tags?per_page=1`, {
        headers,
        signal: AbortSignal.timeout(6000),
      });
      if (tagRes.ok) {
        const tags = await tagRes.json();
        const firstTag = Array.isArray(tags) ? tags[0] : null;
        if (firstTag && typeof firstTag.name === 'string') {
          latestVersion = firstTag.name.replace(/^v/i, '').trim();
          releaseName = firstTag.name;
          releaseUrl = `https://github.com/${GITHUB_REPO}/releases/tag/${encodeURIComponent(firstTag.name)}`;
        }
      }
    }
  } catch {
    // Non-fatal when offline or rate-limited
  }

  const hasUpdate = Boolean(latestVersion && isNewerVersion(latestVersion, currentVersion));
  cachedUpdateInfo = {
    currentVersion,
    latestVersion,
    hasUpdate,
    releaseName,
    releaseUrl,
    publishedAt,
    checkedAt: new Date().toISOString(),
  };
  lastUpdateCheckAt = now;

  if (hasUpdate && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('shuttlerank:update-available', cachedUpdateInfo);
  }

  return cachedUpdateInfo;
}

ipcMain.handle('shuttlerank:get-update-info', async (_event, force = false) => {
  return checkForDesktopUpdate(Boolean(force));
});

ipcMain.handle('shuttlerank:open-external', async (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    await shell.openExternal(url);
  }
});

async function createMainWindow() {
  if (!runningServer) {
    const distPath = path.join(__dirname, '..', 'dist');
    runningServer = await startServer({
      port: 0,
      host: '127.0.0.1',
      distPath,
      isProduction: true,
    });
  }

  const iconPath = path.join(__dirname, 'icons', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'ShuttleRank — BWF Live Rankings',
    icon: iconPath,
    backgroundColor: '#F6F7F9',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Open external links (Wikipedia, BWF results, GitHub Releases) in the OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const localOrigin = `http://127.0.0.1:${runningServer.port}`;
    if (!url.startsWith(localOrigin) && /^https?:\/\//i.test(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      checkForDesktopUpdate(false).catch(() => {});
    }, 2500);
  });

  await mainWindow.loadURL(`http://127.0.0.1:${runningServer.port}`);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    await createMainWindow();
  } catch (err) {
    console.error('Failed to launch ShuttleRank desktop window:', err);
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow().catch((err) => {
        console.error('Failed to recreate ShuttleRank window:', err);
      });
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (runningServer) {
    runningServer.close().catch(() => {});
    runningServer = null;
  }
});
