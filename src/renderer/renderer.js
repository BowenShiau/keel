// Keel 畫面：上方 terminal（xterm.js）＋ 下方 Composer
const term = new Terminal({
  fontFamily: '"Cascadia Mono", Consolas, "Microsoft JhengHei UI", monospace',
  fontSize: 14,
  cursorBlink: true,
  scrollback: 10000,
  theme: { background: '#1e1e1e' },
});
const fit = new FitAddon.FitAddon();
term.loadAddon(fit);
term.open(document.getElementById('terminal'));

const $ = (id) => document.getElementById(id);
const input = $('input');
const hint = $('hint');

function refit() {
  try { fit.fit(); } catch { return; }
  keel.resize({ cols: term.cols, rows: term.rows });
}
new ResizeObserver(refit).observe($('terminal'));

// 選取文字時 Ctrl+C 複製，否則照常送給 terminal（中斷）
term.attachCustomKeyEventHandler((e) => {
  if (e.type === 'keydown' && e.ctrlKey && e.key === 'c' && term.hasSelection()) {
    navigator.clipboard.writeText(term.getSelection());
    term.clearSelection();
    return false;
  }
  return true;
});

term.onData((d) => keel.input(d));
keel.onData((d) => term.write(d));
keel.onExit((code) => term.write(`\r\n\x1b[90m[session 已結束，exit code ${code}。按 New Session 重新開始]\x1b[0m\r\n`));

async function showFolder() {
  const f = await keel.getFolder();
  $('folder').textContent = f;
  $('folder').title = f;
}

async function startSession() {
  term.reset();
  refit();
  await keel.startSession({ cols: term.cols, rows: term.rows });
  showFolder();
  input.focus();
}

// Composer → terminal
// claude 有開 bracketed paste 時，整段包起來當成貼上（換行不會被當成送出）；
// 否則把換行轉成 Ctrl+J（Claude Code 的換行鍵）。最後補一個 Enter 送出。
function send() {
  const text = input.value.replace(/\r\n/g, '\n').trimEnd();
  if (!text) return;
  if (term.modes.bracketedPasteMode) {
    keel.input('\x1b[200~' + text.replace(/\n/g, '\r') + '\x1b[201~');
  } else {
    keel.input(text);
  }
  setTimeout(() => keel.input('\r'), 80);
  input.value = '';
  flash('已送出');
  input.focus();
}

function flash(msg) {
  hint.textContent = msg;
  clearTimeout(flash.t);
  flash.t = setTimeout(() => (hint.textContent = 'Ctrl+Enter 送出'), 1500);
}

input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.ctrlKey) {
    e.preventDefault();
    send();
  }
});

// 貼上圖片：存成暫存檔，把路徑插入游標位置
input.addEventListener('paste', async (e) => {
  const item = [...e.clipboardData.items].find((i) => i.type.startsWith('image/'));
  if (!item) return;
  e.preventDefault();
  const blob = item.getAsFile();
  const ext = item.type.split('/')[1] || 'png';
  const file = await keel.saveImage(new Uint8Array(await blob.arrayBuffer()), ext);
  const pos = input.selectionStart;
  const insert = `${file} `;
  input.setRangeText(insert, pos, input.selectionEnd, 'end');
  flash('圖片已插入');
});

// 拖曳檔案進 Composer：本機檔案插入原路徑；沒有路徑的圖片（如從瀏覽器拖來）存成暫存檔
// 擋掉整個視窗的預設 drop，避免 Electron 直接開啟檔案把畫面換掉
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

input.addEventListener('drop', async (e) => {
  const files = [...e.dataTransfer.files];
  if (!files.length) return;
  e.preventDefault();
  const paths = [];
  for (const f of files) {
    let p = keel.pathForFile(f);
    if (!p && f.type.startsWith('image/')) {
      p = await keel.saveImage(new Uint8Array(await f.arrayBuffer()), f.type.split('/')[1] || 'png');
    }
    if (p) paths.push(/\s/.test(p) ? `"${p}"` : p);
  }
  if (!paths.length) return;
  input.setRangeText(`${paths.join(' ')} `, input.selectionStart, input.selectionEnd, 'end');
  input.focus();
  flash(paths.length > 1 ? `已插入 ${paths.length} 個檔案` : '檔案已插入');
});

// 拖曳 terminal 與 Composer 之間的分隔線調整高度
$('splitter').addEventListener('mousedown', (e) => {
  e.preventDefault();
  const composer = $('composer');
  const startY = e.clientY;
  const startH = composer.offsetHeight;
  const move = (ev) => {
    const h = Math.min(window.innerHeight - 200, Math.max(80, startH - (ev.clientY - startY)));
    composer.style.height = `${h}px`;
  };
  const up = () => {
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', up);
  };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
});

$('send').addEventListener('click', send);
$('new-session').addEventListener('click', startSession);
$('open-vscode').addEventListener('click', () => keel.openVSCode());
$('folder').addEventListener('click', () => keel.revealFolder());
$('change-folder').addEventListener('click', async () => {
  if (await keel.pickFolder()) startSession();
});

startSession();
