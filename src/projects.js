// 專案清單：Keel 設定檔中手動加入的專案 ＋ 從 ~/.claude/projects 自動帶入（有 CLAUDE.md 的資料夾）
const fs = require('fs');
const path = require('path');
const os = require('os');
const { readTasks } = require('./tasks');

const CLAUDE_PROJECTS = path.join(os.homedir(), '.claude', 'projects');

const norm = (p) => path.resolve(p).toLowerCase();

class ProjectStore {
  constructor(file) {
    this.file = file; // <userData>/projects.json
    // linked：關聯資料夾的描述與是否載入 CLAUDE.md，{ 專案路徑: { 資料夾路徑: { description, loadClaudeMd } } }（鍵都是 norm 過的路徑）
    this.data = { added: [], hidden: [], noRules: [], linked: {} };
    try {
      Object.assign(this.data, JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch { /* 第一次執行，尚無設定檔 */ }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
  }

  add(dir) {
    const k = norm(dir);
    this.data.hidden = this.data.hidden.filter((p) => norm(p) !== k);
    if (!this.data.added.some((p) => norm(p) === k)) this.data.added.push(dir);
    this.save();
  }

  // 從清單移除：手動加入的直接刪掉；自動帶入的記到 hidden，之後不再出現
  remove(dir) {
    const k = norm(dir);
    this.data.added = this.data.added.filter((p) => norm(p) !== k);
    if (!this.data.hidden.some((p) => norm(p) === k)) this.data.hidden.push(dir);
    this.save();
  }

  // 使用者對這個專案按過「不要加 Keel 規則」
  skipRules(dir) {
    if (!this.rulesSkipped(dir)) this.data.noRules.push(dir);
    this.save();
  }

  rulesSkipped(dir) {
    return this.data.noRules.some((p) => norm(p) === norm(dir));
  }

  linkedMeta(dir, folder) {
    return this.data.linked[norm(dir)]?.[norm(folder)] || { description: '', loadClaudeMd: false };
  }

  // meta 為 null → 刪除；rename 時先刪舊路徑再寫新路徑
  setLinkedMeta(dir, folder, meta) {
    const k = norm(dir);
    const map = this.data.linked[k] || (this.data.linked[k] = {});
    if (meta) map[norm(folder)] = { description: meta.description || '', loadClaudeMd: !!meta.loadClaudeMd };
    else delete map[norm(folder)];
    if (!Object.keys(map).length) delete this.data.linked[k];
    this.save();
  }

  list() {
    const hidden = new Set(this.data.hidden.map(norm));
    const byKey = new Map();
    for (const p of scanClaudeProjects()) {
      if (fs.existsSync(path.join(p.path, 'CLAUDE.md'))) byKey.set(norm(p.path), { ...p, source: 'claude' });
    }
    for (const dir of this.data.added) {
      const k = norm(dir);
      byKey.set(k, { lastUsed: byKey.get(k)?.lastUsed || 0, path: dir, source: 'added' });
    }
    return [...byKey.entries()]
      .filter(([k]) => !hidden.has(k))
      .map(([, p]) => ({
        ...p,
        name: path.basename(p.path),
        exists: fs.existsSync(p.path),
        hasClaudeMd: fs.existsSync(path.join(p.path, 'CLAUDE.md')),
        tasks: readTasks(p.path),
      }))
      .sort((a, b) => b.lastUsed - a.lastUsed || a.name.localeCompare(b.name));
  }
}

// ~/.claude/projects/<編碼後的路徑>/<session>.jsonl：資料夾名稱無法可靠還原路徑，改讀 transcript 裡的 cwd
function scanClaudeProjects() {
  let dirs;
  try {
    dirs = fs.readdirSync(CLAUDE_PROJECTS, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    return [];
  }
  const out = [];
  for (const d of dirs) {
    const dir = path.join(CLAUDE_PROJECTS, d.name);
    const logs = fs.readdirSync(dir)
      .filter((f) => f.endsWith('.jsonl'))
      .map((f) => ({ file: path.join(dir, f), mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    for (const log of logs) {
      const cwd = readCwd(log.file);
      if (cwd) {
        out.push({ path: cwd, lastUsed: logs[0].mtime });
        break;
      }
    }
  }
  return out;
}

// 只讀檔案開頭，cwd 通常在前幾筆紀錄
function readCwd(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(256 * 1024);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    for (const line of buf.toString('utf8', 0, n).split('\n')) {
      try {
        const cwd = JSON.parse(line).cwd;
        if (cwd) return cwd;
      } catch { /* 被截斷的最後一行 */ }
    }
  } catch { /* 讀不到就略過 */ } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  return null;
}

module.exports = { ProjectStore };
