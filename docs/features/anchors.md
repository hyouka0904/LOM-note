# 站內錨點檢查

原 wiki 的連結常帶 `#錨點`。錨點指向原 wiki 自己頁面的標題或表格列，本站頁面不一定有同樣的 id。匯入的最後一步會檢查所有輸出檔裡的站內錨點連結，保證每個 `#錨點` 都對得到目標頁上真的存在的 id。

## 程式位置

| 項目 | 位置 |
|---|---|
| 錨點選擇與改寫 | `tools/lib/anchors.mjs`（`cleanHash`、`pickAnchor`、`fixAnchors`） |
| 收集 id、執行檢查 | `tools/import-wiki.mjs` 的「站內錨點檢查」段落 |
| 對不到的清單 | `tools/import-report.md` 的「對不到的站內錨點」 |

## 範圍

檢查這些檔案裡連到 `/LOM-note/events/<id>/#…` 和 `/LOM-note/wiki/<路徑>/#…` 的連結：

- `src/data/events/*.json`
- `src/data/wiki/pages/*.json`
- `src/data/characters.json`、`src/data/gates.json`、`src/data/affinity.json`

支援三種寫法：HTML 屬性 `href="…"`、JSON 字串化後的 `href=\"…\"`、流程圖節點的 `"href":"…"`。

目標頁的 id 來源：

- 事件：JSON 裡所有 `id="…"`、每列的 `anchor`、段落標題。
- wiki 頁面：JSON 裡所有 `id="…"`。

## 規則

`pickAnchor(hash, ids)` 依序嘗試：

1. 原樣存在 → 不動。
2. 去掉數字的前導零（`No.05` → `No.5`）。
3. 目標頁上某個至少三個字的 id 包含在原錨點裡，取最長的那個（`２－１、成立西武林盟的決策` → `成立西武林盟`）。原錨點是否定說法（含「無法」「不能」「未」「沒」）時跳過這步，免得連到相反的段落。

都不行時，`fixAnchors` 會：

4. 錨點剛好是某個事件標題 → 改連到那個事件頁。
5. 否則拿掉錨點，只連到目標頁開頭，並記到匯入報告。

錨點會先用 `cleanHash` 解碼，並去掉結尾的反斜線和空白。改寫後的錨點一律 URL 編碼。

匯入結束時印出 `站內錨點：修正 X、改連事件 Y、對不到而拿掉 Z`。

## 讓錨點存在的配合措施

光靠改寫不夠，目標頁也要有 id：

- `renderWiki` 保留原文所有 `id`（見[資料庫](wiki-pages.md)）。
- 事件頁段落標題的 `<h2 id>` 用標題文字（見[事件](events.md)）。
- 好感門檻的階段連結在匯入時改成絕對網址，見[人物](characters.md)。
- 結緣攻略的 `#條件N` 改成 `affinity/#<角色id>-step-N`，見[結緣攻略](affinity.md)。結緣攻略頁不在檢查範圍內：它的 hash 由頁面腳本處理。

## 驗證

- 建置後的全站檢查目前用一支沒進版控的腳本：讀 `dist/` 每個頁面，比對每個帶 `#` 的站內連結和目標頁的 id。最近一次結果記在 [HANDOFF.md](../../HANDOFF.md)。
- `tools/lib/anchors.mjs` 目前沒有單元測試。

## 相關文件

- [資料匯入流程](import-pipeline.md)
