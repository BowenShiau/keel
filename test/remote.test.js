// src/remote.js：本機伺服器的連線規則（token、PIN、單一裝置、Origin、時限、資料轉送）。不經 cloudflared
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const WebSocket = require('ws');
const { RemoteSession, pageFiles, MAX_PIN_TRIES, PIN_LENGTH } = require('../src/remote');

async function startRemote(ctx, opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keel-test-'));
  const page = path.join(dir, 'index.html');
  fs.writeFileSync(page, '<p>remote</p>');
  const written = [];
  const r = new RemoteSession({
    write: (d) => written.push(d),
    snapshot: async () => ({ data: 'SNAPSHOT', cols: 120, rows: 30 }),
    files: { 'index.html': page },
    ...opts,
  });
  await r.start();
  ctx.after(() => { r.stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  return { r, written };
}

// 連上並收集訊息；next() 等下一則
function connect(r, { token = r.token, origin } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${r.port}/${token}/ws`, origin ? { origin } : {});
  const queue = [];
  const waiters = [];
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw);
    const w = waiters.shift();
    if (w) w(msg); else queue.push(msg);
  });
  ws.next = () => (queue.length ? Promise.resolve(queue.shift()) : new Promise((res) => waiters.push(res)));
  ws.opened = new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  ws.closed = new Promise((res) => ws.once('close', res));
  ws.sendJson = (msg) => ws.send(JSON.stringify(msg));
  return ws;
}

function assertAuthOk(msg) {
  assert.equal(msg.type, 'auth');
  assert.equal(msg.ok, true);
  assert.equal(typeof msg.resume, 'string');
  return msg.resume;
}

async function authed(r) {
  const ws = connect(r);
  await ws.opened;
  ws.sendJson({ type: 'pin', pin: r.pin });
  ws.resume = assertAuthOk(await ws.next());
  assert.equal((await ws.next()).type, 'snapshot');
  return ws;
}

test('token 與 PIN 是隨機的；PIN 是固定位數的數字', async (ctx) => {
  const a = (await startRemote(ctx)).r;
  const b = (await startRemote(ctx)).r;
  assert.notEqual(a.token, b.token);
  assert.ok(a.token.length >= 32);
  assert.match(a.pin, new RegExp(`^\\d{${PIN_LENGTH}}$`));
});

test('網頁只在正確的 token 底下提供，其他路徑一律 404', async (ctx) => {
  const { r } = await startRemote(ctx);
  const ok = await fetch(r.localUrl);
  assert.equal(ok.status, 200);
  assert.equal(await ok.text(), '<p>remote</p>');
  assert.equal(ok.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  for (const p of ['/', `/${r.token}`, '/wrong/', `/${r.token}/missing.js`, `/${r.token}/../index.html`]) {
    assert.equal((await fetch(`http://127.0.0.1:${r.port}${p}`)).status, 404, p);
  }
});

test('手機網頁的檔案都存在', () => {
  for (const [name, file] of Object.entries(pageFiles())) assert.ok(fs.existsSync(file), name);
});

test('只綁 127.0.0.1', async (ctx) => {
  const { r } = await startRemote(ctx);
  assert.equal(r.server.address().address, '127.0.0.1');
});

test('token 錯誤或 Origin 不符的 WebSocket 連不上', async (ctx) => {
  const { r } = await startRemote(ctx);
  await assert.rejects(connect(r, { token: 'wrong' }).opened);
  await assert.rejects(connect(r, { origin: 'https://evil.example' }).opened);
  r.allowOrigin('https://abc.trycloudflare.com/');
  await connect(r, { origin: 'https://abc.trycloudflare.com' }).opened;
});

test('PIN 正確後先收到快照，之後雙向轉送；PIN 之前的輸入不送進 session', async (ctx) => {
  const { r, written } = await startRemote(ctx);
  const ws = connect(r);
  await ws.opened;
  ws.sendJson({ type: 'input', data: 'too early' });
  ws.sendJson({ type: 'pin', pin: r.pin });
  assertAuthOk(await ws.next());
  assert.deepEqual(await ws.next(), { type: 'snapshot', data: 'SNAPSHOT', cols: 120, rows: 30 });
  assert.equal(r.state, 'connected');
  r.output('hello');
  assert.deepEqual(await ws.next(), { type: 'data', data: 'hello' });
  r.resize(100, 40);
  assert.deepEqual(await ws.next(), { type: 'resize', cols: 100, rows: 40 });
  ws.sendJson({ type: 'input', data: '\x1b[A' });
  ws.sendJson({ type: 'input', data: '1' });
  await new Promise((res) => setTimeout(res, 50));
  assert.deepEqual(written, ['\x1b[A', '1']);
});

test('取快照期間的輸出排在快照後面', async (ctx) => {
  let release;
  const { r } = await startRemote(ctx, {
    snapshot: () => new Promise((res) => { release = () => res({ data: 'SNAP', cols: 80, rows: 24 }); }),
  });
  const ws = connect(r);
  await ws.opened;
  ws.sendJson({ type: 'pin', pin: r.pin });
  assertAuthOk(await ws.next());
  r.output('during');
  release();
  assert.equal((await ws.next()).type, 'snapshot');
  assert.deepEqual(await ws.next(), { type: 'data', data: 'during' });
});

test(`PIN 錯 ${MAX_PIN_TRIES} 次就鎖住，之後正確的 PIN 也不行、也連不上`, async (ctx) => {
  const { r } = await startRemote(ctx);
  const wrong = r.pin === '000000' ? '111111' : '000000';
  const ws = connect(r);
  await ws.opened;
  for (let left = MAX_PIN_TRIES - 1; left > 0; left--) {
    ws.sendJson({ type: 'pin', pin: wrong });
    assert.deepEqual(await ws.next(), { type: 'auth', ok: false, left });
  }
  ws.sendJson({ type: 'pin', pin: wrong });
  assert.deepEqual(await ws.next(), { type: 'end', reason: 'locked' });
  await ws.closed;
  assert.equal(r.state, 'locked');
  await assert.rejects(connect(r).opened);
});

test('同時只允許一台裝置；第一台離開後另一台可以連', async (ctx) => {
  const { r } = await startRemote(ctx);
  const first = await authed(r);
  const second = connect(r);
  await second.opened;
  second.sendJson({ type: 'pin', pin: r.pin });
  assert.deepEqual(await second.next(), { type: 'end', reason: 'busy' });
  first.close();
  await first.closed;
  await new Promise((res) => setTimeout(res, 50));
  assert.equal(r.state, 'waiting');
  await authed(r);
  assert.equal(r.state, 'connected');
});

test('Stop 後手機收到原因、網頁與連線都失效', async (ctx) => {
  const { r } = await startRemote(ctx);
  const ws = await authed(r);
  const stopped = new Promise((res) => r.once('stopped', res));
  r.stop('session-ended');
  assert.equal(await stopped, 'session-ended');
  assert.deepEqual(await ws.next(), { type: 'end', reason: 'session-ended' });
  await ws.closed;
  await assert.rejects(fetch(r.localUrl));
});

test('超過時限自動失效', async (ctx) => {
  const { r } = await startRemote(ctx, { expiresInMs: 100 });
  const ws = await authed(r);
  assert.deepEqual(await ws.next(), { type: 'end', reason: 'expired' });
  assert.equal(r.state, 'stopped');
});

test('連線紀錄包含 IP（經隧道時用 cf-connecting-ip）與事件', async (ctx) => {
  const { r } = await startRemote(ctx);
  const logs = [];
  r.on('log', (e) => logs.push(e));
  const ws = await authed(r);
  ws.close();
  await ws.closed;
  await new Promise((res) => setTimeout(res, 50));
  assert.deepEqual(logs.map((e) => e.text), ['連入，等待 PIN', 'PIN 正確，開始操作', '中斷連線']);
  assert.ok(logs.every((e) => e.ip && e.time instanceof Date));
});

test('手機回報大小就發出 size；離開或停止時發出 null 讓電腦恢復；不合理的大小忽略', async (ctx) => {
  const { r } = await startRemote(ctx);
  const sizes = [];
  r.on('size', (z) => sizes.push(z));
  const ws = await authed(r);
  ws.sendJson({ type: 'size', cols: 3, rows: 2 });
  ws.sendJson({ type: 'size', cols: 48, rows: 30 });
  await new Promise((res) => setTimeout(res, 50));
  assert.deepEqual(sizes, [{ cols: 48, rows: 30 }]);
  ws.close();
  await ws.closed;
  await new Promise((res) => setTimeout(res, 50));
  assert.deepEqual(sizes, [{ cols: 48, rows: 30 }, null]);
  const again = await authed(r);
  again.sendJson({ type: 'size', cols: 50, rows: 20 });
  await new Promise((res) => setTimeout(res, 50));
  r.stop();
  assert.deepEqual(sizes.slice(2), [{ cols: 50, rows: 20 }, null]);
});

test('通過 PIN 前送的 size 不理會', async (ctx) => {
  const { r } = await startRemote(ctx);
  const sizes = [];
  r.on('size', (z) => sizes.push(z));
  const ws = connect(r);
  await ws.opened;
  ws.sendJson({ type: 'size', cols: 48, rows: 30 });
  await new Promise((res) => setTimeout(res, 50));
  assert.deepEqual(sizes, []);
});

test('重新整理後用 resume key 接回，取代舊連線，不用 PIN、不算錯誤次數', async (ctx) => {
  const { r } = await startRemote(ctx);
  const first = await authed(r);
  const second = connect(r);
  await second.opened;
  second.sendJson({ type: 'resume', key: first.resume });
  assertAuthOk(await second.next());
  assert.equal((await second.next()).type, 'snapshot');
  assert.deepEqual(await first.next(), { type: 'end', reason: 'replaced' });
  assert.equal(r.state, 'connected');
  r.output('to-second');
  assert.deepEqual(await second.next(), { type: 'data', data: 'to-second' });
});

test('resume key 錯誤時回到 PIN，且不算錯誤次數；重新輸入 PIN 後舊 key 失效', async (ctx) => {
  const { r } = await startRemote(ctx);
  const first = await authed(r);
  const oldKey = first.resume;
  first.close();
  await first.closed;
  const bad = connect(r);
  await bad.opened;
  bad.sendJson({ type: 'resume', key: 'wrong' });
  assert.deepEqual(await bad.next(), { type: 'auth', ok: false, resume: true });
  assert.equal(r.pinTries, 0);
  bad.close();
  await bad.closed;
  await new Promise((res) => setTimeout(res, 50));
  const fresh = await authed(r);
  assert.notEqual(fresh.resume, oldKey);
  fresh.close();
  await fresh.closed;
  await new Promise((res) => setTimeout(res, 50));
  const stale = connect(r);
  await stale.opened;
  stale.sendJson({ type: 'resume', key: oldKey });
  assert.deepEqual(await stale.next(), { type: 'auth', ok: false, resume: true });
});

test('取快照期間的 resize 不會遺失，排在快照之後', async (ctx) => {
  let release;
  const { r } = await startRemote(ctx, {
    snapshot: () => new Promise((res) => { release = () => res({ data: 'SNAP', cols: 120, rows: 30 }); }),
  });
  const ws = connect(r);
  await ws.opened;
  ws.sendJson({ type: 'pin', pin: r.pin });
  assertAuthOk(await ws.next());
  r.resize(48, 30);
  r.output('after');
  release();
  assert.equal((await ws.next()).type, 'snapshot');
  assert.deepEqual(await ws.next(), { type: 'resize', cols: 48, rows: 30 });
  assert.deepEqual(await ws.next(), { type: 'data', data: 'after' });
});
