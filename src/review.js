// Review 頁面：近一個月所有專案的 session 紀錄與待辦，從今天往回每 7 天一組（新的在上），可複製成 Markdown
// 純讀檔整理，不呼叫 Claude；資料來源是 tasks.readTasks 與 todos.readTodos 的結果
const { SESSION_LOG, logSessions } = require('./todos');

const DAYS = 30; // 近一個月
const SPAN = 7; // 每組幾天
const DAY_HEADING = /^#### (\d{4}-\d{2}-\d{2})/;

const dateStr = (d) => d.toLocaleDateString('sv-SE'); // YYYY-MM-DD
function addDays(date, n) {
  const d = new Date(`${date}T00:00`);
  d.setDate(d.getDate() + n);
  return dateStr(d);
}

// 從 today 往回每 SPAN 天一組，最舊的一組截在第 days 天
function weekRanges(today, days = DAYS) {
  const first = addDays(today, -(days - 1));
  const out = [];
  for (let to = today; to >= first; to = addDays(to, -SPAN)) {
    const from = addDays(to, -(SPAN - 1));
    out.push({ from: from < first ? first : from, to });
  }
  return out;
}

// session 紀錄依「#### 日期」拆成每天一段；第一個日期小標題之前的內容算開始那天。同一天出現多次就合併
function splitDays(notes, start) {
  const days = new Map();
  let date = start;
  for (const line of notes.split(/\r?\n/)) {
    const m = line.match(DAY_HEADING);
    if (m) { date = m[1]; continue; }
    if (!days.has(date)) days.set(date, []);
    days.get(date).push(line);
  }
  return [...days].map(([d, lines]) => ({ date: d, text: lines.join('\n').trim() })).filter((d) => d.text);
}

const inRange = (date, r) => date >= r.from && date <= r.to;
const short = (date) => date.slice(5); // MM-DD
const range = (item) => (item.first === item.last ? short(item.first) : `${short(item.first)} → ${short(item.last)}`);

// 一個 Task 的 session 落在這組的部分；沒有任何紀錄的 session 不列
function sessionItem(project, task, s, r) {
  const start = s.when.slice(0, 10);
  const days = splitDays(s.notes, start).filter((d) => inRange(d.date, r)).sort((a, b) => a.date.localeCompare(b.date));
  if (!days.length) return null;
  return {
    kind: task.unassigned ? 'unassigned' : 'task',
    projectDir: project.path, projectName: project.name, task: task.name,
    sessionId: s.id, when: s.when, title: s.title,
    first: days[0].date, last: days[days.length - 1].date, days,
  };
}

// 一筆待辦落在這組的處理紀錄（含建立、結束）；Keel 記的 session UUID 那行顯示成「開 session」
function todoItem(project, t, r) {
  const entries = t.log.map((l) => ({ date: l.date, text: SESSION_LOG.test(l.text) ? '開 session' : l.text }));
  if (t.created) entries.unshift({ date: t.created, text: '建立' });
  if (t.closed) entries.push({ date: t.closed, text: t.status === 'cancelled' ? '取消' : '完成' });
  const hits = entries.filter((e) => inRange(e.date, r));
  if (!hits.length) return null;
  const byDay = new Map();
  for (const e of hits) byDay.set(e.date, [...(byDay.get(e.date) || []), `- ${e.text}`]);
  const days = [...byDay].sort((a, b) => a[0].localeCompare(b[0])).map(([date, lines]) => ({ date, text: lines.join('\n') }));
  return {
    kind: 'todo',
    projectDir: project.path, projectName: project.name, task: t.task,
    name: t.name, title: t.title, status: t.status, sessions: logSessions(t),
    first: days[0].date, last: days[days.length - 1].date, days,
  };
}

const LABEL = { task: 'Task', unassigned: '未歸類', todo: 'Todo' };

// 每項一個項目符號，紀錄縮排在底下；紀錄本身不是清單的行補上「- 」
function itemMarkdown(item) {
  const head = item.kind === 'todo'
    ? `- [Todo] **${item.projectName}**${item.task ? ` / ${item.task}` : ''}：${item.title}（${item.status}，${range(item)}）`
    : `- [${LABEL[item.kind]}] **${item.projectName}**${item.kind === 'task' ? ` / ${item.task}` : ''}：${item.title || '（沒有標題）'}（${range(item)}）`;
  const lines = item.days.flatMap((d) => {
    const body = d.text.split(/\r?\n/).filter((l) => l.trim());
    // 待辦的紀錄每行都標日期；session 的紀錄跨天時在每天前加日期
    if (item.kind === 'todo') return body.map((l) => `  - ${short(d.date)}：${l.replace(/^- /, '')}`);
    const indent = item.days.length > 1 ? '    ' : '  ';
    return [
      ...(item.days.length > 1 ? [`  - ${short(d.date)}`] : []),
      ...body.map((l) => `${indent}${/^\s|^- /.test(l) ? l : `- ${l}`}`),
    ];
  });
  return [head, ...lines].join('\n');
}

function weekMarkdown(week) {
  return [`## ${week.from} ～ ${week.to}`, '', ...(week.items.length ? week.items.map(itemMarkdown) : ['（沒有紀錄）'])].join('\n');
}

// projects：[{ path, name, tasks, todos }]
function buildReview(projects, today = dateStr(new Date()), days = DAYS) {
  const weeks = weekRanges(today, days).map((r) => {
    const items = [];
    for (const p of projects) {
      for (const task of p.tasks) for (const s of task.sessions) items.push(sessionItem(p, task, s, r));
      for (const t of p.todos) items.push(todoItem(p, t, r));
    }
    const list = items.filter(Boolean).sort((a, b) =>
      b.last.localeCompare(a.last) || b.first.localeCompare(a.first) || a.projectName.localeCompare(b.projectName));
    const week = { ...r, items: list };
    return { ...week, markdown: weekMarkdown(week) };
  });
  return {
    today,
    from: weeks.length ? weeks[weeks.length - 1].from : today,
    weeks,
    markdown: weeks.map((w) => w.markdown).join('\n\n'),
  };
}

module.exports = { DAYS, weekRanges, splitDays, buildReview };
