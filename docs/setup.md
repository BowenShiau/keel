# 開發環境安裝紀錄

記錄開發與執行 Keel 需要安裝的所有程式。新增任何安裝都要補在這裡。只想試用 Keel 的話，看 [`install.md`](install.md)（安裝腳本）。

> 目前只在 Windows 11 上驗證過。版本為作者安裝時的版本（2026-12-17），不是最低需求。

## 必要

| 程式 | 用途 | 安裝方式（Windows） | 驗證過的版本 |
|---|---|---|---|
| Git | 版本控制 | [git-scm.com](https://git-scm.com/) | 2.54.0 |
| Node.js（LTS） | 執行與開發 Keel（Electron） | `winget install --id OpenJS.NodeJS.LTS -e` | Node 26.15.0 / npm 11.21.3 |
| Claude Code | Keel 在 session 裡啟動的 `claude` | `winget install --id Anthropic.ClaudeCode -e`，再執行 `claude` 登入 | 2.1.302 |
| VS Code | `Open File`（開啟 Task 進度檔），需能在命令列執行 `code` | [code.visualstudio.com](https://code.visualstudio.com/) | 1.151.0 |

## 選用

| 程式 | 用途 | 安裝方式 | 驗證過的版本 |
|---|---|---|---|
| GitHub CLI（`gh`） | 從命令列建立 repo、發 Release；`gh auth setup-git` 讓 git push 用同一組登入 | `winget install --id GitHub.cli -e`，再執行 `gh auth login` | 2.108.0 |
| cloudflared | 遠端操作（`Remote`，規劃中）：用 Cloudflare Quick Tunnel 讓手機或其他電腦的瀏覽器連進 session，不需要 Cloudflare 帳號。Apache-2.0 | `winget install --id Cloudflare.cloudflared -e`（2026-12-20） | 2026.12.2 |

## 專案套件（npm）

```powershell
cd <keel 資料夾>
npm install
node node_modules/electron/install.js   # 見下方注意事項
npm start
```

| 套件 | 用途 | 版本 |
|---|---|---|
| `electron` | 桌面應用框架（devDependency） | 45.8.1 |
| `node-pty` | 在背景開 terminal 執行 `claude` | 1.1.0 |
| `@xterm/xterm` | 畫面上的 terminal 元件 | 6.0.0 |
| `@xterm/addon-fit` | 讓 terminal 隨視窗大小調整 | 0.11.0 |
| `yaml` | 讀寫待辦檔的 frontmatter（清單欄位、保留註解）；Schedule 的 `schedule.yaml` 也會用。`npm install yaml`（2026-12-20） | 2.9.1 |
| `ws` | 遠端操作的 WebSocket 伺服器：把 session 的 terminal 輸出即時推給手機、收手機的輸入。`npm install ws`（2026-12-20） | 8.23.4 |
| `qrcode` | 遠端操作：在本機把連結產生成 QR code 圖片，不連外部服務。`npm install qrcode`（2026-12-20） | 1.5.4 |
| `@xterm/addon-serialize` | 遠端操作：手機連入時，從 Keel 畫面上的 terminal 取目前畫面。要跟 `@xterm/xterm` 同一批版本（xterm 6.0.0 ↔ 0.14.0，與 `addon-fit` 0.11.0 同批）。`npm install @xterm/addon-serialize@^0.14.0`（2026-12-20） | 0.14.0 |

### 注意事項
- **Electron 主程式不會在 `npm install` 時自動下載**（Electron 45.8.1 / npm 11 實測）：要手動執行 `node node_modules/electron/install.js`，下載到 `node_modules/electron/dist/`。
- **node-pty 不需要 Visual Studio 編譯工具**：套件內附 Windows x64 預先編譯版（`prebuilds/win32-x64/`）。npm 11 會警告 node-pty 的 install script 未被允許（`allowScripts`），不影響使用，因為 node-pty 會自動改用預先編譯版。
- **升級 Claude Code（`winget upgrade Anthropic.ClaudeCode`）要先關掉所有 `claude`**：包括 Keel 裡的 session 和你正在用的 Claude Code。有任何 `claude.exe` 在執行時，winget 換不掉檔案，會出現 `remove: Access is denied` 與 `0x8a150003`，舊版保持不變（2026-12-19，2.1.302 → 2.1.351 實測）。做法：關掉 Keel 與所有 Claude Code 視窗，從一般的 PowerShell 執行；`Get-Process claude` 沒有結果再升級。
- **cloudflared 裝完不一定在 PATH 上**：winget 裝到 `C:\Program Files (x86)\cloudflared\cloudflared.exe`，已開啟的 terminal（包括 Keel 裡的）要重開才找得到 `cloudflared`；Keel 呼叫時要考慮直接找這個預設位置（2026-12-20 實測）。
- 剛裝完 Node.js、VS Code 等程式後，已開啟的 terminal 不會更新 PATH，要重開 terminal 才找得到新指令。
