import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseFilename, parseFrontmatter, toRich, buildGraph, parseTable, parseGrid, eventLinks, stageGraph, makeLinker,
} from '../lib/wiki.mjs';

const link = makeLinker({ wikiBase: 'https://w.example/wiki', resolveEvent: (id) => (id === '1-04-1-甲' ? `/b/events/${id}/` : null) });
const labels = (g) => {
  const L = Object.fromEntries(g.nodes.map((n) => [n.id, n.label]));
  return g.edges.map((e) => `${L[e.from]} > ${L[e.to]}${e.label ? ` [${e.label}]` : ''}${e.effects ? ` {${e.effects.join('|')}}` : ''}`);
};
const lines = (s) => toRich(s, link).lines;

test('parseFilename：時間與不限時間', () => {
  assert.deepEqual(parseFilename('1-09-2-初識龍湘.md'), { id: '1-09-2-初識龍湘', title: '初識龍湘', time: { year: 1, month: 9, xun: 2 } });
  assert.equal(parseFilename('0-0-0-三師兄閒聊.md').time, null);
  assert.equal(parseFilename('README.md'), null);
});

test('parseFrontmatter', () => {
  const { data, body } = parseFrontmatter('---\ntitle: 甲\ntags:\n  - x\n---\n# 標題\n內容');
  assert.equal(data.title, '甲');
  assert.equal(body, '# 標題\n內容');
});

test('toRich：只輸出自己組的 HTML，原始標籤當文字拿掉', () => {
  const r = toRich('<script>alert(1)</script>a &lt;b&gt;<br><span title="性情+1">「好」</span>', link);
  assert.equal(r.html, 'alert(1)a &lt;b&gt;<br>「好」<span class="eff">性情+1</span>');
  assert.deepEqual(r.lines[1], { text: '「好」', effects: ['性情+1'] });
});

test('toRich：wiki 連結轉成本站或原 wiki 網址', () => {
  const r = toRich('[甲](/event/simple/1-04-1-甲) [乙](/event/simple/9-9-9-乙) [丙](https://x.example/)', link);
  assert.match(r.html, /href="\/b\/events\/1-04-1-甲\/"/);
  assert.match(r.html, /href="https:\/\/w\.example\/wiki\/event\/simple\/9-9-9-乙"/);
  assert.match(r.html, /href="https:\/\/x\.example\/" target="_blank" rel="noopener"/);
});

test('buildGraph：標頭「A → B」加選項', () => {
  const g = buildGraph(lines(`👉選擇：甲 → ☯事件：乙<br>
<span title="道德+1">「好言相勸」</span><br>
「講幹話」<br>
<br>
☯事件：乙 → 事件結束<br>`));
  assert.deepEqual(labels(g), [
    '👉選擇：甲 > ☯事件：乙 [「好言相勸」] {道德+1}',
    '👉選擇：甲 > ☯事件：乙 [「講幹話」]',
    '☯事件：乙 > 事件結束',
  ]);
});

test('buildGraph：單獨一行的節點當來源，選項各有去處', () => {
  const g = buildGraph(lines(`🎲天運：驚嚇<br>
<span title="性情+1">【<40】驚 → 👉選擇：甲</span><br>
【≧95】嚇死 → 生死簿7「屁」<br>`));
  assert.deepEqual(labels(g), ['🎲天運：驚嚇 > 👉選擇：甲 [【<40】驚] {性情+1}', '🎲天運：驚嚇 > 生死簿7「屁」 [【≧95】嚇死]']);
  assert.equal(g.nodes.find((n) => n.label.startsWith('生死簿')).kind, 'death');
});

test('buildGraph：戰役的獲勝／落敗是選項', () => {
  const g = buildGraph(lines('⚔️戰役：甲 → 事件結束<br>獲勝 <br>落敗<br>'));
  assert.deepEqual(labels(g), ['⚔️戰役：甲 > 事件結束 [獲勝]', '⚔️戰役：甲 > 事件結束 [落敗]']);
});

test('buildGraph：來源之後的「☯A → B」從來源分出去', () => {
  const g = buildGraph(lines('☯事件：留學與否<br><span title="貢獻-50">☯事件：「去」 → 設置🚩「留學」 → ☯事件：餞別</span><br>☯事件：退席 → 事件結束'));
  assert.deepEqual(labels(g), [
    '☯事件：留學與否 > ☯事件：「去」 {貢獻-50}',
    '☯事件：「去」 > 設置🚩「留學」',
    '設置🚩「留學」 > ☯事件：餞別',
    '☯事件：留學與否 > ☯事件：退席',
    '☯事件：退席 > 事件結束',
  ]);
});

test('buildGraph：沒寫去處的選項變成結果節點', () => {
  const g = buildGraph(lines('👉選擇: 如何回應<br>「老實」<span title="性情-3"></span><br>「不要」'));
  assert.equal(g.edges.length, 2);
  assert.deepEqual(g.nodes.map((n) => n.label), ['👉選擇: 如何回應', '「老實」', '「不要」']);
});

test('buildGraph：看不懂的內容不報錯、不產生邊', () => {
  assert.deepEqual(buildGraph(lines('• 心相-20、向心-5。')).edges, []);
});

test('parseTable：略過表頭列，記下階段 id', () => {
  const t = parseTable('<table><tr class="timeline-header"><th>階段名稱</th><th>事件內容</th></tr><tr><td id="甲">甲</td><td>x</td></tr></table>');
  assert.deepEqual(t.headers, ['階段名稱', '事件內容']);
  assert.deepEqual(t.rows, [{ id: '甲', cells: ['甲', 'x'] }]);
});

test('parseGrid：rowspan 與 colspan', () => {
  const g = parseGrid(`<table><thead><tr><th>月</th></tr></thead><tbody>
<tr><td rowspan = 2>三</td><td>上</td><td colspan = 2>A</td></tr>
<tr><td>中</td><td>B</td><td>C</td></tr></tbody></table>`);
  assert.deepEqual(g, [['三', '上', 'A', 'A'], ['三', '中', 'B', 'C']]);
});

test('eventLinks', () => {
  assert.deepEqual(eventLinks('[a](/event/simple/1-04-1-甲)<br>[b](/event/simple/2-01-1-乙#x)'), ['1-04-1-甲', '2-01-1-乙']);
});

test('stageGraph：錨點連結與「曾觸發「X」」', () => {
  const edges = stageGraph([
    { name: '一', links: [{ href: '#二' }] },
    { name: '二', links: [] },
    { name: '三', condition: '曾觸發「二」事件', links: [] },
  ]);
  const key = (e) => `${e.from}>${e.to}`;
  assert.deepEqual(edges.map(key).sort(), ['0>1', '1>2']);
});
