// Keel Remote 手機網頁：輸入 PIN → 顯示 session 的 terminal，用輸入框與快捷按鈕操作
// 連線協定見 src/remote.js：手機送 pin、resume、input、size；Keel 送 auth、snapshot、data、resize、end
// 連上後 terminal 用手機的寬度（size），Keel 畫面暫時變窄，離開後恢復
const $ = (id) => document.getElementById(id);

const END_MESSAGES = {
  stop: 'Keel 已停止遠端操作。',
  expired: '連結已超過時限，請在 Keel 重新開啟 Remote。',
  'session-ended': '這個 session 已經結束。',
  quit: 'Keel 已關閉。',
  tunnel: '對外連線中斷，請在 Keel 重新開啟 Remote。',
  locked: 'PIN 錯誤次數過多，連結已鎖住。請在 Keel 重新開啟 Remote。',
  busy: '已有其他裝置在操作這個 session。',
  replaced: '這個連線已在其他分頁或重新整理後接手。',
};

const BASE_FONT = 13;

const term = new Terminal({
  fontFamily: '"Cascadia Mono", Menlo, Consolas, monospace',
  fontSize: BASE_FONT,
  scrollback: 5000,
  disableStdin: true, // 只用下方的輸入框與按鈕送字，點 terminal 不會跳出鍵盤
  theme: { background: '#1e1e1e' },
});
const fit = new FitAddon.FitAddon();
term.loadAddon(fit);
term.open($('term'));

let ws = null;
let pin = '';
let zoom = 1;
let ended = false;

// 通過 PIN 後拿到的 key 存在這個分頁（sessionStorage），重新整理後憑它接回，不用再輸入 PIN
const RESUME = `keel-remote:${location.pathname}`;
const storage = {
  get: () => { try { return sessionStorage.getItem(RESUME); } catch { return null; } },
  set: (v) => { try { if (v) sessionStorage.setItem(RESUME, v); else sessionStorage.removeItem(RESUME); } catch { /* 無痕模式等 */ } },
};

function show(view) {
  for (const v of ['pin-view', 'term-view', 'end-view']) $(v).classList.toggle('hidden', v !== view);
}

function connect() {
  clearTimeout(retryTimer);
  if (ws && ws.readyState <= WebSocket.OPEN) return; // 連線中或已連上
  ended = false;
  const socket = new WebSocket(new URL('ws', location.href).href.replace(/^http/, 'ws'));
  ws = socket;
  const key = storage.get();
  socket.onopen = () => socket.send(JSON.stringify(key ? { type: 'resume', key } : { type: 'pin', pin }));
  socket.onmessage = (e) => receive(JSON.parse(e.data));
  socket.onclose = () => {
    if (ws !== socket || ended) return;
    // 沒收到 end 就斷了（切到別的分頁、手機睡眠、網路不穩）：有 key 就自動接回，不用 PIN
    if (storage.get()) scheduleRetry();
    else showEnd('連線中斷。', !!pin);
  };
}

// 自動接回：1、2、5 秒後重試，之後每 10 秒；回到這個分頁時立刻重試
const RETRY_DELAYS = [1000, 2000, 5000, 10000];
let retryTimer;
let retries = 0;
function scheduleRetry() {
  setStatus('reconnecting');
  clearTimeout(retryTimer);
  retryTimer = setTimeout(connect, RETRY_DELAYS[Math.min(retries++, RETRY_DELAYS.length - 1)]);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || ended || !storage.get()) return;
  if (!ws || ws.readyState > WebSocket.OPEN) connect();
});

function setStatus(state) {
  const connected = state === 'connected';
  $('status').textContent = connected ? 'Connected' : 'Reconnecting…';
  document.querySelector('.dot').classList.toggle('off', !connected);
}

function receive(msg) {
  switch (msg.type) {
    case 'auth':
      if (msg.ok) {
        storage.set(msg.resume);
        retries = 0;
        setStatus('connected');
        show('term-view');
        $('pin-error').textContent = '';
        requestAnimationFrame(sendSize);
      } else if (msg.resume) {
        // key 失效（Keel 重開了 Remote、別台輸入過 PIN）：改輸入 PIN
        storage.set(null);
        show('pin-view');
        $('pin').focus();
      } else {
        pin = '';
        show('pin-view');
        $('pin-error').textContent = `PIN 不正確，還可以試 ${msg.left} 次。`;
        $('pin').value = '';
        $('pin').focus();
      }
      break;
    case 'snapshot':
      // 快照含捲上去的舊內容，重新整理或接回後也看得到；接著 Keel 改成手機的大小，Claude Code 會重繪
      term.reset();
      term.resize(msg.cols, msg.rows);
      term.write(msg.data);
      break;
    case 'data':
      term.write(msg.data);
      break;
    case 'resize':
      term.resize(msg.cols, msg.rows);
      term.scrollToBottom();
      break;
    case 'end':
      ended = true;
      if (msg.reason !== 'busy') storage.set(null);
      showEnd(END_MESSAGES[msg.reason] || '連線已結束。', false);
      break;
  }
}

function showEnd(text, canReconnect) {
  $('end-message').textContent = text;
  $('reconnect').classList.toggle('hidden', !canReconnect || !(pin || storage.get()));
  show('end-view');
}

function send(data) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'input', data }));
}

// ---------------- 大小：依手機畫面算出欄數與行數，告訴 Keel；A−／A+ 改字的大小（欄數跟著變） ----------------
function sendSize() {
  if ($('term-view').classList.contains('hidden')) return;
  term.options.fontSize = Math.round(BASE_FONT * zoom);
  const dims = fit.proposeDimensions();
  if (!dims || !dims.cols || !dims.rows) return;
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'size', cols: dims.cols, rows: dims.rows }));
}

$('zoom-in').addEventListener('click', () => { zoom = Math.min(zoom * 1.15, 2); sendSize(); });
$('zoom-out').addEventListener('click', () => { zoom = Math.max(zoom / 1.15, 0.6); sendSize(); });

// 版面高度照手機實際看得到的範圍（visualViewport：扣掉網址列、鍵盤），CSS 的 100vh／100dvh 在部分手機瀏覽器會比畫面高
function fitViewport() {
  const vv = window.visualViewport;
  const root = document.documentElement.style;
  root.setProperty('--vh', `${vv ? vv.height : window.innerHeight}px`);
  root.setProperty('--vt', `${vv ? vv.offsetTop : 0}px`);
}
// 轉橫向、鍵盤彈出收起都會改變大小；稍等一下再送，免得連續送好幾次
let sizeTimer;
function onViewportChange() {
  fitViewport();
  clearTimeout(sizeTimer);
  sizeTimer = setTimeout(sendSize, 200);
}
window.addEventListener('resize', onViewportChange);
window.visualViewport?.addEventListener('resize', onViewportChange);
window.visualViewport?.addEventListener('scroll', fitViewport);
fitViewport();

// 在 terminal 上用手指上下拖曳捲動（看較早的輸出）；xterm.js 本身的觸控捲動在手機上不可靠
// Claude Code 用全螢幕模式（alternate screen）＋滑鼠追蹤時，terminal 沒有可捲的內容，捲動由 Claude Code 自己處理：
// 這時改送滑鼠滾輪（SGR 格式，2026-12-20 實測 Claude Code 2.1.302 用 SGR）；一般模式才捲 terminal 本身
function scrollBy(lines, x, y) {
  const fullscreen = term.buffer.active.type === 'alternate' && term.modes.mouseTrackingMode !== 'none';
  if (!fullscreen) return term.scrollLines(-lines);
  const rect = $('term').querySelector('.xterm-screen').getBoundingClientRect();
  const col = Math.max(1, Math.min(term.cols, Math.floor(((x - rect.left) / rect.width) * term.cols) + 1));
  const row = Math.max(1, Math.min(term.rows, Math.floor(((y - rect.top) / rect.height) * term.rows) + 1));
  const button = lines > 0 ? 64 : 65; // 64＝滾輪往上（看較早的內容），65＝往下
  for (let i = 0; i < Math.abs(lines); i++) send(`[<${button};${col};${row}M`);
}

let touchY = null;
let touchRest = 0;
$('term-scroll').addEventListener('touchstart', (e) => {
  if (e.touches.length !== 1) return;
  touchY = e.touches[0].clientY;
  touchRest = 0;
}, { passive: true, capture: true });
$('term-scroll').addEventListener('touchmove', (e) => {
  if (touchY === null || e.touches.length !== 1) return;
  e.preventDefault();
  e.stopPropagation();
  const y = e.touches[0].clientY;
  const lineHeight = $('term').querySelector('.xterm-screen')?.clientHeight / term.rows || 16;
  touchRest += y - touchY;
  touchY = y;
  const lines = Math.trunc(touchRest / lineHeight);
  if (lines) {
    scrollBy(lines, e.touches[0].clientX, y); // 手指往下拉＝看上面較早的內容
    touchRest -= lines * lineHeight;
  }
}, { passive: false, capture: true });
$('term-scroll').addEventListener('touchend', () => { touchY = null; }, { capture: true });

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
  show(storage.get() ? 'term-view' : 'pin-view');
  retries = 0;
  connect();
});

// 重新整理後：有 key 就直接接回
if (storage.get()) connect();

// 方向鍵要照 terminal 目前的模式送（Claude Code 可能開 application cursor mode）
const KEYS = {
  enter: () => '\r',
  esc: () => '\x1b',
  tab: () => '\t', // 接受 Claude Code 輸入列的建議
  del: () => '\x7f', // Backspace：刪掉 Claude Code 輸入列游標前的一個字
  up: () => (term.modes.applicationCursorKeysMode ? '\x1bOA' : '\x1b[A'),
  down: () => (term.modes.applicationCursorKeysMode ? '\x1bOB' : '\x1b[B'),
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
