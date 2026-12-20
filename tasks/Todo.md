---
type: task
status: Active
summary: 資料層 src/todos.js 與 Settings 頁完成（實際開 Keel 驗證過）；下一步做 Todo 頁面（C7–C10）
created: 2026-12-20
updated: 2026-12-20
---
# Todo

## 目標

新增 Todo（待辦）功能：`New Todo` 可手動填表，或用一句話描述由 Claude 拆成欄位；待辦可屬於專案、專案的 Task，或放在統一的 Todo 專案；Todo 頁面集中列出所有待辦，顯示總數、逾期與本週到期，依期限分組，可依類型、份量、標籤、交辦人篩選並搜尋，附件資料夾與連結可一鍵開啟；`Done` 回顧列表；打開 Keel 時在 Project Panel 顯示期限提醒（Schedule 完成後一併納入）。

## 現況與結論

- 規格見 `docs/glossary.md`「Todo（待辦，規劃中）」與「設定（Settings）」：
  - 存放：屬於專案 → `<專案>/todos/`；臨時雜事 → 統一的 Todo 專案（一般 Keel 專案，位置在 `Settings` 指定）。
  - 分類三欄：類型（8 類下拉，清單只在 `Settings` 改）、專案／Task（下拉，可空）、標籤（Claude 自動產生，優先沿用既有標籤）。
  - 狀態：進行中、等回覆、完成、取消。提醒門檻 3 天（可設定）。Todo 檔照 Keel 文件格式（`type: todo`）。
- 已定（2026-12-20）：Todo 頁面是獨立頁面（Sidebar／Project Panel 進入），Project View 另有該專案的 Todo 區塊。Settings 統一一頁、依功能分區塊（General、Todo…），從 Project Panel 進入，Todo 頁面放 `Settings` 捷徑捲到 Todo 區塊；改了即寫回 `<userData>/settings.json`，Todo 只讀這個設定檔。統一 Todo 專案沒設定（或資料夾不見）時，進 Todo 頁面顯示通知，設定好就不再顯示。
- 開發項目與順序（從這個 session 開始實作）：
  - [x] A1 待辦檔格式：`<專案>/todos/<建立日期>-<標題>.md`，frontmatter 見 glossary「Todo」；狀態／份量／期限種類存英文代碼
  - [x] A2–A4 資料層 `src/todos.js`（讀寫、處理紀錄、分組、統計、提醒、Done 列表）＋ `test/todos.test.js`（12 個，全部 36 個通過）
  - [x] B5–B6 `Settings` 頁（`src/settings.js` ＋ IPC ＋ 畫面）；統一 Todo 專案初始化（`prepareTodoProject`）。`test/settings.test.js` 6 個，全部 42 個通過
  - [ ] C7–C10 Todo 頁面（統計、分組、篩選、搜尋、`Settings` 捷徑、未設定統一 Todo 專案的通知）、`New Todo` 表單、待辦詳細（編輯、處理紀錄、開附件／連結）、`Done` 列表 ← 下一步
  - [ ] D14 Project Panel 期限提醒（Schedule 完成後併入）
  - [ ] C11–C12 Project View 的 Todo 區塊、session 按鈕
  - [ ] D13 一句話建立（呼叫方式先查官方文件再討論）
  - [ ] D15 `type: todo` 寫進 Keel 規則（`src/rules.js`）
  - [ ] 收尾：`docs/guide.md`、glossary 拿掉「規劃中」、`CHANGELOG.md`

## 紀錄


### 2026-12-20 12:03 · session a3dce912-569e-41e6-b8e9-93e5fabc5410 · 列出 Todo 開發項目並定順序；完成待辦檔格式、資料層 src/todos.js 與 Settings 頁

#### 2026-12-20
- 做了什麼：依 glossary 規格與現有程式（`src/tasks.js`、`projects.js`；目前只有 `projects.json`、沒有設定頁）整理出 15 個開發項目，分資料層、設定、介面、Claude 與提醒四組。
- 決定：Todo 頁面做成獨立頁面，從 Sidebar／Project Panel 進入，Project View 另有該專案的 Todo 區塊。理由：Todo 跨專案集中看，也要能在專案內看。考慮過：只放在 Project View（看不到跨專案總覽）。
- 決定：先做 `Settings` 頁，設定存 `<userData>/settings.json`，頁面修改就更新該檔，Todo 只讀設定檔。理由：統一 Todo 專案位置與類型清單一開始就需要讓使用者改。考慮過：先只寫設定檔、之後補介面。設定檔與 `projects.json` 分開（推論：專案清單與偏好設定性質不同，分開較清楚）。
- 決定：開發順序 A1 → A2–4 → B → C7–10 → D14 → C11–12 → D13 → D15。理由：先做出手動建立與列出的可用版本；「一句話建立」需要查證官方文件，放後面。
- 參考：`docs/glossary.md`「設定」「Todo」、`README.md` 2026-12-20「Todo 開工前的三個決定」。
- 決定：待辦檔格式照草案：`<專案>/todos/<建立日期>-<標題>.md`，專案由檔案位置決定；狀態（open／waiting／done／cancelled）、份量（easy／normal／hard）、期限種類（report／on-request）存英文代碼，介面顯示英文；類型照存設定裡的中文。理由：介面文字規則用英文、代碼穩定好篩選；日期前綴避免同名並依建立時間排序。考慮過：狀態存中文（與介面英文規則不一致）。
- 決定：frontmatter 用 `yaml` 套件解析。理由：`tags`、`links` 是清單，寫回要保留註解；Schedule 本來就選定 `yaml`。考慮過：手寫簡易解析（不加依賴但易出錯）。
- 做了什麼：安裝 `yaml` 2.9.1（記在 `docs/setup.md`）；新增 `src/todos.js`（createTodo、updateTodo、addLog、readTodos、readAllTodos、groupByDue、summarize、reminders、doneTodos）與 `test/todos.test.js`；glossary「Todo」補上待辦檔格式、代碼與分組規則。
- 結論：「本週」定為到本週日（週一為一週開始），統計列「本週到期」＝今天＋本週；完成／取消時寫入 `closed`，改回進行中清掉；frontmatter 壞掉的檔案照樣列出並帶 `error`。檔名不隨標題修改而改。
- 驗證：`npm test` 36 個全部通過（新增 12 個）。
- 決定：Settings 統一一頁、依功能分區塊（General、Todo，之後加 Schedule…），各功能頁面放 `Settings` 捷徑直接捲到自己的區塊。理由：提醒天數同時管 Todo 與 Schedule，綁在單一功能頁面沒地方放；設定位置固定。考慮過：設定綁在各功能頁面（使用者原本的想法，改用捷徑達到同樣便利）。
- 決定：統一 Todo 專案在 Settings 選資料夾，沒有 `CLAUDE.md` 時 Keel 建一份（用途說明 ＋ Keel 規則）並加進 Project Panel；還沒設定時進 Todo 頁面顯示通知，設定好就不再顯示。條件定為「沒設定或資料夾／`CLAUDE.md` 不見」而不是「第一次進入」，這樣設定失效時會再提示。考慮過：只能選已有 `CLAUDE.md` 的專案（多一道手續）。
- 做了什麼：新增 `src/settings.js`（`SettingsStore`：預設值、檢查、寫回；`prepareTodoProject`）與 `test/settings.test.js`；`src/main.js` 加 `settings:get`／`settings:update`／`settings:pickTodoProject`，`preload.js` 開放對應函式；畫面新增 `#settings-view`（General：期限提醒天數；Todo：統一 Todo 專案、類型清單），Project Panel 右上角加 `Settings`，改了即存、不合法顯示錯誤並還原。CHANGELOG `[Unreleased]` 記上 Settings 頁。
- 驗證：`npm test` 42 個全部通過（新增 6 個）。實際啟動 Keel（獨立 userData，用 scratchpad 的 Electron 驅動腳本）：Settings 開得起來、預設的不存在資料夾顯示警告、提醒天數改 5 寫進 settings.json、-1 顯示錯誤並還原為 5、類型清單去掉空行與重複後寫入、`← Back` 回到 Project Panel；截圖確認版面（修正長路徑撐寬與警告撐滿整列）。`Choose Folder` 的原生對話框無法自動操作，未在畫面上驗證，只有 `prepareTodoProject` 的單元測試。
