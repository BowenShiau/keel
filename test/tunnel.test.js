// src/tunnel.js：找 cloudflared、啟動失敗的處理。實際連 Cloudflare 的測試要設 KEEL_TEST_TUNNEL=1 才跑（要網路、約 10 秒）
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { findCloudflared, startTunnel, INSTALL_COMMAND } = require('../src/tunnel');
const { RemoteSession } = require('../src/remote');

function tmpDir(ctx) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keel-test-'));
  ctx.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fakeExe(dir, sub) {
  fs.mkdirSync(path.join(dir, sub), { recursive: true });
  const file = path.join(dir, sub, 'cloudflared.exe');
  fs.writeFileSync(file, '');
  return file;
}

test('先找 PATH', (ctx) => {
  const dir = tmpDir(ctx);
  const inPath = fakeExe(dir, 'bin');
  fakeExe(dir, path.join('pf86', 'cloudflared'));
  const env = { PATH: path.join(dir, 'bin'), 'ProgramFiles(x86)': path.join(dir, 'pf86') };
  assert.equal(findCloudflared(env, 'win32'), inPath);
});

test('PATH 沒有就找 winget 的預設安裝位置', (ctx) => {
  const dir = tmpDir(ctx);
  const installed = fakeExe(dir, path.join('pf86', 'cloudflared'));
  const env = { PATH: path.join(dir, 'empty'), 'ProgramFiles(x86)': path.join(dir, 'pf86'), ProgramFiles: path.join(dir, 'pf') };
  assert.equal(findCloudflared(env, 'win32'), installed);
});

test('都找不到回傳 null；啟動時提示安裝指令', async (ctx) => {
  const dir = tmpDir(ctx);
  assert.equal(findCloudflared({ PATH: dir }, 'win32'), null);
  await assert.rejects(startTunnel(1234, { exe: null }), (err) => {
    assert.equal(err.code, 'NO_CLOUDFLARED');
    assert.ok(err.message.includes(INSTALL_COMMAND));
    return true;
  });
});

test('執行檔壞掉時丟錯，不會卡住', async (ctx) => {
  const exe = fakeExe(tmpDir(ctx), 'bin'); // 空檔案，執行會失敗
  await assert.rejects(startTunnel(1234, { exe, timeoutMs: 5000 }));
});

test('實際經 Quick Tunnel 連到 Remote 網頁與 WebSocket', { skip: !process.env.KEEL_TEST_TUNNEL && '設 KEEL_TEST_TUNNEL=1 才跑' }, async (ctx) => {
  const dir = tmpDir(ctx);
  const page = path.join(dir, 'index.html');
  fs.writeFileSync(page, 'remote page');
  const r = new RemoteSession({ write: () => {}, snapshot: async () => ({ data: 'S', cols: 80, rows: 24 }), files: { 'index.html': page } });
  await r.start();
  const tunnel = await startTunnel(r.port);
  ctx.after(() => { tunnel.stop(); r.stop(); });
  assert.match(tunnel.url, /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/);
  r.allowOrigin(tunnel.url);
  const base = `${tunnel.url}/${r.token}/`;
  let text;
  for (let i = 0; i < 15 && text === undefined; i++) {
    try { text = await (await fetch(base)).text(); } catch { await new Promise((res) => setTimeout(res, 2000)); }
  }
  assert.equal(text, 'remote page');
  const WebSocket = require('ws');
  const ws = new WebSocket(`${base.replace('https', 'wss')}ws`, { origin: tunnel.url });
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  const reply = new Promise((res) => ws.once('message', (m) => res(JSON.parse(m))));
  ws.send(JSON.stringify({ type: 'pin', pin: r.pin }));
  assert.deepEqual(await reply, { type: 'auth', ok: true });
  ws.close();
});
