# Keel — 專案規則

Keel 是一個開源的桌面 IDE，目標、決策紀錄與待釐清問題見 `README.md`；用詞與結構見 `docs/glossary.md`。

## 脈絡
- 獨立專案，開源於 GitHub。
- 目前 MVP 已完成（Electron ＋ node-pty ＋ xterm.js），使用方式與架構見 `docs/guide.md`。

## 工作規則
- **用詞依 `docs/glossary.md`**：程式碼、介面、文件、討論一律照詞彙表用詞；討論中定案的新名詞或結構，先寫進詞彙表再使用。
- 技術選型、架構決定前先跟使用者討論，不要自行決定後就開始寫程式。
- 做出決定後，記錄到 `README.md` 的「試了什麼／結論」，並勾掉「待釐清的問題」中對應的項目。
- 涉及 Claude Code、Agent SDK、Claude API 的用法，以官方最新文件為準，並附上連結；推測或未驗證的內容要明確標示。

## 版本控制
- 在 Keel 本身完成前，比照 `End Session` 的行為：**每個 session 結束前**更新 README／glossary → commit → push 到 `origin/main`；使用者說「存檔」時比照 `Commit & Push`。
- 不得自動執行：force push、刪除分支、改寫歷史、變更 repo 可見度或刪除 repo。這些一律先問使用者。

## 發版
- 版本號採語意化版本（SemVer）：1.0 之前加功能升次版號（0.1.0 → 0.2.0），只修 bug 升修訂號（0.1.0 → 0.1.1）。
- 平常的 commit 不改版本號；功能變化先記在 `CHANGELOG.md` 的 `[Unreleased]`（寫使用者看得懂的功能變化，不是 commit 清單）。
- 使用者決定發版時，依序：
  1. `package.json` 的 `version`、`versionDate` 改成新版本與日期（`Version` 選單讀這兩個欄位）
  2. `CHANGELOG.md`：`[Unreleased]` 改成 `[<版本>] - <日期>`，開一個新的空 `[Unreleased]`，更新檔尾的比較連結
  3. 安裝相關：`scripts/install.ps1` 的 `$Ref` 預設值改成 `v<版本>`；`docs/install.md` 的安裝指令、「安裝指定版本」的版本表、`README.md` 的安裝指令改成新版本
  4. commit → 打 annotated tag `v<版本>`（`git tag -a v<版本> -m "Keel <版本>"`）→ push commit 與 tag
- GitHub Release 等有安裝檔可下載時再建立，可從既有 tag 補建。

## 安裝紀錄
- 安裝任何程式或套件（winget、npm 等）後，都要記錄到 `docs/setup.md`：用途、安裝指令、版本、踩到的問題。

## 開源注意事項
- **不得寫入個人或機密資訊**：本機絕對路徑、帳號、email、公司內部資訊、API key、token。機密一律放 `.env`（已列入 `.gitignore`）。
- 使用者相關的路徑、vault 位置等一律做成設定項，不寫死。

## 慣例
- 語言：繁體中文說明，專有名詞保留英文；介面按鈕用英文。
- 臨時檔、輸出結果放 `tmp/`（不進版控）。

## 可參考的外部成果（作者本機，非本 repo）
- `myClaude/cc-status-dashboard`：列出工作資料夾狀態、一鍵開 Claude；讀 `~/.claude/projects` 的做法可供 Project Panel 參考。只讀不改。

<!-- keel:start v4（這段由 Keel 管理，更新規則時會整段改寫；要停用就整段刪掉） -->
## Keel：Task 與進度檔

- 這個專案用 Keel 管理工作：每個 Task 一份進度檔 `tasks/<Task 名稱>.md`，總覽在 `tasks/_index.md`（Keel 自動產生，不手動編輯、不進 git）。
- 開始工作前先讀 `tasks/_index.md`；工作屬於某個 Task 時，再讀那個 Task 的進度檔。
- 進度檔格式：frontmatter（`type: task`、`status`: Active / Paused / Done、`summary`: 一句話現況、`created`／`updated`: 日期）→ `## 目標` → `## 現況與結論` → `## 紀錄`。缺 `type`／`created` 就補上。
  - `## 目標` 由使用者決定，不要自行修改；要改先提議、等使用者確認。
  - `## 現況與結論` 整段改寫為最新狀態。
  - `## 紀錄` 只往下新增，每個 session 一段：`### <YYYY-MM-DD HH:MM> · session <UUID> · <一句話說明這個 session 做了什麼>`；不知道 session UUID 時寫 `### <YYYY-MM-DD HH:MM> · <一句話標題>`。不修改其他 session 的紀錄。
  - session 底下每天第一筆紀錄前加 `#### YYYY-MM-DD`。每筆紀錄以 `做了什麼：`、`決定：`、`結論：`、`驗證：`、`參考：` 其中之一開頭；`決定：` 寫出理由與考慮過的其他方案。
- 在 session 中產出的分析、評估等文件（不是進度檔），開頭加 frontmatter：`type: doc`、`created`、`updated`、`task`（哪個 Task 產生的）、`session`（UUID，選填）、`tags`；並在進度檔紀錄裡寫出它的路徑。
- 每得出一個結論就寫回對應的進度檔，並更新 frontmatter。不屬於任何 Task 的工作，先問使用者要歸到哪個 Task 或開新 Task。

## Keel：待辦（Todo）

- 每筆待辦一份 `todos/<建立日期>-<標題>.md`。frontmatter：`type: todo`、`title`、`status`（open / waiting / done / cancelled）、`assignee`（交辦人）、`due`（YYYY-MM-DD、`report` 做完回報，或留空）、`effort`（easy / normal / hard）、`category`、`task`（選填，這個專案的 Task 名稱）、`tags`、`links`、`created`、`updated`、`closed`（完成或取消的日期）。內文：`## 說明` → `## 處理紀錄`（每行 `- YYYY-MM-DD：內容`，新的在後）。
- 處理待辦時，把重點加進 `## 處理紀錄`；等對方回覆把 `status` 改成 `waiting`，做完改成 `done` 並填 `closed`，同時更新 `updated`。
- 使用者要你新增待辦時照這個格式建檔，標籤優先沿用其他待辦已有的；不屬於這個專案的待辦不要放這裡，先問使用者。
<!-- keel:end -->
