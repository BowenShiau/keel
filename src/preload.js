// 只把需要的功能開放給畫面（renderer），不直接暴露 Node.js
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('keel', {
  startSession: (size) => ipcRenderer.invoke('session:start', size),
  input: (data) => ipcRenderer.send('pty:input', data),
  resize: (size) => ipcRenderer.send('pty:resize', size),
  onData: (fn) => ipcRenderer.on('pty:data', (_e, d) => fn(d)),
  onExit: (fn) => ipcRenderer.on('pty:exit', (_e, code) => fn(code)),
  getFolder: () => ipcRenderer.invoke('folder:get'),
  pickFolder: () => ipcRenderer.invoke('folder:pick'),
  revealFolder: () => ipcRenderer.invoke('folder:reveal'),
  saveImage: (bytes, ext) => ipcRenderer.invoke('image:save', { bytes, ext }),
  // 拖曳進來的檔案取本機路徑（Electron 32 起 File.path 已移除）
  pathForFile: (file) => webUtils.getPathForFile(file),
  openVSCode: () => ipcRenderer.invoke('vscode:open'),
});
