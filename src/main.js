// Keel 主程序：建立視窗、管理 pty（terminal 後端）、處理檔案與外部程式
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const pty = require('node-pty');

let win = null;
let term = null; // 目前 session 的 pty
let cwd = process.argv.find((a) => a.startsWith('--cwd='))?.slice(6) || process.cwd();

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 820,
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

function killTerm() {
  if (term) {
    try { term.kill(); } catch { /* 已結束 */ }
    term = null;
  }
}

// 在 cwd 開一個 PowerShell 並執行 claude；claude 結束後留在 shell，方便除錯
ipcMain.handle('session:start', (_e, { cols, rows }) => {
  killTerm();
  term = pty.spawn('powershell.exe', ['-NoLogo', '-NoExit', '-Command', 'claude'], {
    name: 'xterm-256color',
    cols,
    rows,
    cwd,
    env: process.env,
  });
  const current = term;
  term.onData((data) => win?.webContents.send('pty:data', data));
  term.onExit(({ exitCode }) => {
    if (term === current) term = null;
    win?.webContents.send('pty:exit', exitCode);
  });
  return cwd;
});

ipcMain.on('pty:input', (_e, data) => term?.write(data));
ipcMain.on('pty:resize', (_e, { cols, rows }) => {
  if (term && cols > 0 && rows > 0) term.resize(cols, rows);
});

ipcMain.handle('folder:get', () => cwd);
ipcMain.handle('folder:pick', async () => {
  const r = await dialog.showOpenDialog(win, { defaultPath: cwd, properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  cwd = r.filePaths[0];
  return cwd;
});

// Composer 貼上的圖片存到系統暫存資料夾，回傳路徑讓 Claude 讀取
ipcMain.handle('image:save', (_e, { bytes, ext }) => {
  const dir = path.join(os.tmpdir(), 'keel-images');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `img-${Date.now()}.${ext || 'png'}`);
  fs.writeFileSync(file, Buffer.from(bytes));
  return file;
});

ipcMain.handle('vscode:open', () => {
  // `code` 是 .cmd，需經 shell 執行
  spawn('code', [cwd], { shell: true, detached: true, stdio: 'ignore' }).unref();
});

ipcMain.handle('folder:reveal', () => shell.openPath(cwd));

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  killTerm();
  app.quit();
});
