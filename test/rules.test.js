// src/rules.js：專案 CLAUDE.md 裡的 Keel 規則。每個測試用自己的暫存資料夾，不碰真實專案
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const r = require('../src/rules');

function tmpProject(claudeMd) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keel-rules-'));
  if (claudeMd != null) fs.writeFileSync(path.join(dir, 'CLAUDE.md'), claudeMd);
  return {
    dir,
    read: () => fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8'),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

const ORIGINAL = '# 我的專案\r\n\r\n## 規則\r\n- 用繁體中文\r\n';

test('沒有 CLAUDE.md → missing-file；加入後建立只含規則的檔案', (ctx) => {
  const p = tmpProject();
  ctx.after(p.cleanup);
  assert.equal(r.rulesStatus(p.dir), 'missing-file');
  r.applyRules(p.dir);
  assert.equal(r.rulesStatus(p.dir), 'ok');
  assert.equal(p.read(), `${r.RULES_BLOCK}\n`);
});

test('既有 CLAUDE.md（CRLF）→ missing；加入後原內容不變、規則接在檔尾、保留 CRLF', (ctx) => {
  const p = tmpProject(ORIGINAL);
  ctx.after(p.cleanup);
  assert.equal(r.rulesStatus(p.dir), 'missing');
  r.applyRules(p.dir);
  const text = p.read();
  assert.ok(text.startsWith(ORIGINAL.trimEnd()), '原內容被改動');
  assert.ok(!/[^\r]\n/.test(text), '出現 LF 換行');
  assert.equal(r.rulesStatus(p.dir), 'ok');
});

test('重複加入不會出現兩段規則', (ctx) => {
  const p = tmpProject(ORIGINAL);
  ctx.after(p.cleanup);
  r.applyRules(p.dir);
  r.applyRules(p.dir);
  assert.equal(p.read().split('keel:start').length - 1, 1);
});

test('規則是舊版 → outdated；更新只改標記之間，前後內容不動', (ctx) => {
  const old = '<!-- keel:start 舊版 -->\n## 舊規則\n<!-- keel:end -->';
  const p = tmpProject(`# 專案\n\n${old}\n\n## 我後來加的段落\n- 保留我\n`);
  ctx.after(p.cleanup);
  assert.equal(r.rulesStatus(p.dir), 'outdated');
  r.applyRules(p.dir);
  assert.equal(p.read(), `# 專案\n\n${r.RULES_BLOCK}\n\n## 我後來加的段落\n- 保留我\n`);
  assert.equal(r.rulesStatus(p.dir), 'ok');
});

test('規則內容：先讀 _index、目標不自行修改、session 標題格式', () => {
  assert.ok(r.RULES_BLOCK.includes('開始工作前先讀 `tasks/_index.md`'));
  assert.ok(r.RULES_BLOCK.includes('`## 目標` 由使用者決定'));
  assert.ok(r.RULES_BLOCK.includes('· session <UUID> · <一句話說明'));
});

test('規則內容：待辦檔格式（type: todo、狀態代碼、處理紀錄）', () => {
  assert.ok(r.RULES_BLOCK.includes('`todos/<建立日期>-<標題>.md`'));
  assert.ok(r.RULES_BLOCK.includes('`type: todo`'));
  assert.ok(r.RULES_BLOCK.includes('open / waiting / done / cancelled'));
  assert.ok(r.RULES_BLOCK.includes('`## 處理紀錄`（每行 `- YYYY-MM-DD：內容`'));
});

test('規則版本：開始標記帶目前版本號；沒有版本號的舊規則（0.2.0 以前）算舊版', (ctx) => {
  assert.ok(r.RULES_BLOCK.startsWith(`<!-- keel:start v${r.RULES_VERSION}（`));
  const v1 = '<!-- keel:start（這段由 Keel 管理，更新規則時會整段改寫；要停用就整段刪掉） -->\n## 舊規則\n<!-- keel:end -->';
  const p = tmpProject(`# 專案\n\n${v1}\n`);
  ctx.after(p.cleanup);
  assert.equal(r.rulesStatus(p.dir), 'outdated');
});

test('規則是較新版 Keel 寫的 → newer；這版拒絕覆寫，檔案不動', (ctx) => {
  const newer = `<!-- keel:start v${r.RULES_VERSION + 1}（未來版本） -->\n## 新規則\n<!-- keel:end -->`;
  const original = `# 專案\n\n${newer}\n`;
  const p = tmpProject(original);
  ctx.after(p.cleanup);
  assert.equal(r.rulesStatus(p.dir), 'newer');
  assert.throws(() => r.applyRules(p.dir), /較新版/);
  assert.equal(p.read(), original);
});
