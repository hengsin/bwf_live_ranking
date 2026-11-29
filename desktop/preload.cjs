const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shuttleRankDesktop', {
  isDesktop: true,
  platform: process.platform,
  getUpdateInfo: (force = false) => ipcRenderer.invoke('shuttlerank:get-update-info', force),
  openExternal: (url) => ipcRenderer.invoke('shuttlerank:open-external', url),
  onUpdateAvailable: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, info) => callback(info);
    ipcRenderer.on('shuttlerank:update-available', listener);
    return () => ipcRenderer.removeListener('shuttlerank:update-available', listener);
  },
});
