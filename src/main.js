// Keel 主程序：建立視窗、管理多個 session 的 pty（terminal 後端）、專案清單、檔案與外部程式
const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const { randomUUID } = require('crypto');
const pty = require('node-pty');
const { ProjectStore } = require('./projects');
const pkg = require('../package.json');
const tasks = require('./tasks');
const rules = require('./rules');

// 從 PATH 找 claude.exe；找不到就交給系統解析
function findClaude() {
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    const exe = path.join(dir, 'claude.exe');
    if (dir && fs.existsSync(exe)) return exe;
  }
  return 'claude.exe';
}
const CLAUDE = findClaude();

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
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

// 視窗上方的選單：只有 Version，列出開發者、版本號與版本日期（來自 package.json）
function createMenu() {
  const info = (label) => ({ label, enabled: false });
  Menu.setApplicationMenu(Menu.buildFromTemplate([{
    label: 'Version',
    submenu: [
      info(`Developer: ${pkg.author}`),
      info(`Version: ${pkg.version}`),
      info(`Date: ${pkg.versionDate}`),
    ],
  }]));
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
ipcMain.handle('projects:remove', (_e, dir) => {
  tasks.unwatchTasks(dir);
  return store.remove(dir);
});

// ---- Task ----
// 畫面讀過某專案的 Task 清單後就開始監看它的 tasks/，檔案一變就通知畫面重繪
const watchTasks = (dir) => tasks.watchTasks(dir, (changed) => send('tasks:changed', changed));

ipcMain.handle('tasks:list', (_e, dir) => {
  watchTasks(dir);
  try { tasks.writeIndex(dir); } catch { /* 唯讀等情況：清單照樣顯示 */ }
  return tasks.readTasks(dir);
});
// 寫檔類操作統一回傳 { ok, error }，讓畫面顯示錯誤訊息
const attempt = (fn) => {
  try {
    fn();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
};
ipcMain.handle('tasks:create', (_e, dir, name, goal) => attempt(() => {
  tasks.createTask(dir, name, goal);
  watchTasks(dir);
}));
ipcMain.handle('tasks:setGoal', (_e, dir, name, goal) => attempt(() => tasks.setGoal(dir, name, goal)));
ipcMain.handle('tasks:setStatus', (_e, dir, name, status) => attempt(() => tasks.setStatus(dir, name, status)));
ipcMain.handle('tasks:delete', (_e, dir, name) => attempt(() => tasks.deleteTask(dir, name)));
// ---- CLAUDE.md 裡的 Keel 規則：改使用者的檔案前，畫面先讓使用者看內容並確認 ----
ipcMain.handle('rules:status', (_e, dir) => ({
  state: rules.rulesStatus(dir),
  skipped: store.rulesSkipped(dir),
  block: rules.RULES_BLOCK,
}));
ipcMain.handle('rules:apply', (_e, dir) => attempt(() => rules.applyRules(dir)));
ipcMain.handle('rules:skip', (_e, dir) => store.skipRules(dir));

ipcMain.handle('tasks:prompt', (_e, kind, task, sessionId) =>
  (kind === 'end' ? tasks.endPrompt : tasks.commitPrompt)(task, sessionId));
ipcMain.handle('tasks:open', (_e, dir, name) => openInVSCode(path.join(dir, 'tasks', `${name}.md`)));

// ---- Session：在專案資料夾直接執行 claude ----
// mode：{ task } 在 Task 底下開新 session；{ resume, task? } 接續舊 session；{} 未歸類 session
function claudeArgs(cwd, mode) {
  // 接續 Task 的 session 時再帶一次進度檔規則：文件說 resume 會沿用原本記錄的系統提示，
  // 這裡再帶一次是為了讓規則改版前開的 session 也拿到新規則（新的是否取代舊的，待實測）
  if (mode.resume) {
    const args = ['--resume', mode.resume];
    if (mode.task) args.push('--append-system-prompt', tasks.taskPrompt(mode.task, mode.resume));
    return { args, sessionId: mode.resume };
  }
  const sessionId = randomUUID();
  if (mode.task) {
    tasks.appendSession(cwd, mode.task, sessionId);
    return {
      sessionId,
      args: [
        '--session-id', sessionId,
        '--name', mode.task,
        '--append-system-prompt', tasks.taskPrompt(mode.task, sessionId),
        `請先讀 tasks/${mode.task}.md，用三行以內說明目標、目前現況與下一步；目標是空的就請我說明這個 Task 要做什麼。`,
      ],
    };
  }
  return { sessionId, args: ['--session-id', sessionId, '--append-system-prompt', tasks.UNASSIGNED_PROMPT] };
}

ipcMain.handle('session:start', (_e, { cwd, cols, rows, mode = {} }) => {
  const id = nextId++;
  const { args, sessionId } = claudeArgs(cwd, mode);
  const term = pty.spawn(CLAUDE, args, {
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
  return { id, sessionId };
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

// `code` 是 .cmd，需經 shell 執行
function openInVSCode(target) {
  spawn('code', [`"${target}"`], { shell: true, detached: true, stdio: 'ignore' }).unref();
}

ipcMain.handle('folder:reveal', (_e, dir) => shell.openPath(dir));

app.whenReady().then(() => {
  store = new ProjectStore(path.join(app.getPath('userData'), 'projects.json'));
  createMenu();
  createWindow();
});

app.on('window-all-closed', () => {
  for (const term of sessions.values()) {
    try { term.kill(); } catch { /* 已結束 */ }
  }
  app.quit();
});
