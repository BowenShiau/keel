# Changelog

Keel 各版本的變更。格式參考 [Keep a Changelog](https://keepachangelog.com/zh-TW/1.1.0/)，版本號採用[語意化版本](https://semver.org/lang/zh-TW/)（1.0 之前：加功能升次版號，只修 bug 升修訂號）。

版本號在 `package.json` 的 `version`／`versionDate`，與 Keel `Version` 選單、git tag（`v<版本號>`）及本檔標題一致。

## [Unreleased]

## [0.3.4] - 2026-12-29

### 修正
- **Remote 掃 QR code 打不開**：新的連結要等一段時間（通常十幾秒，慢的時候一分鐘以上）才連得到，以前 QR code 一出來就掃常會打不開。現在 Keel 會先確認連結連得到才顯示 QR code；等超過 90 秒會照樣顯示並提示稍等再試。

## [0.3.3] - 2026-12-27

### 變更
- **Sidebar 收合改成細邊**：收起後不再整個消失，改成跟右側面板一樣的一條細邊，上面的黃色數字是所有專案 Needs you 的合計，按 `⟩` 展開；收合鍵改成 `⟨`。

## [0.3.2] - 2026-12-27

### 新增
- **Sidebar 可收合**：Session 畫面左上 `← Projects` 右邊的 `«` 把 Sidebar 整個收起來，terminal 變寬；收起後按 Toolbar 最左邊的 `»` 展開。關掉 Keel 再開會維持上次的收合／展開。

## [0.3.1] - 2026-12-21

### 新增
- **Review 頁面**：Project Panel 右上角或 Sidebar 的 `Review`，回顧近一個月所有專案的 session 紀錄與待辦，方便寫週報。從今天往回每 7 天一組、新的在上；每項標出來源（`Task`、`未歸類`、`Todo`），點一下展開紀錄，旁邊有 `Folder`、`Progress File`／`Todo File`、`Resume`。每組可 `Copy Markdown`，右上角 `Copy All Markdown` 複製整個月。只讀檔案，不花 Claude 的額度。
- **「未歸類」Task**：每個專案的 Task 清單最下面固定一個「未歸類」。從 Keel 開的未歸類 session，紀錄會寫在這裡，不會因為沒按 `End Session` 就什麼都沒留下；`End Session` 時 Claude 會建議把這段紀錄搬到哪個 Task（或開新 Task、留在未歸類），你確認後整段搬過去。沒寫任何紀錄的 session，關閉時自動清掉。「未歸類」狀態固定 Active、不能刪除。

### 變更
- **session 列表顯示最後日期**：Project View 展開 Task 後，每個 session 顯示「開始時間 → 最後日期」（例如 `2026-12-18 15:57 → 12-20`），並依最後活動排序，接著用好幾天的 session 會排在上面。
- **從待辦開的 session 記在待辦裡**：沒有指定 Task 的待辦按 `New Session` 時，Keel 會在處理紀錄記一行 session，`Commit & Push`／`End Session` 也寫回待辦檔；Review 頁面可以從待辦直接 `Resume` 那個 session。

### 修正
- Composer 按 Ctrl+Enter 有時文字進了 Claude 的輸入框卻沒送出（訊息裡有圖片路徑時較常見）。現在會等 Claude Code 處理完貼上再按 Enter。

## [0.3.0] - 2026-12-20

### 新增
- **Settings 頁面**：視窗最上方選單列的 `Settings`（在 `Version` 旁邊），任何畫面都能開。一個頁面依功能分區塊，改了就自動儲存（沒有 Save 按鈕），不合法的值會顯示錯誤並還原。
  - General：期限提醒天數（預設 3 天）。
  - Remote：遠端操作的時限（預設 12 小時）。
  - Todo：統一 Todo 專案的資料夾（`Use Default` 直接用預設的 `文件\Keel Todo`，或 `Choose Folder` 自己選；資料夾沒有 `CLAUDE.md` 時 Keel 會建一份並加進 Project Panel），以及待辦類型清單（一行一個）。
- **Todo 頁面**：Project Panel 右上角或 Sidebar 的 `Todos`，集中列出所有專案的待辦（存成各專案 `todos/` 底下的 Markdown 檔）。
  - 最上方顯示待辦總數、逾期、7 天內到期；清單依期限分組（Overdue、Today、Next 7 Days、Later、Report When Done、No Due Date）。
  - 搜尋同時找進行中與已完成的待辦，日期也搜得到（例如輸入 `2026-03`）；可依類型、份量、標籤、交辦人篩選，點清單上的標籤也能直接篩選。`Done` 分頁可選期間（本月、上月、近三個月、今年），並顯示這段期間完成幾筆、各類型多少，方便回顧。
  - `New Todo` 手動填表：專案與 Task、類型、份量、期限、交辦人、標籤、連結、說明。存檔後 Claude 會在背景補充標籤：你填的會保留，只補上漏掉的（優先沿用已有的標籤），讓之後用標籤篩選不容易漏。
  - `New Todo` 會打開一個獨立的小視窗，永遠在最上層，session 進行中也能隨手記一筆；打到一半按 ✕ 或 Esc 先收起來，內容會保留，再按 `New Todo` 叫回來。點一列展開可 `Edit`、改狀態、新增處理紀錄、開啟連結與附件資料夾、`Delete`（會先警告附件資料夾會一起刪除）。
  - 還沒設定統一 Todo 專案時，頁面上方會提示，可直接 `Use Default` 或 `Choose Folder`。
  - 從待辦開 session：屬於 Task 的按 `Open Session`；只屬於專案的可開未歸類 session（`New Session`），或 `Make Task` 升級成 Task 再開。Claude 會先讀待辦檔，處理紀錄與狀態也會寫回待辦。
  - Project View 新增 Todos 區塊，列出這個專案進行中的待辦與 session 按鈕；`New Todo` 預設為這個專案。
  - **一句話建立**：`New Todo` 表單最上方輸入一句話（例如「王經理說下週三前要跟板廠確認 A 板交期，有點麻煩」），按 `Fill with Claude`，Claude 會填好標題、交辦人、期限、份量、類型與標籤，確認後再按 `Create`。使用你本機的 Claude Code 與自己的訂閱登入（算進訂閱額度，不另外計費），每次約 5 秒；不用也可以手動填。
- **右側面板與期限提醒**：視窗最右邊新增一欄，所有畫面都看得到：上半 `Reminders` 列出逾期與即將到期（天數在 Settings 設定，預設 3 天）的待辦，下半是其他進行中的待辦，點一下直接打開該待辦；附 `New Todo`、`Open Todos`。可以收合成細邊（顯示提醒筆數，有逾期時變黃）。之後會一併顯示 Schedule 的期限。
- **遠端操作（`Remote`）**：session 上方的 `Remote` 讓手機或其他電腦用瀏覽器操作這個 session，不用裝 App、不用登入任何帳號。按下後會顯示連結、QR code 與 PIN；手機掃描、輸入 PIN 後即可看到 terminal 畫面，用輸入框與快捷按鈕（`Esc`／`↑`／`↓`／`Tab`／`Del`／`Enter`）操作。手機連著時 terminal 改用手機的寬度（字是正常大小，`A−`／`A+` 調整），電腦上的畫面暫時變窄，手機離開就恢復；手機不小心重新整理會自動接回，不用再輸入 PIN；從 LINE 點連結會改用手機的瀏覽器開啟。同時只允許一台裝置，PIN 錯 5 次連結就鎖住；session 結束、按 `Stop Remote`、關閉 Keel 或超過時限（Settings 的 `Remote`，預設 12 小時）就失效。開著時按鈕與分頁會標示，面板列出連線紀錄。需先安裝 `cloudflared`（`winget install --id Cloudflare.cloudflared -e`），連線經過 Cloudflare 的免費通道。

### 變更
- **進度檔格式更新**（為之後的 Wiki 搜尋做準備）：新建的 Task 檔 frontmatter 多了 `type: task` 與 `created`；Claude 寫紀錄時在每天第一筆前加 `#### 日期` 小標題，每筆以「做了什麼／決定／結論／驗證／參考」開頭，「決定」附理由與考慮過的方案；session 中產出的分析文件加上 `type: doc` 的 frontmatter。Project View 展開紀錄時，日期小標題顯示成小標。
- 既有專案會在 Project View 出現 `Update CLAUDE.md`，按下後套用新規則。
- **Keel 規則加上待辦格式**：`CLAUDE.md` 裡的 Keel 規則多一段待辦（Todo）說明，直接開 `claude` 時 Claude 也會照格式新增待辦、寫處理紀錄、改狀態。既有專案會出現 `Update CLAUDE.md`，按一次即可。
- **Keel 規則加上版本號**：`CLAUDE.md` 裡的規則開頭標記帶版本號。用舊版 Keel 打開被新版更新過的專案時，不再提示 `Update CLAUDE.md`（那會把規則降回舊版），改成提示「建議更新 Keel」。

### 修正
- session 上方的 `Commit & Push` 有時會自己消失、再出現的問題。

### 注意
- 從這版退回 0.2.0 時：0.2.0 沒有版本判斷，會對新規則顯示 `Update CLAUDE.md`，**不要按**，否則規則會改回舊格式；0.2.0 也會把紀錄裡的 `#### 日期` 照字面顯示。

## [0.2.0] - 2026-12-19

可以給別人試用的版本：新增安裝腳本（不需要 Git 或 GitHub 帳號），安裝方式見 [`docs/install.md`](docs/install.md)。

### 新增
- **關聯資料夾**：Project View 最上方新增可收合的「Linked Folders」區塊。`Add Linked Folder` 選資料夾並寫描述，之後可 `Edit`（描述、路徑）或 `Remove`（不刪資料夾）。加入後，這個專案的 Claude 可以直接讀寫那些資料夾，不透過 Keel、直接開 `claude` 也有效。
  - 每個資料夾可各自勾選是否載入它的 `CLAUDE.md`（只對 Keel 開的 session 有效）。
  - 資料夾圖：專案在中間、關聯資料夾圍繞，線上標描述；★ 表示載入 `CLAUDE.md`，虛線表示資料夾不存在；點節點跳到清單那一列。
  - 路徑存在專案的 `.claude/settings.local.json`；它沒被 git 排除時，Keel 會先問要不要加進 `.gitignore`。
  - 變更後，已開著的 session 會提示要重開才生效。
- **Session 狀態**：每個 session 顯示 `Working`（Claude 正在處理）或 `Needs you`（回答完畢、等核准或等你回覆）。Project Panel 卡片顯示各狀態的數量（取代原本的 `running`），一眼看出哪個專案輪到你；Sidebar 與 Session 分頁也用藍色／黃色標示。
- **安裝腳本** `scripts/install.ps1`：一行指令下載指定版本的原始碼壓縮檔、安裝 npm 套件與 Electron、建立桌面與開始功能表捷徑；不需要 Git 或 GitHub 帳號，重新執行即可更新。
- 測試：新增 `test/linked.test.js`，共 22 個。

## [0.1.0] - 2026-12-17

第一個可用版本（MVP）。用詞見 [`docs/glossary.md`](docs/glossary.md)，使用方式見 [`docs/guide.md`](docs/guide.md)。

### 新增
- **Project Panel**：啟動畫面，列出用 `claude` 開過且有 `CLAUDE.md` 的資料夾，以及手動加入（`Add Project`）的專案；顯示 Task 狀態統計、上次使用時間、執行中 session 數；可從清單移除（不刪資料夾）。
- **Session 畫面**：Sidebar 列出開啟中的專案、`← Projects` 回到 Project Panel（不結束 session）；同一專案的多個 session 以分頁顯示。
- **Terminal**：內嵌 xterm.js，直接執行本機的 `claude`；選取文字時 Ctrl+C 複製。
- **Composer**：多行編輯框，Enter 換行、Ctrl+Enter 送出；貼上圖片、拖入檔案會插入路徑；Splitter 調整高度。
- **Project View 與 Task**：`New Task`（名稱＋目標）、點狀態標籤切換 Active／Paused／Done、`⋯` → `Edit Goal`／`Delete`；展開 Task 顯示目標、現況與結論、各 session 的一句話標題與紀錄；`Open File` 用 VS Code 開進度檔；Done 收在最下面。
- **Session**：Task 底下 `New Session`（Claude 先讀進度檔並說明現況）、未歸類 session、`Resume`、`Go to`。
- **進度檔機制**：每個 Task 一份 `tasks/<Task 名稱>.md`；Keel 開 session 時寫入 session 標題，Claude 依系統提示寫紀錄與標題；`tasks/_index.md` 由 Keel 監看自動產生、不進 git。
- **`Commit & Push`／`End Session`**：Keel 把固定指令送進 session，由 Claude 更新進度檔、commit 並 push；`End Session` 後按 `Close Session` 關閉。
- **Keel 規則**：專案 `CLAUDE.md` 沒有 Keel 規則時，Project View 顯示提示列，`Preview` 後按 `Add to CLAUDE.md` 才寫入；規則改版時 `Update CLAUDE.md`；`Don't Ask Again`。
- **`Version` 選單**：顯示開發者、版本號、版本日期。
- 文件：`docs/guide.md`（使用與架構）、`docs/glossary.md`（用詞）、`docs/setup.md`（安裝）。
- 測試：`npm test`（17 個，涵蓋 `src/tasks.js`、`src/rules.js`）。

### 移除
- `Open in VS Code` 按鈕與自動產生 `.code-workspace`（實際使用後覺得沒用）。

[Unreleased]: https://github.com/BowenShiau/keel/compare/v0.3.4...HEAD
[0.3.4]: https://github.com/BowenShiau/keel/compare/v0.3.3...v0.3.4
[0.3.3]: https://github.com/BowenShiau/keel/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/BowenShiau/keel/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/BowenShiau/keel/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/BowenShiau/keel/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/BowenShiau/keel/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/BowenShiau/keel/tree/v0.1.0
