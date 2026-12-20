// Keel Remote 手機網頁：輸入 PIN → 顯示 session 的 terminal，用輸入框與快捷按鈕操作
// 連線協定見 src/remote.js：手機送 pin、input；Keel 送 auth、snapshot、data、resize、end
const $ = (id) => document.getElementById(id);

const END_MESSAGES = {
  stop: 'Keel 已停止遠端操作。',
  expired: '連結已超過時限，請在 Keel 重新開啟 Remote。',
  'session-ended': '這個 session 已經結束。',
  quit: 'Keel 已關閉。',
  tunnel: '對外連線中斷，請在 Keel 重新開啟 Remote。',
  locked: 'PIN 錯誤次數過多，連結已鎖住。請在 Keel 重新開啟 Remote。',
  busy: '已有其他裝置在操作這個 session。',
};

const term = new Terminal({
  fontFamily: '"Cascadia Mono", Menlo, Consolas, monospace',
  fontSize: 10,
  scrollback: 5000,
  disableStdin: true, // 只用下方的輸入框與按鈕送字，點 terminal 不會跳出鍵盤
  theme: { background: '#1e1e1e' },
});
term.open($('term'));

let ws = null;
let pin = '';
let zoom = 1;
let ended = false;

function show(view) {
  for (const v of ['pin-view', 'term-view', 'end-view']) $(v).classList.toggle('hidden', v !== view);
}

function connect() {
  ended = false;
  ws = new WebSocket(new URL('ws', location.href).href.replace(/^http/, 'ws'));
  ws.onopen = () => ws.send(JSON.stringify({ type: 'pin', pin }));
  ws.onmessage = (e) => receive(JSON.parse(e.data));
  ws.onclose = () => {
    if (ended) return;
    // 沒收到 end 就斷了（網路、手機睡眠）：可以用同一個 PIN 再連
    showEnd('連線中斷。', true);
  };
}

function receive(msg) {
  switch (msg.type) {
    case 'auth':
      if (msg.ok) {
        show('term-view');
        $('pin-error').textContent = '';
      } else {
        pin = '';
        show('pin-view');
        $('pin-error').textContent = `PIN 不正確，還可以試 ${msg.left} 次。`;
        $('pin').value = '';
        $('pin').focus();
      }
      break;
    case 'snapshot':
      term.reset();
      term.resize(msg.cols, msg.rows);
      term.write(msg.data);
      fitFont();
      break;
    case 'data':
      term.write(msg.data);
      break;
    case 'resize':
      term.resize(msg.cols, msg.rows);
      fitFont();
      break;
    case 'end':
      ended = true;
      showEnd(END_MESSAGES[msg.reason] || '連線已結束。', false);
      break;
  }
}

function showEnd(text, canReconnect) {
  $('end-message').textContent = text;
  $('reconnect').classList.toggle('hidden', !canReconnect || !pin);
  show('end-view');
}

function send(data) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'input', data }));
}

// ---------------- 字型大小：照電腦的欄數，縮到剛好塞滿手機寬度；A−／A+ 再調整 ----------------
function charWidth(fontSize) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `${fontSize}px ${term.options.fontFamily}`;
  return ctx.measureText('W').width;
}

function fitFont() {
  const avail = $('term-scroll').clientWidth - 8;
  if (avail <= 0) return;
  const base = (100 * avail) / (term.cols * charWidth(100));
  term.options.fontSize = Math.max(5, Math.min(20, Math.floor(base * zoom * 10) / 10));
  term.scrollToBottom();
}

$('zoom-in').addEventListener('click', () => { zoom = Math.min(zoom * 1.25, 4); fitFont(); });
$('zoom-out').addEventListener('click', () => { zoom = Math.max(zoom / 1.25, 1); fitFont(); });
window.addEventListener('resize', fitFont);

// ---------------- 輸入 ----------------
$('pin-form').addEventListener('submit', (e) => {
  e.preventDefault();
  pin = $('pin').value.trim();
  if (!pin) return;
  $('pin-error').textContent = '';
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'pin', pin }));
  else connect();
});

$('reconnect').addEventListener('click', () => {
  show('pin-view');
  connect();
});

// 方向鍵要照 terminal 目前的模式送（Claude Code 可能開 application cursor mode）
const KEYS = {
  enter: () => '\r',
  esc: () => '\x1b',
  up: () => (term.modes.applicationCursorKeysMode ? '\x1bOA' : '\x1b[A'),
  down: () => (term.modes.applicationCursorKeysMode ? '\x1bOB' : '\x1b[B'),
  1: () => '1',
  2: () => '2',
  3: () => '3',
};
for (const b of document.querySelectorAll('[data-key]')) {
  b.addEventListener('click', () => send(KEYS[b.dataset.key]()));
}

// 跟 Keel 的 Composer 一樣：bracketed paste 開著就整段包起來（換行不會被當成送出），最後補一個 Enter
$('send-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('text').value;
  if (!text.trim()) return;
  if (term.modes.bracketedPasteMode) send('\x1b[200~' + text.replace(/\n/g, '\r') + '\x1b[201~');
  else send(text);
  setTimeout(() => send('\r'), 80);
  $('text').value = '';
  growText();
});

// 輸入框隨內容長高（上限見 CSS 的 max-height）
function growText() {
  const t = $('text');
  t.style.height = 'auto';
  t.style.height = `${t.scrollHeight}px`;
}
$('text').addEventListener('input', growText);

$('pin').focus();
