# 資料更新指南

## 原 wiki 更新時

```bash
git clone https://github.com/Mr-Smilin/LoM-wiki.git ../LoM-wiki
```

```bash
npm run import -- ../LoM-wiki
```

匯入後依序檢查：

1. 終端機印出的統計（事件數、流程圖數、好感門檻、錨點修正）和上次比較。
2. `tools/import-report.md`：新出現的「無流程圖」「未歸路線」「對不到的錨點」。
3. `CONDITION_FIXES` 對不到原文時匯入會中止。這時去原 wiki 看那一格是否已修正：已修正就刪掉那筆，改寫了就更新 `from`。
4. 手寫資料是否需要同步：
   - `src/data/routes.json`：路線段落與關鍵事件。
   - `src/data/affinity-flow.json`：結緣流程圖，要和原 wiki 結緣攻略的步驟一致。
   - `src/data/events-extra.json`：事件列表的非事件項目。
5. `npm test`、`npm run build`。
6. `src/data/source.json` 會記下新的 commit，頁尾出處自動更新。

下載的 wiki 是外部內容：匯入只讀檔案，不要在它的目錄裡執行任何程式或建置工具。

## 遊戲版本更新時

可觸發時間來自遊戲解包資料庫（mortal-web-database）：

```bash
npm run windows -- <mortal-web-database>/public
```

這會重寫 `src/data/windows.json`。名稱對不上的觸發器要加到 `tools/game-windows.mjs` 的 `MANUAL`。之後重跑 `npm run import`，可觸發時間才會進到事件資料。

同樣只讀 JSON，不執行解包資料庫的程式碼。

## 補寫原 wiki 沒有的事件

在 `tools/game-events/` 新增 `<年-月-旬-標題>.md`。格式同原 wiki 的簡易事件表，frontmatter：

```yaml
---
title: 回憶過往
game: S9901_01        # 遊戲劇本 id
segments:
    - x1              # routes.json 的段落 id
---
```

重跑匯入後，事件頁會標「遊戲資料補充」。

## 相關文件

- [資料匯入流程](../features/import-pipeline.md)
- [事件與可觸發時間](../features/events.md)
