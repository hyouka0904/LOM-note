# 開發文件總覽

LOM-note 是活俠傳（Legend of Mortal）的攻略站，是一個靜態網站。資料在建置前由匯入腳本從原 wiki 的 Markdown 原始碼和遊戲解包資料轉成 JSON。建置時 Astro 讀這些 JSON 產生頁面，流程圖也在建置時排版成 SVG。瀏覽器端只跑劇透保護、篩選和結緣攻略的狀態計算這些小腳本。

- 技術：Astro 7、TypeScript、dagre（流程圖排版）、Pagefind（站內搜尋）、unified/remark/rehype（wiki 頁面轉換）。
- 部署：推到 `main` 後由 GitHub Actions 建置並發布到 GitHub Pages（`.github/workflows/deploy.yml`）。
- 網站：https://hyouka0904.github.io/LOM-note/

## 建議閱讀順序

1. [系統架構](architecture.md)：資料怎麼從原 wiki 流到頁面。
2. [開發環境與測試](guides/setup-and-testing.md)：安裝、建置、測試、預覽。
3. [資料匯入流程](features/import-pipeline.md)：匯入腳本的整體流程與輸出檔。
4. 再依要改的功能讀下面的功能文件。
5. [技術決策](design/decisions.md)：為什麼這樣做、不做什麼。

## 功能與文件

| 功能 | 頁面 | 文件 |
|---|---|---|
| 資料匯入 | （建置前執行） | [features/import-pipeline.md](features/import-pipeline.md) |
| 事件流程圖 | `events/<id>/` | [features/flowcharts.md](features/flowcharts.md) |
| 事件與可觸發時間 | `events/`、`events/<id>/` | [features/events.md](features/events.md) |
| 路線總覽 | `routes/` | [features/routes.md](features/routes.md) |
| 結緣攻略 | `affinity/` | [features/affinity.md](features/affinity.md) |
| 人物與好感門檻 | `characters/`、`characters/<id>/` | [features/characters.md](features/characters.md) |
| 資料庫（wiki 參考條目） | `wiki/`、`wiki/<路徑>/` | [features/wiki-pages.md](features/wiki-pages.md) |
| 站內錨點檢查 | （匯入的最後一步） | [features/anchors.md](features/anchors.md) |
| 劇透保護與搜尋 | 全站、`search/` | [features/spoiler-and-search.md](features/spoiler-and-search.md) |

功能之間的關係：

- 匯入產生的事件資料是其他功能的基礎。路線總覽用事件的所屬段落，人物頁的好感門檻從事件內容抽出，結緣攻略的截止時間借用事件的可觸發時間。
- 流程圖元件 `src/components/Flow.astro` 給事件頁和結緣攻略頁共用。
- 劇透保護靠頁面上的 `data-spoiler-time` 屬性，事件、路線、結緣步驟都會用到。

## 目錄結構

```
.github/workflows/deploy.yml   部署到 GitHub Pages
astro.config.mjs               site、base（/LOM-note）、trailingSlash
src/
  pages/                       各頁面（檔名即路由）
  components/                  Flow、BookList、SiteHeader、SiteFooter、SpoilerSettings
  layouts/Base.astro           共用版面
  lib/                         建置時用的資料存取與型別（data、characters、wiki、flow、time、url、nav）
  scripts/spoiler.ts           瀏覽器端的劇透保護
  styles/                      全站樣式
  data/                        匯入產生或手寫的 JSON（見架構文件的資料表）
tools/
  import-wiki.mjs              主匯入腳本（npm run import）
  game-windows.mjs             從解包資料產生 windows.json（npm run windows）
  lib/                         匯入用的解析模組
  game-events/                 原 wiki 沒有、依遊戲資料補寫的事件頁
  test/                        匯入模組的單元測試（node --test）
  import-report.md             每次匯入產生的報告（需人工處理的項目）
docs/                          開發文件（本目錄）與開發計畫 PLAN.md
HANDOFF.md                     目前進度與交接
```

## 其他文件

- [開發計畫](PLAN.md)：最初的需求與規劃。
- [資料更新指南](guides/data-update.md)：原 wiki 或遊戲版本更新時怎麼重跑匯入。
- [HANDOFF.md](../HANDOFF.md)：目前進度、未完成事項與最近的測試結果。
- [AGENTS.md](../AGENTS.md)：文件維護規範。
