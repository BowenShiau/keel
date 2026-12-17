# 開發環境安裝紀錄

記錄開發與執行 Keel 需要安裝的所有程式。新增任何安裝都要補在這裡。

> 目前只在 Windows 11 上驗證過。版本為作者安裝時的版本（2026-12-17），不是最低需求。

## 必要

| 程式 | 用途 | 安裝方式（Windows） | 驗證過的版本 |
|---|---|---|---|
| Git | 版本控制 | [git-scm.com](https://git-scm.com/) | 2.54.0 |
| Node.js（LTS） | 執行與開發 Keel（Electron） | `winget install --id OpenJS.NodeJS.LTS -e` | Node 26.15.0 / npm 11.21.3 |
| Claude Code | Keel 在 session 裡啟動的 `claude` | `winget install --id Anthropic.ClaudeCode -e`，再執行 `claude` 登入 | 2.1.302 |
| VS Code | `Open in VS Code` 功能，需能在命令列執行 `code` | [code.visualstudio.com](https://code.visualstudio.com/) | 1.151.0 |

## 選用

| 程式 | 用途 | 安裝方式 | 驗證過的版本 |
|---|---|---|---|
| GitHub CLI（`gh`） | 從命令列建立 repo、發 Release；`gh auth setup-git` 讓 git push 用同一組登入 | `winget install --id GitHub.cli -e`，再執行 `gh auth login` | 2.108.0 |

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
| `node-pty` | 在背景開 terminal（PowerShell → `claude`） | 1.1.0 |
| `@xterm/xterm` | 畫面上的 terminal 元件 | 6.0.0 |
| `@xterm/addon-fit` | 讓 terminal 隨視窗大小調整 | 0.11.0 |

### 注意事項
- **Electron 主程式不會在 `npm install` 時自動下載**（Electron 45.8.1 / npm 11 實測）：要手動執行 `node node_modules/electron/install.js`，下載到 `node_modules/electron/dist/`。
- **node-pty 不需要 Visual Studio 編譯工具**：套件內附 Windows x64 預先編譯版（`prebuilds/win32-x64/`）。npm 11 會警告 node-pty 的 install script 未被允許（`allowScripts`），不影響使用，因為 node-pty 會自動改用預先編譯版。
- 剛裝完 Node.js、VS Code 等程式後，已開啟的 terminal 不會更新 PATH，要重開 terminal 才找得到新指令。
