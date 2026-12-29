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
const linked = require('./linked');
const { SettingsStore, prepareTodoProject } = require('./settings');
const todos = require('./todos');
const review = require('./review');
const { RemoteSession, pageFiles } = require('./remote');
const { startTunnel, waitUntilReachable, INSTALL_COMMAND } = require('./tunnel');
const QRCode = require('qrcode');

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
let settings = null;
const sessions = new Map(); // session id → pty
const sessionMeta = new Map(); // session id → { cwd, sessionId, task, todo }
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
  // 隱藏中的 New Todo 小視窗不能讓 Keel 關不掉
  win.on('closed', () => { if (todoWin && !todoWin.isDestroyed()) todoWin.destroy(); });
}

// ---- New Todo 小視窗：獨立視窗、永遠在最上層，session 進行中也能新增待辦 ----
// ✕ 或 Esc 只是隱藏（打到一半的內容保留），Create／Cancel 才真的關掉；已開著時再按 New Todo 只是叫出來（不換預設專案）
let todoWin = null;
function openTodoWindow(presetDir) {
  if (todoWin && !todoWin.isDestroyed()) {
    todoWin.show();
    todoWin.focus();
    return;
  }
  todoWin = new BrowserWindow({
    width: 640,
    height: 630,
    title: 'New Todo',
    alwaysOnTop: true,
    backgroundColor: '#1e1e1e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  todoWin.setMenu(null);
  todoWin.loadFile(path.join(__dirname, 'renderer', 'todo-window.html'), { query: { project: presetDir || '' } });
  todoWin.on('close', (e) => {
    if (todoWin.keelClosing) return;
    e.preventDefault();
    todoWin.hide();
  });
}
function closeTodoWindow() {
  if (!todoWin || todoWin.isDestroyed()) return;
  todoWin.keelClosing = true;
  todoWin.close();
  todoWin = null;
}
ipcMain.handle('todoWindow:open', (_e, presetDir) => openTodoWindow(presetDir));
ipcMain.handle('todoWindow:hide', () => todoWin?.hide());
// info：{ created, tagging }（Create）或 null（Cancel）
ipcMain.handle('todoWindow:done', (_e, info) => {
  closeTodoWindow();
  if (info) send('todos:changed', info);
  win?.focus();
});

// 視窗上方的選單：Version（開發者、版本號與版本日期，來自 package.json）＋ Settings（任何畫面都能開設定頁）
function createMenu() {
  const info = (label) => ({ label, enabled: false });
  Menu.setApplicationMenu(Menu.buildFromTemplate([{
    label: 'Version',
    submenu: [
      info(`Developer: ${pkg.author}`),
      info(`Version: ${pkg.version}`),
      info(`Date: ${pkg.versionDate}`),
    ],
  }, {
    label: 'Settings',
    click: () => send('menu:settings'),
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

// ---- 設定：Settings 頁面寫入 <userData>/settings.json，各功能只讀它 ----
// todoProjectOk：統一 Todo 專案已設定且資料夾還在（不在就要再提示）
// 統一 Todo 專案的預設位置：Windows「文件」底下的 Keel Todo（不在安裝資料夾，安裝腳本更新時會整個刪掉安裝資料夾）
const defaultTodoProject = () => path.join(app.getPath('documents'), 'Keel Todo');
const settingsView = () => {
  const s = settings.get();
  return { ...s, todoProjectOk: !!s.todo.project && fs.existsSync(path.join(s.todo.project, 'CLAUDE.md')), todoDefault: defaultTodoProject() };
};
ipcMain.handle('settings:get', () => settingsView());
ipcMain.handle('settings:update', (_e, patch) => {
  try {
    settings.update(patch);
    return { ok: true, settings: settingsView() };
  } catch (err) {
    return { ok: false, error: err.message, settings: settingsView() };
  }
});
// 設定統一 Todo 專案：沒有 CLAUDE.md 就建一份，並加進 Project Panel
function setTodoProject(dir) {
  try {
    const created = prepareTodoProject(dir, rules.applyRules);
    store.add(dir);
    settings.update({ todo: { project: dir } });
    return { ok: true, created, settings: settingsView() };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
ipcMain.handle('settings:pickTodoProject', async () => {
  const r = await dialog.showOpenDialog(win, { title: '選擇統一 Todo 專案的資料夾', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  return setTodoProject(r.filePaths[0]);
});
// Use Default：用「文件\Keel Todo」，資料夾不存在就建立
ipcMain.handle('settings:useDefaultTodoProject', () => {
  const dir = defaultTodoProject();
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch (err) {
    return { ok: false, error: `無法建立 ${dir}：${err.message}` };
  }
  return setTodoProject(dir);
});

// ---- Todo：Project Panel 的專案 ＋ 統一 Todo 專案的 todos/ ----
const sameDir = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
function collectTodos() {
  const view = settingsView();
  const todoProject = view.todoProjectOk ? view.todo.project : '';
  // 待辦可歸屬的 Task 不含「未歸類」
  const taskNames = (list) => list.filter((t) => !t.unassigned).map((t) => t.name);
  const projects = store.list().filter((p) => p.exists).map((p) => ({
    path: p.path, name: p.name, tasks: taskNames(p.tasks), isTodoProject: !!todoProject && sameDir(p.path, todoProject),
  }));
  // 統一 Todo 專案不在 Project Panel 清單時也補進來（session 按鈕要知道它有哪些 Task）
  if (todoProject && !projects.some((p) => p.isTodoProject)) {
    projects.push({ path: todoProject, name: path.basename(todoProject), tasks: taskNames(tasks.readTasks(todoProject)), isTodoProject: true });
  }
  const dirs = projects.map((p) => p.path);
  // 每筆補上專案名稱、是否在統一 Todo 專案、附件資料夾是否存在
  const all = todos.readAllTodos(dirs).map((t) => ({
    ...t,
    projectName: path.basename(t.projectDir),
    inTodoProject: !!todoProject && sameDir(t.projectDir, todoProject),
    hasAttachments: fs.existsSync(path.join(todos.todosDir(t.projectDir), t.name)),
  }));
  return { view, todoProject, projects, all };
}

// 背景跑一次 claude -p 拿結構化結果（一句話建立、補標籤共用；D13，查證與實測見 tasks/Todo.md）
// - 只用使用者自己的訂閱登入：移除 ANTHROPIC_API_KEY（-p 模式下它優先於訂閱登入，會改成 API 計費）
// - --setting-sources ""：不載入使用者的 CLAUDE.md 與設定（實測不加會帶入全域 CLAUDE.md）
// - --tools ""、--no-session-persistence：純文字任務、不留 session；--json-schema 的結果在 structured_output
function askClaude(schema, systemPrompt, text) {
  const args = [
    '-p', '--output-format', 'json',
    '--json-schema', JSON.stringify(schema),
    '--tools', '', '--no-session-persistence', '--setting-sources', '',
    '--model', 'haiku',
    '--system-prompt', systemPrompt,
    text,
  ];
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  return new Promise((resolve) => {
    let out = '';
    let err = '';
    const child = spawn(CLAUDE, args, { cwd: os.tmpdir(), env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const timer = setTimeout(() => { child.kill(); resolve({ ok: false, error: 'Claude 超過 90 秒沒有回應，請再試一次。' }); }, 90000);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, error: `無法執行 claude：${e.message}` }); });
    child.on('close', () => {
      clearTimeout(timer);
      let r;
      try { r = JSON.parse(out); } catch {
        return resolve({ ok: false, error: (err || out || 'claude 沒有輸出').trim().slice(0, 500) });
      }
      // 未登入等錯誤也會以 result 文字回來，is_error 為 true
      if (r.is_error || !r.structured_output) return resolve({ ok: false, error: String(r.result || 'Claude 沒有產生結果，請再試一次或手動填寫。').slice(0, 500) });
      resolve({ ok: true, data: r.structured_output });
    });
  });
}

const existingTags = (all) => [...new Set(all.flatMap((t) => t.tags))];

// 一句話建立：把一句話拆成待辦欄位
ipcMain.handle('todos:parse', async (_e, sentence) => {
  const text = String(sentence || '').trim();
  if (!text) return { ok: false, error: '請先輸入一句話' };
  const { view, all } = collectTodos();
  const categories = view.todo.categories;
  const r = await askClaude(todos.parseSchema(categories), todos.parsePrompt({ tags: existingTags(all) }), text);
  return r.ok ? { ok: true, fields: todos.normalizeParsed(r.data, categories) } : r;
});

// 建立後在背景請 Claude 補標籤（不讓使用者等）：使用者填的全部保留，只加上缺少的（mergeTags），優先沿用既有標籤；
// 補完（或失敗、沒有要加的）都送 todos:changed 帶 tagged，讓畫面拿掉「標籤補充中」
async function autoTag(dir, name) {
  const key = `${dir}|${name}`;
  const t = todos.readTodos(dir).find((x) => x.name === name);
  if (!t) return send('todos:changed', { tagged: key });
  const { all } = collectTodos();
  const r = await askClaude(todos.tagSchema(), todos.tagPrompt({ tags: existingTags(all), given: t.tags }),
    [`標題：${t.title}`, t.category && `類型：${t.category}`, t.description && `說明：${t.description}`].filter(Boolean).join('\n'));
  const fresh = todos.readTodos(dir).find((x) => x.name === name); // 期間使用者可能改過或刪掉
  const merged = fresh && r.ok ? todos.mergeTags(fresh.tags, r.data.tags) : null;
  try {
    if (merged && merged.length > fresh.tags.length) todos.updateTodo(dir, name, { tags: merged });
  } catch { /* 檔案被改壞等：不補 */ }
  send('todos:changed', { tagged: key });
}

// Project View 的 Todo 區塊：這個專案進行中、等回覆的待辦（依期限排序）＋ 已結束的數量
ipcMain.handle('todos:project', (_e, dir) => {
  const view = settingsView();
  const inTodoProject = view.todoProjectOk && sameDir(dir, view.todo.project);
  const list = todos.readTodos(dir).map((t) => ({ ...t, projectName: path.basename(dir), inTodoProject }));
  const groups = todos.groupByDue(list);
  return {
    active: todos.GROUPS.flatMap((g) => groups[g].map((t) => ({ ...t, group: g }))),
    doneCount: todos.doneTodos(list).length,
    inTodoProject,
  };
});

ipcMain.handle('todos:list', () => {
  const { view, todoProject, projects, all } = collectTodos();
  const groups = todos.groupByDue(all);
  return {
    active: todos.GROUPS.flatMap((g) => groups[g].map((t) => ({ ...t, group: g }))),
    done: todos.doneTodos(all),
    summary: todos.summarize(all),
    reminders: todos.reminders(all, new Date(), view.remindDays),
    remindDays: view.remindDays,
    projects,
    todoProject,
    todoProjectOk: view.todoProjectOk,
    todoDefault: view.todoDefault,
    categories: view.todo.categories,
  };
});
// 每筆建立後都在背景補標籤（有填也補充）；tagging: true 讓畫面顯示「標籤補充中」
ipcMain.handle('todos:create', (_e, dir, fields) => {
  try {
    const name = todos.createTodo(dir, fields);
    autoTag(dir, name);
    return { ok: true, name, tagging: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});
ipcMain.handle('todos:update', (_e, dir, name, fields) => attempt(() => todos.updateTodo(dir, name, fields)));
ipcMain.handle('todos:addLog', (_e, dir, name, entry) => attempt(() => todos.addLog(dir, name, entry)));
ipcMain.handle('todos:delete', (_e, dir, name) => attempt(() => todos.deleteTodo(dir, name)));
ipcMain.handle('todos:open', (_e, dir, name) => openInVSCode(path.join(todos.todosDir(dir), `${name}.md`)));
// 附件資料夾 todos/<待辦名稱>/：還沒有就建立再開
ipcMain.handle('todos:attachments', (_e, dir, name) => {
  if (path.basename(name) !== name) return { ok: false, error: `不合法的名稱：${name}` };
  const folder = path.join(todos.todosDir(dir), name);
  fs.mkdirSync(folder, { recursive: true });
  return shell.openPath(folder).then((error) => (error ? { ok: false, error } : { ok: true }));
});
// 連結：網址用瀏覽器開，其他當本機路徑用系統預設程式開
ipcMain.handle('todos:openLink', async (_e, target) => {
  const link = String(target || '').trim();
  if (/^https?:\/\//i.test(link)) {
    await shell.openExternal(link);
    return { ok: true };
  }
  if (!fs.existsSync(link)) return { ok: false, error: `找不到：${link}` };
  const error = await shell.openPath(link);
  return error ? { ok: false, error } : { ok: true };
});

// ---- Review：近一個月所有專案（含統一 Todo 專案）的 session 紀錄與待辦 ----
ipcMain.handle('review:get', () => {
  const { projects } = collectTodos();
  return review.buildReview(projects.map((p) => ({
    path: p.path, name: p.name, tasks: tasks.readTasks(p.path), todos: todos.readTodos(p.path),
  })));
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

// ---- 關聯資料夾 ----
// 路徑以 settings.local.json 為準（包含不是 Keel 加的），描述與勾選從 Keel 設定檔補上
ipcMain.handle('linked:list', (_e, dir) => {
  try {
    return {
      folders: linked.readPaths(dir).map((p) => ({ path: p, ...store.linkedMeta(dir, p), ...linked.folderInfo(p) })),
    };
  } catch (err) {
    return { folders: [], error: err.message };
  }
});
ipcMain.handle('linked:pick', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  return { path: r.filePaths[0], ...linked.folderInfo(r.filePaths[0]) };
});
ipcMain.handle('linked:info', (_e, folder) => linked.folderInfo(folder));

// 寫 settings.local.json 前先看 git：已被追蹤 → 不寫；未追蹤也未排除 → 回傳 needIgnore，畫面問過使用者再呼叫 linked:ignore
function settingsWritable(dir) {
  const state = linked.gitState(dir);
  if (state === 'tracked') {
    throw new Error(`${linked.LOCAL_SETTINGS} 已被 git 追蹤，寫入路徑會把本機絕對路徑 commit 出去。請先執行 git rm --cached ${linked.LOCAL_SETTINGS} 並加進 .gitignore。`);
  }
  return state !== 'untracked';
}

// item：{ path, description, loadClaudeMd, oldPath? }；oldPath 有值是 Edit
ipcMain.handle('linked:save', (_e, dir, item) => {
  try {
    const folder = path.resolve(item.path.trim());
    const renamed = item.oldPath && linked.norm(item.oldPath) !== linked.norm(folder);
    if (!item.oldPath || renamed) {
      if (!linked.folderInfo(folder).exists) throw new Error(`資料夾不存在：${folder}`);
      if (linked.norm(folder) === linked.norm(dir)) throw new Error('不能把專案資料夾本身加為關聯資料夾。');
      if (linked.readPaths(dir).some((p) => linked.norm(p) === linked.norm(folder))) throw new Error(`已經是關聯資料夾：${folder}`);
      if (!settingsWritable(dir)) return { ok: false, needIgnore: true };
      if (renamed) linked.replacePath(dir, item.oldPath, folder);
      else linked.addPath(dir, folder);
    }
    if (renamed) store.setLinkedMeta(dir, item.oldPath, null);
    const loadClaudeMd = item.loadClaudeMd ?? store.linkedMeta(dir, item.oldPath || folder).loadClaudeMd;
    store.setLinkedMeta(dir, folder, { description: item.description, loadClaudeMd });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});
ipcMain.handle('linked:setLoad', (_e, dir, folder, load) => attempt(() =>
  store.setLinkedMeta(dir, folder, { ...store.linkedMeta(dir, folder), loadClaudeMd: load })));
ipcMain.handle('linked:remove', (_e, dir, folder) => {
  try {
    if (!settingsWritable(dir)) return { ok: false, needIgnore: true };
    linked.removePath(dir, folder);
    store.setLinkedMeta(dir, folder, null);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});
ipcMain.handle('linked:ignore', (_e, dir) => attempt(() => linked.ignoreSettings(dir)));

ipcMain.handle('tasks:prompt',(_e, kind, task, sessionId, todo) =>
  (kind === 'end' ? tasks.endPrompt : tasks.commitPrompt)(task, sessionId, todo));
ipcMain.handle('tasks:open', (_e, dir, name) => openInVSCode(path.join(dir, 'tasks', `${name}.md`)));

// ---- Session：在專案資料夾直接執行 claude ----
// mode：{ task } 在 Task 底下開新 session；{ resume, task?, todo? } 接續舊 session；
// { todo } 從沒有指定 Task 的待辦開；{} 未歸類 session（記在「未歸類」Task）
// 回傳的 task／todo 是這個 session 實際歸屬，畫面用它決定 Commit & Push／End Session 的指令
function claudeArgs(cwd, mode) {
  // mode.todo：從待辦開的 session，初始 prompt 多帶「要處理哪筆待辦」
  const todo = mode.todo && path.basename(mode.todo) === mode.todo ? mode.todo : '';
  // 接續時再帶一次規則：文件說 resume 會沿用原本記錄的系統提示，
  // 這裡再帶一次是為了讓規則改版前開的 session 也拿到新規則（新的是否取代舊的，待實測）
  if (mode.resume) {
    const args = ['--resume', mode.resume];
    if (mode.task) args.push('--append-system-prompt', tasks.sessionRules(mode.task, mode.resume));
    else if (todo) args.push('--append-system-prompt', todos.sessionRules(todo));
    return { args, sessionId: mode.resume, task: mode.task, todo: mode.task ? '' : todo };
  }
  const sessionId = randomUUID();
  if (mode.task) {
    tasks.appendSession(cwd, mode.task, sessionId);
    return {
      sessionId,
      task: mode.task,
      args: [
        '--session-id', sessionId,
        '--name', mode.task,
        '--append-system-prompt', tasks.taskPrompt(mode.task, sessionId),
        todo ? `請先讀 tasks/${mode.task}.md。${todos.sessionPrompt(todo)}`
          : `請先讀 tasks/${mode.task}.md，用三行以內說明目標、目前現況與下一步；目標是空的就請我說明這個 Task 要做什麼。`,
      ],
    };
  }
  // 沒有指定 Task 的待辦：紀錄以待辦檔為準，Keel 在處理紀錄記下 session UUID，不寫進「未歸類」
  if (todo) {
    try { todos.addLog(cwd, todo, todos.sessionLog(sessionId)); } catch { /* 待辦檔不見等：照樣開 session */ }
    return {
      sessionId,
      todo,
      args: ['--session-id', sessionId, '--append-system-prompt', todos.sessionRules(todo), todos.sessionPrompt(todo)],
    };
  }
  tasks.ensureUnassigned(cwd);
  tasks.appendSession(cwd, tasks.UNASSIGNED, sessionId);
  return {
    sessionId,
    task: tasks.UNASSIGNED,
    args: ['--session-id', sessionId, '--append-system-prompt', tasks.unassignedPrompt(sessionId)],
  };
}

// 未歸類 session 結束：沒寫紀錄的空標題刪掉（搬到其他 Task 的找不到，不動）
function cleanupSession(meta) {
  if (meta?.task !== tasks.UNASSIGNED) return;
  try { tasks.removeEmptySession(meta.cwd, tasks.UNASSIGNED, meta.sessionId); } catch { /* 檔案被鎖等：留著 */ }
}

// 勾了載入 CLAUDE.md 的關聯資料夾：另外用 --add-dir 帶入，並只為這個 session 設環境變數，
// 讓 Claude Code 載入它們的 CLAUDE.md（settings 的 additionalDirectories 不受這個變數影響，2026-12-18 實測）
// --add-dir 收多個值，放在最前面，免得吃掉最後的初始 prompt
function linkedClaudeMd(cwd) {
  let paths = [];
  try { paths = linked.readPaths(cwd); } catch { /* settings 壞掉：不帶 */ }
  const dirs = paths.filter((p) => store.linkedMeta(cwd, p).loadClaudeMd && linked.folderInfo(p).hasClaudeMd);
  if (!dirs.length) return { args: [], env: process.env };
  return {
    args: dirs.flatMap((p) => ['--add-dir', p]),
    env: { ...process.env, CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD: '1' },
  };
}

ipcMain.handle('session:start', (_e, { cwd, cols, rows, mode = {} }) => {
  const id = nextId++;
  const { args, sessionId, task, todo } = claudeArgs(cwd, mode);
  const extra = linkedClaudeMd(cwd);
  const term = pty.spawn(CLAUDE, [...extra.args, ...args], {
    name: 'xterm-256color',
    cols,
    rows,
    cwd,
    env: extra.env,
  });
  sessions.set(id, term);
  sessionMeta.set(id, { cwd, sessionId, task, todo });
  deskSize.set(id, { cols, rows });
  term.onData((data) => {
    send('pty:data', id, data);
    remotes.get(id)?.remote.output(data);
  });
  term.onExit(({ exitCode }) => {
    sessions.delete(id);
    deskSize.delete(id);
    cleanupSession(sessionMeta.get(id));
    sessionMeta.delete(id);
    stopRemote(id, 'session-ended');
    send('pty:exit', id, exitCode);
  });
  return { id, sessionId, task, todo };
});

ipcMain.on('pty:input', (_e, id, data) => sessions.get(id)?.write(data));
ipcMain.on('pty:resize', (_e, id, cols, rows) => {
  if (!(cols > 0 && rows > 0)) return;
  deskSize.set(id, { cols, rows });
  if (remotes.get(id)?.size) return; // 手機連著時用手機的大小，離開後再套用
  sessions.get(id)?.resize(cols, rows);
  remotes.get(id)?.remote.resize(cols, rows);
});
ipcMain.handle('session:kill', (_e, id) => {
  stopRemote(id, 'session-ended');
  try { sessions.get(id)?.kill(); } catch { /* 已結束 */ }
  sessions.delete(id);
  cleanupSession(sessionMeta.get(id));
  sessionMeta.delete(id);
});

// ---- 遠端操作（Remote）：每個 session 一個本機伺服器 ＋ Quick Tunnel，見 src/remote.js、src/tunnel.js ----
const remotes = new Map(); // session id → { remote, tunnel, url, ready, qr, expiresAt, logs, size }
const deskSize = new Map(); // session id → Keel 畫面上 terminal 的大小（手機離開後恢復用）
const remoteStarting = new Map(); // session id → 啟動中的 Promise（連按兩次不會開兩個）

function remoteInfo(id) {
  const r = remotes.get(id);
  if (!r) return null;
  return { url: r.url, ready: r.ready, qr: r.qr, pin: r.remote.pin, state: r.remote.state, expiresAt: r.expiresAt, logs: r.logs };
}

const remoteChanged = (id) => send('remote:changed', id, remoteInfo(id));

async function startRemote(id) {
  const term = sessions.get(id);
  if (!term) throw new Error('session 已結束');
  const expiresInMs = settings.get().remote.hours * 3600_000; // Settings 的 Remote 區塊；改了只影響之後開的
  const remote = new RemoteSession({
    write: (data) => term.write(data),
    snapshot: () => requestSnapshot(id),
    files: pageFiles(),
    expiresInMs,
  });
  await remote.start();
  let tunnel;
  try {
    tunnel = await startTunnel(remote.port);
  } catch (err) {
    remote.stop();
    throw err;
  }
  remote.allowOrigin(tunnel.url);
  // openExternalBrowser=1：從 LINE 點開時改用手機預設的瀏覽器（LINE 內建瀏覽器的等寬字型會讓排版跑掉）
  const url = `${tunnel.url}/${remote.token}/?openExternalBrowser=1`;
  // 確認手機連得到才給 QR code（新網址 DNS 要約 10 秒才生效）；逾時照樣給，面板加提示
  const ready = await waitUntilReachable(url, { isStopped: () => tunnel.stopped });
  if (tunnel.stopped || !sessions.has(id)) {
    tunnel.stop();
    remote.stop();
    throw new Error(tunnel.stopped && sessions.has(id) ? 'cloudflared 已結束，請再按一次 Remote' : 'session 已結束');
  }
  const r = { remote, tunnel, url, ready, qr: await QRCode.toDataURL(url, { margin: 1, width: 240 }), expiresAt: Date.now() + expiresInMs, logs: [] };
  remotes.set(id, r);
  remote.on('state', () => remoteChanged(id));
  remote.on('log', (entry) => {
    r.logs.push({ ...entry, time: entry.time.getTime() });
    remoteChanged(id);
  });
  remote.once('stopped', () => {
    tunnel.stop();
    if (remotes.get(id) === r) remotes.delete(id);
    remoteChanged(id);
  });
  tunnel.on('exit', () => remote.stop('tunnel'));
  remote.on('size', (size) => applyRemoteSize(id, r, size));
  return remoteInfo(id);
}

// 手機連上就用手機的寬度（電腦畫面暫時變窄），離開後恢復 Keel 畫面的大小
function applyRemoteSize(id, r, size) {
  r.size = size;
  const term = sessions.get(id);
  const target = size || deskSize.get(id);
  if (!term || !target) return;
  try { term.resize(target.cols, target.rows); } catch { /* 已結束 */ }
  r.remote.resize(target.cols, target.rows);
  send('remote:size', id, size, deskSize.get(id));
}

function stopRemote(id, reason) {
  remotes.get(id)?.remote.stop(reason);
}

ipcMain.handle('remote:start', async (_e, id) => {
  if (remotes.has(id)) return remoteInfo(id);
  if (!remoteStarting.has(id)) remoteStarting.set(id, startRemote(id).finally(() => remoteStarting.delete(id)));
  try {
    return await remoteStarting.get(id);
  } catch (err) {
    return { error: err.message, install: err.code === 'NO_CLOUDFLARED' ? INSTALL_COMMAND : null };
  }
});
ipcMain.handle('remote:info', (_e, id) => remoteInfo(id));
ipcMain.handle('remote:stop', (_e, id) => stopRemote(id, 'stop'));

// 手機連入時，向畫面要目前 terminal 的快照（@xterm/addon-serialize）
let nextSnapshot = 1;
const snapshotWaiters = new Map();
function requestSnapshot(id) {
  const req = nextSnapshot++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { snapshotWaiters.delete(req); reject(new Error('snapshot timeout')); }, 5000);
    snapshotWaiters.set(req, (snap) => { clearTimeout(timer); resolve(snap); });
    send('remote:snapshot', id, req);
  });
}
ipcMain.on('remote:snapshot', (_e, req, snap) => {
  const done = snapshotWaiters.get(req);
  snapshotWaiters.delete(req);
  done?.(snap);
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
  settings = new SettingsStore(path.join(app.getPath('userData'), 'settings.json'));
  createMenu();
  createWindow();
});

app.on('window-all-closed', () => {
  for (const id of remotes.keys()) stopRemote(id, 'quit');
  for (const meta of sessionMeta.values()) cleanupSession(meta);
  for (const term of sessions.values()) {
    try { term.kill(); } catch { /* 已結束 */ }
  }
  app.quit();
});
