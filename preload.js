const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openFile: () => ipcRenderer.invoke('open-file'),
  openFolder: () => ipcRenderer.invoke('open-folder'),
  readFile: (p) => ipcRenderer.invoke('read-file', p),
  writeFile: (p, content) => ipcRenderer.invoke('write-file', p, content),
  saveDialog: (defaultPath) => ipcRenderer.invoke('save-dialog', defaultPath),
  getWebviewPreloadPath: () => ipcRenderer.invoke('get-webview-preload-path'),
  resolveStylesheets: (htmlPath, hrefs) => ipcRenderer.invoke('resolve-stylesheets', htmlPath, hrefs),
  applyCssChanges: (cssFiles, changes) => ipcRenderer.invoke('apply-css-changes', cssFiles, changes),
});
