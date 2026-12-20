// Task 與進度檔：<主資料夾>/tasks/<Task 名稱>.md，格式見 docs/glossary.md
const fs = require('fs');
const path = require('path');

const INDEX = '_index.md';
const INVALID_NAME = /[\\/:*?"<>|]/;
const STATUSES = ['Active', 'Paused', 'Done'];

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

function parseTask(name, text) {
  const task = { name, status: 'Active', summary: '', updated: '', sessions: [] };
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  for (const line of fm ? fm[1].split(/\r?\n/) : []) {
    const kv = line.match(/^(status|summary|updated):\s*(.*?)\s*(#.*)?$/);
    if (kv) task[kv[1]] = kv[2];
  }
  task.goal = section(text, '目標');
  task.current = section(text, '現況與結論');
  // 每個 session 的紀錄＝它的標題到下一個 session 標題（或檔尾）之間
  const heads = [...text.matchAll(SESSION_HEADING)];
  heads.forEach((m, i) => {
    const end = i + 1 < heads.length ? heads[i + 1].index : text.length;
    task.sessions.push({ when: m[1], id: m[2], title: m[3] || '', notes: text.slice(m.index + m[0].length, end).trim() });
  });
  task.sessions.reverse(); // 新的在前
  return task;
}

// 最近更新的在前
function readTasks(projectDir) {
  let files;
  try {
    files = fs.readdirSync(tasksDir(projectDir)).filter((f) => f.endsWith('.md') && f !== INDEX);
  } catch {
    return [];
  }
  return files
    .map((f) => parseTask(f.slice(0, -3), fs.readFileSync(path.join(tasksDir(projectDir), f), 'utf8')))
    .sort((a, b) => b.updated.localeCompare(a.updated) || a.name.localeCompare(b.name));
}

function createTask(projectDir, name, goal = '') {
  name = name.trim();
  if (!name) throw new Error('Task 名稱不可空白');
  if (INVALID_NAME.test(name)) throw new Error('Task 名稱不能含有 \\ / : * ? " < > |');
  if (name === INDEX.slice(0, -3)) throw new Error(`「${name}」是 Keel 保留的名稱（tasks/${INDEX} 是自動產生的 Task 總覽），請換一個`);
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
  if (!STATUSES.includes(status)) throw new Error(`不明的狀態：${status}`);
  const file = taskFile(projectDir, name);
  fs.writeFileSync(file, setFrontmatter(fs.readFileSync(file, 'utf8'), { status, updated: today() }));
  writeIndex(projectDir);
}

// 刪除進度檔與附件資料夾 tasks/<名稱>/；Claude 的 transcript 不動
function deleteTask(projectDir, name) {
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

const UNASSIGNED_PROMPT = [
  '這是 Keel 中尚未歸類到 Task 的 session。',
  '若使用者問到先前的工作，先讀 tasks/_index.md 與相關的 tasks/<Task>.md 再回答。',
].join('\n');

// Commit & Push／End Session：Keel 把這段指令送進 session，由 Claude 更新進度檔並 commit + push
const GIT_STEPS = [
  '把目前所有尚未 commit 的變更 commit（commit 訊息依這次的變更內容撰寫），再 push 到目前分支的遠端。',
  '這個資料夾不是 git repo、沒有遠端、或 push 失敗時，停下來說明原因；不要 force push、不要改寫歷史、不要自行建立遠端或分支。',
];

function commitPrompt(task, sessionId) {
  const steps = [
    task ? `依進度檔規則更新 tasks/${task}.md：現況與結論、本 session（${sessionId}）的紀錄與標題、frontmatter；沒有新結論就跳過。`
      : '這是未歸類的 session，跳過進度檔。',
    ...GIT_STEPS,
    '完成後用一兩行回報：commit hash 與 push 結果。',
  ];
  return ['【Keel：Commit & Push】', ...steps.map((s, i) => `${i + 1}. ${s}`)].join('\n');
}

function endPrompt(task, sessionId) {
  const head = task
    ? ['【Keel：End Session】這個 session 即將結束。',
      `整理 tasks/${task}.md：本 session 的結論寫進「現況與結論」，補齊本 session（${sessionId}）的紀錄與一句話標題，更新 frontmatter（包含 status 是否該改）。`]
    : [`【Keel：End Session】這個 session（${sessionId}）尚未歸類到 Task，即將結束。`,
      '讀 tasks/_index.md，建議這段對話該歸到哪個既有 Task，或開新 Task（給名稱與一句話目標），先等我確認；這段對話沒有值得記錄的內容就說明並跳過。',
      `我確認後再寫入：既有 Task → 在該進度檔「## 紀錄」最後新增「### <YYYY-MM-DD HH:MM> · session ${sessionId} · <一句話標題>」，底下依日期加「#### YYYY-MM-DD」小標題，條目以「做了什麼：」「決定：」「結論：」「驗證：」「參考：」開頭，並更新現況與結論、frontmatter；新 Task → 照 tasks/ 裡其他進度檔的格式建立 tasks/<名稱>.md（frontmatter type: task / status / summary / created / updated、## 目標、## 現況與結論、## 紀錄），目標用我確認過的文字。`];
  const steps = [...head.slice(1), ...GIT_STEPS, '完成後回報 commit hash、push 結果，以及下次接手時的下一步。'];
  return [head[0], ...steps.map((s, i) => `${i + 1}. ${s}`)].join('\n');
}

module.exports = {
  commitPrompt, endPrompt,
  readTasks, createTask, setGoal, setStatus, deleteTask, appendSession, writeIndex, watchTasks, unwatchTasks,
  taskPrompt, UNASSIGNED_PROMPT, STATUSES,
};
