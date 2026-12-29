# Keel 使用與架構指南

> 對象：Keel 的使用者，以及想修改 Keel 的開發者。
> 用詞依 [`glossary.md`](glossary.md)；決策的來龍去脈見 [`README.md`](../README.md) 的「試了什麼／結論」；安裝見 [`setup.md`](setup.md)。
> 對應版本：0.1.0（2026-12-17，MVP）；各版變更見 [`CHANGELOG.md`](../CHANGELOG.md)。目前只在 Windows 11 驗證過。

## 目錄
- [Keel 是什麼](#keel-是什麼)
- [安裝與啟動](#安裝與啟動)
- [快速上手](#快速上手)
- [畫面導覽](#畫面導覽)
- [常用操作](#常用操作)
- [資料存在哪裡](#資料存在哪裡)
- [架構](#架構)
- [開發](#開發)
- [已知限制](#已知限制)

---

## Keel 是什麼

Keel 取代「開 PowerShell → 執行 `claude`」的工作方式，把 Claude Code session 和專案、任務管理放在同一個視窗：

- **不換掉 Claude Code**：每個 session 就是你本機的 `claude`，跑在 Keel 內嵌的 Terminal 裡。Claude Code 的所有功能（指令、工具、登入）照常可用，Keel 不代你登入。
- **多行編輯框（Composer）**：Enter 換行、可貼圖，寫好整段一次送進 Terminal。
- **三層結構**：Project（有 `CLAUDE.md` 的資料夾）→ Task（一項工作，例如「電路檢查」）→ Session（一段對話）。
- **長期記憶靠檔案**：每個 Task 一份進度檔 `tasks/<Task 名稱>.md`，Claude 照規則寫入，跟著專案一起進 git。transcript 會過期，進度檔不會。

---

## 安裝與啟動

**只想試用**：用安裝腳本，不需要 Git，見 [`install.md`](install.md)。

**開發**需要：Git、Node.js LTS、Claude Code（已登入）、VS Code（`Open File` 用）。完整步驟與版本見 [`setup.md`](setup.md)。

```powershell
git clone https://github.com/BowenShiau/keel.git
cd keel
npm install
node node_modules/electron/install.js   # Electron 主程式不會自動下載
npm start
```

更新：在 keel 資料夾 `git pull` 後重新 `npm start`。改了 `src/main.js`、`src/preload.js` 等主程序檔案，要**整個關掉 Keel 再開**才會生效。

> 想要桌面捷徑：目標設成 `<keel 資料夾>\node_modules\electron\dist\electron.exe "<keel 資料夾>"`，開始位置設成 keel 資料夾。

---

## 快速上手

1. 啟動後是 **Project Panel**，列出你用 `claude` 開過、而且有 `CLAUDE.md` 的資料夾。不在清單裡的按 `Add Project` 加入。
2. 點一個專案卡片 → 進入 **Project View**（固定的 `Tasks` 分頁）。
3. 第一次打開時，上方可能出現黃色提示列：按 `Preview` 看內容，再按 `Add to CLAUDE.md`，讓專案的 `CLAUDE.md` 帶有 Keel 規則（見[Keel 規則](#keel-規則)）。
4. 按 `New Task` → 填名稱（例如「電路檢查」）與目標 → `Create`。
5. 在 Task 那一列按 `New Session` → 開出以 Task 命名的分頁，Claude 先讀進度檔，用三行說明目標、現況與下一步。
6. 在下方 Composer 寫 prompt，Ctrl+Enter 送出。
7. 中途想存檔按 `Commit & Push`；做完按 `End Session`，看完 Claude 的回報再按 `Close Session`。
8. 下次回來：在 Project View 展開 Task，看目標、現況與結論、各 session 做了什麼；要接著聊就對那個 session 按 `Resume`。

---

## 畫面導覽

### Project Panel（啟動畫面）

| 元素 | 說明 |
|---|---|
| 專案卡片 | 名稱、路徑、Task 狀態統計（例如 `2 Active · 1 Done`）、上次使用時間、各 [Session 狀態](#session-狀態)的數量（例如 `Working 1`、`Needs you 2`，0 的不顯示） |
| `Review` | 打開 Review 頁面（近一個月的 session 紀錄與待辦，週報用） |
| `Todos` | 打開 Todo 頁面 |
| `Add Project` | 手動加入一個資料夾 |
| `Refresh` | 重新掃描專案清單（右側面板也一起更新） |
| 卡片上的 ✕ | 從清單移除，**不會刪除資料夾**。自動帶入的專案會記成隱藏，之後不再出現 |
| 標記 | `無 CLAUDE.md`、`資料夾不存在` |

點卡片：已經有 session 的專案回到最後使用的分頁；沒有的進入 Project View。

### 選單列與右側面板（所有畫面都有）

| 元素 | 說明 |
|---|---|
| **Version 選單**（視窗最上方） | 開發者、版本號、版本日期 |
| **Settings**（選單列，Version 旁邊） | 打開設定頁面，見[Settings](#settings) |
| **右側面板** | 上半 `Reminders`：逾期與 N 天內到期（Settings，預設 3 天）的待辦；下半：其他進行中的待辦。點一筆打開 Todo 頁面並展開；`New Todo`、`Open Todos`；`↻` 重新讀取；`⟩` 收合成細邊（顯示提醒筆數，有逾期時變黃），`⟨` 展開。回到 Keel 視窗時會自動重讀（最多 10 秒一次）。見[Todo（待辦）](#todo待辦) |

### Session 畫面

```
┌──────────────┬──────────────────────────────────────────────────────────┐
│ ← Projects ⟨ │ 專案名稱  路徑 [Remote] [Commit & Push] [End Session] [New Session] │ ← Toolbar
│              ├──────────────────────────────────────────────────────────┤
│ OPEN PROJECTS│ Tasks │ 電路檢查 ✕ │ Session 1 ✕ │ +                         │ ← Session 分頁
│ ▌main-pcb  2 ├──────────────────────────────────────────────────────────┤
│  aio         │                                                          │
│              │   Terminal（claude 在這裡跑）或 Project View               │
│   Sidebar    │                                                          │
│              ├────────────────────── Splitter（可拖曳）──────────────────┤
│              │   Composer：多行輸入                          [Send]      │
└──────────────┴──────────────────────────────────────────────────────────┘
```

| 元素 | 說明 |
|---|---|
| **Sidebar** | `← Projects` 回到 Project Panel（**不會結束 session**），右邊的 `⟨` 把 Sidebar 收成一條細邊，讓 terminal 變寬；細邊上的黃色數字是所有專案 Needs you 的合計，按 `⟩` 展開（關掉 Keel 再開會維持上次的狀態）；`Todos` 打開 Todo 頁面；`Review` 打開 Review 頁面；下方列出開啟中的專案，名稱右邊是藍色 Working 數、黃色 Needs you 數，滑過出現 ✕ 可關閉整個專案（會先確認） |
| **Toolbar** | 專案名稱；點路徑在檔案總管開啟；`Remote`、`Commit & Push`、`End Session` 只在 session 分頁出現（`Remote` 見[遠端操作](#遠端操作remote)）；`New Session` 開一個未歸類 session |
| **Session 分頁** | `Tasks` 固定在最前面（Project View）；session 分頁以 Task 名稱或 `Session N` 命名，前面的圓點是狀態（藍色閃爍＝Working、黃色＝Needs you、空心＝Ended），滑過看狀態、開始時間與 UUID；`+` 開未歸類 session；✕ 結束並關閉。已結束的 session 標籤變斜體，結束流程中的標「（結束中）」；遠端操作開著時有 `Remote` 標籤 |
| **Terminal** | xterm.js 畫面。選單式問題（例如信任資料夾）要先點這裡再用鍵盤操作；選取文字後 Ctrl+C 複製，沒選取時 Ctrl+C 照常送給 `claude` |
| **Composer** | Enter 換行、Ctrl+Enter 或 `Send` 送出；貼上圖片、拖入檔案會插入路徑 |
| **Splitter** | 拖曳調整 Terminal 與 Composer 的高度 |

### Project View（`Tasks` 分頁）

```
▾ Linked Folders（3）                                        [Add Linked Folder]
              circuits
                 │ 參考電路與 BOM
    specs ──── demo ──── shared-lib ★
  客戶規格書          共用工具與規則…
  circuits    C:\work\circuits     參考電路與 BOM          ☐ CLAUDE.md  ⋯
  shared-lib  C:\work\shared-lib   共用工具與規則…          ☑ CLAUDE.md  ⋯
──────────────────────────────────────────────────────────────────────────
▾ Todos（2）  另有 1 個已結束                              [New Todo] [Open Todos]
  2026-12-19（逾期 1 天）  寄樣品給客戶   [Open]          [New Session] [Make Task]
  2026-12-21（1 天後）     量測電源漣波   [Open] Task：電路檢查     [Open Session]
──────────────────────────────────────────────────────────────────────────
Tasks                                          [New Task] [New Session（未歸類）]
┌ Keel 規則提示列（CLAUDE.md 沒有規則時才出現）                              ┐
▾ 電路檢查   [Active]  一句話 summary        2026-12-17  2 sessions [New Session] ⋯
    目標                                                         [Open File]
    檢查 main PCB 電源樹與濾波電路
    現況與結論（太長時框內捲動）
    Sessions（2）
    ▾ 12-17 10:05  濾波器截止頻率確認                               [Resume]
        - R = 10 kΩ、C = 10 nF → fc ≈ 1.6 kHz
    ▸ 12-10 14:20  電源樹檢查                                       [Go to]
▸ Done（1）
```

- Task 依最後更新日期排序，`Done` 的收在最下面可收合的區塊。
- 點 Task 列展開；點 session 列看它的紀錄。
- `Resume`：session 已關閉時接續；`Go to`：還開著時切過去。
- 最上面是關聯資料夾（可收合），見[關聯資料夾](#關聯資料夾)。
- 接著是這個專案的待辦（可收合），只列進行中與等回覆的；點一列到 Todo 頁面看詳細，見[Todo（待辦）](#todo待辦)。

---

## 常用操作

### Task

| 想做的事 | 操作 |
|---|---|
| 建立 | `New Task` → 名稱＋目標（目標可留空）→ `Create`（Ctrl+Enter）。名稱不能空白、不能含 `\ / : * ? " < > \|`，也不能是保留名稱 `_index` |
| 改目標 | `⋯` → `Edit Goal`。目標由你決定，Claude 只能提議、等你確認才寫入 |
| 改狀態 | 點狀態標籤 → `Active` / `Paused` / `Done`。Claude 也會在得出結論時更新 |
| 看完整進度檔 | 展開 → `Open File`（用 VS Code 開） |
| 刪除 | `⋯` → `Delete`。有執行中的 session 時會擋下；只有 commit 過的才救得回來。**做完的 Task 改成 `Done`，不要刪** |

### Session

| 想做的事 | 操作 |
|---|---|
| 在 Task 底下開新 session | Task 列的 `New Session`。Claude 會先讀進度檔並說明現況 |
| 不屬於任何 Task 的對話 | `New Session（未歸類）`、分頁列的 `+`、Toolbar 的 `New Session`，或 Task 清單最下面「未歸類」的 `New Session`。紀錄先寫在 `tasks/未歸類.md`；`End Session` 時 Claude 建議把這段搬到哪個 Task（或開新 Task、留在未歸類），你確認後整段搬過去。沒寫任何紀錄的 session，關閉時 Keel 會把它的空標題刪掉 |
| 接續舊 session | 展開 Task → 該 session 的 `Resume`（`claude --resume <UUID>`）。session 依最後活動排序，時間顯示「開始時間 → 最後日期」。transcript 只在原本那台電腦上，換電腦接不回來 |
| 存檔（不關閉） | `Commit & Push` |
| 結束 | `End Session` → 看完回報 → `Close Session` |

### Session 狀態

| 狀態 | 意思 | 顯示 |
|---|---|---|
| `Working` | Claude 正在處理（思考、執行工具、輸出回答） | 藍色 |
| `Needs you` | Claude 停下來等你：回答完畢、等你核准權限、問你問題，或剛開還沒送 prompt | 黃色（醒目） |
| `Ended` | `claude` 已退出 | 空心圓點、分頁斜體，不列入統計 |

- 在 Project Panel 看哪張卡片有 `Needs you`，就知道哪個專案輪到你。
- 判斷方式是讀 Claude Code 設定的 terminal 標題（開頭 `✳` ＝ 等你，旋轉符號＝工作中）。這是實測觀察到的行為、官方文件沒寫，Claude Code 改版可能讓它失效；失效時通常會一直顯示 `Working`。
- Claude Code 有官方的狀態協定 OSC 7501，但在 Windows 的 ConPTY 下 Keel 無法完成它的支援偵測，所以沒用（細節見 Task「Session 狀態顯示」）。

### `Commit & Push` 與 `End Session` 做了什麼

Keel 不自己跑 git，而是把一段固定格式的指令貼進 session，由 Claude 執行（指令內容在 `src/tasks.js` 的 `commitPrompt`／`endPrompt`）：

1. 更新進度檔：現況與結論、本 session 的紀錄與一句話標題、frontmatter。未歸類的 session：更新 `tasks/未歸類.md` 裡自己的紀錄；`End Session` 先建議搬到哪個 Task，等你確認才搬。從沒有指定 Task 的待辦開的 session：寫回待辦檔的處理紀錄與狀態。
2. commit **所有**未 commit 的變更（訊息由 Claude 依內容撰寫），再 push 到目前分支的遠端。
3. 不是 git repo、沒有遠端、push 失敗時停下來說明。**不會** force push、改寫歷史、自行建遠端或分支。
4. 回報 commit hash 與 push 結果（`End Session` 另附下次的下一步）。

> 因為是「所有變更」，按之前先確認工作區沒有不想 commit 的檔案。

### Composer 小技巧

- Claude 有開 bracketed paste 時，整段以「貼上」送出，換行不會被當成送出；最後 Keel 自動補一個 Enter。Enter 會等 terminal 安靜 0.3 秒（Claude Code 處理完貼上，例如圖片路徑轉附件）再送，Claude 正在輸出時最多等 3 秒。萬一還是停在輸入框，點 terminal 按 Enter。
- 貼上圖片：存成 `%TEMP%\keel-images\img-<時間>.png`，把路徑插入游標處。
- 拖入檔案：插入原始路徑（含空白時加引號）；從瀏覽器拖來、沒有本機路徑的圖片會先存成暫存檔。

### Keel 規則

專案的 `CLAUDE.md` 沒有 Keel 規則時，Project View 上方出現提示列：

| 按鈕 | 作用 |
|---|---|
| `Preview` | 先看要加入的內容 |
| `Add to CLAUDE.md` | 加在檔尾；沒有 `CLAUDE.md` 就建立一個 |
| `Update CLAUDE.md` | 規則改版時出現，只改寫標記之間 |
| `Don't Ask Again` | 這個專案不再提示（目前沒有介面可以取消，要改 `projects.json` 的 `noRules`） |

規則用 `<!-- keel:start … -->`／`<!-- keel:end -->` 包住，Keel 只動這兩個標記之間。目的是讓**不透過 Keel、直接開 `claude`** 時，Claude 也知道要讀 `tasks/_index.md`、照格式寫進度檔。想停用就把整段刪掉。開始標記帶規則版本號（例如 `v2`）：專案裡的規則比你用的 Keel 新時，提示列只會建議更新 Keel，不會提供覆寫。

### 關聯資料夾

專案會用到的其他資料夾（參考資料、共用程式庫…）。加入後，這個專案的 Claude 就能讀寫那些資料夾，不會每次都問權限。

| 想做的事 | 操作 |
|---|---|
| 加入 | `Add Linked Folder` → 選資料夾 → 填描述，要不要載入它的 `CLAUDE.md` → `Add` |
| 改描述或路徑 | 清單列的 `⋯` → `Edit` |
| 載入／不載入它的 `CLAUDE.md` | 勾清單列的 `CLAUDE.md`（資料夾裡沒有 `CLAUDE.md` 時不能勾） |
| 移除 | `⋯` → `Remove`。只移除關聯，不刪資料夾 |
| 找到某個資料夾在清單哪一列 | 點資料夾圖上的節點 |

- 路徑寫進專案的 `.claude/settings.local.json`（`permissions.additionalDirectories`），**直接開 `claude` 也有效**。這個檔案不該進 git：第一次寫入時，若它沒被 git 排除，Keel 會問你要不要加進 `.gitignore`；已經被 git 追蹤的話 Keel 不寫入，請先 `git rm --cached .claude/settings.local.json`。
- 檔案裡原本就有的路徑（不是 Keel 加的）也會列出來，描述空白，可以用 `Edit` 補上。
- 載入 `CLAUDE.md` 只對 **Keel 開的 session** 有效：Keel 開 session 時另外用 `--add-dir` 帶入這些資料夾，並設 `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1`（[memory](https://code.claude.com/docs/en/memory.md#load-from-additional-directories)）。
- 變更只對之後開的 session 生效；有開著的 session 時，區塊上方會提示要重開。

### Todo（待辦）

不需要排時程的零散工作（聯絡廠商、送請購單、檢查測試異常…）。每筆一份 Markdown 檔，放在專案的 `todos/`；不屬於任何專案的放**統一 Todo 專案**（在 [Settings](#settings) 指定的一般 Keel 專案）。

| 想做的事 | 操作 |
|---|---|
| 看所有待辦 | Project Panel 或 Sidebar 的 `Todos`。上方是統計（`Open`、`Overdue`、`Due in 7 Days`），清單依期限分組：Overdue、Today、Next 7 Days（明天到第 7 天）、Later、Report When Done、No Due Date |
| 找待辦 | Search：**同時搜尋進行中與已結束的**，範圍是標題、說明、標籤、交辦人、類型、專案、處理紀錄與日期（輸入 `2026-03` 找那個月建立、到期或結束的）；多個字用空白隔開表示都要符合。也可依類型、份量、標籤、交辦人篩選，或直接點清單上的標籤（再點一次取消） |
| 新增的視窗 | 按任何一個 `New Todo`（右側面板、Todo 頁面、Project View）會打開**獨立的 New Todo 小視窗**，永遠在最上層，不會離開目前的 session。打到一半要先做別的：按 ✕ 或 Esc 收起來，內容保留，再按 `New Todo` 叫回來。`Create` 存檔並關掉，`Cancel` 丟掉內容並關掉 |
| 新增（手動） | `New Todo` → 填標題、專案（預設統一 Todo 專案）與 Task、類型、份量、期限、交辦人、標籤（逗號分隔；存檔後 Claude 會在背景補充：你填的保留，只補漏掉的，補到總共 4 個）、連結（一行一個）、說明 → `Create`（Ctrl+Enter） |
| 新增（一句話） | `New Todo` 最上方的「一句話」輸入一句話（例如「王經理說下週三前要跟板廠確認 A 板交期，有點麻煩」）→ Enter 或 `Fill with Claude`。約 5 秒後 Claude 填好標題、交辦人、期限、份量、類型、標籤，原句放進說明；專案不會改。確認後再按 `Create` |
| 看詳細、加處理紀錄 | 點一列展開；底下輸入框 Enter 新增一筆 `- 日期：內容` |
| 改狀態 | 點狀態標籤：`Open`、`Waiting`（等回覆）、`Done`、`Cancelled` |
| 修改 | 展開後 `Edit`（專案建立後不能改） |
| 開連結、附件資料夾 | 展開後點連結（網址用瀏覽器、路徑用系統預設程式）；`Attachments` 開 `todos/<檔名>/`，不存在時按 `Create Attachments Folder` 建立 |
| 回顧做完的 | `Done` 分頁：完成與取消的，最近結束的在前；可選期間（This Month、Last Month、Last 3 Months、This Year、All Time），上方顯示這段期間完成、取消各幾筆與各類型完成數 |
| 刪除 | 展開後 `Delete`。會先警告：待辦檔與附件資料夾 `todos/<檔名>/` 一起刪除，只有 commit 進 git 過才救得回來。只是不做了建議改成 `Cancelled` |
| 開 session 處理 | 屬於 Task 的按 `Open Session`；沒有 Task 的按 `New Session` 或 `Make Task`（用標題建 Task、說明當目標）。Claude 會先讀待辦檔，處理重點寫回處理紀錄、等回覆改 `waiting`、做完改 `done`。沒有 Task 的 `New Session`：Keel 在處理紀錄記一行 `Keel 開 session <UUID>`，紀錄以待辦檔為準，不寫進「未歸類」 |

- 「一句話」是在背景執行你本機的 `claude -p`（Haiku），**只用你自己的訂閱登入**：Keel 呼叫時移除 `ANTHROPIC_API_KEY`，用量算進訂閱額度，不另外計費；也不會把你的 `CLAUDE.md` 送出去。
- 統一 Todo 專案還沒設定時，Todo 頁面上方會提示，可直接 `Use Default`（`文件\Keel Todo`）或 `Choose Folder`。
- Claude 在 session 裡改了待辦檔，Todo 頁面不會自動更新，按 `Refresh`。
- 不需要 session 的提醒類（採購、申請料號…）不按 session 按鈕即可。

### Review（回顧）

每週報告「上週做了什麼」用。Project Panel 右上角或 Sidebar 的 `Review`。

| 想做的事 | 操作 |
|---|---|
| 看近一個月做了什麼 | 列出近 30 天所有專案（含統一 Todo 專案）的 session 紀錄與待辦，從今天往回每 7 天一組、新的在上。每項標來源：`Task`、`未歸類`、`Todo` |
| 看某一項的紀錄 | 點一列展開。session 依紀錄裡的 `#### 日期` 拆開，跨兩組的兩組都會出現（各自只顯示那幾天）；待辦顯示處理紀錄、建立與結束 |
| 開資料夾、檔案、session | `Folder` 開專案資料夾；`Progress File`／`Todo File` 用 VS Code 開進度檔或待辦檔；`Resume` 接續那個 session（已開著就是 `Go to`）。待辦接續 Keel 在處理紀錄記下的最後一個 session |
| 寫週報 | 每組的 `Copy Markdown` 複製那 7 天；右上角 `Copy All Markdown` 複製整個月 |

- 純讀檔整理，不呼叫 Claude、不花 token。資料是按 `Review` 或 `Refresh` 當下讀的。
- 沒有 `#### 日期` 小標題的舊紀錄算在 session 開始那天；沒有任何紀錄的 session 不列。

### Settings

視窗最上方選單列的 `Settings`（任何畫面都能開；Todo 頁面的 `Settings` 會直接捲到 Todo 區塊）。改了就自動儲存，沒有 Save 按鈕；不合法的值會顯示錯誤並還原。

| 區塊 | 項目 |
|---|---|
| General | 期限提醒天數（預設 3）：右側面板的 `Reminders` 列出逾期與這麼多天內到期的項目 |
| Remote | 遠端操作的時限（小時，預設 12，範圍 1～72）：開啟後超過這麼久自動失效；只影響之後開的 Remote |
| Todo | 統一 Todo 專案：`Use Default` 使用預設位置 `文件\Keel Todo`（Keel 更新時不會被刪），或 `Choose Folder` 自己選（資料夾沒有 `CLAUDE.md` 時 Keel 建一份並加進 Project Panel）；類型清單（一行一個，`New Todo` 的下拉選單與一句話建立都只用這份） |

### 遠端操作（Remote）

讓手機或其他電腦用瀏覽器操作某一個 session，不用裝 App、不用登入帳號。適合讓 Claude 跑長時間的工作、人離開電腦時查看與回應。

**事前準備**：安裝 `cloudflared`（`winget install --id Cloudflare.cloudflared -e`，免 Cloudflare 帳號）。沒裝時按 `Remote` 會顯示這行指令。

**使用方式**
1. 在 session 分頁按上方 toolbar 的 `Remote`，等它建立對外連線。新的連結要等 DNS 生效才連得到（通常十幾秒，慢的時候一分鐘以上），Keel 會先自己確認連得到才顯示 QR code；等超過 90 秒會照樣顯示，並提示「連結可能還要一點時間才連得上」，這時手機打不開就稍等再試。
2. 面板顯示 QR code、PIN、連結與有效時間。手機掃 QR code（或把連結傳給自己），輸入 PIN。
3. 手機畫面：上方狀態列（`A−`／`A+` 調字的大小）、中間 terminal、下方快捷按鈕與輸入框。
   - 輸入框打字按 `Send` 送出（跟 Composer 一樣，多行會整段貼上再按 Enter）。
   - `Esc` 中斷 Claude／關閉選單；`↑`／`↓` 移動選項；`Tab` 接受輸入列的建議；`Del` 刪掉輸入列游標前一個字；`Enter` 確認。
   - 在 terminal 上用手指往下拉，可以捲回較早的內容。
4. 關掉面板（`Close`）不會停止遠端；按 `Stop Remote` 才停止。

**開著時**：toolbar 的按鈕變成橘色 `Remote ●`；分頁上有 `Remote`（橘＝等待裝置）或 `Remote · 連線中`（綠）標籤，點一下打開面板。面板列出連線紀錄（時間、事件、IP），Keel 關閉後不保留。

**手機連著時 terminal 用手機的寬度**：同一個 session 只有一種寬度，所以手機連上後 terminal 改成手機的大小（Claude Code 照手機寬度排版），Keel 上的畫面暫時變窄；手機離開就恢復。

**斷線與重新整理**：手機切到別的分頁、睡眠或重新整理，連線會中斷，回來後自動接回（狀態列顯示 `Reconnecting…`），不用再輸入 PIN，畫面會補回來。

**什麼時候失效**：按 `Stop Remote`、session 結束或關閉、Keel 關閉、超過時限（`Settings` 的 `Remote`，預設 12 小時）、對外連線中斷、PIN 連錯 5 次。失效後在 Keel 重新按 `Remote`（會換新的連結與 PIN）。

**安全**
- 連結含一長串隨機碼，另需 6 位數 PIN；同時只允許一台裝置（另一台要輸入 PIN 時會被拒絕）。
- Keel 的伺服器只開在本機（127.0.0.1），對外一律經 Cloudflare Quick Tunnel；傳輸經過 Cloudflare，Cloudflare 技術上看得到內容。
- 連結不要貼到公開的地方。從 LINE 點開會自動改用手機的瀏覽器（LINE 內建瀏覽器的字型會讓排版跑掉）。

### 把資訊交給其他 session

| 情況 | 做法 |
|---|---|
| 同一個 Task 的另一個 session | 兩邊讀同一份進度檔；A 寫進結論後，請 B「重讀進度檔」 |
| 對方 session 開著（可跨專案） | 用 Claude Code 內建的 session 傳訊息：請 Claude「列出目前開著的 session，告訴 ○○ 那個…」（在 Keel 裡尚未實測） |
| 對方沒開 | 請 Claude 把交代事項寫進對方專案的進度檔「現況與結論」，對方下次開 session 會先讀到 |

### 多個 GitHub 帳號

`Commit & Push` 用的是這台電腦目前的 git 認證（例如 `gh auth setup-git` 設定的帳號）。專案屬於另一個帳號時 push 會被拒絕，Claude 會停下來說明；先 `gh auth switch -u <帳號>` 再按一次。

---

## 資料存在哪裡

| 資料 | 位置 | 進 git？ | 換電腦會跟著走？ |
|---|---|---|---|
| Task 進度檔 | `<專案>/tasks/<Task 名稱>.md` | 是 | 是（隨專案同步） |
| Task 附件（選用） | `<專案>/tasks/<Task 名稱>/` | 是 | 是 |
| Task 總覽 | `<專案>/tasks/_index.md` | **否**（`tasks/.gitignore` 排除），Keel 自動產生 | Keel 打開專案時重新產生 |
| 待辦 | `<專案>/todos/<建立日期>-<標題>.md`（不屬於專案的在統一 Todo 專案的 `todos/`） | 是 | 是 |
| 待辦附件（選用） | `<專案>/todos/<待辦檔名>/` | 是 | 是 |
| Keel 規則 | `<專案>/CLAUDE.md` 的標記區塊 | 是 | 是 |
| 設定（提醒天數、統一 Todo 專案、類型清單） | `<userData>/settings.json`（Windows 為 `%APPDATA%\keel\settings.json`） | — | 否 |
| 專案清單（手動加入、隱藏、`noRules`）、關聯資料夾的描述與是否載入 `CLAUDE.md`（`linked`） | `<userData>/projects.json`（Windows 為 `%APPDATA%\keel\projects.json`） | — | 否 |
| 關聯資料夾的路徑 | `<專案>/.claude/settings.local.json` 的 `permissions.additionalDirectories` | **否**（Keel 確認它被排除才寫入） | 否 |
| Session 對話（transcript） | `~/.claude/projects/<專案>/<UUID>.jsonl`（Claude Code 管理） | — | 否 |
| Composer 貼上的圖片 | `%TEMP%\keel-images\` | — | 否 |

### 進度檔格式

```markdown
---
type: task
status: Active          # Active | Paused | Done
summary: 一句話現況
created: 2026-12-17
updated: 2026-12-17
---
# <Task 名稱>

## 目標
<使用者決定>

## 現況與結論
<整段改寫，只放最新狀態>

## 紀錄
### 2026-12-17 10:05 · session <UUID> · 濾波器截止頻率確認
#### 2026-12-17
- 做了什麼：模擬三種截止頻率
- 決定：取 1 kHz。理由：…；考慮過：2 kHz（雜訊過大）
- 參考：datasheet p.12
```

- 「紀錄」只往下新增；每個 session 一段，標題由 Keel 開 session 時寫入日期與 UUID，Claude 再補上一句話標題。
- session 底下每天第一筆紀錄前有 `#### 日期` 小標題（Project View 展開紀錄時顯示成小標），每筆以 `做了什麼：`、`決定：`、`結論：`、`驗證：`、`參考：` 開頭。session 中產出的分析文件開頭有 `type: doc` 的 frontmatter。這些是為了之後的 Wiki 能快速找到出處，完整規範見 [`docs/glossary.md`](glossary.md)「Keel 文件格式」。
- Session 與 Task 的對應就記在這些標題裡，Keel 沒有另外的資料庫。

### 待辦檔格式

```markdown
---
type: todo
title: 聯絡板廠確認交期
status: open            # open | waiting | done | cancelled
assignee: 王經理         # 交辦人
due: 2026-12-25         # 日期，或 report（做完回報），可留空
effort: normal          # easy | normal | hard
category: 聯絡回報       # 類型，Settings 的清單
task: 電路檢查           # 選填，這個專案的 Task
tags: [PCB, 板廠]
links:
  - https://...
created: 2026-12-20
updated: 2026-12-20
closed:                 # 完成或取消的日期
---

## 說明

問 A 板交期

## 處理紀錄

- 2026-12-21：已寄信給板廠，等回覆
```

- 屬於哪個專案由檔案放在哪裡決定；檔名不隨標題修改而改。完整規範見 [`docs/glossary.md`](glossary.md)「Todo」。Keel 規則（v3 起，目前 v4）也寫了這個格式，直接開 `claude` 時 Claude 一樣照格式讀寫。

---

## 架構

### 技術組成

| 套件 | 角色 |
|---|---|
| Electron 45 | 桌面應用框架（主程序＋畫面） |
| node-pty 1.1 | 在背景開 pseudo terminal 執行 `claude.exe`（Windows 用內附的預先編譯版，不需編譯工具） |
| @xterm/xterm 6 ＋ addon-fit | 畫面上的 terminal 元件與自動調整大小 |
| yaml 2.9 | 讀寫待辦檔的 frontmatter（清單欄位、保留註解） |
| ws 8 ＋ qrcode 1.5 | 遠端操作：本機 WebSocket 伺服器、連結的 QR code |
| @xterm/addon-serialize | 遠端操作：手機連入時取 Keel 畫面上 terminal 的快照 |
| cloudflared（外部程式） | 遠端操作：Cloudflare Quick Tunnel，使用者自行安裝 |

畫面是純 HTML／CSS／JavaScript，沒有前端框架、沒有打包步驟。

### 程序與檔案

```
┌─────────────── 主程序（Node.js） ───────────────┐      ┌──────── 畫面（renderer） ────────┐
│ src/main.js      視窗、選單、IPC、pty 管理       │      │ src/renderer/index.html          │
│ src/projects.js  專案清單（ProjectStore）        │ IPC  │ src/renderer/renderer.js         │
│ src/tasks.js     進度檔讀寫、_index、監看、提示詞 │◄────►│ src/renderer/style.css           │
│ src/rules.js     CLAUDE.md 的 Keel 規則         │      │ 只能呼叫 window.keel.*           │
│ src/linked.js    關聯資料夾（settings.local）    │      │ src/renderer/shared.js（共用）   │
│ src/todos.js     待辦讀寫、分組、一句話 prompt   │      │ src/renderer/todo-window.*      │
│ src/settings.js  settings.json、統一 Todo 專案   │      │  （New Todo 小視窗）             │
└──────────────────────────────────────────────────┘      └──────────────────────────────────┘
                        ▲ src/preload.js：contextBridge 只開放 window.keel 這組 API
```

- **安全設定**：`contextIsolation: true`、`nodeIntegration: false`；畫面碰不到 Node.js，只能透過 `preload.js` 開放的 `window.keel`。CSP 只允許本機資源。
- **一個 session ＝ 一個 pty**：主程序用遞增的數字 id 管理 pty；畫面用同一個 id 對應 xterm 實例與分頁。

| 檔案 | 主要內容 |
|---|---|
| `src/main.js` | `findClaude()` 從 PATH 找 `claude.exe`；`claudeArgs()` 組啟動參數；所有 IPC handler；`Version`／`Settings` 選單；New Todo 小視窗（`openTodoWindow`，✕ 只隱藏）；`askClaude`（背景跑 `claude -p`）、`autoTag` |
| `src/projects.js` | `ProjectStore`：合併 `~/.claude/projects` 掃描結果（讀每個資料夾最新 jsonl 前 256 KB 的 `cwd`，只留有 `CLAUDE.md` 的）與手動加入的專案 |
| `src/tasks.js` | `parseTask`（frontmatter、目標、現況與結論、session 標題與紀錄、最後日期與排序）、`createTask`／`setGoal`／`setStatus`／`deleteTask`／`appendSession`、「未歸類」Task（`ensureUnassigned`、`removeEmptySession`）、`writeIndex`、`watchTasks`、`taskPrompt`／`unassignedPrompt`／`commitPrompt`／`endPrompt` |
| `src/review.js` | Review 頁面：`weekRanges`（從今天往回每 7 天一組）、`splitDays`（session 紀錄依日期小標題拆開）、`buildReview`（分組、排序、Markdown） |
| `src/rules.js` | `rulesStatus`（`missing-file`／`missing`／`outdated`／`ok`）、`applyRules`（保留 CRLF、只改標記之間） |
| `src/linked.js` | 讀寫 `.claude/settings.local.json` 的 `additionalDirectories`（其他設定原樣保留、JSON 壞掉不覆寫）、`folderInfo`、`gitState`（`no-git`／`ignored`／`tracked`／`untracked`）、`ignoreSettings` |
| `src/todos.js` | `parseTodo`、`readTodos`／`readAllTodos`、`createTodo`／`updateTodo`／`addLog`／`deleteTodo`、`groupByDue`／`summarize`／`reminders`／`doneTodos`、`sessionPrompt`（從待辦開 session 的初始 prompt）、`sessionRules`／`sessionLog`／`logSessions`（沒有指定 Task 的待辦開的 session：系統提示、處理紀錄裡的 session UUID）、`parsePrompt`／`parseSchema`／`normalizeParsed`（一句話建立）、`tagPrompt`／`tagSchema`／`normalizeTags`（補標籤） |
| `src/settings.js` | `SettingsStore`（預設值、檢查、寫回 `settings.json`）、`prepareTodoProject`（沒有 `CLAUDE.md` 就建一份） |
| `src/remote.js` | `RemoteSession`：遠端操作的本機伺服器（只綁 127.0.0.1）、token＋PIN、單一裝置、Origin 檢查、時限、心跳、resume key、快照後轉送；`pageFiles()` 列出手機網頁的檔案 |
| `src/tunnel.js` | `findCloudflared`（PATH → winget 預設位置）、`startTunnel`（啟動 Quick Tunnel、從 stderr 或 `/quicktunnel` 取網址） |
| `src/remote/` | 手機網頁（`index.html`、`style.css`、`remote.js`）：PIN、xterm.js＋addon-fit 依手機算大小、快捷按鈕、觸控捲動（Claude Code 全螢幕模式時送 SGR 滑鼠滾輪）、自動接回 |
| `src/renderer/renderer.js` | Project Panel、右側面板（期限提醒與待辦）、Settings、Todo 頁面（Edit 表單）、Review 頁面、Sidebar、分頁、Project View（含關聯資料夾的清單、表單與 SVG 資料夾圖、Todos 區塊）、session 建立與關閉、Composer、Splitter |
| `src/renderer/shared.js` | 主視窗與小視窗共用：`el`、`button`、待辦顯示文字、`buildTodoForm`（New Todo／Edit 表單，含一句話建立） |
| `src/renderer/todo-window.html`／`.js` | New Todo 小視窗：讀一次 `listTodos()` 後顯示表單；`Create`／`Cancel` 通知主程序關掉，Esc 只隱藏 |

### IPC 一覽

| 頻道 | 方向 | 用途 |
|---|---|---|
| `projects:list` / `add` / `remove` | 畫面 → 主程序 | 專案清單 |
| `tasks:list` | 畫面 → 主程序 | 讀 Task 清單；同時開始監看 `tasks/`、重新產生 `_index.md` |
| `tasks:create` / `setGoal` / `setStatus` / `delete` | 畫面 → 主程序 | 寫進度檔，回傳 `{ ok, error }` |
| `review:get` | 畫面 → 主程序 | Review 頁面的資料：近 30 天的分組、項目與 Markdown |
| `tasks:open` | 畫面 → 主程序 | 用 VS Code 開進度檔 |
| `tasks:prompt` | 畫面 → 主程序 | 取得 `Commit & Push`／`End Session` 指令文字 |
| `rules:status` / `apply` / `skip` | 畫面 → 主程序 | Keel 規則 |
| `linked:list` / `pick` / `info` | 畫面 → 主程序 | 關聯資料夾清單、選資料夾視窗、資料夾是否存在與有無 `CLAUDE.md` |
| `linked:save` / `setLoad` / `remove` / `ignore` | 畫面 → 主程序 | 寫入關聯資料夾，回傳 `{ ok, error }`；`settings.local.json` 未被 git 排除時回傳 `needIgnore`，畫面問過使用者再呼叫 `linked:ignore` |
| `settings:get` / `update` / `pickTodoProject` | 畫面 → 主程序 | 讀寫 `settings.json`；選統一 Todo 專案的資料夾 |
| `todos:list` / `project` | 畫面 → 主程序 | 所有待辦（分組、統計、期限提醒、Done；Todo 頁面與右側面板共用）、單一專案的待辦 |
| `todos:create` / `update` / `addLog` | 畫面 → 主程序 | 寫待辦檔，回傳 `{ ok, error }` |
| `todos:open` / `attachments` / `openLink` | 畫面 → 主程序 | VS Code 開待辦檔、開附件資料夾、開連結 |
| `todos:delete` | 畫面 → 主程序 | 刪除待辦檔與附件資料夾 |
| `todoWindow:open` / `hide` / `done` | 畫面 → 主程序 | 打開（或叫出）New Todo 小視窗、收起來、`Create`／`Cancel` 後關掉 |
| `todos:parse` | 畫面 → 主程序 | 一句話建立：背景跑 `claude -p`，回傳欄位 |
| `session:start` / `session:kill` | 畫面 → 主程序 | 建立／結束 pty |
| `pty:input` / `pty:resize` | 畫面 → 主程序（單向） | 鍵盤輸入、視窗大小 |
| `pty:data` / `pty:exit` | 主程序 → 畫面 | terminal 輸出、`claude` 結束 |
| `tasks:changed` | 主程序 → 畫面 | 進度檔有變動，重繪 Project View |
| `menu:settings` | 主程序 → 畫面 | 選單列的 `Settings` 被按下，打開設定頁面 |
| `todos:changed` | 主程序 → 畫面 | 小視窗建立了待辦（帶 `created`、`tagging`）或背景補好標籤，主視窗重讀 |
| `image:save` / `folder:reveal` | 畫面 → 主程序 | 存貼上的圖片、在檔案總管開啟 |
| `remote:start` / `info` / `stop` | 畫面 → 主程序 | 開啟遠端（啟動本機伺服器與 Quick Tunnel，回傳連結、QR code、PIN）、查詢、停止 |
| `remote:changed` | 主程序 → 畫面 | 遠端狀態、連線紀錄變了，或已停止（`null`） |
| `remote:size` | 主程序 → 畫面 | 手機連上（手機的大小）／離開（恢復的大小），畫面上的 terminal 跟著改 |
| `remote:snapshot` | 雙向 | 主程序要快照 → 畫面回傳 `@xterm/addon-serialize` 的結果（最近 3000 行） |

### Session 怎麼啟動

`session:start` 依 `mode` 組出 `claude` 的參數（見 `claudeArgs()`），參數依據 [CLI reference](https://code.claude.com/docs/en/cli-reference.md)：

| 情況 | 參數 |
|---|---|
| Task 底下的新 session | Keel 先產生 UUID 並寫入進度檔的 session 標題，再執行 `claude --session-id <UUID> --name <Task> --append-system-prompt <進度檔規則> "<請先讀進度檔並說明現況>"` |
| 未歸類 session | Keel 先確保 `tasks/未歸類.md` 存在並寫入 session 標題，再執行 `claude --session-id <UUID> --append-system-prompt <未歸類規則>`；session 關閉時標題底下沒有紀錄就刪掉標題 |
| 從待辦開，有 Task | 同 Task 底下的新 session，初始 prompt 換成「先讀 `todos/<檔名>.md`、處理紀錄與狀態怎麼寫回」（`sessionPrompt`） |
| 從待辦開，沒有 Task | Keel 先在待辦的處理紀錄記 `Keel 開 session <UUID>`，再執行 `claude --session-id <UUID> --append-system-prompt <待辦規則> "<sessionPrompt>"`；不寫進「未歸類」 |
| `Resume` | `claude --resume <UUID>`；屬於 Task（含未歸類）或待辦時再加一次 `--append-system-prompt <規則>`，讓規則改版前開的 session 也拿到新規則 |

有勾載入 `CLAUDE.md` 的關聯資料夾時，參數最前面再加上每個資料夾的 `--add-dir <路徑>`（`--add-dir` 可接多個值，放最前面才不會吃掉最後的初始 prompt），並只為這個 session 設 `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1`。

直接執行 `claude.exe`（不經 PowerShell），所以 `claude` 結束時分頁就標成已結束。

一句話建立（`todos:parse`）不開 session，另外背景執行一次：`claude -p --output-format json --json-schema <schema> --tools "" --no-session-persistence --setting-sources "" --model haiku --system-prompt <prompt> "<一句話>"`，cwd 為系統暫存資料夾、移除 `ANTHROPIC_API_KEY`、90 秒逾時，結果取 `structured_output` 再用 `normalizeParsed` 檢查（[headless](https://code.claude.com/docs/en/headless.md)、[CLI reference](https://code.claude.com/docs/en/cli-reference.md)）。

### 進度檔的資料流

```
New Session ──► appendSession() 寫入 session 標題 ──► claude 依系統提示讀寫進度檔
                                                          │
                          fs.watch(tasks/)，300 ms 內合併 ◄┘
                                   │
                    writeIndex() 重新產生 _index.md ──► tasks:changed ──► Project View 重繪
```

- 監看會忽略 `_index.md` 本身，避免自己寫檔又觸發自己。
- 使用者正在 New Task／Edit Goal 表單打字時，畫面不重繪，以免清掉輸入。

### 為什麼這樣設計（摘要）

| 決定 | 理由 |
|---|---|
| 內嵌 terminal 跑 `claude`，不用 Agent SDK | 保留 Claude Code 全部功能；用使用者自己的登入，Keel 不代為登入 |
| 長期紀錄放進度檔，不靠 transcript | transcript 會過期、會被壓縮，也不跟著專案走 |
| git 交給 Claude，Keel 不自己跑 | commit 訊息要看懂內容；出錯時 Claude 能說明 |
| 不用 `SessionEnd` hook 收尾 | 預設 timeout 只有 1.5 秒，不夠 Claude 整理進度檔 |
| `_index.md` 不進 git | 它是衍生檔；Keel 約 300 ms 後才重新產生，進 git 會包到舊版 |
| 改 `CLAUDE.md` 前先讓使用者看、按了才寫 | 那是使用者的檔案 |

完整紀錄見 README 的「試了什麼／結論」。

---

## 開發

- 執行：`npm start`。改了任何程式碼都要關掉 Keel 再重開（目前沒有重新整理的快捷鍵）。
- 語法檢查：`node --check src/<檔案>.js`。
- **測試**：`npm test`（Node 內建的 `node:test`，不需額外套件）。
  - `test/tasks.test.js`：進度檔讀寫、名稱檢查、session 標題與紀錄解析、狀態、Delete、`_index.md` 與 `.gitignore`、監看、各種提示詞。
  - `test/rules.test.js`：Keel 規則的加入、更新、保留 CRLF 與原內容。
  - `test/todos.test.js`：待辦檔建立（檔名、frontmatter）、欄位檢查、改狀態與 `closed`、說明、處理紀錄、分組與統計（7 天內）、提醒、Done 排序、session 與一句話建立的 prompt、結果檢查。
  - `test/settings.test.js`：設定預設值、寫回、不合法的值、統一 Todo 專案初始化。
  - `test/linked.test.js`：`settings.local.json` 的加入／改路徑／移除（保留其他設定、路徑大小寫與斜線視為相同、JSON 壞掉不覆寫）、`gitState` 與 `.gitignore`（需要 git）。
  - 每個測試都在自己的暫存資料夾操作，不碰真實專案。
  - 介面（`renderer.js`）目前沒有自動化測試；MVP 期間是用暫存 userData＋示範專案自動操作 Electron 並截圖人工檢查，那些腳本沒有進版控。
- 版本號與發版流程：見 [`../CLAUDE.md`](../CLAUDE.md) 的「發版」。`Version` 選單讀 `package.json`，與 git tag、`CHANGELOG.md` 一致。
- 規則與慣例：見 [`../CLAUDE.md`](../CLAUDE.md)（用詞照詞彙表、決策記進 README、安裝記進 `setup.md`、不寫入個人或機密資訊）。
- 修改提示詞（`taskPrompt`、`commitPrompt`、`endPrompt`、Keel 規則）後，已經開著的 session 不會自動拿到新版：新 session 與 `Resume` 才會；Keel 規則要按 `Update CLAUDE.md`。

---

## 已知限制

- 只在 Windows 11 驗證過；尚未打包成安裝檔（需要 Node.js，從原始碼執行）。
- `Don't Ask Again` 沒有介面可以取消。
- Session 間傳訊息在 Keel 裡還沒實測；分頁不顯示各 session 的收訊名稱（第二版）。
- 換電腦後無法 `Resume` 另一台電腦的 session（transcript 只在本機）。
- `Resume` 時再帶一次 `--append-system-prompt`，新規則是否取代 session 原本記錄的規則，尚未實測。
- Session 狀態靠 terminal 標題判斷（文件沒寫），Claude Code 改版可能失效；`Working` 與 `Needs you` 之外分不出「等核准」。
- 關聯資料夾改了之後，已開的 session 會不會自動讀到 `settings.local.json` 的變更，尚未實測（Keel 一律提示重開）。
- Todo 頁面與右側面板不監看 `todos/`：外部（例如 Claude 在 session 裡）改了待辦，回到 Keel 視窗時右側面板會自動重讀（最多 10 秒一次），Todo 頁面要按 `Refresh`；待辦建立後不能換專案。
- 一句話建立每次約 5 秒（`claude` 啟動加兩輪 API）；「第三方 app 在背景啟動使用者的 `claude -p`」符合法律頁「使用者以自己的訂閱登入未修改的 Claude Code」是推論，文件沒有逐字寫到，公開發佈前再確認（[legal-and-compliance](https://code.claude.com/docs/en/legal-and-compliance.md)）。
- 遠端操作：手機畫面是 terminal 的原樣（綁 terminal 寬度），不像 Claude Code 的 Remote Control 有自己的聊天介面（列為待釐清問題）；手機連著時 Keel 畫面變窄。觸控捲動在 Claude Code 全螢幕模式下送 SGR 滑鼠滾輪，是依 Claude Code 2.1.302 實測，改版可能失效。新的 trycloudflare 網址有時要等十幾秒才連得到。Quick Tunnel 官方定位為測試用、沒有 SLA。
- 第二版規劃：`Create Project` 範本、搜尋、Claude 建議 Task 名稱、顯示收訊名稱、打包成 `.exe`。
