# LOM-note

活俠傳（Legend of Mortal）個人攻略筆記站：路線總覽、事件流程圖、好感觸發表、存檔解析。
網址：https://hyouka0904.github.io/LOM-note/ （合併到 `main` 後由 GitHub Actions 部署）

- 開發計畫：[docs/PLAN.md](docs/PLAN.md)
- 交接紀錄：[HANDOFF.md](HANDOFF.md)

## 開發

需要 Node 22 以上。

```bash
npm ci
npm run dev        # 開發伺服器（搜尋要 build 後才有）
npm test           # 匯入工具的單元測試
npm run build      # 型別檢查、建置、產生搜尋索引
npm run preview    # 看建置結果
```

更新資料：先取得原 wiki 原始碼，再執行匯入。

```bash
git clone https://github.com/Mr-Smilin/LoM-wiki.git ../LoM-wiki
npm run import -- ../LoM-wiki
```

匯入後看 `tools/import-report.md`，列出流程圖或路線判斷不出來的事件。
主線路線圖 `src/data/routes.json` 是手寫的，不會被匯入覆蓋。

更新存檔解析的對照表（名稱、觸發時間）：

```bash
git clone --depth 1 https://github.com/lianyener/mortal-web-database.git ../mortal-web-database
npm run save-db -- ../mortal-web-database
```

## 授權

資料整理自 [活俠傳 Wiki](https://smilin.net/LoM-wiki/)（CC BY-NC-SA 4.0），本站內容同樣以 CC BY-NC-SA 4.0 授權。
存檔解析的名稱對照取自[活俠傳事件分岐資料庫](https://mortal.eraser.moe)。
遊戲內容版權屬原開發者。本站為非商業粉絲站。
