# 資料庫（wiki 參考條目）

`wiki/` 是資料庫入口，依人物、系統、事件三組列出原 wiki 的參考條目。每個條目在本站有一頁 `wiki/<原 wiki 路徑>/`，例如 `wiki/system/books/`。

## 程式位置

| 項目 | 位置 |
|---|---|
| 入口分組與匯入範圍 | `tools/lib/wikipages.mjs` 的 `HUB` |
| 匯入 | `tools/lib/wikipages.mjs`（`collectPaths`、`importPage`、`bookMeta`、`readDataModule`、`fileOf`） |
| Markdown → HTML | `tools/lib/md.mjs`（`preprocess`、`renderWiki`、`slugify`） |
| 匯入輸出 | `src/data/wiki/index.json`、`src/data/wiki/pages/<路徑以 __ 連接>.json` |
| 型別與存取 | `src/lib/wiki.ts`（`hub`、`wikiPages`、`pageByPath`、`wikiUrl`、`entryUrl`、`entryOf`、`childrenOf`） |
| 入口頁 | `src/pages/wiki/index.astro` |
| 條目頁 | `src/pages/wiki/[...slug].astro` |
| 秘笈列表 | `src/components/BookList.astro` |

## 匯入範圍：`HUB`

`HUB` 是入口頁的分組，也決定要匯入哪些頁面：

```js
{ title: '秘笈列表', path: 'system/books', children: 'system/books', desc: '...' }
```

| 欄位 | 意義 |
|---|---|
| `path` | 主條目的原 wiki 路徑 |
| `local` | 改連本站頁面（例如人物列表連到 `characters/`），不匯入 |
| `children` | 一起匯入的子頁資料夾（字串或陣列） |
| `also` | 額外一起匯入的路徑 |
| `exclude` | 不收的頁面 |
| `desc` | 入口頁的說明 |
| `pageTitle` | 覆寫頁面標題（例如原 wiki「夢境心上人」本站叫「變心夢」） |

`collectPaths` 依 `HUB` 列出所有路徑，跳過 `_` 開頭的檔案。匯入腳本再跳過沒有內文的頁面；判斷前會先展開 `<!--@include-->`，所以內文只有 include 的頁面也會收。要新增或移除條目，就改 `HUB` 再重跑匯入。

## 轉換：`renderWiki`

原 wiki 是 VitePress，頁面混用 Markdown、HTML 和 Vue 元件。`preprocess` 先處理原 wiki 特有的寫法，再用 unified（remark-gfm → rehype-raw）轉換：

- GFM 表格、註腳、刪除線。
- `::: tip/info/warning/danger/details` 容器。
- `[[標題]]` 連結（經 linker 轉成本站或原 wiki 網址）。
- `||劇透||` → `<span class="spo" data-spoiler>`，套用劇透保護。
- Vue 元件：拿掉外殼、留下文字；表格類元件（`ChTr`、`ChTd`…）轉成 `<table>`。
- `<!-- @include: ... -->` 會展開。

輸出時只保留白名單裡的 class（`callout`、`spo`、`footnotes`…）、`data-spoiler` 和原文所有的 `id`。保留 id 是為了讓原 wiki 的 `<td id="思想戰">` 這類錨點可以跳轉。圖片一律不收。

特殊元件：

- `<BookList>`：秘笈列表。資料從各書頁 frontmatter 的 `book:` 收集，存在頁面的 `books` 欄位，頁面用 `BookList.astro` 呈現。BookList 可以搜尋、依種類／素質／天賦篩選、依武學點或價格排序。
- `<ForgeRoot>`：開發樹。原 wiki 是互動元件，本站改成表格。資料來自原 wiki 的 JS 資料檔，用 `readDataModule` 以 acorn 解析，只接受字面值，不執行程式碼。

## 頁面資料

`WikiPage`（`src/lib/wiki.ts`）：

| 欄位 | 內容 |
|---|---|
| `path`、`title`、`description` | 路徑、標題、摘要（frontmatter 或內文前 100 字） |
| `html` | 轉換後的內容 |
| `headings` | 標題清單，三個以上時顯示目錄 |
| `books` | 只有秘笈列表有 |

原 wiki 被本站功能取代的頁面（事件列表、人物頁）不收，連結會改連本站對應頁面。

## 測試

`tools/lib/md.mjs` 和 `tools/lib/wikipages.mjs` 目前沒有單元測試。轉換結果靠匯入後看 `git diff src/data/wiki` 和瀏覽頁面檢查；連結轉換（`makeLinker`）的測試在 `tools/test/wiki.test.mjs`。

## 相關文件

- [資料匯入流程](import-pipeline.md)、[錨點檢查](anchors.md)、[劇透保護與搜尋](spoiler-and-search.md)
