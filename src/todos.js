// 待辦：<主資料夾>/todos/<建立日期>-<標題>.md，格式見 docs/glossary.md「Todo」
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

const STATUSES = ['open', 'waiting', 'done', 'cancelled'];
const ACTIVE = ['open', 'waiting']; // 還沒結束、要算進統計與提醒的
const EFFORTS = ['easy', 'normal', 'hard'];
const DUE_KINDS = ['report']; // 做完回報；其餘是日期（2026-12-20 移除 on-request「被問到再做」，舊檔讀進來當 report）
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
    throw new Error(`期限要是日期（YYYY-MM-DD）或 report：${fields.due}`);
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
    if (todo.due === 'on-request') todo.due = 'report'; // 已移除的「被問到再做」併入做完回報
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

// 整段改寫「## 說明」；沒有這段就插在「## 處理紀錄」前面
function setDescription(body, description) {
  description = String(description || '').trim();
  const block = `## 說明\n\n${description ? `${description}\n\n` : ''}`;
  const re = /^## 說明[ \t]*\r?\n[\s\S]*?(?=^## |(?![\s\S]))/m;
  if (re.test(body)) return body.replace(re, () => block);
  const at = body.search(/^## 處理紀錄/m);
  return at < 0 ? `${body.trimEnd()}\n\n${block}` : body.slice(0, at) + block + body.slice(at);
}

// 改 frontmatter 欄位（description 改「## 說明」段）；狀態變成完成／取消時記下 closed，改回進行中就清掉。檔名不跟著標題改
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
  let body = fm ? text.slice(fm[0].length) : `\n${text}`;
  if ('description' in fields) body = setDescription(body, fields.description);
  fs.writeFileSync(file, front + body);
}

// 刪除待辦檔與附件資料夾 todos/<名稱>/（畫面先讓使用者確認）
function deleteTodo(projectDir, name) {
  if (path.basename(name) !== name) throw new Error(`不合法的名稱：${name}`);
  fs.rmSync(todoFile(projectDir, name));
  fs.rmSync(path.join(todosDir(projectDir), name), { recursive: true, force: true });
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

const SOON_DAYS = 7; // 「7 天內到期」：明天到第 7 天

// 以 now 那天為準的日期界線：今天、7 天內的最後一天、提醒門檻
function bounds(now, remindDays) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const soon = new Date(d); soon.setDate(d.getDate() + SOON_DAYS);
  const remind = new Date(d); remind.setDate(d.getDate() + remindDays);
  return { today: dateStr(d), soon: dateStr(soon), remind: dateStr(remind) };
}

// 進行中、等回覆的待辦依期限分組；完成、取消的不列入（見 Done 列表）
const GROUPS = ['overdue', 'today', 'next7Days', 'later', 'report', 'none'];
function groupKey(todo, b) {
  if (DUE_KINDS.includes(todo.due)) return todo.due;
  if (!DATE.test(todo.due)) return 'none';
  if (todo.due < b.today) return 'overdue';
  if (todo.due === b.today) return 'today';
  return todo.due <= b.soon ? 'next7Days' : 'later';
}

function groupByDue(todos, now = new Date()) {
  const b = bounds(now, 0);
  const groups = Object.fromEntries(GROUPS.map((k) => [k, []]));
  for (const t of todos) if (ACTIVE.includes(t.status)) groups[groupKey(t, b)].push(t);
  return groups;
}

// 統計列：總數（進行中＋等回覆）、逾期、7 天內到期（今天到第 7 天）
function summarize(todos, now = new Date()) {
  const g = groupByDue(todos, now);
  const total = GROUPS.reduce((n, k) => n + g[k].length, 0);
  return { total, overdue: g.overdue.length, dueSoon: g.today.length + g.next7Days.length };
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

// ---- 一句話建立：Keel 用 claude -p 把一句話拆成欄位（呼叫在 main.js），這裡放 prompt、schema 與結果檢查 ----
// 專案／Task 不交給 Claude（預設統一 Todo 專案，使用者在表單選）；說明直接放原句
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function parseSchema(categories) {
  return {
    type: 'object',
    properties: {
      title: { type: 'string' },
      assignee: { type: 'string' },
      due: { type: 'string' },
      effort: { type: 'string', enum: EFFORTS },
      category: { type: 'string', enum: [...categories, ''] },
      tags: { type: 'array', items: { type: 'string' } },
    },
    required: ['title', 'assignee', 'due', 'effort', 'category', 'tags'],
    additionalProperties: false,
  };
}

function parsePrompt({ now = new Date(), tags = [] } = {}) {
  return [
    '把使用者的一句話拆成待辦欄位，只輸出結構化結果。',
    `今天是 ${dateStr(now)}（星期${WEEKDAYS[now.getDay()]}），一週從星期一開始；「下週三」＝下一個星期一開始那週的星期三。`,
    '- title：簡短的動作句，20 字以內。',
    '- assignee：交辦這件事的人（例：「王經理說…」→ 王經理）；只是「有人問起再做」裡會來問的人不算交辦人；沒提到就空字串。',
    '- due：日期換算成 YYYY-MM-DD；「做完回報」「有人問起再做」這類沒有日期的 → report；沒提到 → 空字串。',
    '- effort：easy 簡單、normal 普通、hard 麻煩（「有點麻煩」「很花時間」→ hard）；沒提到 → normal。',
    '- category：從清單選最符合的動作類型；都不符合就空字串。',
    `- tags：主題與關鍵字（零件、廠商、板子編號…）2–4 個；既有標籤：${tags.length ? tags.join(', ') : '（無）'}。意思相同時一定用既有標籤，不要造同義詞。`,
  ].join('\n');
}

// 手動建立沒填標籤時，存檔後請 Claude 補標籤（main.js 的 autoTag）
function tagSchema() {
  return {
    type: 'object',
    properties: { tags: { type: 'array', items: { type: 'string' } } },
    required: ['tags'],
    additionalProperties: false,
  };
}

// given：使用者已填的標籤（保留，Claude 只補缺少的）
const TAG_MAX = 4; // 補到總共幾個；使用者自己填超過的不刪
function tagPrompt({ tags = [], given = [] } = {}) {
  return [
    '替這筆待辦產生標籤，只輸出結構化結果。',
    `- tags：主題與關鍵字（零件、廠商、板子編號、文件名稱…），總共 2–${TAG_MAX} 個；既有標籤：${tags.length ? tags.join(', ') : '（無）'}。意思相同時一定用既有標籤，不要造同義詞。`,
    given.length ? `- 使用者已填：${given.join(', ')}。這些會保留，只輸出需要補上的標籤（和已填的意思重複的不要）；沒有要補的就輸出空陣列。` : null,
    '- 不要用動作或類型當標籤（例如「聯絡」「採購」「文件」），那些已經在類型欄位。',
  ].filter(Boolean).join('\n');
}

const normalizeTags = (tags) => [...new Set((Array.isArray(tags) ? tags : []).map((v) => (v == null ? '' : String(v).trim())).filter(Boolean))];

// 使用者的標籤全部保留在前面，再補 Claude 的，補到總共 TAG_MAX 個（大小寫不同視為重複）
function mergeTags(userTags, suggested) {
  const out = normalizeTags(userTags);
  const seen = new Set(out.map((t) => t.toLowerCase()));
  for (const t of normalizeTags(suggested)) {
    if (out.length >= TAG_MAX) break;
    if (!seen.has(t.toLowerCase())) { out.push(t); seen.add(t.toLowerCase()); }
  }
  return out;
}

// Claude 的結果再檢查一次：schema 的 format 不強制、enum 大小寫可能不同；不合的清空
function normalizeParsed(data, categories) {
  const s = (v) => (v == null ? '' : String(v).trim());
  const due = s(data.due);
  const effort = s(data.effort).toLowerCase();
  const category = s(data.category);
  return {
    title: s(data.title),
    assignee: s(data.assignee),
    due: DATE.test(due) || DUE_KINDS.includes(due) ? due : '',
    effort: EFFORTS.includes(effort) ? effort : 'normal',
    category: categories.includes(category) ? category : '',
    tags: normalizeTags(data.tags),
  };
}

// 從待辦開 session 時的初始 prompt：讀待辦檔、處理紀錄與狀態照待辦檔格式寫回
function sessionPrompt(name) {
  return [
    `這次要處理待辦 todos/${name}.md：先讀它，用三行以內說明要做什麼、目前進度與下一步。`,
    '處理過程的重點以「- YYYY-MM-DD：內容」加在該檔「## 處理紀錄」最後；',
    '等對方回覆時把 frontmatter 的 status 改成 waiting，做完改成 done 並把 closed 填今天日期，同時更新 updated。',
  ].join('');
}

// 沒有指定 Task 的待辦開 session 時，Keel 在處理紀錄記一行 session UUID（Review 靠它標 [Todo]、Resume）
const SESSION_LOG = /^Keel 開 session ([0-9a-f-]{36})/;
const sessionLog = (sessionId) => `Keel 開 session ${sessionId}`;
const logSessions = (todo) => todo.log.map((l) => l.text.match(SESSION_LOG)?.[1]).filter(Boolean);

// 沒有指定 Task 的待辦開的 session：系統提示，紀錄以待辦檔為準
function sessionRules(name) {
  return [
    `這是 Keel 中為了處理待辦 todos/${name}.md 開的 session（這筆待辦沒有指定 Task）。`,
    '紀錄以待辦檔為準：處理重點以「- YYYY-MM-DD：內容」加在該檔「## 處理紀錄」最後，狀態寫在它的 frontmatter；不要寫進 tasks/ 的進度檔（包括 tasks/未歸類.md）。',
    '若使用者問到先前的工作，先讀 tasks/_index.md 與相關的 tasks/<Task>.md 再回答。',
  ].join('\n');
}

module.exports = {
  STATUSES, EFFORTS, DUE_KINDS, GROUPS,
  todosDir, parseTodo, readTodos, readAllTodos, createTodo, updateTodo, addLog, deleteTodo,
  groupByDue, summarize, reminders, doneTodos, sessionPrompt, sessionRules, SESSION_LOG, sessionLog, logSessions,
  parseSchema, parsePrompt, normalizeParsed, tagSchema, tagPrompt, normalizeTags, mergeTags,
};
