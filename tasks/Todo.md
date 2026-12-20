---
type: task
status: Active
summary: Todo 功能全部完成並寫好使用說明；待使用者重開 Keel 按 Update CLAUDE.md 並實際試用
created: 2026-12-20
updated: 2026-12-20
---
# Todo

## 目標

新增 Todo（待辦）功能：`New Todo` 可手動填表，或用一句話描述由 Claude 拆成欄位；待辦可屬於專案、專案的 Task，或放在統一的 Todo 專案；Todo 頁面集中列出所有待辦，顯示總數、逾期與 7 天內到期，依期限分組，可依類型、份量、標籤、交辦人篩選並搜尋，附件資料夾與連結可一鍵開啟；`Done` 回顧列表；打開 Keel 時在 Project Panel 顯示期限提醒（Schedule 完成後一併納入）。

## 現況與結論

- **開發項目全部完成**（2026-12-20，本 session）：待辦檔格式與資料層（`src/todos.js`）、Settings 頁（`src/settings.js`）、Todo 頁面（統計、分組、搜尋篩選、`New Todo`／`Edit`、處理紀錄、連結與附件、`Done`）、Project Panel 期限提醒（`Reminders`）、Project View 的 Todos 區塊與 session 按鈕、一句話建立（`Fill with Claude`）、Keel 規則 v3 的待辦格式、使用說明（`docs/guide.md`）。`npm test` 50 個全部通過，各階段都實際開 Keel 驗證過。
- 規格與用詞見 `docs/glossary.md`「Todo（待辦）」「設定（Settings）」「期限提醒（Reminders）」；使用方式見 `docs/guide.md`「Todo（待辦）」「Settings」；決策見 README「試了什麼／結論」2026-12-20 各條。
- 重點規則：
  - 存放：屬於專案 → `<專案>/todos/<建立日期>-<標題>.md`；不屬於既有專案（提醒類與需要 session 的都算）→ 統一 Todo 專案（Settings 指定），它的待辦也有 session 按鈕。
  - 分組用「7 天內」（`Next 7 Days`＝明天到第 7 天），統計 `Due in 7 Days`＝今天＋7 天內。
  - 一句話建立：`claude -p`＋Haiku＋只用訂閱登入（移除 `ANTHROPIC_API_KEY`、`--setting-sources ""`），專案／Task 不交給 Claude。
  - Keel 規則改版到 v3：既有專案（keel、AP2、AP2/MAIN、DWTEK）要重開 Keel 後各按一次 `Update CLAUDE.md`。
- 暫定、可再調整：待辦建立後不能換專案；不監看 `todos/`（外部改動按 `Refresh`）；提醒最多 8 列；`Make Task` 用標題當 Task 名稱。
- 尚未驗證：真的開 session 後 Claude 是否照 prompt／規則寫回待辦檔；一句話建立在未登入或找不到 `claude` 時的錯誤訊息；`Choose Folder` 對話框、開連結與附件資料夾的實際效果。
- 之後：Schedule 完成後把它的期限併入 `Reminders`。Task 狀態等使用者實際試用後再決定是否改成 Done。

## 紀錄


### 2026-12-20 12:03 · session a3dce912-569e-41e6-b8e9-93e5fabc5410 · 完成 Todo 全部開發：資料層、Settings、Todo 頁面、期限提醒、Project View 區塊、一句話建立、Keel 規則 v3 與使用說明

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
- 做了什麼：實作 C7–C10。`src/main.js` 加 `todos:list`（Project Panel 的專案 ＋ 統一 Todo 專案，主程序算好分組、統計、Done 排序，補上專案名稱與附件資料夾是否存在）、`todos:create`／`update`／`addLog`／`open`／`attachments`／`openLink`；畫面新增 `#todo-view`（統計、`Open`／`Done` 分頁、搜尋、四個篩選、依期限分組、展開詳細、`New Todo`／`Edit` 表單、未設定統一 Todo 專案的通知），入口在 Project Panel 右上角與 Sidebar 的 `Todos`；畫面切換改成共用的 `showView`／`enterView`／`leaveView`（記住從哪進來，Back 回去）。`src/todos.js` 的 `updateTodo` 支援改「## 說明」，加 1 個測試。
- 決定（Claude 自行決定，已告知使用者，可調整）：專案建立後不能改，理由是要搬檔案與附件資料夾，需要時再做；標籤先手動逗號輸入，D13 再由 Claude 產生；分組由主程序算好再傳給畫面，避免畫面重寫一份規則；不監看 `todos/`，外部改動按 `Refresh`。考慮過：監看各專案 `todos/`（專案多時監看數量大，先不做）。
- 驗證：`npm test` 43 個全部通過。實際啟動 Keel（獨立 userData ＋ 暫存統一 Todo 專案，scratchpad 的 Electron 驅動腳本，只寫暫存資料夾）：未設定時顯示通知、設定後消失；統計 3 Open／1 Overdue／0 Due This Week 與分組符合種子資料；`New Todo` 建立的檔案欄位正確（期限、類型、標籤、連結、交辦人、說明）並自動展開；處理紀錄 Enter 寫入檔案；搜尋「板廠」、篩選 Hard 結果正確；`Edit` 時專案鎖定、改標題不新增檔案；狀態改 Done 寫入 `closed`、出現在 `Done` 分頁；`Settings` 捷徑捲到 Todo 區塊，Back 依序回到 Todo 頁面與 Project Panel。截圖確認版面。未驗證：搜尋時輸入框保持焦點（腳本沒有先聚焦，程式上搜尋只重畫清單）、`Choose Folder` 對話框、開啟連結與附件資料夾的實際效果。
- 結論：今天（2026-12-20）是週日，「本週」只剩今天，明天到期的待辦算 Later，統計的本週到期為 0；符合既定規則，但週日看起來不直覺，之後可考慮改成「7 天內」。
- 決定（使用者）：「本週到期」改成「7 天內到期」。分組 `Next 7 Days`＝明天到第 7 天（不看星期幾），統計 `Due in 7 Days`＝今天＋7 天內。理由：週日時「本週」只剩當天，明天到期的不算，不直覺。考慮過：維持本週（符合月曆習慣，但週末幾乎沒參考價值）。
- 驗證：`npm test` 43 個全部通過（分組測試改為 7 天內，新增週日跨週的案例）；重跑 Keel 驅動腳本，統計為 3 Open／1 Overdue／1 Due in 7 Days，明天到期的待辦歸在 Next 7 Days。
- 決定（使用者）：目標文字「本週到期」改為「7 天內到期」，與實作一致。
- 做了什麼：實作 D14。`src/main.js` 把讀待辦抽成 `collectTodos()`，新增 `todos:reminders`（用 `todos.reminders` 與 Settings 的 `remindDays`）；Project Panel 上方加 `#reminders` 區塊（`Reminders`、逾期／N 天內到期數量、`Open Todos`），每次 `renderProjects` 時重新讀取；點一列打開 Todo 頁面並展開該待辦。glossary 新增「期限提醒（Reminders）」，CHANGELOG、README 已記。
- 決定（Claude 自行決定，可調整）：只列期限是日期的待辦（做完回報、被問到再做不列）；最多 8 列，其餘「+N more」；回到 Project Panel 或按 `Refresh` 才重新讀取，不另外監看。
- 驗證：`npm test` 43 個全部通過。實際啟動 Keel（獨立 userData ＋ 暫存統一 Todo 專案，提醒 3 天）：列出逾期 2 天、1 天後、3 天後三筆，4 天後、做完回報、已完成的沒有列出；標題顯示「逾期 1 · 3 天內到期 2」；點第二列打開 Todo 頁面且「檢查測試異常」展開；全部改成完成後回到 Project Panel，提醒區塊隱藏。截圖發現多出一行「null」（`replaceChildren` 把 null 當文字），已修正並重新確認。
- 做了什麼：實作 C11–C12。`src/main.js` 新增 `todos:project`（單一專案的待辦與已結束數量），`claudeArgs` 支援 `mode.todo`（初始 prompt 加上 `todos.sessionPrompt`）；`src/todos.js` 新增 `sessionPrompt`（＋1 測試）；畫面新增 `projectTodoSection`（Project View 的 Todos 區塊）、共用的 `todoSessionButtons`（Project View 與 Todo 頁面都用）、`openTodoPage`（`New Todo` 帶入專案）。
- 決定（Claude 自行決定，可調整）：Project View 不另做表單，新增與詳細沿用 Todo 頁面；`Make Task` 用待辦標題當 Task 名稱、說明當目標，同名 Task 已存在就直接歸過去（都先確認）；從待辦開的 session 初始 prompt 請 Claude 把處理重點寫回「## 處理紀錄」並更新狀態，讓 D15 之前也能照格式寫。
- 驗證：`npm test` 44 個全部通過。實際啟動 Keel（獨立 userData、暫存專案與統一 Todo 專案；node-pty 換成只記錄參數的假物件，不真的啟動 claude）：Todos 區塊顯示 2 筆與「另有 1 個已結束」；有 Task 的顯示 `Open Session`，沒 Task 的顯示 `New Session`、`Make Task`；`Open Session` 的參數為 `--name 電路檢查` 且初始 prompt 指向待辦檔；`Make Task` 建立 Task（目標＝說明）、待辦 `task` 改指向它、開 session，之後按鈕變 `Open Session`；`New Todo` 表單專案預設為該專案；Todo 頁面上統一 Todo 專案的待辦沒有 session 按鈕；從 Todo 頁面開未歸類 session 的 cwd 是該專案、沒有 `--name`、prompt 指向待辦檔。截圖確認版面。未驗證：真的啟動 claude 後 Claude 是否照 prompt 寫回待辦檔。
- 決定（使用者）：統一 Todo 專案放兩種待辦：不需要 session 的提醒類（採購、申請料號…）與需要 session 但不屬於既有專案的。因此它的待辦也顯示 `New Session`／`Make Task`（開在 Todo 專案），提醒類不按即可。考慮過：Todo 專案的待辦一律沒有 session 按鈕（C11–C12 原本的實作，Claude 誤讀規格）；加「需要 session」欄位或依類型隱藏（多一個要填的欄位，沒必要）。
- 決定（使用者）：D13「一句話建立」不猜專案／Task：預設統一 Todo 專案，需要歸到專案或 Task 時使用者在表單自己選；Claude 只拆標題、交辦人、期限、份量、類型、標籤、說明。理由：明確屬於某專案的待辦使用者會直接選，其餘放 Todo 專案即可，猜錯反而要改。
- 做了什麼：`todoSessionButtons` 拿掉「Todo 專案的待辦不顯示」的條件；`collectTodos` 在統一 Todo 專案不在 Project Panel 清單時也補進 `projects`（session 按鈕要知道它的 Task）。glossary「存放」「Session」、README 已更新。
- 驗證：`npm test` 46 個全部通過（含開發內容討論 session 新增的測試）；重跑 Keel 驅動腳本，Todo 頁面上統一 Todo 專案的「繳電話費」顯示 `New Session`、`Make Task`，其他按鈕與參數不變。
- 結論（官方文件查證，D13 呼叫方式）：(A) 用使用者本機、未修改的 `claude -p` 搭配使用者自己的訂閱登入：法律頁允許使用者以自己的訂閱登入未修改的 Claude Code binary（https://code.claude.com/docs/en/legal-and-compliance.md），用量算進訂閱額度（https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan，摘要閱讀、非逐字）；`--json-schema` 搭配 `--output-format json`，結果在 `structured_output`（https://code.claude.com/docs/en/headless.md、https://code.claude.com/docs/en/cli-reference.md）。(B) `--bare` 不載入設定，但不能用訂閱登入、需要 API key。(C) Agent SDK：第三方產品不得提供 claude.ai 登入，要用 API key（https://code.claude.com/docs/en/agent-sdk/overview.md）。(D) 直接呼叫 API：要 API key，claude-haiku-5-5 每百萬 token 輸入 0.10、輸出 0.50 美元（https://platform.claude.com/docs/en/about-claude/pricing）。B、C、D 都要 Keel 經手 API key，與「Keel 不處理憑證」衝突。另：`-p` 模式下環境變數 `ANTHROPIC_API_KEY` 優先於訂閱登入（https://code.claude.com/docs/en/authentication.md）。Keel 在第三方 app 啟動 CLI 這個情境，文件沒有逐字寫到，屬推論；公開發佈前再確認。
- 驗證（本機實測，Claude Code 2.1.302，空資料夾，移除 `ANTHROPIC_API_KEY`）：`claude -p --output-format json --json-schema <schema> --tools "" --no-session-persistence --setting-sources "" --model haiku --system-prompt <prompt> "<一句話>" < /dev/null` 可用：`--tools ""` 不影響結構化輸出，`num_turns` 2，每句約 4–5 秒，輸入約 2,200 token，`is_error` false。不加 `--setting-sources ""` 時會載入使用者的全域 `~/.claude/CLAUDE.md`（模型能引用其第一個標題），輸入多 1,400 token；加了就不會。沒有導向 stdin 時會等 3 秒並警告。四句測試結果：交辦人、期限（日期／report／on-request）、份量、類型、沿用既有標籤大致正確；「老闆問起再整理」把老闆當交辦人（可接受，表單可改）；「下週三」依週一起算換成 2026-12-23。
- 決定（使用者）：D13 用 `claude -p`、模型用 Haiku、只用訂閱方式不另外計費（呼叫時移除 `ANTHROPIC_API_KEY`）。理由：Keel 不經手憑證，也不想另外付 API 費用。考慮過：Agent SDK、直接呼叫 API、`--bare`（都要 API key）；模型用 Claude Code 預設（較慢、吃額度較多）；保留 `ANTHROPIC_API_KEY`（有設時會改成 API 計費）。
- 決定（使用者確認）：一句話建立只是填表的另一個入口，不用時照樣手動填；Claude 填完每個欄位都能改，按 `Create` 才寫入。
- 做了什麼：實作 D13。`src/todos.js` 新增 `parseSchema`（類型 enum 用 Settings 清單）、`parsePrompt`（今天日期與星期、交辦人／期限／份量規則、既有標籤）、`normalizeParsed`（日期格式、類型清單、份量預設 normal、標籤去重），＋3 測試；`src/main.js` 新增 `todos:parse`（spawn `claude -p`，cwd 為系統暫存資料夾、stdin 關閉、90 秒逾時、`is_error` 或沒有 `structured_output` 時顯示錯誤）；`New Todo` 表單最上方加「一句話」輸入框與 `Fill with Claude`（Enter 也可），填入後原句放說明（說明空的才放）。glossary、CHANGELOG、README 已記。
- 驗證：`npm test` 49 個全部通過。實際啟動 Keel、真的呼叫 `claude -p`（訂閱登入，暫存統一 Todo 專案，既有標籤 PCB／板廠／報價）：開表單時「一句話」已聚焦；Enter 後顯示「Claude 整理中…」，約 5 秒填好：標題「與板廠確認A板交期並詢問報價」、交辦人王經理、期限 2026-12-23、Hard、聯絡回報、標籤沿用板廠與報價、說明為原句、專案維持統一 Todo 專案；按 `Create` 後檔案欄位正確。截圖確認版面。未驗證：未登入或 claude 不在 PATH 時的錯誤訊息。
- 做了什麼：先 commit 並 push Todo 進度（9b25b4f；用 patch 排除開發內容討論 session 的段落），README 條目被 `git apply --unidiff-zero` 插到「## 參考來源」底下，另補 c8d44f0 修正（不改寫已 push 的歷史）；通知開發內容討論 session，它 commit 5df9b5b（規則版本號）後再做 D15。
- 做了什麼：實作 D15。`src/rules.js` 的 BODY 加「## Keel：待辦（Todo）」段（待辦檔位置、frontmatter 欄位與代碼、處理紀錄、狀態怎麼改、不屬於這個專案先問使用者），`VERSION` 2 → 3（開發內容討論 session 提醒：BODY 改了要升版，否則已更新過的專案不會被提示）；`test/rules.test.js` 加 1 個測試。glossary、CHANGELOG、README 已記。
- 驗證：`npm test` 50 個全部通過；這個 repo 的 `CLAUDE.md` 現在 `rulesStatus` 為 `outdated`，重開 Keel 會出現 `Update CLAUDE.md`。
- 做了什麼：收尾。`docs/guide.md` 補上 Project Panel 的 `Reminders`／`Todos`／`Settings`、Sidebar 的 `Todos`、Project View 的 Todos 區塊、「Todo（待辦）」與「Settings」操作說明、資料存放位置（`todos/`、`settings.json`）、待辦檔格式、架構（`src/todos.js`、`src/settings.js`、yaml、IPC、從待辦開 session 與一句話建立的參數）、測試清單、已知限制；glossary 的「Todo（待辦，規劃中）」拿掉「規劃中」；「現況與結論」整段改寫為完成狀態。
- 決定（Claude 自行決定）：Task 狀態先維持 Active，等使用者實際試用（含按 `Update CLAUDE.md`、真的開 session 處理待辦）後再決定是否改 Done，因為仍有未驗證項目。
