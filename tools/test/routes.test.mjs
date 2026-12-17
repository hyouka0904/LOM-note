import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assignSegments, routeColumns } from '../lib/routes.mjs';

const routes = JSON.parse(readFileSync(new URL('../../src/data/routes.json', import.meta.url), 'utf8'));
const at = (s, id = 'x') => {
  const [year, month, xun] = s.split('-').map(Number);
  return { id, time: { year, month, xun } };
};
const cols = (...ids) => ({ inter: new Set(ids), union: new Set(ids) });

test('routes.json：段落與分歧點的引用都存在', () => {
  const ids = new Set(routes.segments.map((s) => s.id));
  for (const p of routes.parts) for (const s of p.segments) assert.ok(ids.has(s), s);
  for (const b of routes.branches) {
    for (const f of [b.from].flat().filter(Boolean)) assert.ok(ids.has(f), `${b.id}.from ${f}`);
    for (const o of b.options ?? []) if (o.to) assert.ok(ids.has(o.to), `${b.id} → ${o.to}`);
  }
});

test('關鍵事件以 routes.json 為準', () => {
  assert.deepEqual(assignSegments(at('2-02-1', '2-02-1-留學討論'), cols('t1'), routes), ['a3']);
});

test('分欄候選依時間篩選', () => {
  assert.deepEqual(assignSegments(at('2-09-1'), cols('a3', 't1', 't2', 't3', 't4', 'm1'), routes), ['t4']);
  assert.deepEqual(assignSegments(at('2-03-1'), cols('a3', 'k1', 'k2', 'm1'), routes), ['k1']);
});

test('交集對不上時間就用聯集', () => {
  const c = { inter: new Set(['m4']), union: new Set(['m4', 'e1', 'e2']) };
  assert.deepEqual(assignSegments(at('4-01-1'), c, routes).sort(), ['e1', 'e2']);
});

test('沒有分欄：只在不重疊的時期用時間判斷', () => {
  assert.deepEqual(assignSegments(at('1-05-1'), undefined, routes), ['a1']);
  assert.deepEqual(assignSegments(at('2-05-1'), undefined, routes), []);
});

test('routeColumns：多欄取交集', () => {
  const md = `<table><thead><tr><th>崆峒留學</th><th>住破廟</th></tr></thead><tbody>
<tr><td>三</td><td>上</td><td>[甲](/event/simple/2-03-1-甲)</td><td colspan = 3>[乙](/event/simple/2-03-1-乙)</td></tr>
</tbody></table>`;
  const m = routeColumns(md);
  assert.deepEqual([...m.get('2-03-1-甲').inter].sort(), ['a3', 'k1', 'k2', 'm1']);
  assert.deepEqual([...m.get('2-03-1-乙').inter].sort(), ['a3', 'm1', 't1', 't2']);
});
