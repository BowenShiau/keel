# 安裝 Keel（給試用者）

Keel 目前從原始碼執行，還沒有 `.exe` 安裝檔。下面的安裝腳本會幫你下載、安裝並建立捷徑，**不需要 Git，也不需要 GitHub 帳號**。

> 只在 Windows 11 驗證過。這份說明以 `main` 上的版本為準；安裝指令固定安裝目前的發行版本（0.2.0）。

## 1. 先準備

| 程式 | 用途 | 安裝方式 |
|---|---|---|
| Node.js（LTS） | 執行 Keel | `winget install --id OpenJS.NodeJS.LTS -e` |
| Claude Code | Keel 的每個 session 都是在跑 `claude` | `winget install --id Anthropic.ClaudeCode -e` |
| VS Code（選用） | 只有 `Open File` 按鈕會用到 | [code.visualstudio.com](https://code.visualstudio.com/) |
| cloudflared（選用，規劃中的功能） | 遠端操作 `Remote`：用手機或其他電腦的瀏覽器操作 session。注意：傳輸經過 Cloudflare，Cloudflare 技術上看得到 session 內容 | `winget install --id Cloudflare.cloudflared -e` |

裝完後：
1. 關掉 PowerShell，**開一個新的 PowerShell 視窗**（才找得到剛裝的 `node`、`claude`）。
2. 執行 `claude`，照畫面登入（需要 Claude 的訂閱或 API 帳號）。
3. 登入完輸入 `/exit` 離開。

## 2. 安裝

開 PowerShell，貼上：

```powershell
irm https://raw.githubusercontent.com/BowenShiau/keel/v0.2.0/scripts/install.ps1 | iex
```

腳本會：
1. 檢查 Node.js、Claude Code、VS Code。
2. 從 GitHub 下載 Keel 0.2.0 的原始碼壓縮檔，解壓到 `%LOCALAPPDATA%\Programs\Keel`。
3. 安裝 npm 套件、下載 Electron（幾分鐘）。
4. 在桌面與開始功能表建立 `Keel` 捷徑。

想裝到別的地方，或不要建捷徑：先下載 [`install.ps1`](https://raw.githubusercontent.com/BowenShiau/keel/v0.2.0/scripts/install.ps1)，再執行

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1 -InstallDir D:\Apps\Keel -NoShortcut
```

## 3. 開始用

1. 點桌面的 `Keel` 捷徑。
2. Project Panel 會列出你用 `claude` 開過、而且有 `CLAUDE.md` 的資料夾；其他資料夾用 `Add Project` 加入。點專案進去。
3. 按 `New Task`，填名稱與目標（目標可以留空）。
4. 在 Task 那一列按 `New Session`，Claude 會在上方的 terminal 啟動，先讀進度檔、說明現況。
5. 第一次在某個資料夾開 session 時，`claude` 會問你是否信任這個資料夾：先點一下 terminal，再用鍵盤選。
6. 在下方的 Composer 打字，按 Ctrl+Enter 送出（Enter 是換行）。
7. 告一段落時按 `End Session`：Claude 會整理進度檔（有用 git 的專案還會 commit、push）；看完它的回報，再按 `Close Session` 關閉。

完整操作見 [`guide.md`](guide.md)。

## 沒有 GitHub、專案也沒用 git 時

| 功能 | 狀況 |
|---|---|
| Session、Task、進度檔、關聯資料夾、Session 狀態 | 都正常 |
| `End Session` | Claude 照樣整理進度檔；到 commit／push 那步會停下來說明「不是 git repo」或「沒有遠端」 |
| `Commit & Push` | 專案沒用 git 時沒有作用 |

## 更新

用新版本號重新執行安裝指令即可（例如把網址裡的 `v0.2.0` 換成新版）。安裝前先關掉 Keel。你的資料不會被動到：專案清單存在 `%APPDATA%\keel`，Task 進度檔在你自己的專案資料夾裡。

## 安裝指定版本（不想更新，或退回舊版）

Keel 沒有自動更新，裝好的版本會一直維持原樣，除非你重新執行安裝指令。

- **停在目前的版本**：什麼都不用做。
- **在新電腦裝某個版本**：把安裝網址裡的版本換成你要的，例如 0.2.0：
  ```powershell
  irm https://raw.githubusercontent.com/BowenShiau/keel/v0.2.0/scripts/install.ps1 | iex
  ```
  網址裡有版本號的指令會一直安裝那個版本，以後發新版也不會變。這份說明上方的指令會隨新版更新，想固定版本就自己保留這一行。
- **退回舊版**：先關掉 Keel，用上面的方式執行舊版的網址；或下載任一版的 `install.ps1` 後指定版本：
  ```powershell
  powershell -ExecutionPolicy Bypass -File install.ps1 -Ref v0.2.0
  ```
- 有哪些版本：見 [CHANGELOG](../CHANGELOG.md)。

注意：
- **Claude Code 會自己更新**，不跟著 Keel 的版本。Keel 有些功能依賴 Claude Code 目前的行為（例如 Session 狀態是讀 terminal 標題判斷的），停在舊版 Keel 時，Claude Code 改版可能讓這類功能失效，要更新 Keel 才會修好。
- **退回舊版前**：新版若改過進度檔或設定檔格式，會寫在 CHANGELOG；退版前先看一下。

## 移除

1. 關掉 Keel。
2. 刪除 `%LOCALAPPDATA%\Programs\Keel`，以及桌面與開始功能表的 `Keel` 捷徑。
3. （選用）刪除 `%APPDATA%\keel`（Keel 的專案清單與設定）。專案資料夾裡的 `tasks/` 是你的工作紀錄，Keel 不會自動刪。

## 遇到問題

- `npm install` 出現 `node-pty ... install scripts not yet covered by allowScripts` 的警告：可以忽略，node-pty 會改用內附的預先編譯版。
- 升級 Claude Code 時出現 `Access is denied`：要先關掉 Keel 和所有 Claude Code 視窗，見 [`setup.md`](setup.md)。
- 其他問題請到 [GitHub Issues](https://github.com/BowenShiau/keel/issues) 回報。
