# HANDOFF

最後更新：2026-12-17

## 任務目標

做一個自用的活俠傳攻略站（GitHub Pages），補足原 wiki（smilin.net/LoM-wiki）的不足：
分階段的事件流程圖、好感觸發表、重新設計的首頁、劇透保護。完整計畫見 [docs/PLAN.md](docs/PLAN.md)。

## 已完成

- UI Demo（私人 artifact）：https://claude.ai/artifact/6zQoAgY3ZMHDUrFyWJTwfU
- 調查原 wiki：VitePress，原始碼在 GitHub `Mr-Smilin/LoM-wiki`，授權 CC BY-NC-SA 4.0。
- 開發計畫 `docs/PLAN.md`。
- 雲端環境 `lom-note`：允許連到 smilin.net。
- 第 1 階段（分支 `claude/astro-skeleton`）：
  - Astro 7 專案，`base: '/LOM-note'`，網址會是 https://hyouka0904.github.io/LOM-note/
  - 共用版面 `src/layouts/Base.astro`、頂部選單（窄螢幕改成漢堡選單）、頁尾出處與授權聲明
  - 首頁 `src/pages/index.astro`
  - 劇透保護：`src/scripts/spoiler.ts`、`src/components/SpoilerSettings.astro`，時間工具 `src/lib/time.ts`
  - 佔位頁：`events/`、`events/chapters/`、`affinity/`、`characters/`、`search/`
  - 部署流程 `.github/workflows/deploy.yml`（推到 `main` 時建置並部署）
  - `LICENSE`（CC BY-NC-SA 4.0，複製自原 wiki repo）
- 主線章節草案（等使用者確認）：
  - `src/data/chapters.json`：10 章，每章有時間範圍、摘要、分歧點、路線與關鍵事件
  - `tools/draft-chapters.mjs`：讀原 wiki 的事件檔名，依時間把 350 個事件分到各章，用關鍵字推測路線，輸出 `docs/CHAPTERS.md`

## 未完成

- 分支還沒合併到 `main`，所以網站還沒上線。
- GitHub repo 的 Settings → Pages → Source 要設成「GitHub Actions」，部署才會成功。
- 主線章節草案等使用者確認；各事件的路線是用關鍵字推測的，標「—」的要人工確認。
- 第 2 階段起：資料匯入、流程圖、好感表、搜尋、人物頁。

## 重要決定

- 技術：Astro 加 JSON 資料，GitHub Actions 部署。
- 資料：讀原 wiki 的 Markdown 原始碼轉換，不爬網頁；轉換後人工校對。
- 階段：依遊戲時間、依主線章節，各做一頁。
- 手機必須能用；保留搜尋；不做留言。
- 劇透保護預設開啟，進度預設為遊戲開始（第一年四月上旬）。
  時間格式沿用原 wiki 檔名：`年-月-旬`，旬 1／2／3 = 上／中／下。
- 版權：wiki 文字依 CC BY-NC-SA 4.0 使用，本站也用同一授權；遊戲圖片只放必要的頭像；不複製商用字型（華康行書）。
- 第一個 commit 直接推到 `main`（使用者同意）。之後的改動走功能分支。

## 測試指令與結果

- `npm run build`（`astro check` + `astro build`）：0 錯誤，6 頁建置成功。
- 用 Playwright 在 `npx astro preview` 上手動檢查（腳本沒有進版控）：
  - 桌機 1440 寬、iPhone 13 寬度都沒有水平捲動，沒有 console 錯誤。
  - 劇透保護：預設遮住 2 個區塊；點擊後該區塊顯示；設定儲存、重新整理後仍保留；關閉後全部顯示。
  - 5 個佔位頁都回應 200。
- `node tools/draft-chapters.mjs <LoM-wiki 路徑> <commit>`：350 個事件全部歸到章節，0 個無法歸類；10 章的關鍵事件都找得到。
- 還沒有自動化測試。

## 下一步

1. 使用者確認或調整主線章節草案（`docs/CHAPTERS.md`）。
2. 使用者把 Pages Source 設成 GitHub Actions，並把 `claude/astro-skeleton` 合併到 `main`。
3. 第 2 階段：寫 `tools/import-wiki`，先轉換 `docs/event/simple/`（355 個事件）和 `docs/event/pursuit/`（6 位角色的結緣攻略）。
4. 匯入時加上自動化測試（解析器的單元測試）。
