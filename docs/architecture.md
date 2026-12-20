# 系統架構

網站分成兩段：**匯入**（Node 腳本，開發者手動跑）和**建置**（Astro，部署時自動跑）。匯入的輸出 `src/data/` 有進版控，所以部署時不需要原 wiki 或解包資料。

```mermaid
flowchart LR
  W[原 wiki 原始碼<br>Mr-Smilin/LoM-wiki] --> I[tools/import-wiki.mjs]
  G[遊戲解包資料<br>mortal-web-database] --> GW[tools/game-windows.mjs]
  GW --> WJ[src/data/windows.json]
  WJ --> I
  GE[tools/game-events/*.md] --> I
  H[手寫 JSON<br>routes / affinity-flow / events-extra] --> B
  I --> D[src/data/*.json]
  I --> R[tools/import-report.md]
  D --> B[astro build]
  B --> P[pagefind 索引]
  B --> S[dist/ 靜態網站]
  P --> S
```

## 匯入階段

`tools/import-wiki.mjs` 依序做這些事（細節見[資料匯入流程](features/import-pipeline.md)）：

1. 讀事件頁 `docs/event/simple/*.md` 與 `tools/game-events/*.md`，轉成事件資料與流程圖。
2. 依「主支線簡易表格」判斷事件所屬路線段落（[路線總覽](features/routes.md)）。
3. 合併可觸發時間（`windows.json` 優先，其次原 wiki 的「事件時間」段落）。
4. 轉換結緣攻略頁 → `affinity.json`（[結緣攻略](features/affinity.md)）。
5. 轉換人物頁 → `characters.json`，從事件抽出好感門檻 → `gates.json`（[人物](features/characters.md)）。
6. 轉換參考條目 → `src/data/wiki/`（[資料庫](features/wiki-pages.md)）。
7. 檢查並修正所有站內錨點（[錨點檢查](features/anchors.md)）。
8. 寫出 `source.json` 與 `tools/import-report.md`。

匯入腳本只讀檔案，不執行原 wiki 或解包資料庫裡的程式碼。原 wiki 的 Vue 資料模組用 acorn 解析成 AST 取值（`readDataModule`）。

## 建置階段

- 頁面在 `src/pages/`，透過 `src/lib/*.ts` 讀 JSON。動態路由（`events/[id]`、`characters/[id]`、`wiki/[...slug]`）用 `getStaticPaths` 產生每一頁。
- 流程圖在建置時用 dagre 算座標（`src/lib/flow.ts`），輸出成 SVG（`src/components/Flow.astro`），瀏覽器不跑排版。
- `astro check` 做型別檢查，建置後 `pagefind --site dist` 產生搜尋索引。
- 所有站內網址都要經過 `url()`（`src/lib/url.ts`）加上 base `/LOM-note`。網址一律以 `/` 結尾。

## 瀏覽器端

只有小型的內嵌腳本，沒有前端框架：

| 腳本 | 位置 | 作用 | localStorage key |
|---|---|---|---|
| 劇透保護 | `src/scripts/spoiler.ts` | 遮住進度之後的內容 | `lom-note:spoiler` |
| 結緣攻略 | `src/pages/affinity/index.astro` | 依好感與時間算每一步的狀態 | `lom-note:affinity` |
| 列表篩選 | 事件列表、人物列表、`BookList.astro` | 依文字與分類篩選 | 無 |
| 路線總覽 | `src/pages/routes/index.astro` | 切換分頁、顯示段落詳情 | 無 |
| 搜尋 | `src/pages/search/index.astro` | 載入 Pagefind UI | 無 |

## 資料檔

| 檔案 | 來源 | 讀取者 |
|---|---|---|
| `src/data/events.json` | 匯入 | `src/lib/data.ts` |
| `src/data/events/<id>.json` | 匯入 | `src/pages/events/[id].astro` |
| `src/data/characters.json` | 匯入 | `src/lib/characters.ts` |
| `src/data/gates.json` | 匯入 | `src/lib/characters.ts` |
| `src/data/affinity.json` | 匯入 | `src/pages/affinity/index.astro` |
| `src/data/wiki/index.json`、`wiki/pages/*.json` | 匯入 | `src/lib/wiki.ts` |
| `src/data/source.json` | 匯入 | 頁尾出處 |
| `src/data/windows.json` | `npm run windows` | 匯入腳本 |
| `src/data/routes.json` | 手寫 | `src/lib/data.ts`、匯入腳本 |
| `src/data/affinity-flow.json` | 手寫 | `src/pages/affinity/index.astro` |
| `src/data/events-extra.json` | 手寫 | `src/pages/events/index.astro` |

手寫的檔案不會被匯入覆蓋，其他匯入產生的檔案每次匯入都會重寫，不要手動修改。

## 遊戲時間

時間字串格式是 `年-月-旬`，例如 `1-09-2` 是第一年九月中旬。遊戲從 `1-04-1` 開始，到 `4-05-3` 為止。`src/lib/time.ts` 提供 `parseTime`、`formatTime`、`timeKey`、`timeLabel`。比較大小一律先轉成 `timeKey`。
