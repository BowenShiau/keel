// Keel 設定：<userData>/settings.json，由 Settings 頁面寫入，各功能只讀這個檔。欄位見 docs/glossary.md「設定」
const fs = require('fs');
const path = require('path');

const DEFAULT_CATEGORIES = ['設計開發', '檢測驗證', '故障排除', '採購申請', '聯絡回報', '交付', '文件', '會議'];

const defaults = () => ({
  remindDays: 3, // 期限提醒：逾期與幾天內到期（Todo 與之後的 Schedule 共用）
  todo: {
    project: '', // 統一 Todo 專案的主資料夾；空白＝還沒設定
    categories: [...DEFAULT_CATEGORIES],
  },
  remote: {
    hours: 12, // 遠端操作的時限：開啟後超過幾小時自動失效
  },
});

// 檢查並整理後回傳；不合法就丟錯，畫面顯示訊息
function normalize(s) {
  const days = Number(s.remindDays);
  if (!Number.isInteger(days) || days < 0 || days > 60) throw new Error('提醒天數要是 0 到 60 的整數');
  const categories = [];
  for (const c of s.todo.categories || []) {
    const name = String(c).trim();
    if (name && !categories.includes(name)) categories.push(name);
  }
  if (!categories.length) throw new Error('類型清單至少要有一項');
  const hours = Number(s.remote.hours);
  if (!Number.isInteger(hours) || hours < 1 || hours > 72) throw new Error('遠端操作時限要是 1 到 72 的整數（小時）');
  return { ...s, remindDays: days, todo: { ...s.todo, project: String(s.todo.project || '').trim(), categories }, remote: { ...s.remote, hours } };
}

class SettingsStore {
  constructor(file) {
    this.file = file; // <userData>/settings.json
    this.data = defaults();
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* 第一次執行或檔案壞掉：用預設值 */ }
    try {
      this.data = normalize({ ...this.data, ...saved, todo: { ...this.data.todo, ...saved.todo }, remote: { ...this.data.remote, ...saved.remote } });
    } catch { /* 存的值不合法：用預設值 */ }
  }

  get() {
    return structuredClone(this.data);
  }

  // patch 只帶要改的欄位，例：{ remindDays: 5 }、{ todo: { categories: [...] } }、{ remote: { hours: 6 } }
  update(patch) {
    const next = normalize({ ...this.data, ...patch, todo: { ...this.data.todo, ...patch.todo }, remote: { ...this.data.remote, ...patch.remote } });
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(next, null, 2));
    this.data = next;
    return this.get();
  }
}

// 統一 Todo 專案：沒有 CLAUDE.md 就建一份最簡單的（說明用途 ＋ Keel 規則），已經有就不動
const TODO_CLAUDE_MD = [
  '# Todo',
  '',
  'Keel 的統一 Todo 專案：放不屬於任何專案的待辦（`todos/`），格式見 Keel 的 `docs/glossary.md`「Todo」。',
  '',
].join('\n');

function prepareTodoProject(dir, applyRules) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error(`資料夾不存在：${dir}`);
  const file = path.join(dir, 'CLAUDE.md');
  if (fs.existsSync(file)) return false;
  fs.writeFileSync(file, TODO_CLAUDE_MD);
  applyRules(dir);
  return true;
}

module.exports = { SettingsStore, DEFAULT_CATEGORIES, prepareTodoProject };
