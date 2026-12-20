# LOM-note

活俠傳（Legend of Mortal）個人攻略筆記站：路線總覽、事件流程圖、結緣攻略。
**網站：[hyouka0904.github.io/LOM-note](https://hyouka0904.github.io/LOM-note/)**（合併到 `main` 後由 GitHub Actions 部署）

- 開發文件：[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)（架構、各功能實作、測試與資料更新）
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

## Developer Documentation

For system architecture, module implementation, API specifications,
and development guidelines, see the [Development Documentation](docs/DEVELOPMENT.md).

## 授權

資料整理自 [活俠傳 Wiki](https://smilin.net/LoM-wiki/)（CC BY-NC-SA 4.0），本站內容同樣以 CC BY-NC-SA 4.0 授權。
遊戲內容版權屬原開發者。本站為非商業粉絲站。
