# Keel 概念與詞彙

> 這份是 Keel 的**用詞與結構唯一依據**。程式碼、介面、文件、討論都照這裡用詞；要加新詞或改結構，先改這份。
> 介面按鈕一律用英文（見「介面文字」欄）。

## 結構

```
Project Panel（專案面板）
 └─ Project 專案（例：main PCB 專案）＝ 主資料夾（有 CLAUDE.md）＋ 關聯資料夾
     ├─ Linked folder 關聯資料夾（路徑 ＋ 功能描述）
     ├─ Task 任務：電路檢查        ← 有自己的進度檔（放在專案主資料夾內）
     │    ├─ Session（12/10）
     │    └─ Session（12/17，可接續）
     ├─ Task 任務：文件撰寫
     │    └─ Session …
     └─ Task 任務：layout 檢查
```

- **長期記憶 ＝ 進度檔**：每個 Task 一份，記錄做了什麼、結論、下一步。
- **短期延續 ＝ Resume Session**：回到某個 session 帶著完整對話繼續。受 transcript 保存期限與自動壓縮影響，不能當長期紀錄。

## 詞彙表

| 中文 | 英文 | 介面文字 | 定義 | 不要用 |
|---|---|---|---|---|
| 專案 | Project | — | 一個**有 `CLAUDE.md` 的主資料夾**，加上登記的關聯資料夾。有沒有 `CLAUDE.md` 是判定條件 | — |
| 主資料夾 | Main folder | — | 專案根目錄，放 `CLAUDE.md`；session 的工作目錄 | 專案目錄、根目錄（混用時） |
| 關聯資料夾 | Linked folder | `Add Linked Folder` | 專案會用到的其他資料夾，記路徑與功能描述。路徑寫進專案的 `.claude/settings.local.json`（`permissions.additionalDirectories`，本機、不進 git），直接開 `claude` 也會帶入；描述與「是否載入其 `CLAUDE.md`」（每個各自勾選，預設不載入）存在 Keel 設定檔。Project View 顯示資料夾圖：主資料夾在中間、關聯資料夾圍繞，線上標功能描述。介面細節見下方「關聯資料夾的介面」 | 相依資料夾、外部資料夾 |
| 任務 | Task | `New Task` | 專案下的一項工作（電路檢查、文件撰寫…）。建立時填名稱與目標（目標可留空）；之後可由 Claude 依描述建議名稱（v2）。每個 Task 有一份進度檔 | 主題、議題 |
| 目標 | Goal | `Edit Goal` | Task 要做什麼、做到什麼程度算完成，寫在進度檔「## 目標」。**由使用者決定**：在畫面填寫或修改；Claude 只能提議，使用者確認後才寫入 | 描述、說明 |
| 刪除 Task | Delete | `Delete`（在 `⋯` 選單） | 刪除進度檔與附件資料夾 `tasks/<名稱>/`，重新產生 Task index。有執行中的 session 時擋下；Claude 的 transcript 不刪。做完的 Task 應改成 `Done`，不要刪 | — |
| 進度檔 | Progress file | — | Task 的長期紀錄，放在專案主資料夾內 | 交接檔、log |
| Session | Session | — | 一段 Claude Code 對話（一個 terminal 分頁），屬於某個 Task。有 UUID 與 transcript | 對話、視窗、分頁 |
| 建立專案 | Create Project | `Create Project` | 選全新資料夾，或尚無 `CLAUDE.md` 的既有資料夾 → Keel 開初始化用的 session → 產生 `CLAUDE.md` 等檔案 | create session |
| 開啟專案 | Open Project | `Open Project` | 從專案面板選一個專案，進入專案畫面 | open session |
| 新 session | New Session | `New Session` | 在某個 Task 下開新 session；Keel 自動叫 Claude 先讀該 Task 的進度檔 | create session |
| 接續 session | Resume Session | `Resume` | 回到某個舊 session 帶著完整對話繼續（`claude --resume <id>`） | open session |
| session 列表 | Session list | `Resume`、`Go to` | Project View 展開 Task 後的 `Sessions` 清單。時間顯示「開始時間 → 最後日期」（最後日期＝該 session 紀錄裡最後一個 `#### YYYY-MM-DD`，同一年只寫月-日；和開始同一天就不加），**依最後活動排序**（新的在上），用 `Resume` 接著用好幾天的 session 也看得出最後在哪天。沒有日期小標題的舊 session 以開始時間為準（2026-12-21） | — |
| 專案面板 | Project Panel | — | Keel 啟動畫面，以卡片列出所有專案（Task 狀態統計、上次使用時間、各 Session 狀態的數量）。來源：手動加入的專案 ＋ `~/.claude/projects` 中開過且有 `CLAUDE.md` 的資料夾；可從清單移除（不刪資料夾）。清單存在 Keel 設定檔 `<userData>/projects.json` | — |
| 專案畫面 | Project View | — | 打開專案後的畫面：關聯資料夾、這個專案的待辦（Todos 區塊）、Task 清單與狀態 | — |
| 未歸類 session | Unassigned session | `New Session（未歸類）`、`+` | 從 Keel 開、尚未指定 Task 的 session。Keel 開的時候在「未歸類」Task 加上它的 session 標題，Claude 把紀錄寫在底下；`End Session` 時 Claude 建議搬到哪個 Task（或開新 Task、或留在未歸類），使用者確認後整段搬過去。從沒有指定 Task 的待辦開的 session 不算（紀錄寫在待辦檔，見「Todo」） | 臨時 session |
| 未歸類 Task | Unassigned task | `未歸類` | 每個專案固定一個 `tasks/未歸類.md`，放未歸類 session 的紀錄；第一次開未歸類 session 時 Keel 建立。Task 清單固定在最下面、狀態固定 Active、不能刪除（沒有 `⋯` 選單），名稱是保留字不能拿來建 Task；Project Panel 的 Task 統計與待辦可選的 Task 不含它。session 關閉時，標題底下沒有任何紀錄的空標題由 Keel 自動刪除（2026-12-21） | — |
| 結束 session | End Session | `End Session` → `Close Session` | Keel 送一段指令給 Claude：更新進度檔（未歸類 session：建議把「未歸類」裡這段紀錄搬到哪個 Task 或留著，等使用者確認後整段搬移；待辦開的 session：寫回待辦檔的處理紀錄與狀態）→ commit 並 push 所有未 commit 的變更 → 回報結果與下一步。分頁標成「結束中」，按鈕變成 `Close Session`；使用者看完回報再按一次才關閉（不自動關，避免 Claude 還在提問就被關掉） | — |
| 開啟進度檔 | Open File | `Open File` | 在 Project View 展開 Task 後，用 VS Code 開啟該 Task 的進度檔 | — |
| 存檔 | Commit & Push | `Commit & Push` | session 進行中隨時存檔：Keel 送指令給 Claude，先更新進度檔（未歸類 session 更新「未歸類」裡自己的紀錄；待辦開的 session 寫回待辦檔），再 commit 所有變更並 push，不關閉 session。commit 訊息由 Claude 依內容撰寫；不是 git repo、沒有遠端或 push 失敗時停下來說明，不 force push | save、checkpoint |
| 任務總覽 | Task index | — | `tasks/_index.md`，所有 Task 的一行摘要，由 Keel 從各 Task 檔的 frontmatter 自動產生（監看 `tasks/`，任一 Task 檔變動即更新；打開專案時也重新產生），不手動編輯。**不進 git**：Keel 自動建立 `tasks/.gitignore` 排除它 | — |
| 終端機區 | Terminal | — | Session 畫面上方的區塊：顯示並操作 session 裡的 `claude`（xterm.js 畫面 ＋ node-pty 在背景開 PowerShell 執行 `claude`）。選單式問題（如信任資料夾）要先點這裡再用鍵盤操作 | 主控台、console |
| 編輯框 | Composer | `Send` | Session 畫面下方的區塊：多行輸入區（Enter 換行、Ctrl+Enter 送出），寫好後整段以「貼上」方式推進 Terminal，等 terminal 安靜 0.3 秒（Claude Code 處理完貼上，例如圖片路徑轉附件）再送 Enter，最多等 3 秒；貼上或拖入的圖片存成暫存檔，以路徑插入 | 輸入框 |
| 分隔線 | Splitter | — | Terminal 與 Composer 之間可拖曳的線，調整兩者高度 | — |
| 工具列 | Toolbar | — | Session 畫面最上方一列：目前專案名稱與路徑、`Commit & Push`、`End Session`（這兩個只在 session 分頁出現）、`New Session` | — |
| 側邊欄 | Sidebar | `← Projects`、`⟨`／`⟩`、`Todos`、`Review` | Session 畫面左側：最上方按鈕回到 Project Panel，接著是 `Todos`、`Review` 頁面；下方列出**有 session 的專案**（Open Projects），點選切到該專案最後使用的分頁。回到 Project Panel 不會結束 session。`← Projects` 右邊的 `⟨` 把 Sidebar 收成細邊（比照右側面板：`⟩` 展開、黃色徽章是所有專案 Needs you 的合計、直排 `Projects`）；收合狀態記在這台電腦（2026-12-27） | — |
| Session 分頁 | Session tab | `Session N`、`+` | Terminal 上方的分頁列，列出**目前專案**的所有 session（像 terminal 分頁）；`+` 開新 session，✕ 結束並關閉 | — |
| Keel 規則 | Keel rules | `Add to CLAUDE.md`、`Update CLAUDE.md`、`Don't Ask Again` | Keel 寫進專案 `CLAUDE.md` 的一段規則（用 `<!-- keel:start -->`／`<!-- keel:end -->` 包住），讓不透過 Keel、直接開 `claude` 時也會讀寫進度檔。專案沒有、或是舊版時，Project View 最上方出現提示列，使用者看過內容（`Preview`）按下才寫入；Keel 只改寫標記之間，其他內容不動。`Don't Ask Again` 記在 `<userData>/projects.json` 的 `noRules`。**規則版本**：開始標記帶版本號（`<!-- keel:start v2…`，沒有版本號的算 v1），`src/rules.js` 的規則內容有任何改動就把 `VERSION` +1；專案裡的規則比 Keel 新時只提示「建議更新 Keel」，不提供覆寫（避免降版） | — |
| 版本選單 | Version menu | `Version` | 視窗最上方選單列的第一個選單（旁邊是 `Settings`），列出開發者（`Developer`）、版本號（`Version`）與版本日期（`Date`），資料來自 `package.json` 的 `author`、`version`、`versionDate`。發新版時改這三個欄位 | About |
| 時程 | Schedule | `New Schedule`、`Add to Schedule`（規劃中） | 專案下的一份時程管理，有自己的名稱（例：PD PCBA 開發）；一個專案可同時有多個。內容：甘特圖（parent task＝專案的 Task；subtask＝甘特圖自己的項目，可連結 0 到多個 session）、milestone、會議紀錄、小報告。時間以起點 T（選一個實際日期）的相對日曆天數安排；有 subtask 的 Task 工期＝subtask 的跨度。放在 `schedules/<名稱>/`，見下方「文件架構」 | 專案管理（與 Project 混淆） |
| 知識庫 | Wiki | `Add to Wiki`、`Pending`、`Wikify`（規劃中） | 對 Keel 管理的文件提問，回答附出處。分原始紀錄與知識條目兩層，見下方「文件架構」 | — |
| 遠端操作 | Remote | `Remote`、`Stop Remote`、`Close` | 讓沒裝 App、不登入帳號的手機或電腦，用瀏覽器操作某一個 session。Keel 開本機網頁伺服器，經 Cloudflare Quick Tunnel（`cloudflared`）對外，產生連結與 QR code（先確認公用 DNS、本機 DNS 都查得到且連得到才顯示，最多等 90 秒，2026-12-28）；另需輸入 Keel 畫面上的 6 位數 PIN（連錯 5 次鎖住）。一個連結只對應一個 session、同時只允許一台裝置；手機連著時 terminal 用手機的寬度（Keel 畫面暫時變窄），斷線或重新整理後自動接回。session 關閉、按 `Stop Remote`、Keel 關閉或超過時限（Settings 的 `Remote`，預設 12 小時）即失效。手機畫面：terminal ＋ 輸入框 ＋ `Esc`／`↑`／`↓`／`Tab`／`Del`／`Enter`，`A−`／`A+` 調字的大小。傳輸經過 Cloudflare，Cloudflare 技術上看得到內容。使用方式見 `docs/guide.md`「遠端操作」 | 遠端控制、分享 |
| 待辦 | Todo | `Todos`、`New Todo`、`Edit`、`Attachments`、`Open File`、`Delete` | 不需要排時程的零散工作，可屬於專案、專案的 Task，或放在統一的 Todo 專案。見下方「Todo」 | 代辦 |
| Todo 頁面 | Todo page | `Todos`、`Open`／`Done` 分頁 | 列出所有專案（含統一 Todo 專案）待辦的獨立頁面，從 Project Panel 右上角或 Sidebar 的 `Todos` 進入。見下方「Todo」 | 待辦清單 |
| 回顧頁 | Review | `Review`、`Copy Markdown`、`Copy All Markdown`、`Folder`、`Progress File`／`Todo File`、`Resume`／`Go to` | 回顧近 30 天所有專案（Project Panel 的專案＋統一 Todo 專案）的 session 紀錄與待辦，給每週報告用。入口同 `Todos`（Project Panel 右上角、Sidebar）。從當天往回每 7 天一組（不固定週一）、新的在上；每項標來源 `Task`／`未歸類`／`Todo`，附資料夾、進度檔或待辦檔、session 的按鈕，點一項展開紀錄。session 依紀錄裡的 `#### 日期` 拆開，跨兩組的兩組都出現；待辦列處理紀錄、建立與結束。每組或整頁可複製成 Markdown。純讀檔、不花 token，程式在 `src/review.js`（2026-12-21） | 週報頁 |
| 右側面板 | Right panel | `Todos`、`↻`、`⟩`／`⟨`、`New Todo`、`Open Todos` | 視窗最右邊的一欄，**所有畫面都顯示**（Project Panel、Session 畫面、Settings、Todo 頁面）：上半是期限提醒，下半是其他進行中的待辦（最多 30 筆）。點一筆打開 Todo 頁面並展開；可收合成細邊（顯示提醒筆數，有逾期時變黃），收合狀態記在這台電腦。Todo 頁面重讀、回到 Project Panel、回到 Keel 視窗（最多 10 秒一次）或按 `↻` 時更新。Schedule 完成後也放進來 | 側邊欄（那是左邊的 Sidebar） |
| 期限提醒 | Reminders | `Reminders`（右側面板的區塊） | 右側面板上半部：列出逾期，以及 N 天內到期（`Settings` 的 `General`，預設 3 天）的項目。目前只有 Todo，Schedule 完成後併入。2026-12-20 由 Project Panel 上方移到右側面板 | 通知 |
| 設定 | Settings | `Settings`（選單列）、`← Back` | Keel 的設定頁面，**統一一頁、依功能分區塊**（`General`：期限提醒天數；`Todo`：統一 Todo 專案、類型清單；`Remote`：遠端操作時限；之後加 `Schedule` 等）。從視窗最上方選單列的 `Settings`（在 `Version` 旁邊）進入，任何畫面都能開；各功能頁面可放 `Settings` 捷徑，直接捲到自己的區塊（例：Todo 頁面 → `Todo` 區塊）。改了就寫回 `<userData>/settings.json`（沒有 Save 按鈕，不合法的值顯示錯誤並還原）；各功能一律讀這個設定檔，不另存。程式在 `src/settings.js` | 偏好設定、Preferences |
| 知識條目 | Wiki entry | — | `wiki/` 下一份依主題整理的結論，keel-wiki 格式，`sources` 指回原始紀錄 | — |
| 加入專案 | Add Project | `Add Project` | 在 Project Panel 手動加入一個資料夾到專案清單 | — |

> 已移除：`Change Folder`（雛型暫代功能，2026-12-17 由 Project Panel 取代）；`Open in VS Code` 與 Workspace 檔（2026-12-17，使用者實際用起來覺得沒用）。

## 主要流程

1. **Project Panel** →（`Open Project`）→ **Project View**
2. Project View →（`New Task`）→ **Task**
3. Task →（`New Session` 或 `Resume`）→ **Session**（terminal ＋ Composer）
4. 新專案：Project Panel →（`Create Project`）→ 初始化 session → Project View

## Task 狀態
| 狀態 | 意義 |
|---|---|
| `Active` | 進行中 |
| `Paused` | 暫停 |
| `Done` | 完成 |

- 在 Project View 點 Task 列上的狀態標籤即可切換；Claude 也可在得出結論時更新。
- `Done` 的 Task 收在 Task 清單最下面可收合的「Done」區，不會消失。

## Session 狀態
| 狀態 | 介面 | 意義 |
|---|---|---|
| 工作中 | `Working` | Claude 正在處理一輪對話（思考、執行工具、輸出回答） |
| 需要你 | `Needs you` | Claude 停下來等使用者：回答完畢、等核准權限、向使用者提問，或剛開還沒送 prompt |
| 已結束 | `Ended` | `claude` 程式已退出（`/exit`、當掉）；分頁以斜體顯示，不列入統計 |

- 只對 Keel 開的 session 有效。判斷方式：讀 Claude Code 設定的 terminal 標題，開頭 `✳` ＝ 需要你，其他符號（`◐`、`◑`…旋轉中）＝工作中。這是實測觀察到的行為、文件沒寫，Claude Code 改版可能失效（見 Task「Session 狀態顯示」）。
- 等核准和回答完畢在標題上一樣，所以合併成「需要你」。
- 顯示在 Project Panel 卡片（`Working 1`、`Needs you 2`，數量為 0 的不顯示）、Sidebar 的專案列與 Session 分頁。取代原本的 `running`。

## 關聯資料夾的介面
- 位置：Project View 的 Task 清單上方，可收合的「Linked Folders（N）」區塊，標題列有 `Add Linked Folder`。
- 區塊內上面是資料夾圖、下面是清單；所有操作都在清單上，圖只用來看關係，點節點會捲到清單對應的那一列並標亮。
- 資料夾圖：主資料夾在中間；節點寫資料夾名（最後一層），hover 顯示完整路徑；連線上標描述，太長截短加 `…`；有勾載入 `CLAUDE.md` 的節點加 ★；路徑不存在的節點用虛線、紅字。
- 清單每一列：路徑、描述、`CLAUDE.md` 勾選框（該資料夾沒有 `CLAUDE.md` 時停用）、`⋯` → `Edit`／`Remove`。
- `Add Linked Folder`：先開系統的選資料夾視窗，選完出現內嵌表單（路徑可改、描述、載入 `CLAUDE.md` 勾選框）→ `Add`。
- `Edit`：可改描述和路徑。`Remove`：跳確認視窗，說明只移除關聯、不刪資料夾本身，描述會一起刪掉。
- `settings.local.json` 裡原本就有、不是 Keel 加的 `additionalDirectories` 照樣列出，描述空白，可以補填；`Remove` 一樣從 settings 刪除。路徑以 settings 為準。
- 變更只對之後開的 session 生效；有開著的 session 時，清單上方提示「已開著的 N 個 session 要重開才生效」，不自動重開。

## 記憶管理（三層）

```
<主資料夾>/
├─ CLAUDE.md          ① 規則層：專案規則 ＋ Keel 規則（使用者確認後由 Keel 加入，內容見 src/rules.js）
└─ tasks/
   ├─ _index.md       ② 總覽層（Task index）：Keel 自動產生
   ├─ 電路檢查.md      ③ Task 層（進度檔）：每個 Task 一份，檔名＝Task 名稱（可用中文）
   └─ 電路檢查/        （選用）附件
```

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

## 目標               ← 使用者決定（建立時填或 Edit Goal）；Claude 不自行修改
## 現況與結論          ← 整段改寫，只放最新狀態
## 紀錄               ← 只往下新增，不改舊的
### <YYYY-MM-DD HH:MM> · session <完整 UUID>[ · <標題>]
#### <YYYY-MM-DD>       ← 每天第一筆紀錄前加
- 做了什麼：…
- 決定：…
```

- 格式細節（共同 frontmatter、日期小標題、條目標記）見下方「Keel 文件格式」。

- **Session 標題**：Keel 開 session 時只寫日期與 UUID；Claude 每次寫結論時把 `<標題>` 更新成「這個 session 做了什麼」的一句話。Project View 展開 Task 時以這句話列出各 session（UUID 在滑鼠提示），點一下顯示該 session 底下的紀錄。
- **Project View 展開 Task** 顯示：目標、現況與結論、各 session（標題＋紀錄）；現況與結論、session 紀錄太長時在框內捲動。`Open File` 用 VS Code 開啟該 Task 的進度檔看完整內容。
- `Resume` Task 底下的 session 時，Keel 會再帶一次進度檔規則（`--append-system-prompt`），確保接續的 session 也照規則寫紀錄與標題。

- Session ↔ Task 的對應記在「紀錄」每筆的 session ID，不另建資料庫。
- 在 Task 底下按 `New Session` 時，Keel 先產生 UUID、在「紀錄」最後加上該 session 的標題，再以 `claude --session-id <uuid> --name <Task> --append-system-prompt <進度檔規則>` 啟動；Claude 把紀錄寫在這個標題底下。`Resume` 用 `claude --resume <uuid>`。
- **寫入時機**：Claude 每得出一個結論就寫一次 ＋ `End Session` 時再整理一次。

### 搜尋（Project View）
- 主要：`tasks/*.md` 全文搜尋（永遠存在）。
- 次要：session 標題（transcript 存在時）。
- 點結果 → 跳到該 Task、捲到符合的紀錄。

## Keel 文件格式（所有 Keel 文件共同遵守）

目的：讓 Wiki 之後能快速、低 token 地搜尋並附上出處。2026-12-20 定案，既有的 `tasks/*.md` 已補齊。

- **共同 frontmatter**：每份 Keel 管理的 Markdown 都有

  ```yaml
  type: task          # task | todo | report | meeting | wiki | doc
  created: 2026-12-20
  updated: 2026-12-20
  tags: []            # 選填；Todo 與 Wiki 條目由 Claude 產生，優先沿用既有標籤
  ```

  各類型再加自己的欄位（例：task 的 `status`、`summary`）。`schedule.yaml` 不是 Markdown，在最上層寫 `type: schedule`。
- **每筆紀錄都有日期**：在 session 標題底下，每天第一筆紀錄前加 `#### YYYY-MM-DD`（session 只有一天也加）。Wiki 引用時以「檔案 ＋ session 標題 ＋ 日期小標題」定位。
- **條目用固定標記開頭**：`做了什麼：`、`決定：`（使用者做的決定，**附理由與考慮過的其他方案**）、`結論：`（查證、實測、分析得到的結果）、`驗證：`、`參考：`。索引時直接抓「決定」與「結論」，不必讀全文。
- **session 產出的分析文件**（評估、報告、比較…，不是進度檔）：放在專案任何位置都可以，開頭加 frontmatter，Wiki 靠 `type` 認出來，並從 `task` 連回進度檔；進度檔紀錄裡也寫出它的路徑。

  ```yaml
  type: doc
  created: 2026-12-18
  updated: 2026-12-18
  task: Reliability_report      # 由哪個 Task 產生
  session: <UUID>               # 選填
  tags: [reliability, FIT]
  ```
- **session 標題是文字**：`### <日期時間> · session <UUID> · <標題>` 寫在進度檔裡，不會因 transcript 被清掉而消失；transcript 不在之後只是不能 `Resume`。
- 已寫進 Keel 規則（`src/rules.js`）、session 系統提示（`taskPrompt`、`endPrompt`）與 `createTask`（2026-12-20）。

## 文件架構：Schedule 與 Wiki（規劃中）

```
<主資料夾>/
├─ CLAUDE.md
├─ tasks/                          既有，不變
├─ schedules/
│   └─ <Schedule 名稱>/
│       ├─ schedule.yaml           T（實際日期）、parent task、subtask、milestone
│       ├─ reports/<YYYY-MM-DD>-<task 或 subtask>.md    小報告
│       └─ meetings/<YYYY-MM-DD>-<標題>.md              會議紀錄
└─ wiki/
    └─ <知識條目>.md                keel-wiki 格式
```

- **時間**：日曆天，以 T 的相對天數安排；甘特圖對應到實際日曆，標出週末與國定假日，由使用者自行調整工期（Keel 不自動扣假日）。
- **相依關係**：Task 與 Task 之間、同一 Task 內的 subtask 之間可設 `after`（接在某項之後）；設了 `after` 時，起點＝前一項結束後一天 ＋ `offset`（預設 0），前一項延期後面自動跟著推。沒設 `after` 時，Task 的 `start` 相對 T、subtask 的 `offset` 相對所屬 Task 起點。工期 5 天從 T+0 開始，佔 T+0～T+4。
- **milestone**：固定在某一天（T+n），不綁 Task。
- 同一個 Task 可以加進多個 Schedule，各 Schedule 各自記錄。session 與 Task／subtask 的連結記在 `schedule.yaml`，進度檔不另記。
- **介面**：Project View 加 Schedules 區塊（`New Schedule`），點 Schedule 打開固定分頁（在 `Tasks` 分頁旁）。分頁內是可直接編輯的表格（Task／Subtask、After、Offset、Duration、期間〔相對與實際日期〕、Sessions），改完即重算並存回 `schedule.yaml`；有 subtask 的 Task 工期自動算、不可改。`Add Task`（新建 Task 與進度檔）、`Add Existing Task`、`Add Subtask`、`Add Milestone`；`Show Gantt` 另開視窗顯示甘特圖與 milestone。
- `schedule.yaml` 草案：

```yaml
type: schedule
name: PD PCBA 開發
T: 2027-01-04
tasks:
  - task: 需求分析          # 對應 tasks/需求分析.md
    start: 0
    duration: 5             # 沒有 subtask → 自己填工期
    sessions: [<uuid>]
  - task: 電路
    after: 需求分析
    subtasks:               # 有 subtask → 工期＝subtask 的跨度
      - name: 電路設計
        duration: 10
        sessions: [<uuid>]
      - name: PCB layout
        after: 電路設計
        duration: 7
      - name: 板廠製作
        after: PCB layout
        duration: 10
milestones:
  - name: EVT
    day: 35
```
- **Wiki 兩層**：原始紀錄（進度檔、小報告、會議紀錄，依日期記發生什麼）＋ 知識條目（`wiki/`，依主題整理的結論，`sources` 指回原始紀錄的檔案與日期標題）。問答先查知識條目，需要細節再依出處讀原始紀錄。
- `wiki/` 放在各專案內、隨專案進 git；Keel 搜尋時跨專案查。只收 Keel 管理的文件；舊專案之後以「wiki 化」轉換。
- **知識條目何時產生**：按 `Add to Wiki`（session 中隨時）或 `End Session` 時，Claude 依本 session 寫進進度檔的紀錄（不靠對話記憶）提議條目，使用者確認後才寫入。
- **防漏**：Wiki 頁面的 `Pending` 列出未整理的紀錄（進度檔 session 段落、小報告、會議紀錄中，沒被任何條目 `sources` 引用、也沒標成「不需要」的）；「不需要」記在 `wiki/_reviewed.yaml`。
- 按鈕：`Add to Wiki`、`Pending`、`Wikify`（把舊文件轉成 keel-wiki 格式）。
- 知識條目格式（草案）：

```markdown
---
title: PCB 板廠交期
tags: [PCB, 板廠]
project: PD
sources:
  - file: tasks/電路.md
    entry: "2026-12-18 10:30 · session …"
updated: 2026-12-18
---
## 結論
## 細節
```

## Todo（待辦）

不需要排時程的零散工作（聯絡廠商、送請購單、檢查測試異常…）。

- **存放**：屬於專案（或專案的某個 Task）→ `<專案>/todos/`；不屬於既有專案的 → 統一的 Todo 專案（一個一般的 Keel 專案，有 `CLAUDE.md`，位置由使用者在設定指定），包含不需要 session 的提醒類（採購、申請料號…）與需要 session 但不屬於既有專案的；session 在那裡管理、Wiki 也搜得到。專案／Task 由使用者在表單選，預設統一 Todo 專案；「一句話建立」（D13）不猜專案。Todo 頁面集中列出所有專案的待辦。
- **頁面**：Todo 頁面是獨立頁面，從 Sidebar／Project Panel 進入，列出所有專案的待辦；Project View 另有該專案的 Todo 區塊。統一 Todo 專案位置、類型清單、提醒天數都讀 `Settings` 的設定檔（2026-12-20 定案）。
- **統一 Todo 專案的設定**：在 `Settings` 的 `Todo` 區塊按 `Use Default` 使用**預設位置 `文件\Keel Todo`**（Windows 使用者的「文件」資料夾，由 Electron 的 `app.getPath('documents')` 取得，不寫死帳號；不放安裝資料夾，因為 `scripts/install.ps1` 更新時會整個刪掉安裝資料夾，用原始碼執行時安裝資料夾又是 keel repo），或按 `Choose Folder` 自己選；資料夾沒有 `CLAUDE.md` 時 Keel 建一份（用途說明 ＋ Keel 規則）並加進 Project Panel，已有就不動。**還沒設定（或資料夾、`CLAUDE.md` 不見了）時，進 Todo 頁面就顯示通知**（`Use Default`／`Choose Folder`），設定好就不再顯示。
- **欄位**：標題、交辦人、建立日期、期限（日期／做完回報，可留空）、份量（簡單／普通／麻煩）、類型、專案／Task（選填）、標籤、狀態、處理紀錄、附件資料夾（選用）、連結（外部資料夾、檔案、網址，選用）。
- **分類分三個欄位**，各回答一個問題：
  - 類型（使用者下拉單選）＝要做哪種動作：設計開發、檢測驗證、故障排除、採購申請、聯絡回報、交付、文件、會議。清單只能在設定裡改。
  - 專案／Task（使用者下拉，可空）＝屬於哪個專案。
  - 標籤（Claude 自動產生）＝主題與關鍵字（PCB、廠商名、板子編號…）。優先沿用既有標籤，避免同義詞並存。
- **狀態**：進行中、等回覆、完成、取消（檔案存 `open`／`waiting`／`done`／`cancelled`，介面顯示 `Open`、`Waiting`、`Done`、`Cancelled`）。份量存 `easy`／`normal`／`hard`（介面 `Easy`、`Normal`、`Hard`）。期限存日期，或 `report`（做完回報）。2026-12-20 移除 `on-request`（被問到再做）：使用者認為和做完回報同義；舊檔的 `on-request` 讀進來當 `report`。
- **待辦檔**（2026-12-20 定案，讀寫在 `src/todos.js`）：`<專案>/todos/<建立日期>-<標題>.md`，標題中檔名不能用的字元換成空白，同名加 ` (2)`；附件資料夾 `todos/<同檔名>/`（選用）。屬於哪個專案由檔案位置決定，不另外記。frontmatter 用 `yaml` 套件讀寫（保留註解）：

  ```yaml
  type: todo
  title: 聯絡板廠確認交期
  status: open
  assignee: 王經理       # 交辦人
  due: 2026-12-25
  effort: normal
  category: 採購申請     # 類型，值來自 Settings
  task: 電路檢查         # 選填
  tags: [PCB, 板廠]
  links:                # 選填
    - https://...
  created: 2026-12-20
  updated: 2026-12-20
  closed:               # 完成或取消的日期（Done 列表排序），改回進行中就清掉
  ```

  內文兩段：`## 說明`（一句話建立時的原始描述也放這裡）、`## 處理紀錄`（每行 `- YYYY-MM-DD：內容`，新的在後）。
- **Todo 頁面**（2026-12-20 實作）：最上方統計（`Open`、`Overdue`、`Due in 7 Days`）→ `Open`／`Done` 分頁 ＋ 搜尋 ＋ 篩選（類型、份量、標籤、交辦人；點清單上的標籤也會篩選，再點一次取消）→ 依期限分組的清單。**搜尋不分分頁**：有搜尋字時同時列出進行中與已結束的（進行中在前），範圍包含標題、說明、標籤、交辦人、類型、專案、處理紀錄與日期（建立、到期、結束，例如輸入 `2026-03`）。`Done` 分頁可選期間（`All Time`／`This Month`／`Last Month`／`Last 3 Months`／`This Year`，依結束日期），上方顯示這段期間完成、取消各幾筆與完成的類型統計（回顧用）。點一列展開：期限、交辦人、日期、說明、連結（網址用瀏覽器、路徑用系統預設程式開）、處理紀錄（輸入框 Enter 新增）；`Edit`、`Attachments`（附件資料夾不存在時顯示 `Create Attachments Folder`，按了建立再開）、`Open File`（VS Code）、`Delete`（先跳警告：待辦檔與附件資料夾會一起刪除、只有 commit 過才救得回，建議不做了就改 `Cancelled`）。點狀態標籤改狀態。`Done` 分頁列完成與取消的，最近結束的在前。右上角 `Settings` 捷徑捲到 Settings 的 `Todo` 區塊。
- **`New Todo` 表單**：標題、專案（預設統一 Todo 專案，或 Project Panel 的專案）＋ Task、類型、份量、期限（`Date`／`Report when done`／`No due date`）、交辦人、標籤（逗號分隔；**存檔後 Claude 一律在背景補充**：使用者填的全部保留，只補缺少的、優先沿用既有標籤，補到總共 4 個（自己填超過的不刪）；補的時候清單顯示「標籤產生中…」或「標籤補充中…」）、連結（一行一個）、說明。`Edit` 用同一張表單（在 Todo 頁面上方），**專案建立後不能改**（要搬檔案，之後需要再做）。
- **New Todo 小視窗**（2026-12-20）：所有 `New Todo`（右側面板、Todo 頁面、Project View 的 Todos 區塊）都打開一個**獨立的小視窗**，永遠在最上層，session 進行中也能新增而不離開目前畫面。視窗的 ✕ 或 Esc 只是收起來，打到一半的內容保留；再按 `New Todo` 叫回來（已開著時不換預設專案）。`Create` 存檔後關掉，主視窗展開新待辦；`Cancel` 丟掉內容並關掉。主視窗關閉時小視窗一起關。表單程式在 `src/renderer/shared.js`（主視窗與小視窗共用），小視窗是 `todo-window.html`／`todo-window.js`。
- **一句話建立**（`Fill with Claude`，2026-12-20 實作）：`New Todo` 表單最上方的「一句話」輸入框，Enter 或按鈕後由 Claude 填標題、交辦人、期限、份量、類型（只能選 Settings 的清單）、標籤（優先沿用既有標籤）；原句放進說明（說明是空的才放），專案／Task 不動（預設統一 Todo 專案，使用者自己選）。只是填表，使用者確認後按 `Create` 才寫入；不用這個功能也可以全部手動填。
  - 呼叫方式：Keel 在背景跑使用者本機的 `claude -p`（`--json-schema`、`--tools ""`、`--no-session-persistence`、`--setting-sources ""`、`--model haiku`），**只用使用者自己的訂閱登入**：呼叫時移除 `ANTHROPIC_API_KEY`，不走 API 計費。每次約 5 秒，算進訂閱額度。prompt 與結果檢查在 `src/todos.js`（`parsePrompt`、`parseSchema`、`normalizeParsed`），呼叫在 `src/main.js` 的 `todos:parse`。
- **Keel 規則裡的待辦格式**（2026-12-20，規則 v3；同日移除 `on-request` 後為 v4）：`src/rules.js` 的規則多一段「## Keel：待辦（Todo）」，寫明待辦檔的位置、frontmatter 欄位與代碼、處理紀錄格式、狀態怎麼改，以及不屬於這個專案的待辦先問使用者。讓直接開 `claude` 或一般 session 也照格式讀寫待辦（從待辦按鈕開的 session 另有初始 prompt）。既有專案要按一次 `Update CLAUDE.md`。
- **分組**（只列進行中、等回覆）：逾期（`Overdue`）、今天（`Today`）、7 天內（`Next 7 Days`，明天到第 7 天，不看星期幾）、之後（`Later`）、做完回報、沒期限。統計列的「7 天內到期」（`Due in 7 Days`）＝今天＋7 天內。2026-12-20 由「本週（到週日）」改為 7 天內：週日時本週只剩當天，明天到期的不算，不直覺。
- **提醒**：右側面板上半部的「期限提醒」（`Reminders`），合併 Todo 與 Schedule（Task／subtask 結束日、milestone）的逾期與 3 天內到期項目（天數可設定）。2026-12-20 先做 Todo 部分：只列進行中、等回覆且期限是日期的待辦（做完回報不列）。原本放在 Project Panel 上方，同日改到右側面板，讓所有畫面都看得到。
- **Session**：屬於 Task → `Open Session` 在該 Task 開 session；沒有 Task → `New Session`（未歸類 session）或 `Make Task`（升級成 Task）；已結束的待辦沒有 session 按鈕。統一 Todo 專案裡的待辦也有按鈕，session 與 Task 開在 Todo 專案（2026-12-20 修正：原本寫「不屬於專案的提醒型待辦沒有 session 按鈕」，使用者說明 Todo 專案同時放不需要 session 的提醒類〔採購、申請料號…〕與需要 session 但不屬於既有專案的，提醒類不按即可，不另外區分）。2026-12-20 實作：
  - 從待辦開的 session，初始 prompt 會指出待辦檔（`todos/<名稱>.md`），請 Claude 先說明要做什麼，處理重點以 `- YYYY-MM-DD：內容` 加進「## 處理紀錄」，等回覆改 `waiting`、做完改 `done` 並填 `closed`（文字在 `src/todos.js` 的 `sessionPrompt`）。
  - `Make Task`：以待辦標題當 Task 名稱（檔名不能用的字元換成空白）、說明當目標，建立後把待辦的 `task` 指向它，再開 session；同名 Task 已存在就直接歸到它底下（都會先確認）。
  - 按鈕出現在 Project View 的 Todos 區塊與 Todo 頁面展開的待辦。
  - 沒有指定 Task 的待辦按 `New Session`（2026-12-21）：Keel 在待辦的「## 處理紀錄」記一行 `- YYYY-MM-DD：Keel 開 session <UUID>`，紀錄以待辦檔為準、**不寫進「未歸類」Task**；`Commit & Push`／`End Session` 也是寫回待辦檔。Review 靠這行把它標成 `Todo` 並提供 `Resume`。有指定 Task 的待辦照舊開在該 Task。
- **Project View 的 Todos 區塊**：在關聯資料夾與 Tasks 之間、可收合，列出這個專案進行中與等回覆的待辦（期限、標題、狀態、Task、session 按鈕），標題旁顯示已結束的數量。點一列到 Todo 頁面並展開；`New Todo` 到 Todo 頁面開表單、專案預設為這個專案；`Open Todos` 到 Todo 頁面。

## 已決定
- 進度檔放在專案主資料夾的 `tasks/` 底下，檔名用中文 Task 名稱。
- 不依賴 transcript 保存：`cleanupPeriodDays` 維持預設，重要內容一律寫進進度檔。
- 直接在 Project View 開聊 → 未歸類 session（紀錄先寫在「未歸類」Task）→ `End Session` 時歸類。不透過 Keel 直接開的 `claude` 不處理：在 Keel 專案裡由 Keel 規則請 Claude 問要歸到哪個 Task。

## 已決定的不做
- 臨時專案（Scratch project）：不做，當一般專案即可。

## 待定
- （已定 2026-12-18）關聯資料夾的儲存位置：見詞彙表「關聯資料夾」。已實測 `settings.local.json` 的 `additionalDirectories` 生效（2026-12-18，見 README）。
