# HANDOFF

最後更新：2026-12-17

## 任務目標

做一個自用的活俠傳攻略站（GitHub Pages），補足原 wiki（smilin.net/LoM-wiki）的不足：
分階段的事件流程圖、好感觸發表、重新設計的首頁。完整計畫見 [docs/PLAN.md](docs/PLAN.md)。

## 已完成

- UI Demo：首頁、事件流程圖、好感觸發表三頁（私人 artifact）
  https://claude.ai/artifact/6zQoAgY3ZMHDUrFyWJTwfU
- 調查原 wiki：VitePress 網站，原始碼在 GitHub `Mr-Smilin/LoM-wiki`，授權為 CC BY-NC-SA 4.0。
  事件頁的檔名帶有時間（`年-月-旬-名稱.md`），分歧用固定符號寫，可以半自動轉換。
- 寫好開發計畫 `docs/PLAN.md` 和這份交接文件。
- 建了雲端環境 `lom-note`，允許連到 smilin.net（預設環境連不到）。

## 未完成

- 第 1 階段起的所有開發（Astro 骨架、部署、首頁、資料匯入、流程圖、好感表、搜尋）。
- repo 還沒有 `LICENSE`。匯入 wiki 資料前要加上 CC BY-NC-SA 4.0。

## 重要決定

- 技術：Astro 加 JSON 資料，GitHub Actions 部署。
- 資料：讀原 wiki 的 Markdown 原始碼轉換，不爬網頁；轉換後人工校對。
- 階段：依遊戲時間、依主線章節，各做一頁。
- 手機必須能用；保留搜尋；不做留言。
- 版權：wiki 文字依 CC BY-NC-SA 4.0 使用；遊戲圖片只放必要的頭像；不複製商用字型（華康行書）。
- 第一個 commit 直接推到 `main`（使用者同意，讓 main 成為預設分支）。之後的改動走功能分支。

## 測試指令與結果

還沒有程式碼，也沒有測試。

## 下一步

1. 決定劇透開關要不要做。
2. 開功能分支，建 Astro 骨架、GitHub Actions 部署、首頁。
3. 寫 `tools/import-wiki`，先轉換 `docs/event/simple/` 的事件和 `docs/event/pursuit/` 的結緣攻略。
