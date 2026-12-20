// Keel 畫面：Project Panel（啟動畫面）與 Session 畫面（Sidebar ＋ 分頁 ＋ Project View／Terminal ＋ Composer）
const $ = (id) => document.getElementById(id);
const input = $('input');
const hint = $('hint');

const TASKS_TAB = 'tasks'; // 每個專案固定的第一個分頁：Project View（Task 清單）

const openProjects = new Map(); // 專案路徑 → project（Sidebar 順序）
const activeTab = new Map(); // 專案路徑 → TASKS_TAB 或 session id
const sessions = new Map(); // session id → { id, sessionId, no, label, task, project, term, fit, el, startedAt, ended }
const sessionCounter = new Map(); // 專案路徑 → 已開過幾個未歸類 session（分頁編號用）
let activeProject = null; // 目前專案路徑

const sessionsOf = (projectPath) => [...sessions.values()].filter((s) => s.project.path === projectPath);
const currentSession = () => sessions.get(activeTab.get(activeProject));

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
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

function button(text, onClick, props = {}) {
  const b = el('button', { textContent: text, ...props });
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick(e);
  });
  return b;
}

// ---------------- Project Panel ----------------

function showPanel() {
  $('session-view').classList.add('hidden');
  $('settings-view').classList.add('hidden');
  $('panel-view').classList.remove('hidden');
  renderProjects();
}

function showSessions() {
  $('panel-view').classList.add('hidden');
  $('settings-view').classList.add('hidden');
  $('session-view').classList.remove('hidden');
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

function taskSummary(tasks) {
  if (!tasks.length) return '尚無 Task';
  const count = (s) => tasks.filter((t) => t.status === s).length;
  return ['Active', 'Paused', 'Done']
    .filter((s) => count(s))
    .map((s) => `${count(s)} ${s}`)
    .join(' · ');
}

async function renderProjects() {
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
let settingsReturn = null; // 按 Back 回到哪個畫面

function showSettings(section) {
  const from = ['panel-view', 'session-view'].find((id) => !$(id).classList.contains('hidden'));
  if (from) settingsReturn = from;
  $('panel-view').classList.add('hidden');
  $('session-view').classList.add('hidden');
  $('settings-view').classList.remove('hidden');
  renderSettings(section);
}

function closeSettings() {
  if (settingsReturn === 'session-view') {
    showSessions();
    refitActive();
  } else {
    showPanel();
  }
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
  const clear = async () => {
    if (!confirm('清除統一 Todo 專案的設定？資料夾與裡面的待辦不會刪除。')) return;
    await keel.updateSettings({ todo: { project: '' } });
    renderSettings('todo');
  };
  const project = s.todo.project;

  const general = el('section', { className: 'settings-section', id: 'settings-general' },
    el('h2', {}, 'General', generalNote),
    el('div', { className: 'settings-grid' },
      el('label', { textContent: '期限提醒天數' }),
      el('div', {}, days, el('div', { className: 'muted settings-help', textContent: 'Project Panel 的期限提醒列出逾期，以及這麼多天內到期的項目（Todo，之後含 Schedule）。' }))));
  const todo = el('section', { className: 'settings-section', id: 'settings-todo' },
    el('h2', {}, 'Todo', todoNote),
    el('div', { className: 'settings-grid' },
      el('label', { textContent: '統一 Todo 專案' }),
      el('div', {},
        el('div', { className: 'settings-row' },
          el('span', { className: project ? 'settings-path' : 'muted', textContent: project || '尚未設定', title: project }),
          button(project ? 'Change Folder' : 'Choose Folder', pick),
          project ? button('Clear', clear) : null),
        project && !s.todoProjectOk ? el('div', { className: 'badge warn', textContent: '資料夾或其中的 CLAUDE.md 不見了，請重新選擇' }) : null,
        el('div', { className: 'muted settings-help', textContent: '放不屬於任何專案的待辦。選的資料夾沒有 CLAUDE.md 時，Keel 會建一份並加進 Project Panel。' })),
      el('label', { textContent: '類型' }),
      el('div', {}, categories, el('div', { className: 'muted settings-help', textContent: '一行一個。New Todo 的類型下拉選單用這份清單；刪掉的類型不影響既有待辦。' }))));
  body.replaceChildren(general, todo);
  if (section) $(`settings-${section}`)?.scrollIntoView();
}

$('open-settings').addEventListener('click', () => showSettings());
$('settings-back').addEventListener('click', closeSettings);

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
  const [tasks, rules, links] = await Promise.all([
    keel.listTasks(project.path), keel.rulesStatus(project.path), keel.listLinked(project.path)]);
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

    const head = el('div', { className: 'task-head' },
      el('span', { className: 'task-caret', textContent: open ? '▾' : '▸' }),
      el('span', { className: 'task-name', textContent: t.name }),
      status,
      el('span', { className: 'task-summary', textContent: t.summary || '（尚無摘要）' }),
      el('span', { className: 'task-updated', textContent: t.updated }),
      el('span', { className: 'task-count', textContent: `${t.sessions.length} sessions` }),
      button('New Session', () => newSession(project, { task: t.name }), { className: 'primary' }),
      more);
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
          el('span', { className: 'task-session-when', textContent: s.when }),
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

  // Active／Paused 在上；Done 收在最下面可收合的區塊
  const working = tasks.filter((t) => t.status !== 'Done');
  const done = tasks.filter((t) => t.status === 'Done');
  const showDone = doneOpen.has(project.path);
  const doneHead = el('div', { className: 'done-head', textContent: `${showDone ? '▾' : '▸'} Done（${done.length}）` });
  doneHead.addEventListener('click', () => {
    if (showDone) doneOpen.delete(project.path);
    else doneOpen.add(project.path);
    rerender();
  });

  view.replaceChildren(...[
    linkedSection(project, links, rerender),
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
      ...(showDone ? done.map(taskRow) : []))
      : creating ? null : el('div', { className: 'empty', textContent: '這個專案還沒有 Task。按 New Task 建立第一個。' }),
  ].filter(Boolean));
}

// CLAUDE.md 沒有 Keel 規則（或是舊版）時的提示列：先讓使用者看內容，按了才寫入
const rulesPreview = new Set(); // 展開規則內容的專案路徑

function rulesBanner(project, rules, rerender) {
  if (rules.state === 'ok' || (rules.skipped && rules.state !== 'outdated')) return null;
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
  const { id, sessionId } = await keel.startSession(project.path, term.cols, term.rows, mode);
  let label = mode.task;
  if (!label) {
    const no = (sessionCounter.get(project.path) || 0) + 1;
    sessionCounter.set(project.path, no);
    label = `Session ${no}`;
  }
  // 剛啟動到 Claude 設好標題之前算工作中
  const s = { id, sessionId, label, task: mode.task, project, term, fit, el: box, startedAt: new Date(), ended: false, status: 'working' };
  sessions.set(id, s);
  term.onData((d) => keel.input(id, d));
  term.onTitleChange((title) => setSessionStatus(s, statusFromTitle(title, s.status)));
  selectTab(id);
}

function refitActive() {
  const s = currentSession();
  if (!s || $('session-view').classList.contains('hidden')) return;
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

keel.onData((id, d) => sessions.get(id)?.term.write(d));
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
  $('commit-push').classList.toggle('hidden', !live || s.ending);
  $('end-session').classList.toggle('hidden', !s);
  $('end-session').textContent = !s || s.ended || s.ending ? 'Close Session' : 'End Session';
  $('end-session').classList.toggle('primary', !!s && (s.ending || s.ended));
}

$('commit-push').addEventListener('click', async () => {
  const s = currentSession();
  if (!s || s.ended) return;
  sendToSession(s, await keel.taskPrompt('commit', s.task, s.sessionId));
  flash('已請 Claude 更新進度檔並 commit + push');
});

$('end-session').addEventListener('click', async () => {
  const s = currentSession();
  if (!s) return;
  if (s.ended || s.ending) return closeSession(s.id);
  s.ending = true;
  sendToSession(s, await keel.taskPrompt('end', s.task, s.sessionId));
  flash('已請 Claude 收尾；完成後按 Close Session 關閉');
  renderTabs();
  renderSessionActions();
});

$('project-path').addEventListener('click', () => activeProject && keel.revealFolder(activeProject));

// ---------------- Composer ----------------

// Composer → 目前的 session
// claude 有開 bracketed paste 時，整段包起來當成貼上（換行不會被當成送出）；
// 否則直接送出，換行字元 \n 等同 Ctrl+J（Claude Code 的換行鍵）。最後補一個 Enter 送出。
function sendToSession(s, text) {
  if (s.term.modes.bracketedPasteMode) {
    keel.input(s.id, '\x1b[200~' + text.replace(/\n/g, '\r') + '\x1b[201~');
  } else {
    keel.input(s.id, text);
  }
  setTimeout(() => keel.input(s.id, '\r'), 80);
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
