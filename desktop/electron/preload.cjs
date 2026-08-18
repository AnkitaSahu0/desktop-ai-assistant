const { contextBridge, ipcRenderer } = require('electron');

// Expose secure API bridge to React frontend
contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  ping: () => ipcRenderer.invoke('ping'),
});
