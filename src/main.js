// Keel 主程序：建立視窗、管理多個 session 的 pty（terminal 後端）、專案清單、檔案與外部程式
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const pty = require('node-pty');
const { ProjectStore } = require('./projects');

let win = null;
let store = null;
const sessions = new Map(); // session id → pty
let nextId = 1;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    title: 'Keel',
    backgroundColor: '#1e1e1e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

const send = (channel, ...args) => {
  if (win && !win.isDestroyed()) win.webContents.send(channel, ...args);
};

// ---- 專案清單 ----
ipcMain.handle('projects:list', () => store.list());
ipcMain.handle('projects:add', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  store.add(r.filePaths[0]);
  return r.filePaths[0];
});
ipcMain.handle('projects:remove', (_e, dir) => store.remove(dir));

// ---- Session：在專案資料夾開 PowerShell 並執行 claude；claude 結束後留在 shell，方便除錯 ----
ipcMain.handle('session:start', (_e, { cwd, cols, rows }) => {
  const id = nextId++;
  const term = pty.spawn('powershell.exe', ['-NoLogo', '-NoExit', '-Command', 'claude'], {
    name: 'xterm-256color',
    cols,
    rows,
    cwd,
    env: process.env,
  });
  sessions.set(id, term);
  term.onData((data) => send('pty:data', id, data));
  term.onExit(({ exitCode }) => {
    sessions.delete(id);
    send('pty:exit', id, exitCode);
  });
  return id;
});

ipcMain.on('pty:input', (_e, id, data) => sessions.get(id)?.write(data));
ipcMain.on('pty:resize', (_e, id, cols, rows) => {
  if (cols > 0 && rows > 0) sessions.get(id)?.resize(cols, rows);
});
ipcMain.handle('session:kill', (_e, id) => {
  try { sessions.get(id)?.kill(); } catch { /* 已結束 */ }
  sessions.delete(id);
});

// Composer 貼上的圖片存到系統暫存資料夾，回傳路徑讓 Claude 讀取
ipcMain.handle('image:save', (_e, { bytes, ext }) => {
  const dir = path.join(os.tmpdir(), 'keel-images');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `img-${Date.now()}.${ext || 'png'}`);
  fs.writeFileSync(file, Buffer.from(bytes));
  return file;
});

ipcMain.handle('vscode:open', (_e, dir) => {
  // `code` 是 .cmd，需經 shell 執行
  spawn('code', [`"${dir}"`], { shell: true, detached: true, stdio: 'ignore' }).unref();
});

ipcMain.handle('folder:reveal', (_e, dir) => shell.openPath(dir));

app.whenReady().then(() => {
  store = new ProjectStore(path.join(app.getPath('userData'), 'projects.json'));
  createWindow();
});

app.on('window-all-closed', () => {
  for (const term of sessions.values()) {
    try { term.kill(); } catch { /* 已結束 */ }
  }
  app.quit();
});
