const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('photoBatchNative', {
  isNative: true,
  chooseFolder: () => ipcRenderer.invoke('photobatch:choose-folder'),
  saveFile: (folder, filename, arrayBuffer) =>
    ipcRenderer.invoke('photobatch:save-file', {
      folder,
      filename,
      data: Buffer.from(arrayBuffer)
    }),
  revealFolder: (folder) => ipcRenderer.invoke('photobatch:reveal-folder', folder)
});
