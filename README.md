# Keel

一個桌面 IDE（可執行檔），用來取代「開 terminal → 跑 `claude`」的工作方式，並把 AI 對話與專案管理整合在同一個地方。

> 名稱由來：Keel＝船的龍骨，撐起整艘船的骨架；也表示它是一個之後會持續往上加功能的平台。

## 怎麼跑
安裝需求與步驟見 [`docs/setup.md`](docs/setup.md)。裝好後在本資料夾執行 `npm start`。

> 規劃：MVP 完成後撰寫 `docs/guide.md`，說明 Keel 的使用方式與架構（用詞依 `docs/glossary.md`）。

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

## 試了什麼／結論
- 2026-12-17：**AI 對話採「內嵌 terminal 跑 `claude` + 編輯框」**。Keel 提供多行編輯框（可貼圖），寫好後整段推進 terminal；圖片存檔後以路徑插入。理由：保留 Claude Code 全部功能，且用 claude.ai 訂閱登入沒有政策疑慮（Agent SDK 文件：未經核准，第三方產品不得提供 claude.ai 登入，見 [agent-sdk overview](https://code.claude.com/docs/en/agent-sdk/overview.md)）。headless / SDK 之後再評估。
- 查證筆記（官方文件）：
  - 多行輸入：`Ctrl+J` 或 `\`+Enter 所有 terminal 可用；Shift+Enter 需 Windows Terminal 1.25+（[terminal-config](https://code.claude.com/docs/en/terminal-config.md#enter-multiline-prompts)）
  - 關聯資料夾：`--add-dir` / `permissions.additionalDirectories`；預設不載入其 CLAUDE.md，需 `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1`（[memory](https://code.claude.com/docs/en/memory.md#load-from-additional-directories)）
  - 訂閱登入下 `claude -p` / Agent SDK 用訂閱額度（[support](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-plan)）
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

## 參考來源
（尚無；技術選型時補上官方文件連結）
