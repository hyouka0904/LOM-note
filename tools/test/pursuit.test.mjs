import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findTimes, parseWindows, findAffinity } from '../lib/pursuit.mjs';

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
