# Keel — 專案規則

Keel 是一個開源的桌面 IDE，目標、決策紀錄與待釐清問題見 `README.md`；用詞與結構見 `docs/glossary.md`。

## 脈絡
- 獨立專案，開源於 GitHub。
- 目前處於**需求討論與技術選型**階段，還沒有程式碼。

## 工作規則
- **用詞依 `docs/glossary.md`**：程式碼、介面、文件、討論一律照詞彙表用詞；討論中定案的新名詞或結構，先寫進詞彙表再使用。
- 技術選型、架構決定前先跟使用者討論，不要自行決定後就開始寫程式。
- 做出決定後，記錄到 `README.md` 的「試了什麼／結論」，並勾掉「待釐清的問題」中對應的項目。
- 涉及 Claude Code、Agent SDK、Claude API 的用法，以官方最新文件為準，並附上連結；推測或未驗證的內容要明確標示。

## 版本控制
- 在 Keel 本身完成前，比照 `End Session` 的行為：**每個 session 結束前**更新 README／glossary → commit → push 到 `origin/main`；使用者說「存檔」時比照 `Commit & Push`。
- 不得自動執行：force push、刪除分支、改寫歷史、變更 repo 可見度或刪除 repo。這些一律先問使用者。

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
