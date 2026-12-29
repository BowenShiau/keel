// Cloudflare Quick Tunnel：用 cloudflared 把本機的 Remote 伺服器對外，不需要 Cloudflare 帳號
// 文件：https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/
const dns = require('dns');
const fs = require('fs');
const https = require('https');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');

const INSTALL_COMMAND = 'winget install --id Cloudflare.cloudflared -e';
const START_TIMEOUT_MS = 30_000;
const READY_TIMEOUT_MS = 90_000;
const PUBLIC_DNS = ['1.1.1.1', '8.8.8.8'];
const URL_PATTERN = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

// 先找 PATH，再找 winget 的預設安裝位置（剛裝完時，已開著的程式 PATH 還沒更新）
function findCloudflared(env = process.env, platform = process.platform) {
  const name = platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
  const dirs = (env.PATH || env.Path || '').split(path.delimiter).filter(Boolean);
  if (platform === 'win32') {
    for (const key of ['ProgramFiles(x86)', 'ProgramFiles']) {
      if (env[key]) dirs.push(path.join(env[key], 'cloudflared'));
    }
  }
  for (const dir of dirs) {
    const file = path.join(dir, name);
    try { if (fs.statSync(file).isFile()) return file; } catch { /* 不在這裡 */ }
  }
  return null;
}

// 借一個空的 port 給 cloudflared 的 metrics（/quicktunnel 從這裡查網址）
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

// 事件：'exit'（code）——cloudflared 自己結束（斷網、被關掉），呼叫端要讓 Remote 失效
class Tunnel extends EventEmitter {
  constructor(child) {
    super();
    this.child = child;
    this.url = null;
    this.stopped = false;
    child.once('exit', (code) => {
      if (!this.stopped) this.emit('exit', code);
      this.stopped = true;
    });
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    try { this.child.kill(); } catch { /* 已結束 */ }
  }
}

// 啟動隧道，拿到 https://….trycloudflare.com 才 resolve；找不到 cloudflared、逾時或啟動失敗就丟錯
async function startTunnel(localPort, { exe = findCloudflared(), timeoutMs = START_TIMEOUT_MS } = {}) {
  if (!exe) {
    const err = new Error(`找不到 cloudflared，請先安裝：${INSTALL_COMMAND}`);
    err.code = 'NO_CLOUDFLARED';
    throw err;
  }
  const metrics = await freePort();
  const child = spawn(exe, [
    'tunnel', '--no-autoupdate',
    '--url', `http://127.0.0.1:${localPort}`,
    '--metrics', `127.0.0.1:${metrics}`,
  ], { windowsHide: true });
  const tunnel = new Tunnel(child);

  // 網址兩個來源：stderr 的訊息（格式沒有保證）與 metrics 的 /quicktunnel，先拿到哪個用哪個
  let log = '';
  const fromStderr = new Promise((resolve) => {
    child.stderr.on('data', (d) => {
      log = (log + d).slice(-4000);
      const m = log.match(URL_PATTERN);
      if (m) resolve(m[0]);
    });
  });
  const fromMetrics = (async () => {
    while (!tunnel.stopped) {
      await new Promise((res) => setTimeout(res, 500));
      try {
        const { hostname } = await (await fetch(`http://127.0.0.1:${metrics}/quicktunnel`)).json();
        if (hostname) return `https://${hostname}`;
      } catch { /* cloudflared 還沒好 */ }
    }
    return new Promise(() => {});
  })();
  const failed = new Promise((_res, reject) => {
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`cloudflared 結束（exit code ${code}）：${lastLines(log)}`)));
  });
  let timer;
  const timeout = new Promise((_res, reject) => {
    timer = setTimeout(() => reject(new Error(`cloudflared ${timeoutMs / 1000} 秒內沒有拿到網址：${lastLines(log)}`)), timeoutMs);
  });

  try {
    tunnel.url = await Promise.race([fromStderr, fromMetrics, failed, timeout]);
    return tunnel;
  } catch (err) {
    tunnel.stop();
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// 新的 trycloudflare 網址要幾秒到幾十秒後 DNS 才查得到；太早給手機會打不開（DNS 還會記住「查不到」一陣子）
// 依序確認：公用 DNS 都查得到 → 連到查到的 IP 回 200 → 本機平常用的 DNS（路由器、電信業者）也查得到。
// 本機 DNS 最接近同一個 Wi-Fi 的手機，但它常比公用 DNS 慢，而且太早查會記住「查不到」（trycloudflare.com 最多 60 秒），
// 所以等前兩步都好了才查它。逾時回 false，由呼叫端照樣顯示並加提示；isStopped：隧道已結束就不等了
async function waitUntilReachable(url, { timeoutMs = READY_TIMEOUT_MS, intervalMs = 2000, resolve4 = publicResolve4, get = getVia, lookup = dns.promises.lookup, isStopped = () => false } = {}) {
  const host = new URL(url).hostname;
  const deadline = Date.now() + timeoutMs;
  while (!isStopped()) {
    try {
      const address = await resolve4(host);
      if ((await get(url, address)) === 200) {
        await lookup(host);
        return true;
      }
    } catch { /* 還沒生效 */ }
    if (Date.now() + intervalMs > deadline) return false;
    await new Promise((res) => setTimeout(res, intervalMs));
  }
  return false;
}

// 每個公用 DNS 都要查得到；回傳第一個查到的 IP
async function publicResolve4(host) {
  const results = await Promise.all(PUBLIC_DNS.map((ip) => {
    const r = new dns.promises.Resolver({ timeout: 3000, tries: 1 });
    r.setServers([ip]);
    return r.resolve4(host);
  }));
  return results[0][0];
}

// 連到指定 IP 取 url（TLS 的 SNI 與憑證仍用網址的主機名），回傳 HTTP 狀態碼
function getVia(url, address) {
  return new Promise((resolve, reject) => {
    const lookup = (_host, opts, cb) => (opts && opts.all ? cb(null, [{ address, family: 4 }]) : cb(null, address, 4));
    const req = https.get(url, { lookup, timeout: 5000 }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

function lastLines(text, n = 3) {
  return text.trim().split(/\r?\n/).slice(-n).join(' / ') || '（沒有輸出）';
}

module.exports = { findCloudflared, startTunnel, waitUntilReachable, INSTALL_COMMAND };
