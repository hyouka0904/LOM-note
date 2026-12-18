// 原 wiki 事件頁「事件時間」段落：解析出最早～最晚可觸發的時間。
const NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
const XUN = { 上: 1, 中: 2, 下: 3 };
const DATE = /(最早|最晚)?\s*(?:時間[:：]\s*)?第?([一二三四])年([一二三四五六七八九十]+)月([上中下])旬?/g;

export const timeKey = (t) => t.year * 36 + (t.month - 1) * 3 + (t.xun - 1);

/**
 * @param {string} text 「事件時間」段落的純文字
 * @returns {{ from: object|null, to: object|null } | null} 沒有明確的最晚時間就回傳 null 的 to
 */
export function parseWindow(text) {
  const s = String(text ?? '');
  if (/無時間限制|任意時間/.test(s)) return null;
  const dates = [];
  for (const m of s.matchAll(DATE)) {
    const month = NUM[m[3]];
    if (!month) continue;
    dates.push({ tag: m[1] ?? null, t: { year: NUM[m[2]], month, xun: XUN[m[4]] }, at: m.index, end: m.index + m[0].length });
  }
  if (!dates.length) return null;
  let from = dates.find((d) => d.tag === '最早')?.t ?? null;
  let to = dates.find((d) => d.tag === '最晚')?.t ?? null;
  if (!from && !to) {
    // 「X到Y」「X至Y」「X～Y」；同一行有「或」就取最早到最晚
    const ranged = dates.length >= 2 && dates.slice(1).some((d, i) => /^\s*(?:到|至|～|~|－|-)\s*$/.test(s.slice(dates[i].end, d.at)));
    if (!ranged) return dates.length === 1 ? { from: dates[0].t, to: null } : null;
    const ks = dates.map((d) => d.t).sort((a, b) => timeKey(a) - timeKey(b));
    from = ks[0];
    to = ks.at(-1);
  }
  return { from, to };
}
