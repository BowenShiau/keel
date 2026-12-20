// New Todo 小視窗：讀一次待辦資料（專案清單、類型、統一 Todo 專案）後顯示表單；表單在 shared.js
// Create → 主程序關掉視窗並通知主視窗展開新待辦；Cancel → 丟掉內容並關掉；Esc → 收起來（內容保留）
const presetDir = new URLSearchParams(location.search).get('project') || '';

(async () => {
  const data = await keel.listTodos();
  const body = document.getElementById('todo-window-body');
  const notice = data.todoProject ? null : el('div', { className: 'lf-notice', textContent:
    '還沒設定統一 Todo 專案：只能選 Project Panel 裡的專案。要放不屬於專案的待辦，先到主視窗的 Settings 按 Use Default 或 Choose Folder。' });
  body.replaceChildren(...[notice, buildTodoForm({
    data,
    mode: 'new',
    presetDir,
    onSaved: (r, dir) => keel.todoWindowDone({ created: `${dir}|${r.name}`, tagging: !!r.tagging }),
    onCancel: () => keel.todoWindowDone(null),
    onEscape: () => keel.todoWindowHide(),
  })].filter(Boolean));
})();
