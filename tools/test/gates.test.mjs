import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gatedNames, collectGates } from '../lib/gates.mjs';

const names = ['唐布衣', '唐默鈴', '李富貴', '樊嘯天'];

test('好感條件指到的人名', () => {
  assert.deepEqual([...gatedNames('處世<80且唐布衣好感≧40：☯事件：察覺傷勢', names)], ['唐布衣']);
  assert.deepEqual([...gatedNames('處世≧80、李富貴+樊嘯天好感≧40接👉選擇', names)].sort(), ['李富貴', '樊嘯天'].sort());
  assert.deepEqual([...gatedNames('🎲天命：需要多帶幫手嗎？(上限60、➕加值：唐布衣好感度）', names)], ['唐布衣']);
  // 單純加減好感不算門檻
  assert.equal(gatedNames('「去」唐布衣好感+1、唐默鈴好感+1', names).size, 0);
});

test('子事件的條件鏈與後續', () => {
  const ev = {
    id: '3-01-1-大師兄負傷', title: '大師兄負傷', time: { year: 3, month: 1, xun: 1 }, sections: [],
    rows: [{
      condition: '三年一月上進入煉丹房',
      content: '☯事件：大師兄療傷<br>→ 處世&lt;80且唐布衣好感≧40：☯事件：察覺傷勢<br>→ 事件結束<br><br>☯事件：察覺傷勢<br>→ 處世&lt;60：☯事件：施藥<br><br>☯事件：施藥<br>→ 醫術Lv≧4且總煉丹≧200：🚩「大師兄痊癒」成立<br>→ 唐默鈴好感≧40 <span class="eff">唐默鈴+1</span>',
    }],
  };
  const g = collectGates([ev], [{ id: 'brother1', name: '唐布衣' }, { id: 'sister1', name: '唐默鈴' }]);
  const tb = g.brother1[0];
  assert.equal(tb.kind, 'story');
  assert.deepEqual(tb.chain, ['觸發：三年一月上進入煉丹房', '大師兄療傷']);
  assert.match(tb.after, /施藥/);
  assert.match(tb.after, /大師兄痊癒/);
  const tm = g.sister1[0];
  assert.equal(tm.kind, 'effect');
  assert.deepEqual(tm.chain, ['觸發：三年一月上進入煉丹房', '大師兄療傷', '處世<80且唐布衣好感≧40 → 察覺傷勢', '處世<60 → 施藥']);
});

test('「XX好感15以上」與稱呼', () => {
  const ev = { id: 'x', title: 'x', time: null, sections: [], rows: [{ condition: '四師兄好感15以上自動觸發', content: '' }] };
  const g = collectGates([ev], [{ id: 'brother4', name: '唐惟元' }]);
  assert.equal(g.brother4[0].kind, 'trigger');
});

test('名字要緊接在好感前面', () => {
  const ns = ['虞小梅', '郁竹', '火閃電', '瑞笙'];
  assert.deepEqual([...gatedNames('🚩虞小梅在唐門🚩郁竹在唐門郁竹好感≥50時間範圍內', ns)], ['郁竹']);
  assert.deepEqual([...gatedNames('🚩向火閃電討教≥2瑞笙好感≥7點選鶴崖', ns)], ['瑞笙']);
});
