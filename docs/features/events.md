# 事件與可觸發時間

每個原 wiki 事件頁在本站有一頁 `events/<id>/`，另有依時間排列的事件列表 `events/`。

## 程式位置

| 項目 | 位置 |
|---|---|
| 事件頁 | `src/pages/events/[id].astro` |
| 事件列表 | `src/pages/events/index.astro` |
| 資料存取與型別 | `src/lib/data.ts`（`events`、`eventById`、`eventUrl`、`byTime`、`windowText`、`shortTime`） |
| 時間工具 | `src/lib/time.ts` |
| 「事件時間」解析 | `tools/lib/timewin.mjs` 的 `parseWindow` |
| 遊戲資料的可觸發時間 | `tools/game-windows.mjs` → `src/data/windows.json` |
| 事件列表的非事件項目 | `src/data/events-extra.json`（手寫） |

## 事件 id

id 就是原 wiki 的檔名：`年-月-旬-標題`，例如 `1-09-2-四師兄抓公差`。沒有固定時間的事件用 `0-0-0-` 開頭。網址要用 `eventUrl(id)` 產生，它會對中文做編碼並加上 base。

## 事件頁

由上到下：

1. 標題、時間、所屬路線段落、可觸發時間（`windowText`）。
2. 有兩個以上階段時，畫出階段總覽圖（`stageEdges`），每個階段可以點。
3. 原文段落與表格。每列（階段）有自己的錨點（`anchor`），顯示觸發條件、流程圖與文字版、備註。
4. 頁尾出處：原 wiki 檔案路徑；補寫的事件（`source` 以 `game/` 開頭）改說明資料來自遊戲解包，並在標題下標「遊戲資料補充」。

段落標題（`<h2>`）的 id 就是標題文字，讓原 wiki 的 `#事件時間` 這類連結可以跳轉。

## 可觸發時間

`events.json` 的 `window` 欄位是 `{ from, to, source }`：

- `source: 'game'`：來自 `windows.json`（遊戲觸發器的 minTime～maxTime），優先使用。
- `source: 'wiki'`：來自原 wiki「事件時間」段落，用 `parseWindow` 解析，且要有明確的最晚時間才採用。
- 原 wiki 段落的原文另外存在 `timeNote`。

`parseWindow(text)` 的規則：

- 「無時間限制」「任意時間」→ `null`。
- 有「最早」「最晚」標記就直接取用。
- 否則找「X到Y」「X至Y」「X～Y」，有的話取最早到最晚。只有一個日期時回傳 `{ from, to: null }`。

`tools/game-windows.mjs` 用名稱比對觸發器和本站事件。名稱對不上但確定是同一事件的，寫在檔內的 `MANUAL` 對照表。它只讀解包資料庫的 JSON，不執行其中的程式碼。

可觸發時間會顯示在事件頁標題下、事件列表的「至 X」標籤、人物頁好感事件旁，結緣攻略也用它來補截止時間。

## 事件列表

- 依年、月分組，事件依 `byTime` 排序。
- 可以依路線段落和標題文字篩選（瀏覽器端，`data-seg`、`data-title`）。
- 同一個月份另外列出 `events-extra.json` 裡的項目。這些是原 wiki 事件列表中有、但不是事件頁的東西（例如彈珠台獎品），連到資料庫條目。

`events-extra.json` 格式：

```json
{ "note": "...", "items": [{ "title": "四師兄兜售", "time": "1-05-1", "wiki": "system/pinball", "hash": "四師兄兜售", "tag": "彈珠台" }] }
```

## 劇透保護

事件內容以事件時間為劇透門檻（`data-spoiler-time`），見[劇透保護與搜尋](spoiler-and-search.md)。

## 測試

- `tools/test/timewin.test.mjs`：`parseWindow`。
- 事件頁本身沒有自動化測試，靠建置（`astro check`）和人工或 Playwright 檢查。

## 相關文件

- [資料匯入流程](import-pipeline.md)、[流程圖](flowcharts.md)、[路線總覽](routes.md)
