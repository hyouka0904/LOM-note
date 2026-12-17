import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findTimes, parseWindows, findAffinity, parsePursuit } from '../lib/pursuit.mjs';

test('findTimes：沒寫年沿用前一個', () => {
  assert.deepEqual(findTimes('第二年四月上旬至四月下旬'), [
    { year: 2, month: 4, xun: 1 },
    { year: 2, month: 4, xun: 3 },
  ]);
  assert.deepEqual(findTimes('第三年十一月中旬起'), [{ year: 3, month: 11, xun: 2 }]);
});

test('parseWindows：單一時間、區間、或、相對時間', () => {
  assert.deepEqual(parseWindows('第二年二月上旬'), [{ from: '2-02-1', to: '2-02-1' }]);
  assert.deepEqual(parseWindows('第一年八月上旬 到第二年一月下旬剩兩次行動時'), [{ from: '1-08-1', to: '2-01-3' }]);
  assert.deepEqual(parseWindows('第二年四月上旬至四月下旬 或第二年五月下旬至六月下旬'), [
    { from: '2-04-1', to: '2-04-3' },
    { from: '2-05-3', to: '2-06-3' },
  ]);
  assert.deepEqual(parseWindows('第二年四月上旬 或五月下旬'), [
    { from: '2-04-1', to: '2-04-1' },
    { from: '2-05-3', to: '2-05-3' },
  ]);
  assert.deepEqual(parseWindows('條件1觸發後一個月內'), []);
});

test('findAffinity：去掉「且」等連接詞，同一人取最高', () => {
  assert.deepEqual(findAffinity('郁竹好感≧20，且郁竹好感≧40；虞小梅好感≥35'), [
    { who: '郁竹', value: 40 },
    { who: '虞小梅', value: 35 },
  ]);
});

test('findAffinity：用已知人名切出名字', () => {
  assert.deepEqual(findAffinity('先確保郁竹好感≧30，竹且郁竹好感≧40', ['郁竹', '竹']), [{ who: '郁竹', value: 40 }]);
});

test('parsePursuit：結緣後改變的事件拆成一列一筆，去掉 ::: 標記', () => {
  const src = `---
title: 某人結緣攻略
---
## 必要條件
## 結緣後改變的事件
<table>
<tr><td>編號</td><td>時間</td><td>事件</td><td>改變內容</td><td>備註</td></tr>
<tr><td>1</td><td>第三年七月下旬</td><td>兄妹對決</td><td>若好感≧40，觸發此事件。</td><td></td></tr>
<tr><td>2</td><td>第三年八月中旬</td><td>邀請</td><td>• 甲<br>• 乙</td><td>建議同行</td></tr>
</table>

::: details 裝備
- 說明
:::
## 備註
- 註一
`;
  const p = parsePursuit(src, () => null, 'x');
  assert.equal(p.changes.length, 2);
  assert.deepEqual(p.changes[0], { order: 1, time: '第三年七月下旬', events: '兄妹對決', content: '若好感≧40，觸發此事件。', note: '' });
  assert.equal(p.changes[1].note, '建議同行');
  assert.ok(!p.after.includes(':::'));
  assert.ok(!p.after.includes('編號'));
  assert.ok(p.after.includes('說明'));
  assert.ok(p.notes.includes('註一'));
});
