// src/settings.js：設定檔讀寫、檢查、統一 Todo 專案初始化。每個測試用自己的暫存資料夾
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { SettingsStore, DEFAULT_CATEGORIES, prepareTodoProject } = require('../src/settings');
const rules = require('../src/rules');

function tmpDir(ctx) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keel-test-'));
  ctx.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('沒有設定檔時用預設值，不建立檔案', (ctx) => {
  const file = path.join(tmpDir(ctx), 'settings.json');
  const s = new SettingsStore(file).get();
  assert.equal(s.remindDays, 3);
  assert.equal(s.todo.project, '');
  assert.deepEqual(s.todo.categories, DEFAULT_CATEGORIES);
  assert.equal(fs.existsSync(file), false);
});

test('修改後寫回設定檔，重新讀取還在；只改帶到的欄位', (ctx) => {
  const file = path.join(tmpDir(ctx), 'settings.json');
  new SettingsStore(file).update({ remindDays: 5 });
  new SettingsStore(file).update({ todo: { categories: [' 採購 ', '會議', '會議', ''] } });
  const s = new SettingsStore(file).get();
  assert.equal(s.remindDays, 5);
  assert.deepEqual(s.todo.categories, ['採購', '會議']);
  assert.equal(s.todo.project, '');
});

test('不合法的值擋下，設定檔不變', (ctx) => {
  const file = path.join(tmpDir(ctx), 'settings.json');
  const store = new SettingsStore(file);
  store.update({ remindDays: 4 });
  assert.throws(() => store.update({ remindDays: -1 }), /提醒天數/);
  assert.throws(() => store.update({ remindDays: 1.5 }), /提醒天數/);
  assert.throws(() => store.update({ todo: { categories: [' '] } }), /至少要有一項/);
  assert.equal(new SettingsStore(file).get().remindDays, 4);
});

test('設定檔壞掉或值不合法時用預設值', (ctx) => {
  const dir = tmpDir(ctx);
  const bad = path.join(dir, 'bad.json');
  fs.writeFileSync(bad, '{ 壞掉');
  assert.equal(new SettingsStore(bad).get().remindDays, 3);
  const invalid = path.join(dir, 'invalid.json');
  fs.writeFileSync(invalid, JSON.stringify({ remindDays: 'x' }));
  assert.equal(new SettingsStore(invalid).get().remindDays, 3);
});

test('get 回傳複本，改了不影響設定', (ctx) => {
  const store = new SettingsStore(path.join(tmpDir(ctx), 'settings.json'));
  store.get().todo.categories.push('亂加');
  assert.deepEqual(store.get().todo.categories, DEFAULT_CATEGORIES);
});

test('統一 Todo 專案：沒有 CLAUDE.md 就建立並加上 Keel 規則；已經有就不動', (ctx) => {
  const dir = tmpDir(ctx);
  assert.equal(prepareTodoProject(dir, rules.applyRules), true);
  const text = fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');
  assert.match(text, /^# Todo/);
  assert.equal(rules.rulesStatus(dir), 'ok');

  const other = tmpDir(ctx);
  fs.writeFileSync(path.join(other, 'CLAUDE.md'), '# 我的\n');
  assert.equal(prepareTodoProject(other, rules.applyRules), false);
  assert.equal(fs.readFileSync(path.join(other, 'CLAUDE.md'), 'utf8'), '# 我的\n');
  assert.throws(() => prepareTodoProject(path.join(dir, '不存在'), rules.applyRules), /資料夾不存在/);
});

test('遠端操作時限：預設 12 小時，可改成 1～72 的整數，不合法就丟錯且不寫入', (ctx) => {
  const file = path.join(tmpDir(ctx), 'settings.json');
  const store = new SettingsStore(file);
  assert.equal(store.get().remote.hours, 12);
  store.update({ remote: { hours: 6 } });
  assert.equal(new SettingsStore(file).get().remote.hours, 6);
  for (const bad of [0, 73, 1.5, 'abc']) {
    assert.throws(() => store.update({ remote: { hours: bad } }));
  }
  assert.equal(new SettingsStore(file).get().remote.hours, 6);
});

test('舊的設定檔沒有 remote 欄位時補上預設值，其他設定保留', (ctx) => {
  const file = path.join(tmpDir(ctx), 'settings.json');
  fs.writeFileSync(file, JSON.stringify({ remindDays: 5, todo: { project: '', categories: ['會議'] } }));
  const s = new SettingsStore(file).get();
  assert.equal(s.remindDays, 5);
  assert.equal(s.remote.hours, 12);
});
