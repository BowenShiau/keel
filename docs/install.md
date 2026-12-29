# 安裝 Keel（給試用者）

Keel 目前從原始碼執行，還沒有 `.exe` 安裝檔。下面的安裝腳本會幫你下載、安裝並建立捷徑，**不需要 Git，也不需要 GitHub 帳號**。

> 只在 Windows 11 驗證過。這份說明以 `main` 上的版本為準。目前最新版本是 **0.3.4**；每個版本改了什麼見 [CHANGELOG](../CHANGELOG.md)。

## 1. 先準備

| 程式 | 用途 | 安裝方式 |
|---|---|---|
| Node.js（LTS） | 執行 Keel | `winget install --id OpenJS.NodeJS.LTS -e` |
| Claude Code | Keel 的每個 session 都是在跑 `claude` | `winget install --id Anthropic.ClaudeCode -e` |
| VS Code（選用） | 只有 `Open File` 按鈕會用到 | [code.visualstudio.com](https://code.visualstudio.com/) |
| cloudflared（選用） | 遠端操作 `Remote`（0.3.0 起）：用手機或其他電腦的瀏覽器操作 session。注意：傳輸經過 Cloudflare，Cloudflare 技術上看得到 session 內容 | `winget install --id Cloudflare.cloudflared -e` |

裝完後：
1. 關掉 PowerShell，**開一個新的 PowerShell 視窗**（才找得到剛裝的 `node`、`claude`）。
2. 執行 `claude`，照畫面登入。需要 Claude 的 Pro、Max、Ultra、Team、Enterprise 方案或 Console（API）帳號；**免費（Free）方案不能用 Claude Code**，所以也不能用 Keel 開 session（見官方說明 [Claude Code setup](https://code.claude.com/docs/en/setup)）。下載、安裝 Keel 本身不需要任何帳號。
3. 登入完輸入 `/exit` 離開。

> 為什麼要先登入：Keel 的每個 session 都是 Keel 自己啟動 `claude`，沒登入過的話 session 會卡在登入畫面。這裡先登入一次，登入資訊會存在這台電腦，之後從 Keel 開 session 就不用再登入。登入完就不需要這個 `claude` 了，離開後在同一個視窗接著做下面的安裝。

## 2. 安裝

開 PowerShell，貼上（最後的 `-Ref v0.3.4` 就是要裝的版本）：

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/BowenShiau/keel/main/scripts/install.ps1))) -Ref v0.3.4
```

整行都要複製，**包括開頭的 `&`**（它是 PowerShell 的「執行」符號，不是提示符號；少了它只會印出腳本內容、不會安裝）。用程式碼框右上角的複製按鈕最保險。

想裝其他版本，見下面的「[安裝指定版本](#安裝指定版本)」。

腳本會：
1. 檢查 Node.js、Claude Code、VS Code。
2. 從 GitHub 下載你指定版本的原始碼壓縮檔，解壓到 `%LOCALAPPDATA%\Programs\Keel`。
3. 安裝 npm 套件、下載 Electron（幾分鐘）。
4. 在桌面與開始功能表建立 `Keel` 捷徑。

最後出現綠色的 `Keel 0.3.4 is installed.`（版本號是你指定的版本）就是裝好了。中間出現 `npm warn` 開頭的警告（例如 `node-pty` 的 `allowScripts`）不影響安裝。

想裝到別的地方，或不要建捷徑：在指令後面加上 `-InstallDir` 或 `-NoShortcut`，例如

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/BowenShiau/keel/main/scripts/install.ps1))) -Ref v0.3.4 -InstallDir D:\Apps\Keel -NoShortcut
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

## 安裝指定版本

安裝指令最後的 `-Ref v<版本>` 決定裝哪一版。把它換成你要的版本即可，其他部分不用改：

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/BowenShiau/keel/main/scripts/install.ps1))) -Ref v<版本>
```

可以安裝的版本：

| 版本 | `-Ref` 寫 | 說明 |
|---|---|---|
| 0.3.4（最新） | `-Ref v0.3.4` | Remote 確認連結連得到才顯示 QR code |
| 0.3.3 | `-Ref v0.3.3` | Sidebar 收合改成細邊，顯示 Needs you 合計 |
| 0.3.2 | `-Ref v0.3.2` | Sidebar 可收合（完全隱藏） |
| 0.3.1 | `-Ref v0.3.1` | Review 頁、未歸類 Task、session 最後日期、Composer 送出修正 |
| 0.3.0 | `-Ref v0.3.0` | Settings、Todo 頁面、右側面板與期限提醒、遠端操作 `Remote` |
| 0.2.0 | `-Ref v0.2.0` | 第一個給試用者的版本：關聯資料夾、Session 狀態 |

- 0.1.0 早於安裝腳本，不提供安裝。
- 每個版本的完整內容見 [CHANGELOG](../CHANGELOG.md)；版本清單也可在 GitHub 的 [Tags](https://github.com/BowenShiau/keel/tags) 頁看到。
- 不加 `-Ref` 時，裝的是腳本裡寫的預設版本（最新版）。要固定某一版，請一定要加 `-Ref`。

### 情境

- **在新電腦裝某個版本**：直接用上面的指令，`-Ref` 寫那個版本。
- **更新到新版**：先關掉 Keel，`-Ref` 寫新版本再執行一次。Keel 會整個換成新版本的檔案。
- **退回舊版**：先關掉 Keel，`-Ref` 寫舊版本再執行一次。
- **停在目前的版本**：什麼都不用做。Keel 沒有自動更新，裝好的版本會一直維持原樣，除非你重新執行安裝指令。
- **確認目前裝的是哪一版**：Keel 選單的 `Version`。

你的資料不會因為換版本被動到：專案清單與設定存在 `%APPDATA%\keel`，Task 進度檔與待辦在你自己的專案資料夾裡。

### 沒辦法直接執行網路上的腳本時

先下載 [`install.ps1`](https://raw.githubusercontent.com/BowenShiau/keel/main/scripts/install.ps1)（另存新檔），在存放的資料夾開 PowerShell 執行：

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1 -Ref v0.3.4
```

注意：
- **Claude Code 會自己更新**，不跟著 Keel 的版本。Keel 有些功能依賴 Claude Code 目前的行為（例如 Session 狀態是讀 terminal 標題判斷的），停在舊版 Keel 時，Claude Code 改版可能讓這類功能失效，要更新 Keel 才會修好。
- **退回舊版前**：新版若改過進度檔或設定檔格式，會寫在 CHANGELOG；退版前先看一下。0.2.0 不認得新版 Keel 寫的規則版本號，退回 0.2.0 時不要按 `Update CLAUDE.md`。
- **舊的安裝網址**：以前文件寫的「把網址裡的 `v0.2.0` 換成新版本」只對 0.2.0 有效，0.3.0、0.3.1 那樣做會裝成 0.2.0。請改用上面加 `-Ref` 的指令。

## 移除

1. 關掉 Keel。
2. 刪除 `%LOCALAPPDATA%\Programs\Keel`，以及桌面與開始功能表的 `Keel` 捷徑。
3. （選用）刪除 `%APPDATA%\keel`（Keel 的專案清單與設定）。專案資料夾裡的 `tasks/` 是你的工作紀錄，Keel 不會自動刪。

## 遇到問題

- `npm install` 出現 `node-pty ... install scripts not yet covered by allowScripts` 的警告：可以忽略，node-pty 會改用內附的預先編譯版。
- 升級 Claude Code 時出現 `Access is denied`：要先關掉 Keel 和所有 Claude Code 視窗，見 [`setup.md`](setup.md)。
- 其他問題請到 [GitHub Issues](https://github.com/BowenShiau/keel/issues) 回報。
