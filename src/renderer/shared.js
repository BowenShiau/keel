// 主視窗（renderer.js）與 New Todo 小視窗（todo-window.js）共用：DOM 小工具、待辦的顯示文字、New Todo／Edit 表單

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}

function button(text, onClick, props = {}) {
  const b = el('button', { textContent: text, ...props });
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick(e);
  });
  return b;
}

const TODO_EFFORT = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const DUE_KIND = { date: 'Date', report: 'Report when done', none: 'No due date' };
const sameDir = (a, b) => a.replace(/[\\/]+$/, '').toLowerCase() === b.replace(/[\\/]+$/, '').toLowerCase();
const whereText = (t) => `${t.inTodoProject ? 'Todo' : t.projectName}${t.task ? ` / ${t.task}` : ''}`;

// New Todo／Edit 表單。專案建立後不能改（要搬檔案，之後再做）
// data：keel.listTodos() 的結果；mode：'new' | 'edit'；todo：Edit 的待辦；presetDir：New Todo 預設的專案路徑
// onSaved(r, projectDir)：存檔成功；onCancel：按 Cancel；onEscape：按 Esc（沒給就等同 Cancel）
function buildTodoForm({ data: d, mode, todo, presetDir, onSaved, onCancel, onEscape }) {
  const editing = mode === 'edit';
  const t = editing ? todo : {};
  const input = (value, placeholder) => el('input', { className: 'task-input', value: value || '', placeholder: placeholder || '' });
  const select = (options, value) => el('select', { className: 'task-input' },
    ...options.map(([v, label]) => el('option', { value: v, textContent: label, selected: v === value })));

  const title = input(t.title, '要做什麼，例如：聯絡板廠確認交期');
  // 專案：統一 Todo 專案（不屬於專案）＋ Project Panel 的專案
  const projectOptions = [
    ...(d.todoProject ? [[d.todoProject, '（不屬於專案）統一 Todo 專案']] : []),
    ...d.projects.filter((p) => !p.isTodoProject).map((p) => [p.path, p.name]),
  ];
  const preset = presetDir && projectOptions.find(([v]) => sameDir(v, presetDir))?.[0];
  const project = select(projectOptions, editing ? t.projectDir : (preset || d.todoProject || projectOptions[0]?.[0]));
  if (editing) {
    if (!projectOptions.some(([v]) => v === t.projectDir)) project.append(el('option', { value: t.projectDir, textContent: whereText(t), selected: true }));
    project.disabled = true;
    project.title = '建立後不能改專案';
  }
  const task = el('select', { className: 'task-input' });
  const fillTasks = () => {
    const p = d.projects.find((x) => x.path === project.value);
    const names = p ? p.tasks : [];
    task.replaceChildren(el('option', { value: '', textContent: '（不指定 Task）' }),
      ...[...new Set([...names, ...(t.task ? [t.task] : [])])].map((n) => el('option', { value: n, textContent: n, selected: n === t.task })));
  };
  fillTasks();
  project.addEventListener('change', fillTasks);

  const category = select([['', '（不指定）'], ...[...new Set([...d.categories, ...(t.category ? [t.category] : [])])].map((c) => [c, c])], t.category || '');
  const effort = select(Object.entries(TODO_EFFORT), t.effort || 'normal');
  const isDate = /^\d{4}-\d{2}-\d{2}$/.test(t.due || '');
  const dueKind = select(Object.entries(DUE_KIND), isDate ? 'date' : t.due || (editing ? 'none' : 'date'));
  const dueDate = el('input', { type: 'date', className: 'task-input todo-date', value: isDate ? t.due : '' });
  const syncDue = () => { dueDate.classList.toggle('hidden', dueKind.value !== 'date'); };
  dueKind.addEventListener('change', syncDue);
  syncDue();
  const assignee = input(t.assignee, '誰交辦的（選填）');
  const tags = input((t.tags || []).join(', '), editing ? '用逗號分隔，例如：PCB, 板廠' : '留空，存檔後由 Claude 自動產生；或用逗號分隔，例如：PCB, 板廠');
  const links = el('textarea', { className: 'task-input goal-input', rows: 2, value: (t.links || []).join('\n'),
    placeholder: '外部資料夾、檔案或網址，一行一個（選填）' });
  const description = el('textarea', { className: 'task-input goal-input', rows: 3, value: t.description || '', placeholder: '細節（選填）' });

  // 一句話建立（只在 New Todo）：Claude 填標題、交辦人、期限、份量、類型、標籤；原句放說明；專案不動
  let quick = null;
  if (!editing) {
    const sentence = el('input', { className: 'task-input', placeholder: '一句話描述，例如：王經理說下週三前要跟板廠確認 A 板交期，有點麻煩' });
    const status = el('span', { className: 'muted todo-quick-status' });
    const fill = async () => {
      if (!sentence.value.trim()) return sentence.focus();
      fillBtn.disabled = true;
      status.textContent = 'Claude 整理中…';
      const r = await keel.parseTodo(sentence.value);
      fillBtn.disabled = false;
      if (!r.ok) { status.textContent = ''; return alert(r.error); }
      const f = r.fields;
      title.value = f.title;
      assignee.value = f.assignee;
      effort.value = f.effort;
      if (f.category) {
        if (![...category.options].some((o) => o.value === f.category)) category.append(el('option', { value: f.category, textContent: f.category }));
        category.value = f.category;
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(f.due)) { dueKind.value = 'date'; dueDate.value = f.due; }
      else dueKind.value = f.due || 'none';
      syncDue();
      tags.value = f.tags.join(', ');
      if (!description.value.trim()) description.value = sentence.value.trim();
      status.textContent = '已填入，請確認後按 Create';
      title.focus();
    };
    const fillBtn = button('Fill with Claude', fill, { title: '用 Claude 把這句話拆成欄位（claude -p，Haiku，算進訂閱額度）' });
    sentence.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); fill(); }
    });
    quick = [el('label', { textContent: '一句話' }), el('div', { className: 'todo-form-row' }, sentence, fillBtn, status)];
    setTimeout(() => sentence.focus());
  }

  const save = async () => {
    let due = dueKind.value === 'date' ? dueDate.value : dueKind.value;
    if (due === 'none') due = '';
    if (dueKind.value === 'date' && !dueDate.value) return alert('請選擇期限日期，或把期限改成其他種類。');
    if (!editing && !project.value) return alert('請先在 Settings 設定統一 Todo 專案，或加入一個專案。');
    const fields = {
      title: title.value, task: task.value, category: category.value, effort: effort.value, due,
      assignee: assignee.value, tags: tags.value.split(/[,，]/), links: links.value.split(/\r?\n/), description: description.value,
    };
    const r = editing ? await keel.updateTodo(t.projectDir, t.name, fields) : await keel.createTodo(project.value, fields);
    if (!r.ok) return alert(r.error);
    onSaved(r, editing ? t.projectDir : project.value);
  };
  for (const i of [title, assignee, tags]) {
    i.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); save(); }
    });
  }
  if (editing) setTimeout(() => title.focus()); // New Todo 先聚焦「一句話」
  const form = el('div', { className: 'task-form todo-form' },
    ...(quick || []),
    el('label', { textContent: '標題' }), title,
    el('label', { textContent: '專案' }), el('div', { className: 'todo-form-row' }, project, task),
    el('label', { textContent: '類型' }), el('div', { className: 'todo-form-row' }, category,
      el('span', { className: 'muted', textContent: '份量' }), effort),
    el('label', { textContent: '期限' }), el('div', { className: 'todo-form-row' }, dueKind, dueDate),
    el('label', { textContent: '交辦人' }), assignee,
    el('label', { textContent: '標籤' }), tags,
    el('label', { textContent: '連結' }), links,
    el('label', { textContent: '說明' }), description,
    el('div', { className: 'task-form-actions' },
      el('span', { className: 'muted', textContent: onEscape ? 'Ctrl+Enter 儲存、Esc 先收起來（內容保留）' : 'Ctrl+Enter 儲存、Esc 取消' }),
      el('span', { className: 'spacer' }),
      button('Cancel', onCancel),
      button(editing ? 'Save' : 'Create', save, { className: 'primary' })));
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); save(); }
    if (e.key === 'Escape') (onEscape || onCancel)();
  });
  return form;
}
