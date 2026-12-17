# Keel

一個桌面 IDE（可執行檔），用來取代「開 terminal → 跑 `claude`」的工作方式，並把 AI 對話與專案管理整合在同一個地方。

> 名稱由來：Keel＝船的龍骨，撐起整艘船的骨架；也表示它是一個之後會持續往上加功能的平台。

## 目標
- **編輯模式**：跟 AI（目前是 Claude）對話，進行專案任務。取代在 terminal 開 Claude Code session。
- **專案管理模式**：
  - 專案面板：列出目前正在進行的專案。
  - 專案細節：點進專案後可以看時間軸、待辦事項等管理專案需要的資訊。
- **可擴充**：之後還會加功能；架構上不綁定單一 AI 供應商。

## 目前狀態
- 2026-12-17：命名定案；AI 對話方式、概念與記憶管理、MVP 範圍定案；獨立為開源 repo。下一步：桌面框架選型，還沒寫程式。

## 待釐清的問題
- [x] 「跟 AI 對話」的實作方式（→ 內嵌 terminal + 編輯框，見下方結論）：包一層 Claude Code CLI（例如內嵌 terminal 或用 headless 模式）？用 Claude Agent SDK？或直接呼叫 Claude API？
- [ ] 桌面框架：Electron、Tauri，或其他？
- [ ] 「編輯模式」要不要包含程式碼編輯器（類似 VS Code），還是以對話為主？
- [x] 專案資料存哪裡（→ 專案主資料夾 `tasks/`，見 `docs/glossary.md`）：沿用現有 Obsidian vault 的 `專案進度/_index.md`、`專案步驟.md`，還是 Keel 自己的資料格式？
- [ ] 跟作者既有的 cc-status-dashboard（已經能列出工作資料夾狀態、一鍵開 Claude）的關係：整合進來，還是只參考做法？（初步：只參考讀 `~/.claude/projects` 的做法）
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
  - 第二版再做：`Create Project` 初始化範本、關聯資料夾管理視窗、搜尋、Unassigned session 自動歸類。
- 2026-12-17：**獨立為開源專案**（原本在作者的研究場 repo 內討論，尚未 commit 前即移出）。Keel 只啟動使用者本機的 `claude` CLI，由使用者用自己的帳號登入，Keel 不代為登入（推論：因此不涉及上述「第三方提供 claude.ai 登入」限制；正式發佈前再查證）。授權條款：MIT。

## 參考來源
（尚無；技術選型時補上官方文件連結）
