# 流程圖

把原 wiki 事件表格裡「事件內容」那格的文字轉成有向圖，在事件頁與結緣攻略頁畫成 SVG。流程圖只是輔助：頁面一律同時附原文（文字版），解析不出的寫法不會報錯。

## 程式位置

| 階段 | 位置 |
|---|---|
| 「A → B」寫法解析 | `tools/lib/wiki.mjs` 的 `buildGraph`、`nodeKind` |
| 條列式寫法解析 | `tools/lib/script.mjs` 的 `hasScriptStyle`、`buildScriptGraph` |
| 階段之間的關係 | `tools/lib/wiki.mjs` 的 `stageGraph` |
| 排版（建置時） | `src/lib/flow.ts` 的 `layout`、`wrap`、`stripKind`、`KIND_LABEL` |
| 繪製 | `src/components/Flow.astro` |
| 使用者 | `src/pages/events/[id].astro`、`src/pages/affinity/index.astro` |

## 資料結構

```ts
interface FlowNode { id: string; label: string; kind?: string; href?: string }
interface FlowEdge { from: string; to: string; label?: string; effects?: string[] }
```

- `label`：節點文字，可以用 `\n` 換行。
- `kind`：節點類型，決定顏色和小標（見下表）。
- `href`：有值時整個節點可以點。
- 邊的 `label` 是選項文字，`effects` 是數值變化（較小的字）。

## 兩種解析器

匯入時每一格事件內容都會先試 `buildGraph`。格子裡有條列特徵（`hasScriptStyle`），或 `buildGraph` 連不出任何邊時，再試 `buildScriptGraph`。哪一個有邊就用哪一個。

### 「A → B」寫法（`buildGraph`）

以空行分段，每一段：

- 只有一個節點的行：設為來源，例如 `🎲天運：驚嚇指數`。
- `A → B` 後面接選項行：A 是來源，B 是預設去處，選項是 A→B 的邊。
- 選項行（以「」或【】開頭，或是「獲勝／落敗／符合…」）：從來源連出去。選項自己有 `→` 時照它的去處。

節點類型由標籤開頭的符號決定（`nodeKind`）：

| 開頭 | kind | 小標 |
|---|---|---|
| 👉選擇、👉選項 | choice | 選擇 |
| ☯ | event | 事件 |
| ⚔、🆚 | battle | 戰役 |
| 🎲 | dice | 天運 |
| 💬 | chat | 閒聊 |
| 事件結束、結束 | end | 結束 |
| 設置🚩、🚩 | flag | 旗標 |
| 生死簿、汗青書 | death | 死亡 |
| …結局、END | ending | 結局 |
| 其他 | text | （無） |

### 條列式寫法（`buildScriptGraph`）

照順序寫步驟，用標題加清單表示分歧，例如：

```
檢定🚩拜夏侯蘭為師:
• 符合: 對話差分。
• 不符: 唐陞好感-1。
```

它會產生 `check`（檢定）、`round`（對決回合）、`goto`（接其他階段）等節點。沒走到終點的分支會接回下一個步驟。格子裡夾著的「A → B」段落仍交給 `buildGraph` 處理，再依順序接進來。完整規則寫在 `tools/lib/script.mjs` 的檔頭註解。

### 階段關係（`stageGraph`）

有「階段名稱」欄的事件，每列是一個階段。階段之間的邊有兩個來源：

- 觸發條件寫了「曾觸發「X」」「完成「X」」「接續「X」」：X → 這個階段。
- 內容裡有 `#錨點` 連結：連到同頁的另一個階段。

結果存在事件資料的 `stageEdges`，值是 `rows` 的索引。事件頁會畫成階段總覽圖。

## 排版與繪製

`layout(nodes, edges, { rankdir })`：

- 用 dagre 排版。預設由上到下；一個節點分出超過 8 支時改成由左到右。
- 節點文字最寬 168px，最多 6 行。邊的標籤最多 3 行，數值變化最多 4 行。超過的部分截斷加「…」，完整內容看文字版。
- 中文字寬約等於字級，英數字約一半（`textWidth`）。

`<Flow nodes edges label rankdir? />`：

- 輸出 SVG。外層 `.flow-scroll` 在窄螢幕上可以左右捲動，SVG 最窄縮到原寬的 75%。
- `label` 是給螢幕閱讀器的說明（`aria-label`）。

## 手寫流程圖

結緣攻略的流程圖是手寫的（`src/data/affinity-flow.json`），節點多了 `step` 欄位，見[結緣攻略](affinity.md)。

## 測試

- `tools/test/wiki.test.mjs`：`buildGraph`、`stageGraph`、表格解析。
- `tools/test/script.test.mjs`：條列式解析。

## 已知限制

- 解析不出的格子列在 `tools/import-report.md`（「沒有流程圖」的表格列）。
- 排版在建置時完成，改流程圖資料後要重新建置才看得到。

## 相關文件

- [資料匯入流程](import-pipeline.md)、[事件與可觸發時間](events.md)、[結緣攻略](affinity.md)
