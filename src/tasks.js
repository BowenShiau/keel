// Task 與進度檔：<主資料夾>/tasks/<Task 名稱>.md，格式見 docs/glossary.md
const fs = require('fs');
const path = require('path');

const INDEX = '_index.md';
const INVALID_NAME = /[\\/:*?"<>|]/;
const STATUSES = ['Active', 'Paused', 'Done'];
// 每個專案固定的「未歸類」Task：從 Keel 開、還沒歸到 Task 的 session 先記在這裡，End Session 時再搬到其他 Task
const UNASSIGNED = '未歸類';
const UNASSIGNED_GOAL = '放從 Keel 開、還沒歸到 Task 的 session 紀錄。End Session 時把紀錄搬到合適的 Task，或留在這裡。這個 Task 由 Keel 管理：狀態固定 Active、不能刪除。';

const tasksDir = (projectDir) => path.join(projectDir, 'tasks');
const taskFile = (projectDir, name) => path.join(tasksDir(projectDir), `${name}.md`);
const today = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD

// 「紀錄」裡每個 session 的標題：### <日期 時間> · session <UUID>[ · <標題>]
const SESSION_HEADING = /^### (.+?) · session ([0-9a-f-]{36})(?: · (.*))?\s*$/gm;

// 「## <heading>」整段（含標題）到下一個「## 」或檔尾
const sectionRe = (heading) => new RegExp(`^## ${heading}[ \\t]*\\r?\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm');

function section(text, heading) {
  const m = text.match(sectionRe(heading));
  return m ? m[1].trim() : '';
}

// 整段改寫「## <heading>」；沒有這段就插在「## <before>」前面
function replaceSection(text, heading, body, before) {
  const block = `## ${heading}\n\n${body.trim() ? `${body.trim()}\n\n` : ''}`;
  if (sectionRe(heading).test(text)) return text.replace(sectionRe(heading), () => block);
  const at = text.search(new RegExp(`^## ${before}`, 'm'));
  return at < 0 ? `${text.trimEnd()}\n\n${block}` : text.slice(0, at) + block + text.slice(at);
}

// 改 frontmatter 的單行欄位（status / updated…）
function setFrontmatter(text, fields) {
  return text.replace(/^---\r?\n([\s\S]*?)\r?\n---/, (_all, body) => {
    for (const [k, v] of Object.entries(fields)) {
      const re = new RegExp(`^${k}:.*$`, 'm');
      body = re.test(body) ? body.replace(re, `${k}: ${v}`) : `${body}\n${k}: ${v}`;
    }
    return `---\n${body}\n---`;
  });
}

// session 紀錄裡最後一個「#### YYYY-MM-DD」＝最後活動的日期；沒有日期小標題的舊紀錄回傳空字串
function lastDay(notes) {
  const days = [...notes.matchAll(/^#### (\d{4}-\d{2}-\d{2})/gm)].map((m) => m[1]).sort();
  return days.length ? days[days.length - 1] : '';
}

function parseTask(name, text) {
  const task = { name, status: 'Active', summary: '', updated: '', sessions: [], unassigned: name === UNASSIGNED };
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  for (const line of fm ? fm[1].split(/\r?\n/) : []) {
    const kv = line.match(/^(status|summary|updated):\s*(.*?)\s*(#.*)?$/);
    if (kv) task[kv[1]] = kv[2];
  }
  if (task.unassigned) task.status = 'Active';
  task.goal = section(text, '目標');
  task.current = section(text, '現況與結論');
  // 每個 session 的紀錄＝它的標題到下一個 session 標題（或檔尾）之間
  const heads = [...text.matchAll(SESSION_HEADING)];
  heads.forEach((m, i) => {
    const end = i + 1 < heads.length ? heads[i + 1].index : text.length;
    const notes = text.slice(m.index + m[0].length, end).trim();
    task.sessions.push({ when: m[1], id: m[2], title: m[3] || '', notes, last: lastDay(notes) });
  });
  // 最後活動的在前：以最後一個日期小標題為準，沒有就用開始時間；同一天再比開始時間，再一樣就後寫的在前
  const activity = (s) => (s.last > s.when.slice(0, 10) ? s.last : s.when.slice(0, 10));
  task.sessions.reverse();
  task.sessions.sort((a, b) => activity(b).localeCompare(activity(a)) || b.when.localeCompare(a.when));
  return task;
}

// 最近更新的在前；「未歸類」固定在最後
function readTasks(projectDir) {
  let files;
  try {
    files = fs.readdirSync(tasksDir(projectDir)).filter((f) => f.endsWith('.md') && f !== INDEX);
  } catch {
    return [];
  }
  return files
    .map((f) => parseTask(f.slice(0, -3), fs.readFileSync(path.join(tasksDir(projectDir), f), 'utf8')))
    .sort((a, b) => a.unassigned - b.unassigned || b.updated.localeCompare(a.updated) || a.name.localeCompare(b.name));
}

function createTask(projectDir, name, goal = '') {
  name = name.trim();
  if (!name) throw new Error('Task 名稱不可空白');
  if (INVALID_NAME.test(name)) throw new Error('Task 名稱不能含有 \\ / : * ? " < > |');
  if (name === INDEX.slice(0, -3)) throw new Error(`「${name}」是 Keel 保留的名稱（tasks/${INDEX} 是自動產生的 Task 總覽），請換一個`);
  if (name === UNASSIGNED) throw new Error(`「${name}」是 Keel 保留的名稱（放還沒歸到 Task 的 session），請換一個`);
  writeTask(projectDir, name, goal);
}

function writeTask(projectDir, name, goal) {
  const file = taskFile(projectDir, name);
  if (fs.existsSync(file)) throw new Error(`Task「${name}」已經存在`);
  fs.mkdirSync(tasksDir(projectDir), { recursive: true });
  fs.writeFileSync(file, [
    '---',
    'type: task',
    'status: Active',
    'summary: ',
    `created: ${today()}`,
    `updated: ${today()}`,
    '---',
    `# ${name}`,
    '',
    '## 目標',
    '',
    ...(goal.trim() ? [goal.trim(), ''] : []),
    '## 現況與結論',
    '',
    '## 紀錄',
    '',
  ].join('\n'));
  writeIndex(projectDir);
}

// 目標由使用者決定：從畫面改寫「## 目標」段
function setGoal(projectDir, name, goal) {
  const file = taskFile(projectDir, name);
  const text = replaceSection(fs.readFileSync(file, 'utf8'), '目標', goal, '現況與結論');
  fs.writeFileSync(file, setFrontmatter(text, { updated: today() }));
  writeIndex(projectDir);
}

function setStatus(projectDir, name, status) {
  if (name === UNASSIGNED) throw new Error(`「${UNASSIGNED}」的狀態固定為 Active`);
  if (!STATUSES.includes(status)) throw new Error(`不明的狀態：${status}`);
  const file = taskFile(projectDir, name);
  fs.writeFileSync(file, setFrontmatter(fs.readFileSync(file, 'utf8'), { status, updated: today() }));
  writeIndex(projectDir);
}

// 刪除進度檔與附件資料夾 tasks/<名稱>/；Claude 的 transcript 不動
function deleteTask(projectDir, name) {
  if (name === UNASSIGNED) throw new Error(`「${UNASSIGNED}」由 Keel 管理，不能刪除`);
  fs.rmSync(taskFile(projectDir, name));
  fs.rmSync(path.join(tasksDir(projectDir), name), { recursive: true, force: true });
  writeIndex(projectDir);
}

// 開 session 時先在「紀錄」最後加上這個 session 的標題，Claude 之後把紀錄寫在它底下
function appendSession(projectDir, name, sessionId) {
  const now = new Date();
  const when = `${today()} ${now.toTimeString().slice(0, 5)}`;
  const file = taskFile(projectDir, name);
  let text = fs.readFileSync(file, 'utf8');
  if (!text.endsWith('\n')) text += '\n';
  fs.writeFileSync(file, `${text}\n### ${when} · session ${sessionId}\n`);
  writeIndex(projectDir);
}

// 開未歸類 session 前確保 tasks/未歸類.md 存在
function ensureUnassigned(projectDir) {
  if (!fs.existsSync(taskFile(projectDir, UNASSIGNED))) writeTask(projectDir, UNASSIGNED, UNASSIGNED_GOAL);
}

// session 結束時：這個 session 的標題底下沒有任何紀錄就刪掉標題；已被搬到其他 Task 的找不到，不動。回傳是否刪了
function removeEmptySession(projectDir, name, sessionId) {
  const file = taskFile(projectDir, name);
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return false; }
  const heads = [...text.matchAll(SESSION_HEADING)];
  const i = heads.findIndex((m) => m[2] === sessionId);
  if (i < 0) return false;
  const start = heads[i].index;
  const end = i + 1 < heads.length ? heads[i + 1].index : text.length;
  if (text.slice(start + heads[i][0].length, end).trim()) return false;
  // 連同標題前的空行一起拿掉
  const before = text.slice(0, start).replace(/(\r?\n)+$/, '\n');
  const after = text.slice(end);
  fs.writeFileSync(file, after ? `${before}\n${after}` : before);
  writeIndex(projectDir);
  return true;
}

// tasks/_index.md：由 Keel 從各 Task 的 frontmatter 產生，不手動編輯
// 它是衍生檔、不進 git（tasks/.gitignore），Keel 打開專案時重新產生，避免 commit 到還沒更新的版本
function writeIndex(projectDir) {
  if (!fs.existsSync(tasksDir(projectDir))) return;
  const ignore = path.join(tasksDir(projectDir), '.gitignore');
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, `# 由 Keel 自動產生的 Task 總覽，不進版控\n${INDEX}\n`);
  const rows = readTasks(projectDir).map((t) =>
    `| [${t.name}](${encodeURI(t.name)}.md) | ${t.status} | ${t.summary.replace(/\|/g, '\\|')} | ${t.updated} |`);
  fs.writeFileSync(path.join(tasksDir(projectDir), INDEX), [
    '# Task 總覽',
    '',
    '> 由 Keel 依各 Task 檔的 frontmatter 自動產生，請勿手動編輯。',
    '',
    '| Task | 狀態 | 現況 | 更新 |',
    '|---|---|---|---|',
    ...rows,
    '',
  ].join('\n'));
}

// 監看 tasks/：任何 Task 檔變動（例如 Claude 改了 frontmatter）就重新產生 _index.md，再呼叫 onChange
// 忽略 _index.md 本身的事件，避免自己寫檔又觸發自己；短時間內的多次事件合併成一次
const watchers = new Map(); // 專案路徑 → fs.FSWatcher

function watchTasks(projectDir, onChange) {
  if (watchers.has(projectDir)) return;
  let watcher;
  let timer = null;
  try {
    watcher = fs.watch(tasksDir(projectDir), (_event, file) => {
      if (file === INDEX || (file && !file.endsWith('.md'))) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        try { writeIndex(projectDir); } catch { /* 資料夾可能已被刪除 */ }
        onChange(projectDir);
      }, 300);
    });
  } catch {
    return; // tasks/ 還不存在，建第一個 Task 時再監看
  }
  watcher.on('error', () => unwatchTasks(projectDir));
  watchers.set(projectDir, watcher);
}

function unwatchTasks(projectDir) {
  watchers.get(projectDir)?.close();
  watchers.delete(projectDir);
}

// 給 Claude 的系統提示：交代 Task 進度檔的讀寫規則
function taskPrompt(name, sessionId) {
  return [
    `你正在 Keel 的 Task「${name}」中工作，這個 Task 的進度檔是 tasks/${name}.md。`,
    '規則：',
    `1. 開始工作前先讀 tasks/${name}.md，了解目標、現況與先前的紀錄。`,
    '2. 「## 目標」由使用者決定，不要自行修改。目標是空的就請使用者說明；使用者說明後，把你整理的目標文字給他確認，確認了才寫進「## 目標」。',
    `3. 每得出一個結論，就更新進度檔：「## 現況與結論」整段改寫為最新狀態；在「## 紀錄」中標題含 session ${sessionId} 的那一段底下新增條目，不要修改其他 session 的紀錄。`,
    '   - 這個 session 底下還沒有今天的「#### YYYY-MM-DD」日期小標題就先加上，再寫條目。',
    '   - 每筆條目以「做了什麼：」「決定：」「結論：」「驗證：」「參考：」其中之一開頭；「決定：」寫出理由與考慮過的其他方案。',
    `4. 同時把這個 session 的標題改成「### <原本的日期時間> · session ${sessionId} · <一句話說明這個 session 做了什麼>」，之後有新進展就更新這句話。`,
    '5. 同時更新 frontmatter：updated（今天日期）、summary（一句話現況）、status（Active / Paused / Done）；缺 type: task 或 created 就補上。',
    `6. 在這個 session 產出的分析、評估等文件（不是進度檔），開頭加 frontmatter：type: doc、created、updated、task: ${name}、session: ${sessionId}、tags；並在紀錄裡寫出它的路徑。`,
    '7. 不要手動編輯 tasks/_index.md，它由 Keel 自動產生。',
  ].join('\n');
}

// 未歸類 session：紀錄先寫在 tasks/未歸類.md 自己的標題底下，End Session 時再搬
function unassignedPrompt(sessionId) {
  return [
    `這是 Keel 中尚未歸類到 Task 的 session，紀錄先寫在 tasks/${UNASSIGNED}.md。`,
    '規則：',
    '1. 若使用者問到先前的工作，先讀 tasks/_index.md 與相關的 tasks/<Task>.md 再回答。',
    `2. 每得出一個結論，就在 tasks/${UNASSIGNED}.md「## 紀錄」中標題含 session ${sessionId} 的那一段底下新增條目，不要修改其他 session 的紀錄。`,
    '   - 這個 session 底下還沒有今天的「#### YYYY-MM-DD」日期小標題就先加上，再寫條目。',
    '   - 每筆條目以「做了什麼：」「決定：」「結論：」「驗證：」「參考：」其中之一開頭；「決定：」寫出理由與考慮過的其他方案。',
    `3. 同時把這個 session 的標題改成「### <原本的日期時間> · session ${sessionId} · <一句話說明這個 session 做了什麼>」，之後有新進展就更新這句話。`,
    `4. tasks/${UNASSIGNED}.md 的「## 目標」「## 現況與結論」與 frontmatter 的 status 由 Keel 管理，不要修改；只更新 frontmatter 的 updated。`,
    '5. 工作明顯屬於某個既有 Task 時，可以提醒使用者：End Session 時會把這段紀錄搬過去。',
    '6. 不要手動編輯 tasks/_index.md，它由 Keel 自動產生。',
  ].join('\n');
}

// 依 session 的種類給系統提示：Task（含未歸類）或待辦
const sessionRules = (task, sessionId) => (task === UNASSIGNED ? unassignedPrompt(sessionId) : taskPrompt(task, sessionId));

// Commit & Push／End Session：Keel 把這段指令送進 session，由 Claude 更新進度檔並 commit + push
const GIT_STEPS = [
  '把目前所有尚未 commit 的變更 commit（commit 訊息依這次的變更內容撰寫），再 push 到目前分支的遠端。',
  '這個資料夾不是 git repo、沒有遠端、或 push 失敗時，停下來說明原因；不要 force push、不要改寫歷史、不要自行建立遠端或分支。',
];

// todo：沒有指定 Task 的待辦開的 session（紀錄以待辦檔為準）
const todoLogStep = (todo) => `依待辦檔格式更新 todos/${todo}.md：本 session 的重點以「- YYYY-MM-DD：內容」加在「## 處理紀錄」最後，依進度更新 status（等回覆 waiting、做完 done 並填 closed）與 updated；紀錄以待辦檔為準，不要寫進 tasks/ 的進度檔。`;

function commitPrompt(task, sessionId, todo) {
  let record;
  if (task === UNASSIGNED) record = `依規則更新 tasks/${UNASSIGNED}.md 中本 session（${sessionId}）的紀錄與標題；沒有新結論就跳過。`;
  else if (task) record = `依進度檔規則更新 tasks/${task}.md：現況與結論、本 session（${sessionId}）的紀錄與標題、frontmatter；沒有新結論就跳過。`;
  else if (todo) record = `${todoLogStep(todo)}沒有新進度就跳過。`;
  else record = '這是未歸類的 session，跳過進度檔。';
  const steps = [record, ...GIT_STEPS, '完成後用一兩行回報：commit hash 與 push 結果。'];
  return ['【Keel：Commit & Push】', ...steps.map((s, i) => `${i + 1}. ${s}`)].join('\n');
}

function endPrompt(task, sessionId, todo) {
  let head;
  if (task === UNASSIGNED) {
    head = [`【Keel：End Session】這個 session（${sessionId}）尚未歸類到 Task，即將結束。`,
      `讀 tasks/${UNASSIGNED}.md 中本 session 的紀錄與 tasks/_index.md，建議把這段紀錄搬到哪個既有 Task、開新 Task（給名稱與一句話目標），或留在${UNASSIGNED}，先等我確認。本 session 還沒寫紀錄但有值得記的內容，先補寫在本 session 的標題底下再建議；沒有值得記錄的內容就說明並跳過（沒有紀錄的空標題，Keel 會在 session 關閉時自動刪除）。`,
      `我確認後：搬到既有 Task → 把本 session 整段（從「### … · session ${sessionId}」標題到下一個「### 」標題之前）原樣移到該進度檔「## 紀錄」最後，並從 tasks/${UNASSIGNED}.md 刪掉這段，再依進度檔規則更新該 Task 的現況與結論、frontmatter；開新 Task → 照 tasks/ 裡其他進度檔的格式建立 tasks/<名稱>.md（frontmatter type: task / status / summary / created / updated、## 目標、## 現況與結論、## 紀錄），目標用我確認過的文字，再同樣把整段搬過去；留在${UNASSIGNED} → 不搬。`];
  } else if (task) {
    head = ['【Keel：End Session】這個 session 即將結束。',
      `整理 tasks/${task}.md：本 session 的結論寫進「現況與結論」，補齊本 session（${sessionId}）的紀錄與一句話標題，更新 frontmatter（包含 status 是否該改）。`];
  } else if (todo) {
    head = [`【Keel：End Session】這個 session（${sessionId}）是為了處理待辦 todos/${todo}.md，即將結束。`, todoLogStep(todo)];
  } else {
    head = [`【Keel：End Session】這個 session（${sessionId}）尚未歸類到 Task，即將結束。`, '這段對話有值得記錄的內容就建議歸到哪個 Task，先等我確認；沒有就跳過。'];
  }
  const steps = [...head.slice(1), ...GIT_STEPS, '完成後回報 commit hash、push 結果，以及下次接手時的下一步。'];
  return [head[0], ...steps.map((s, i) => `${i + 1}. ${s}`)].join('\n');
}

module.exports = {
  commitPrompt, endPrompt,
  readTasks, createTask, setGoal, setStatus, deleteTask, appendSession, writeIndex, watchTasks, unwatchTasks,
  ensureUnassigned, removeEmptySession,
  taskPrompt, unassignedPrompt, sessionRules, STATUSES, UNASSIGNED,
};
