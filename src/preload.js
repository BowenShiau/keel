// 只把需要的功能開放給畫面（renderer），不直接暴露 Node.js
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('keel', {
  listProjects: () => ipcRenderer.invoke('projects:list'),
  addProject: () => ipcRenderer.invoke('projects:add'),
  removeProject: (dir) => ipcRenderer.invoke('projects:remove', dir),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  pickTodoProject: () => ipcRenderer.invoke('settings:pickTodoProject'),
  useDefaultTodoProject: () => ipcRenderer.invoke('settings:useDefaultTodoProject'),
  onOpenSettings: (fn) => ipcRenderer.on('menu:settings', () => fn()),

  listTodos: () => ipcRenderer.invoke('todos:list'),
  projectTodos: (dir) => ipcRenderer.invoke('todos:project', dir),
  parseTodo: (sentence) => ipcRenderer.invoke('todos:parse', sentence),
  onTodosChanged: (fn) => ipcRenderer.on('todos:changed', () => fn()),
  createTodo: (dir, fields) => ipcRenderer.invoke('todos:create', dir, fields),
  updateTodo: (dir, name, fields) => ipcRenderer.invoke('todos:update', dir, name, fields),
  addTodoLog: (dir, name, entry) => ipcRenderer.invoke('todos:addLog', dir, name, entry),
  deleteTodo: (dir, name) => ipcRenderer.invoke('todos:delete', dir, name),
  openTodoFile: (dir, name) => ipcRenderer.invoke('todos:open', dir, name),
  openTodoAttachments: (dir, name) => ipcRenderer.invoke('todos:attachments', dir, name),
  openTodoLink: (target) => ipcRenderer.invoke('todos:openLink', target),

  listTasks: (dir) => ipcRenderer.invoke('tasks:list', dir),
  createTask: (dir, name, goal) => ipcRenderer.invoke('tasks:create', dir, name, goal),
  setTaskGoal: (dir, name, goal) => ipcRenderer.invoke('tasks:setGoal', dir, name, goal),
  setTaskStatus: (dir, name, status) => ipcRenderer.invoke('tasks:setStatus', dir, name, status),
  deleteTask: (dir, name) => ipcRenderer.invoke('tasks:delete', dir, name),
  openTaskFile: (dir, name) => ipcRenderer.invoke('tasks:open', dir, name),
  taskPrompt: (kind, task, sessionId) => ipcRenderer.invoke('tasks:prompt', kind, task, sessionId),
  rulesStatus: (dir) => ipcRenderer.invoke('rules:status', dir),
  applyRules: (dir) => ipcRenderer.invoke('rules:apply', dir),
  skipRules: (dir) => ipcRenderer.invoke('rules:skip', dir),
  listLinked: (dir) => ipcRenderer.invoke('linked:list', dir),
  pickLinked: () => ipcRenderer.invoke('linked:pick'),
  linkedInfo: (folder) => ipcRenderer.invoke('linked:info', folder),
  saveLinked: (dir, item) => ipcRenderer.invoke('linked:save', dir, item),
  setLinkedLoad: (dir, folder, load) => ipcRenderer.invoke('linked:setLoad', dir, folder, load),
  removeLinked: (dir, folder) => ipcRenderer.invoke('linked:remove', dir, folder),
  ignoreLocalSettings: (dir) => ipcRenderer.invoke('linked:ignore', dir),
  onTasksChanged:(fn) => ipcRenderer.on('tasks:changed', (_e, dir) => fn(dir)),

  startSession: (cwd, cols, rows, mode) => ipcRenderer.invoke('session:start', { cwd, cols, rows, mode }),
  killSession: (id) => ipcRenderer.invoke('session:kill', id),
  input: (id, data) => ipcRenderer.send('pty:input', id, data),
  resize: (id, cols, rows) => ipcRenderer.send('pty:resize', id, cols, rows),
  onData: (fn) => ipcRenderer.on('pty:data', (_e, id, d) => fn(id, d)),
  onExit: (fn) => ipcRenderer.on('pty:exit', (_e, id, code) => fn(id, code)),

  saveImage: (bytes, ext) => ipcRenderer.invoke('image:save', { bytes, ext }),
  // 拖曳進來的檔案取本機路徑（Electron 32 起 File.path 已移除）
  pathForFile: (file) => webUtils.getPathForFile(file),
  revealFolder: (dir) => ipcRenderer.invoke('folder:reveal', dir),
});
