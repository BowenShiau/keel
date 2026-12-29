# Keel

一個桌面 IDE（可執行檔），用來取代「開 terminal → 跑 `claude`」的工作方式，並把 AI 對話與專案管理整合在同一個地方。

> 名稱由來：Keel＝船的龍骨，撐起整艘船的骨架；也表示它是一個之後會持續往上加功能的平台。

## 怎麼跑
**試用（不需要 Git 或 GitHub 帳號）**：先裝 Node.js 與 Claude Code，再在 PowerShell 執行

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/BowenShiau/keel/main/scripts/install.ps1))) -Ref v0.3.4
```

最後的 `-Ref v0.3.4` 是要裝的版本（目前最新是 0.3.4），換成其他版本號就能裝舊版。詳見 [`docs/install.md`](docs/install.md)。

**開發**：安裝需求與步驟見 [`docs/setup.md`](docs/setup.md)。裝好後在本資料夾執行 `npm start`。

使用方式與架構見 [`docs/guide.md`](docs/guide.md)。

## 目標
- **編輯模式**：跟 AI（目前是 Claude）對話，進行專案任務。取代在 terminal 開 Claude Code session。
- **專案管理模式**：
  - 專案面板：列出目前正在進行的專案。
  - 專案細節：點進專案後可以看時間軸、待辦事項等管理專案需要的資訊。
- **可擴充**：之後還會加功能；架構上不綁定單一 AI 供應商。

## 目前狀態
- 2026-12-17：命名定案；AI 對話方式、概念與記憶管理、MVP 範圍定案；獨立為開源 repo；框架（Electron）、VS Code 整合方式定案。需求討論告一段落。
- 2026-12-17：**技術驗證雛型可運作**：Electron 視窗內 Terminal 跑 `claude`、Composer 多行送出、貼上／拖入圖片與檔案、`Open in VS Code`。`Change Folder` 為雛型暫代，之後由 Project Panel 取代。下一步：繼續在原本的 terminal 開發到一定程度，再切換到 Keel 內開發。

## 待釐清的問題
- [x] 「跟 AI 對話」的實作方式（→ 內嵌 terminal + 編輯框，見下方結論）：包一層 Claude Code CLI（例如內嵌 terminal 或用 headless 模式）？用 Claude Agent SDK？或直接呼叫 Claude API？
- [x] 桌面框架（→ Electron）：Electron、Tauri，或其他？
- [x] 「編輯模式」要不要包含程式碼編輯器（→ 不內建，改用 `Open in VS Code`，見下方結論）：類似 VS Code，還是以對話為主？
- [x] 專案資料存哪裡（→ 專案主資料夾 `tasks/`，見 `docs/glossary.md`）：沿用現有 Obsidian vault 的 `專案進度/_index.md`、`專案步驟.md`，還是 Keel 自己的資料格式？
- [x] 跟作者既有的 cc-status-dashboard 的關係（→ 只參考做法，見下方結論）
- [ ] 技術驗證：Electron ＋ xterm.js ＋ node-pty 在 Windows 內嵌 terminal 跑 `claude`、Composer 送文字進 terminal（下一步）
- [x] 第一版（MVP）的範圍（→ 見下方結論）。
- [ ] 遠端操作的聊天畫面：手機改用自己的聊天介面顯示對話（讀 Claude Code 存在本機的對話紀錄 `.jsonl`），版面不綁 terminal 寬度，像 Claude Code 的 Remote Control；等核准權限、選擇選項等只出現在 terminal 的畫面要怎麼處理待確認。

## 試了什麼／結論
- 2026-12-17：**AI 對話採「內嵌 terminal 跑 `claude` + 編輯框」**。Keel 提供多行編輯框（可貼圖），寫好後整段推進 terminal；圖片存檔後以路徑插入。理由：保留 Claude Code 全部功能，且用 claude.ai 訂閱登入沒有政策疑慮（Agent SDK 文件：未經核准，第三方產品不得提供 claude.ai 登入，見 [agent-sdk overview](https://code.claude.com/docs/en/agent-sdk/overview.md)）。headless / SDK 之後再評估。
- 查證筆記（官方文件）：
  - 多行輸入：`Ctrl+J` 或 `\`+Enter 所有 terminal 可用；Shift+Enter 需 Windows Terminal 1.25+（[terminal-config](https://code.claude.com/docs/en/terminal-config.md#enter-multiline-prompts)）
  - 關聯資料夾：`--add-dir` / `permissions.additionalDirectories`；預設不載入其 CLAUDE.md，需 `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1`（[memory](https://code.claude.com/docs/en/memory.md#load-from-additional-directories)）
  - 訂閱登入下 `claude -p` / Agent SDK 用訂閱額度（[support](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-plan)）
  - Task ↔ Session 串接可用的 CLI 參數（[cli-reference](https://code.claude.com/docs/en/cli-reference.md)、[sessions](https://code.claude.com/docs/en/sessions.md)、[hooks](https://code.claude.com/docs/en/hooks.md)）：
    - `--session-id <uuid>`：啟動時指定 session ID → Keel 事先產生 UUID，就知道 ID
    - `--name` / `-n`：session 顯示名稱（`/resume` 清單與 terminal 標題）
    - `claude "query"`：以初始 prompt 啟動互動模式（是否自動送出待實測）
    - `--append-system-prompt`：互動模式可用；resume 時沿用記錄下來的 prompt
    - `--resume <session-id>`：可在任何目錄執行
    - `SessionEnd` hook：輸入含 `session_id`、`transcript_path`、`cwd`、`reason`；預設 timeout 1.5 秒
    - 文件提醒 transcript JSONL 格式不保證穩定，宜用 hook／statusline 輸入
- 2026-12-17：**概念與記憶管理定案**：Project → Task → Session 三層；每個 Task 一份進度檔放 `tasks/`，不依賴 transcript。詳見 [`docs/glossary.md`](docs/glossary.md)（用詞唯一依據）。
- 2026-12-17：**MVP 範圍定案**：
  1. Project Panel（手動加入 ＋ 讀 `~/.claude/projects` 自動帶入；顯示 Task 數與狀態）
  2. Project View（Task 清單、`New Task`、`New Session`、`Resume`）
  3. Session 畫面（內嵌 terminal 跑 `claude` ＋ Composer）
  4. 進度檔機制（產生 `CLAUDE.md` 規則、`tasks/_index.md`；`End Session` 更新進度檔）
  5. Git 整合：`End Session` 會把未 commit／push 的變更一併 commit + push；session 中可按 `Commit & Push` 隨時存檔（2026-12-17 追加）
  6. `Open in VS Code`：Keel 自動產生 `<專案>.code-workspace`（`folders` ＝ 主資料夾 ＋ 關聯資料夾），以它開啟 VS Code（2026-12-17 追加）
  - 第二版追加：按 `Open in VS Code` 時若缺語言設定，Keel 請 Claude 依專案結構產生（C/C++ 的 `.vscode/c_cpp_properties.json`、Python 的 `.vscode/settings.json`、Verilog 擴充套件設定），使用者確認後寫入。
  - 第二版再做：`Create Project` 初始化範本、關聯資料夾管理視窗、搜尋、Unassigned session 自動歸類。
- 2026-12-17：**獨立為開源專案**（原本在作者的研究場 repo 內討論，尚未 commit 前即移出）。Keel 只啟動使用者本機的 `claude` CLI，由使用者用自己的帳號登入，Keel 不代為登入（推論：因此不涉及上述「第三方提供 claude.ai 登入」限制；正式發佈前再查證）。授權條款：MIT。
- 2026-12-17：**桌面框架採 Electron**。理由：核心功能是內嵌 terminal，xterm.js + node-pty 在 Electron 上最成熟（VS Code 同一套；推論，實作前查官方文件確認）。代價：程式語言為 TypeScript，作者熟悉的是 C/C++、Python、Verilog。
- 2026-12-17：**程式碼編輯交給 VS Code，Keel 不內建編輯器**。Keel 提供 `Open in VS Code` 按鈕（呼叫 `code <路徑>`），另開 VS Code 視窗編輯使用者專案的程式碼（C/C++、Python、Verilog…）。
  - 考慮過的方案：(A) 外部開啟 VS Code ← 採用；(B) 在 Keel 內嵌網頁版 VS Code（太重、相容性問題多）；(C) Keel 改做成 VS Code 擴充套件（會失去獨立執行檔）。
  - 曾評估內建 Monaco Editor：`monaco-editor@0.52.2` 內建 `verilog`（`.v`、`.vh`）、`systemverilog`、`cpp`、`python` 語法上色（見 [unpkg 套件內容](https://unpkg.com/monaco-editor@0.52.2/esm/vs/basic-languages/)）。技術可行，但既然用 VS Code，就不需要。
- 2026-12-17：**VS Code 設定整合**：Ctrl+左鍵跳到定義需要語言設定。作者既有專案的實例：C/C++ 擴充套件的 `.vscode/c_cpp_properties.json`（`includePath`、`compilerPath`、`defines`），以及 `.code-workspace`。分工：
  - `.code-workspace`：規則固定 → Keel 自動產生（MVP）。
  - 語言設定：每個專案不同 → 交給 Claude 判斷產生、使用者確認（第二版）。
  - 待查證：Python 直譯器設定鍵名、Verilog 擴充套件與 ctags 需求（作者目前使用的 Verilog 擴充套件待確認）。
- 2026-12-17：**與 cc-status-dashboard 的關係**：不整合，只參考它讀 `~/.claude/projects` 的做法來實作 Project Panel 的自動帶入。

- 2026-12-17：**Project View 設計**：放在 Session 畫面裡（Sidebar 選專案 → 右側先顯示 Task 清單，開 session 後才有分頁與 Terminal；有問題再改）。`New Task` MVP 只做手動輸入名稱，Claude 建議名稱放第二版。已有 session 的專案，點卡片仍直接回到 session 分頁。
  - Task 下開 session：Keel 產生 UUID → `claude --session-id <uuid> --name "<Task>" --append-system-prompt "<先讀 tasks/<Task>.md…>"`，並把 session ID 記入進度檔供 `Resume`。
  - `End Session` 由 Keel 在 session 關閉前送指令給 Claude（更新進度檔 → commit → push），不依賴 `SessionEnd` hook（1.5 秒 timeout）。
- 2026-12-17：**跨專案交接（第二版）**：使用情境是對方 session 通常開著，例如在 PD session 請 Claude 告訴 AIO session 照同樣格式寫文件。做法沿用 Claude Code 內建的 session 間傳訊息（Keel 裡的 session 就是一般的 `claude`，現在就能用）；Keel 第二版只需讓使用者看得出每個分頁的收訊名稱（如 `main-3f`）。收訊名稱怎麼產生、`--name` 是否影響它，待實測。交接箱（對方未開時）與 `Send to…` 暫不做。
- 2026-12-17：**版本管理與 v0.1.0**：加入 `CHANGELOG.md`；版本號採語意化版本，`package.json`、`Version` 選單、git tag `v<版本>`、CHANGELOG 標題四者一致。MVP 定為 `v0.1.0`。目前只打 tag，GitHub Release 等有 `.exe` 可下載時再建。發版流程寫在 `CLAUDE.md`「發版」。
- 2026-12-17：**測試進 repo**：`npm test` 跑 `test/*.test.js`（Node 內建 `node:test`，不加套件），涵蓋 `src/tasks.js` 與 `src/rules.js`，共 17 個測試。介面測試尚未自動化。
- 2026-12-17：**MVP 完成，撰寫 `docs/guide.md`**：使用說明（快速上手、畫面導覽、常用操作、資料存放位置）與架構（程序與檔案、IPC、session 啟動參數、進度檔資料流、設計理由）。
- 2026-12-17：**加入 `Version` 選單**：視窗上方顯示開發者 bowen、版本號、版本日期，資料放在 `package.json`（`author`、`version`、`versionDate`），只需改一個地方。原本隱藏的選單列改為顯示，只有這一個選單。
- 2026-12-17：**CLAUDE.md 的 Keel 規則（MVP 第 4 項完成）**：Keel 在專案 `CLAUDE.md` 寫入一段用標記包住的規則（先讀 `tasks/_index.md`、進度檔格式、目標不自行修改、session 標題格式），讓直接開 `claude` 時也照規則走。改使用者檔案前先在 Project View 顯示提示列，可 `Preview` 內容，按 `Add to CLAUDE.md` 才寫入；規則改版時顯示 `Update CLAUDE.md`，只改寫標記之間；`Don't Ask Again` 之後不再提示（目前沒有介面可以取消，要改 `projects.json`）。規則內容在 `src/rules.js`。
- 2026-12-17：**`tasks/_index.md` 不進 git**：實測 `End Session` 時，Claude 改完進度檔馬上 commit，Keel 約 300 ms 後才重新產生 index，commit 包到舊版。改為把它當衍生檔：Keel 在 `tasks/` 建立 `.gitignore` 排除它，打開專案時重新產生。取代原本「commit 前請 Claude 等 1 秒」的指令。代價：不透過 Keel、直接開 `claude` 時，index 可能不是最新。
- 2026-12-17：**移除 `Open in VS Code`，取消 MVP 第 6 項（自動產生 `.code-workspace`）**：使用者實際使用後覺得只開資料夾沒什麼用。VS Code 只留給 `Open File` 開進度檔。第二版「請 Claude 產生語言設定」也一併擱置，需要時再討論。
- 2026-12-17：**`End Session`／`Commit & Push`（MVP 第 3、5 項）**：由 Keel 把固定格式的指令（`【Keel：Commit & Push】`／`【Keel：End Session】`，內容在 `src/tasks.js`）以貼上方式送進目前 session，Claude 負責更新進度檔、撰寫 commit 訊息、commit + push；Keel 自己不跑 git。`End Session` 後分頁標成「結束中」，按鈕變 `Close Session`，使用者看完回報再關。未歸類 session 結束時由 Claude 建議歸到哪個 Task，使用者確認後才寫入。不用 `SessionEnd` hook，因為它預設 timeout 只有 1.5 秒。
- 2026-12-17：**待辦：打包成安裝檔**（MVP 完成後）：目前換電腦要裝 Node.js、`git clone`、`npm install` 後從原始碼執行（見 `docs/setup.md`）。之後用 electron-builder 之類的工具打包成 `.exe`，讓使用者不必裝 Node.js。
- 2026-12-17：**Task 加上目標、狀態切換、Delete、session 標題**：實測發現建立 Task 後沒地方寫目的，第一個 session 只能回「尚未定義」；清單也只看得到一句 summary，看不到各 session 做了什麼。改為：`New Task` 表單填名稱＋目標（寫入進度檔「## 目標」，由使用者決定、Claude 不自行改）；展開 Task 顯示目標、現況與結論、各 session 的一句話標題與紀錄（標題由 Claude 依系統提示更新）；點狀態標籤切換 Active／Paused／Done，Done 收在最下面；`⋯` → `Edit Goal`／`Delete`（有執行中 session 時擋下，確認視窗說明只有 commit 過才救得回）。
- 2026-12-17：**`tasks/_index.md` 改為監看檔案自動更新**：原本只在 Keel 建 Task／開 session 時重新產生，Claude 改了進度檔的 frontmatter 後總覽會落後。改成 Keel 讀過專案的 Task 清單後就用 `fs.watch` 監看 `tasks/`，任一 Task 檔變動（300 ms 內合併）即重新產生 `_index.md`，並通知畫面重繪 Project View。忽略 `_index.md` 自身的事件以免迴圈。

- 2026-12-18：**下一階段（v0.2）方向**（2026-12-19 改稱 v0.3：v0.2.0 先發給別人試用，內容是關聯資料夾與 Session 狀態）：先讓自己用得順，打包成 `.exe` 放最後。新增兩個頁面：**Schedule**（時程：甘特圖、milestone、會議紀錄、小報告）與 **Wiki**（對 Keel 管理的文件提問，回答附出處）。順序：文件架構 → Schedule → Wiki。文件架構與已定規則見 [`docs/glossary.md`](docs/glossary.md)「文件架構：Schedule 與 Wiki」；`schedule.yaml` 用 YAML；時間用日曆天，甘特圖對應實際日曆（含週末、國定假日），工期由使用者自行調整。Wiki 知識條目在 `Add to Wiki` 或 `End Session` 時由 Claude 依進度檔提議、使用者確認；`Pending` 列出未被條目引用的紀錄防止遺漏。Schedule 支援相依關係（`after`，前一項延期後面自動推）；milestone 固定在 T+n；同一個 Task 可加進多個 Schedule。
- 2026-12-18：**Schedule 技術選型**：
  - **甘特圖自己用 SVG 畫**。理由：時間軸上可點擊的小報告標記只有商業版套件現成支援（dhtmlx-gantt 的 `addTaskLayer` 屬 PRO，見 [editions comparison](https://docs.dhtmlx.com/gantt/guides/editions-comparison/)）；我們的甘特圖唯讀、兩層、以天為單位，自己畫可控且不加依賴。排除：frappe-gantt（無階層、里程碑）、vis-timeline（無依賴箭頭）、Google Charts（無法離線）、apexcharts（授權複雜）、Bryntum（商業授權）。
  - **YAML 用 [`yaml`](https://github.com/eemeli/yaml)**（ISC）：寫回時保留註解與空行；`js-yaml` 不支援（[#624](https://github.com/nodeca/js-yaml/issues/624)）。
  - **國定假日**：內建 2017–2027 資料（來源：行政院人事行政總處「政府行政機關辦公日曆表」，[data.gov.tw/dataset/14718](https://data.gov.tw/dataset/14718)，[政府資料開放授權條款](https://data.gov.tw/license)，須標示出處）；`Refresh` 從 [ruyut/TaiwanCalendar](https://github.com/ruyut/TaiwanCalendar) 的固定網址更新，失敗時用內建資料；可手動新增／覆寫單日；沒資料的年份只標週末。存成 `holidays/<國家>/<年>.json`，目前只做台灣。待驗證：官方「是否放假」欄位是否已含週末與補班。
- 2026-12-18：**關聯資料夾先於 Schedule 實作**。路徑寫進專案 `.claude/settings.local.json` 的 `permissions.additionalDirectories`（本機、不進 git，直接開 `claude` 也生效），描述與「是否載入其 `CLAUDE.md`」存 Keel 設定檔，載入與否每個各自勾選、預設不載入（`CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1`）。Project View 顯示資料夾圖（主資料夾在中間、關聯資料夾圍繞、線上標描述）。考慮過：只存 Keel 設定檔（直接開 `claude` 不會帶入）、存進 repo（絕對路徑違反開源規則）。
- 2026-12-18：**關聯資料夾實測**（Claude Code 2.1.302，Windows，`claude -p --permission-mode default`）：
  - `settings.local.json` 的 `additionalDirectories` 可用絕對路徑，`C:\\...`（JSON 跳脫的反斜線）與 `C:/...` 都生效；沒列進去的資料夾讀取會被拒絕。
  - `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1` 只載入 `--add-dir` 帶入資料夾的 `CLAUDE.md`，settings 的 `additionalDirectories` 不受影響；沒設這個變數時，`--add-dir` 也不載入。設計可照原案實作。
  - 載入與否是看模型能否說出 `CLAUDE.md` 裡的測試字串判斷的，對照組結果一致，但不是直接檢查 context。
- 2026-12-18：**關聯資料夾介面**：放在 Task 清單上方、可收合；資料夾圖與清單都顯示，操作集中在清單（圖只用來看關係）；先選資料夾再填描述；`Edit` 可改描述和路徑；`Remove` 要確認；settings 裡原有的 `additionalDirectories` 照樣列出（路徑以 settings 為準）；變更只對新 session 生效並提示。細節見詞彙表「關聯資料夾的介面」。考慮過：只有圖、點節點操作（路徑和勾選狀態不好讀）；只管 Keel 加的路徑（要另外記來源，兩邊容易不一致）。
- 2026-12-19：**Session 狀態（`Working`／`Needs you`）讀 terminal 標題判斷**。Claude Code 會把標題設成 `✳ <標題>`（閒置）或 `◐`／`◑`…（工作中），Keel 用 xterm.js 的 `onTitleChange` 判斷。考慮過：官方的 OSC 7501（Program Status Protocol，[terminal-config](https://code.claude.com/docs/en/terminal-config)）——實測 Windows ConPTY 會先自行回應 DA1，Claude 收不到 Keel 的支援回覆，判定不支援；hooks（`Stop`、`PermissionRequest` 等，[hooks](https://code.claude.com/docs/en/hooks)）——可再分出「等核准」，但要多一條 hook 回報管道，需要時再加。風險：標題格式文件沒寫，改版可能失效。
- 2026-12-19：**發 v0.2.0 給別人試用，用安裝腳本從原始碼安裝**。`scripts/install.ps1` 下載 tag 的原始碼壓縮檔（GitHub 自動產生，公開 repo 不需登入）→ `npm install` → 下載 Electron → 建捷徑；裝在 `%LOCALAPPDATA%\Programs\Keel`，重新執行即更新。腳本只用 ASCII：Windows PowerShell 5.1 讀沒有 BOM 的檔案會用系統 codepage，中文會亂碼。考慮過：打包成 `.exe`（不用裝 Node.js，但要處理 node-pty 原生模組與程式碼簽章，放到之後的 Task）；只寫手動步驟（要裝 Git、步驟多）。原本的 v0.2（Schedule、Wiki）改稱 v0.3。
- 2026-12-20：**Keel 文件格式（為 Wiki 準備）**：所有 Keel 文件共用 frontmatter（`type`：task／todo／report／meeting／wiki／doc，`schedule.yaml` 用 `type: schedule`；`created`、`updated`、選填 `tags`）；session 底下每天加 `#### 日期` 小標題；紀錄以「做了什麼／決定／結論／驗證／參考」開頭，「決定」附理由與考慮過的方案；session 產出的分析文件用 `type: doc` 收錄。理由：進度檔只留摘要、transcript 會被清除，Wiki 要能低 token 定位出處並抓出決定與結論。寫進 Keel 規則與系統提示；既有專案的進度檔（keel、myKicad 的 AP2、AP2/MAIN、DWTEK）與 AP2 的分析文件已補齊。細節見 `docs/glossary.md`「Keel 文件格式」。
- 2026-12-20：**遠端操作（`Remote`）採 Keel 自建網頁＋Cloudflare Quick Tunnel**。需求：長時間執行的 session 要能用沒裝 App、不登入帳號的手機或電腦操作。理由：Claude Code 的 Remote Control（[文件](https://code.claude.com/docs/en/remote-control.md)）在 Keel 實測可用，但要登入 claude.ai，使用者不想在其他裝置登入；Quick Tunnel 是唯一電腦端與訪客端都免帳號、沒有警告頁的通道（[文件](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/)）。考慮過：ngrok（電腦端要帳號、瀏覽器先卡警告頁）、Microsoft Dev Tunnels（免登入模式並不更安全，TLS 一樣在服務端解開，且電腦端要登入、有警告頁，[security](https://learn.microsoft.com/en-us/azure/developer/dev-tunnels/security)）、Tailscale Funnel（要帳號、beta）、只限同網段（離開就不能用）。代價：Cloudflare 技術上看得到傳輸內容（使用者接受）；無 SLA、官方定位測試用。安全靠 Keel：長隨機 token＋PIN（錯 5 次鎖）、單一裝置、12 小時與 session 關閉即失效。`cloudflared` 由使用者自行以 winget 安裝。規格見詞彙表「遠端操作」。
- 2026-12-20：**Keel 規則加上版本號**：`CLAUDE.md` 規則的開始標記帶 `v<版本>`（沒有的算 v1），Keel 比較版本：比自己舊 → `Update CLAUDE.md`；比自己新 → 只提示更新 Keel、拒絕覆寫。理由：原本「內容不同就算舊版」，舊版 Keel 打開新專案時會提示更新而把規則降版；比照一般軟體「舊版開新檔提示更新軟體」。限制：0.2.0 已發出、沒有這個判斷，退回 0.2.0 時要靠 CHANGELOG 提醒。
- 2026-12-20：**功能不預先綁版本號**：規劃中的功能只標「規劃中」，做完再依 SemVer 決定發哪一版。開發順序改為：Todo（待辦）→ 遠端操作 → Schedule → Wiki，打包放最後。
- 2026-12-20：**Todo 開工前的三個決定**：(1) Todo 頁面做成獨立頁面，從 Sidebar／Project Panel 進入，Project View 另有該專案的 Todo 區塊；(2) 先做 `Settings` 頁，設定寫進 `<userData>/settings.json`，頁面有修改就更新這個檔，Todo 只讀這個檔。考慮過：先只寫設定檔、之後補介面（統一 Todo 專案的位置、類型清單一開始就要讓人改，沒介面不好用）；(3) 開發順序：待辦檔格式 → 資料層與測試 → Settings → Todo 頁面／`New Todo`／`Done` → 期限提醒 → Project View 區塊與 session 按鈕 → 一句話建立 → Keel 規則。「一句話建立」要先查官方文件，所以排在後面。
- 2026-12-20：**待辦檔格式與資料層**：`<專案>/todos/<建立日期>-<標題>.md`，frontmatter 欄位見 `docs/glossary.md`「Todo」；狀態、份量、期限種類存英文代碼（介面顯示英文），類型照存使用者設定的中文。frontmatter 改用 [`yaml`](https://github.com/eemeli/yaml) 解析，因為 `tags`、`links` 是清單，且寫回時要保留註解；`tasks.js` 原本的逐行解析不動。考慮過：自己寫簡易清單解析（不加依賴，但容易出錯）。資料層在 `src/todos.js`（讀寫、處理紀錄、分組、統計、提醒、Done 列表），`test/todos.test.js` 12 個測試。
- 2026-12-20：**Settings 統一一頁、依功能分區塊**（General、Todo，之後加 Schedule…），從 Project Panel 進入；各功能頁面放 `Settings` 捷徑直接捲到自己的區塊。理由：提醒天數同時管 Todo 與 Schedule，綁在單一功能頁面會沒地方放；之後的設定也有固定位置。考慮過：設定綁在各功能頁面裡（使用者原本的想法，用捷徑達到同樣的便利）。改了即存、沒有 Save 按鈕。統一 Todo 專案：沒設定時進 Todo 頁面顯示通知，設定好就不再顯示（條件是「沒設定或資料夾不見」，不是「第一次進入」）；選的資料夾沒有 `CLAUDE.md` 時 Keel 建一份並加進 Project Panel。
- 2026-12-20：**Todo 頁面（C7–C10）**：獨立頁面（Project Panel 右上角、Sidebar 的 `Todos`），統計 ＋ `Open`／`Done` 分頁 ＋ 搜尋與篩選 ＋ 依期限分組，展開一列即可編輯、改狀態、加處理紀錄、開連結與附件資料夾；`New Todo`／`Edit` 共用一張表單。實作時自行決定（可再調整）：專案建立後不能改（要搬檔案與附件資料夾，需要時再做）；標籤先手動以逗號輸入，等「一句話建立」（D13）再由 Claude 產生；分組由主程序用 `src/todos.js` 算好再傳給畫面，避免畫面重寫一份規則；目前沒有監看 `todos/`，Claude 在 session 裡改了待辦要按 `Refresh`。
- 2026-12-20：**「本週到期」改成「7 天內到期」**（使用者決定）：分組 `Next 7 Days`＝明天到第 7 天，統計 `Due in 7 Days`＝今天＋7 天內。理由：原本「本週」算到週日，週日時明天到期的待辦歸到 Later、統計為 0，不直覺。考慮過：維持本週（符合月曆習慣，但週末幾乎沒有參考價值）。
- 2026-12-20：**期限提醒（D14，先做 Todo 部分）**：Project Panel 上方的 `Reminders`，列出逾期與 N 天內到期（Settings，預設 3）的待辦，沒有就不顯示；點一列打開 Todo 頁面並展開該待辦。實作時自行決定（可再調整）：只列期限是日期的待辦；最多 8 列，其餘「+N more」；回到 Project Panel 或按 `Refresh` 時重新讀取，不另外監看。Schedule 完成後併入。
- 2026-12-20：**Project View 的 Todos 區塊與 session 按鈕（C11–C12）**：區塊放在關聯資料夾與 Tasks 之間；新增與詳細沿用 Todo 頁面（`New Todo` 帶入這個專案），不在 Project View 另做一套表單。session 按鈕依規格：屬於 Task → `Open Session`；只屬於專案 → `New Session`（未歸類）或 `Make Task`；統一 Todo 專案的與已結束的沒有按鈕。從待辦開的 session 會在初始 prompt 指出待辦檔，請 Claude 照待辦格式寫回處理紀錄與狀態。實作時自行決定（可再調整）：`Make Task` 用待辦標題當 Task 名稱、說明當目標，同名 Task 已存在就直接歸過去。
- 2026-12-20：**統一 Todo 專案的待辦也能開 session；一句話建立不猜專案**（使用者決定）：Todo 專案同時放不需要 session 的提醒類（採購、申請料號…）與需要 session 但不屬於既有專案的待辦，所以它的待辦也顯示 `New Session`／`Make Task`，session 與 Task 開在 Todo 專案；提醒類不按即可，不另外加「需要 session」欄位。專案／Task 由使用者在表單選，預設統一 Todo 專案，D13 的 Claude 只拆其他欄位。修正了 C11–C12 原本「Todo 專案的待辦沒有 session 按鈕」的實作（Claude 誤讀規格「不屬於專案的提醒型待辦沒有 session 按鈕」）。
- 2026-12-20：**一句話建立（D13）用 `claude -p`、Haiku、只走訂閱登入**（使用者決定）：Keel 在背景跑使用者本機、未修改的 `claude -p --output-format json --json-schema <schema> --tools "" --no-session-persistence --setting-sources "" --model haiku --system-prompt <prompt>`，結果在 `structured_output`；呼叫時移除 `ANTHROPIC_API_KEY`（`-p` 模式下它優先於訂閱登入，[authentication](https://code.claude.com/docs/en/authentication.md)），使用者不想另外計費。考慮過：Agent SDK（第三方產品不得提供 claude.ai 登入、要 API key，[agent-sdk overview](https://code.claude.com/docs/en/agent-sdk/overview.md)）、直接呼叫 API（要 API key，[pricing](https://platform.claude.com/docs/en/about-claude/pricing)）、`--bare`（不載入設定但不能用訂閱登入，[headless](https://code.claude.com/docs/en/headless.md)），都要 Keel 經手 API key。實測（2.1.302）：`--tools ""` 不影響結構化輸出，每句約 5 秒、輸入約 2,200 token；不加 `--setting-sources ""` 會帶入使用者的全域 `CLAUDE.md`。依據：法律頁允許使用者以自己的訂閱登入未修改的 Claude Code（[legal-and-compliance](https://code.claude.com/docs/en/legal-and-compliance.md)），用量算進訂閱額度（[support](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan)）；「第三方 app 在背景啟動 CLI」這個情境文件沒有逐字寫到，屬推論，公開發佈前再確認。專案／Task 不交給 Claude；結果由 `normalizeParsed` 再檢查（日期格式、類型清單）。
- 2026-12-20：**Keel 規則加上待辦格式（D15，規則 v3）**：`src/rules.js` 多一段「## Keel：待辦（Todo）」，寫明 `todos/<建立日期>-<標題>.md` 的 frontmatter 欄位與代碼、處理紀錄格式、狀態怎麼改，不屬於這個專案的待辦先問使用者。理由：從待辦按鈕開的 session 有初始 prompt，但直接開 `claude` 或一般 session 時 Claude 不知道待辦格式。規則內容改了，`VERSION` 由 2 升為 3，既有專案按一次 `Update CLAUDE.md`。
- 2026-12-20：**Settings 移到選單列；待辦改放右側面板**（使用者決定）：`Settings` 從 Project Panel 右上角移到視窗最上方選單列、`Version` 旁邊，任何畫面都能開。視窗右側新增可收合的「右側面板」，所有畫面都顯示：上半期限提醒、下半其他進行中的待辦，附 `New Todo`／`Open Todos`；Project Panel 上方原本的 `Reminders` 區塊因此拿掉（避免重複）。理由：待辦與之後的 Schedule 不該只在 Project Panel 才看得到。考慮過：右側只放圖示按鈕與徽章（要多點一下才看得到內容）、整個 Todo 頁面改成右側面板（篩選、展開放在窄欄太擠）。實作時自行決定（可再調整）：面板寬 250px、提醒以外最多列 30 筆、收合狀態存 localStorage、回到 Keel 視窗時最多 10 秒重讀一次。
- 2026-12-20：**期限移除「被問到再做」（`on-request`）**（使用者決定）：和「做完回報」（`report`）同義，只留 `report`。舊檔的 `on-request` 讀進來當 `report`；一句話建立的 prompt 把「有人問起再做」也歸到 `report`（實測兩句都正確）。Keel 規則寫了期限代碼，所以規則由 v3 升為 v4，既有專案要再按一次 `Update CLAUDE.md`。
- 2026-12-20：**加入刪除待辦**（使用者決定）：展開後 `Delete`，先警告待辦檔與附件資料夾會一起刪除、只有 commit 過才救得回，建議不做了改 `Cancelled`。
- 2026-12-20：**為「雜事很多、要能回顧、要能快速找到某次的待辦」調整分類與搜尋**（使用者照 Claude 建議全部採用）：① 不加獨立的主題欄位，維持「類型＝做哪種事、標籤＝跟什麼有關（主題、廠商、板子）」，但**每筆都要有標籤**：手動建立沒填時，存檔後由 Claude 在背景補（`claude -p`＋Haiku，約 3–5 秒，不讓使用者等；補好通知畫面重讀）；② 搜尋不分分頁、同時找進行中與已結束的，日期（建立、到期、結束）也納入，點清單上的標籤直接篩選；③ `Done` 分頁加期間篩選（本月、上月、近三個月、今年）與這段期間的完成／取消數、各類型完成數。考慮過：加主題欄位（和標籤重疊，不知道該填哪個）；按 `Create` 時同步產生標籤（每次多等約 5 秒）；標籤欄旁加 `Suggest Tags` 按鈕（要多按一下，容易忘）。之後 Wiki 可直接問「上次跟板廠問交期是哪天」。
- 2026-12-20：**統一 Todo 專案有預設位置 `文件\Keel Todo`**（使用者決定）：Settings 的 Todo 區塊與 Todo 頁面的提示多一個 `Use Default`，一鍵建立並使用 Windows「文件」資料夾底下的 `Keel Todo`（`app.getPath('documents')`，不寫死帳號）；想放別處用 `Choose Folder` 自己選。使用者原本提議放在 Keel 安裝資料夾，但 `scripts/install.ps1` 更新時會整個刪掉安裝資料夾（待辦會消失），用原始碼執行時安裝資料夾又是 keel repo（待辦會被 commit 進開源專案），所以改放「文件」。考慮過：`%APPDATA%\keel\Todo`（和設定放一起，但是隱藏資料夾、不好找）；改安裝腳本保留子資料夾（改動多、出錯會掉資料）。
- 2026-12-20：**New Todo 改成獨立的小視窗**（使用者決定）：原本表單在 Todo 頁面裡，session 進行到一半要記待辦得切畫面，離開頁面打到一半的內容就消失。改成另一個作業系統視窗（`BrowserWindow`，永遠在最上層、沒有選單），右側面板、Todo 頁面、Project View 的 `New Todo` 都打開它；✕ 或 Esc 只隱藏、內容保留，`Create`／`Cancel` 才關掉，建立後通知主視窗展開新待辦；主視窗關閉時一起關。表單抽成 `src/renderer/shared.js` 的 `buildTodoForm`，主視窗的 `Edit` 與小視窗共用。考慮過：Keel 視窗內的浮動面板（做法較簡單，但只能在 Keel 視窗範圍內移動）、只保留草稿不改位置（還是要切到 Todo 頁面）。另把標籤欄提示改成「留空，存檔後由 Claude 自動產生」，讓自動產生的規則看得出來。
- 2026-12-20：**標籤有填也由 Claude 補充**（使用者決定）：使用者擔心自己填的標籤不夠，之後用標籤篩選會漏。改成每筆建立後都在背景補標籤：使用者填的全部保留在前面，Claude 只補缺少的（優先沿用既有標籤、不輸出和已填同義的），補到總共 4 個，自己填超過的不刪（`mergeTags`）。關鍵字搜尋本來就涵蓋標題、說明、處理紀錄，不受標籤多寡影響；補充主要讓標籤篩選與同義詞更一致。考慮過：維持只有留空才產生（自己填的不會經過「沿用既有標籤」）。代價：每建一筆呼叫一次 Claude（約 3–5 秒、背景、算訂閱額度）。
- 2026-12-20：**遠端操作的三個技術選型**（使用者決定）：(1) WebSocket 伺服器用 `ws` 套件，掛在 Keel 的本機 http server 上。Node 只有內建 WebSocket 用戶端、沒有伺服器端（依記憶，未查官方文件）；自己寫要處理交握、封包格式、心跳，而這條連線會經 Cloudflare 對外，不值得冒險。(2) QR code 用 `qrcode` 套件，在本機產生圖片，不連外部服務；考慮過只給連結（手機要手打長網址）。(3) 手機網頁沿用 xterm.js（專案已有），由本機伺服器提供，Claude Code 的 TUI 顯示跟 Keel 一致；考慮過去掉 ANSI 控制碼只顯示純文字（TUI 重繪後會亂）。
- 2026-12-20：**遠端操作的實作細節**（使用者決定）：(1) 手機照電腦的 terminal 欄數縮小顯示（可捲動、放大），不因手機改變 pty 大小，電腦畫面不受影響；考慮過遠端連著時改成手機寬度（電腦畫面會亂）。(2) 手機中途連入時，從 Keel 畫面上的 xterm 用 `@xterm/addon-serialize` 取目前畫面快照送給手機；考慮過主程序重播最近的原始輸出（不用套件，但從中間切開可能亂掉）。(3) `Remote` 按鈕放在上方 toolbar（`Commit & Push` 旁，只在 session 分頁出現）；考慮過放在每個分頁標籤上（分頁變擠）。(4) 連線紀錄（時間、IP、PIN 失敗次數）只顯示在 Remote 視窗，Keel 關閉即消失，不留檔；考慮過寫進 userData 的記錄檔。
- 2026-12-20：**遠端操作改成「手機連上就用手機的寬度」**（使用者決定，推翻同日「手機照電腦欄數縮小顯示」）。理由：使用者用真手機測試，縮小後字太小；用兩指放大整頁又會把輸入框推出畫面。同一個 session 只有一種寬度，所以手機連著時 pty 改成手機算出的欄數與行數，Keel 畫面暫時變窄，手機離開（斷線、停止）就恢復。手機網頁關掉兩指放大與下拉重新整理，`A−`／`A+` 改字的大小（欄數跟著變）；重新整理後用通過 PIN 時拿到的 key 自動接回（存在該分頁的 sessionStorage）；連結加 `?openExternalBrowser=1`，從 LINE 點開時改用手機預設瀏覽器（LINE 內建瀏覽器的等寬字型讓排版跑掉）。考慮過：維持縮小只用 `A+`（一行要左右捲）、手機上加切換開關（多一步）。另一個方向是像 Claude Code 的 Remote Control 那樣，手機用自己的聊天介面重新排版對話內容，列為待釐清問題，之後再做。
- 2026-12-21：**V0.3 修正五項**（使用者決定，細節見 Task「V0.3 修正」與 `docs/glossary.md`）：(1) Project View 的 session 列表顯示「開始時間 → 最後日期」（取該 session 最後一個 `#### 日期`），依最後活動排序；(2) Composer 送出時等 terminal 安靜 0.3 秒再送 Enter、最多等 3 秒（原本固定 80 ms，Claude Code 處理圖片路徑較久時 Enter 會被吃掉）；考慮過：加長固定延遲（每次都慢、仍可能不夠）；(3) 新增 `Review` 頁面：近 30 天、從當天往回每 7 天一組、標來源（Task／未歸類／Todo）、附資料夾／檔案／session 按鈕、可複製 Markdown，純讀檔不花 token；考慮過：放進 Todo 頁面的分頁、固定以週一分組（使用者選從當天往回）；(4) 每個專案固定一個「未歸類」Task（`tasks/未歸類.md`），未歸類 session 的紀錄先寫在這裡，`End Session` 時整段搬到其他 Task 或留著，沒紀錄的空標題關閉時自動刪除；考慮過：維持結束時才寫進度檔（session 沒走 `End Session` 就沒有紀錄）；(5) 從沒有指定 Task 的待辦開 session 時，Keel 在待辦處理紀錄記 session UUID，紀錄以待辦檔為準、不寫進「未歸類」。不處理：不透過 Keel 直接開的 `claude`。
- 2026-12-24：**安裝指定版本改用 `-Ref`**（使用者要求要有教人安裝特定版本的文件）：安裝指令改為 `& ([scriptblock]::Create((irm …/main/scripts/install.ps1))) -Ref v<版本>`，`docs/install.md` 新增「安裝指定版本」與可裝版本表（0.2.0 以後）。原因：原本「把網址裡的版本號換掉」靠的是各 tag 裡腳本的預設版本，但 0.3.0、0.3.1 發版時沒改（仍是 `v0.2.0`），照做會裝成 0.2.0；`-Ref` 由腳本下載那個 tag 的原始碼，不論用哪份腳本都正確。發版步驟加上「更新 `install.ps1` 預設版本與安裝文件」。考慮過：移動 `v0.3.1` tag（改寫已發布版本，不做）；另發 0.3.2（只為修安裝網址，沒有必要）。實測：用此指令從 GitHub 裝 0.3.1 與 0.2.0 到暫存資料夾都成功，node-pty 可開程式。
- 2026-12-27：**Sidebar 可收合**（使用者決定方案 B，細節見 Task「介面改善」）：`← Projects` 右邊加 `«`，收起後 Sidebar 完全隱藏，Toolbar 最左邊留 `»` 展開；收合狀態存在 `localStorage`（比照右側面板，只是畫面偏好，不進 `settings.json`）。收起時看不到各專案的 Needs you 數，使用者接受。考慮過：方案 A 縮成窄條保留專案首字與狀態數字。
- 2026-12-27：**Sidebar 收合改成細邊**（使用者決定，推翻同日方案 B「完全隱藏」）。理由：使用者試用後覺得整個收起來不好看。改成比照右側面板的 30px 細邊：`⟩` 展開、黃色徽章顯示所有專案 Needs you 合計、直排 `Projects`；收合鍵改 `⟨`，與右側面板符號一致。順便解決方案 B「收起時看不到誰在等你」的缺點。考慮過：細邊上每個專案一格首字＋狀態、點了直接切換（要加寬到約 40px、與右側面板不對稱，且首字可能重複）。
- 2026-12-28：**Remote 確認連得到才顯示 QR code**（使用者決定）。原因：新的 trycloudflare 網址要等 DNS 生效，使用者 QR 一出來就掃都打不開，等一下再連就可以。做法：拿到網址後依序確認「公用 DNS（1.1.1.1、8.8.8.8）都查得到 → 連到查到的 IP 回 200 → 本機平常用的 DNS 也查得到」，才顯示 QR code，最多等 90 秒，逾時照樣顯示並提示。本機 DNS 最接近同一個 Wi‑Fi 的手機，但比公用 DNS 慢，且太早查會記住「查不到」（`trycloudflare.com` 的 SOA TTL 60 秒），所以放最後。實測生效時間差異很大（5 秒～超過 60 秒），短時間開太多條 Quick Tunnel 會被 Cloudflare 回 429。考慮過：只在 QR code 旁加提示「約 10 秒後才連得上」（較簡單，但要靠使用者記得等）。

## 參考來源
（尚無；技術選型時補上官方文件連結）
