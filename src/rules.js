// 專案 CLAUDE.md 裡的 Keel 規則：用標記包起來的一段，Keel 只改寫標記之間，其他內容不動
// 讓不透過 Keel、直接開 claude 的 session 也知道要讀寫 tasks/ 的進度檔
const fs = require('fs');
const path = require('path');

// 規則版本：BODY 有任何改動就 +1。開始標記帶版本號，讓 Keel 分得出專案裡的規則比自己舊還是新；
// 沒有版本號的是 v1（0.2.0 以前）
const VERSION = 3;
const START = `<!-- keel:start v${VERSION}（這段由 Keel 管理，更新規則時會整段改寫；要停用就整段刪掉） -->`;
const END = '<!-- keel:end -->';
const BLOCK_RE = /<!-- keel:start[^\n]*-->[\s\S]*?<!-- keel:end -->/;
const blockVersion = (block) => Number(block.match(/^<!-- keel:start v(\d+)/)?.[1] ?? 1);

const BODY = [
  '## Keel：Task 與進度檔',
  '',
  '- 這個專案用 Keel 管理工作：每個 Task 一份進度檔 `tasks/<Task 名稱>.md`，總覽在 `tasks/_index.md`（Keel 自動產生，不手動編輯、不進 git）。',
  '- 開始工作前先讀 `tasks/_index.md`；工作屬於某個 Task 時，再讀那個 Task 的進度檔。',
  '- 進度檔格式：frontmatter（`type: task`、`status`: Active / Paused / Done、`summary`: 一句話現況、`created`／`updated`: 日期）→ `## 目標` → `## 現況與結論` → `## 紀錄`。缺 `type`／`created` 就補上。',
  '  - `## 目標` 由使用者決定，不要自行修改；要改先提議、等使用者確認。',
  '  - `## 現況與結論` 整段改寫為最新狀態。',
  '  - `## 紀錄` 只往下新增，每個 session 一段：`### <YYYY-MM-DD HH:MM> · session <UUID> · <一句話說明這個 session 做了什麼>`；不知道 session UUID 時寫 `### <YYYY-MM-DD HH:MM> · <一句話標題>`。不修改其他 session 的紀錄。',
  '  - session 底下每天第一筆紀錄前加 `#### YYYY-MM-DD`。每筆紀錄以 `做了什麼：`、`決定：`、`結論：`、`驗證：`、`參考：` 其中之一開頭；`決定：` 寫出理由與考慮過的其他方案。',
  '- 在 session 中產出的分析、評估等文件（不是進度檔），開頭加 frontmatter：`type: doc`、`created`、`updated`、`task`（哪個 Task 產生的）、`session`（UUID，選填）、`tags`；並在進度檔紀錄裡寫出它的路徑。',
  '- 每得出一個結論就寫回對應的進度檔，並更新 frontmatter。不屬於任何 Task 的工作，先問使用者要歸到哪個 Task 或開新 Task。',
  '',
  '## Keel：待辦（Todo）',
  '',
  '- 每筆待辦一份 `todos/<建立日期>-<標題>.md`。frontmatter：`type: todo`、`title`、`status`（open / waiting / done / cancelled）、`assignee`（交辦人）、`due`（YYYY-MM-DD、`report` 做完回報、`on-request` 被問到再做，或留空）、`effort`（easy / normal / hard）、`category`、`task`（選填，這個專案的 Task 名稱）、`tags`、`links`、`created`、`updated`、`closed`（完成或取消的日期）。內文：`## 說明` → `## 處理紀錄`（每行 `- YYYY-MM-DD：內容`，新的在後）。',
  '- 處理待辦時，把重點加進 `## 處理紀錄`；等對方回覆把 `status` 改成 `waiting`，做完改成 `done` 並填 `closed`，同時更新 `updated`。',
  '- 使用者要你新增待辦時照這個格式建檔，標籤優先沿用其他待辦已有的；不屬於這個專案的待辦不要放這裡，先問使用者。',
].join('\n');

const BLOCK = `${START}\n${BODY}\n${END}`;
const claudeMd = (dir) => path.join(dir, 'CLAUDE.md');

// missing-file：沒有 CLAUDE.md；missing：有 CLAUDE.md 但沒有 Keel 規則；outdated：規則是舊版；
// newer：規則是較新版 Keel 寫的（不能用這版覆寫，否則會降版）；ok
function rulesStatus(dir) {
  let text;
  try {
    text = fs.readFileSync(claudeMd(dir), 'utf8');
  } catch {
    return 'missing-file';
  }
  const m = text.match(BLOCK_RE);
  if (!m) return 'missing';
  const version = blockVersion(m[0]);
  if (version > VERSION) return 'newer';
  if (version < VERSION) return 'outdated';
  return m[0].replace(/\r\n/g, '\n') === BLOCK ? 'ok' : 'outdated';
}

// 有舊版就原地改寫；沒有就加在檔尾；沒有 CLAUDE.md 就建立一個只有這段的檔案
function applyRules(dir) {
  if (rulesStatus(dir) === 'newer') throw new Error('CLAUDE.md 的 Keel 規則是較新版 Keel 寫的，請更新 Keel，不要用這版覆寫');
  const file = claudeMd(dir);
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { /* 沒有 CLAUDE.md */ }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const block = BLOCK.replace(/\n/g, eol);
  if (BLOCK_RE.test(text)) text = text.replace(BLOCK_RE, () => block);
  else text = text.trim() ? `${text.trimEnd()}${eol}${eol}${block}${eol}` : `${block}${eol}`;
  fs.writeFileSync(file, text);
}

module.exports = { rulesStatus, applyRules, RULES_BLOCK: BLOCK, RULES_VERSION: VERSION };
