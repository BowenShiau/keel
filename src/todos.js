// 待辦：<主資料夾>/todos/<建立日期>-<標題>.md，格式見 docs/glossary.md「Todo」
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

const STATUSES = ['open', 'waiting', 'done', 'cancelled'];
const ACTIVE = ['open', 'waiting']; // 還沒結束、要算進統計與提醒的
const EFFORTS = ['easy', 'normal', 'hard'];
const DUE_KINDS = ['report', 'on-request']; // 做完回報、被問到再做；其餘是日期
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// 檔名不能用的字元，以及 Windows 不接受的結尾空白與句點
const INVALID_CHARS = /[\\/:*?"<>|\r\n\t]/g;
// frontmatter 欄位與寫入順序
const FIELDS = ['type', 'title', 'status', 'assignee', 'due', 'effort', 'category', 'task', 'tags', 'links', 'created', 'updated', 'closed'];

const todosDir = (projectDir) => path.join(projectDir, 'todos');
const todoFile = (projectDir, name) => path.join(todosDir(projectDir), `${name}.md`);
const dateStr = (d) => d.toLocaleDateString('sv-SE'); // YYYY-MM-DD
const today = () => dateStr(new Date());
const FM = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

// 「## <heading>」整段內容到下一個「## 」或檔尾
const sectionRe = (heading) => new RegExp(`^## ${heading}[ \\t]*\\r?\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm');
const section = (text, heading) => (text.match(sectionRe(heading)) || [, ''])[1].trim();

function check(fields) {
  if ('title' in fields && !String(fields.title || '').trim()) throw new Error('待辦標題不可空白');
  if (fields.status != null && !STATUSES.includes(fields.status)) throw new Error(`不明的狀態：${fields.status}`);
  if (fields.effort != null && fields.effort !== '' && !EFFORTS.includes(fields.effort)) throw new Error(`不明的份量：${fields.effort}`);
  if (fields.due != null && fields.due !== '' && !DATE.test(fields.due) && !DUE_KINDS.includes(fields.due)) {
    throw new Error(`期限要是日期（YYYY-MM-DD）、report 或 on-request：${fields.due}`);
  }
}

// 空字串、空陣列一律存成空值，讀回來時統一
function clean(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

// tags 寫成一行 [PCB, 板廠]；空值寫成「closed:」而不是 null
const TO_STRING = { nullStr: '', flowCollectionPadding: false };
function setField(doc, key, value) {
  value = clean(value);
  doc.set(key, key === 'tags' && value ? doc.createNode(value, { flow: true }) : value);
}

function parseTodo(name, text) {
  const todo = {
    name, title: name, status: 'open', assignee: '', due: '', effort: '', category: '', task: '',
    tags: [], links: [], created: '', updated: '', closed: '', description: '', log: [],
  };
  const fm = text.match(FM);
  try {
    const data = fm ? YAML.parse(fm[1]) || {} : {};
    for (const k of FIELDS) {
      if (k === 'type' || data[k] == null) continue;
      todo[k] = Array.isArray(todo[k]) ? [].concat(data[k]).map(String) : String(data[k]);
    }
  } catch (e) {
    todo.error = `frontmatter 無法解析：${e.message}`;
  }
  todo.description = section(text, '說明');
  // 處理紀錄：「- YYYY-MM-DD：內容」，新的在後
  todo.log = section(text, '處理紀錄').split(/\r?\n/)
    .map((line) => line.match(/^- (\d{4}-\d{2}-\d{2})[：:]\s*(.*)$/))
    .filter(Boolean)
    .map((m) => ({ date: m[1], text: m[2] }));
  return todo;
}

// 期限近的在前，沒有日期的排後面；同期限依建立日期
function readTodos(projectDir) {
  let files;
  try {
    files = fs.readdirSync(todosDir(projectDir)).filter((f) => f.endsWith('.md'));
  } catch {
    return [];
  }
  return files
    .map((f) => ({ ...parseTodo(f.slice(0, -3), fs.readFileSync(path.join(todosDir(projectDir), f), 'utf8')), projectDir }))
    .sort(byDue);
}

function byDue(a, b) {
  const ka = DATE.test(a.due) ? a.due : '9999';
  const kb = DATE.test(b.due) ? b.due : '9999';
  return ka.localeCompare(kb) || a.created.localeCompare(b.created) || a.name.localeCompare(b.name);
}

// 多個專案（含統一的 Todo 專案）合在一起；同一個資料夾只讀一次
function readAllTodos(projectDirs) {
  const seen = new Set();
  const all = [];
  for (const dir of projectDirs) {
    const key = path.resolve(dir).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    all.push(...readTodos(dir));
  }
  return all.sort(byDue);
}

// 檔名＝<建立日期>-<標題>，去掉不能用的字元；同名時加 (2)、(3)…
function fileName(projectDir, created, title) {
  const base = `${created}-${title.replace(INVALID_CHARS, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[ .]+$/, '')}`;
  let name = base;
  for (let i = 2; fs.existsSync(todoFile(projectDir, name)) || fs.existsSync(path.join(todosDir(projectDir), name)); i++) name = `${base} (${i})`;
  return name;
}

// 回傳新待辦的名稱（檔名，不含 .md）
function createTodo(projectDir, fields) {
  check({ title: '', ...fields });
  const created = today();
  const title = fields.title.trim();
  const doc = new YAML.Document({});
  const values = { effort: 'normal', ...fields, type: 'todo', title, status: fields.status || 'open', created, updated: created };
  if (!ACTIVE.includes(values.status)) values.closed = created;
  for (const k of FIELDS) setField(doc, k, values[k]);
  fs.mkdirSync(todosDir(projectDir), { recursive: true });
  const name = fileName(projectDir, created, title);
  const description = String(fields.description || '').trim();
  fs.writeFileSync(todoFile(projectDir, name), [
    '---',
    doc.toString(TO_STRING).trimEnd(),
    '---',
    '',
    '## 說明',
    '',
    ...(description ? [description, ''] : []),
    '## 處理紀錄',
    '',
  ].join('\n'));
  return name;
}

// 改 frontmatter 欄位；狀態變成完成／取消時記下 closed，改回進行中就清掉。檔名不跟著標題改
function updateTodo(projectDir, name, fields) {
  check(fields);
  const file = todoFile(projectDir, name);
  const text = fs.readFileSync(file, 'utf8');
  const fm = text.match(FM);
  const doc = YAML.parseDocument(fm ? fm[1] : '');
  if (doc.errors.length) throw new Error(`frontmatter 無法解析：${doc.errors[0].message}`);
  const values = { ...fields, updated: today() };
  delete values.type; delete values.created; delete values.description;
  if ('status' in fields && fields.status !== doc.get('status')) {
    values.closed = ACTIVE.includes(fields.status) ? null : today();
  }
  for (const [k, v] of Object.entries(values)) if (FIELDS.includes(k)) setField(doc, k, v);
  const front = `---\n${doc.toString(TO_STRING).trimEnd()}\n---\n`;
  fs.writeFileSync(file, fm ? front + text.slice(fm[0].length) : `${front}\n${text}`);
}

// 在「## 處理紀錄」最後加一行「- YYYY-MM-DD：內容」
function addLog(projectDir, name, entry) {
  entry = String(entry || '').replace(/\s*\r?\n\s*/g, ' ').trim();
  if (!entry) throw new Error('紀錄內容不可空白');
  const file = todoFile(projectDir, name);
  let text = fs.readFileSync(file, 'utf8');
  const line = `- ${today()}：${entry}`;
  const m = text.match(sectionRe('處理紀錄'));
  if (m) {
    const end = m.index + m[0].length;
    const head = text.slice(0, end - m[1].length); // 到「## 處理紀錄」那行為止
    const body = m[1].trim();
    const rest = text.slice(end);
    text = `${head}\n${body ? `${body}\n` : ''}${line}\n${rest ? `\n${rest}` : ''}`;
  } else {
    text = `${text.trimEnd()}\n\n## 處理紀錄\n\n${line}\n`;
  }
  fs.writeFileSync(file, text);
  updateTodo(projectDir, name, {});
}

// 以 now 那天為準的日期界線：今天、本週日（週一為一週開始）、提醒門檻
function bounds(now, remindDays) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const sunday = new Date(d); sunday.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  const remind = new Date(d); remind.setDate(d.getDate() + remindDays);
  return { today: dateStr(d), sunday: dateStr(sunday), remind: dateStr(remind) };
}

// 進行中、等回覆的待辦依期限分組；完成、取消的不列入（見 Done 列表）
const GROUPS = ['overdue', 'today', 'thisWeek', 'later', 'report', 'on-request', 'none'];
function groupKey(todo, b) {
  if (DUE_KINDS.includes(todo.due)) return todo.due;
  if (!DATE.test(todo.due)) return 'none';
  if (todo.due < b.today) return 'overdue';
  if (todo.due === b.today) return 'today';
  return todo.due <= b.sunday ? 'thisWeek' : 'later';
}

function groupByDue(todos, now = new Date()) {
  const b = bounds(now, 0);
  const groups = Object.fromEntries(GROUPS.map((k) => [k, []]));
  for (const t of todos) if (ACTIVE.includes(t.status)) groups[groupKey(t, b)].push(t);
  return groups;
}

// 統計列：總數（進行中＋等回覆）、逾期、本週到期（今天到本週日）
function summarize(todos, now = new Date()) {
  const g = groupByDue(todos, now);
  const total = GROUPS.reduce((n, k) => n + g[k].length, 0);
  return { total, overdue: g.overdue.length, thisWeek: g.today.length + g.thisWeek.length };
}

// 期限提醒：逾期，或 remindDays 天內到期
function reminders(todos, now = new Date(), remindDays = 3) {
  const b = bounds(now, remindDays);
  return todos.filter((t) => ACTIVE.includes(t.status) && DATE.test(t.due) && t.due <= b.remind).sort(byDue);
}

// Done 列表：完成與取消的，最近結束的在前
function doneTodos(todos) {
  return todos.filter((t) => !ACTIVE.includes(t.status))
    .sort((a, b) => (b.closed || b.updated).localeCompare(a.closed || a.updated) || a.name.localeCompare(b.name));
}

module.exports = {
  STATUSES, EFFORTS, DUE_KINDS, GROUPS,
  todosDir, parseTodo, readTodos, readAllTodos, createTodo, updateTodo, addLog,
  groupByDue, summarize, reminders, doneTodos,
};
