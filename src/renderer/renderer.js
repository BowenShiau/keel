// Keel 畫面：Project Panel（啟動畫面）與 Session 畫面（Sidebar ＋ 分頁 ＋ Project View／Terminal ＋ Composer）
const $ = (id) => document.getElementById(id);
const input = $('input');
const hint = $('hint');

const TASKS_TAB = 'tasks'; // 每個專案固定的第一個分頁：Project View（Task 清單）
const UNASSIGNED_TASK = '未歸類'; // 每個專案固定的「未歸類」Task，與 src/tasks.js 的 UNASSIGNED 相同

const openProjects = new Map(); // 專案路徑 → project（Sidebar 順序）
const activeTab = new Map(); // 專案路徑 → TASKS_TAB 或 session id
const sessions = new Map(); // session id → { id, sessionId, no, label, task, project, term, fit, el, startedAt, ended }
const sessionCounter = new Map(); // 專案路徑 → 已開過幾個未歸類 session（分頁編號用）
let activeProject = null; // 目前專案路徑

const sessionsOf = (projectPath) => [...sessions.values()].filter((s) => s.project.path === projectPath);
const currentSession = () => sessions.get(activeTab.get(activeProject));

// el、button、buildTodoForm 等共用函式在 shared.js（New Todo 小視窗也用）

// session 的時間：開始時間，最後紀錄在之後的日子就加上「→ 最後日期」（同一年只寫月-日）
function sessionWhen(s) {
  const start = s.when.slice(0, 10);
  if (!s.last || s.last <= start) return s.when;
  return `${s.when} → ${s.last.slice(0, 4) === start.slice(0, 4) ? s.last.slice(5) : s.last}`;
}

// session 紀錄：「#### YYYY-MM-DD」日期小標題顯示成小標，其他照原文
function notesNodes(notes) {
  const nodes = [];
  let lines = [];
  const flush = () => {
    const text = lines.join('\n').trim();
    if (text) nodes.push(text);
    lines = [];
  };
  for (const line of notes.split(/\r?\n/)) {
    const day = line.match(/^#### (.+)$/);
    if (!day) { lines.push(line); continue; }
    flush();
    nodes.push(el('div', { className: 'task-notes-day', textContent: day[1] }));
  }
  flush();
  return nodes;
}


// ---------------- Project Panel ----------------

// 最上層的畫面，同時只顯示一個
const VIEWS = ['panel-view', 'session-view', 'settings-view', 'todo-view', 'review-view'];
const currentView = () => VIEWS.find((id) => !$(id).classList.contains('hidden'));
function showView(id) {
  for (const v of VIEWS) $(v).classList.toggle('hidden', v !== id);
}

// Settings、Todo 這類頁面：記住從哪個畫面進來，按 Back 回去
const returnTo = {};
function enterView(id) {
  const from = currentView();
  if (from && from !== id) returnTo[id] = from;
  showView(id);
}
function leaveView(id) {
  const to = returnTo[id];
  if (to === 'session-view') {
    showSessions();
    refitActive();
  } else if (to === 'todo-view') {
    showView('todo-view');
    renderTodos();
  } else {
    showPanel();
  }
}

function showPanel() {
  showView('panel-view');
  renderProjects();
}

function showSessions() {
  showView('session-view');
}

function timeAgo(ms) {
  if (!ms) return '';
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return '剛剛';
  if (min < 60) return `${min} 分鐘前`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} 小時前`;
  return `${Math.round(h / 24)} 天前`;
}

function taskSummary(all) {
  const tasks = all.filter((t) => !t.unassigned); // 「未歸類」不算
  if (!tasks.length) return '尚無 Task';
  const count = (s) => tasks.filter((t) => t.status === s).length;
  return ['Active', 'Paused', 'Done']
    .filter((s) => count(s))
    .map((s) => `${count(s)} ${s}`)
    .join(' · ');
}

// ---------------- 右側面板：期限提醒 ＋ 進行中的待辦 ----------------
// 所有畫面都顯示，可收合成一條細邊（狀態存在 localStorage，讀不到就預設展開）。之後 Schedule 的期限也放進來。
// 資料來自 keel.listTodos()；Todo 頁面重讀時一併更新，回到 Keel 視窗時（最多 10 秒一次）也重讀
const RP_OTHERS_MAX = 30; // 提醒以外的待辦最多列幾筆，其餘「+N more」
const RP_KEY = 'keel.rightPanelCollapsed';
let rpCollapsed = false;
try { rpCollapsed = localStorage.getItem(RP_KEY) === '1'; } catch { /* 預設展開 */ }
let rpLoadedAt = 0;

async function renderRightPanel() {
  rpLoadedAt = Date.now();
  drawRightPanel(await keel.listTodos());
}

function toggleRightPanel() {
  rpCollapsed = !rpCollapsed;
  try { localStorage.setItem(RP_KEY, rpCollapsed ? '1' : '0'); } catch { /* 只影響下次開啟 */ }
  drawRightPanel(todoData);
}

function drawRightPanel(d) {
  const box = $('right-panel');
  if (!d) return;
  todoData = d;
  const today = todayStr();
  const overdue = d.reminders.filter((t) => t.due < today).length;
  box.classList.toggle('collapsed', rpCollapsed);
  if (rpCollapsed) {
    const n = d.reminders.length;
    return box.replaceChildren(
      button('⟨', toggleRightPanel, { className: 'rp-toggle', title: '展開待辦面板' }),
      n ? el('div', { className: `rp-badge${overdue ? ' warn' : ''}`, textContent: n, title: `期限提醒 ${n} 筆（逾期 ${overdue}）` }) : null,
      el('div', { className: 'rp-vertical', textContent: 'Todos' }));
  }
  const row = (t) => {
    const r = el('div', { className: 'rp-row', title: `${t.title}\n${whereText(t)}` },
      el('div', { className: 'rp-title', textContent: t.title }),
      el('div', { className: `rp-sub${t.group === 'overdue' || (t.due && t.due < today && /^\d/.test(t.due)) ? ' warn' : ''}`,
        textContent: [dueText(t), whereText(t)].filter(Boolean).join(' · ') }));
    r.addEventListener('click', () => openTodoPage({ todo: t }));
    return r;
  };
  const remindKeys = new Set(d.reminders.map(todoKey));
  const others = d.active.filter((t) => !remindKeys.has(todoKey(t)));
  const more = others.length - RP_OTHERS_MAX;
  box.replaceChildren(...[
    el('div', { className: 'rp-head' },
      el('span', { className: 'rp-heading', textContent: 'Todos' }),
      el('span', { className: 'spacer' }),
      button('↻', () => renderRightPanel(), { className: 'rp-icon', title: '重新讀取' }),
      button('⟩', toggleRightPanel, { className: 'rp-icon', title: '收合' })),
    el('div', { className: 'rp-body' }, ...[
      el('div', { className: 'rp-section' }, 'Reminders',
        el('span', { className: 'muted rp-count', textContent: d.reminders.length
          ? [overdue && `逾期 ${overdue}`, d.reminders.length - overdue && `${d.remindDays} 天內 ${d.reminders.length - overdue}`].filter(Boolean).join(' · ')
          : '沒有' })),
      ...d.reminders.map(row),
      el('div', { className: 'rp-section' }, `Open（${d.active.length}）`),
      ...others.slice(0, RP_OTHERS_MAX).map(row),
      !d.active.length ? el('div', { className: 'muted rp-empty', textContent: '還沒有待辦。' }) : null,
      more > 0 ? el('div', { className: 'muted rp-empty', textContent: `+${more} more` }) : null,
    ].filter(Boolean)),
    el('div', { className: 'rp-foot' },
      button('New Todo', () => openTodoPage({ newFor: '' }), { className: 'primary' }),
      button('Open Todos', () => openTodoPage())),
  ]);
}

// 回到 Keel 視窗時重讀（Claude 在 session 裡改了待辦檔也看得到），最多 10 秒一次
window.addEventListener('focus', () => {
  if (Date.now() - rpLoadedAt > 10000) renderRightPanel();
});

async function renderProjects() {
  renderRightPanel();
  const list = $('project-list');
  const projects = await keel.listProjects();
  list.replaceChildren();
  if (!projects.length) {
    list.append(el('div', { className: 'empty', textContent: '還沒有專案。按 Add Project 加入一個資料夾。' }));
    return;
  }
  for (const p of projects) {
    const remove = button('✕', async () => {
      await keel.removeProject(p.path);
      renderProjects();
    }, { className: 'card-remove', title: '從清單移除（不會刪除資料夾）' });
    const card = el('div', { className: `card${p.exists ? '' : ' missing'}` },
      el('div', { className: 'card-head' },
        el('span', { className: 'card-name', textContent: p.name }),
        cardStatus(p.path),
        !p.exists ? el('span', { className: 'badge warn', textContent: '資料夾不存在' })
          : !p.hasClaudeMd ? el('span', { className: 'badge warn', textContent: '無 CLAUDE.md' }) : null,
        remove),
      el('div', { className: 'card-path', textContent: p.path, title: p.path }),
      el('div', { className: 'card-meta' },
        el('span', { textContent: taskSummary(p.tasks) }),
        p.lastUsed ? el('span', { textContent: `上次使用 ${timeAgo(p.lastUsed)}` }) : null));
    // 已有 session → 回到最後使用的分頁；沒有 → 進入 Project View
    if (p.exists) card.addEventListener('click', () => openProject(p));
    list.append(card);
  }
}

// ---------------- Settings ----------------
// 一個頁面分功能區塊（General、Todo…）；改了馬上寫回設定檔，沒有 Save 按鈕。
// section：要捲到的區塊（例：從 Todo 頁面按 Settings 時傳 'todo'）
function showSettings(section) {
  enterView('settings-view');
  renderSettings(section);
}

// 區塊標題旁的訊息：Saved 或錯誤
function settingsNote() {
  const note = el('span', { className: 'settings-note' });
  note.show = (msg, error) => {
    note.textContent = msg;
    note.classList.toggle('error', !!error);
    clearTimeout(note.t);
    if (!error) note.t = setTimeout(() => (note.textContent = ''), 2000);
  };
  return note;
}

async function saveSettings(patch, note) {
  const r = await keel.updateSettings(patch);
  if (r.ok) note.show('Saved');
  else note.show(r.error, true);
  return r;
}

async function renderSettings(section) {
  const s = await keel.getSettings();
  const body = $('settings-body');

  const generalNote = settingsNote();
  const days = el('input', { type: 'number', min: 0, max: 60, value: s.remindDays, className: 'task-input settings-number' });
  days.addEventListener('change', async () => {
    const r = await saveSettings({ remindDays: Number(days.value) }, generalNote);
    if (!r.ok) days.value = r.settings.remindDays;
  });

  const todoNote = settingsNote();
  const categories = el('textarea', { className: 'task-input settings-list', value: s.todo.categories.join('\n'), rows: 8 });
  categories.addEventListener('change', async () => {
    const r = await saveSettings({ todo: { categories: categories.value.split(/\r?\n/) } }, todoNote);
    categories.value = r.settings.todo.categories.join('\n'); // 去掉空行與重複
  });
  const pick = async () => {
    const r = await keel.pickTodoProject();
    if (!r) return;
    if (!r.ok) { todoNote.show(r.error, true); return; }
    await renderSettings('todo');
  };
  const useDefault = async () => {
    const r = await keel.useDefaultTodoProject();
    if (!r.ok) { todoNote.show(r.error, true); return; }
    await renderSettings('todo');
  };
  const isDefault = !!s.todo.project && sameDir(s.todo.project, s.todoDefault);
  const clear = async () => {
    if (!confirm('清除統一 Todo 專案的設定？資料夾與裡面的待辦不會刪除。')) return;
    await keel.updateSettings({ todo: { project: '' } });
    renderSettings('todo');
  };
  const project = s.todo.project;

  const remoteNote = settingsNote();
  const hours = el('input', { type: 'number', min: 1, max: 72, value: s.remote.hours, className: 'task-input settings-number' });
  hours.addEventListener('change', async () => {
    const r = await saveSettings({ remote: { hours: Number(hours.value) } }, remoteNote);
    if (!r.ok) hours.value = r.settings.remote.hours;
  });

  const general = el('section', { className: 'settings-section', id: 'settings-general' },
    el('h2', {}, 'General', generalNote),
    el('div', { className: 'settings-grid' },
      el('label', { textContent: '期限提醒天數' }),
      el('div', {}, days, el('div', { className: 'muted settings-help', textContent: '右側面板的 Reminders 列出逾期，以及這麼多天內到期的項目（Todo，之後含 Schedule）。' }))));
  const todo = el('section', { className: 'settings-section', id: 'settings-todo' },
    el('h2', {}, 'Todo', todoNote),
    el('div', { className: 'settings-grid' },
      el('label', { textContent: '統一 Todo 專案' }),
      el('div', {},
        el('div', { className: 'settings-row' },
          el('span', { className: project ? 'settings-path' : 'muted', textContent: project || '尚未設定', title: project }),
          isDefault && s.todoProjectOk ? null : button('Use Default', useDefault, { className: project ? '' : 'primary', title: `使用預設位置：${s.todoDefault}` }),
          button(project ? 'Change Folder' : 'Choose Folder', pick),
          project ? button('Clear', clear) : null),
        project && !s.todoProjectOk ? el('div', { className: 'badge warn', textContent: '資料夾或其中的 CLAUDE.md 不見了，請重新選擇' }) : null,
        el('div', { className: 'muted settings-help', textContent: `放不屬於任何專案的待辦。Use Default 使用預設位置 ${s.todoDefault}（Windows 的「文件」底下，Keel 更新時不會被刪）；想放別處就按 ${project ? 'Change Folder' : 'Choose Folder'} 自己選。資料夾沒有 CLAUDE.md 時，Keel 會建一份並加進 Project Panel。` })),
      el('label', { textContent: '類型' }),
      el('div', {}, categories, el('div', { className: 'muted settings-help', textContent: '一行一個。New Todo 的類型下拉選單用這份清單；刪掉的類型不影響既有待辦。' }))));
  const remote = el('section', { className: 'settings-section', id: 'settings-remote' },
    el('h2', {}, 'Remote', remoteNote),
    el('div', { className: 'settings-grid' },
      el('label', { textContent: '時限（小時）' }),
      el('div', {}, hours, el('div', { className: 'muted settings-help', textContent: '遠端操作開啟後，超過這麼多小時自動失效（1～72）。只影響之後開的 Remote，已經開著的照原本的時限。' }))));
  body.replaceChildren(general, todo, remote);
  if (section) $(`settings-${section}`)?.scrollIntoView();
}

keel.onOpenSettings(() => showSettings()); // 選單列的 Settings
$('settings-back').addEventListener('click', () => leaveView('settings-view'));

// ---------------- Todo 頁面 ----------------
// 所有專案（含統一 Todo 專案）的待辦：統計、依期限分組、篩選與搜尋；Done 分頁回顧完成與取消的。
// 資料層在 src/todos.js，分組由主程序算好（每筆帶 group）

const TODO_STATUS = { open: 'Open', waiting: 'Waiting', done: 'Done', cancelled: 'Cancelled' };
const TODO_GROUP = {
  overdue: 'Overdue', today: 'Today', next7Days: 'Next 7 Days', later: 'Later',
  report: 'Report When Done', none: 'No Due Date',
};

let todoData = null; // 最近一次 keel.listTodos() 的結果
let todoTab = 'open'; // open：進行中＋等回覆；done：完成＋取消
let todoForm = null; // 正在 Edit 的 { mode: 'edit', todo }；New Todo 在獨立的小視窗
const todoFilter = { q: '', category: '', effort: '', tag: '', assignee: '' };
let todoPeriod = 'all'; // Done 分頁的期間（依結束日期）
const TODO_PERIOD = { all: 'All Time', thisMonth: 'This Month', lastMonth: 'Last Month', last3Months: 'Last 3 Months', thisYear: 'This Year' };
const todoExpanded = new Set(); // 展開的待辦：`${專案路徑}|${名稱}`
const todoTagging = new Set(); // 手動建立沒填標籤、Claude 正在背景補的待辦 key
const todoKey = (t) => `${t.projectDir}|${t.name}`;

function showTodos() {
  enterView('todo-view');
  renderTodos();
}

// 日期差（天）：a − b，兩個都是 YYYY-MM-DD
const dayDiff = (a, b) => Math.round((new Date(`${a}T00:00`) - new Date(`${b}T00:00`)) / 86400000);
const todayStr = () => new Date().toLocaleDateString('sv-SE');

function dueText(t) {
  if (t.due === 'report') return 'Report when done';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.due)) return '';
  if (t.status === 'done' || t.status === 'cancelled') return t.due;
  const d = dayDiff(t.due, todayStr());
  if (d < 0) return `${t.due}（逾期 ${-d} 天）`;
  if (d === 0) return `${t.due}（今天）`;
  return `${t.due}（${d} 天後）`;
}

function todoMatches(t) {
  const f = todoFilter;
  if (f.category && t.category !== f.category) return false;
  if (f.effort && t.effort !== f.effort) return false;
  if (f.tag && !t.tags.includes(f.tag)) return false;
  if (f.assignee && t.assignee !== f.assignee) return false;
  if (!f.q.trim()) return true;
  // 日期也搜得到：輸入 2026-03 找那個月建立、到期或結束的
  const hay = [t.title, t.description, t.assignee, t.category, t.task, t.projectName, ...t.tags, ...t.log.map((l) => `${l.date} ${l.text}`),
    t.created, t.due, t.closed].join('\n').toLowerCase();
  return f.q.trim().toLowerCase().split(/\s+/).every((w) => hay.includes(w));
}

// Done 分頁的期間篩選：依結束日期（沒有就用更新日期）
function inPeriod(t, period) {
  if (period === 'all') return true;
  const date = t.closed || t.updated;
  const now = new Date();
  const month = (d) => d.toLocaleDateString('sv-SE').slice(0, 7);
  if (period === 'thisMonth') return date.startsWith(month(now));
  if (period === 'lastMonth') return date.startsWith(month(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
  if (period === 'last3Months') return date >= new Date(now.getFullYear(), now.getMonth() - 2, 1).toLocaleDateString('sv-SE');
  return date.startsWith(`${now.getFullYear()}-`);
}

// 回顧：這段期間完成、取消各幾筆，完成的依類型統計
function doneSummary(list) {
  const done = list.filter((t) => t.status === 'done');
  const byCat = {};
  for (const t of done) byCat[t.category || '未分類'] = (byCat[t.category || '未分類'] || 0) + 1;
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join('、');
  return `完成 ${done.length} · 取消 ${list.length - done.length}${cats ? `｜${cats}` : ''}`;
}

async function renderTodos() {
  todoData = await keel.listTodos();
  rpLoadedAt = Date.now();
  drawRightPanel(todoData);
  if (currentView() !== 'todo-view') return;
  const d = todoData;
  const rerender = () => renderTodos();

  // 統一 Todo 專案還沒設定（或資料夾不見）：一直提示到設定好為止
  const notice = d.todoProjectOk ? null : el('div', { className: 'lf-notice todo-notice' },
    el('span', { textContent: `還沒設定統一 Todo 專案：不屬於任何專案的待辦會放在那裡。Use Default 使用預設位置 ${d.todoDefault}，或按 Choose Folder 自己選（沒有 CLAUDE.md 時 Keel 會建一份並加進 Project Panel）。` }),
    el('span', { className: 'spacer' }),
    button('Use Default', async () => {
      const r = await keel.useDefaultTodoProject();
      if (!r.ok) alert(r.error);
      rerender();
    }, { className: 'primary', title: d.todoDefault }),
    button('Choose Folder', async () => {
      const r = await keel.pickTodoProject();
      if (r && !r.ok) alert(r.error);
      rerender();
    }));

  const stat = (label, n, cls = '') => el('div', { className: `todo-stat ${cls}` },
    el('div', { className: 'todo-stat-n', textContent: n }), el('div', { className: 'todo-stat-label', textContent: label }));
  const stats = el('div', { className: 'todo-stats' },
    stat('Open', d.summary.total),
    stat('Overdue', d.summary.overdue, d.summary.overdue ? 'warn' : ''),
    stat('Due in 7 Days', d.summary.dueSoon));

  // 篩選選項從現有待辦收集
  const all = [...d.active, ...d.done];
  const uniq = (xs) => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const listBox = el('div', { className: 'task-list' });
  const filterSelect = (key, label, values, names = {}) => {
    const sel = el('select', { className: 'task-input todo-filter' },
      el('option', { value: '', textContent: label }),
      ...values.map((v) => el('option', { value: v, textContent: names[v] || v, selected: todoFilter[key] === v })));
    sel.addEventListener('change', () => { todoFilter[key] = sel.value; drawTodoList(listBox); });
    return sel;
  };
  const search = el('input', { className: 'task-input todo-search', placeholder: 'Search（含 Done、日期）', value: todoFilter.q,
    title: '同時搜尋進行中與已結束的待辦：標題、說明、標籤、交辦人、類型、專案、處理紀錄與日期（例如 2026-03）' });
  search.addEventListener('input', () => { todoFilter.q = search.value; drawTodoList(listBox); });
  const period = el('select', { className: 'task-input todo-filter', title: '依結束日期篩選' },
    ...Object.entries(TODO_PERIOD).map(([v, label]) => el('option', { value: v, textContent: label, selected: todoPeriod === v })));
  period.addEventListener('change', () => { todoPeriod = period.value; drawTodoList(listBox); });
  const tab = (key, label, n) => button(`${label}（${n}）`, () => { todoTab = key; rerender(); },
    { className: `todo-tab${todoTab === key ? ' active' : ''}` });
  const toolbar = el('div', { className: 'todo-toolbar' },
    tab('open', 'Open', d.active.length),
    tab('done', 'Done', d.done.length),
    todoTab === 'done' ? period : null,
    el('span', { className: 'spacer' }),
    search,
    filterSelect('category', 'All Types', uniq([...d.categories, ...all.map((t) => t.category)])),
    filterSelect('effort', 'All Effort', Object.keys(TODO_EFFORT), TODO_EFFORT),
    filterSelect('tag', 'All Tags', uniq(all.flatMap((t) => t.tags))),
    filterSelect('assignee', 'All Assignees', uniq(all.map((t) => t.assignee))));

  $('todo-body').replaceChildren(...[notice, todoForm ? todoFormView(rerender) : null, stats, toolbar, listBox].filter(Boolean));
  drawTodoList(listBox);
}

// 只重畫清單（搜尋時輸入框不會失去焦點）
function drawTodoList(box) {
  const d = todoData;
  const rerender = () => renderTodos();
  const nodes = [];
  if (todoFilter.q.trim()) {
    // 有搜尋字：不分分頁，進行中的在前、已結束的在後
    const open = d.active.filter(todoMatches);
    const closed = d.done.filter(todoMatches);
    nodes.push(el('div', { className: 'todo-group', textContent: `Search Results（${open.length + closed.length}）· 進行中 ${open.length}、已結束 ${closed.length}` }));
    nodes.push(...open.map((t) => todoRow(t, rerender)), ...closed.map((t) => todoRow(t, rerender)));
    if (!open.length && !closed.length) nodes.push(el('div', { className: 'empty', textContent: '沒有符合的待辦。' }));
  } else if (todoTab === 'open') {
    const shown = d.active.filter(todoMatches);
    for (const g of Object.keys(TODO_GROUP)) {
      const items = shown.filter((t) => t.group === g);
      if (!items.length) continue;
      nodes.push(el('div', { className: `todo-group${g === 'overdue' ? ' warn' : ''}`, textContent: `${TODO_GROUP[g]}（${items.length}）` }));
      nodes.push(...items.map((t) => todoRow(t, rerender)));
    }
    if (!nodes.length) {
      nodes.push(el('div', { className: 'empty', textContent: d.active.length ? '沒有符合篩選條件的待辦。' : '還沒有待辦。按 New Todo 建立第一個。' }));
    }
  } else {
    const shown = d.done.filter((t) => inPeriod(t, todoPeriod) && todoMatches(t));
    if (shown.length) nodes.push(el('div', { className: 'todo-group', textContent: `${TODO_PERIOD[todoPeriod]}：${doneSummary(shown)}` }));
    nodes.push(...shown.map((t) => todoRow(t, rerender)));
    if (!shown.length) nodes.push(el('div', { className: 'empty', textContent: d.done.length ? '這段期間沒有符合條件的待辦。' : '還沒有完成或取消的待辦。' }));
  }
  box.replaceChildren(...nodes);
}

// 待辦的 session 按鈕：屬於 Task → Open Session；沒有 Task → New Session（未歸類）或 Make Task；已結束的沒有按鈕。
// 統一 Todo 專案的待辦也有（session 開在 Todo 專案）；不需要 session 的提醒類不按就好。
// project：{ path, name }；taskNames：這個專案的 Task 名稱
const INVALID_TASK_CHARS = /[\\/:*?"<>|]/g;
function todoSessionButtons(t, project, taskNames, rerender) {
  if (t.status === 'done' || t.status === 'cancelled') return [];
  const target = openProjects.get(project.path) || project;
  if (t.task && taskNames.includes(t.task)) {
    return [button('Open Session', () => newSession(target, { task: t.task, todo: t.name }),
      { className: 'primary', title: `在 Task「${t.task}」開 session 處理這個待辦` })];
  }
  const makeTask = async () => {
    const name = t.title.replace(INVALID_TASK_CHARS, ' ').replace(/\s+/g, ' ').trim();
    const exists = taskNames.includes(name);
    if (!confirm(exists ? `Task「${name}」已經存在，把這個待辦歸到它底下並開 session？`
      : `建立 Task「${name}」（說明當作目標），把這個待辦歸到它底下並開 session？`)) return;
    if (!exists) {
      const r = await keel.createTask(project.path, name, t.description);
      if (!r.ok) return alert(r.error);
    }
    const r = await keel.updateTodo(t.projectDir, t.name, { task: name });
    if (!r.ok) { alert(r.error); return rerender(); }
    newSession(target, { task: name, todo: t.name });
  };
  return [
    button('New Session', () => newSession(target, { todo: t.name }), { title: '開未歸類 session 處理這個待辦' }),
    button('Make Task', makeTask, { title: '把這個待辦升級成 Task，再開 session' }),
  ];
}

// 打開 Todo 頁面並展開某個待辦；newFor 有給時改開 New Todo 小視窗（預設的專案路徑，空字串＝不指定），不切換畫面
function openTodoPage(opts = {}) {
  const { todo, newFor } = opts;
  if ('newFor' in opts) return keel.openTodoWindow(newFor || '');
  if (todo) todoExpanded.add(todoKey(todo));
  todoTab = 'open';
  showTodos();
}

async function todoCall(promise, rerender) {
  const r = await promise;
  if (!r.ok) alert(r.error);
  rerender();
  return r.ok;
}

// 刪除前警告：待辦檔與附件資料夾會一起刪掉；只有 commit 過才救得回
async function removeTodo(t, rerender) {
  if (!confirm([
    `確定刪除待辦「${t.title}」？`,
    '',
    `會一起刪除：`,
    `・待辦檔 todos/${t.name}.md`,
    t.hasAttachments ? `・附件資料夾 todos/${t.name}/（裡面的檔案全部刪除）` : '・附件資料夾（目前沒有）',
    '',
    '刪除後無法從 Keel 復原，只有 commit 進 git 過才救得回來。只是不做了的話，建議改成 Cancelled。',
  ].join('\n'))) return;
  if (await todoCall(keel.deleteTodo(t.projectDir, t.name), () => {})) todoExpanded.delete(todoKey(t));
  rerender();
}

const todoTaskNames = (dir) => todoData?.projects.find((p) => sameDir(p.path, dir))?.tasks || [];

function todoRow(t, rerender) {
  const key = todoKey(t);
  const open = todoExpanded.has(key);
  const status = button(TODO_STATUS[t.status] || t.status, (e) => popupMenu(e.currentTarget, Object.keys(TODO_STATUS).map((s) => ({
    label: TODO_STATUS[s],
    checked: s === t.status,
    onClick: () => todoCall(keel.updateTodo(t.projectDir, t.name, { status: s }), rerender),
  }))), { className: `status todo-status-${t.status}`, title: '點一下改狀態' });
  const due = dueText(t);
  const overdue = t.group === 'overdue';

  const head = el('div', { className: 'task-head' },
    el('span', { className: 'task-caret', textContent: open ? '▾' : '▸' }),
    el('span', { className: 'todo-title', textContent: t.title, title: t.title }),
    status,
    t.error ? el('span', { className: 'badge warn', textContent: '格式錯誤', title: t.error }) : null,
    el('span', { className: 'todo-tags' }, ...t.tags.map((tag) => {
      const chip = el('span', { className: `todo-tag${todoFilter.tag === tag ? ' active' : ''}`, textContent: tag, title: `篩選標籤「${tag}」` });
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        todoFilter.tag = todoFilter.tag === tag ? '' : tag; // 再點一次取消
        renderTodos();
      });
      return chip;
    }), todoTagging.has(key) ? el('span', { className: 'todo-tag muted', textContent: t.tags.length ? '標籤補充中…' : '標籤產生中…' }) : null),
    el('span', { className: 'spacer' }),
    el('span', { className: 'todo-meta', textContent: whereText(t), title: t.projectDir }),
    t.category ? el('span', { className: 'todo-meta', textContent: t.category }) : null,
    t.effort ? el('span', { className: `todo-meta todo-effort-${t.effort}`, textContent: TODO_EFFORT[t.effort] || t.effort }) : null,
    t.assignee ? el('span', { className: 'todo-meta', textContent: t.assignee, title: '交辦人' }) : null,
    el('span', { className: `todo-due${overdue ? ' warn' : ''}`, textContent: t.status === 'done' || t.status === 'cancelled' ? `Closed ${t.closed || t.updated}` : due }));
  head.addEventListener('click', () => {
    if (open) todoExpanded.delete(key);
    else todoExpanded.add(key);
    rerender();
  });
  if (!open) return el('div', { className: 'task' }, head);

  const logInput = el('input', { className: 'task-input todo-log-input', placeholder: '新增處理紀錄，Enter 送出' });
  const addLog = async () => {
    if (!logInput.value.trim()) return;
    await todoCall(keel.addTodoLog(t.projectDir, t.name, logInput.value), rerender);
  };
  logInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addLog(); } });

  const info = [
    ['期限', due || '—'], ['交辦人', t.assignee || '—'], ['建立', t.created || '—'], ['更新', t.updated || '—'],
    ...(t.closed ? [['結束', t.closed]] : []),
  ];
  return el('div', { className: 'task open' }, head,
    el('div', { className: 'task-body' },
      el('div', { className: 'task-body-head' },
        el('div', { className: 'todo-info' }, ...info.map(([k, v]) => el('span', {}, el('span', { className: 'muted', textContent: `${k} ` }), v))),
        el('span', { className: 'spacer' }),
        ...todoSessionButtons(t, { path: t.projectDir, name: t.projectName }, todoTaskNames(t.projectDir), rerender),
        button('Edit', () => { todoForm = { mode: 'edit', todo: t }; rerender(); }),
        button(t.hasAttachments ? 'Attachments' : 'Create Attachments Folder', () => todoCall(keel.openTodoAttachments(t.projectDir, t.name), rerender),
          { title: `todos/${t.name}/` }),
        button('Open File', () => keel.openTodoFile(t.projectDir, t.name), { title: `用 VS Code 開啟 todos/${t.name}.md` }),
        button('Delete', () => removeTodo(t, rerender), { className: 'danger', title: '刪除這個待辦（含附件資料夾）' })),
      t.error ? el('div', { className: 'badge warn', textContent: t.error }) : null,
      el('h4', { textContent: '說明' }),
      el('div', { className: `task-text${t.description ? '' : ' muted'}`, textContent: t.description || '（沒有說明）' }),
      t.links.length ? el('h4', { textContent: '連結' }) : null,
      t.links.length ? el('div', { className: 'todo-links' }, ...t.links.map((link) =>
        button(link, () => todoCall(keel.openTodoLink(link), () => {}), { className: 'todo-link', title: '開啟' }))) : null,
      el('h4', { textContent: `處理紀錄（${t.log.length}）` }),
      t.log.length ? el('ul', { className: 'todo-log' }, ...t.log.map((l) =>
        el('li', {}, el('span', { className: 'muted', textContent: l.date }), el('span', { textContent: l.text })))) : null,
      el('div', { className: 'todo-log-add' }, logInput, button('Add', addLog))));
}

// Edit 表單（在 Todo 頁面上方）；New Todo 改在獨立的小視窗（todo-window.html）
function todoFormView(rerender) {
  const close = () => { todoForm = null; rerender(); };
  return buildTodoForm({ data: todoData, mode: 'edit', todo: todoForm.todo, onSaved: close, onCancel: close });
}

// 主程序改了待辦（目前是背景補好標籤）：重讀
// 主程序改了待辦（New Todo 小視窗建立、背景補好標籤）：重讀。
// created：小視窗剛建立的待辦 key（展開它）；tagging：正在背景補標籤（兩分鐘還沒好就不再顯示「補充中」）；tagged：補標籤結束
const todoTaggedEarly = new Set(); // 補標籤比「建立」通知先到的（很少見），不要再顯示「補充中」
keel.onTodosChanged((info = {}) => {
  if (info.tagged && !todoTagging.delete(info.tagged)) todoTaggedEarly.add(info.tagged);
  if (info.created) {
    todoExpanded.add(info.created);
    if (info.tagging && !todoTaggedEarly.delete(info.created)) {
      todoTagging.add(info.created);
      setTimeout(() => { if (todoTagging.delete(info.created) && currentView() === 'todo-view') renderTodos(); }, 120000);
    }
  }
  if (currentView() === 'todo-view') renderTodos();
  else renderRightPanel();
});

$('open-todos').addEventListener('click', showTodos);
$('sidebar-todos').addEventListener('click', showTodos);
$('todo-back').addEventListener('click', () => leaveView('todo-view'));
$('todo-settings').addEventListener('click', () => showSettings('todo'));
$('todo-refresh').addEventListener('click', () => renderTodos());
$('todo-new').addEventListener('click', () => keel.openTodoWindow(''));

// ---------------- Review 頁面 ----------------
// 近一個月所有專案的 session 紀錄與待辦，從今天往回每 7 天一組、新的在上（整理在 src/review.js，純讀檔）。
// 每項標來源（Task／未歸類／Todo），附資料夾、進度檔或待辦檔、session 的按鈕；每組與整頁都能複製成 Markdown

const REVIEW_KIND = { task: 'Task', unassigned: '未歸類', todo: 'Todo' };
let reviewData = null;
const reviewExpanded = new Set(); // 展開紀錄的項目 key
const reviewKey = (w, it) => `${w.from}|${it.kind}|${it.projectDir}|${it.sessionId || it.name}`;

function showReview() {
  enterView('review-view');
  renderReview();
}

async function renderReview() {
  reviewData = await keel.getReview();
  if (currentView() === 'review-view') drawReview();
}

function copyMarkdown(text, what) {
  navigator.clipboard.writeText(text);
  $('review-note').textContent = `已複製${what}的 Markdown`;
  clearTimeout(copyMarkdown.t);
  copyMarkdown.t = setTimeout(() => ($('review-note').textContent = ''), 2000);
}

// 接續 session：已經開著就切過去，否則在該專案 Resume
function resumeFromReview(projectDir, projectName, mode) {
  const live = [...sessions.values()].find((x) => x.sessionId === mode.resume && !x.ended);
  const project = openProjects.get(projectDir) || { path: projectDir, name: projectName };
  if (!live) return newSession(project, mode);
  openProjects.set(project.path, project);
  activeProject = project.path;
  showSessions();
  selectTab(live.id);
}

function drawReview() {
  const d = reviewData;
  const total = d.weeks.reduce((n, w) => n + w.items.length, 0);
  const nodes = [el('div', { className: 'muted review-intro', textContent: `近 30 天（${d.from} ～ ${d.today}）共 ${total} 項。從今天往回每 7 天一組，新的在上；點一項展開紀錄。` })];
  for (const w of d.weeks) {
    nodes.push(el('div', { className: 'review-week' },
      el('h2', { textContent: `${w.from} ～ ${w.to}` }),
      el('span', { className: 'muted', textContent: `${w.items.length} 項` }),
      el('span', { className: 'spacer' }),
      button('Copy Markdown', () => copyMarkdown(w.markdown, `${w.from} ～ ${w.to}`), { title: '複製這一組的 Markdown（週報用）' })));
    if (!w.items.length) nodes.push(el('div', { className: 'muted review-empty', textContent: '這段期間沒有紀錄。' }));
    else nodes.push(el('div', { className: 'task-list' }, ...w.items.map((it) => reviewRow(w, it))));
  }
  $('review-body').replaceChildren(...nodes);
}

function reviewRow(w, it) {
  const key = reviewKey(w, it);
  const open = reviewExpanded.has(key);
  const range = it.first === it.last ? it.first.slice(5) : `${it.first.slice(5)} → ${it.last.slice(5)}`;
  const isTodo = it.kind === 'todo';
  const name = isTodo ? it.title : it.title || '（還沒有標題）';
  const where = it.kind === 'task' || (isTodo && it.task) ? `${it.projectName} / ${it.task}` : it.projectName;
  // session：Task 的 session 直接接續；待辦接續 Keel 記下的最後一個 session
  let sessionBtn = null;
  if (!isTodo) {
    const live = [...sessions.values()].some((x) => x.sessionId === it.sessionId && !x.ended);
    sessionBtn = button(live ? 'Go to' : 'Resume', () => resumeFromReview(it.projectDir, it.projectName, { resume: it.sessionId, task: it.task }),
      { title: `session ${it.sessionId}` });
  } else if (it.sessions.length) {
    const last = it.sessions[it.sessions.length - 1];
    const live = [...sessions.values()].some((x) => x.sessionId === last && !x.ended);
    sessionBtn = button(live ? 'Go to' : 'Resume', () => resumeFromReview(it.projectDir, it.projectName,
      it.task ? { resume: last, task: it.task } : { resume: last, todo: it.name }), { title: `session ${last}` });
  }
  const head = el('div', { className: 'task-head' },
    el('span', { className: 'task-caret', textContent: open ? '▾' : '▸' }),
    el('span', { className: `review-kind review-kind-${it.kind}`, textContent: REVIEW_KIND[it.kind] }),
    el('span', { className: 'review-where', textContent: where, title: it.projectDir }),
    el('span', { className: `review-title${it.title ? '' : ' muted'}`, textContent: name, title: name }),
    isTodo ? el('span', { className: `status todo-status-${it.status}`, textContent: TODO_STATUS[it.status] || it.status }) : null,
    el('span', { className: 'review-range', textContent: range }),
    button('Folder', () => keel.revealFolder(it.projectDir), { title: `在檔案總管開啟 ${it.projectDir}` }),
    isTodo ? button('Todo File', () => keel.openTodoFile(it.projectDir, it.name), { title: `用 VS Code 開啟 todos/${it.name}.md` })
      : button('Progress File', () => keel.openTaskFile(it.projectDir, it.task), { title: `用 VS Code 開啟 tasks/${it.task}.md` }),
    sessionBtn);
  head.addEventListener('click', () => {
    if (open) reviewExpanded.delete(key);
    else reviewExpanded.add(key);
    drawReview();
  });
  if (!open) return el('div', { className: 'task' }, head);
  const notes = it.days.map((day) => `#### ${day.date}\n${day.text}`).join('\n');
  return el('div', { className: 'task open' }, head,
    el('div', { className: 'task-body' }, el('div', { className: 'task-text task-notes' }, ...notesNodes(notes))));
}

$('open-review').addEventListener('click', showReview);
$('sidebar-review').addEventListener('click', showReview);
$('review-back').addEventListener('click', () => leaveView('review-view'));
$('review-refresh').addEventListener('click', () => renderReview());
$('review-copy').addEventListener('click', () => reviewData && copyMarkdown(reviewData.markdown, '近 30 天'));

// ---------------- Session 狀態：Working／Needs you ----------------
// 讀 Claude Code 設定的 terminal 標題（實測行為、文件沒寫，改版可能失效）：
// 開頭 ✳ ＝ 需要你（回答完畢、等核准、提問、剛開）；其他符號（◐◑… 旋轉中）＝工作中；其他標題（如啟動時的 claude）不改狀態
function statusFromTitle(title, prev) {
  if (title.startsWith('✳')) return 'needs';
  if (/^[^\w\s] /.test(title)) return 'working';
  return prev;
}

const STATUS_LABEL = { working: 'Working', needs: 'Needs you' };

function statusCounts(projectPath) {
  const live = sessionsOf(projectPath).filter((s) => !s.ended);
  return { working: live.filter((s) => s.status === 'working').length, needs: live.filter((s) => s.status === 'needs').length };
}

// Project Panel 卡片上的 `Working 1`、`Needs you 2`（0 的不顯示）；狀態變了只換這一塊，不重讀專案清單
function cardStatus(projectPath) {
  const box = el('span', { className: 'card-status' });
  box.dataset.path = projectPath;
  fillCardStatus(box);
  return box;
}

function fillCardStatus(box) {
  const c = statusCounts(box.dataset.path);
  box.replaceChildren(
    c.working ? el('span', { className: 'badge working', textContent: `${STATUS_LABEL.working} ${c.working}` }) : '',
    c.needs ? el('span', { className: 'badge needs', textContent: `${STATUS_LABEL.needs} ${c.needs}` }) : '');
}

function setSessionStatus(s, status) {
  if (s.status === status) return;
  s.status = status;
  document.querySelectorAll('.card-status').forEach(fillCardStatus);
  if (!$('session-view').classList.contains('hidden')) {
    renderSidebar();
    if (s.project.path === activeProject) renderTabs();
  }
}

$('add-project').addEventListener('click', async () => {
  if (await keel.addProject()) renderProjects();
});
$('refresh-projects').addEventListener('click', renderProjects);
$('back-to-panel').addEventListener('click', showPanel);

// Sidebar 收合：縮成一條細邊，顯示 Needs you 合計（比照右側面板；狀態存在 localStorage，讀不到就預設展開）。
// terminal 寬度改變時由 #terminals 的 ResizeObserver 重新 fit
const SIDEBAR_KEY = 'keel.sidebarCollapsed';
function setSidebarCollapsed(collapsed) {
  $('sidebar').classList.toggle('collapsed', collapsed);
  try { localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0'); } catch { /* 只影響下次開啟 */ }
}
try { if (localStorage.getItem(SIDEBAR_KEY) === '1') setSidebarCollapsed(true); } catch { /* 預設展開 */ }
$('sidebar-collapse').addEventListener('click', () => setSidebarCollapsed(true));
$('sidebar-expand').addEventListener('click', () => setSidebarCollapsed(false));

// ---------------- 專案與分頁 ----------------

function openProject(project) {
  openProjects.set(project.path, project);
  activeProject = project.path;
  showSessions();
  const tab = activeTab.get(project.path);
  const list = sessionsOf(project.path);
  if (tab !== undefined && (tab === TASKS_TAB || sessions.has(tab))) selectTab(tab);
  else selectTab(list.length ? list[list.length - 1].id : TASKS_TAB);
}

function selectTab(tab) {
  activeTab.set(activeProject, tab);
  const onTasks = tab === TASKS_TAB;
  $('project-view').classList.toggle('hidden', !onTasks);
  for (const s of sessions.values()) s.el.classList.toggle('hidden', s.id !== tab);
  const project = openProjects.get(activeProject);
  $('project-name').textContent = project.name;
  $('project-path').textContent = project.path;
  $('project-path').title = project.path;
  renderSidebar();
  renderTabs();
  renderSessionActions();
  if (onTasks) renderProjectView();
  else {
    refitActive();
    input.focus();
  }
}

function closeProject(projectPath) {
  const list = sessionsOf(projectPath).filter((s) => !s.ended);
  const name = openProjects.get(projectPath).name;
  if (list.length && !confirm(`關閉「${name}」會結束 ${list.length} 個執行中的 session，確定？`)) return;
  for (const s of sessionsOf(projectPath)) disposeSession(s);
  openProjects.delete(projectPath);
  activeTab.delete(projectPath);
  if (activeProject !== projectPath) return renderSidebar();
  const next = [...openProjects.values()].pop();
  if (next) openProject(next);
  else {
    activeProject = null;
    showPanel();
  }
}

// Sidebar：開啟中的專案
function renderSidebar() {
  const ul = $('open-projects');
  ul.replaceChildren();
  for (const project of openProjects.values()) {
    const c = statusCounts(project.path);
    const li = el('li', { className: project.path === activeProject ? 'active' : '', title: project.path },
      el('span', { className: 'open-project-name', textContent: project.name }),
      c.working ? el('span', { className: 'st working', textContent: c.working, title: `${STATUS_LABEL.working} ${c.working}` }) : null,
      c.needs ? el('span', { className: 'st needs', textContent: c.needs, title: `${STATUS_LABEL.needs} ${c.needs}` }) : null,
      button('✕', () => closeProject(project.path), { className: 'open-project-close', title: '關閉這個專案' }));
    li.addEventListener('click', () => openProject(project));
    ul.append(li);
  }
  // 收合時細邊上的 Needs you 合計
  const needs = [...openProjects.keys()].reduce((n, p) => n + statusCounts(p).needs, 0);
  const badge = $('sidebar-needs');
  badge.textContent = needs;
  badge.title = `${STATUS_LABEL.needs} ${needs}`;
  badge.classList.toggle('hidden', !needs);
}

// 分頁：Tasks（Project View）＋ 目前專案的 session
function renderTabs() {
  const nav = $('tabs');
  nav.replaceChildren();
  const tab = activeTab.get(activeProject);
  const tasksTab = el('div', { className: `tab tab-tasks${tab === TASKS_TAB ? ' active' : ''}`, textContent: 'Tasks' });
  tasksTab.addEventListener('click', () => selectTab(TASKS_TAB));
  nav.append(tasksTab);
  for (const s of sessionsOf(activeProject)) {
    const time = s.startedAt.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
    const status = s.ended ? 'ended' : s.status;
    const t = el('div', {
      className: ['tab', s.id === tab && 'active', s.ended && 'ended'].filter(Boolean).join(' '),
      title: `${s.ended ? 'Ended' : STATUS_LABEL[s.status]} · 開始於 ${time}${s.task ? ` · Task：${s.task}` : ''}\nsession ${s.sessionId}`,
    }, el('span', { className: `tab-dot ${status}` }),
    el('span', { textContent: s.ending ? `${s.label}（結束中）` : s.label }),
    s.remote && el('span', {
      className: `tab-remote${s.remote.state === 'connected' ? ' connected' : ''}`,
      textContent: s.remote.state === 'connected' ? 'Remote · 連線中' : 'Remote',
      title: '遠端操作開著，點一下看連結與 PIN',
      onclick: (e) => { e.stopPropagation(); selectTab(s.id); openRemotePanel(); },
    }),
    button('✕', () => closeSession(s.id), { className: 'tab-close', title: '結束並關閉這個 session' }));
    t.addEventListener('click', () => selectTab(s.id));
    nav.append(t);
  }
  nav.append(button('+', () => newSession(openProjects.get(activeProject)), { className: 'tab-new', title: 'New Session（未歸類）' }));
}

// ---------------- Project View（Task 清單） ----------------

const STATUSES = ['Active', 'Paused', 'Done'];
const expanded = new Set(); // 展開的 Task：`${專案路徑}|${Task 名稱}`
const expandedNotes = new Set(); // 展開紀錄的 session UUID
const doneOpen = new Set(); // 展開了 Done 區的專案路徑
let creating = false; // New Task 表單是否開著
let editingGoal = null; // 正在改目標的 Task key

const liveSessionsOfTask = (projectPath, name) =>
  [...sessions.values()].filter((s) => s.project.path === projectPath && s.task === name && !s.ended);

// 小型下拉選單：點選項或點其他地方就關閉
function popupMenu(anchor, items) {
  document.querySelector('.menu')?.remove();
  const menu = el('div', { className: 'menu' });
  for (const { label, onClick, danger, checked } of items) {
    menu.append(button(`${checked ? '✓ ' : ''}${label}`, () => {
      menu.remove();
      onClick();
    }, { className: `menu-item${danger ? ' danger' : ''}` }));
  }
  const r = anchor.getBoundingClientRect();
  menu.style.top = `${r.bottom + 2}px`;
  menu.style.right = `${window.innerWidth - r.right}px`;
  document.body.append(menu);
  setTimeout(() => document.addEventListener('click', () => menu.remove(), { once: true }));
}

// 多行文字框：Ctrl+Enter 確定、Esc 取消
function goalEditor(value, onSave, onCancel) {
  const area = el('textarea', { className: 'task-input goal-input', value, rows: 3,
    placeholder: '這個 Task 要做什麼、做到什麼程度算完成（可留空，之後再補）' });
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); onSave(area.value); }
    if (e.key === 'Escape') onCancel();
  });
  return area;
}

async function renderProjectView() {
  const project = openProjects.get(activeProject);
  const view = $('project-view');
  const [tasks, rules, links, projectTodos] = await Promise.all([
    keel.listTasks(project.path), keel.rulesStatus(project.path), keel.listLinked(project.path), keel.projectTodos(project.path)]);
  if (activeTab.get(activeProject) !== TASKS_TAB || openProjects.get(activeProject) !== project) return;
  const rerender = () => renderProjectView();

  // New Task 表單：名稱 ＋ 目標
  let form = null;
  if (creating) {
    const nameInput = el('input', { className: 'task-input', placeholder: 'Task 名稱，例如：電路檢查' });
    const create = async () => {
      const r = await keel.createTask(project.path, nameInput.value, goal.value);
      if (!r.ok) return alert(r.error);
      creating = false;
      rerender();
    };
    const cancel = () => { creating = false; rerender(); };
    const goal = goalEditor('', create, cancel);
    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); goal.focus(); }
      if (e.key === 'Escape') cancel();
    });
    form = el('div', { className: 'task-form' },
      el('label', { textContent: '名稱' }), nameInput,
      el('label', { textContent: '目標' }), goal,
      el('div', { className: 'task-form-actions' },
        el('span', { className: 'muted', textContent: 'Ctrl+Enter 建立、Esc 取消' }),
        el('span', { className: 'spacer' }),
        button('Cancel', cancel),
        button('Create', create, { className: 'primary' })));
    setTimeout(() => nameInput.focus());
  }

  const taskRow = (t) => {
    const key = `${project.path}|${t.name}`;
    const open = expanded.has(key);
    const toggle = () => {
      if (open) expanded.delete(key);
      else expanded.add(key);
      rerender();
    };

    const status = button(t.status, (e) => popupMenu(e.currentTarget, STATUSES.map((s) => ({
      label: s,
      checked: s === t.status,
      onClick: async () => {
        const r = await keel.setTaskStatus(project.path, t.name, s);
        if (!r.ok) alert(r.error);
        rerender();
      },
    }))), { className: `status status-${t.status.toLowerCase()}`, title: '點一下改狀態' });

    const more = button('⋯', (e) => popupMenu(e.currentTarget, [
      { label: 'Edit Goal', onClick: () => { expanded.add(key); editingGoal = key; rerender(); } },
      { label: 'Delete', danger: true, onClick: () => removeTask(project, t) },
    ]), { className: 'task-more', title: '更多' });

    // 「未歸類」：狀態固定 Active、不能刪除，New Session 開未歸類 session
    const head = el('div', { className: `task-head${t.unassigned ? ' task-unassigned' : ''}` },
      el('span', { className: 'task-caret', textContent: open ? '▾' : '▸' }),
      el('span', { className: 'task-name', textContent: t.name }),
      t.unassigned ? null : status,
      el('span', { className: 'task-summary', textContent: t.unassigned ? '還沒歸到 Task 的 session，End Session 時可搬到其他 Task' : t.summary || '（尚無摘要）' }),
      el('span', { className: 'task-updated', textContent: t.updated }),
      el('span', { className: 'task-count', textContent: `${t.sessions.length} sessions` }),
      button('New Session', () => newSession(project, t.unassigned ? {} : { task: t.name }), { className: 'primary' }),
      t.unassigned ? null : more);
    head.addEventListener('click', toggle);
    if (!open) return el('div', { className: 'task' }, head);

    // 展開：目標、現況與結論、各 session
    let goalBlock;
    if (editingGoal === key) {
      const save = async (value) => {
        const r = await keel.setTaskGoal(project.path, t.name, value);
        if (!r.ok) return alert(r.error);
        editingGoal = null;
        rerender();
      };
      const cancel = () => { editingGoal = null; rerender(); };
      const area = goalEditor(t.goal, save, cancel);
      goalBlock = el('div', { className: 'task-goal-edit' }, area,
        el('div', { className: 'task-form-actions' },
          el('span', { className: 'muted', textContent: 'Ctrl+Enter 儲存、Esc 取消' }),
          el('span', { className: 'spacer' }),
          button('Cancel', cancel),
          button('Save', () => save(area.value), { className: 'primary' })));
      setTimeout(() => area.focus());
    } else {
      goalBlock = el('div', { className: `task-text${t.goal ? '' : ' muted'}`, textContent: t.goal || '尚未定義。按 ⋯ → Edit Goal 填寫，或在 session 裡告訴 Claude。' });
    }

    const sessionItems = t.sessions.map((s) => {
      const live = [...sessions.values()].find((x) => x.sessionId === s.id && !x.ended);
      const notesOpen = expandedNotes.has(s.id);
      const li = el('li', {},
        el('div', { className: 'task-session' },
          el('span', { className: 'task-caret', textContent: s.notes ? (notesOpen ? '▾' : '▸') : '·' }),
          el('span', { className: 'task-session-when', textContent: sessionWhen(s), title: s.last ? `開始 ${s.when}，最後紀錄 ${s.last}` : `開始 ${s.when}` }),
          el('span', { className: `task-session-title${s.title ? '' : ' muted'}`, textContent: s.title || '（還沒有標題）', title: `session ${s.id}` }),
          live ? button('Go to', () => selectTab(live.id))
            : button('Resume', () => newSession(project, { resume: s.id, task: t.name }))),
        notesOpen ? el('div', { className: 'task-text task-scroll task-notes' }, ...notesNodes(s.notes)) : null);
      if (s.notes) {
        li.firstChild.addEventListener('click', () => {
          if (notesOpen) expandedNotes.delete(s.id);
          else expandedNotes.add(s.id);
          rerender();
        });
      }
      return li;
    });

    return el('div', { className: 'task open' }, head,
      el('div', { className: 'task-body' },
        el('div', { className: 'task-body-head' },
          el('h4', { textContent: '目標' }),
          el('span', { className: 'spacer' }),
          button('Open File', () => keel.openTaskFile(project.path, t.name), { title: `用 VS Code 開啟 tasks/${t.name}.md` })),
        goalBlock,
        el('h4', { textContent: '現況與結論' }),
        el('div', { className: `task-text task-scroll${t.current ? '' : ' muted'}`, textContent: t.current || '（還沒有結論）' }),
        el('h4', { textContent: `Sessions（${t.sessions.length}）` }),
        t.sessions.length ? el('ul', { className: 'task-sessions' }, ...sessionItems)
          : el('div', { className: 'task-text muted', textContent: '還沒有 session。按 New Session 開始。' })));
  };

  // Active／Paused 在上；Done 收在可收合的區塊；「未歸類」固定在最下面
  const working = tasks.filter((t) => t.status !== 'Done' && !t.unassigned);
  const done = tasks.filter((t) => t.status === 'Done' && !t.unassigned);
  const unassigned = tasks.filter((t) => t.unassigned);
  const showDone = doneOpen.has(project.path);
  const doneHead = el('div', { className: 'done-head', textContent: `${showDone ? '▾' : '▸'} Done（${done.length}）` });
  doneHead.addEventListener('click', () => {
    if (showDone) doneOpen.delete(project.path);
    else doneOpen.add(project.path);
    rerender();
  });

  view.replaceChildren(...[
    linkedSection(project, links, rerender),
    projectTodoSection(project, projectTodos, tasks.filter((t) => !t.unassigned).map((t) => t.name), rerender),
    el('div', { className: 'pv-header' },
      el('h2', { textContent: 'Tasks' }),
      el('span', { className: 'spacer' }),
      button('New Task', () => { creating = true; rerender(); }, { className: 'primary' }),
      button('New Session（未歸類）', () => newSession(project))),
    rulesBanner(project, rules, rerender),
    form,
    tasks.length ? el('div', { className: 'task-list' },
      ...working.map(taskRow),
      done.length ? doneHead : null,
      ...(showDone ? done.map(taskRow) : []),
      ...unassigned.map(taskRow))
      : creating ? null : el('div', { className: 'empty', textContent: '這個專案還沒有 Task。按 New Task 建立第一個。' }),
  ].filter(Boolean));
}

// Project View 的 Todo 區塊：這個專案進行中、等回覆的待辦，可收合；新增與詳細到 Todo 頁面
const todoSectionClosed = new Set(); // 收合了 Todo 區塊的專案路徑
function projectTodoSection(project, data, taskNames, rerender) {
  const open = !todoSectionClosed.has(project.path);
  const head = el('div', { className: 'pv-header lf-header' },
    el('h2', { textContent: `${open ? '▾' : '▸'} Todos（${data.active.length}）` }),
    data.doneCount ? el('span', { className: 'muted', textContent: `另有 ${data.doneCount} 個已結束` }) : null,
    el('span', { className: 'spacer' }),
    button('New Todo', () => openTodoPage({ newFor: project.path }), { title: '在 Todo 頁面新增，專案預設為這個專案' }),
    button('Open Todos', () => openTodoPage()));
  head.addEventListener('click', () => {
    if (open) todoSectionClosed.add(project.path);
    else todoSectionClosed.delete(project.path);
    rerender();
  });
  if (!open) return el('div', { className: 'linked pv-todos' }, head);
  const today = todayStr();
  const rows = data.active.map((t) => {
    const row = el('div', { className: 'lf-row pv-todo-row', title: '在 Todo 頁面打開' },
      el('span', { className: `reminder-due${t.due && t.due < today && t.group === 'overdue' ? ' warn' : ''}`, textContent: dueText(t) || '—' }),
      el('span', { className: 'reminder-title', textContent: t.title }),
      el('span', { className: `status todo-status-${t.status}`, textContent: TODO_STATUS[t.status] || t.status }),
      t.task ? el('span', { className: 'todo-meta', textContent: `Task：${t.task}` }) : null,
      ...todoSessionButtons(t, project, taskNames, rerender));
    row.addEventListener('click', () => openTodoPage({ todo: t }));
    return row;
  });
  return el('div', { className: 'linked pv-todos' }, head,
    rows.length ? el('div', { className: 'lf-list' }, ...rows)
      : el('div', { className: 'muted lf-empty', textContent: '這個專案沒有進行中的待辦。' }));
}

// CLAUDE.md 沒有 Keel 規則（或是舊版）時的提示列：先讓使用者看內容，按了才寫入
const rulesPreview = new Set(); // 展開規則內容的專案路徑

function rulesBanner(project, rules, rerender) {
  if (rules.state === 'ok' || (rules.skipped && rules.state !== 'outdated')) return null;
  // 較新版 Keel 寫的規則：只提示更新 Keel，不提供覆寫（會降版）
  if (rules.state === 'newer') {
    return el('div', { className: 'rules-banner' },
      el('div', { className: 'rules-banner-row' },
        el('span', { className: 'rules-banner-text', textContent: '這個專案的 CLAUDE.md 是較新版 Keel 寫的規則。建議更新 Keel；這版不會改動它。' })));
  }
  const text = {
    'missing': 'CLAUDE.md 還沒有 Keel 規則。加入後，不透過 Keel、直接開 claude 時，Claude 也會先讀 tasks/ 的進度檔並照格式寫紀錄。',
    'missing-file': '這個專案沒有 CLAUDE.md。加入 Keel 規則會建立一個只含這段規則的 CLAUDE.md。',
    'outdated': 'CLAUDE.md 裡的 Keel 規則是舊版。更新只會改寫標記之間的那一段，其他內容不動。',
  }[rules.state];
  const open = rulesPreview.has(project.path);
  const apply = async () => {
    const r = await keel.applyRules(project.path);
    if (!r.ok) return alert(r.error);
    rulesPreview.delete(project.path);
    rerender();
  };
  return el('div', { className: 'rules-banner' },
    el('div', { className: 'rules-banner-row' },
      el('span', { className: 'rules-banner-text', textContent: text }),
      button(open ? 'Hide Preview' : 'Preview', () => {
        if (open) rulesPreview.delete(project.path);
        else rulesPreview.add(project.path);
        rerender();
      }),
      button(rules.state === 'outdated' ? 'Update CLAUDE.md' : 'Add to CLAUDE.md', apply, { className: 'primary' }),
      rules.state === 'outdated' ? null : button("Don't Ask Again", async () => {
        await keel.skipRules(project.path);
        rerender();
      })),
    open ? el('pre', { className: 'rules-preview', textContent: rules.block }) : null);
}

// Delete：有執行中的 session 先擋下；確認後刪除進度檔與附件資料夾
async function removeTask(project, t) {
  const live = liveSessionsOfTask(project.path, t.name);
  if (live.length) {
    return alert(`「${t.name}」還有 ${live.length} 個執行中的 session，請先關閉那些分頁再刪除。`);
  }
  if (!confirm([
    `刪除 Task「${t.name}」？`,
    '',
    `會刪除 tasks/${t.name}.md（以及附件資料夾，如果有的話）。`,
    '曾經 commit 過的話可以從 git 歷史救回；沒有 commit 過就無法復原。',
    'Claude 的 session 對話紀錄不會被刪除。',
  ].join('\n'))) return;
  const r = await keel.deleteTask(project.path, t.name);
  if (!r.ok) return alert(r.error);
  expanded.delete(`${project.path}|${t.name}`);
  renderProjectView();
}

// ---------------- Project View（關聯資料夾） ----------------

const linkedClosed = new Set(); // 收合了關聯資料夾區塊的專案路徑
let linkedForm = null; // 開著的表單：{ project, oldPath?, path, description, loadClaudeMd, hasClaudeMd }

const baseName = (p) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || p;

// 變更只對之後開的 session 生效：把這個專案開著的 session 標成要重開
function markLinkedStale(project) {
  for (const s of sessionsOf(project.path)) if (!s.ended) s.linkStale = true;
}

// 會寫 settings.local.json 的操作：它未被 git 追蹤也未排除時，先問使用者要不要加進 .gitignore
async function writeLinked(project, call) {
  let r = await call();
  if (r.needIgnore) {
    if (!confirm([
      '.claude/settings.local.json 目前沒有被 git 排除。',
      '',
      '關聯資料夾的路徑是本機絕對路徑，不應 commit 出去。',
      '要把它加進專案的 .gitignore 嗎？（取消就不寫入）',
    ].join('\n'))) return false;
    const g = await keel.ignoreLocalSettings(project.path);
    if (!g.ok) { alert(g.error); return false; }
    r = await call();
  }
  if (!r.ok) { alert(r.error); return false; }
  return true;
}

async function addLinkedFolder(project) {
  const picked = await keel.pickLinked();
  if (!picked) return;
  linkedClosed.delete(project.path);
  linkedForm = { project, path: picked.path, description: '', loadClaudeMd: false, hasClaudeMd: picked.hasClaudeMd };
  renderProjectView();
}

async function removeLinkedFolder(project, f) {
  if (!confirm([
    `移除關聯資料夾「${baseName(f.path)}」？`,
    '',
    f.path,
    '',
    '只移除關聯（從 .claude/settings.local.json 刪掉這個路徑），不會刪除資料夾本身。',
    '描述會一起刪掉。',
  ].join('\n'))) return;
  if (await writeLinked(project, () => keel.removeLinked(project.path, f.path))) markLinkedStale(project);
  renderProjectView();
}

// Add／Edit 表單：路徑可改、描述；Add 時多一個載入 CLAUDE.md 的勾選框（Edit 時直接在清單上勾）
function linkedFormView(rerender) {
  const form = linkedForm;
  const editing = !!form.oldPath;
  const pathInput = el('input', { className: 'task-input', value: form.path });
  const descInput = el('input', { className: 'task-input', value: form.description,
    placeholder: '這個資料夾的用途，例如：參考電路與 BOM' });
  const load = el('input', { type: 'checkbox', checked: form.loadClaudeMd && form.hasClaudeMd, disabled: !form.hasClaudeMd });
  pathInput.addEventListener('input', () => { form.path = pathInput.value; });
  pathInput.addEventListener('change', async () => {
    form.hasClaudeMd = (await keel.linkedInfo(pathInput.value.trim())).hasClaudeMd;
    load.disabled = !form.hasClaudeMd;
    if (!form.hasClaudeMd) load.checked = false;
  });
  descInput.addEventListener('input', () => { form.description = descInput.value; });
  load.addEventListener('change', () => { form.loadClaudeMd = load.checked; });

  const cancel = () => { linkedForm = null; rerender(); };
  const save = async () => {
    const item = { path: pathInput.value, description: descInput.value.trim() };
    if (editing) item.oldPath = form.oldPath;
    else item.loadClaudeMd = load.checked;
    const pathChanged = !editing || pathInput.value.trim() !== form.oldPath;
    if (!await writeLinked(form.project, () => keel.saveLinked(form.project.path, item))) return;
    if (pathChanged) markLinkedStale(form.project);
    linkedForm = null;
    rerender();
  };
  for (const i of [pathInput, descInput]) {
    i.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); save(); }
      if (e.key === 'Escape') cancel();
    });
  }
  setTimeout(() => descInput.focus());
  return el('div', { className: 'task-form' },
    el('label', { textContent: '路徑' }), pathInput,
    el('label', { textContent: '描述' }), descInput,
    editing ? null : el('label', { className: 'lf-check', title: form.hasClaudeMd ? '' : '這個資料夾沒有 CLAUDE.md' },
      load, el('span', { textContent: '載入這個資料夾的 CLAUDE.md（只有 Keel 開的 session 會載入）' })),
    el('div', { className: 'task-form-actions' },
      el('span', { className: 'muted', textContent: 'Enter 確定、Esc 取消' }),
      el('span', { className: 'spacer' }),
      button('Cancel', cancel),
      button(editing ? 'Save' : 'Add', save, { className: 'primary' })));
}

function linkedSection(project, links, rerender) {
  const open = !linkedClosed.has(project.path);
  const folders = links.folders;
  const head = el('div', { className: 'pv-header lf-header' },
    el('span', { className: 'task-caret', textContent: open ? '▾' : '▸' }),
    el('h2', { textContent: `Linked Folders（${folders.length}）` }),
    el('span', { className: 'spacer' }),
    button('Add Linked Folder', () => addLinkedFolder(project)));
  head.addEventListener('click', () => {
    if (open) linkedClosed.add(project.path);
    else linkedClosed.delete(project.path);
    rerender();
  });
  if (!open) return el('section', { className: 'linked' }, head);

  const stale = sessionsOf(project.path).filter((s) => s.linkStale && !s.ended).length;
  const rows = folders.map((f) => {
    const load = el('input', { type: 'checkbox', checked: f.loadClaudeMd && f.hasClaudeMd, disabled: !f.hasClaudeMd });
    load.addEventListener('change', async () => {
      const r = await keel.setLinkedLoad(project.path, f.path, load.checked);
      if (!r.ok) alert(r.error);
      else markLinkedStale(project);
      rerender();
    });
    const more = button('⋯', (e) => popupMenu(e.currentTarget, [
      { label: 'Edit', onClick: () => {
        linkedForm = { project, oldPath: f.path, path: f.path, description: f.description, hasClaudeMd: f.hasClaudeMd };
        rerender();
      } },
      { label: 'Remove', danger: true, onClick: () => removeLinkedFolder(project, f) },
    ]), { className: 'task-more', title: '更多' });
    const row = el('div', { className: 'lf-row' },
      el('span', { className: 'lf-name', textContent: baseName(f.path), title: f.path }),
      f.exists ? null : el('span', { className: 'badge warn', textContent: '資料夾不存在' }),
      el('span', { className: 'lf-path', textContent: f.path, title: f.path }),
      el('span', { className: `lf-desc${f.description ? '' : ' muted'}`, textContent: f.description || '（沒有描述）', title: f.description }),
      el('label', { className: 'lf-check', title: f.hasClaudeMd ? '勾選後，Keel 開的 session 會載入這個資料夾的 CLAUDE.md' : '這個資料夾沒有 CLAUDE.md' },
        load, el('span', { textContent: 'CLAUDE.md' })),
      more);
    row.dataset.path = f.path;
    return row;
  });
  const rowOf = (p) => rows.find((r) => r.dataset.path === p);

  return el('section', { className: 'linked' }, head,
    links.error ? el('div', { className: 'lf-notice', textContent: links.error }) : null,
    stale ? el('div', { className: 'lf-notice', textContent: `關聯資料夾的變更只對之後開的 session 生效；已開著的 ${stale} 個 session 要重開才會套用。` }) : null,
    folders.length ? folderGraph(project, folders, (p) => {
      const row = rowOf(p);
      if (!row) return;
      row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      row.classList.remove('flash');
      void row.offsetWidth; // 重新觸發動畫
      row.classList.add('flash');
    }) : null,
    linkedForm && linkedForm.project.path === project.path ? linkedFormView(rerender) : null,
    folders.length ? el('div', { className: 'lf-list' }, ...rows)
      : linkedForm ? null : el('div', { className: 'empty lf-empty', textContent: '還沒有關聯資料夾。按 Add Linked Folder 加入專案會用到的其他資料夾。' }));
}

// 資料夾圖：主資料夾在中間、關聯資料夾圍繞，線上標描述；只用來看關係，點節點捲到清單那一列
const SVG_NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children.filter((c) => c != null));
  return node;
}

// 估計文字寬度（px）：全形字約 12px、半形約 6.5px；超過 max 就截短加 …
const charW = (c) => (c.charCodeAt(0) > 0xff ? 12 : 6.5);
const textW = (s) => [...s].reduce((w, c) => w + charW(c), 0);
function clip(s, max) {
  if (textW(s) <= max) return s;
  let out = '';
  for (const c of s) {
    if (textW(out + c) > max - 12) break;
    out += c;
  }
  return `${out}…`;
}

function folderGraph(project, folders, onNodeClick) {
  const n = folders.length;
  const W = 680;
  const H = n <= 2 ? 120 : 300;
  const cx = W / 2;
  const cy = H / 2;
  const rx = 240;
  const ry = H / 2 - 28;
  // 1～2 個放左右兩側；3 個以上從正上方順時針排一圈
  const angle = (i) => (n === 1 ? 0 : n === 2 ? i * Math.PI : -Math.PI / 2 + (2 * Math.PI * i) / n);

  const node = (x, y, label, cls, tip) => {
    const w = textW(label) + 22;
    return svg('g', { class: `lf-node ${cls}`, transform: `translate(${x},${y})` },
      svg('title', {}, tip),
      svg('rect', { x: -w / 2, y: -14, width: w, height: 28, rx: 6 }),
      svg('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }, label));
  };

  const edges = [];
  const nodes = [];
  folders.forEach((f, i) => {
    const x = cx + rx * Math.cos(angle(i));
    const y = cy + ry * Math.sin(angle(i));
    const missing = f.exists ? '' : ' missing';
    edges.push(svg('line', { class: `lf-edge${missing}`, x1: cx, y1: cy, x2: x, y2: y }));
    if (f.description) {
      const label = clip(f.description, 150);
      const mx = (cx + x) / 2;
      const my = (cy + y) / 2;
      const w = textW(label) + 8;
      edges.push(svg('g', { class: 'lf-label', transform: `translate(${mx},${my})` },
        svg('title', {}, f.description),
        svg('rect', { x: -w / 2, y: -9, width: w, height: 18, rx: 3 }),
        svg('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }, label)));
    }
    const name = clip(baseName(f.path), 140) + (f.loadClaudeMd && f.hasClaudeMd ? ' ★' : '');
    const g = node(x, y, name, `linked${missing}`,
      `${f.path}${f.description ? `\n${f.description}` : ''}${f.exists ? '' : '\n（資料夾不存在）'}`);
    g.addEventListener('click', () => onNodeClick(f.path));
    nodes.push(g);
  });

  return el('div', { className: 'lf-graph' },
    svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${project.name} 的關聯資料夾圖` },
      ...edges,
      node(cx, cy, clip(project.name, 160), 'center', project.path),
      ...nodes),
    el('div', { className: 'lf-legend muted', textContent: '★ 載入 CLAUDE.md　虛線：資料夾不存在　點資料夾跳到下方清單' }));
}

// ---------------- Sessions ----------------

function createTerminal() {
  const term = new Terminal({
    fontFamily: '"Cascadia Mono", Consolas, "Microsoft JhengHei UI", monospace',
    fontSize: 14,
    cursorBlink: true,
    scrollback: 10000,
    theme: { background: '#1e1e1e' },
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  const serialize = new SerializeAddon.SerializeAddon(); // 遠端操作：手機連入時取目前畫面
  term.loadAddon(serialize);
  term.serializeAddon = serialize;
  // 選取文字時 Ctrl+C 複製，否則照常送給 terminal（中斷）
  term.attachCustomKeyEventHandler((e) => {
    if (e.type === 'keydown' && e.ctrlKey && e.key === 'c' && term.hasSelection()) {
      navigator.clipboard.writeText(term.getSelection());
      term.clearSelection();
      return false;
    }
    return true;
  });
  return { term, fit };
}

// mode：{ task } Task 底下的新 session；{ resume, task } 接續；{} 未歸類
async function newSession(project, mode = {}) {
  openProjects.set(project.path, project);
  activeProject = project.path;
  showSessions();
  $('project-view').classList.add('hidden');
  const { term, fit } = createTerminal();
  const box = el('div', { className: 'term' });
  $('terminals').append(box);
  term.open(box);
  try { fit.fit(); } catch { /* 尚未顯示 */ }
  // task／todo：主程序決定的歸屬（未歸類 session 的 task 是「未歸類」；沒有指定 Task 的待辦帶 todo）
  const { id, sessionId, task, todo } = await keel.startSession(project.path, term.cols, term.rows, mode);
  let label = task === UNASSIGNED_TASK ? '' : task;
  if (!label) {
    const no = (sessionCounter.get(project.path) || 0) + 1;
    sessionCounter.set(project.path, no);
    label = `Session ${no}`;
  }
  // 剛啟動到 Claude 設好標題之前算工作中；lastOutput：Composer 送出時判斷 terminal 是否安靜下來
  const s = { id, sessionId, label, task, todo, project, term, fit, el: box, startedAt: new Date(), ended: false, status: 'working', lastOutput: 0 };
  sessions.set(id, s);
  term.onData((d) => keel.input(id, d));
  term.onTitleChange((title) => setSessionStatus(s, statusFromTitle(title, s.status)));
  selectTab(id);
}

function refitActive() {
  const s = currentSession();
  if (!s || s.remoteSize || $('session-view').classList.contains('hidden')) return; // 手機連著時照手機的大小
  try { s.fit.fit(); } catch { return; }
  keel.resize(s.id, s.term.cols, s.term.rows);
}
new ResizeObserver(refitActive).observe($('terminals'));

function disposeSession(s) {
  if (!s.ended) keel.killSession(s.id);
  s.term.dispose();
  s.el.remove();
  sessions.delete(s.id);
}

function closeSession(id) {
  const s = sessions.get(id);
  if (!s) return;
  if (!s.ended && !s.ending && !confirm(`結束「${s.label}」這個 session？`)) return;
  disposeSession(s);
  if (activeTab.get(s.project.path) !== id) return renderTabs();
  // 留在同一個專案：切到另一個 session 分頁，沒有就回 Tasks
  const next = sessionsOf(s.project.path).pop();
  selectTab(next ? next.id : TASKS_TAB);
}

keel.onData((id, d) => {
  const s = sessions.get(id);
  if (!s) return;
  s.lastOutput = Date.now();
  s.term.write(d);
});
keel.onExit((id, code) => {
  const s = sessions.get(id);
  if (!s) return;
  s.ended = true;
  s.term.write(`\r\n\x1b[90m[session 已結束，exit code ${code}]\x1b[0m\r\n`);
  document.querySelectorAll('.card-status').forEach(fillCardStatus);
  if (!$('session-view').classList.contains('hidden')) renderSidebar();
  if (s.project.path === activeProject) {
    renderTabs();
    renderSessionActions();
  }
});

// 進度檔被改（例如 Claude 更新了 summary／status）→ 正在看該專案的 Tasks 分頁就重繪
// 使用者正在 New Task／Edit Goal 表單打字時先不重繪，免得清掉輸入內容
keel.onTasksChanged((dir) => {
  const typing = document.activeElement?.classList.contains('task-input') && document.activeElement.value;
  if (dir === activeProject && activeTab.get(dir) === TASKS_TAB && !typing) renderProjectView();
});

$('new-session').addEventListener('click', () => {
  if (activeProject) newSession(openProjects.get(activeProject));
});
// Toolbar 的 Commit & Push／End Session：只在 session 分頁出現
// End Session 先請 Claude 收尾，按鈕變成 Close Session；等 Claude 回報完成，使用者再按一次關閉
function renderSessionActions() {
  const s = currentSession();
  const live = s && !s.ended;
  $('commit-push').classList.toggle('hidden', !live || !!s.ending); // 第二個參數是 undefined 會變成切換
  $('remote').classList.toggle('hidden', !live);
  $('remote').classList.toggle('remote-on', !!s?.remote);
  $('remote').textContent = s?.remote ? 'Remote ●' : 'Remote';
  $('end-session').classList.toggle('hidden', !s);
  $('end-session').textContent = !s || s.ended || s.ending ? 'Close Session' : 'End Session';
  $('end-session').classList.toggle('primary', !!s && (s.ending || s.ended));
}

$('commit-push').addEventListener('click', async () => {
  const s = currentSession();
  if (!s || s.ended) return;
  sendToSession(s, await keel.taskPrompt('commit', s.task, s.sessionId, s.todo));
  flash('已請 Claude 更新進度檔並 commit + push');
});

$('end-session').addEventListener('click', async () => {
  const s = currentSession();
  if (!s) return;
  if (s.ended || s.ending) return closeSession(s.id);
  s.ending = true;
  sendToSession(s, await keel.taskPrompt('end', s.task, s.sessionId, s.todo));
  flash('已請 Claude 收尾；完成後按 Close Session 關閉');
  renderTabs();
  renderSessionActions();
});

$('project-path').addEventListener('click', () => activeProject && keel.revealFolder(activeProject));

// ---------------- 遠端操作（Remote） ----------------
// 開著時 toolbar 按鈕變 `Remote ●`、分頁有 Remote 標示；面板只是看資訊，關掉不會停止遠端

const REMOTE_STATE = { waiting: '等待裝置連入', connected: '裝置連線中', locked: 'PIN 錯誤次數過多，已鎖住' };
let remotePanelFor = null; // 面板正在顯示的 session id
let remoteError = null; // 啟動失敗的訊息 { error, install }

$('remote').addEventListener('click', async () => {
  const s = currentSession();
  if (!s || s.ended) return;
  remoteError = null;
  openRemotePanel();
  if (s.remote) return;
  s.remoteStarting = true;
  renderRemotePanel();
  const info = await keel.startRemote(s.id);
  s.remoteStarting = false;
  if (info?.error) remoteError = info;
  else s.remote = info;
  renderTabs();
  renderSessionActions();
  renderRemotePanel();
});

function openRemotePanel() {
  remotePanelFor = currentSession()?.id ?? null;
  $('remote-overlay').classList.remove('hidden');
  renderRemotePanel();
}

function closeRemotePanel() {
  remotePanelFor = null;
  remoteError = null;
  $('remote-overlay').classList.add('hidden');
}

$('remote-overlay').addEventListener('click', (e) => { if (e.target === $('remote-overlay')) closeRemotePanel(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && remotePanelFor !== null) closeRemotePanel(); });

function copyButton(text) {
  return button('Copy', () => { navigator.clipboard.writeText(text); flash('已複製'); });
}

function renderRemotePanel() {
  const panel = $('remote-panel');
  const s = sessions.get(remotePanelFor);
  if (!s) return closeRemotePanel();
  const close = button('Close', closeRemotePanel);
  const head = el('div', { className: 'remote-head' }, el('h3', { textContent: `Remote · ${s.label}` }));
  if (remoteError) {
    panel.replaceChildren(...[head,
      el('p', { className: 'remote-error', textContent: remoteError.error }),
      remoteError.install && el('div', { className: 'remote-row' }, el('code', { textContent: remoteError.install }), copyButton(remoteError.install)),
      remoteError.install && el('p', { className: 'muted', textContent: '安裝完成後重開 Keel，或直接再按一次 Remote。' }),
      el('div', { className: 'remote-actions' }, close)].filter(Boolean)); // 沒有 install 時不要出現 null 字樣
    return;
  }
  if (s.remoteStarting || !s.remote) {
    panel.replaceChildren(head, el('p', { className: 'muted', textContent: '正在建立對外連線（Cloudflare Quick Tunnel），確認手機連得到後才顯示 QR code，通常十幾秒，慢的時候要一分鐘…' }),
      el('div', { className: 'remote-actions' }, close));
    return;
  }
  const r = s.remote;
  const expires = new Date(r.expiresAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const logs = r.logs.slice().reverse().map((l) => el('li', {},
    el('span', { className: 'muted', textContent: new Date(l.time).toLocaleTimeString('zh-TW', { hour12: false }) }),
    ` ${l.text}`, el('span', { className: 'muted', textContent: ` · ${l.ip}` })));
  panel.replaceChildren(head,
    el('p', { className: `remote-state ${r.state}`, textContent: REMOTE_STATE[r.state] || r.state }),
    el('p', { className: `remote-error${r.ready ? ' hidden' : ''}`, textContent: '連結可能還要一點時間才連得上，打不開請稍等再試。' }),
    el('div', { className: 'remote-body' },
      el('img', { className: 'remote-qr', src: r.qr, alt: 'QR code' }),
      el('div', { className: 'remote-info' },
        el('div', { className: 'muted', textContent: 'PIN' }),
        el('div', { className: 'remote-pin', textContent: r.pin }),
        el('div', { className: 'muted', textContent: `有效到 ${expires}；同時只允許一台裝置` }))),
    el('div', { className: 'remote-row' }, el('code', { className: 'remote-url', textContent: r.url }), copyButton(r.url)),
    el('div', { className: 'muted', textContent: '連線紀錄' }),
    el('ul', { className: 'remote-log' }, ...(logs.length ? logs : [el('li', { className: 'muted', textContent: '還沒有裝置連入' })])),
    el('div', { className: 'remote-actions' },
      button('Stop Remote', () => keel.stopRemote(s.id), { className: 'danger' }), close));
}

keel.onRemoteChanged((id, info) => {
  const s = sessions.get(id);
  if (!s) return;
  const was = s.remote;
  s.remote = info;
  if (was && !info && remotePanelFor === id) closeRemotePanel();
  if (was && !info) flash(`「${s.label}」的遠端操作已停止`);
  if (s.project.path === activeProject) {
    renderTabs();
    renderSessionActions();
  }
  if (remotePanelFor === id) renderRemotePanel();
});

// 手機連上：Keel 畫面的 terminal 改成手機的大小（會變窄）；離開：恢復並重新貼合視窗
keel.onRemoteSize((id, size, desk) => {
  const s = sessions.get(id);
  if (!s) return;
  s.remoteSize = size;
  const target = size || desk;
  if (target) s.term.resize(target.cols, target.rows);
  if (!size) refitActive();
});

// 等之前寫進 terminal 的資料都處理完，再取快照
keel.onRemoteSnapshot((id) => new Promise((resolve) => {
  const s = sessions.get(id);
  if (!s) return resolve(null);
  s.term.write('', () => resolve({ data: s.term.serializeAddon.serialize({ scrollback: 3000 }), cols: s.term.cols, rows: s.term.rows }));
}));

// ---------------- Composer ----------------

// Composer → 目前的 session
// claude 有開 bracketed paste 時，整段包起來當成貼上（換行不會被當成送出）；
// 否則直接送出，換行字元 \n 等同 Ctrl+J（Claude Code 的換行鍵）。最後補一個 Enter 送出。
// Enter 要等 Claude Code 處理完貼上（例如把圖片路徑轉成附件）才送，太早會被吃掉、停在輸入框：
// 貼上後 terminal 連續 PASTE_QUIET ms 沒有輸出才送；一直有輸出（例如 Claude 正在工作）最多等 PASTE_MAX ms
const PASTE_QUIET = 300;
const PASTE_MAX = 3000;
function sendToSession(s, text) {
  if (s.term.modes.bracketedPasteMode) {
    keel.input(s.id, '\x1b[200~' + text.replace(/\n/g, '\r') + '\x1b[201~');
  } else {
    keel.input(s.id, text);
  }
  const start = Date.now();
  s.lastOutput = start; // 從貼上這一刻起算安靜時間
  const tick = () => {
    if (s.ended) return;
    const now = Date.now();
    if (now - s.lastOutput >= PASTE_QUIET || now - start >= PASTE_MAX) keel.input(s.id, '\r');
    else setTimeout(tick, 50);
  };
  setTimeout(tick, PASTE_QUIET);
}

function send() {
  const s = currentSession();
  const text = input.value.replace(/\r\n/g, '\n').trimEnd();
  if (!text) return;
  if (!s || s.ended) return flash('請先開啟或切換到一個執行中的 session');
  sendToSession(s, text);
  input.value = '';
  flash('已送出');
  input.focus();
}

function flash(msg) {
  hint.textContent = msg;
  clearTimeout(flash.t);
  flash.t = setTimeout(() => (hint.textContent = 'Ctrl+Enter 送出'), 2000);
}

input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.ctrlKey) {
    e.preventDefault();
    send();
  }
});
$('send').addEventListener('click', send);

// 貼上圖片：存成暫存檔，把路徑插入游標位置
input.addEventListener('paste', async (e) => {
  const item = [...e.clipboardData.items].find((i) => i.type.startsWith('image/'));
  if (!item) return;
  e.preventDefault();
  const blob = item.getAsFile();
  const ext = item.type.split('/')[1] || 'png';
  const file = await keel.saveImage(new Uint8Array(await blob.arrayBuffer()), ext);
  input.setRangeText(`${file} `, input.selectionStart, input.selectionEnd, 'end');
  flash('圖片已插入');
});

// 拖曳檔案進 Composer：本機檔案插入原路徑；沒有路徑的圖片（如從瀏覽器拖來）存成暫存檔
// 擋掉整個視窗的預設 drop，避免 Electron 直接開啟檔案把畫面換掉
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

input.addEventListener('drop', async (e) => {
  const files = [...e.dataTransfer.files];
  if (!files.length) return;
  e.preventDefault();
  const paths = [];
  for (const f of files) {
    let p = keel.pathForFile(f);
    if (!p && f.type.startsWith('image/')) {
      p = await keel.saveImage(new Uint8Array(await f.arrayBuffer()), f.type.split('/')[1] || 'png');
    }
    if (p) paths.push(/\s/.test(p) ? `"${p}"` : p);
  }
  if (!paths.length) return;
  input.setRangeText(`${paths.join(' ')} `, input.selectionStart, input.selectionEnd, 'end');
  input.focus();
  flash(paths.length > 1 ? `已插入 ${paths.length} 個檔案` : '檔案已插入');
});

// 拖曳 Terminal 與 Composer 之間的分隔線調整高度
$('splitter').addEventListener('mousedown', (e) => {
  e.preventDefault();
  const composer = $('composer');
  const startY = e.clientY;
  const startH = composer.offsetHeight;
  const move = (ev) => {
    const h = Math.min(window.innerHeight - 200, Math.max(80, startH - (ev.clientY - startY)));
    composer.style.height = `${h}px`;
  };
  const up = () => {
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', up);
  };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
});

showPanel();
