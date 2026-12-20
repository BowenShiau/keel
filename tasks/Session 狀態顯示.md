---
type: task
status: Active
summary: 已實作並隨 v0.2.0 發布；待使用者實際使用，並在 Claude Code 升級後確認仍有效
created: 2026-12-18
updated: 2026-12-19
---
# Session 狀態顯示

## 目標

Project Panel、Sidebar 與分頁顯示每個 session 是「工作中」還是「需要你」（已回完或等核准），讓使用者一眼看出哪個專案可以進行下一步；只對 Keel 開的 session 有效。

## 現況與結論

- 需求（使用者提出）：Project Panel 目前只要 `claude` 還開著就顯示 running，分不出哪個 session 已經回完、在等使用者；希望一眼看出哪個專案可以進行下一步。
- 實測結論（2026-12-18，Claude Code 2.1.302，Windows，node-pty）：
  1. **OSC 7501（Program Status Protocol）在 Keel 裡用不了**：Claude 啟動時送 `OSC 7501;?` 詢問 terminal 是否支援，但它以 DA1 回應當作「詢問結束」的訊號；ConPTY 自己就回 DA1、不轉給 Keel，所以 Keel 的回應（不論事後或預先送）一律被判成「no reply」，debug log：`programStatus=no (probe: no reply to OSC 7501 ; ?)`。
  2. **terminal 標題（OSC 0）**：開頭 `✳` ＝ 閒置、`◐`／`◑` 等旋轉符號＝工作中，後面接 session 標題。等權限核准時標題也是 `✳`，分不出「回完了」和「等核准」。格式沒寫在文件，是觀察到的行為，改版可能變。
  3. **hooks**（文件有寫，未實測）：`UserPromptSubmit`→工作中、`Stop`→回完、`PermissionRequest`／`Notification`(`permission_prompt`)→等核准、`Interrupt`→中斷；可用 `--settings` 只掛在 Keel 開的 session。
- 決定（2026-12-19，使用者選定）：做法 ①只看 terminal 標題，分兩種狀態；介面用 `Working`／`Needs you`／`Ended`，取代原本的 `running`。用詞已寫進 `docs/glossary.md`「Session 狀態」。日後想分出「等核准」再加 `PermissionRequest` hook。
- 已實作（`src/renderer/renderer.js`：`statusFromTitle`、`setSessionStatus`、`cardStatus`；`style.css`：`.badge.working/.needs`、`.st`、`.tab-dot`）：
  - Project Panel 卡片：`Working N`（藍框）、`Needs you N`（黃底），0 的不顯示；狀態變了只換這一塊，不重讀專案清單。
  - Sidebar：專案名稱右邊藍色／黃色數字。
  - Session 分頁：名稱前的圓點（藍色閃爍＝Working、黃色＝Needs you、空心＝Ended）。
  - 剛開的 session 在 Claude 設好標題前算 Working。
- 實測通過（自動操作 Keel）：開兩個 session → 都是 Needs you；送 prompt 給其中一個 → Working；回完 → Needs you；Project Panel 顯示 `Needs you 2`。
- 已隨 **v0.2.0** 發布（commit `da1f446` 實作、tag `v0.2.0`）；文件已更新（glossary、guide、README、CHANGELOG）。
- 使用者用桌面捷徑啟動 Keel（從檔案總管啟動），不會繼承 `CLAUDE_CODE_CHILD_SESSION`，transcript 正常保存；只有從 Claude Code 裡啟動 Keel 時才會出現「Transcript saving is off」，暫不處理。
- 下一步：
  1. 重開 Keel（從捷徑），實際使用，確認 `Working`／`Needs you` 判斷準確。
  2. Claude Code 升級到 2.1.351（要先關掉所有 `claude`，見 `docs/setup.md`）後，開一個 session 送 prompt，確認圓點會黃 → 藍閃 → 黃；若一直是藍色，代表標題格式改了，要更新 `statusFromTitle`。
  3. 想分出「等核准」時，再加 `PermissionRequest` hook。

## 紀錄

### 2026-12-18 23:30 · session 49273799-423d-4d8d-a619-2a346018f730 · 實測狀態偵測（OSC 7501 不可行），改用 terminal 標題實作 Working／Needs you 並隨 v0.2.0 發布
#### 2026-12-18
- 做了什麼：查官方文件（subagent）；用 node-pty 直接開 `claude.exe`，記錄所有 OSC 序列；試著回應 `OSC 7501;?`（事後回、預先回）並用 `--debug` 看 Claude 的判斷；用 `--permission-mode default` 觸發權限詢問看標題變化。
- 結論：見「現況與結論」1～3。OSC 7501 的回應格式從 `claude.exe` 內含的程式碼看出是「OSC 7501，內容以 `?` 開頭」，但卡在 ConPTY 先回 DA1，無解。
- 參考：[terminal-config](https://code.claude.com/docs/en/terminal-config)（OSC 7501）、[hooks](https://code.claude.com/docs/en/hooks)、[cli-reference](https://code.claude.com/docs/en/cli-reference)（`--settings`）、[env-vars](https://code.claude.com/docs/en/env-vars)（`CLAUDE_CODE_SESSION_ID`）。
#### 2026-12-19
- 做了什麼：和使用者確認做法 ①、用詞（`Working`／`Needs you`／`Ended`，不再顯示 `running`）與目標，寫進詞彙表與「## 目標」；實作並用暫存 userData 自動操作 Keel 驗證（兩個 session、送一個 prompt、看分頁／Sidebar／Project Panel）。
- 結論：狀態轉換正確（Needs you → Working → Needs you），畫面符合設計。
- 結論：附帶發現——測試時 Keel 是從 Claude Code session 裡啟動的，開出來的 `claude` 繼承了 `CLAUDE_CODE_CHILD_SESSION`，畫面警告「Transcript saving is off」。若使用者從 Claude Code 裡執行 `npm start`，Keel 開的 session 會不存 transcript、之後無法 `Resume`。查證後使用者不受影響：使用者用桌面捷徑啟動（目標直接是 `node_modules\electron\dist\electron.exe "<repo>"`，從檔案總管啟動），且使用者／系統環境變數裡沒有任何 `CLAUDE*` 變數。暫不修改；只有從 Claude Code 裡啟動 Keel 時才會發生。
- 參考：`docs/glossary.md`「Session 狀態」；`docs/guide.md`「Session 狀態」；README 2026-12-19。
- 做了什麼：嘗試 `winget upgrade Anthropic.ClaudeCode`（2.1.302 → 2.1.351）：因本 session 的 `claude.exe` 佔用檔案而失敗（`Access is denied`、`0x8a150003`），舊版不受影響；做法記進 `docs/setup.md`，由使用者關掉所有 `claude` 後自行升級。升級後需重驗標題判斷。
- 做了什麼：本功能隨 v0.2.0 發布（Task「發版 0.2.0」）。
