# 路線總覽

`routes/` 用泳道圖呈現主線與各條分支路線，橫軸是遊戲時間。各路線的時間互相重疊，所以不照時間切章（見[技術決策](../design/decisions.md)）。

## 程式位置

| 項目 | 位置 |
|---|---|
| 路線資料（手寫） | `src/data/routes.json` |
| 型別與存取 | `src/lib/data.ts`（`routes`、`segmentById`、`eventsOfSegment`、`Segment`、`Branch`、`Part`） |
| 頁面 | `src/pages/routes/index.astro` |
| 事件歸屬判斷 | `tools/lib/routes.mjs` 的 `routeColumns`、`assignSegments` |

## `routes.json`

手寫，匯入不會覆蓋。主要欄位：

| 欄位 | 內容 |
|---|---|
| `status`、`verifiedAt`、`unverified` | 校對狀態、依據的資料版本、尚未確認的項目 |
| `sources` | 整理時參考的來源 |
| `parts` | 大段落（入門、分道、風雲、終章、番外），各自列出包含的段落 id |
| `segments` | 路線段落：`id`、`name`、`from`/`to`（時間）、`summary`、`keyEvents`（事件 id）、`track`、`otherEvents` |
| `branches` | 分歧點：`at`（時間）、`event`、`from`（段落）、`options[]`（`label`、`to`、`note`）、`condition` |
| `tracks` | 路線類別：主線、崆峒留學線、唐門留守線、並行支線 |

段落 id 慣例：`a*` 入門、`k*` 崆峒、`t*` 留守、`m*` 合流後、`e*` 終章、`x1` 番外。

## 事件歸屬

匯入時 `assignSegments(meta, cols, routes)` 決定每個事件的 `segments`：

1. 列在某段落 `keyEvents` 裡的事件，以 `routes.json` 為準。
2. 沒有時間的事件不歸屬。
3. 原 wiki「主支線簡易表格」中第二年與第三年十一月以後的表格依路線分欄。`routeColumns` 讀出事件出現在哪些欄，對應到可能的段落（交集 `inter`、聯集 `union`）。在候選段落中挑出時間範圍包含事件時間的。都不包含時，取 4 旬以內最近的段落。
4. 簡易表格沒列的事件，若時間只落在一個沒有歧義的段落（`UNAMBIGUOUS`），就歸到那裡。
5. 還是沒有歸屬的子事件，繼承連到它的上層事件的段落（匯入腳本最多推三輪）。

判斷不出來的事件列在 `tools/import-report.md`。

## 頁面

- 泳道：主線、崆峒留學線、唐門留守線（三種）、並行支線、番外。泳道和 `track` 的對應寫在頁面的 `LANES` 與 `laneOf`。
- 路線選擇（`PATHS`）：選一條路線時，其他段落淡出。
- 終章的三條線在桌機上集中在「終章」帶，手機上用分頁。
- 點段落顯示詳情：摘要、關鍵事件、該段落的所有事件、進出的分歧。
- 段落、分歧和結局都依開始時間套劇透保護。
- 網址 `routes/#seg-<id>` 會直接打開那個段落，事件頁的路線標籤就連到這裡。

## 擴充

新增段落時要同時改：

- `routes.json` 的 `segments`，以及所屬 `parts`。
- 需要的話，`branches` 的 `options[].to`。
- 新路線若要出現在路線選擇，要改頁面的 `PATHS`。
- 新段落若屬於第二年或第三年十一月以後的分欄表格，要改 `tools/lib/routes.mjs` 的 `YEAR2_COLS`／`YEAR4_COLS`。

改完重跑匯入，事件的 `segments` 才會更新。

## 測試

`tools/test/routes.test.mjs`：`routeColumns`、`assignSegments`。

## 相關文件

- [事件與可觸發時間](events.md)、[資料匯入流程](import-pipeline.md)
