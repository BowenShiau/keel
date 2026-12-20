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
  assert.throws(() => t.createTodo(p.dir, { title: 'x', due: 'on-request' }), /期限/); // 已移除
  t.createTodo(p.dir, { title: '回報', due: 'report' });
  assert.equal(t.readTodos(p.dir).length, 1);
});

test('舊檔的 due: on-request（已移除的「被問到再做」）讀進來當 report', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  const name = t.createTodo(p.dir, { title: '舊的' });
  const file = p.file(name);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^due:.*$/m, 'due: on-request'));
  assert.equal(p.todo(name).due, 'report');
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

test('改說明：整段改寫「## 說明」，處理紀錄不動', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  const name = t.createTodo(p.dir, { title: '寄樣品', description: '舊的' });
  t.addLog(p.dir, name, '已寄出');
  t.updateTodo(p.dir, name, { description: '新的\n第二行' });
  let todo = p.todo(name);
  assert.equal(todo.description, '新的\n第二行');
  assert.equal(todo.log.length, 1);
  t.updateTodo(p.dir, name, { description: '' });
  todo = p.todo(name);
  assert.equal(todo.description, '');
  assert.equal(todo.log.length, 1);
});

test('刪除待辦：檔案與附件資料夾一起刪掉，其他待辦不動', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  const a = t.createTodo(p.dir, { title: '要刪的' });
  const b = t.createTodo(p.dir, { title: '留著的' });
  const att = path.join(p.dir, 'todos', a);
  fs.mkdirSync(att);
  fs.writeFileSync(path.join(att, 'photo.png'), 'x');
  t.deleteTodo(p.dir, a);
  assert.equal(fs.existsSync(p.file(a)), false);
  assert.equal(fs.existsSync(att), false);
  assert.deepEqual(t.readTodos(p.dir).map((x) => x.name), [b]);
  assert.throws(() => t.deleteTodo(p.dir, '../x'), /不合法/);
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

// 今天 2026-12-23：7 天內＝12-24 到 12-30
const NOW = new Date(2026, 11, 23, 15, 0);
const sample = (due, status = 'open', extra = {}) => ({ name: due + status, title: due, due, status, created: '2026-12-01', updated: '2026-12-01', closed: '', ...extra });

test('依期限分組：逾期、今天、7 天內、之後、做完回報、沒期限；結束的不列', () => {
  const todos = [
    sample('2026-12-22'), sample('2026-12-23'), sample('2026-12-30', 'waiting'), sample('2026-12-31'),
    sample('report'), sample(''), sample('2026-12-20', 'done'),
  ];
  const g = t.groupByDue(todos, NOW);
  const due = (k) => g[k].map((x) => x.due);
  assert.deepEqual(due('overdue'), ['2026-12-22']);
  assert.deepEqual(due('today'), ['2026-12-23']);
  assert.deepEqual(due('next7Days'), ['2026-12-30']);
  assert.deepEqual(due('later'), ['2026-12-31']);
  assert.deepEqual(due('report'), ['report']);
  assert.deepEqual(due('none'), ['']);
  assert.deepEqual(t.summarize(todos, NOW), { total: 6, overdue: 1, dueSoon: 2 });
});

test('7 天內不受星期影響：週日時明天到期也算 7 天內', () => {
  const sunday = new Date(2026, 11, 27);
  const g = t.groupByDue([sample('2026-12-28'), sample('2027-01-03'), sample('2027-01-04')], sunday);
  assert.deepEqual(g.next7Days.map((x) => x.due), ['2026-12-28', '2027-01-03']);
  assert.deepEqual(g.later.map((x) => x.due), ['2027-01-04']);
});

test('期限提醒：逾期與 N 天內到期，天數可設定', () => {
  const todos = [sample('2026-12-20'), sample('2026-12-26'), sample('2026-12-27'), sample('report'), sample('2026-12-21', 'cancelled')];
  assert.deepEqual(t.reminders(todos, NOW).map((x) => x.due), ['2026-12-20', '2026-12-26']);
  assert.deepEqual(t.reminders(todos, NOW, 4).map((x) => x.due), ['2026-12-20', '2026-12-26', '2026-12-27']);
});

test('從待辦開 session 的 prompt：指出待辦檔，並說明處理紀錄與狀態怎麼寫回', () => {
  const p = t.sessionPrompt('2026-12-20-寄樣品');
  assert.match(p, /todos\/2026-12-20-寄樣品\.md/);
  assert.match(p, /## 處理紀錄/);
  assert.match(p, /waiting/);
  assert.match(p, /closed/);
});

test('一句話建立的 prompt：帶今天日期與星期、既有標籤', () => {
  const p = t.parsePrompt({ now: new Date(2026, 11, 20), tags: ['PCB', '板廠'] });
  assert.match(p, /今天是 2026-12-20（星期日）/);
  assert.match(p, /既有標籤：PCB, 板廠/);
  assert.match(t.parsePrompt({ now: NOW }), /既有標籤：（無）/);
});

test('一句話建立的 schema：類型只能選設定的清單或空字串', () => {
  const schema = t.parseSchema(['採購申請', '會議']);
  assert.deepEqual(schema.properties.category.enum, ['採購申請', '會議', '']);
  assert.deepEqual(schema.properties.effort.enum, ['easy', 'normal', 'hard']);
  assert.equal(schema.additionalProperties, false);
});

test('一句話建立的結果檢查：不合規則的值清空或改成預設', () => {
  const cats = ['採購申請', '聯絡回報'];
  assert.deepEqual(t.normalizeParsed({
    title: ' 確認交期 ', assignee: '王經理', due: '2026-12-23', effort: 'Hard', category: '聯絡回報', tags: ['PCB', ' 板廠 ', 'PCB', ''],
  }, cats), { title: '確認交期', assignee: '王經理', due: '2026-12-23', effort: 'hard', category: '聯絡回報', tags: ['PCB', '板廠'] });
  assert.deepEqual(t.normalizeParsed({ title: 'x', due: '下週三', effort: 'big', category: '亂寫', tags: 'PCB' }, cats),
    { title: 'x', assignee: '', due: '', effort: 'normal', category: '', tags: [] });
  assert.equal(t.normalizeParsed({ due: 'report' }, cats).due, 'report');
  assert.equal(t.normalizeParsed({ due: 'on-request' }, cats).due, ''); // 已移除
});

test('補標籤：prompt 帶既有標籤並排除動作類詞；schema 只有 tags；整理去重', () => {
  const p = t.tagPrompt({ tags: ['PCB', '板廠'] });
  assert.match(p, /既有標籤：PCB, 板廠/);
  assert.match(p, /不要用動作或類型當標籤/);
  assert.deepEqual(t.tagSchema().required, ['tags']);
  assert.deepEqual(t.normalizeTags([' PCB ', 'PCB', '', null, '板廠']), ['PCB', '板廠']);
  assert.deepEqual(t.normalizeTags('PCB'), []);
  assert.doesNotMatch(p, /使用者已填/);
  assert.match(t.tagPrompt({ tags: [], given: ['板廠'] }), /使用者已填：板廠。這些會保留/);
});

test('補標籤合併：使用者的全部保留在前，補到 4 個，大小寫不同算重複', () => {
  assert.deepEqual(t.mergeTags(['板廠'], ['PCB', '板廠', '交期', 'A板', '報價']), ['板廠', 'PCB', '交期', 'A板']);
  assert.deepEqual(t.mergeTags(['pcb'], ['PCB', 'ADC']), ['pcb', 'ADC']);
  assert.deepEqual(t.mergeTags(['a', 'b', 'c', 'd', 'e'], ['f']), ['a', 'b', 'c', 'd', 'e']); // 自己填超過的不刪
  assert.deepEqual(t.mergeTags([], ['ADC']), ['ADC']);
});

test('Done 列表：完成與取消的，最近結束的在前', () => {
  const todos = [
    sample('', 'done', { name: 'a', closed: '2026-12-10' }),
    sample('', 'cancelled', { name: 'b', closed: '2026-12-15' }),
    sample('', 'open', { name: 'c' }),
  ];
  assert.deepEqual(t.doneTodos(todos).map((x) => x.name), ['b', 'a']);
});
