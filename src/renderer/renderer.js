// Keel 畫面：Project Panel（啟動畫面）與 Session 畫面（Sidebar ＋ Terminal ＋ Composer）
const $ = (id) => document.getElementById(id);
const input = $('input');
const hint = $('hint');

const sessions = new Map(); // session id → { id, no, project, term, fit, el, startedAt, ended }
let activeId = null;
const lastActive = new Map(); // 專案路徑 → 該專案最後使用的 session id
const sessionCounter = new Map(); // 專案路徑 → 已開過幾個 session（分頁編號用）

const sessionsOf = (projectPath) => [...sessions.values()].filter((s) => s.project.path === projectPath);

// ---------------- Project Panel ----------------

function showPanel() {
  $('session-view').classList.add('hidden');
  $('panel-view').classList.remove('hidden');
  renderProjects();
}

function showSessions() {
  $('panel-view').classList.add('hidden');
  $('session-view').classList.remove('hidden');
  refitActive();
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

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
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
    const live = sessionsOf(p.path).filter((s) => !s.ended).length;
    const remove = el('button', { className: 'card-remove', textContent: '✕', title: '從清單移除（不會刪除資料夾）' });
    remove.addEventListener('click', async (e) => {
      e.stopPropagation();
      await keel.removeProject(p.path);
      renderProjects();
    });
    const card = el('div', { className: `card${p.exists ? '' : ' missing'}` },
      el('div', { className: 'card-head' },
        el('span', { className: 'card-name', textContent: p.name }),
        live ? el('span', { className: 'badge live', textContent: `${live} running` }) : null,
        !p.exists ? el('span', { className: 'badge warn', textContent: '資料夾不存在' })
          : !p.hasClaudeMd ? el('span', { className: 'badge warn', textContent: '無 CLAUDE.md' }) : null,
        remove),
      el('div', { className: 'card-path', textContent: p.path, title: p.path }),
      el('div', { className: 'card-meta' },
        el('span', { textContent: taskSummary(p.tasks) }),
        p.lastUsed ? el('span', { textContent: `上次使用 ${timeAgo(p.lastUsed)}` }) : null));
    // 已有 session 的專案 → 回到它的 session；沒有的 → 開新 session（Project View 完成前的暫時做法）
    if (p.exists) card.addEventListener('click', () => (sessionsOf(p.path).length ? openProject(p.path) : newSession(p)));
    list.append(card);
  }
}

$('add-project').addEventListener('click', async () => {
  if (await keel.addProject()) renderProjects();
});
$('refresh-projects').addEventListener('click', renderProjects);
$('back-to-panel').addEventListener('click', showPanel);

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

async function newSession(project) {
  showSessions();
  const { term, fit } = createTerminal();
  const box = el('div', { className: 'term' });
  $('terminals').append(box);
  term.open(box);
  try { fit.fit(); } catch { /* 尚未顯示 */ }
  const id = await keel.startSession(project.path, term.cols, term.rows);
  const no = (sessionCounter.get(project.path) || 0) + 1;
  sessionCounter.set(project.path, no);
  const s = { id, no, project, term, fit, el: box, startedAt: new Date(), ended: false };
  sessions.set(id, s);
  term.onData((d) => keel.input(id, d));
  activate(id);
}

// 切到某個專案：回到它最後使用的 session 分頁
function openProject(projectPath) {
  const list = sessionsOf(projectPath);
  if (!list.length) return;
  showSessions();
  const last = lastActive.get(projectPath);
  activate(list.some((s) => s.id === last) ? last : list[list.length - 1].id);
}

function activate(id) {
  activeId = id;
  for (const s of sessions.values()) s.el.classList.toggle('hidden', s.id !== id);
  const s = sessions.get(id);
  if (s) lastActive.set(s.project.path, id);
  $('project-name').textContent = s ? s.project.name : '';
  $('project-path').textContent = s ? s.project.path : '';
  $('project-path').title = s ? s.project.path : '';
  renderSidebar();
  renderTabs();
  refitActive();
  input.focus();
}

function refitActive() {
  const s = sessions.get(activeId);
  if (!s || $('session-view').classList.contains('hidden')) return;
  try { s.fit.fit(); } catch { return; }
  keel.resize(s.id, s.term.cols, s.term.rows);
}
new ResizeObserver(refitActive).observe($('terminals'));

async function closeSession(id) {
  const s = sessions.get(id);
  if (!s) return;
  if (!s.ended && !confirm(`結束「${s.project.name}」的 Session ${s.no}？`)) return;
  await keel.killSession(id);
  s.term.dispose();
  s.el.remove();
  sessions.delete(id);
  if (activeId !== id) {
    renderSidebar();
    renderTabs();
    return;
  }
  // 優先留在同一個專案的其他分頁，否則切到別的專案，都沒有就回 Project Panel
  const next = sessionsOf(s.project.path).pop() || [...sessions.values()].pop();
  if (next) activate(next.id);
  else {
    activeId = null;
    showPanel();
  }
}

// Sidebar：有 session 的專案
function renderSidebar() {
  const ul = $('open-projects');
  ul.replaceChildren();
  const active = sessions.get(activeId);
  const seen = new Set();
  for (const s of sessions.values()) {
    if (seen.has(s.project.path)) continue;
    seen.add(s.project.path);
    const list = sessionsOf(s.project.path);
    const live = list.filter((x) => !x.ended).length;
    const li = el('li', { className: active?.project.path === s.project.path ? 'active' : '', title: s.project.path },
      el('span', { className: 'open-project-name', textContent: s.project.name }),
      el('span', { className: 'open-project-count', textContent: live === list.length ? `${live}` : `${live}/${list.length}` }));
    li.addEventListener('click', () => openProject(s.project.path));
    ul.append(li);
  }
}

// 分頁：目前專案的 session
function renderTabs() {
  const nav = $('tabs');
  nav.replaceChildren();
  const active = sessions.get(activeId);
  if (!active) return;
  for (const s of sessionsOf(active.project.path)) {
    const time = s.startedAt.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
    const close = el('button', { className: 'tab-close', textContent: '✕', title: '結束並關閉這個 session' });
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      closeSession(s.id);
    });
    const tab = el('div', {
      className: ['tab', s.id === activeId && 'active', s.ended && 'ended'].filter(Boolean).join(' '),
      title: `開始於 ${time}${s.ended ? '（已結束）' : ''}`,
    }, el('span', { textContent: `Session ${s.no}` }), close);
    tab.addEventListener('click', () => activate(s.id));
    nav.append(tab);
  }
  const add = el('button', { className: 'tab-new', textContent: '+', title: 'New Session' });
  add.addEventListener('click', () => newSession(active.project));
  nav.append(add);
}

keel.onData((id, d) => sessions.get(id)?.term.write(d));
keel.onExit((id, code) => {
  const s = sessions.get(id);
  if (!s) return;
  s.ended = true;
  s.term.write(`\r\n\x1b[90m[session 已結束，exit code ${code}]\x1b[0m\r\n`);
  renderSidebar();
  renderTabs();
});

$('new-session').addEventListener('click', () => {
  const s = sessions.get(activeId);
  if (s) newSession(s.project);
});
$('open-vscode').addEventListener('click', () => {
  const s = sessions.get(activeId);
  if (s) keel.openVSCode(s.project.path);
});
$('project-path').addEventListener('click', () => {
  const s = sessions.get(activeId);
  if (s) keel.revealFolder(s.project.path);
});

// ---------------- Composer ----------------

// Composer → 目前的 session
// claude 有開 bracketed paste 時，整段包起來當成貼上（換行不會被當成送出）；
// 否則直接送出，換行字元 \n 等同 Ctrl+J（Claude Code 的換行鍵）。最後補一個 Enter 送出。
function send() {
  const s = sessions.get(activeId);
  const text = input.value.replace(/\r\n/g, '\n').trimEnd();
  if (!s || s.ended || !text) return;
  if (s.term.modes.bracketedPasteMode) {
    keel.input(s.id, '\x1b[200~' + text.replace(/\n/g, '\r') + '\x1b[201~');
  } else {
    keel.input(s.id, text);
  }
  setTimeout(() => keel.input(s.id, '\r'), 80);
  input.value = '';
  flash('已送出');
  input.focus();
}

function flash(msg) {
  hint.textContent = msg;
  clearTimeout(flash.t);
  flash.t = setTimeout(() => (hint.textContent = 'Ctrl+Enter 送出'), 1500);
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
