import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWindow } from '../lib/timewin.mjs';

test('事件時間：最早～最晚', () => {
  assert.deepEqual(parseWindow('• 最早第一年八月下旬，最晚第二年三月上旬。'), { from: { year: 1, month: 8, xun: 3 }, to: { year: 2, month: 3, xun: 1 } });
  assert.deepEqual(parseWindow('• 最早第二年十一月上旬。 • 最晚第二年十二月上旬。'), { from: { year: 2, month: 11, xun: 1 }, to: { year: 2, month: 12, xun: 1 } });
  assert.deepEqual(parseWindow('• 第一年八月中旬到第二年七月上旬(但實為五月下旬)。').to, { year: 2, month: 7, xun: 1 });
  assert.deepEqual(parseWindow('• 最早第二年三月上旬。'), { from: { year: 2, month: 3, xun: 1 }, to: null });
  assert.equal(parseWindow('• 無時間限制。'), null);
  assert.equal(parseWindow('• 第一年七月下旬、第一年九月下旬、第二年一月下旬。'), null);
});
