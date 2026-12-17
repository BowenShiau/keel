// 專案清單：Keel 設定檔中手動加入的專案 ＋ 從 ~/.claude/projects 自動帶入（有 CLAUDE.md 的資料夾）
const fs = require('fs');
const path = require('path');
const os = require('os');

const CLAUDE_PROJECTS = path.join(os.homedir(), '.claude', 'projects');

const norm = (p) => path.resolve(p).toLowerCase();

class ProjectStore {
  constructor(file) {
    this.file = file; // <userData>/projects.json
    this.data = { added: [], hidden: [] };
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

// tasks/*.md 的 frontmatter（status / summary / updated），_index.md 除外
function readTasks(dir) {
  const tasksDir = path.join(dir, 'tasks');
  let files;
  try {
    files = fs.readdirSync(tasksDir).filter((f) => f.endsWith('.md') && f !== '_index.md');
  } catch {
    return [];
  }
  return files.map((f) => {
    const task = { name: f.slice(0, -3), status: 'Active', summary: '', updated: '' };
    const m = fs.readFileSync(path.join(tasksDir, f), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
    for (const line of m ? m[1].split(/\r?\n/) : []) {
      const kv = line.match(/^(status|summary|updated):\s*(.*?)\s*(#.*)?$/);
      if (kv) task[kv[1]] = kv[2];
    }
    return task;
  });
}

module.exports = { ProjectStore };
