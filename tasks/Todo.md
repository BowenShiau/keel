---
type: task
status: Active
summary: 規格已在「開發內容討論」定案；下一步定頁面位置與待辦檔格式後實作
created: 2026-12-20
updated: 2026-12-20
---
# Todo

## 目標

新增 Todo（待辦）功能：`New Todo` 可手動填表，或用一句話描述由 Claude 拆成欄位；待辦可屬於專案、專案的 Task，或放在統一的 Todo 專案；Todo 頁面集中列出所有待辦，顯示總數、逾期與本週到期，依期限分組，可依類型、份量、標籤、交辦人篩選並搜尋，附件資料夾與連結可一鍵開啟；`Done` 回顧列表；打開 Keel 時在 Project Panel 顯示期限提醒（Schedule 完成後一併納入）。

## 現況與結論

- 規格已在 Task「開發內容討論」定案，見 `docs/glossary.md`「Todo（待辦，規劃中）」：
  - 存放：屬於專案 → `<專案>/todos/`；臨時雜事 → 統一的 Todo 專案（一般 Keel 專案，位置在設定指定）。
  - 分類三欄：類型（8 類下拉，清單只在設定改）、專案／Task（下拉，可空）、標籤（Claude 自動產生，優先沿用既有標籤，代表主題；先試用，不夠再加主題欄位）。
  - 狀態：進行中、等回覆、完成、取消。提醒門檻 3 天（可設定）。
  - Session：屬於 Task → `Open Session`；只屬於專案 → 未歸類 session 或升級成 Task；提醒型待辦沒有 session 按鈕。
- Keel 文件格式已寫進 Keel 規則與系統提示（2026-12-20，在 Task「開發內容討論」完成）；Todo 檔照同一規範（`type: todo`，共同 frontmatter 見 `docs/glossary.md`「Keel 文件格式」）。
- 待定：Todo 頁面放在哪裡（建議：Sidebar／Project Panel 的獨立頁面，Project View 另有該專案的 Todo 區塊）、待辦檔的檔名與 frontmatter 格式、「一句話建立」怎麼呼叫 Claude、統一 Todo 專案的設定方式。

## 紀錄

