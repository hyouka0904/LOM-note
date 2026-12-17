import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScriptGraph, hasScriptStyle } from '../lib/script.mjs';

const L = (text) => text.split('\n').map((t) => ({ text: t.trim(), effects: [] }));
const byLabel = (g, s) => g.nodes.find((n) => n.label.includes(s));
const edge = (g, a, b) => g.edges.find((e) => e.from === byLabel(g, a)?.id && e.to === byLabel(g, b)?.id);

test('檢定標題 + 「• 條件: 結果」：分支後接回下一步，效果放在線上', () => {
  const g = buildScriptGraph(L(`檢定🚩收留郁竹:
• 符合: 虞小梅好感-1。
• 不符: 對話差分。

魏菊好感+2。`));
  const dec = byLabel(g, '檢定🚩收留郁竹');
  assert.equal(dec.kind, 'check');
  const yes = g.edges.find((e) => e.label === '符合');
  assert.deepEqual(yes.effects, ['虞小梅好感-1']);
  assert.equal(yes.to, byLabel(g, '魏菊好感+2').id);
  assert.ok(g.edges.find((e) => e.label === '不符' && e.to === yes.to));
});

test('單獨的標題接後面的「X:」段落當分支；終點不再往下接', () => {
  const g = buildScriptGraph(L(`對決結果檢定:

落敗:
• 進入生死簿118:《鞭死》。

獲勝:
• 武學+2。
• 處世檢定:
1. 處世≤40: 道德+1。
2. 處世＞40: 對話差分。

接「仙鶴迷蹤拳」階段。`), [{ text: '「仙鶴迷蹤拳」', href: '#仙鶴迷蹤拳' }]);
  const dec = byLabel(g, '對決結果檢定');
  assert.equal(dec.kind, 'check');
  const death = byLabel(g, '生死簿118');
  assert.equal(death.kind, 'death');
  assert.ok(g.edges.some((e) => e.from === dec.id && e.label === '落敗' && e.to === death.id));
  assert.ok(!g.edges.some((e) => e.from === death.id), '終點沒有往外的線');
  assert.equal(byLabel(g, '處世檢定').kind, 'check'); // 巢狀檢定
  const goto = byLabel(g, '仙鶴迷蹤拳');
  assert.equal(goto.kind, 'goto');
  assert.equal(goto.href, '#仙鶴迷蹤拳');
  assert.ok(edge(g, '處世檢定', '仙鶴迷蹤拳'));
});

test('「X: 結果，接續以下」的效果放線上並接回；分支都只影響對話時縮成一個步驟', () => {
  const g = buildScriptGraph(L(`對決結果檢定:
• 落敗: 進入生死簿118:《鞭死》。
• 獲勝: 武學+5，郁竹好感+5，接續以下。

檢定🚩顏疆死亡:
• 符合: 對話差分。
• 不符: 對話差分。`));
  const win = g.edges.find((e) => e.label === '獲勝');
  assert.deepEqual(win.effects, ['武學+5，郁竹好感+5']);
  assert.match(g.nodes.find((n) => n.id === win.to).label, /顏疆死亡（只影響對話）/);
});

test('對決：只有對話的回合不畫，其他回合依序接', () => {
  const g = buildScriptGraph(L(`觸發對決 🆚戰荊紅:
• 我方狀態: 「黑暗環境」。
• 第1回合: 事件對話。
• 第5回合: 事件對話，設置🚩「荊紅獵奇發言」。

設置🚩「荊紅死亡」。`));
  const battle = g.nodes[0];
  assert.equal(battle.kind, 'battle');
  assert.match(battle.label, /我方狀態：「黑暗環境」/);
  assert.ok(!g.nodes.some((n) => n.label.startsWith('第1回合')));
  assert.ok(edge(g, '戰荊紅', '第5回合'));
  assert.ok(edge(g, '第5回合', '荊紅死亡'));
});

test('選項標題的分支各自有內容，最後一起接到下一步', () => {
  const g = buildScriptGraph(L(`四師兄忠告，觸發選項:

👉「即使如此我也想讓她開心」:
• 銀兩檢定:
1. 銀兩≥50: 銀兩-50。
2. 銀兩＜50: 唐惟元好感-1。
• 唐默鈴好感+1。

👉「說的也是，算了」:
• 心相-10。

回「議題選擇」階段。`));
  const dec = byLabel(g, '四師兄忠告');
  assert.equal(g.edges.filter((e) => e.from === dec.id).length, 2);
  assert.ok(edge(g, '唐默鈴好感+1', '議題選擇'));
  assert.ok(edge(g, '心相-10', '議題選擇'));
});

test('夾著「A → B」段落時交給原本的解析，並依順序接上', () => {
  const g = buildScriptGraph(L(`唐錚好感+1。

👉選項: 如何處置
「該知道分寸」
「二師兄發落」

→ 接「報告密謀」階段。`));
  assert.ok(edge(g, '唐錚好感+1', '如何處置'));
  assert.ok(edge(g, '「該知道分寸」', '報告密謀'));
  assert.ok(edge(g, '「二師兄發落」', '報告密謀'));
});

test('hasScriptStyle：只有「A → B」寫法時為否', () => {
  assert.equal(hasScriptStyle(L('🎲天運：驚嚇指數\n【<40】驚 → 👉選擇：甲')), false);
  assert.equal(hasScriptStyle(L('處世檢定:\n• 處世≥60: 嘴力+1。')), true);
});
