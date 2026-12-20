# 人物與好感門檻

`characters/` 列出所有人物，可以依勢力和文字篩選。每個人物有一頁 `characters/<id>/`，內容包括：

- 角色資料與關係。
- 好感相關事件：以這個人的好感為條件的地方。
- 相關事件。
- 原 wiki 的各段落。
- 註腳。

## 程式位置

| 項目 | 位置 |
|---|---|
| 人物頁解析 | `tools/lib/people.mjs`（`parsePerson`、`parsePeopleIndex`） |
| 好感門檻抽取 | `tools/lib/gates.mjs`（`collectGates`、`gatedNames`、`plain`） |
| 匯入輸出 | `src/data/characters.json`、`src/data/gates.json` |
| 型別與存取 | `src/lib/characters.ts`（`Person`、`Gate`、`people`、`personById`、`personUrl`、`gatesById`、`GATE_KIND`、`summary`、`shownFactions`、`factionMatches`） |
| 人物列表 | `src/pages/characters/index.astro` |
| 人物頁 | `src/pages/characters/[id].astro` |

## 人物資料

人物 id 是原 wiki 人物頁的檔名（例如 `brother1` 是唐布衣）。`parsePerson(src, link, id)` 只取文字。原 wiki 頁面混用 Vue 元件（`ChTabs`、`ChTr`、`InfoList`…）和 Markdown，立繪和畫廊不收。

`Person` 欄位（`src/lib/characters.ts`）：

| 欄位 | 內容 |
|---|---|
| `id`、`name`、`nameEn`、`title`、`alias` | 基本資料。`name` 可能用 `/` 分隔多個名字 |
| `tags`、`factions` | 原 wiki 標籤；勢力取自人物索引頁 `index.md` |
| `intro` | 簡介 HTML |
| `info` | 資料表 `{ k, v }`（性別、生日…） |
| `groups` | 關係等清單 `{ k, items }` |
| `sections` | 原 wiki 段落 `{ title, level, html }` |
| `notes` | 註腳 `{ id, html, ref }`，`ref` 表示內文有引用 |
| `pursuit` | 可結緣角色的結緣攻略 id（例如 `girl3`），否則 `null` |
| `events` | 標題或內容提到這個人的事件 id。名字至少兩字才比對，主角不列 |

人物依原 wiki 人物索引的順序排列。

### 註腳

原 wiki 用 Markdown 註腳 `[^n]` 與 `[^n]: 內容`。`parsePerson` 的做法：

1. `takeNotes` 先取出註腳定義。
2. `hideMarks` 把註腳引用和跳脫的方括號換成私用區字元，避免後續解析誤判。
3. 轉換完成後換回來：引用變成 `<sup class="fn-ref"><a href="#fn-n">[n]</a></sup>`，每個註腳的第一次引用帶 `id="fnref-n"`。

人物頁頁尾的「註腳」段落（`#notes`）列出每一則，`li#fn-n` 帶 ↩ 連回 `#fnref-n`。

### 段落錨點

人物頁段落的 id 用標題文字。標題是空的、是劇透、或重複時，改用 `s<序號>`。`notes`、`gates`、`events` 保留給固定段落。

## 好感門檻

`collectGates(events, people)` 從每個事件的觸發條件、內容和備註裡，找出「某人好感 ≧ N」「好感 N 以上」「好感正向補正」這類條件，連同同一句和上層的其他條件，依人物整理成 `gates.json`（人物 id → 清單）。

- 名字要緊接在「好感」前面。「李富貴+樊嘯天好感」這種用 `+` 連起來的寫法，兩個人都算。
- 常用稱呼（大師兄、小師妹…）對到本名（`ALIASES`）。
- `kind` 依條件後面接的內容判斷：`trigger` 觸發條件、`story` 劇情分歧、`dice` 天命加值、`effect` 數值變化、`dialog` 對話差分。
- 每筆門檻都連回事件的對應階段。連結在匯入時改成絕對網址 `events/<id>/#<階段>`，避免在人物頁上變成相對錨點。

人物頁的「好感相關事件」依時間排列，點擊展開，顯示時間、可觸發時間、好感需求和條件原文。

## 結緣連結

`pursuit` 有值時：

- 頁首有「結緣攻略 →」。
- 「結緣過程」段落有「看某某的結緣流程圖 →」，兩者都連到 `affinity/#<pursuit>-flow`。
- 段落原文裡連到資料庫結緣攻略原文（`wiki/event/pursuit/<id>/`，文字版）的連結保留。

## 測試

- `tools/test/people.test.mjs`：人物頁解析、註腳、跳脫方括號。
- `tools/test/gates.test.mjs`：好感門檻抽取。

## 相關文件

- [結緣攻略](affinity.md)、[事件與可觸發時間](events.md)、[錨點檢查](anchors.md)
