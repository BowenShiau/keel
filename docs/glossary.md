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
| 關聯資料夾 | Linked folder | `Add Linked Folder` | 專案會用到的其他資料夾，記路徑與功能描述；開 session 時自動帶入（`--add-dir`） | 相依資料夾、外部資料夾 |
| 任務 | Task | `New Task` | 專案下的一項工作（電路檢查、文件撰寫…）。建立時填名稱與目標（目標可留空）；之後可由 Claude 依描述建議名稱（v2）。每個 Task 有一份進度檔 | 主題、議題 |
| 目標 | Goal | `Edit Goal` | Task 要做什麼、做到什麼程度算完成，寫在進度檔「## 目標」。**由使用者決定**：在畫面填寫或修改；Claude 只能提議，使用者確認後才寫入 | 描述、說明 |
| 刪除 Task | Delete | `Delete`（在 `⋯` 選單） | 刪除進度檔與附件資料夾 `tasks/<名稱>/`，重新產生 Task index。有執行中的 session 時擋下；Claude 的 transcript 不刪。做完的 Task 應改成 `Done`，不要刪 | — |
| 進度檔 | Progress file | — | Task 的長期紀錄，放在專案主資料夾內 | 交接檔、log |
| Session | Session | — | 一段 Claude Code 對話（一個 terminal 分頁），屬於某個 Task。有 UUID 與 transcript | 對話、視窗、分頁 |
| 建立專案 | Create Project | `Create Project` | 選全新資料夾，或尚無 `CLAUDE.md` 的既有資料夾 → Keel 開初始化用的 session → 產生 `CLAUDE.md` 等檔案 | create session |
| 開啟專案 | Open Project | `Open Project` | 從專案面板選一個專案，進入專案畫面 | open session |
| 新 session | New Session | `New Session` | 在某個 Task 下開新 session；Keel 自動叫 Claude 先讀該 Task 的進度檔 | create session |
| 接續 session | Resume Session | `Resume` | 回到某個舊 session 帶著完整對話繼續（`claude --resume <id>`） | open session |
| 專案面板 | Project Panel | — | Keel 啟動畫面，以卡片列出所有專案（Task 狀態統計、上次使用時間、執行中 session 數）。來源：手動加入的專案 ＋ `~/.claude/projects` 中開過且有 `CLAUDE.md` 的資料夾；可從清單移除（不刪資料夾）。清單存在 Keel 設定檔 `<userData>/projects.json` | — |
| 專案畫面 | Project View | — | 打開專案後的畫面：Task 清單與狀態、關聯資料夾 | — |
| 未歸類 session | Unassigned session | — | 在 Project View 直接開聊、尚未指定 Task 的 session；結束時由 Claude 建議歸到哪個 Task（或開新 Task），使用者確認 | 臨時 session |
| 結束 session | End Session | `End Session` → `Close Session` | Keel 送一段指令給 Claude：更新進度檔（未歸類則先建議歸到哪個 Task，等使用者確認）→ commit 並 push 所有未 commit 的變更 → 回報結果與下一步。分頁標成「結束中」，按鈕變成 `Close Session`；使用者看完回報再按一次才關閉（不自動關，避免 Claude 還在提問就被關掉） | — |
| 開啟進度檔 | Open File | `Open File` | 在 Project View 展開 Task 後，用 VS Code 開啟該 Task 的進度檔 | — |
| 存檔 | Commit & Push | `Commit & Push` | session 進行中隨時存檔：Keel 送指令給 Claude，先更新進度檔（未歸類 session 略過），再 commit 所有變更並 push，不關閉 session。commit 訊息由 Claude 依內容撰寫；不是 git repo、沒有遠端或 push 失敗時停下來說明，不 force push | save、checkpoint |
| 任務總覽 | Task index | — | `tasks/_index.md`，所有 Task 的一行摘要，由 Keel 從各 Task 檔的 frontmatter 自動產生（監看 `tasks/`，任一 Task 檔變動即更新；打開專案時也重新產生），不手動編輯。**不進 git**：Keel 自動建立 `tasks/.gitignore` 排除它 | — |
| 終端機區 | Terminal | — | Session 畫面上方的區塊：顯示並操作 session 裡的 `claude`（xterm.js 畫面 ＋ node-pty 在背景開 PowerShell 執行 `claude`）。選單式問題（如信任資料夾）要先點這裡再用鍵盤操作 | 主控台、console |
| 編輯框 | Composer | `Send` | Session 畫面下方的區塊：多行輸入區（Enter 換行、Ctrl+Enter 送出），寫好後整段以「貼上」方式推進 Terminal；貼上或拖入的圖片存成暫存檔，以路徑插入 | 輸入框 |
| 分隔線 | Splitter | — | Terminal 與 Composer 之間可拖曳的線，調整兩者高度 | — |
| 工具列 | Toolbar | — | Session 畫面最上方一列：目前專案名稱與路徑、`Commit & Push`、`End Session`（這兩個只在 session 分頁出現）、`New Session` | — |
| 側邊欄 | Sidebar | `← Projects` | Session 畫面左側：最上方按鈕回到 Project Panel；下方列出**有 session 的專案**（Open Projects），點選切到該專案最後使用的分頁。回到 Project Panel 不會結束 session | — |
| Session 分頁 | Session tab | `Session N`、`+` | Terminal 上方的分頁列，列出**目前專案**的所有 session（像 terminal 分頁）；`+` 開新 session，✕ 結束並關閉 | — |
| Keel 規則 | Keel rules | `Add to CLAUDE.md`、`Update CLAUDE.md`、`Don't Ask Again` | Keel 寫進專案 `CLAUDE.md` 的一段規則（用 `<!-- keel:start -->`／`<!-- keel:end -->` 包住），讓不透過 Keel、直接開 `claude` 時也會讀寫進度檔。專案沒有、或是舊版時，Project View 最上方出現提示列，使用者看過內容（`Preview`）按下才寫入；Keel 只改寫標記之間，其他內容不動。`Don't Ask Again` 記在 `<userData>/projects.json` 的 `noRules` | — |
| 版本選單 | Version menu | `Version` | 視窗最上方的選單，列出開發者（`Developer`）、版本號（`Version`）與版本日期（`Date`），資料來自 `package.json` 的 `author`、`version`、`versionDate`。發新版時改這三個欄位 | About |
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
status: Active          # Active | Paused | Done
summary: 一句話現況
updated: 2026-12-17
---
# <Task 名稱>

## 目標               ← 使用者決定（建立時填或 Edit Goal）；Claude 不自行修改
## 現況與結論          ← 整段改寫，只放最新狀態
## 紀錄               ← 只往下新增，不改舊的
### <YYYY-MM-DD HH:MM> · session <完整 UUID>[ · <標題>]
- 做了什麼、結論、參考資料
```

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

## 已決定
- 進度檔放在專案主資料夾的 `tasks/` 底下，檔名用中文 Task 名稱。
- 不依賴 transcript 保存：`cleanupPeriodDays` 維持預設，重要內容一律寫進進度檔。
- 直接在 Project View 開聊 → 未歸類 session → `End Session` 時歸類。

## 已決定的不做
- 臨時專案（Scratch project）：不做，當一般專案即可。

## 待定
- 關聯資料夾清單存在哪個檔案、格式。
