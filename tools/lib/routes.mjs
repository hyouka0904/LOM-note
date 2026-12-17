// 判斷事件屬於 routes.json 的哪些段落。
// 路線依據：原 wiki「主支線簡易表格」（docs/event/story-simple-table.md），
// 第二年與第三年十一月以後的表格是依路線分欄的。

import { splitBody, parseGrid, eventLinks } from './wiki.mjs';

/** 簡易表格的路線欄（依表頭順序，前兩欄是月、旬） → 可能的段落 */
const YEAR2_COLS = [
  ['崆峒留學', ['a3', 'k1', 'k2', 'm1']], // 襄陽行（k3）和江陵同時，只靠 keyEvents 與上層事件判斷
  ['住客棧', ['a3', 't1', 't2', 't5', 'm1']],
  ['住破廟', ['a3', 't1', 't2', 't3', 't6', 'm1']],
  ['青城留學', ['a3', 't1', 't2', 't3', 't4', 'm1']],
];
const YEAR4_COLS = [
  ['無可救藥', ['x1']],
  ['退隱線', ['m4', 'e3']],
  ['滅門線（不成立西武林）', ['m4', 'e2']],
  ['滅門線（成立西武林）', ['m4', 'e2']],
  ['西武林線', ['m4', 'e1']],
];

/** 讀簡易表格 → Map<事件 id, { inter, union }>（事件出現在多欄時，各欄可能段落的交集與聯集）。 */
export function routeColumns(tableMd) {
  const tables = splitBody(tableMd).filter((p) => p.kind === 'table').map((p) => p.src);
  const out = new Map();
  for (const src of tables) {
    const cols = /住破廟/.test(src) ? YEAR2_COLS : /無可救藥/.test(src) ? YEAR4_COLS : null;
    if (!cols) continue;
    const seen = new Map(); // id → Set(欄位 index)
    for (const row of parseGrid(src)) {
      cols.forEach((_, i) => {
        const cell = row[i + 2];
        if (!cell) return;
        for (const id of eventLinks(cell)) (seen.get(id) ?? seen.set(id, new Set()).get(id)).add(i);
      });
    }
    for (const [id, idx] of seen) {
      let cand = null;
      const all = new Set();
      for (const i of idx) {
        const s = new Set(cols[i][1]);
        s.forEach((x) => all.add(x));
        cand = cand ? new Set([...cand].filter((x) => s.has(x))) : s;
      }
      // 先試交集；交集的段落時間都對不上時（例如四條終章線共有的事件），再用聯集
      out.set(id, { inter: cand, union: all });
    }
  }
  return out;
}

/** 簡易表格沒有分欄的時期：只用時間判斷「不會跟別條線重疊」的段落。 */
const UNAMBIGUOUS = ['a1', 'a2', 'a3', 'm1', 'm2', 'm3', 'm4'];

const key = (s) => {
  const [y, m, x] = s.split('-').map(Number);
  return y * 100 + m * 4 + x;
};
const tkey = (t) => t.year * 100 + t.month * 4 + t.xun;

/**
 * cols：routeColumns 的結果（{ inter, union }），或從上層事件繼承的段落（同樣格式）。
 */
export function assignSegments(meta, cols, routes) {
  const byId = new Map(routes.segments.map((s) => [s.id, s]));
  const out = new Set();
  // 列為段落關鍵事件的，以 routes.json 為準
  for (const s of routes.segments) if (s.keyEvents?.includes(meta.id)) out.add(s.id);
  if (out.size || !meta.time) return [...out];

  const t = tkey(meta.time);
  const within = (id) => {
    const s = byId.get(id);
    return s && key(s.from) <= t && t <= key(s.to);
  };
  const nearest = (ids) => {
    let best = null;
    let bestD = Infinity;
    for (const id of ids) {
      const s = byId.get(id);
      const d = Math.min(Math.abs(key(s.from) - t), Math.abs(key(s.to) - t));
      if (d < bestD) [best, bestD] = [id, d];
    }
    return bestD <= 4 ? best : null;
  };

  const tryCands = (cands) => {
    const hit = [...cands].filter(within);
    if (hit.length) hit.forEach((id) => out.add(id));
    return hit.length > 0;
  };
  if (cols) {
    if (!tryCands(cols.inter) && !tryCands(cols.union)) {
      const n = nearest(cols.inter);
      if (n) out.add(n);
    }
  } else {
    const hit = UNAMBIGUOUS.filter(within);
    if (hit.length === 1) out.add(hit[0]);
  }
  return [...out];
}
