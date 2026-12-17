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
| 任務 | Task | `New Task` | 專案下的一項工作（電路檢查、文件撰寫…）。手動命名，或輸入描述後由 Claude 建議名稱。每個 Task 有一份進度檔 | 主題、議題 |
| 進度檔 | Progress file | — | Task 的長期紀錄，放在專案主資料夾內 | 交接檔、log |
| Session | Session | — | 一段 Claude Code 對話（一個 terminal 分頁），屬於某個 Task。有 UUID 與 transcript | 對話、視窗、分頁 |
| 建立專案 | Create Project | `Create Project` | 選全新資料夾，或尚無 `CLAUDE.md` 的既有資料夾 → Keel 開初始化用的 session → 產生 `CLAUDE.md` 等檔案 | create session |
| 開啟專案 | Open Project | `Open Project` | 從專案面板選一個專案，進入專案畫面 | open session |
| 新 session | New Session | `New Session` | 在某個 Task 下開新 session；Keel 自動叫 Claude 先讀該 Task 的進度檔 | create session |
| 接續 session | Resume Session | `Resume` | 回到某個舊 session 帶著完整對話繼續（`claude --resume <id>`） | open session |
| 專案面板 | Project Panel | — | Keel 啟動畫面，以卡片列出所有專案（Task 狀態統計、上次使用時間、執行中 session 數）。來源：手動加入的專案 ＋ `~/.claude/projects` 中開過且有 `CLAUDE.md` 的資料夾；可從清單移除（不刪資料夾）。清單存在 Keel 設定檔 `<userData>/projects.json` | — |
| 專案畫面 | Project View | — | 打開專案後的畫面：Task 清單與狀態、關聯資料夾 | — |
| 未歸類 session | Unassigned session | — | 在 Project View 直接開聊、尚未指定 Task 的 session；結束時由 Claude 建議歸到哪個 Task（或開新 Task），使用者確認 | 臨時 session |
| 結束 session | End Session | `End Session` | 依序：請 Claude 更新進度檔（未歸類則先歸類）→ 把尚未 commit／push 的變更 commit 並 push → 關閉 session | — |
| 用 VS Code 開啟 | Open in VS Code | `Open in VS Code` | 用外部 VS Code 開啟專案的 workspace 檔（含主資料夾與關聯資料夾）；Keel 不內建程式碼編輯器 | 編輯器（指 Keel 內建時） |
| Workspace 檔 | Workspace file | — | `<專案>.code-workspace`，由 Keel 依主資料夾＋關聯資料夾自動產生，給 VS Code 開啟用 | — |
| 存檔 | Commit & Push | `Commit & Push` | session 進行中隨時存檔：commit 目前所有變更並 push，不關閉 session | save、checkpoint |
| 任務總覽 | Task index | — | `tasks/_index.md`，所有 Task 的一行摘要，由 Keel 從各 Task 檔的 frontmatter 自動產生，不手動編輯 | — |
| 終端機區 | Terminal | — | Session 畫面上方的區塊：顯示並操作 session 裡的 `claude`（xterm.js 畫面 ＋ node-pty 在背景開 PowerShell 執行 `claude`）。選單式問題（如信任資料夾）要先點這裡再用鍵盤操作 | 主控台、console |
| 編輯框 | Composer | `Send` | Session 畫面下方的區塊：多行輸入區（Enter 換行、Ctrl+Enter 送出），寫好後整段以「貼上」方式推進 Terminal；貼上或拖入的圖片存成暫存檔，以路徑插入 | 輸入框 |
| 分隔線 | Splitter | — | Terminal 與 Composer 之間可拖曳的線，調整兩者高度 | — |
| 工具列 | Toolbar | — | Session 畫面最上方一列：目前專案名稱與路徑、`New Session`、`Open in VS Code` | — |
| 側邊欄 | Sidebar | `← Projects` | Session 畫面左側：最上方按鈕回到 Project Panel；下方列出**有 session 的專案**（Open Projects），點選切到該專案最後使用的分頁。回到 Project Panel 不會結束 session | — |
| Session 分頁 | Session tab | `Session N`、`+` | Terminal 上方的分頁列，列出**目前專案**的所有 session（像 terminal 分頁）；`+` 開新 session，✕ 結束並關閉 | — |
| 加入專案 | Add Project | `Add Project` | 在 Project Panel 手動加入一個資料夾到專案清單 | — |

> 已移除：`Change Folder`（雛型暫代功能，2026-12-17 由 Project Panel 取代）。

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

## 記憶管理（三層）

```
<主資料夾>/
├─ CLAUDE.md          ① 規則層：專案規則 ＋「開始前先讀 tasks/_index.md；結論寫回對應 Task 檔」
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

## 現況與結論          ← 整段改寫，只放最新狀態
## 紀錄               ← 只往下新增，不改舊的
### <日期> · session <UUID 前 4 碼…> · <標題>
- 做了什麼、結論、參考資料
```

- Session ↔ Task 的對應記在「紀錄」每筆的 session ID，不另建資料庫。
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
