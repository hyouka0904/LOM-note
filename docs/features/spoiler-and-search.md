# 劇透保護與搜尋

## 劇透保護

玩家設定「目前玩到第幾年幾月幾旬」。比進度晚的內容會被遮住，點擊才顯示。這個功能預設開啟，進度預設是遊戲開始（`1-04-1`）。

### 程式位置

| 項目 | 位置 |
|---|---|
| 邏輯 | `src/scripts/spoiler.ts`（`loadSettings`、`saveSettings`、`isHidden`、`apply`、`init`） |
| 設定對話框 | `src/components/SpoilerSettings.astro`，放在 `SiteHeader.astro` 裡，每頁都有 |
| 樣式 | `src/styles/global.css` 的 `[data-spoiler-hidden]` 規則 |

### 標記方式

頁面在要保護的元素上加屬性：

| 屬性 | 行為 |
|---|---|
| `data-spoiler-time="1-09-2"` | 這個時間晚於玩家進度時遮住 |
| `data-spoiler`（不帶值） | 只要開啟保護就遮住，例如結局、原 wiki 的 `\|\|劇透\|\|` |
| `data-spoiler-status` | 顯示目前設定的文字，例如「劇透保護：到第一年四月上旬」 |

各頁面用的劇透門檻：

- 事件：事件時間。
- 路線段落：開始時間。
- 結緣步驟：開始時間。結緣流程圖用最後一步的時間。
- 好感門檻列：事件時間。

### 行為

- 設定存在 localStorage `lom-note:spoiler`，格式是 `{ hide: boolean, progress: "年-月-旬" }`。讀不到或格式不對就用預設值。無痕模式存不了時，只影響這次瀏覽。
- `apply()` 會在遮住的元素上設 `data-spoiler-hidden`、`tabindex="0"`、`role="button"` 和 `aria-label`，可以用鍵盤（Enter、空白鍵）打開。
- 點擊只打開那一塊（`data-spoiler-revealed`），重新整理後恢復遮住。
- 結緣攻略頁沒填過時間時，以劇透進度當目前時間。

## 搜尋

`search/` 用 Pagefind，索引在建置後產生（`pagefind --site dist`），完全在前端執行。

- 只索引標了 `data-pagefind-body` 的區塊：事件頁、人物頁與人物列表、資料庫條目、結緣攻略、路線總覽。
- 麵包屑、前後事件導覽標了 `data-pagefind-ignore`，不進索引。
- 頁面在 Pagefind UI 載入後套用繁體中文的介面文字和深色配色。
- `npm run dev` 沒有索引，要 `npm run build` 後用 `npm run preview` 才能測試搜尋。
- 搜尋結果的摘要不受劇透保護，頁面上有說明。

## 測試

這兩個功能都在瀏覽器端，沒有單元測試。用 Playwright 在建置後的預覽上檢查。檢查前先在 localStorage 設定進度，才看得到被保護的內容。

## 相關文件

- [事件](events.md)、[路線總覽](routes.md)、[結緣攻略](affinity.md)
