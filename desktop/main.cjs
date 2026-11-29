const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');

process.env.SHUTTLERANK_EMBEDDED = 'true';
process.env.NODE_ENV = 'production';

const { startServer } = require(path.join(__dirname, '..', 'dist-desktop', 'server.cjs'));

let mainWindow = null;
let runningServer = null;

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

  // Open external links (Wikipedia, BWF results, tournament pages) in the OS browser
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
