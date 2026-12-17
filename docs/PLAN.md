# LOM-note 開發計畫

活俠傳（Legend of Mortal）的個人攻略站，部署在 GitHub Pages。
資料來源是社群 wiki [smilin.net/LoM-wiki](https://smilin.net/LoM-wiki/)（原始碼：[Mr-Smilin/LoM-wiki](https://github.com/Mr-Smilin/LoM-wiki)）。

## 目標

補足原 wiki 的三個不足：

1. 事件用分階段的流程圖呈現，不是一段段文字。
2. 新增「好感觸發表」：好感達到多少、在什麼時間、能觸發什麼事件，以及錯過的後果。
3. 有一個好好設計過的首頁，不用再從右上角的選單找東西。

不做：留言功能。

## 已確認的需求

| 項目 | 決定 |
| --- | --- |
| 技術 | Astro 靜態網站，資料放 JSON，GitHub Actions 部署到 Pages |
| 資料來源 | 從原 wiki 的 Markdown 原始碼自動轉換，再人工校對 |
| 階段劃分 | 兩種都要，各自一頁：依遊戲時間（年／月／旬）、依主線路線（路線圖，不照時間切章） |
| 手機 | 必須能用；流程圖在窄螢幕上要有專門的呈現方式 |
| 搜尋 | 保留，純前端（建置時產生索引） |
| 留言 | 不做 |
| 劇透開關 | 要做。玩家設定「目前玩到第幾年幾月幾旬」，比進度晚的內容會遮住，點擊才顯示；設定存在瀏覽器 localStorage，預設開啟 |
| 視覺 | 依照 UI Demo：深墨底、朱紅印章、襯線標題 |

UI Demo（私人 artifact：首頁、事件流程圖、好感觸發表、路線總覽桌機／手機）：
https://claude.ai/artifact/6zQoAgY3ZMHDUrFyWJTwfU

## 原 wiki 的資料結構（2026-12-17 調查）

- VitePress 網站，約 900 個中文 Markdown 頁面（另有 en / ja 翻譯）。
- `docs/event/simple/`：355 個事件頁，檔名格式為 `年-月-旬-事件名.md`，例如 `1-09-1-初識龍湘.md`。
  內容用 HTML 表格加上固定的符號寫分歧：`👉選擇：`、`「選項」`、`→`、`🆚` 戰鬥、`🎲` 天運，
  數值變化寫在 `<span title="唐惟元+1">`。這套寫法夠一致，可以半自動轉成流程圖。
- `docs/event/stories/`：5 個大型劇情（例如 `決戰極樂教.md`）。
- `docs/event/guide/`：依月份的攻略（`1-04.md` 到 `2-06.md`）。
- `docs/event/pursuit/`：6 位角色的結緣攻略。每一步都有「時間／事件／條件／備註」，
  好感門檻寫在文字裡（例如「唐陞好感≧25」），需要用規則抽出來，再人工確認。
- `docs/people/characters/`：角色頁。
- `docs/public/images/`：約 207 MB 圖片。

## 版權

| 內容 | 權利人 | 處理方式 |
| --- | --- | --- |
| Wiki 的文字與整理 | Wiki 貢獻者，以 **CC BY-NC-SA 4.0** 授權 | 可以使用，但要：標示出處、非商業、**本站衍生內容也必須用 CC BY-NC-SA 4.0** |
| 遊戲圖片、立繪、劇情原文 | 遊戲開發者 | 原 wiki 也沒有取得明確授權，是依粉絲站慣例使用。本站同樣是非商業粉絲站，風險相近，但「他能放」不等於「有授權」。只放必要的小圖（頭像），不搬整個圖庫，並在頁尾聲明版權屬原開發者 |
| 字型 `DFXingShuStd-W5.otf`（華康行書） | 字型公司（商用授權） | **不複製**，改用 Google Fonts 的 Noto Serif TC |

結論：原 wiki 能放的，本站大致也能放，前提是加上 CC BY-NC-SA 4.0 授權、標明來源、不商業化。
匯入資料前要在 repo 加上 `LICENSE`（CC BY-NC-SA 4.0）。

## 架構

```
lom-note/
├── src/
│   ├── pages/            # 首頁、事件、好感表、人物、搜尋
│   ├── components/       # 流程圖、時間軸、好感表格
│   └── data/             # 轉換後的 JSON（由 tools/ 產生，會進版控）
├── tools/
│   └── import-wiki/      # 讀原 wiki 的 Markdown，輸出 src/data/*.json
├── public/images/        # 只放用到的頭像
└── .github/workflows/    # 建置並部署到 GitHub Pages
```

資料流程：`原 wiki repo（固定一個 commit）→ tools/import-wiki → src/data/*.json → 人工校對 → Astro 建置`。
匯入腳本會記下來源 commit，方便日後比對 wiki 的更新。

### 主要資料格式（草案）

```jsonc
// src/data/events/1-09-1-初識龍湘.json
{
  "id": "1-09-1-初識龍湘",
  "title": "初識龍湘",
  "time": { "year": 1, "month": 9, "xun": 1 },   // 旬：1 上、2 中、3 下
  "segment": "k1",                               // 所屬路線段落（routes.json），人工標註
  "nodes": [ { "id": "n1", "kind": "choice", "label": "是否烤雞" } ],
  "edges": [ { "from": "n1", "to": "n2", "label": "烤雞", "effects": ["性情+1"] } ],
  "source": "docs/event/simple/1-09-1-初識龍湘.md"
}

// src/data/affinity/girl2.json（葉雲裳）
{
  "character": "葉雲裳",
  "steps": [
    {
      "order": 1,
      "event": "1-08-1-談論武穆王寶藏",
      "window": { "from": "1-08-1", "to": "2-01-3" },
      "conditions": [ { "type": "affinity", "who": "唐陞", "op": ">=", "value": 25 } ],
      "missed": "…",
      "verified": false
    }
  ]
}
```

## 階段計畫

### 第 0 階段：規劃（進行中）
- [x] UI Demo
- [x] 調查原 wiki 結構與授權
- [x] 計畫與交接文件
- [x] 決定要做劇透開關

### 第 1 階段：網站骨架（完成，在分支 `claude/astro-skeleton`）
- [x] Astro 專案、深色主題、共用版面（手機優先）
- [x] GitHub Actions 部署到 Pages（合併到 `main` 後才會跑）
- [x] 首頁（依 Demo）
- [x] `LICENSE`（CC BY-NC-SA 4.0）與頁尾出處聲明
- [x] 劇透保護：頂部按鈕開設定視窗，`data-spoiler-time="1-09-2"` 的內容晚於進度就遮住，`data-spoiler` 的內容只要開啟保護就遮住
- [x] 其他頁面先放「製作中」佔位頁

### 第 2 階段：資料匯入
- `tools/import-wiki`：事件時間（由檔名取得）、標題、分歧結構
- 結緣攻略 → 好感觸發資料（用規則抽出門檻，標記 `verified: false`）
- 轉換失敗的頁面列成報告，人工處理

### 第 3 階段：事件流程圖
- 依遊戲時間的頁面（年 → 月）
- 依主線路線的頁面：路線定義在 `src/data/routes.json`（草案）。段落（segment）有時間範圍、所在泳道、關鍵事件；分歧點（branch）連接段落並寫出選項與條件。
  桌機用橫向泳道圖，可選一條路線把其他淡出；手機用直向時間軸，分歧處用分頁切換。
  段落名稱和摘要本身就有劇透，每段要加 `data-spoiler-time`（用該段開始時間）
- 桌機：橫向流程圖；手機：改成直向、可展開的步驟列表
- 點擊節點顯示條件與結果

### 第 4 階段：好感觸發表
- 選角色、輸入目前好感與月份 → 可觸發／即將錯過／好感不足／已錯過
- 時間軸加表格（手機上表格改成卡片）

### 第 5 階段：搜尋與人物頁
- 建置時產生搜尋索引（例如 Pagefind）
- 人物頁連到相關事件與好感表

## 尚未決定

- 原 wiki 更新後，多久同步一次、要不要用排程自動開 PR。
- 主線路線圖：草案見 `src/data/routes.json`，等使用者確認。
