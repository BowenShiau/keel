// 遠端操作（Remote）：每個 session 一個本機網頁伺服器，經 Cloudflare Quick Tunnel 讓手機用瀏覽器操作。規格見 docs/glossary.md「遠端操作」
// 這裡只管本機伺服器與連線規則（token、PIN、單一裝置、Origin、時限）；cloudflared 與 pty 由呼叫端接上
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { EventEmitter } = require('events');
const { WebSocketServer } = require('ws');

const MAX_PIN_TRIES = 5;
const PIN_LENGTH = 6;
const HEARTBEAT_MS = 30_000; // 手機睡眠、斷網時偵測不到 close，靠 ping 清掉，下一台裝置才能連
const MAX_INPUT = 64 * 1024;

const CONTENT_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

// 網址帶 token，所以不能被快取、不能經 Referer 外流、不能被別的網站嵌入
const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
};

function sameSecret(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function randomPin() {
  return String(crypto.randomInt(0, 10 ** PIN_LENGTH)).padStart(PIN_LENGTH, '0');
}

// 狀態：waiting（等手機）→ connected（已輸入 PIN）⇄ waiting；locked（PIN 錯太多次）、stopped 為終點
// 事件：'state'、'log'（{ time, ip, text }）、'stopped'（reason）、
//      'size'（{ cols, rows }：手機要的 terminal 大小；null：手機離開，恢復電腦的大小）
class RemoteSession extends EventEmitter {
  // write(data)：手機的輸入送進 pty；snapshot()：回傳 { data, cols, rows }，手機連入時補上目前畫面
  // files：網頁檔案 { 'index.html': 絕對路徑, … }；expiresInMs：時限
  constructor({ write, snapshot, files = {}, expiresInMs }) {
    super();
    this.write = write;
    this.snapshot = snapshot;
    this.files = files;
    this.expiresInMs = expiresInMs;
    this.token = crypto.randomBytes(24).toString('base64url');
    this.pin = randomPin();
    this.pinTries = 0;
    this.state = 'waiting';
    this.origins = new Set();
    this.client = null; // 已通過 PIN 的那一台
    this.resumeKey = null; // 通過 PIN 時發給那一台；重新整理後憑它接回，不用再輸入 PIN
    this.clientSize = null;
  }

  async start() {
    this.server = http.createServer((req, res) => this.serve(req, res));
    this.wss = new WebSocketServer({ noServer: true, maxPayload: MAX_INPUT * 2 });
    this.server.on('upgrade', (req, socket, head) => this.upgrade(req, socket, head));
    await new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(0, '127.0.0.1', resolve); // 只綁本機，對外一律經過隧道
    });
    this.port = this.server.address().port;
    this.allowOrigin(`http://127.0.0.1:${this.port}`);
    if (this.expiresInMs) {
      this.expiry = setTimeout(() => this.stop('expired'), this.expiresInMs);
      this.expiry.unref();
    }
    this.heartbeat = setInterval(() => this.ping(), HEARTBEAT_MS);
    this.heartbeat.unref();
    return this.port;
  }

  // 隧道網址取得後呼叫；手機瀏覽器的 Origin 會是隧道網址
  allowOrigin(origin) {
    this.origins.add(origin.replace(/\/$/, ''));
  }

  get localUrl() {
    return `http://127.0.0.1:${this.port}/${this.token}/`;
  }

  // ---------------- HTTP：只回網頁檔案，其他一律 404（不透露 token 對不對） ----------------
  serve(req, res) {
    const file = this.state !== 'stopped' && this.route(req.url);
    if (req.method !== 'GET' || !file) {
      res.writeHead(404, SECURITY_HEADERS).end();
      return;
    }
    fs.readFile(file, (err, body) => {
      if (err) return res.writeHead(404, SECURITY_HEADERS).end();
      res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': CONTENT_TYPES[path.extname(file)] || 'application/octet-stream' });
      res.end(body);
    });
  }

  // /<token>/ → index.html；/<token>/<名稱> → files 裡登記的檔案
  route(url) {
    const rest = this.stripToken(url);
    if (rest === null) return null;
    const name = rest === '' ? 'index.html' : rest;
    return Object.hasOwn(this.files, name) ? this.files[name] : null;
  }

  stripToken(url) {
    const pathname = String(url).split('?')[0];
    const m = pathname.match(/^\/([^/]+)\/(.*)$/);
    if (!m || !sameSecret(m[1], this.token)) return null;
    return m[2];
  }

  // ---------------- WebSocket ----------------
  upgrade(req, socket, head) {
    const origin = req.headers.origin;
    const ok = this.state !== 'stopped' && this.state !== 'locked'
      && this.stripToken(req.url) === 'ws'
      && (!origin || this.origins.has(origin)); // 沒有 Origin 的不是瀏覽器；有就要是隧道網址
    if (!ok) {
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    this.wss.handleUpgrade(req, socket, head, (ws) => this.connect(ws, req));
  }

  connect(ws, req) {
    // 經隧道進來的連線，真實 IP 在 Cloudflare 加的標頭
    const ip = req.headers['cf-connecting-ip'] || req.socket.remoteAddress;
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    this.log(ip, '連入，等待 PIN');
    ws.on('message', (raw) => this.receive(ws, ip, raw));
    ws.on('close', () => {
      if (ws !== this.client) return;
      this.client = null;
      this.log(ip, '中斷連線');
      this.releaseSize();
      if (this.state === 'connected') this.setState('waiting');
    });
  }

  receive(ws, ip, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === 'pin') return this.checkPin(ws, ip, msg.pin);
    if (msg.type === 'resume') return this.checkResume(ws, ip, msg.key);
    if (ws !== this.client) return;
    if (msg.type === 'input' && typeof msg.data === 'string' && msg.data.length <= MAX_INPUT) {
      this.write(msg.data);
    }
    if (msg.type === 'size') this.setSize(msg.cols, msg.rows);
  }

  // 手機連上就用手機的寬度（電腦畫面暫時變窄），離開後恢復
  setSize(cols, rows) {
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 20 || cols > 400 || rows < 5 || rows > 200) return;
    this.clientSize = { cols, rows };
    this.emit('size', this.clientSize);
  }

  releaseSize() {
    if (!this.clientSize) return;
    this.clientSize = null;
    this.emit('size', null);
  }

  // 重新整理後用通過 PIN 時拿到的 key 接回；取代舊的連線（多半是同一台還沒斷乾淨的那條）
  checkResume(ws, ip, key) {
    if (ws === this.client || this.state !== 'waiting' && this.state !== 'connected') return;
    if (!this.resumeKey || !sameSecret(key, this.resumeKey)) return send(ws, { type: 'auth', ok: false, resume: true });
    const old = this.client;
    this.client = null;
    if (old) this.reject(old, 'replaced');
    this.log(ip, '重新接回');
    this.accept(ws);
  }

  async checkPin(ws, ip, pin) {
    if (ws === this.client || this.state !== 'waiting' && this.state !== 'connected') return;
    if (this.client) {
      this.log(ip, '已有其他裝置連線，拒絕');
      return this.reject(ws, 'busy');
    }
    if (!sameSecret(pin, this.pin)) {
      this.pinTries++;
      const left = MAX_PIN_TRIES - this.pinTries;
      this.log(ip, `PIN 錯誤（剩 ${left} 次）`);
      if (left > 0) return send(ws, { type: 'auth', ok: false, left });
      this.setState('locked');
      this.log(ip, 'PIN 錯誤次數過多，已鎖住');
      for (const c of this.wss.clients) this.reject(c, 'locked');
      return;
    }
    this.log(ip, 'PIN 正確，開始操作');
    this.resumeKey = crypto.randomBytes(24).toString('base64url'); // 換新的，之前那台的 key 失效
    this.accept(ws);
  }

  async accept(ws) {
    this.client = ws;
    this.setState('connected');
    // 取快照期間的輸出先暫存，快照送出後再補，順序才不會亂
    ws.pending = [];
    send(ws, { type: 'auth', ok: true, resume: this.resumeKey });
    let snap = null;
    try { snap = await this.snapshot(); } catch { /* 取不到就只送之後的輸出 */ }
    if (ws !== this.client) return;
    if (snap) send(ws, { type: 'snapshot', ...snap });
    if (ws.pendingResize) send(ws, { type: 'resize', ...ws.pendingResize });
    for (const data of ws.pending) send(ws, { type: 'data', data });
    ws.pending = null;
    ws.pendingResize = null;
  }

  reject(ws, reason) {
    send(ws, { type: 'end', reason });
    ws.close();
  }

  // pty 有輸出就呼叫
  output(data) {
    const ws = this.client;
    if (!ws) return;
    if (ws.pending) ws.pending.push(data);
    else send(ws, { type: 'data', data });
  }

  // pty 改變大小時呼叫（手機要求的、或手機離開後恢復電腦的）
  resize(cols, rows) {
    const ws = this.client;
    if (!ws) return;
    if (ws.pending) ws.pendingResize = { cols, rows }; // 快照送出後再補，不然手機會停在快照的大小
    else send(ws, { type: 'resize', cols, rows });
  }

  ping() {
    for (const ws of this.wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }

  // reason：stop（按 Stop Remote）、expired、session-ended、quit 等，手機顯示對應訊息
  stop(reason = 'stop') {
    if (this.state === 'stopped') return;
    this.setState('stopped');
    clearTimeout(this.expiry);
    clearInterval(this.heartbeat);
    for (const ws of this.wss?.clients || []) this.reject(ws, reason);
    this.client = null;
    this.releaseSize();
    this.server?.close();
    this.server?.closeAllConnections();
    this.emit('stopped', reason);
  }

  setState(state) {
    this.state = state;
    this.emit('state', state);
  }

  log(ip, text) {
    this.emit('log', { time: new Date(), ip, text });
  }
}

function send(ws, msg) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

// 手機網頁的檔案（src/remote/）＋ xterm.js；跟 Keel 畫面一樣直接用 node_modules 裡的
function pageFiles() {
  const page = path.join(__dirname, 'remote');
  const xterm = path.join(__dirname, '..', 'node_modules', '@xterm', 'xterm');
  return {
    'index.html': path.join(page, 'index.html'),
    'style.css': path.join(page, 'style.css'),
    'remote.js': path.join(page, 'remote.js'),
    'xterm.js': path.join(xterm, 'lib', 'xterm.js'),
    'xterm.css': path.join(xterm, 'css', 'xterm.css'),
    'addon-fit.js': path.join(__dirname, '..', 'node_modules', '@xterm', 'addon-fit', 'lib', 'addon-fit.js'),
  };
}

module.exports = { RemoteSession, pageFiles, MAX_PIN_TRIES, PIN_LENGTH };
