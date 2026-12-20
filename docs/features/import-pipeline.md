# 資料匯入流程

把原 wiki（[Mr-Smilin/LoM-wiki](https://github.com/Mr-Smilin/LoM-wiki)）的 Markdown 原始碼轉成本站的 JSON。網站的所有內容都從這裡來，除了手寫的 `routes.json`、`affinity-flow.json`、`events-extra.json`。

## 執行

```bash
npm run import -- <LoM-wiki 路徑>
```

- 入口：`tools/import-wiki.mjs`。沒給路徑會印出用法並結束。
- 會用 `git rev-parse` 讀原 wiki 的 commit，寫進 `src/data/source.json`（頁尾出處用）。
- 結束時在終端機印出事件數、流程圖數、錨點修正數，並寫 `tools/import-report.md`。

## 輸入

| 輸入（`docs/` 開頭的是原 wiki 裡的路徑） | 用途 |
|---|---|
| `docs/event/simple/*.md`（排除 `*old.md`） | 事件頁，檔名是 `年-月-旬-標題` |
| `docs/event/story-simple-table.md` | 主支線簡易表格，判斷路線 |
| `docs/event/pursuit/girlN.md` | 結緣攻略 |
| `docs/people/characters/*.md`、`index.md` | 人物頁與人物分類 |
| `docs/**` 其他頁面 | 資料庫參考條目（`tools/lib/wikipages.mjs` 的 `HUB`） |
| `tools/game-events/*.md` | 依遊戲資料補寫的事件，格式同 wiki 事件頁 |
| `src/data/windows.json` | 遊戲資料的可觸發時間（見[事件](events.md)） |
| `src/data/routes.json` | 路線段落（見[路線總覽](routes.md)） |

## 流程

```mermaid
flowchart TD
  A[讀事件檔名 parseFilename] --> B[splitBody：Markdown 段落與表格分開]
  B --> C[段落 parseSections + toRich]
  B --> D[表格 parseTable：每列 condition / content / notes]
  D --> E[content → buildGraph 或 buildScriptGraph]
  D --> F[多個階段 → stageGraph]
  C & E & F --> G[assignSegments：所屬路線]
  G --> H[寫 events/各事件.json 與 events.json]
  H --> I[結緣攻略 parsePursuit → affinity.json]
  H --> J[人物 parsePerson → characters.json<br>collectGates → gates.json]
  H --> K[參考條目 importPage → wiki/]
  I & J & K --> L[fixAnchors 錨點檢查]
  L --> M[import-report.md]
```

## 模組

| 模組 | 主要函式 | 職責 |
|---|---|---|
| `tools/lib/wiki.mjs` | `parseFilename`、`parseFrontmatter`、`makeLinker`、`toRich`、`splitBody`、`parseTable`、`parseSections`、`buildGraph`、`stageGraph`、`parseGrid` | 事件頁解析與「A → B」流程圖 |
| `tools/lib/script.mjs` | `hasScriptStyle`、`buildScriptGraph` | 條列式寫法的流程圖，見[流程圖](flowcharts.md) |
| `tools/lib/routes.mjs` | `routeColumns`、`assignSegments` | 事件所屬路線 |
| `tools/lib/timewin.mjs` | `parseWindow`、`timeKey` | 「事件時間」段落 → 最早／最晚時間 |
| `tools/lib/pursuit.mjs` | `parsePursuit`、`findTimes`、`parseWindows`、`findAffinity` | 結緣攻略 |
| `tools/lib/people.mjs` | `parsePerson`、`parsePeopleIndex` | 人物頁 |
| `tools/lib/gates.mjs` | `collectGates`、`gatedNames` | 好感門檻 |
| `tools/lib/md.mjs` | `preprocess`、`renderWiki`、`slugify` | 參考條目的 Markdown → 安全 HTML |
| `tools/lib/wikipages.mjs` | `HUB`、`collectPaths`、`importPage`、`bookMeta`、`readDataModule` | 參考條目匯入 |
| `tools/lib/anchors.mjs` | `fixAnchors`、`pickAnchor`、`cleanHash` | 站內錨點檢查，見[錨點檢查](anchors.md) |

### 連結轉換：`makeLinker`

原 wiki 的連結和 `[[標題]]` 都經過 linker 轉換：

- 連到事件頁 → 本站 `events/<id>/`。
- 連到人物頁 → 本站 `characters/<id>/`。
- 連到有收的參考條目 → 本站 `wiki/<路徑>/`。
- 其他 → 原 wiki 網址（`https://smilin.net/LoM-wiki`）。

### HTML 安全

- 事件頁用 `toRich`：原文的 HTML 一律當文字處理，只輸出腳本自己組的 `<br>`、`<a>`、`<span class="eff">`（數值變化）。
- 參考條目用 `renderWiki`：unified 轉換後只保留白名單裡的 class 與屬性。
- 不收任何遊戲圖片（立繪、圖示、畫廊）。

### 事件資料格式

`src/data/events/<id>.json`：

```jsonc
{
  "id": "1-09-2-四師兄抓公差",
  "title": "四師兄抓公差",
  "time": { "year": 1, "month": 9, "xun": 2 },
  "segments": ["a2"],                 // 路線段落 id
  "sections": [{ "heading": "事件時間", "html": "..." }, { "heading": null, "html": "", "rows": true }],
  "rows": [{                          // 原 wiki 表格的每一列
    "name": "階段名稱", "anchor": "錨點",
    "condition": "觸發條件 HTML", "content": "事件內容 HTML", "notes": "備註 HTML",
    "graph": { "nodes": [], "edges": [] },
    "extra": [{ "label": "其他欄", "html": "..." }]
  }],
  "stageEdges": [{ "from": 0, "to": 1 }], // 階段之間的關係（rows 的索引）
  "source": "docs/event/simple/1-09-2-四師兄抓公差.md"
}
```

`sections` 裡 `rows: true` 的項目標出表格在原文中的位置。`src/data/events.json` 是索引，欄位見 `src/lib/data.ts` 的 `EventMeta`。

## 人工修正

匯入腳本裡有幾個對照表，都只處理原 wiki 確定有問題的地方：

| 常數 | 用途 |
|---|---|
| `CONDITION_FIXES` | 與遊戲資料比對後確認寫錯的觸發條件。找不到原文就丟出錯誤，避免原 wiki 改版後修正悄悄失效 |
| `GAP_GUIDES` | 收成事件頁的劇情攻略（本站時間線缺的部分） |
| `COVERED_GUIDES` | 已由本站事件涵蓋的劇情攻略，連到對應事件 |

補寫事件放在 `tools/game-events/*.md`，frontmatter 要有 `title`、`game`（遊戲劇本 id）和 `segments`（路線段落 id）。這些事件的 `source` 會記成 `game/<劇本 id>`，事件頁會標「遊戲資料補充」。

## 匯入報告

`tools/import-report.md` 每次重寫，列出：

- 沒有表格、只顯示文字的事件。
- 判斷不出路線的事件。
- 解析不出流程圖的表格列（附原因：空白、指向其他條目、寫法認不出）。
- 結緣步驟的時間無法換算。
- 對不到而拿掉的站內錨點。

解析失敗不會讓匯入失敗：頁面一律附文字版。只有 `CONDITION_FIXES` 對不到原文時會中止。

## 測試

`tools/test/` 下有各模組的單元測試，用 `npm test` 執行。要測匯入的整體效果，就重跑匯入，再用 `git diff src/data` 看輸出有沒有變。

## 相關文件

- [流程圖](flowcharts.md)、[事件與可觸發時間](events.md)、[路線總覽](routes.md)、[結緣攻略](affinity.md)、[人物](characters.md)、[資料庫](wiki-pages.md)、[錨點檢查](anchors.md)
- [資料更新指南](../guides/data-update.md)
