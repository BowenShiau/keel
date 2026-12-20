// src/todos.js：待辦檔讀寫、分組、統計、提醒。每個測試用自己的暫存資料夾，不碰真實專案
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const t = require('../src/todos');

function tmpProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keel-test-'));
  return {
    dir,
    file: (name) => path.join(dir, 'todos', `${name}.md`),
    todo: (name) => t.readTodos(dir).find((x) => x.name === name),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

const today = new Date().toLocaleDateString('sv-SE');

test('建立待辦：檔名是建立日期加標題，frontmatter 照 Keel 文件格式', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  const name = t.createTodo(p.dir, {
    title: '聯絡板廠確認交期', assignee: '王經理', due: '2026-12-25', category: '採購申請',
    task: '電路檢查', tags: ['PCB', '板廠'], links: ['https://example.com'], description: '問 A 板交期',
  });
  assert.equal(name, `${today}-聯絡板廠確認交期`);
  const text = fs.readFileSync(p.file(name), 'utf8');
  assert.match(text, /^---\ntype: todo\ntitle: 聯絡板廠確認交期\nstatus: open\n/);
  assert.match(text, /^tags: \[PCB, 板廠\]$/m);
  assert.match(text, /^created: \d{4}-\d{2}-\d{2}$/m);
  const todo = p.todo(name);
  assert.equal(todo.effort, 'normal'); // 預設普通
  assert.deepEqual(todo.tags, ['PCB', '板廠']);
  assert.deepEqual(todo.links, ['https://example.com']);
  assert.equal(todo.task, '電路檢查');
  assert.equal(todo.description, '問 A 板交期');
  assert.deepEqual(todo.log, []);
  assert.equal(todo.closed, '');
  assert.equal(todo.projectDir, p.dir);
});

test('標題含檔名不能用的字元、同名時，檔名照樣可用', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  const a = t.createTodo(p.dir, { title: '送 A/B 板: 測試?' });
  const b = t.createTodo(p.dir, { title: '送 A/B 板: 測試?' });
  assert.equal(a, `${today}-送 A B 板 測試`);
  assert.equal(b, `${today}-送 A B 板 測試 (2)`);
  assert.equal(p.todo(a).title, '送 A/B 板: 測試?'); // 標題本身不變
});

test('欄位檢查：空標題、不明的狀態、份量、期限都擋下', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  assert.throws(() => t.createTodo(p.dir, { title: '  ' }), /不可空白/);
  assert.throws(() => t.createTodo(p.dir, { title: 'x', status: 'doing' }), /不明的狀態/);
  assert.throws(() => t.createTodo(p.dir, { title: 'x', effort: 'big' }), /不明的份量/);
  assert.throws(() => t.createTodo(p.dir, { title: 'x', due: '12/25' }), /期限/);
  t.createTodo(p.dir, { title: '回報', due: 'report' });
  t.createTodo(p.dir, { title: '被問', due: 'on-request' });
  assert.equal(t.readTodos(p.dir).length, 2);
});

test('改狀態：完成／取消時記下 closed，改回進行中就清掉；保留 frontmatter 註解', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  const name = t.createTodo(p.dir, { title: '寄樣品' });
  const file = p.file(name);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^assignee:.*$/m, 'assignee: 王經理 # 週一交辦'));
  t.updateTodo(p.dir, name, { status: 'done' });
  assert.equal(p.todo(name).closed, today);
  t.updateTodo(p.dir, name, { status: 'waiting', tags: [] });
  const todo = p.todo(name);
  assert.equal(todo.status, 'waiting');
  assert.equal(todo.closed, '');
  assert.deepEqual(todo.tags, []);
  assert.match(fs.readFileSync(file, 'utf8'), /# 週一交辦/);
  assert.throws(() => t.updateTodo(p.dir, name, { status: 'doing' }), /不明的狀態/);
});

test('處理紀錄：加在「## 處理紀錄」最後，讀回來依序列出', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  const name = t.createTodo(p.dir, { title: '寄樣品', description: '寄給客戶' });
  t.addLog(p.dir, name, '已寄出');
  t.addLog(p.dir, name, '客戶收到\n說下週回覆');
  const todo = p.todo(name);
  assert.deepEqual(todo.log, [{ date: today, text: '已寄出' }, { date: today, text: '客戶收到 說下週回覆' }]);
  assert.equal(todo.description, '寄給客戶');
  assert.throws(() => t.addLog(p.dir, name, ' '), /不可空白/);
});

test('處理紀錄後面還有其他段落時，不會蓋掉', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  const name = t.createTodo(p.dir, { title: '寄樣品' });
  fs.appendFileSync(p.file(name), '## 備註\n\n別刪我\n');
  t.addLog(p.dir, name, '已寄出');
  const text = fs.readFileSync(p.file(name), 'utf8');
  assert.match(text, /## 處理紀錄\n\n- \d{4}-\d{2}-\d{2}：已寄出\n\n## 備註\n\n別刪我\n$/);
});

test('frontmatter 壞掉的檔案照樣列出並標示錯誤', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  fs.mkdirSync(path.join(p.dir, 'todos'));
  fs.writeFileSync(p.file('壞掉'), '---\ntitle: [沒關\n---\n');
  const todo = p.todo('壞掉');
  assert.equal(todo.title, '壞掉');
  assert.match(todo.error, /無法解析/);
});

test('沒有 todos/ 資料夾時回傳空清單；多個專案合併、同一資料夾只讀一次', (ctx) => {
  const a = tmpProject();
  const b = tmpProject();
  ctx.after(() => { a.cleanup(); b.cleanup(); });
  assert.deepEqual(t.readTodos(a.dir), []);
  t.createTodo(a.dir, { title: 'A 的', due: '2026-12-30' });
  t.createTodo(b.dir, { title: 'B 的', due: '2026-12-21' });
  const all = t.readAllTodos([a.dir, b.dir, a.dir]);
  assert.deepEqual(all.map((x) => x.title), ['B 的', 'A 的']); // 期限近的在前
});

// 2026-12-23 是週三：今天、本週到 12-27（週日）
const NOW = new Date(2026, 11, 23, 15, 0);
const sample = (due, status = 'open', extra = {}) => ({ name: due + status, title: due, due, status, created: '2026-12-01', updated: '2026-12-01', closed: '', ...extra });

test('依期限分組：逾期、今天、本週、之後、做完回報、被問到再做、沒期限；結束的不列', () => {
  const todos = [
    sample('2026-12-22'), sample('2026-12-23'), sample('2026-12-27', 'waiting'), sample('2026-12-28'),
    sample('report'), sample('on-request'), sample(''), sample('2026-12-20', 'done'),
  ];
  const g = t.groupByDue(todos, NOW);
  const due = (k) => g[k].map((x) => x.due);
  assert.deepEqual(due('overdue'), ['2026-12-22']);
  assert.deepEqual(due('today'), ['2026-12-23']);
  assert.deepEqual(due('thisWeek'), ['2026-12-27']);
  assert.deepEqual(due('later'), ['2026-12-28']);
  assert.deepEqual(due('report'), ['report']);
  assert.deepEqual(due('on-request'), ['on-request']);
  assert.deepEqual(due('none'), ['']);
  assert.deepEqual(t.summarize(todos, NOW), { total: 7, overdue: 1, thisWeek: 2 });
});

test('週日時本週只剩今天', () => {
  const sunday = new Date(2026, 11, 27);
  const g = t.groupByDue([sample('2026-12-27'), sample('2026-12-28')], sunday);
  assert.equal(g.today.length, 1);
  assert.equal(g.later.length, 1);
});

test('期限提醒：逾期與 N 天內到期，天數可設定', () => {
  const todos = [sample('2026-12-20'), sample('2026-12-26'), sample('2026-12-27'), sample('report'), sample('2026-12-21', 'cancelled')];
  assert.deepEqual(t.reminders(todos, NOW).map((x) => x.due), ['2026-12-20', '2026-12-26']);
  assert.deepEqual(t.reminders(todos, NOW, 4).map((x) => x.due), ['2026-12-20', '2026-12-26', '2026-12-27']);
});

test('Done 列表：完成與取消的，最近結束的在前', () => {
  const todos = [
    sample('', 'done', { name: 'a', closed: '2026-12-10' }),
    sample('', 'cancelled', { name: 'b', closed: '2026-12-15' }),
    sample('', 'open', { name: 'c' }),
  ];
  assert.deepEqual(t.doneTodos(todos).map((x) => x.name), ['b', 'a']);
});
