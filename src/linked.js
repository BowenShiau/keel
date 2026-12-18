// 關聯資料夾：路徑存在專案的 .claude/settings.local.json（permissions.additionalDirectories），
// 直接開 claude 也會帶入；描述與「是否載入 CLAUDE.md」存在 Keel 設定檔（見 projects.js）
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const LOCAL_SETTINGS = '.claude/settings.local.json';
const settingsFile = (dir) => path.join(dir, ...LOCAL_SETTINGS.split('/'));
const norm = (p) => path.resolve(p).toLowerCase();

// 沒有檔案 → {}；JSON 壞掉就丟錯，不覆寫使用者的檔案
function readSettings(dir) {
  let text;
  try {
    text = fs.readFileSync(settingsFile(dir), 'utf8');
  } catch {
    return {};
  }
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`${LOCAL_SETTINGS} 不是有效的 JSON，請先修正：${err.message}`);
  }
}

function writeSettings(dir, settings) {
  fs.mkdirSync(path.dirname(settingsFile(dir)), { recursive: true });
  fs.writeFileSync(settingsFile(dir), `${JSON.stringify(settings, null, 2)}\n`);
}

function readPaths(dir) {
  const list = readSettings(dir).permissions?.additionalDirectories;
  return Array.isArray(list) ? list.filter((p) => typeof p === 'string') : [];
}

// 改 additionalDirectories，其他設定原樣保留；update(list) 回傳新的清單
function updatePaths(dir, update) {
  const settings = readSettings(dir);
  settings.permissions = settings.permissions || {};
  settings.permissions.additionalDirectories = update(readPaths(dir));
  writeSettings(dir, settings);
}

const addPath = (dir, folder) => updatePaths(dir, (list) =>
  (list.some((p) => norm(p) === norm(folder)) ? list : [...list, folder]));
const removePath = (dir, folder) => updatePaths(dir, (list) => list.filter((p) => norm(p) !== norm(folder)));
const replacePath = (dir, from, to) => updatePaths(dir, (list) => {
  const i = list.findIndex((p) => norm(p) === norm(from));
  if (i < 0) return [...list, to];
  return list.map((p, j) => (j === i ? to : p));
});

function folderInfo(folder) {
  let exists = false;
  try { exists = fs.statSync(folder).isDirectory(); } catch { /* 不存在 */ }
  return { exists, hasClaudeMd: exists && fs.existsSync(path.join(folder, 'CLAUDE.md')) };
}

// settings.local.json 在 git 裡的狀態：
// no-git（不是 repo 或沒裝 git）、ignored（已排除）、tracked（已被追蹤）、untracked（未追蹤也未排除）
function gitState(dir) {
  const git = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8', windowsHide: true });
  const repo = git('rev-parse', '--is-inside-work-tree');
  if (repo.error || repo.status !== 0) return 'no-git';
  if (git('ls-files', '--error-unmatch', LOCAL_SETTINGS).status === 0) return 'tracked';
  return git('check-ignore', '-q', LOCAL_SETTINGS).status === 0 ? 'ignored' : 'untracked';
}

// 在專案根目錄的 .gitignore 加一行排除 settings.local.json，保留原本的換行格式
function ignoreSettings(dir) {
  const file = path.join(dir, '.gitignore');
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { /* 沒有 .gitignore */ }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const sep = text && !text.endsWith('\n') ? eol : '';
  fs.writeFileSync(file, `${text}${sep}${LOCAL_SETTINGS}${eol}`);
}

module.exports = {
  LOCAL_SETTINGS, norm, readPaths, addPath, removePath, replacePath, folderInfo, gitState, ignoreSettings,
};
