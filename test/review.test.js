// src/review.js：Review 頁面的分組與 Markdown。資料直接用物件，不讀檔
const { test } = require('node:test');
const assert = require('node:assert/strict');
const r = require('../src/review');

const A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

test('從今天往回每 7 天一組，最舊的一組截在第 30 天', () => {
  const weeks = r.weekRanges('2026-12-21');
  assert.deepEqual(weeks[0], { from: '2026-12-15', to: '2026-12-21' });
  assert.deepEqual(weeks[1], { from: '2026-12-08', to: '2026-12-14' });
  assert.equal(weeks.length, 5);
  assert.deepEqual(weeks[4], { from: '2026-11-22', to: '2026-11-23' });
});

test('session 紀錄依日期小標題拆開，第一個小標題前的內容算開始那天', () => {
  assert.deepEqual(r.splitDays('- 舊格式\n#### 2026-12-20\n- 結論：A\n#### 2026-12-21\n\n#### 2026-12-20\n- 結論：B', '2026-12-18'), [
    { date: '2026-12-18', text: '- 舊格式' },
    { date: '2026-12-20', text: '- 結論：A\n- 結論：B' },
  ]);
});

function project() {
  return {
    path: 'X:\\proj', name: 'proj',
    tasks: [
      { name: '電路檢查', unassigned: false, sessions: [
        { id: A, when: '2026-12-12 09:00', title: '跨週的 session', notes: '#### 2026-12-12\n- 結論：上週\n#### 2026-12-16\n- 結論：這週' },
        { id: B, when: '2026-12-20 09:00', title: '', notes: '' },
      ] },
      { name: '未歸類', unassigned: true, sessions: [
        { id: B, when: '2026-12-19 10:00', title: '臨時查資料', notes: '#### 2026-12-19\n- 做了什麼：查規格' },
      ] },
    ],
    todos: [
      { name: '2026-12-01-寄樣品', title: '寄樣品', status: 'done', task: '', created: '2026-12-01', closed: '2026-12-21',
        log: [{ date: '2026-12-17', text: `Keel 開 session ${A}` }, { date: '2026-12-17', text: '已聯絡物流' }] },
      { name: '2026-10-01-很舊', title: '很舊', status: 'open', task: '', created: '2026-10-01', closed: '', log: [] },
    ],
  };
}

test('每組列出 session 與待辦：新的在上、標來源，跨週的 session 兩週都出現', () => {
  const { weeks } = r.buildReview([project()], '2026-12-21');
  const [now, prev] = weeks;
  assert.deepEqual(now.items.map((i) => [i.kind, i.title]), [['todo', '寄樣品'], ['unassigned', '臨時查資料'], ['task', '跨週的 session']]);
  const todo = now.items[0];
  assert.deepEqual(todo.sessions, [A]);
  assert.deepEqual(todo.days.map((d) => d.text), ['- 開 session\n- 已聯絡物流', '- 完成']);
  assert.equal(now.items[2].first, '2026-12-16');
  assert.deepEqual(prev.items.map((i) => i.title), ['跨週的 session']);
  assert.equal(prev.items[0].days[0].text, '- 結論：上週');
  // 沒有紀錄的 session、範圍外的待辦不列
  assert.ok(!weeks.flatMap((w) => w.items).some((i) => i.title === '很舊' || i.sessionId === B && i.kind === 'task'));
});

test('Markdown：每組一個標題，項目標來源與專案，紀錄縮排在底下', () => {
  const review = r.buildReview([project()], '2026-12-21');
  const md = review.weeks[0].markdown;
  assert.match(md, /^## 2026-12-15 ～ 2026-12-21\n/);
  assert.ok(md.includes('- [Todo] **proj**：寄樣品（done，12-17 → 12-21）\n  - 12-17：開 session\n  - 12-17：已聯絡物流\n  - 12-21：完成'));
  assert.ok(md.includes('- [未歸類] **proj**：臨時查資料（12-19）\n  - 做了什麼：查規格'));
  assert.ok(md.includes('- [Task] **proj** / 電路檢查：跨週的 session（12-16）\n  - 結論：這週'));
  assert.ok(review.markdown.includes('## 2026-12-08 ～ 2026-12-14'));
  assert.match(review.weeks[3].markdown, /（沒有紀錄）/);
});
