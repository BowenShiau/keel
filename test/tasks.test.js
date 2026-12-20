// src/tasks.js：進度檔讀寫、_index.md、監看、提示詞。每個測試用自己的暫存資料夾，不碰真實專案
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const t = require('../src/tasks');

function tmpProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keel-test-'));
  return {
    dir,
    file: (name) => path.join(dir, 'tasks', `${name}.md`),
    index: () => fs.readFileSync(path.join(dir, 'tasks', '_index.md'), 'utf8'),
    task: (name) => t.readTasks(dir).find((x) => x.name === name),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

const A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

test('建立 Task 時寫入目標', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  t.createTask(p.dir, '電路檢查', '檢查電源樹\n完成條件：每個電源軌都有計算佐證');
  const task = p.task('電路檢查');
  assert.equal(task.status, 'Active');
  assert.equal(task.goal, '檢查電源樹\n完成條件：每個電源軌都有計算佐證');
  assert.equal(task.current, '');
  assert.deepEqual(task.sessions, []);
});

test('建立 Task 時 frontmatter 照 Keel 文件格式：type、created、updated', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  t.createTask(p.dir, '電路檢查');
  const fm = fs.readFileSync(p.file('電路檢查'), 'utf8').match(/^---\n([\s\S]*?)\n---/)[1];
  assert.match(fm, /^type: task$/m);
  assert.match(fm, /^created: \d{4}-\d{2}-\d{2}$/m);
  assert.match(fm, /^updated: \d{4}-\d{2}-\d{2}$/m);
});

test('session 紀錄裡的 #### 日期小標題不會被當成新的 session', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  t.createTask(p.dir, '電路檢查');
  t.appendSession(p.dir, '電路檢查', A);
  fs.appendFileSync(p.file('電路檢查'), '#### 2026-12-19\n- 結論：A\n#### 2026-12-20\n- 決定：B\n');
  const [s] = p.task('電路檢查').sessions;
  assert.equal(p.task('電路檢查').sessions.length, 1);
  assert.equal(s.notes, '#### 2026-12-19\n- 結論：A\n#### 2026-12-20\n- 決定：B');
});

test('建立 Task 時目標可留空', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  t.createTask(p.dir, '文件撰寫');
  assert.equal(p.task('文件撰寫').goal, '');
});

test('名稱檢查：空白、非法字元、保留名稱、重複各有自己的錯誤訊息', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  t.createTask(p.dir, '電路檢查');
  assert.throws(() => t.createTask(p.dir, '  '), /不可空白/);
  assert.throws(() => t.createTask(p.dir, 'a/b'), /不能含有/);
  assert.throws(() => t.createTask(p.dir, 'a:b'), /不能含有/);
  assert.throws(() => t.createTask(p.dir, '_index'), /保留的名稱/);
  assert.throws(() => t.createTask(p.dir, '電路檢查'), /已經存在/);
});

test('Edit Goal 只改寫目標段，不動 session 紀錄', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  t.createTask(p.dir, '文件撰寫');
  t.appendSession(p.dir, '文件撰寫', A);
  t.setGoal(p.dir, '文件撰寫', '寫設計說明');
  const task = p.task('文件撰寫');
  assert.equal(task.goal, '寫設計說明');
  assert.equal(task.sessions.length, 1);
  assert.equal(task.sessions[0].id, A);
});

test('舊格式（沒有目標段）的 Task 補上目標時，插在「現況與結論」前面', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  fs.mkdirSync(path.join(p.dir, 'tasks'));
  fs.writeFileSync(p.file('舊Task'),
    '---\nstatus: Active\nsummary: 舊的\nupdated: 2026-12-01\n---\n# 舊Task\n\n## 現況與結論\n- 結論 A\n\n## 紀錄\n');
  t.setGoal(p.dir, '舊Task', '補上的目標');
  const task = p.task('舊Task');
  assert.equal(task.goal, '補上的目標');
  assert.equal(task.current, '- 結論 A');
  const text = fs.readFileSync(p.file('舊Task'), 'utf8');
  assert.ok(text.indexOf('## 目標') < text.indexOf('## 現況與結論'));
});

test('讀出每個 session 的標題與紀錄，新的在前（模擬 Claude 寫入）', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  t.createTask(p.dir, '電路檢查');
  t.appendSession(p.dir, '電路檢查', A);
  t.appendSession(p.dir, '電路檢查', B);
  let text = fs.readFileSync(p.file('電路檢查'), 'utf8');
  text = text.replace(`· session ${A}\n`, `· session ${A} · 電源樹檢查\n- 3V3 軌 LDO 餘裕足夠\n`);
  text = text.replace(`· session ${B}\n`, `· session ${B} · 濾波器截止頻率確認\n- fc ≈ 1.6 kHz\n`);
  text = text.replace('## 現況與結論\n', '## 現況與結論\n\n電源樹已檢查完成。\n');
  fs.writeFileSync(p.file('電路檢查'), text);

  const task = p.task('電路檢查');
  assert.deepEqual(task.sessions.map((s) => [s.id, s.title, s.notes]), [
    [B, '濾波器截止頻率確認', '- fc ≈ 1.6 kHz'],
    [A, '電源樹檢查', '- 3V3 軌 LDO 餘裕足夠'],
  ]);
  assert.equal(task.current, '電源樹已檢查完成。');
});

test('改狀態：frontmatter 與 _index.md 都更新；不接受不明狀態', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  t.createTask(p.dir, '文件撰寫');
  t.setStatus(p.dir, '文件撰寫', 'Done');
  assert.equal(p.task('文件撰寫').status, 'Done');
  assert.match(p.index(), /文件撰寫.*\| Done \|/);
  assert.throws(() => t.setStatus(p.dir, '文件撰寫', 'Finished'), /不明的狀態/);
});

test('Delete：刪除進度檔與附件資料夾，_index.md 移除該列', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  t.createTask(p.dir, '留著');
  t.createTask(p.dir, '要刪');
  fs.mkdirSync(path.join(p.dir, 'tasks', '要刪'));
  fs.writeFileSync(path.join(p.dir, 'tasks', '要刪', 'note.txt'), 'x');
  t.deleteTask(p.dir, '要刪');
  assert.ok(!fs.existsSync(p.file('要刪')));
  assert.ok(!fs.existsSync(path.join(p.dir, 'tasks', '要刪')));
  assert.ok(!p.index().includes('要刪'));
  assert.deepEqual(t.readTasks(p.dir).map((x) => x.name), ['留著']);
});

test('_index.md 不進 git：建立 tasks/.gitignore 排除它；沒有 tasks/ 時不建立任何東西', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  t.writeIndex(p.dir);
  assert.ok(!fs.existsSync(path.join(p.dir, 'tasks')));
  t.createTask(p.dir, 'A');
  const ignore = fs.readFileSync(path.join(p.dir, 'tasks', '.gitignore'), 'utf8');
  assert.match(ignore, /^_index\.md$/m);
});

test('監看 tasks/：進度檔變動後重新產生 _index.md，連續寫入只通知一次', async (ctx) => {
  const p = tmpProject();
  ctx.after(() => {
    t.unwatchTasks(p.dir);
    p.cleanup();
  });
  t.createTask(p.dir, '電路檢查');
  let calls = 0;
  t.watchTasks(p.dir, () => calls++);
  const text = fs.readFileSync(p.file('電路檢查'), 'utf8');
  fs.writeFileSync(p.file('電路檢查'), text.replace('summary: ', 'summary: 第一次'));
  fs.writeFileSync(p.file('電路檢查'), text.replace('summary: ', 'summary: 第二次'));
  await new Promise((r) => setTimeout(r, 800));
  assert.equal(calls, 1);
  assert.match(p.index(), /第二次/);
});

test('系統提示：目標由使用者決定、session 標題規則', () => {
  const prompt = t.taskPrompt('電路檢查', A);
  assert.ok(prompt.includes('tasks/電路檢查.md'));
  assert.ok(prompt.includes('「## 目標」由使用者決定'));
  assert.ok(prompt.includes(`session ${A} · <一句話說明這個 session 做了什麼>`));
});

test('Commit & Push／End Session 指令：帶入 Task 與 session，禁止 force push', () => {
  const commit = t.commitPrompt('電路檢查', A);
  assert.match(commit, /^【Keel：Commit & Push】/);
  assert.ok(commit.includes(`tasks/電路檢查.md`) && commit.includes(A));
  assert.ok(commit.includes('不要 force push'));
  assert.ok(t.commitPrompt(undefined, A).includes('跳過進度檔'));

  const end = t.endPrompt('電路檢查', A);
  assert.match(end, /^【Keel：End Session】/);
  assert.ok(end.includes('下次接手時的下一步'));
  const unassigned = t.endPrompt(undefined, B);
  assert.ok(unassigned.includes('尚未歸類') && unassigned.includes('先等我確認'));
  assert.ok(unassigned.includes(`session ${B} · <一句話標題>`));
});
