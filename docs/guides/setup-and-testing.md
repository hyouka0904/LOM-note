# 開發環境與測試

## 環境

- Node 22 以上（部署用 Node 24，見 `.github/workflows/deploy.yml`）。
- 不需要原 wiki 或解包資料就能建置：匯入輸出 `src/data/` 已在版控裡。

```bash
npm ci
```

## 常用指令

| 指令 | 作用 |
|---|---|
| `npm run dev` | 開發伺服器。沒有搜尋索引 |
| `npm test` | 匯入模組的單元測試（`node --test tools/test/*.test.mjs`） |
| `npm run build` | `astro check`（型別檢查）→ `astro build` → `pagefind --site dist` |
| `npm run preview` | 看 `dist/` 的建置結果，可以測搜尋 |
| `npm run import -- <LoM-wiki 路徑>` | 重新匯入原 wiki，見[資料更新指南](data-update.md) |
| `npm run windows -- <解包資料庫 public 路徑>` | 從遊戲資料重算可觸發時間 |

網站 base 是 `/LOM-note`，本機預覽的網址是 `http://localhost:4321/LOM-note/`。

## 測試

### 單元測試

`tools/test/` 涵蓋匯入用的解析模組：

| 測試檔 | 對象 |
|---|---|
| `wiki.test.mjs` | `tools/lib/wiki.mjs`：檔名、frontmatter、`toRich`、連結、`buildGraph`、表格、`stageGraph` |
| `script.test.mjs` | `tools/lib/script.mjs`：條列式流程圖 |
| `routes.test.mjs` | `tools/lib/routes.mjs`：路線分欄與歸屬 |
| `pursuit.test.mjs` | `tools/lib/pursuit.mjs`：結緣攻略時間與好感 |
| `people.test.mjs` | `tools/lib/people.mjs`：人物頁、註腳 |
| `gates.test.mjs` | `tools/lib/gates.mjs`：好感門檻 |
| `timewin.test.mjs` | `tools/lib/timewin.mjs`：事件時間 |

沒有單元測試的部分：`md.mjs`、`wikipages.mjs`、`anchors.mjs`，以及所有頁面和瀏覽器端腳本。

### 建置檢查

`npm run build` 要 0 錯誤、0 警告。`astro check` 會印出 hint，hint 不算警告。

### 瀏覽器檢查

頁面行為用 Playwright 在 `npm run preview` 上檢查。這些腳本沒有進版控。慣例是：

- 檢查桌機（1280 或 1440 寬）和 iPhone 13 兩種尺寸。
- 每頁確認沒有 console 錯誤、沒有水平捲動。
- 先在 localStorage 設 `lom-note:spoiler` 為 `{"hide":true,"progress":"4-05-3"}`，避免內容被劇透保護遮住。

### 匯入檢查

改了匯入程式後：

1. 重跑匯入。
2. 看終端機印出的統計，以及 `tools/import-report.md`。
3. 用 `git diff src/data` 確認輸出只有預期的變化。

## 部署

推到 `main` 會觸發 GitHub Actions：`npm ci` → `npm run build` → 發布 `dist/` 到 GitHub Pages。工作分支是 `claude/work`，合併到 `main` 前要先取得同意。
