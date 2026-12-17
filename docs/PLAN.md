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
| 資料來源 | 從原 wiki 的 Markdown 原始碼自動轉換，再人工校對；路線圖另外參考解包資料整理的試算表與 mortal.eraser.moe |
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
| 遊戲的 ID 對照名稱（劇本、觸發、數值、物品） | 遊戲開發者；整理者為活俠傳事件分岐資料庫（程式 MIT） | 只取短標籤與觸發時間窗，不取對話；頁面標明出處 |
| 字型 `DFXingShuStd-W5.otf`（華康行書） | 字型公司（商用授權） | **不複製**，改用 Google Fonts 的 Noto Serif TC |

結論：原 wiki 能放的，本站大致也能放，前提是加上 CC BY-NC-SA 4.0 授權、標明來源、不商業化。
匯入資料前要在 repo 加上 `LICENSE`（CC BY-NC-SA 4.0）。

## 架構

```
lom-note/
├── src/
│   ├── pages/
│   │   ├── index.astro            首頁
│   │   ├── routes/                路線總覽（泳道圖／手機直向清單）
│   │   ├── events/index.astro     事件依時間（可依路線段落篩選）
│   │   ├── events/[id].astro      單一事件：條件、流程圖、原文、備註
│   │   ├── affinity/              好感觸發表
│   │   ├── characters/            人物（目前只有六位可結緣角色）
│   │   ├── save/                  存檔解析（瀏覽器內讀檔，不上傳）
│   │   └── search/                搜尋（Pagefind）
│   ├── components/Flow.astro      SVG 流程圖（座標在建置時用 dagre 算好）
│   ├── lib/                       資料存取、時間、流程圖排版
│   ├── scripts/spoiler.ts         劇透保護
│   └── data/                      JSON 資料（routes.json 手寫，其餘由 tools/ 產生，都進版控）
├── tools/
│   ├── import-wiki.mjs            讀原 wiki → src/data/
│   ├── build-save-db.mjs          讀分岐資料庫 → src/data/save-db.json（存檔解析的對照表）
│   ├── lib/                       wiki.mjs（表格、原文、流程圖解析）、routes.mjs（路線歸屬）、pursuit.mjs（結緣攻略）
│   ├── test/                      node:test 單元測試
│   └── import-report.md           解析不到的項目，人工處理用
└── .github/workflows/deploy.yml   推到 main 時建置並部署
```

資料流程：`原 wiki repo（固定一個 commit）→ npm run import -- <路徑> → src/data/ → 人工檢查 import-report.md → npm run build（含 Pagefind 索引）`。
匯入會把來源 commit 記在 `src/data/source.json`，頁尾會顯示。

### 資料

- `src/data/routes.json`（手寫）：主線路線圖。`segments` 是劇情段落（時間範圍、所在泳道、關鍵事件），`branches` 是分歧點（選項通往哪一段、條件），`parts` 把段落分成四部加番外。
- `src/data/events.json`：事件索引（id、標題、時間、所屬段落、有沒有流程圖）。
- `src/data/events/<id>.json`：單一事件。`sections` 是表格以外的段落，`rows` 是表格每一列（階段名稱、觸發條件、事件內容 HTML、備註、流程圖 `graph: {nodes, edges}`），`stageEdges` 是階段之間的關係。
- `src/data/save-db.json`：存檔解析用的對照表（觸發的名稱與時間窗、劇本 ID → 名稱與所屬觸發、數值／人物／秘笈／技能／物品名稱、選項文字），來源是活俠傳事件分岐資料庫。
- `src/data/affinity.json`：六位角色的結緣步驟（時間原文、換算後的時間窗、相關事件、好感門檻、說明、建議）。

HTML 都是匯入腳本自己組的（只有 `<br>`、`<a>`、`<span class="eff">`），原 wiki 的 HTML 一律當純文字處理。

### 自動判斷的部分與限制

- **流程圖**：原 wiki 用「A → B」加「選項」的寫法，解析器依這個規則建圖。350 個事件裡 269 個有流程圖；解析不到的只顯示原文。頁面一律附上文字版。
- **路線歸屬**：依原 wiki「主支線簡易表格」的路線分欄判斷；沒列在表格裡的子事件繼承上層事件的路線；`routes.json` 的關鍵事件優先。目前 8 個事件判斷不出來，列在 `tools/import-report.md`。
- **好感門檻**：從結緣攻略的文字抓「某某好感≧N」，用原 wiki 人物頁的名字對齊。好感表只用角色本人的門檻判斷狀態，其他條件請看說明。

## 階段計畫

### 第 0 階段：規劃（完成）
- [x] UI Demo、調查原 wiki 結構與授權、計畫與交接文件、劇透開關

### 第 1 階段：網站骨架（完成）
- [x] Astro 專案、深色主題、手機優先版面、GitHub Actions 部署、首頁、LICENSE、劇透保護

### 第 2 階段：資料匯入（完成）
- [x] `tools/import-wiki.mjs`：事件、流程圖、路線歸屬、結緣攻略
- [x] 匯入報告 `tools/import-report.md`
- [x] 單元測試（`npm test`）

### 第 3 階段：路線與事件（完成）
- [x] 路線總覽：桌機泳道圖（路線篩選、分歧點、詳細面板），手機直向清單加分頁
- [x] 事件依時間：年 → 月 → 旬，可依路線段落篩選
- [x] 單一事件頁：條件、流程圖、文字版、備註；多階段事件有階段總覽

### 第 4 階段：好感觸發表（完成）
- [x] 選角色、輸入好感與時間 → 可觸發／快錯過／好感不足／未到／時間已過
- [x] 時間軸與步驟卡片（手機同樣適用）

### 第 5 階段：搜尋與人物頁（第一版完成）
- [x] Pagefind 搜尋（建置時產生索引）
- [x] 人物頁：六位可結緣角色
- [ ] 其他角色、武學、物品頁

### 第 6 階段：存檔解析（第一版完成）
- [x] 瀏覽器內解析 .NET BinaryFormatter 存檔（`src/lib/nrbf.ts`）
- [x] 事件時間軸（推估時間、可合併多個存檔）
- [x] 人物狀態、最近選擇、存檔比較
- [ ] 依遊戲狀態畫面截圖校對分組
- [ ] 時間軸事件連到本站事件頁
- [ ] 秘笈最高等級、裝備開發

### 之後
- [ ] 校對路線圖（見 HANDOFF 的「還不確定」）
- [ ] 處理 import-report.md 列出的事件
- [ ] 原 wiki 更新後的同步方式

## 尚未決定

- 原 wiki 更新後，多久同步一次、要不要用排程自動開 PR。
- 主線路線圖：草案見 `src/data/routes.json`，等使用者確認。
