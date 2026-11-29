const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('shuttleRankDesktop', {
  isDesktop: true,
  platform: process.platform,
});
