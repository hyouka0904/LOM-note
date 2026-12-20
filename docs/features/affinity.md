# 結緣攻略

`affinity/` 列出六位可結緣角色的結緣步驟（原名「好感觸發表」）。每位角色有：

- 一張結緣流程圖。
- 步驟卡片：時間、事件、好感需求、內容、建議。
- 時間軸。
- 「結緣後改變的事件」與備註。

使用者輸入目前好感與遊戲時間，頁面會標出每一步的狀態。

## 程式位置

| 項目 | 位置 |
|---|---|
| 結緣攻略解析 | `tools/lib/pursuit.mjs`（`parsePursuit`、`findTimes`、`parseWindows`、`findAffinity`） |
| 匯入輸出 | `src/data/affinity.json` |
| 流程圖（手寫） | `src/data/affinity-flow.json` |
| 頁面與狀態計算 | `src/pages/affinity/index.astro` |
| 人物頁的連結 | `src/pages/characters/[id].astro`（`p.pursuit`） |

## 資料

`affinity.json` 是陣列，每位角色一筆：

```jsonc
{
  "id": "girl3", "name": "虞小梅",
  "steps": [{
    "order": 1,
    "timeText": "第二年二月上旬",                        // 原文
    "windows": [{ "from": "2-02-1", "to": "2-02-3", "source": "game" }],
    "events": ["..."], "eventsHtml": "...",
    "affinity": [{ "who": "虞小梅", "value": 20 }],     // 好感門檻
    "content": "...", "advice": "..."
  }],
  "changes": [{ "...": "結緣後改變的事件（每列一張卡片）" }],
  "after": "HTML", "notes": "HTML"
}
```

- `parseWindows`：「或」分開的是不同時間窗，「至／到／及」連起來的是同一個時間窗的頭尾。沒寫旬時，開始取上旬、結束取下旬。相對時間（例如「條件1觸發後一個月內」）回傳空陣列，頁面只顯示原文，並列在匯入報告。
- 只寫了開始時間的步驟，匯入時用該步驟事件的可觸發時間補上截止時間（見[事件](events.md)）。
- `findAffinity`：抓「某某好感≧N」，同一人取最高門檻。人名以原 wiki 人物頁標題校正。
- 原 wiki 的 `#條件N` 連結會改成 `#<角色id>-step-N`。

`affinity-flow.json` 以角色 id 為 key，值是 `{ nodes, edges }`（格式見[流程圖](flowcharts.md)）。節點有 `step: N` 時，會變成 `stage` 類型並連到 `#<角色id>-step-N`。這個檔案依原 wiki 的步驟手寫，匯入不會覆蓋，原 wiki 的步驟改了要手動同步。

## 狀態計算

瀏覽器端 `evaluate()` 對每一步算出狀態：

| 狀態 | 條件 |
|---|---|
| `open` 可觸發 | 現在落在某個時間窗內，好感足夠 |
| `soon` 快錯過 | 可觸發，且離時間窗結束 2 旬以內 |
| `low` 好感不足 | 在時間窗內，但好感低於門檻（顯示差多少） |
| `future` 未到 | 所有時間窗都還沒開始 |
| `futureLow` 未到・好感不足 | 未到，且好感不足 |
| `missed` 時間已過 | 所有時間窗都已結束 |
| `unknown` 時間依前一步 | 沒有可換算的時間窗 |

- 時間換算：`key = 年 × 36 + (月 − 1) × 3 + (旬 − 1)`。時間軸範圍是 `1-04-1`～`4-05-3`。
- 好感門檻只看角色本人的。
- 選的角色、各角色的好感、目前時間存在 localStorage `lom-note:affinity`。沒填過時間時，用劇透保護的進度。

## 網址錨點

頁面接受這些 hash，打開時會選對角色並捲動到目標：

| hash | 目標 |
|---|---|
| `#虞小梅`、`#girl3` | 角色分頁 |
| `#girl3-flow` | 該角色的流程圖 |
| `#girl3-step-4` | 第 4 步的卡片 |

從網址打開時會保留原本的 hash，方便分享。點分頁切換角色時，hash 會改成角色名。

人物頁的「結緣過程」段落和頁首都連到 `affinity/#<角色id>-flow`。

## 劇透保護

- 步驟卡片依該步開始時間套劇透保護。
- 流程圖會露出所有步驟，所以用最後一步的時間當門檻。

## 測試

`tools/test/pursuit.test.mjs`：`findTimes`、`parseWindows`、`findAffinity`、`parsePursuit`。狀態計算在頁面腳本裡，沒有單元測試，用 Playwright 手動檢查。

## 相關文件

- [人物與好感門檻](characters.md)、[流程圖](flowcharts.md)、[事件與可觸發時間](events.md)
