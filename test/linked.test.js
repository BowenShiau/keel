// src/linked.js：關聯資料夾的路徑寫在 .claude/settings.local.json。每個測試用自己的暫存資料夾，不碰真實專案
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const l = require('../src/linked');

function tmpProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keel-linked-'));
  const file = path.join(dir, '.claude', 'settings.local.json');
  return {
    dir,
    file,
    write: (obj) => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, typeof obj === 'string' ? obj : JSON.stringify(obj));
    },
    read: () => JSON.parse(fs.readFileSync(file, 'utf8')),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

const A = 'C:\\work\\circuits';
const B = 'D:/share/specs';

test('沒有 settings.local.json → 空清單；加入後建立檔案', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  assert.deepEqual(l.readPaths(p.dir), []);
  l.addPath(p.dir, A);
  assert.deepEqual(p.read(), { permissions: { additionalDirectories: [A] } });
});

test('加入、改路徑、移除時，其他設定原樣保留；大小寫與斜線不同視為同一個路徑', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  p.write({ model: 'opus', permissions: { allow: ['Bash(npm test)'], additionalDirectories: [B] } });
  l.addPath(p.dir, A);
  l.addPath(p.dir, 'c:/WORK/circuits'); // 重複，不再加
  assert.deepEqual(l.readPaths(p.dir), [B, A]);
  l.replacePath(p.dir, B, 'D:\\share\\specs-v2');
  assert.deepEqual(l.readPaths(p.dir), ['D:\\share\\specs-v2', A]);
  l.removePath(p.dir, 'C:/work/circuits');
  const s = p.read();
  assert.deepEqual(s.permissions.additionalDirectories, ['D:\\share\\specs-v2']);
  assert.equal(s.model, 'opus');
  assert.deepEqual(s.permissions.allow, ['Bash(npm test)']);
});

test('JSON 壞掉 → 丟錯且不覆寫', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  p.write('{ "permissions": ');
  assert.throws(() => l.readPaths(p.dir), /不是有效的 JSON/);
  assert.throws(() => l.addPath(p.dir, A), /不是有效的 JSON/);
  assert.equal(fs.readFileSync(p.file, 'utf8'), '{ "permissions": ');
});

test('folderInfo：存在與否、有沒有 CLAUDE.md', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  assert.deepEqual(l.folderInfo(p.dir), { exists: true, hasClaudeMd: false });
  fs.writeFileSync(path.join(p.dir, 'CLAUDE.md'), '# x');
  assert.deepEqual(l.folderInfo(p.dir), { exists: true, hasClaudeMd: true });
  assert.deepEqual(l.folderInfo(path.join(p.dir, 'nope')), { exists: false, hasClaudeMd: false });
});

const hasGit = !spawnSync('git', ['--version']).error;

test('gitState：no-git → untracked → ignored；tracked', { skip: !hasGit && '沒有安裝 git' }, (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  const git = (...args) => spawnSync('git', args, { cwd: p.dir, encoding: 'utf8' });
  assert.equal(l.gitState(p.dir), 'no-git');
  git('init', '-q');
  // 不受使用者全域 excludesFile 影響
  git('config', 'core.excludesFile', path.join(p.dir, 'no-such-file'));
  assert.equal(l.gitState(p.dir), 'untracked');

  fs.writeFileSync(path.join(p.dir, '.gitignore'), 'node_modules/\r\n.env');
  l.ignoreSettings(p.dir);
  assert.equal(fs.readFileSync(path.join(p.dir, '.gitignore'), 'utf8'), 'node_modules/\r\n.env\r\n.claude/settings.local.json\r\n');
  assert.equal(l.gitState(p.dir), 'ignored');

  fs.writeFileSync(path.join(p.dir, '.gitignore'), '');
  p.write({});
  git('add', '.claude/settings.local.json');
  assert.equal(l.gitState(p.dir), 'tracked');
});
